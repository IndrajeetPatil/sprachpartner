import { useEffect, useRef } from "react";
import type { ReactElement } from "react";

import {
  LLM_OPTIONS,
  ASR_OPTIONS,
  VOICE_OPTION,
  llmOption,
  asrOption,
} from "../lib/models.ts";
import type { Conversation, Settings } from "../lib/schemas.ts";
import { canSpeak } from "../lib/speech.ts";
import { Composer } from "./Composer.tsx";
import { DownloadConsent } from "./DownloadConsent.tsx";
import { Icon } from "./Icon.tsx";
import { LearnerMessage } from "./LearnerMessage.tsx";
import { ModelStatus } from "./ModelStatus.tsx";
import { TutorMessage } from "./TutorMessage.tsx";
import { useChat, useConversation } from "./useChat.ts";
import { useDownloadPlan } from "./useDownloadPlan.ts";
import { useModels } from "./useModels.ts";
import { WaitTime } from "./WaitTime.tsx";

type Chat = ReturnType<typeof useChat>;
type Plan = ReturnType<typeof useDownloadPlan>;
type Models = ReturnType<typeof useModels>;

/**
 * The voice replies are read in, or null when they are not read aloud.
 * @param settings - The learner's settings.
 * @returns The voice choice.
 */
function replyVoice(settings: Settings): Settings["voice"] | null {
  return settings.speakReplies ? settings.voice : null;
}

/**
 * Shown while the conversation loads, or when it no longer exists.
 * @param props - The conversation lookup result.
 * @returns The placeholder.
 */
function ConversationFallback(
  props: Readonly<{ conversation: null | undefined }>,
): ReactElement {
  if (props.conversation === undefined) {
    return <p className="py-10 text-muted">Loading…</p>;
  }
  return (
    <p className="py-10">
      This conversation no longer exists.{" "}
      <a
        className="link"
        href="#/"
      >
        Start a new one
      </a>
      .
    </p>
  );
}

function voiceLabel(id: string | undefined): string {
  if (id === VOICE_OPTION.id) {
    return "Piper · Thorsten";
  }
  return id === "system" ? "System voice" : (id ?? "Not recorded");
}

function modelLabel(
  options: readonly { id: string; label: string }[],
  id: string | undefined,
): string {
  return (
    options.find((option) => option.id === id)?.label ?? id ?? "Not recorded"
  );
}

function ModelRoles(
  props: Readonly<{ conversation: Conversation }>,
): ReactElement {
  const { model, asrModel, voiceModel } = props.conversation;
  return (
    <dl
      aria-label="Conversation models"
      className="flex w-full flex-wrap gap-x-5 gap-y-1 text-[13px] text-muted sm:pl-12"
    >
      <div>
        <dt className="inline">Tutor, corrections, and translation · </dt>
        <dd className="inline-block max-w-full wrap-anywhere text-ink">
          {modelLabel(LLM_OPTIONS, model)}
        </dd>
      </div>
      <div>
        <dt className="inline">Speech recognition · </dt>
        <dd className="inline-block max-w-full wrap-anywhere text-ink">
          {modelLabel(ASR_OPTIONS, asrModel)}
        </dd>
      </div>
      <div>
        <dt className="inline">Voice · </dt>
        <dd className="inline-block max-w-full wrap-anywhere text-ink">
          {voiceLabel(voiceModel)}
        </dd>
      </div>
    </dl>
  );
}

/**
 * Back link, topic, and level.
 * @param props - The conversation.
 * @returns The header.
 */
function ChatHeader(
  props: Readonly<{ conversation: Conversation }>,
): ReactElement {
  const { topic, level } = props.conversation;
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 pt-6 pb-4">
      <a
        href="#/"
        className="btn btn-quiet btn-icon min-h-9 size-9"
        aria-label="Zurück · Back to conversations"
        data-tip="Back"
      >
        <Icon name="left" />
      </a>
      <h1 className="text-heading">
        {topic === "" ? "Freies Gespräch" : topic}
      </h1>
      <span className="chip chip-accent">{level}</span>
      <ModelRoles conversation={props.conversation} />
    </div>
  );
}

