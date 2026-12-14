// Prompts for the tutor and the parser for its corrections. The tutor's
// replies and the corrections come from separate calls: small models hold a
// conversation better when they are not also correcting.
import { CORRECTION_TYPES, correctionTypeSchema } from "./schemas.ts";
import type { Correction, Feedback, Level, Message } from "./schemas.ts";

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
 * Messages asking the model to check one learner sentence. The reply is a
 * few plain lines rather than JSON: the model decodes only a handful of
 * tokens per second, so every token of JSON syntax and every repeated
 * correct word costs the learner time.
 * @param learnerText - What the learner said or typed.
 * @param tutorText - The tutor's previous message, for context.
 * @param source - Whether the text came from speech or the keyboard.
 * @param level - Learner level.
 * @returns Messages for a plain completion, read by {@link parseFeedback}.
 */
function feedbackMessages(
  learnerText: string,
  tutorText: string,
  source: "voice" | "typed",
  level: Level,
): ChatTurn[] {
  const system = [
    `You correct a ${level} German learner's sentence. Flag only real mistakes, never style.`,
    source === "voice" ? VOICE_RULES : TYPED_RULES,
    "If the sentence is correct, reply exactly: OK",
    "Otherwise reply with the minimally corrected sentence on the first line, then one line per mistake:",
    "wrong -> right | type | reason in at most ten English words",
    `type is one of: ${CORRECTION_TYPES.join(", ")}.`,
    "Example input: Gestern ich habe mit meine Freundin Pizza gegessen",
    "Example reply:",
    "Gestern habe ich mit meiner Freundin Pizza gegessen.",
    "ich habe -> habe ich | word-order | The verb comes second in a main clause.",
    "meine -> meiner | grammar | 'mit' takes the dative.",
  ].join("\n");
  const context = tutorText === "" ? "" : `Tutor asked: ${tutorText}\n`;
  return [
    { role: "system", content: system },
    { role: "user", content: `${context}Learner: ${learnerText}` },
  ];
}

/**
 * Lower-cased words without punctuation, for comparing sentences and
 * finding a correction's words in what the learner said.
 * @param text - Any text.
 * @returns Words joined by single spaces.
 */
function plain(text: string): string {
  return text
    .toLowerCase()
    .replaceAll(/[^\p{L}\p{N}\s]/gu, " ")
    .split(/\s+/u)
    .filter((word) => word !== "")
    .join(" ");
}

/**
 * A trimmed field of a split line, empty when missing.
 * @param parts - The split line.
 * @param index - Field position.
 * @returns The field.
 */
function field(parts: readonly string[], index: number): string {
  return parts[index]?.trim() ?? "";
}

/**
 * Whether a correction changes something the learner actually said.
 * @param wrong - The words to replace.
 * @param fixed - Their replacement.
 * @param original - The learner's sentence.
 * @returns True when the correction is worth showing.
 */
function isUsable(wrong: string, fixed: string, original: string): boolean {
  return (
    wrong !== "" &&
    fixed !== "" &&
    wrong !== fixed &&
    ` ${plain(original)} `.includes(` ${plain(wrong)} `)
  );
}

/**
 * One "wrong -> right | type | reason" line.
 * @param line - A line of model output.
 * @param original - The learner's sentence.
 * @returns The correction, or null when the line is malformed, a no-op, or
 *   names words the learner never used.
 */
function correctionLine(line: string, original: string): Correction | null {
  const sides = line.split("->");
  const wrong = field(sides, 0);
  const parts = field(sides, 1).split("|");
  const fixed = field(parts, 0);
  const type = correctionTypeSchema.safeParse(field(parts, 1).toLowerCase());
  if (!type.success || !isUsable(wrong, fixed, original)) {
    return null;
  }
  return {
    wrong,
    right: fixed,
    type: type.data,
    explanation: parts.slice(2).join("|").trim(),
  };
}

/**
 * Feedback for a corrected first line and the correction lines after it.
 * @param corrected - The model's corrected sentence.
 * @param original - The learner's sentence.
 * @param lines - Every non-empty line of the reply.
 * @returns The feedback; unchanged when nothing really changed.
 */
function feedbackFor(
  corrected: string,
  original: string,
  lines: readonly string[],
): Feedback {
  const corrections = lines
    .filter((line) => line.includes("->"))
    .map((line) => correctionLine(line, original))
    .filter((correction) => correction !== null);
  return plain(corrected) === plain(original) && corrections.length === 0
    ? { corrected: original, corrections: [] }
    : { corrected, corrections };
}

/**
 * Reads the model's corrections. Model output is untrusted, so this never
 * throws: unusable output returns null, which the app shows as "not
 * checked" rather than as a correct sentence. Corrections of words the
 * learner never said, and no-op corrections, are dropped.
 * @param raw - The model's reply.
 * @param original - The learner's sentence.
 * @returns Validated feedback, or null.
 */
function parseFeedback(raw: string, original: string): Feedback | null {
  const lines = raw
    .replaceAll(/```[a-z]*/gu, "")
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line !== "");
  const [first] = lines;
  if (first === undefined) {
    return null;
  }
  if (/^ok\b/iu.test(first)) {
    return { corrected: original, corrections: [] };
  }
  return first.includes("->") ? null : feedbackFor(first, original, lines);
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
  translateMessages,
};
export type { ChatTurn };
