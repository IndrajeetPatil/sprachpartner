import { useEffect, useRef, useState } from "react";

import { getConversation, saveConversation } from "../lib/db.ts";
import { translate } from "../lib/llm.ts";
import type { Conversation, Message } from "../lib/schemas.ts";
import {
  answer,
  appendMessage,
  assess,
  changeMessage,
  lastTutorText,
  learnerMessage,
  messageOf,
  withoutId,
  withoutKey,
} from "./chatHelpers.ts";
import type {
  Chat,
  Checks,
  Latest,
  Phase,
  ReplyRun,
  Translation,
  Update,
  Voice,
} from "./chatHelpers.ts";
import { useLatest } from "./useLatest.ts";

/**
 * Loads a conversation and saves every change to it.
 * @param id - Conversation id.
 * @returns The conversation, a ref to its latest state, and the updater.
 */
function useConversation(id: string) {
  const [conversation, setConversation] = useState<
    Conversation | null | undefined
  >(undefined);
  // Actions read the latest conversation, not a render's closure.
  const latest = useRef<Conversation | null>(null);

  const [saving, setSaving] = useState(0);
  const [saveFailed, setSaveFailed] = useState(false);

  /** Applies a change to the latest conversation and saves it. */
  const update: Update = (change) => {
    const current = latest.current;
    if (current === null) {
      return;
    }
    const next = change(current);
    latest.current = next;
    setConversation(next);
    // IndexedDB serialises writes. Inference need not wait for disk.
    setSaving((count) => count + 1);
    saveConversation(next)
      .then(() => setSaveFailed(false))
      .catch(() => setSaveFailed(true))
      .finally(() => setSaving((count) => count - 1));
  };

  useEffect(() => {
    let live = true;
    getConversation(id)
      .then((found) => {
        if (live) {
          latest.current = found;
          setConversation(found);
        }
      })
      .catch(() => {
        if (live) {
          setConversation(null);
        }
      });
    return () => {
      live = false;
    };
  }, [id]);

  return { conversation, latest, update, saving: saving > 0, saveFailed };
}

/**
 * Streams the tutor's replies, reading them aloud when asked.
 * @param latest - The latest conversation.
 * @param update - Saves changes to it.
 * @param voice - Voice for reading replies aloud, or null.
 * @returns Reply state and the action that asks for a reply.
 */
function useReply(latest: Latest, update: Update, voice: Voice) {
  const [phase, setPhase] = useState<Phase | null>(null);
  const [draft, setDraft] = useState("");
  const [error, setError] = useState<string | null>(null);
  const active = useRef<AbortController | null>(null);
  const voiceRef = useLatest(voice);

  const reset = () => {
    active.current = null;
    setPhase(null);
    setDraft("");
  };
  const stop = () => {
    active.current?.abort();
    reset();
  };
  const reply = async () => {
    const current = latest.current;
    if (current === null || active.current !== null) return;
    const controller = new AbortController();
    active.current = controller;
    setError(null);
    setPhase("queued");
    const run: ReplyRun = {
      signal: controller.signal,
      onDraft: setDraft,
      onStart: () => setPhase("running"),
    };
    await answer(current, run, update, voiceRef)
      .catch((caught: unknown) => {
        if (!controller.signal.aborted) setError(messageOf(caught));
      })
      .finally(() => {
        if (!controller.signal.aborted) reset();
      });
  };

  return {
    replying: phase !== null,
    queued: phase === "queued",
    draft,
    error,
    reply,
    stop,
  };
}

/**
 * Checks learner sentences in the background and collects corrections.
 * @param latest - The latest conversation.
 * @param update - Saves changes to it.
 * @returns Ids being checked and the check action.
 */
