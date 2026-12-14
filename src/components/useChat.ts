import { useEffect, useRef, useState } from "react";
import type { RefObject } from "react";

import { addVocabulary, getConversation, saveConversation } from "../lib/db.ts";
import { newId } from "../lib/ids.ts";
import {
  checkSentence,
  interrupt,
  streamReply,
  translate,
} from "../lib/llm.ts";
import type {
  Conversation,
  Feedback,
  Message,
  VocabEntry,
} from "../lib/schemas.ts";
import { prefetchSpeech, speak } from "../lib/speech.ts";
import { useLatest } from "./useLatest.ts";

type Voice = "natural" | "system" | null;
type Update = (
  change: (current: Conversation) => Conversation,
) => Promise<void>;
type Latest = RefObject<Conversation | null>;

interface Chat {
  conversation: Conversation | null | undefined;
  /** The tutor is writing; the learner waits for the question. */
  replying: boolean;
  /** The tutor's reply as it streams in. */
  draft: string;
  /** Ids of learner messages whose correction check is still running. */
  checking: ReadonlySet<string>;
  /** Translations in progress, by message id; empty until text arrives. */
  translating: Readonly<Record<string, string>>;
  error: string | null;
  recheck: (message: Message) => void;
  send: (text: string, source: "voice" | "typed") => void;
  translateMessage: (id: string) => void;
  retry: () => void;
  stop: () => void;
}

/**
 * The tutor's most recent message.
 * @param messages - Conversation.
 * @returns Its text, or empty.
 */
function lastTutorText(messages: readonly Message[]): string {
  return messages.findLast((message) => message.role === "tutor")?.text ?? "";
}

/**
 * Error text for any thrown value.
 * @param error - Thrown value.
 * @returns Message.
 */
function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

/**
 * The conversation with one more message.
 * @param base - The conversation.
 * @param message - The new message.
 * @returns The updated conversation.
 */
function appendMessage(base: Conversation, message: Message): Conversation {
  return {
    ...base,
    messages: [...base.messages, message],
    updatedAt: Date.now(),
  };
}

/**
 * The conversation with one message changed.
 * @param base - The conversation.
 * @param id - The message to change.
 * @param change - What to do to it.
 * @returns The updated conversation.
 */
function changeMessage(
  base: Conversation,
  id: string,
  change: (message: Message) => Message,
): Conversation {
  return {
    ...base,
    messages: base.messages.map((message) =>
      message.id === id ? change(message) : message,
    ),
  };
}

/**
 * Vocabulary entries for each correction of a learner's sentence.
 * @param feedback - The check's result.
 * @param conversationId - Where the sentence was said.
 * @returns The entries; none when nothing was corrected.
 */
function vocabularyEntries(
  feedback: Feedback,
  conversationId: string,
): VocabEntry[] {
  return feedback.corrections.map((correction) => ({
    id: newId(),
    ...correction,
    example: feedback.corrected,
    conversationId,
    at: Date.now(),
  }));
}

/**
 * The id of the open conversation.
 * @param latest - The latest conversation.
 * @returns Its id, or empty when none is open.
 */
function idOf(latest: Latest): string {
  return latest.current?.id ?? "";
}

/**
 * A new learner message.
 * @param text - What the learner said or typed.
 * @param source - How it was entered.
 * @returns The message.
 */
function learnerMessage(text: string, source: "voice" | "typed"): Message {
  return { id: newId(), role: "learner", text, source, at: Date.now() };
}

/**
 * Streams a tutor reply to the conversation so far.
 * @param current - The conversation.
 * @param onDraft - Receives the reply as it grows.
 * @param prefetch - Whether to start synthesising speech while it streams.
 * @returns The finished reply.
 */
async function streamTutorReply(
  current: Conversation,
  onDraft: (partial: string) => void,
  prefetch: boolean,
): Promise<string> {
  return streamReply(
    current.topic,
    current.level,
    current.messages,
    (partial) => {
      onDraft(partial);
      if (prefetch) {
        prefetchSpeech(partial, false);
      }
    },
  );
}

/**
 * A record without one key.
 * @param record - The record.
 * @param key - The key to drop.
 * @returns A copy without it.
 */
function withoutKey<T>(
  record: Readonly<Record<string, T>>,
  key: string,
): Record<string, T> {
  return Object.fromEntries(
    Object.entries(record).filter(([entry]) => entry !== key),
  );
}

/**
 * Reads a reply aloud when the learner asked for it.
 * @param text - The reply.
 * @param voice - The voice, or null for silence.
 */
function readAloud(text: string, voice: Voice): void {
  if (voice !== null) {
    void speak(text, voice === "natural").catch(() => {});
  }
}

/**
 * A finished tutor reply as a message.
 * @param text - The reply.
 * @returns The message.
 * @throws When the reply is empty.
 */
function tutorMessage(text: string): Message {
  if (text === "") {
    throw new Error("The tutor returned an empty reply.");
  }
  return { id: newId(), role: "tutor", text, at: Date.now() };
}

/**
 * Streams one tutor reply, saves it, and reads it aloud.
 * @param current - The conversation so far.
 * @param onDraft - Receives the reply as it streams.
 * @param update - Saves changes to the conversation.
 * @param voice - The latest voice choice.
 */
async function answer(
  current: Conversation,
  onDraft: (text: string) => void,
  update: Update,
  voice: RefObject<Voice>,
): Promise<void> {
  const text = await streamTutorReply(
    current,
    onDraft,
    voice.current === "natural",
  );
  const message = tutorMessage(text);
  await update((base) => appendMessage(base, message));
  readAloud(text, voice.current);
}

