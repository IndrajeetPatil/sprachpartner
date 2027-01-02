import { useEffect, useRef, useState } from "react";
import type { ReactElement } from "react";

import {
  deleteConversation,
  listConversations,
  saveConversation,
} from "../lib/db.ts";
import { newId } from "../lib/ids.ts";
import { VOICE_OPTION } from "../lib/models.ts";
import { LEVELS, MAX_TOPIC_LENGTH, levelSchema } from "../lib/schemas.ts";
import type { Conversation, Settings } from "../lib/schemas.ts";
import { TOPICS } from "../lib/topics.ts";
import { warmUp } from "../lib/warmUp.ts";
import { webGpuProblem } from "../lib/webgpu.ts";
import { DisclosureSummary } from "./DisclosureSummary.tsx";
import { Icon } from "./Icon.tsx";
import { ModelStorage } from "./ModelStorage.tsx";
import { PracticeSettings } from "./PracticeSettings.tsx";
import { go } from "./useRoute.ts";

const DATE = new Intl.DateTimeFormat("en-GB", {
  dateStyle: "medium",
  timeStyle: "short",
});

/**
 * One past conversation.
 * @param props - Conversation and delete handler.
 * @returns A row.
 */
function HistoryRow(
  props: Readonly<{
    conversation: Conversation;
    onDelete: (id: string) => void;
  }>,
): ReactElement {
  const { conversation } = props;
  const turns = conversation.messages.filter(
    (message) => message.role === "learner",
  ).length;
  return (
    <li className="flex items-center gap-3 border-b border-line py-3">
      <a
        href={`#/chat/${conversation.id}`}
        className="min-w-0 flex-1"
      >
        <span className="link block truncate font-semibold">
          {conversation.topic === "" ? "Freies Gespräch" : conversation.topic}
        </span>
        <span className="folio-mark">
          {DATE.format(conversation.updatedAt)}, {conversation.level}, {turns}{" "}
          {turns === 1 ? "answer" : "answers"}
        </span>
      </a>
      <button
        type="button"
        className="btn btn-quiet btn-icon"
        aria-label={`Delete conversation ${conversation.topic}`}
        data-tip="Delete"
        onClick={() => props.onDelete(conversation.id)}
      >
        <Icon name="trash" />
      </button>
    </li>
  );
}

/** How many topics show before "More topics". */
const FEATURED_TOPICS = 4;

type SettingsProps = Readonly<{
  settings: Settings;
  onSettings: (settings: Settings) => void;
}>;

/**
 * Warms cached models on the first pointer or key press, keeping their
 * runtimes off the initial load.
 * @param settings - The learner's model choices.
 */
function useWarmOnIntent(settings: Settings): void {
  useEffect(() => {
    let active = true;
    const warm = () => {
      window.removeEventListener("pointerdown", warm);
      window.removeEventListener("keydown", warm);
      void warmUp(settings, () => active).catch(() => undefined);
    };
    window.addEventListener("pointerdown", warm, { once: true });
    window.addEventListener("keydown", warm, { once: true });
    return () => {
      active = false;
      window.removeEventListener("pointerdown", warm);
      window.removeEventListener("keydown", warm);
    };
  }, [settings]);
}

/**
 * Past conversations, kept in step with deletions.
 * @returns The conversations and a delete handler.
 */
function useHistory() {
  const [history, setHistory] = useState<Conversation[]>([]);
  useEffect(() => {
    void listConversations().then(setHistory);
  }, []);
  const remove = async (id: string) => {
    await deleteConversation(id);
    setHistory(await listConversations());
  };
  return { history, remove };
}

/**
 * Why this browser cannot run the tutor, once checked.
 * @returns The problem, or null when WebGPU works.
 */
function useGpuProblem(): string | null {
  const [problem, setProblem] = useState<string | null>(null);
  useEffect(() => {
    void webGpuProblem().then(setProblem);
  }, []);
  return problem;
}

/**
 * Saves a new conversation and returns its id.
 * @param topic - The chosen topic, possibly empty.
 * @param settings - Level and tutor model.
 */
async function startConversation(
  topic: string,
  settings: Settings,
): Promise<string> {
  const now = Date.now();
  const conversation: Conversation = {
    id: newId(),
    topic: topic.trim(),
    level: settings.level,
    model: settings.llmModel,
    asrModel: settings.asrModel,
    voiceModel: settings.voice === "natural" ? VOICE_OPTION.id : "system",
    createdAt: now,
    updatedAt: now,
    messages: [],
  };
  await saveConversation(conversation);
  return conversation.id;
}

