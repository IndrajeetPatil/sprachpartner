import { useEffect, useRef } from "react";
import type { ReactElement } from "react";

import type { Conversation, Settings } from "../lib/schemas.ts";
import { canSpeak } from "../lib/speech.ts";
import { Composer } from "./Composer.tsx";
import { DownloadConsent } from "./DownloadConsent.tsx";
import { Icon } from "./Icon.tsx";
import { LearnerMessage } from "./LearnerMessage.tsx";
import { ModelStatus } from "./ModelStatus.tsx";
import { TutorMessage } from "./TutorMessage.tsx";
import { useChat } from "./useChat.ts";
import { useDownloadPlan } from "./useDownloadPlan.ts";
import { useModels } from "./useModels.ts";
import type { ModelState } from "./useModels.ts";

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
    </div>
  );
}

/**
 * Each model's status, shown once the model before it is ready, since the
 * models load one after another.
 * @param accepted - Whether the learner accepted the downloads.
 * @param models - Model states.
 * @returns Label and state of each model to show.
 */
function statusRows(accepted: boolean, models: Models): [string, ModelState][] {
  const rows: [string, ModelState, boolean][] = [
    ["Tutor model", models.llm, accepted],
    ["Speech recogniser", models.asr, models.llm.status === "ready"],
    ["Tutor's voice", models.voice, models.asr.status === "ready"],
  ];
  return rows
    .filter(([, , shown]) => shown)
    .map(([label, state]) => [label, state]);
}

/**
 * Download consent and model loading progress.
 * @param props - Download plan and model states.
 * @returns The panel.
 */
function ModelPanel(
  props: Readonly<{ plan: Plan; models: Models }>,
): ReactElement {
  const { plan } = props;
  return (
    <div className="space-y-3">
      {plan.downloads === null || plan.accepted ? null : (
        <DownloadConsent
          downloads={plan.downloads}
          onAccept={plan.accept}
        />
      )}
      {statusRows(plan.accepted, props.models).map(([label, state]) => (
        <ModelStatus
          key={label}
          label={label}
          state={state}
        />
      ))}
    </div>
  );
}

/**
 * The tutor's reply as it streams in.
 * @param props - The text so far.
 * @returns The draft message.
 */
function ReplyDraft(props: Readonly<{ draft: string }>): ReactElement {
  return (
    <li
      className="w-full max-w-[85%]"
      aria-live="polite"
    >
      <p className="font-serif text-xl leading-relaxed text-muted">
        {props.draft === "" ? "…" : props.draft}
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
            canSpeak={canSpeak(natural)}
            naturalVoice={natural}
            canTranslate={props.ready}
            translating={chat.translating[message.id]}
            onTranslate={chat.translateMessage}
          />
        ) : (
          <LearnerMessage
            key={message.id}
            message={message}
            checking={chat.checking.has(message.id)}
            canCheck={props.ready && !chat.replying}
            onCheck={chat.recheck}
          />
        ),
      )}
      {chat.replying ? <ReplyDraft draft={chat.draft} /> : null}
    </ol>
  );
}

/**
 * The last error with a retry button, and a stop button while replying.
 * @param props - Chat state.
 * @returns The controls.
 */
function ChatControls(props: Readonly<{ chat: Chat }>): ReactElement {
  const { chat } = props;
  return (
    <>
      {chat.error === null ? null : (
        <div
          role="alert"
          className="mb-3 flex flex-wrap items-center gap-3 rounded-md border border-line bg-surface px-4 py-3 text-sm"
        >
          <p className="flex-1 text-rust">{chat.error}</p>
          <button
            type="button"
            className="btn min-h-9"
            onClick={chat.retry}
          >
            Try again
          </button>
        </div>
      )}
      {chat.replying ? (
        <div className="mb-2 flex justify-end">
          <button
            type="button"
            className="btn btn-quiet min-h-9 text-sm"
            onClick={chat.stop}
          >
            Stop
          </button>
        </div>
      ) : null}
    </>
  );
}

/**
 * Keeps the newest message in view as the conversation grows.
 * @returns A ref for an element at the end of the conversation.
 */
function useScrollToEnd() {
  const end = useRef<HTMLDivElement>(null);
  useEffect(() => {
    end.current?.scrollIntoView({ block: "end" });
  });
  return end;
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
    natural: boolean;
  }>,
): ReactElement {
  const { chat, models } = props;
  const ready = models.llm.status === "ready";
  const end = useScrollToEnd();
  return (
    <div className="flex min-h-[calc(100dvh-4rem)] flex-col">
      <ChatHeader conversation={props.conversation} />
      <ModelPanel
        plan={props.plan}
        models={models}
      />
      <MessageList
        conversation={props.conversation}
        chat={chat}
        natural={props.natural}
        ready={ready}
      />
      <ChatControls chat={chat} />
      <div ref={end} />
      <Composer
        disabled={!ready || chat.replying}
        speechReady={models.asr.status === "ready"}
        onSend={chat.send}
      />
    </div>
  );
}

/**
 * One conversation with the tutor.
 * @param props - Conversation id and settings.
 * @returns The chat screen.
 */
function ChatScreen(
  props: Readonly<{ id: string; settings: Settings }>,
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
  const chat = useChat(props.id, ready, replyVoice(settings));
  const { conversation } = chat;
  if (conversation === undefined || conversation === null) {
    return <ConversationFallback conversation={conversation} />;
  }
  return (
    <ChatView
      conversation={conversation}
      chat={chat}
      plan={plan}
      models={models}
      natural={natural}
    />
  );
}

export { ChatScreen };