/**
 * Download consent and model loading progress.
 * @param props - Download plan and model states.
 * @returns The panel.
 */
function ModelPanel(
  props: Readonly<{ plan: Plan; models: Models }>,
): ReactElement {
  const { plan, models } = props;
  if (plan.downloads === null) {
    return (
      <output className="text-sm text-muted">
        Checking which models are saved on this device…
      </output>
    );
  }
  if (!plan.accepted) {
    return (
      <DownloadConsent
        downloads={plan.downloads}
        onAccept={plan.accept}
      />
    );
  }
  if (models.llm.status !== "ready") {
    return (
      <ModelStatus
        label="Tutor model"
        state={models.llm}
      />
    );
  }
  return (
    <div className="space-y-3">
      <ModelStatus
        label="Speech recogniser"
        state={models.asr}
      />
      <ModelStatus
        label="Tutor's voice"
        state={models.voice}
      />
    </div>
  );
}

/**
 * The tutor's reply as it streams in.
 * @param props - The text so far.
 * @returns The draft message.
 */
function ReplyDraft(
  props: Readonly<{ draft: string; queued: boolean }>,
): ReactElement {
  if (props.draft === "") {
    return (
      <li className="text-sm text-muted">
        <output>
          {props.queued
            ? "Reply queued. The tutor is finishing another task…"
            : "The tutor is preparing a reply…"}
        </output>
        <WaitTime key={String(props.queued)} />
      </li>
    );
  }
  return (
    <li
      className="w-full max-w-[85%]"
      aria-live="polite"
    >
      <p className="font-serif text-xl leading-relaxed text-muted">
        {props.draft}
      </p>
    </li>
  );
}

/**
 * Every message, and the reply being written.
 * @param props - Conversation, chat state, and voice and model readiness.
 * @returns The message list.
 */
function MessageList(
  props: Readonly<{
    conversation: Conversation;
    chat: Chat;
    natural: boolean;
    ready: boolean;
  }>,
): ReactElement {
  const { chat, natural } = props;
  const speechAvailable = canSpeak(natural);
  return (
    <ol
      className="flex flex-1 flex-col gap-6 py-6"
      aria-label="Conversation"
    >
      {props.conversation.messages.map((message) =>
        message.role === "tutor" ? (
          <TutorMessage
            key={message.id}
            message={message}
            canSpeak={speechAvailable}
            naturalVoice={natural}
            canTranslate={props.ready}
            translating={chat.translating[message.id]}
            onTranslate={chat.translateMessage}
          />
        ) : (
          <LearnerMessage
            key={message.id}
            message={message}
            checking={chat.checking.get(message.id)}
            canCheck={props.ready && !chat.replying}
            onCheck={chat.recheck}
          />
        ),
      )}
      {chat.replying ? (
        <ReplyDraft
          draft={chat.draft}
          queued={chat.queued}
        />
      ) : null}
    </ol>
  );
}

/**
 * Keeps the newest message in view as the conversation grows.
 * @returns A ref for the conversation and sticky composer.
 */
function useScrollToEnd(
  ready: boolean,
  hasMessages: boolean,
  replying: boolean,
) {
  const panel = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const element = panel.current;
    // Keep consent and tutor setup in view when reopening a long thread.
    if (!ready || !hasMessages || element === null) {
      window.scrollTo(0, 0);
      return undefined;
    }
    element.scrollIntoView({ block: "end" });
    let following = true;
    const track = () => {
      following =
        element.getBoundingClientRect().bottom <= window.innerHeight + 64;
    };
    // Follow layout changes, including corrections and alerts, only while
    // reading the latest turn. Most streamed tokens do not change the height.
    const observer = new ResizeObserver(() => {
      if (following) element.scrollIntoView({ block: "end" });
    });
    observer.observe(element);
    window.addEventListener("scroll", track);
    return () => {
      observer.disconnect();
      window.removeEventListener("scroll", track);
    };
  }, [ready, hasMessages]);
  // Sending from the sticky composer resumes following after reading older turns.
  useEffect(() => {
    if (replying) panel.current?.scrollIntoView({ block: "end" });
  }, [replying]);
  return panel;
}