function useStart(
  topic: string,
  settings: Settings,
  gpuProblem: string | null,
) {
  const [starting, setStarting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const active = useRef(true);
  useEffect(() => {
    active.current = true;
    return () => {
      active.current = false;
    };
  }, []);
  const start = () => {
    if (starting || gpuProblem !== null) return;
    setStarting(true);
    setError(null);
    startConversation(topic, settings)
      .then((id) => {
        if (active.current) go({ name: "chat", id });
      })
      .catch(() => {
        setStarting(false);
        setError(
          "Could not save your conversation. Check browser storage and try again.",
        );
      });
  };
  return {
    start,
    starting,
    problem: gpuProblem ?? error,
    blocked: gpuProblem !== null,
  };
}

/**
 * Topic buttons that fill in the topic field.
 * @param props - Topics to offer, the current topic, and its setter.
 * @returns The buttons.
 */
function TopicChoices(
  props: Readonly<{
    topics: readonly string[];
    topic: string;
    onTopic: (topic: string) => void;
  }>,
): ReactElement[] {
  return props.topics.map((suggestion) => (
    <button
      key={suggestion}
      type="button"
      className="topic-choice"
      aria-pressed={props.topic === suggestion}
      onClick={() => props.onTopic(suggestion)}
    >
      {suggestion}
    </button>
  ));
}

/**
 * The topic field with suggested topics.
 * @param props - The current topic and its setter.
 * @returns The topic picker.
 */
function TopicPicker(
  props: Readonly<{ topic: string; onTopic: (topic: string) => void }>,
): ReactElement {
  return (
    <div>
      <label
        htmlFor="topic"
        className="block font-semibold"
      >
        Worüber möchtest du sprechen?
      </label>
      <p
        id="topic-help"
        className="mt-1 text-sm text-muted"
      >
        Choose a topic, or leave it to your tutor.
      </p>
      <input
        id="topic"
        aria-describedby="topic-help"
        className="input mt-2 w-full"
        placeholder="z. B. mein letzter Urlaub"
        value={props.topic}
        maxLength={MAX_TOPIC_LENGTH}
        onChange={(event) => props.onTopic(event.target.value)}
      />
      <div className="mt-3 grid grid-cols-2 gap-2 sm:flex sm:flex-wrap sm:items-center">
        <TopicChoices
          topics={TOPICS.slice(0, FEATURED_TOPICS)}
          topic={props.topic}
          onTopic={props.onTopic}
        />
      </div>
      <details className="group mt-2">
        <DisclosureSummary className="w-fit text-sm">
          More topics
        </DisclosureSummary>
        <div className="mt-3 grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
          <TopicChoices
            topics={TOPICS.slice(FEATURED_TOPICS)}
            topic={props.topic}
            onTopic={props.onTopic}
          />
        </div>
      </details>
    </div>
  );
}

/**
 * The level picker and start button, with any WebGPU problem beneath.
 * @param props - Settings, their setter, and the WebGPU problem.
 * @returns The start row.
 */
function StartRow(
  props: SettingsProps &
    Readonly<{ problem: string | null; starting: boolean; blocked: boolean }>,
): ReactElement {
  const { settings, onSettings, problem, starting } = props;
  return (
    <>
      <div className="flex flex-wrap items-end gap-3 sm:gap-4">
        <label className="block w-20 sm:w-28">
          <span className="block text-sm font-semibold">Niveau</span>
          <select
            className="select mt-2 w-full"
            aria-label="Niveau · Level"
            value={settings.level}
            onChange={(event) => {
              const parsed = levelSchema.safeParse(event.target.value);
              if (parsed.success) {
                onSettings({ ...settings, level: parsed.data });
              }
            }}
          >
            {LEVELS.map((level) => (
              <option
                key={level}
                value={level}
              >
                {level}
              </option>
            ))}
          </select>
        </label>
        <button
          type="submit"
          className="btn btn-primary text-sm sm:text-base"
          disabled={props.blocked || starting}
        >
          {starting ? "Starting…" : "Gespräch beginnen"}
          <Icon name="send" />
        </button>
      </div>
      {/* The check resolves after first paint, so the notice sits under
          the button it disables rather than above the form, which it
          would push down. */}
      {problem === null ? null : (
        <p
          role="alert"
          className="rounded-md border border-line bg-surface px-4 py-3 text-sm text-rust"
        >
          {problem}
        </p>
      )}
    </>
  );
}

/**
 * The on-device promise, linking to the privacy page.
 * @returns The note.
 */
function PrivacyNote(): ReactElement {
  return (
    <p className="flex items-center gap-2 text-sm text-muted">
      <Icon
        name="lock"
        size="md"
      />
      <span>
        Nothing you say or type leaves this device.{" "}
        <a
          className="link"
          href="#/datenschutz"
        >
          Privacy
        </a>
      </span>
    </p>
  );
}

/**
 * Earlier conversations, newest first.
 * @param props - Conversations and the delete handler.
 * @returns The list, or null when there are none.
 */
function History(
  props: Readonly<{
    history: readonly Conversation[];
    onDelete: (id: string) => void;
  }>,
): ReactElement | null {
  if (props.history.length === 0) {
    return null;
  }
  return (
    <section className="mt-14">
      <div className="rule-ticks mb-6" />
      <h2 className="text-heading">Bisherige Gespräche</h2>
      <ul className="mt-3">
        {props.history.map((conversation) => (
          <HistoryRow
            key={conversation.id}
            conversation={conversation}
            onDelete={props.onDelete}
          />
        ))}
      </ul>
    </section>
  );
}

/**
 * Start a conversation or return to an earlier one.
 * @param props - Settings and their setter.
 * @returns The home screen.
 */
function HomeScreen(props: SettingsProps): ReactElement {
  const { settings, onSettings } = props;
  const [topic, setTopic] = useState("");
  const { history, remove } = useHistory();
  const gpuProblem = useGpuProblem();
  const { start, ...status } = useStart(topic, settings, gpuProblem);
  useWarmOnIntent(settings);

  return (
    <div className="py-10">
      <h1 className="text-title">Deutsch sprechen üben</h1>
      <p className="mt-4 max-w-xl text-lg text-muted">
        A little German, every day. Speak with your tutor and learn from gentle,
        inline corrections.
      </p>

      <form
        className="mt-10 space-y-6"
        onSubmit={(event) => {
          event.preventDefault();
          start();
        }}
      >
        <TopicPicker
          topic={topic}
          onTopic={setTopic}
        />
        <StartRow
          settings={settings}
          onSettings={onSettings}
          {...status}
        />
        <PrivacyNote />
        <PracticeSettings
          settings={settings}
          onSettings={onSettings}
        />
      </form>

      <History
        history={history}
        onDelete={(id) => void remove(id)}
      />
      <ModelStorage />
    </div>
  );
}

export { HomeScreen };
