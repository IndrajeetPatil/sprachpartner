import { useCallback, useEffect, useRef, useState } from "react";

import { addVocabulary, getConversation, saveConversation } from "../lib/db.ts";
import { newId } from "../lib/ids.ts";
import {
  checkSentence,
  interrupt,
  streamReply,
  translate,
} from "../lib/llm.ts";
import type { Conversation, Message, VocabEntry } from "../lib/schemas.ts";
import { prefetchSpeech, speak } from "../lib/speech.ts";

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
 * Drives one conversation. The tutor replies first, so the conversation never
 * waits on the correction check, which then runs in the background; every
 * step is saved as it lands.
 * @param id - Conversation id.
 * @param modelReady - Whether the language model can generate.
 * @param readAloud - Voice for reading replies aloud, or null for silence.
 * @returns Conversation state and actions.
 */
function useChat(
  id: string,
  modelReady: boolean,
  readAloud: "natural" | "system" | null,
): Chat {
  const [conversation, setConversation] = useState<
    Conversation | null | undefined
  >(undefined);
  const [replying, setReplying] = useState(false);
  const [draft, setDraft] = useState("");
  const [checking, setChecking] = useState<ReadonlySet<string>>(new Set());
  const [translating, setTranslating] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  // Actions read the latest conversation, not a render's closure.
  const latest = useRef<Conversation | null>(null);
  const speakRef = useRef(readAloud);
  useEffect(() => {
    speakRef.current = readAloud;
  });

  /** Applies a change to the latest conversation and saves it. */
  const update = useCallback(
    async (change: (current: Conversation) => Conversation) => {
      const current = latest.current;
      if (current === null) {
        return;
      }
      const next = change(current);
      latest.current = next;
      setConversation(next);
      await saveConversation(next);
    },
    [],
  );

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

  const reply = useCallback(async () => {
    const current = latest.current;
    if (current === null) {
      return;
    }
    setError(null);
    setReplying(true);
    setDraft("");
    try {
      const natural = speakRef.current === "natural";
      const text = await streamReply(
        current.topic,
        current.level,
        current.messages,
        (partial) => {
          setDraft(partial);
          if (natural) {
            prefetchSpeech(partial, false);
          }
        },
      );
      if (text === "") {
        throw new Error("The tutor returned an empty reply.");
      }
      const message: Message = {
        id: newId(),
        role: "tutor",
        text,
        at: Date.now(),
      };
      await update((base) => ({
        ...base,
        messages: [...base.messages, message],
        updatedAt: Date.now(),
      }));
      if (speakRef.current !== null) {
        void speak(text, speakRef.current === "natural").catch(() => {});
      }
    } catch (caught: unknown) {
      setError(messageOf(caught));
    } finally {
      setReplying(false);
      setDraft("");
    }
  }, [update]);

  const check = useCallback(
    async (
      learner: Message,
      tutorText: string,
      level: Conversation["level"],
    ) => {
      const source = learner.source ?? "typed";
      setChecking((ids) => new Set(ids).add(learner.id));
      try {
        const feedback = await checkSentence(
          learner.text,
          tutorText,
          source,
          level,
        );
        await update((base) => ({
          ...base,
          messages: base.messages.map((message) =>
            message.id !== learner.id
              ? message
              : feedback === null
                ? { ...message, unchecked: true }
                : { ...message, feedback },
          ),
        }));
        const conversationId = latest.current?.id ?? "";
        const entries: VocabEntry[] = (feedback?.corrections ?? []).map(
          (correction) => ({
            id: newId(),
            ...correction,
            example: feedback?.corrected ?? learner.text,
            conversationId,
            at: Date.now(),
          }),
        );
        await addVocabulary(entries);
      } catch {
        await update((base) => ({
          ...base,
          messages: base.messages.map((message) =>
            message.id === learner.id
              ? { ...message, unchecked: true }
              : message,
          ),
        }));
      } finally {
        setChecking((ids) => {
          const next = new Set(ids);
          next.delete(learner.id);
          return next;
        });
      }
    },
    [update],
  );

  // A new conversation opens with the tutor's question.
  const opened = useRef(false);
  useEffect(() => {
    if (modelReady && conversation?.messages.length === 0 && !opened.current) {
      opened.current = true;
      void reply();
    }
  }, [modelReady, conversation, reply]);

  const send = useCallback(
    (text: string, source: "voice" | "typed") => {
      const current = latest.current;
      if (current === null) {
        return;
      }
      const learner: Message = {
        id: newId(),
        role: "learner",
        text,
        source,
        at: Date.now(),
      };
      const tutorText = lastTutorText(current.messages);
      void (async () => {
        await update((base) => ({
          ...base,
          messages: [...base.messages, learner],
          updatedAt: Date.now(),
        }));
        // The reply is queued first so the conversation keeps moving; the
        // check follows on the same model and fills in the corrections.
        const replied = reply();
        const checked = check(learner, tutorText, current.level);
        await Promise.all([replied, checked]);
      })();
    },
    [check, reply, update],
  );

  const translateMessage = useCallback(
    (messageId: string) => {
      const target = latest.current?.messages.find(
        (message) => message.id === messageId,
      );
      if (target === undefined) {
        return;
      }
      setTranslating((all) => ({ ...all, [messageId]: "" }));
      const forget = () =>
        setTranslating((all) =>
          Object.fromEntries(
            Object.entries(all).filter(([key]) => key !== messageId),
          ),
        );
      translate(target.text, (partial) =>
        setTranslating((all) => ({ ...all, [messageId]: partial })),
      )
        .then(async (translation) => {
          await update((base) => ({
            ...base,
            messages: base.messages.map((message) =>
              message.id === messageId ? { ...message, translation } : message,
            ),
          }));
        })
        .catch((caught: unknown) => setError(messageOf(caught)))
        .finally(forget);
    },
    [update],
  );

  const retry = useCallback(() => {
    void reply();
  }, [reply]);

  return {
    conversation,
    replying,
    draft,
    checking,
    translating,
    error,
    send,
    translateMessage,
    retry,
    stop: interrupt,
  };
}

export { useChat };
