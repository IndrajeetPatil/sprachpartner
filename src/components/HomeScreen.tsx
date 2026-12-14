import { useEffect, useState } from "react";
import type { ReactElement } from "react";

import {
  deleteConversation,
  listConversations,
  saveConversation,
} from "../lib/db.ts";
import { newId } from "../lib/ids.ts";
import {
  ASR_OPTIONS,
  LLM_OPTIONS,
  VOICE_OPTION,
  formatSize,
} from "../lib/models.ts";
import { LEVELS, levelSchema } from "../lib/schemas.ts";
import type { Conversation, Settings } from "../lib/schemas.ts";
import { TOPICS } from "../lib/topics.ts";
import { warmUp } from "../lib/warmUp.ts";
import { webGpuProblem } from "../lib/webgpu.ts";
import { Icon } from "./Icon.tsx";
import { ModelStorage } from "./ModelStorage.tsx";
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

/**
 * Start a conversation or return to an earlier one.
 * @param props - Settings and their setter.
 * @returns The home screen.
 */
function HomeScreen(
  props: Readonly<{
    settings: Settings;
    onSettings: (settings: Settings) => void;
  }>,
): ReactElement {
  const { settings, onSettings } = props;
  const [topic, setTopic] = useState("");
  const [history, setHistory] = useState<Conversation[]>([]);
  const [gpuProblem, setGpuProblem] = useState<string | null>(null);

  // Warm cached models on intent, keeping their runtimes off the initial load.
  useEffect(() => {
    const warm = () => {
      window.removeEventListener("pointerdown", warm);
      window.removeEventListener("keydown", warm);
      void warmUp(settings).catch(() => undefined);
    };
    window.addEventListener("pointerdown", warm, { once: true });
    window.addEventListener("keydown", warm, { once: true });
    return () => {
      window.removeEventListener("pointerdown", warm);
      window.removeEventListener("keydown", warm);
    };
  }, [settings]);

  useEffect(() => {
    void listConversations().then(setHistory);
    void webGpuProblem().then(setGpuProblem);
  }, []);

  const start = async () => {
    const now = Date.now();
    const conversation: Conversation = {
      id: newId(),
      topic: topic.trim(),
      level: settings.level,
      model: settings.llmModel,
      createdAt: now,
      updatedAt: now,
      messages: [],
    };
    await saveConversation(conversation);
    go({ name: "chat", id: conversation.id });
  };

  const remove = async (id: string) => {
    await deleteConversation(id);
    setHistory(await listConversations());
  };

  const llm = LLM_OPTIONS.find((option) => option.id === settings.llmModel);
  const asr = ASR_OPTIONS.find((option) => option.id === settings.asrModel);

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
          void start();
        }}
      >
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
            value={topic}
            maxLength={120}
            onChange={(event) => setTopic(event.target.value)}
          />
          <div className="mt-3 grid grid-cols-2 gap-2 sm:flex sm:flex-wrap sm:items-center">
            {TOPICS.slice(0, 4).map((suggestion) => (
              <button
                key={suggestion}
                type="button"
                className="topic-choice"
                aria-pressed={topic === suggestion}
                onClick={() => setTopic(suggestion)}
              >
                {suggestion}
              </button>
            ))}
          </div>
          <details className="mt-2">
            <summary className="disclosure-label w-fit text-sm">
              More topics
            </summary>
            <div className="mt-3 grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
              {TOPICS.slice(4).map((suggestion) => (
                <button
                  key={suggestion}
                  type="button"
                  className="topic-choice"
                  aria-pressed={topic === suggestion}
                  onClick={() => setTopic(suggestion)}
                >
                  {suggestion}
                </button>
              ))}
            </div>
          </details>
        </div>

        <div className="flex flex-wrap items-end gap-3 sm:gap-4">
          <label className="block w-20 sm:w-28">
            <span className="block text-sm font-semibold">Niveau</span>
            <select
              className="select mt-2 w-full"
              aria-label="Niveau · Level"
              value={settings.level}
              onChange={(event) =>
                onSettings({
                  ...settings,
                  level: levelSchema.parse(event.target.value),
                })
              }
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
            disabled={gpuProblem !== null}
          >
            Gespräch beginnen
            <Icon name="send" />
          </button>
        </div>
        {/* The check resolves after first paint, so the notice sits under
            the button it disables rather than above the form, which it
            would push down. */}
        {gpuProblem === null ? null : (
          <p
            role="alert"
            className="rounded-md border border-line bg-surface px-4 py-3 text-sm text-rust"
          >
            {gpuProblem}
          </p>
        )}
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

        <details className="settings-disclosure">
          <summary className="disclosure-label">
            <span className="inline-flex items-center gap-2">
              <Icon name="settings" />
              Practice settings
            </span>
          </summary>
          <p className="mt-3 text-sm text-muted">
            Models download only after you confirm. Then they run from this
            browser’s cache.
          </p>

          <div className="mt-5 grid gap-5 sm:grid-cols-2">
            <label className="block">
              <span className="block font-semibold">Tutor model</span>
              <select
                className="select mt-2 w-full"
                value={settings.llmModel}
                onChange={(event) =>
                  onSettings({ ...settings, llmModel: event.target.value })
                }
              >
                {LLM_OPTIONS.map((option) => (
                  <option
                    key={option.id}
                    value={option.id}
                  >
                    {option.label}
                  </option>
                ))}
              </select>
              <span className="mt-1 block text-[13px] text-muted">
                {llm?.note}, {formatSize(llm?.downloadMb ?? 0)}
              </span>
            </label>
            <label className="block">
              <span className="block font-semibold">Speech recogniser</span>
              <select
                className="select mt-2 w-full"
                value={settings.asrModel}
                onChange={(event) =>
                  onSettings({ ...settings, asrModel: event.target.value })
                }
              >
                {ASR_OPTIONS.map((option) => (
                  <option
                    key={option.id}
                    value={option.id}
                  >
                    {option.label}
                  </option>
                ))}
              </select>
              <span className="mt-1 block text-[13px] text-muted">
                {asr?.note}, {formatSize(asr?.downloadMb ?? 0)}
              </span>
            </label>
          </div>

          <div className="mt-5 grid gap-5 sm:grid-cols-2">
            <label className="block">
              <span className="block font-semibold">Tutor's voice</span>
              <select
                className="select mt-2 w-full"
                value={settings.voice}
                onChange={(event) =>
                  onSettings({
                    ...settings,
                    voice:
                      event.target.value === "system" ? "system" : "natural",
                  })
                }
              >
                <option value="natural">Thorsten (natural)</option>
                <option value="system">System voice</option>
              </select>
              <span className="mt-1 block text-[13px] text-muted">
                {settings.voice === "natural"
                  ? `Neural German voice, ${formatSize(VOICE_OPTION.downloadMb)}`
                  : "This device's built-in voice; no download, robotic"}
              </span>
            </label>
            <label className="flex min-h-11 items-center gap-3 self-center">
              <input
                type="checkbox"
                className="size-4 accent-accent"
                checked={settings.speakReplies}
                onChange={(event) =>
                  onSettings({
                    ...settings,
                    speakReplies: event.target.checked,
                  })
                }
              />
              Read every reply aloud automatically
            </label>
          </div>
        </details>
      </form>

      {history.length === 0 ? null : (
        <section className="mt-14">
          <div className="rule-ticks mb-6" />
          <h2 className="text-heading">Bisherige Gespräche</h2>
          <ul className="mt-3">
            {history.map((conversation) => (
              <HistoryRow
                key={conversation.id}
                conversation={conversation}
                onDelete={(id) => void remove(id)}
              />
            ))}
          </ul>
        </section>
      )}
      <ModelStorage />
    </div>
  );
}

export { HomeScreen };
