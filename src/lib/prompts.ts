// Prompts for the tutor and the parser for its corrections. The tutor's
// replies and the corrections come from separate calls: small models hold a
// conversation better when they are not also correcting.
import {
  CORRECTION_TYPES,
  correctionSchema,
  feedbackSchema,
} from "./schemas.ts";
import type { Correction, Feedback, Level, Message } from "./schemas.ts";
import { splitSentences } from "./sentences.ts";

interface ChatTurn {
  role: "system" | "user" | "assistant";
  content: string;
}

const LEVEL_GUIDE: Record<Level, string> = {
  A2: "Sprich sehr einfach: kurze Hauptsätze, häufige Alltagswörter, Präsens und Perfekt.",
  B1: "Sprich einfach und klar: alltägliche Wörter, ab und zu ein Nebensatz.",
  B2: "Sprich natürlich: normale Alltagssprache mit Nebensätzen und Redewendungen.",
  C1: "Sprich wie mit einem Muttersprachler: idiomatisch, abwechslungsreich, auch anspruchsvoller Wortschatz.",
};

/** How many recent messages the tutor sees; older turns fall out of context. */
const HISTORY_WINDOW = 12;

const START_CUE = "(Beginne das Gespräch.)";

/**
 * The tutor's persona for one conversation.
 * @param topic - What the learner wants to talk about; empty lets the tutor choose.
 * @param level - The learner's CEFR level.
 * @returns The system prompt, in German so the model stays in German.
 */
function tutorSystemPrompt(topic: string, level: Level): string {
  const subject =
    topic.trim() === ""
      ? "Wähle selbst ein alltägliches Thema (zum Beispiel Wochenende, Essen, Arbeit oder Reisen) und nenne es in deiner ersten Nachricht."
      : `Das Thema ist: „${topic.trim()}“. Bleib bei diesem Thema; schon deine erste Frage muss direkt dazu passen.`;
  return [
    "Du bist ein freundlicher, neugieriger Gesprächspartner, der mit einem Deutschlernenden ein lockeres Gespräch führt.",
    subject,
    `Niveau des Lernenden: ${level}. ${LEVEL_GUIDE[level]}`,
    "Regeln:",
    "- Antworte immer nur auf Deutsch.",
    "- Schreibe höchstens zwei oder drei kurze Sätze.",
    "- Reagiere kurz auf das, was der Lernende gesagt hat, und stelle dann genau eine offene Frage, damit er weitersprechen kann.",
    "- Korrigiere keine Fehler; das passiert separat.",
    "- Wenn der Lernende ein Wort auf Englisch sagt, nenne beiläufig das deutsche Wort.",
    "- Keine Listen, keine Emojis, kein Markdown.",
  ].join("\n");
}

/**
 * Chat history for the next tutor reply: the persona, then the recent turns.
 * The opening cue keeps user and assistant turns alternating for chat
 * templates that require it.
 * @param topic - Conversation topic.
 * @param level - Learner level.
 * @param messages - Conversation so far.
 * @returns Messages for the chat completion.
 */
function replyMessages(
  topic: string,
  level: Level,
  messages: readonly Message[],
): ChatTurn[] {
  const recent = messages.slice(-HISTORY_WINDOW);
  const turns: ChatTurn[] = recent.map((message) => ({
    role: message.role === "tutor" ? "assistant" : "user",
    content: message.text,
  }));
  if (turns[0]?.role !== "user") {
    turns.unshift({ role: "user", content: START_CUE });
  }
  return [
    { role: "system", content: tutorSystemPrompt(topic, level) },
    ...turns,
  ];
}

const VOICE_RULES =
  "It came from speech recognition: ignore punctuation and capitalisation. A real word that makes no sense where a similar-sounding word fits (Kirche for Küche, Schiff for schief) is a pronunciation mistake.";

const TYPED_RULES =
  "It was typed: flag misspellings and lowercase nouns as spelling. Ignore missing final punctuation.";

/**
 * Messages asking the model to check one learner message. The reply is a
 * few plain lines rather than JSON: the model decodes only a handful of
 * tokens per second, so every token of JSON syntax and every repeated
 * correct word costs the learner time.
 * @param learnerText - What the learner said or typed.
 * @param tutorText - The tutor's previous message, for context.
 * @param source - Whether the text came from speech or the keyboard.
 * @param level - Learner level.
 * @param retry - Give a different example on a second attempt.
 * @returns Messages for a plain completion, read by {@link parseFeedback}.
 */
function feedbackMessages(
  learnerText: string,
  tutorText: string,
  source: "voice" | "typed",
  level: Level,
  retry = false,
): ChatTurn[] {
  const system = [
    `You correct a ${level} German learner's message. Check every sentence. Flag only real mistakes, never style.`,
    source === "voice" ? VOICE_RULES : TYPED_RULES,
    "If the entire message is correct, reply exactly: OK",
    "Otherwise output ONLY one line per mistake. Never rewrite the message.",
    "Copy the shortest unique phrase from the learner exactly (1–5 words). Keep every fact. Use a nearby word for insertions or deletions.",
    "Format:",
    "wrong -> right | type | reason in at most ten English words",
    `type is one of: ${CORRECTION_TYPES.join(", ")}.`,
    "Example input: Gestern ich habe mit meine Freundin Pizza gegessen",
    "Example reply:",
    "ich habe -> habe ich | word-order | The verb comes second in a main clause.",
    "meine -> meiner | grammar | 'mit' takes the dative.",
  ].join("\n");
  const reminder = retry
    ? "\nReturn just OK or short edits like: eine Buch -> ein Buch | grammar | Buch is neuter."
    : "";
  const context = tutorText === "" ? "" : `Tutor asked: ${tutorText}\n`;
  return [
    { role: "system", content: system },
    { role: "user", content: `${context}Learner: ${learnerText}${reminder}` },
  ];
}