function useCheck(latest: Latest, update: Update) {
  const [checking, setChecking] = useState<Checks>(new Map());

  const check = async (
    learner: Message,
    tutorText: string,
    level: Conversation["level"],
  ) => {
    const mark = (phase: Phase) =>
      setChecking((ids) => new Map(ids).set(learner.id, phase));
    mark("queued");
    await assess(learner, tutorText, level, latest, update, () =>
      mark("running"),
    )
      .catch(() => console.warn("Could not save the correction check."))
      .finally(() => setChecking((ids) => withoutId(ids, learner.id)));
  };

  const recheck = (learner: Message) => {
    const current = latest.current;
    if (current === null || checking.has(learner.id)) {
      return;
    }
    const index = current.messages.findIndex(
      (message) => message.id === learner.id,
    );
    const context = lastTutorText(current.messages.slice(0, index));
    void check(learner, context, current.level);
  };

  return { checking, check, recheck };
}

/**
 * Translates tutor messages into English on request.
 * @param latest - The latest conversation.
 * @param update - Saves changes to it.
 * @returns Translations by message, including failures that can be retried.
 */
function useTranslations(latest: Latest, update: Update) {
  const [translating, setTranslating] = useState<Record<string, Translation>>(
    {},
  );

  const translateMessage = (messageId: string) => {
    const target = latest.current?.messages.find(
      (message) => message.id === messageId,
    );
    if (target === undefined) return;
    const mark = (value: Translation) =>
      setTranslating((all) => ({ ...all, [messageId]: value }));
    const progress = (text: string) => mark({ phase: "running", text });
    mark({ phase: "queued", text: "" });
    translate(target.text, progress, () => progress(""))
      .then((translation) => {
        if (translation === "") {
          mark({ phase: "failed" });
          return;
        }
        update((base) =>
          changeMessage(base, messageId, (message) => ({
            ...message,
            translation,
          })),
        );
        setTranslating((all) => withoutKey(all, messageId));
      })
      .catch(() => mark({ phase: "failed" }));
  };

  return { translating, translateMessage };
}

/**
 * Asks for the tutor's opening question once a new conversation can start.
 * @param modelReady - Whether the language model can generate.
 * @param conversation - The conversation, once loaded.
 * @param reply - Asks for a reply.
 */
function useOpening(
  modelReady: boolean,
  conversation: Conversation | null | undefined,
  reply: () => Promise<void>,
): void {
  const opened = useRef(false);
  const fresh = conversation?.messages.length === 0;
  useEffect(() => {
    if (modelReady && fresh && !opened.current) {
      opened.current = true;
      void reply();
    }
  }, [modelReady, fresh, reply]);
}

/**
 * Saves a learner message while the reply and correction run.
 * @param latest - The latest conversation.
 * @param update - Saves changes to it.
 * @param reply - Asks for a reply.
 * @returns Ids being checked and the send action.
 */
function useSend(latest: Latest, update: Update, reply: () => Promise<void>) {
  const { checking, check, recheck } = useCheck(latest, update);
  const send = (text: string, source: "voice" | "typed") => {
    const current = latest.current;
    if (current === null) {
      return;
    }
    const learner = learnerMessage(text, source);
    const tutorText = lastTutorText(current.messages);
    update((base) => appendMessage(base, learner));
    // Both calls join the same queue, in this order.
    void reply();
    void check(learner, tutorText, current.level);
  };
  return { checking, send, recheck };
}

/**
 * Queues each reply before its correction check and saves each result as it arrives.
 * @param state - The open conversation and updater.
 * @param modelReady - Whether the language model can generate.
 * @param voice - Voice for reading replies aloud, or null for silence.
 * @returns Conversation state and actions.
 */
function useChat(
  state: ReturnType<typeof useConversation>,
  modelReady: boolean,
  voice: Voice,
): Chat {
  const { conversation, latest, update } = state;
  const { replying, queued, draft, error, reply, stop } = useReply(
    latest,
    update,
    voice,
  );
  const { translating, translateMessage } = useTranslations(latest, update);

  useOpening(modelReady, conversation, reply);
  const { checking, send, recheck } = useSend(latest, update, reply);

  return {
    replying,
    queued,
    draft,
    checking,
    recheck,
    translating,
    error,
    send,
    translateMessage,
    retry: () => void reply(),
    stop,
  };
}

export { useChat, useConversation };
export type { Phase, Translation };