function speechHint(models: Models): string | null {
  if (models.llm.status !== "ready") return null;
  switch (models.asr.status) {
    case "error":
      return "Microphone unavailable. Type an answer or retry speech recognition above.";
    case "loading":
      return "You can type while speech recognition loads.";
    default:
      return null;
  }
}

function pendingWork(chat: Chat, saving: boolean, failed: boolean): boolean {
  if (saving || failed) return true;
  return (
    chat.checking.size > 0 ||
    Object.values(chat.translating).some((item) => item.phase !== "failed")
  );
}

/**
 * The conversation, model status, and composer.
 * @param props - Conversation, chat, download plan, models, and voice.
 * @returns The chat layout.
 */
function ChatView(
  props: Readonly<{
    conversation: Conversation;
    chat: Chat;
    plan: Plan;
    models: Models;
    saving: boolean;
    saveFailed: boolean;
    natural: boolean;
  }>,
): ReactElement {
  const { chat, models } = props;
  const ready = models.llm.status === "ready";
  const panel = useScrollToEnd(
    ready,
    props.conversation.messages.length > 0,
    chat.replying,
  );
  return (
    <div
      ref={panel}
      className="flex min-h-[calc(100dvh-4rem)] flex-col"
    >
      <ChatHeader conversation={props.conversation} />
      <ModelPanel
        plan={props.plan}
        models={models}
      />
      <MessageList
        conversation={props.conversation}
        chat={chat}
        natural={props.natural && models.voice.status === "ready"}
        ready={ready}
      />
      <Composer
        chat={chat}
        saveFailed={props.saveFailed}
        hint={speechHint(models)}
        disabled={!ready || chat.replying}
        updateBlocked={pendingWork(chat, props.saving, props.saveFailed)}
        speech={models.asr}
      />
    </div>
  );
}

/** Older conversations use the current speech settings where no choice was saved. */
function conversationSettings(
  conversation: Conversation,
  settings: Settings,
): Settings {
  return {
    ...settings,
    llmModel: llmOption(conversation.model).id,
    asrModel: asrOption(conversation.asrModel ?? settings.asrModel).id,
    voice:
      conversation.voiceModel === undefined
        ? settings.voice
        : conversation.voiceModel === "system"
          ? "system"
          : "natural",
  };
}

/** Mount only after the saved choices are available, before checking the cache. */
function ChatSession(
  props: Readonly<{
    state: ReturnType<typeof useConversation>;
    conversation: Conversation;
    settings: Settings;
  }>,
): ReactElement {
  const { settings } = props;
  const natural = settings.voice === "natural";
  const plan = useDownloadPlan(settings.llmModel, settings.asrModel, natural);
  const models = useModels(
    settings.llmModel,
    settings.asrModel,
    plan.accepted,
    natural,
  );
  const ready = models.llm.status === "ready";
  const chat = useChat(props.state, ready, replyVoice(settings));
  return (
    <ChatView
      conversation={props.conversation}
      chat={chat}
      plan={plan}
      saving={props.state.saving}
      saveFailed={props.state.saveFailed}
      models={models}
      natural={natural}
    />
  );
}

function ChatScreen(
  props: Readonly<{ id: string; settings: Settings }>,
): ReactElement {
  const state = useConversation(props.id);
  const { conversation } = state;
  if (conversation === undefined || conversation === null) {
    return <ConversationFallback conversation={conversation} />;
  }
  return (
    <ChatSession
      state={state}
      conversation={conversation}
      settings={conversationSettings(conversation, props.settings)}
    />
  );
}

export { ChatScreen };