// Only short, single-clause substitutions can reach the diff. In particular,
// neither a rewritten sentence nor an explanation is a replacement.
const PHRASE = /^[\p{L}\p{M}\p{N}]+(?:[-’' ][\p{L}\p{M}\p{N}]+)*$/u;

function localEdit(wrong: string, right: string): boolean {
  const before = wrong.split(" ").length;
  const after = right.split(" ").length;
  return (
    PHRASE.test(wrong) &&
    PHRASE.test(right) &&
    Math.max(before, after) <= 5 &&
    Math.abs(before - after) <= 1
  );
}

function correctionLine(line: string): Correction | null {
  const [pair = "", category = "", ...reason] = line.split("|");
  const [wrong = "", right = "", extra] = pair
    .split(/->|→/u)
    .map((part) => part.trim());
  if (extra !== undefined || wrong === right || !localEdit(wrong, right)) {
    return null;
  }
  const parsed = correctionSchema.safeParse({
    wrong,
    right,
    type: category.trim().toLowerCase(),
    explanation: reason.join("|").trim(),
  });
  return parsed.success ? parsed.data : null;
}

interface Edit {
  start: number;
  end: number;
  correction: Correction;
}

/** Find exactly one whole phrase, always in the untouched original. */
function locate(original: string, correction: Correction): Edit | null {
  // PHRASE excludes all regular expression metacharacters.
  const boundary = String.raw`[\p{L}\p{M}\p{N}’'-]`;
  const pattern = new RegExp(
    `(?<!${boundary})${correction.wrong}(?!${boundary})`,
    "gu",
  );
  const match = pattern.exec(original);
  if (!match) {
    return null;
  }
  const start = match.index;
  pattern.lastIndex = start + 1;
  return pattern.test(original)
    ? null
    : { start, end: start + correction.wrong.length, correction };
}

/** Apply from right to left so earlier offsets remain valid. */
function applyEdits(original: string, edits: Edit[]): Feedback | null {
  if (edits.length === 0) {
    return null;
  }
  let corrected = original;
  let limit = original.length;
  const corrections: Correction[] = [];
  for (const { start, end, correction } of edits.toSorted(
    (a, b) => b.start - a.start,
  )) {
    if (end > limit) {
      return null;
    }
    corrected =
      corrected.slice(0, start) + correction.right + corrected.slice(end);
    corrections.unshift(correction);
    limit = start;
  }
  const parsed = feedbackSchema.safeParse({ corrected, corrections });
  return parsed.success ? parsed.data : null;
}

/** Only an explicit, standalone OK can mark the message correct. */
function parseFeedback(raw: string, original: string): Feedback | null {
  const lines = raw
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line !== "" && !/^```[a-z]*$/iu.test(line));
  if (lines.length === 1 && /^ok[.!]?$/iu.test(lines[0] ?? "")) {
    const parsed = feedbackSchema.safeParse({
      corrected: original,
      corrections: [],
    });
    return parsed.success ? parsed.data : null;
  }
  const edits = lines
    .map(correctionLine)
    .filter((correction) => correction !== null)
    .map((correction) => locate(original, correction))
    .filter((edit) => edit !== null);
  return applyEdits(original, edits);
}

function unsafeRewrite(text: string, corrected: string): boolean {
  return (
    (/[|→]|->/u.test(corrected) && !/[|→]|->/u.test(text)) ||
    splitSentences(corrected).length < splitSentences(text).length
  );
}

/** A saved rewrite that lost sentences or leaked markup needs a fresh check. */
function restoreCheck(message: Message): Message {
  const { feedback, text } = message;
  if (message.role !== "learner") {
    return message;
  }
  if (feedback === undefined) {
    return { ...message, unchecked: true };
  }
  const { corrected } = feedback;
  if (unsafeRewrite(text, corrected)) {
    return {
      ...message,
      feedback: undefined,
      unchecked: true,
      checkFailure: "format",
    };
  }
  return message;
}

/**
 * Messages asking for an English translation of one tutor message.
 * @param text - German text.
 * @returns Messages for a plain completion.
 */
function translateMessages(text: string): ChatTurn[] {
  return [
    {
      role: "system",
      content:
        "Translate the user's German text into natural British English. Reply with the translation only.",
    },
    { role: "user", content: text },
  ];
}

export {
  HISTORY_WINDOW,
  START_CUE,
  tutorSystemPrompt,
  replyMessages,
  feedbackMessages,
  parseFeedback,
  restoreCheck,
  translateMessages,
};
export type { ChatTurn };