/**
 * Checks one learner sentence, saves the feedback, and collects corrections.
 * @param learner - The learner's message.
 * @param tutorText - The tutor message it answers.
 * @param level - The conversation's level.
 * @param latest - The latest conversation.
 * @param update - Saves changes to it.
 */
async function assess(
  learner: Message,
  tutorText: string,
  level: Conversation["level"],
  latest: Latest,
  update: Update,
): Promise<void> {
  const feedback = await checkSentence(
    learner.text,
    tutorText,
    learner.source ?? "typed",
    level,
    learner.unchecked === true,
  );
  await update((base) =>
    changeMessage(base, learner.id, (message) =>
      typeof feedback === "string"
        ? { ...message, unchecked: true, checkFailure: feedback }
        : { ...message, feedback, unchecked: false, checkFailure: undefined },
    ),
  );
  if (typeof feedback !== "string") {
    await addVocabulary(vocabularyEntries(feedback, idOf(latest)));
  }
}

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

  /** Applies a change to the latest conversation and saves it. */
  const update: Update = async (change) => {
    const current = latest.current;
    if (current === null) {
      return;
    }
    const next = change(current);
    latest.current = next;
    setConversation(next);
    await saveConversation(next);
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

  return { conversation, latest, update };
}

/**
 * Streams the tutor's replies, reading them aloud when asked.
 * @param latest - The latest conversation.
 * @param update - Saves changes to it.
 * @param voice - Voice for reading replies aloud, or null.
 * @returns Reply state and the action that asks for a reply.
 */
function useReply(latest: Latest, update: Update, voice: Voice) {
  const [replying, setReplying] = useState(false);
  const [draft, setDraft] = useState("");
  const [error, setError] = useState<string | null>(null);
  const voiceRef = useLatest(voice);

  const reply = async () => {
    const current = latest.current;
    if (current === null) {
      return;
    }
    setError(null);
    setReplying(true);
    setDraft("");
    await answer(current, setDraft, update, voiceRef)
      .catch((caught: unknown) => setError(messageOf(caught)))
      .finally(() => {
        setReplying(false);
        setDraft("");
      });
  };

  return { replying, draft, error, setError, reply };
}

/**
 * Checks learner sentences in the background and collects corrections.
 * @param latest - The latest conversation.
 * @param update - Saves changes to it.
 * @returns Ids being checked and the check action.
 */
function useCheck(latest: Latest, update: Update) {
  const [checking, setChecking] = useState<ReadonlySet<string>>(new Set());

  const check = async (
    learner: Message,
    tutorText: string,
    level: Conversation["level"],
  ) => {
    setChecking((ids) => new Set(ids).add(learner.id));
    await assess(learner, tutorText, level, latest, update)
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
 * A set without one id.
 * @param ids - The set.
 * @param id - The id to drop.
 * @returns A copy without it.
 */
function withoutId(ids: ReadonlySet<string>, id: string): Set<string> {
  const next = new Set(ids);
  next.delete(id);
  return next;
}

/**
 * Translates tutor messages into English on request.
 * @param latest - The latest conversation.
 * @param update - Saves changes to it.
 * @param onError - Reports a failed translation.
 * @returns Translations in progress and the translate action.
 */
function useTranslations(
  latest: Latest,
  update: Update,
  onError: (message: string) => void,
) {
  const [translating, setTranslating] = useState<Record<string, string>>({});

  const translateMessage = (messageId: string) => {
    const target = latest.current?.messages.find(
      (message) => message.id === messageId,
    );
    if (target === undefined) {
      return;
    }
    const progress = (partial: string) =>
      setTranslating((all) => ({ ...all, [messageId]: partial }));
    progress("");
    translate(target.text, progress)
      .then(async (translation) =>
        update((base) =>
          changeMessage(base, messageId, (message) => ({
            ...message,
            translation,
          })),
        ),
      )
      .catch((caught: unknown) => onError(messageOf(caught)))
      .finally(() => setTranslating((all) => withoutKey(all, messageId)));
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
 * Sends a learner message: saves it, then asks for a reply and a check.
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
    void (async () => {
      await update((base) => appendMessage(base, learner));
      // The reply is queued first so the conversation keeps moving; the
      // check follows on the same model and fills in the corrections.
      const replied = reply();
      const checked = check(learner, tutorText, current.level);
      await Promise.all([replied, checked]);
    })();
  };
  return { checking, send, recheck };
}

/**
 * Drives one conversation. The tutor replies first, so the conversation never
 * waits on the correction check, which then runs in the background; every
 * step is saved as it lands.
 * @param id - Conversation id.
 * @param modelReady - Whether the language model can generate.
 * @param voice - Voice for reading replies aloud, or null for silence.
 * @returns Conversation state and actions.
 */
function useChat(id: string, modelReady: boolean, voice: Voice): Chat {
  const { conversation, latest, update } = useConversation(id);
  const { replying, draft, error, setError, reply } = useReply(
    latest,
    update,
    voice,
  );
  const { translating, translateMessage } = useTranslations(
    latest,
    update,
    setError,
  );

  useOpening(modelReady, conversation, reply);
  const { checking, send, recheck } = useSend(latest, update, reply);

  return {
    conversation,
    replying,
    draft,
    checking,
    recheck,
    translating,
    error,
    send,
    translateMessage,
    retry: () => void reply(),
    stop: interrupt,
  };
}

export { useChat };
