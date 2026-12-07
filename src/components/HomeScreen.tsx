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

  // Load downloaded models now, so the next conversation starts promptly.
  useEffect(() => {
    void warmUp(settings).catch(() => undefined);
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
      <p className="mt-3 max-w-2xl text-lg text-muted">
        Talk with a tutor that runs entirely in this browser. It asks the
        questions, and marks grammar, vocabulary, and likely mispronunciations
        in what you say. Nothing you say or type leaves this device.
      </p>

      {gpuProblem === null ? null : (
        <p
          role="alert"
          className="mt-6 rounded-md border border-rust/40 bg-surface px-4 py-3 text-sm text-rust"
        >
          {gpuProblem}
        </p>
      )}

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
          <p className="text-sm text-muted">
            Pick a topic, type your own, or leave it empty and the tutor
            chooses.
          </p>
          <input
            id="topic"
            className="input mt-2 w-full"
            placeholder="z. B. mein letzter Urlaub"
            value={topic}
            maxLength={120}
            onChange={(event) => setTopic(event.target.value)}
          />
          <div className="mt-3 flex flex-wrap gap-2">
            {TOPICS.map((suggestion) => (
              <button
                key={suggestion}
                type="button"
                className="btn min-h-9 px-3 py-1 text-sm font-medium aria-pressed:border-accent aria-pressed:text-accent"
                aria-pressed={topic === suggestion}
                onClick={() => setTopic(suggestion)}
              >
                {suggestion}
              </button>
            ))}
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-3">
          <label className="block">
            <span className="block font-semibold">Niveau · Level</span>
            <select
              className="select mt-2 w-full"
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

        <div className="grid gap-4 sm:grid-cols-3">
          <label className="block">
            <span className="block font-semibold">Tutor's voice</span>
            <select
              className="select mt-2 w-full"
              value={settings.voice}
              onChange={(event) =>
                onSettings({
                  ...settings,
                  voice: event.target.value === "system" ? "system" : "natural",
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
          <label className="flex min-h-11 items-center gap-3 self-center sm:col-span-2">
            <input
              type="checkbox"
              className="size-4 accent-accent"
              checked={settings.speakReplies}
              onChange={(event) =>
                onSettings({ ...settings, speakReplies: event.target.checked })
              }
            />
            Read every reply aloud automatically
          </label>
        </div>

        <div className="flex flex-wrap items-center gap-4">
          <button
            type="submit"
            className="btn btn-primary"
            disabled={gpuProblem !== null}
          >
            Gespräch beginnen
          </button>
          <p className="flex items-center gap-2 text-[13px] text-muted">
            <Icon
              name="lock"
              size="md"
            />
            The first conversation asks before downloading the models; after
            that they run offline from the browser's cache.
          </p>
        </div>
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
