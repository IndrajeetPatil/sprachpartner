import { useEffect, useRef } from "react";
import type { ReactElement } from "react";

import type { Settings } from "../lib/schemas.ts";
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
  const chat = useChat(
    props.id,
    ready,
    settings.speakReplies ? settings.voice : null,
  );
  const end = useRef<HTMLDivElement>(null);

  // Keep the newest message in view as the conversation grows.
  useEffect(() => {
    end.current?.scrollIntoView({ block: "end" });
  });

  if (chat.conversation === undefined) {
    return <p className="py-10 text-muted">Loading…</p>;
  }
  if (chat.conversation === null) {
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
  const { conversation } = chat;
  return (
    <div className="flex min-h-[calc(100dvh-4rem)] flex-col">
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
          {conversation.topic === "" ? "Freies Gespräch" : conversation.topic}
        </h1>
        <span className="chip chip-accent">{conversation.level}</span>
      </div>
      <div className="space-y-3">
        {plan.downloads !== null && !plan.accepted ? (
          <DownloadConsent
            downloads={plan.downloads}
            onAccept={plan.accept}
          />
        ) : null}
        {plan.accepted ? (
          <ModelStatus
            label="Tutor model"
            state={models.llm}
          />
        ) : null}
        {ready ? (
          <ModelStatus
            label="Speech recogniser"
            state={models.asr}
          />
        ) : null}
        {models.asr.status === "ready" ? (
          <ModelStatus
            label="Tutor's voice"
            state={models.voice}
          />
        ) : null}
      </div>
      <ol
        className="flex flex-1 flex-col gap-6 py-6"
        aria-label="Conversation"
      >
        {conversation.messages.map((message) =>
          message.role === "tutor" ? (
            <TutorMessage
              key={message.id}
              message={message}
              canSpeak={canSpeak(natural)}
              naturalVoice={natural}
              canTranslate={ready}
              translating={chat.translating[message.id]}
              onTranslate={chat.translateMessage}
            />
          ) : (
            <LearnerMessage
              key={message.id}
              message={message}
              checking={chat.checking.has(message.id)}
            />
          ),
        )}
        {chat.replying ? (
          <li
            className="w-full max-w-[85%]"
            aria-live="polite"
          >
            <p className="font-serif text-xl leading-relaxed text-muted">
              {chat.draft === "" ? "…" : chat.draft}
            </p>
          </li>
        ) : null}
      </ol>
      {chat.error === null ? null : (
        <div
          role="alert"
          className="mb-3 flex flex-wrap items-center gap-3 rounded-md border border-rust/40 bg-surface px-4 py-3 text-sm"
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
      <div ref={end} />
      <Composer
        disabled={!ready || chat.replying}
        speechReady={models.asr.status === "ready"}
        onSend={chat.send}
      />
    </div>
  );
}

export { ChatScreen };
