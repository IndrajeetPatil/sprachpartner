import type { RefObject } from "react";

import { addVocabulary } from "../lib/db.ts";
import { newId } from "../lib/ids.ts";
import { checkSentence, streamReply } from "../lib/llm.ts";
import type {
  Conversation,
  Feedback,
  Message,
  VocabEntry,
} from "../lib/schemas.ts";
import { prefetchSpeech, speak } from "../lib/speech.ts";

type Voice = "natural" | "system" | null;
type Update = (change: (current: Conversation) => Conversation) => void;
type Latest = RefObject<Conversation | null>;

type Phase = "queued" | "running";
type Checks = ReadonlyMap<string, Phase>;
type Translation = { phase: Phase; text: string } | { phase: "failed" };

interface Chat {
  /** The tutor is writing; the learner waits for the question. */
  replying: boolean;
  queued: boolean;
  /** The tutor's reply as it streams in. */
  draft: string;
  /** Pending correction checks by learner message. */
  checking: Checks;
  /** Pending and failed translations by tutor message. */
  translating: Readonly<Record<string, Translation>>;
  error: string | null;
  recheck: (message: Message) => void;
  send: (text: string, source: "voice" | "typed") => void;
  translateMessage: (id: string) => void;
  retry: () => void;
  stop: () => void;
}

interface ReplyRun {
  signal: AbortSignal;
  onStart: () => void;
  onDraft: (text: string) => void;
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
 * A map without one id.
 * @param ids - The pending checks.
 * @param id - The id to drop.
 * @returns A copy without it.
 */
function withoutId(ids: Checks, id: string): Checks {
  const next = new Map(ids);
  next.delete(id);
  return next;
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

/** Ignore any remaining chunks when a stopped generation drains. */
async function answer(
  current: Conversation,
  run: ReplyRun,
  update: Update,
  voice: RefObject<Voice>,
): Promise<void> {
  const text = await streamReply({
    topic: current.topic,
    level: current.level,
    messages: current.messages,
    signal: run.signal,
    onStart: run.onStart,
    onText: (partial) => {
      if (run.signal.aborted) return;
      run.onDraft(partial);
      if (voice.current === "natural") prefetchSpeech(partial, false);
    },
  });
  if (run.signal.aborted) return;
  const message = tutorMessage(text);
  update((base) => appendMessage(base, message));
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
  onStart: () => void,
): Promise<void> {
  const feedback = await checkSentence(
    learner.text,
    tutorText,
    learner.source ?? "typed",
    level,
    learner.unchecked === true,
    onStart,
  );
  update((base) =>
    changeMessage(base, learner.id, (message) =>
      typeof feedback === "string"
        ? { ...message, unchecked: true, checkFailure: feedback }
        : { ...message, feedback, unchecked: false, checkFailure: undefined },
    ),
  );
  if (typeof feedback !== "string") {
    const conversationId = idOf(latest);
    if (conversationId !== "") {
      await addVocabulary(vocabularyEntries(feedback, conversationId));
    }
  }
}

export {
  answer,
  appendMessage,
  assess,
  changeMessage,
  lastTutorText,
  learnerMessage,
  messageOf,
  withoutId,
  withoutKey,
};
export type {
  Chat,
  Checks,
  Latest,
  Phase,
  ReplyRun,
  Translation,
  Update,
  Voice,
};
