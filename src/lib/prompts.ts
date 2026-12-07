// Prompts for the tutor and parsers for its structured output. The tutor's
// replies and the corrections come from separate calls: small models hold a
// conversation better when they are not also producing JSON.
import { feedbackSchema } from "./schemas.ts";
import type { Feedback, Level, Message } from "./schemas.ts";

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

const FEEDBACK_EXAMPLE = JSON.stringify({
  corrected: "Gestern bin ich mit meiner Freundin ins Kino gegangen.",
  corrections: [
    {
      wrong: "habe",
      right: "bin",
      type: "grammar",
      explanation: "Verbs of motion like 'gehen' form the Perfekt with 'sein'.",
    },
    {
      wrong: "meine",
      right: "meiner",
      type: "grammar",
      explanation: "'mit' takes the dative: 'mit meiner Freundin'.",
    },
    {
      wrong: "in das Kino",
      right: "ins Kino",
      type: "vocabulary",
      explanation: "'in das' is normally contracted to 'ins'.",
    },
  ],
});

const VOICE_RULES = [
  "The sentence was transcribed from the learner's speech by speech recognition, so:",
  "- Ignore punctuation and capitalisation entirely.",
  "- If a word is a real German word that makes no sense in context but sounds like a word that fits (for example 'Kirche' where 'Küche' fits, or 'Schiff' where 'schief' fits), the learner probably mispronounced it: correct it with type \"pronunciation\" and explain which sound to fix.",
].join("\n");

const TYPED_RULES =
  'The sentence was typed. Flag misspellings and wrongly capitalised nouns as type "spelling". Ignore missing final punctuation.';

/**
 * Messages asking the model to check one learner sentence.
 * @param learnerText - What the learner said or typed.
 * @param tutorText - The tutor's previous message, for context.
 * @param source - Whether the text came from speech or the keyboard.
 * @param level - Learner level.
 * @returns Messages for a JSON-mode completion.
 */
function feedbackMessages(
  learnerText: string,
  tutorText: string,
  source: "voice" | "typed",
  level: Level,
): ChatTurn[] {
  const system = [
    `You are a meticulous German teacher checking what a ${level} learner said in a conversation.`,
    "Return JSON with two fields:",
    "- \"corrected\": the learner's sentence with the smallest changes that make it correct, natural German. Keep the learner's words, word choice, and meaning wherever they are already correct. If nothing is wrong, repeat the sentence unchanged.",
    '- "corrections": one entry per mistake, with "wrong" (the exact words the learner used), "right" (the replacement), "type" (grammar, vocabulary, pronunciation, spelling, or word-order), and "explanation" (one short sentence in English). Use an empty list when nothing is wrong.',
    'Only flag real mistakes, never stylistic preferences. Use "vocabulary" when a word is wrong, unidiomatic, or English.',
    source === "voice" ? VOICE_RULES : TYPED_RULES,
    "Example for 'Gestern habe ich mit meine Freundin in das Kino gegangen':",
    FEEDBACK_EXAMPLE,
  ].join("\n");
  const context =
    tutorText === "" ? "" : `The tutor had just asked: "${tutorText}"\n`;
  return [
    { role: "system", content: system },
    {
      role: "user",
      content: `${context}Learner's sentence: "${learnerText}"\nReply with the JSON object only, no other text.`,
    },
  ];
}

/**
 * The JSON object in a model reply, ignoring code fences or chatter around it.
 * @param raw - Model output.
 * @returns The text from the first "{" to the last "}", or null.
 */
function jsonObject(raw: string): string | null {
  const start = raw.indexOf("{");
  const end = raw.lastIndexOf("}");
  return start === -1 || end <= start ? null : raw.slice(start, end + 1);
}

/**
 * Parses and cleans the model's feedback. Model output is untrusted, so this
 * never throws: unusable output returns null, which the app shows as
 * "not checked" rather than as a correct sentence.
 * @param raw - The model's reply.
 * @param original - The learner's sentence, used when no correction is given.
 * @returns Validated feedback, or null.
 */
function parseFeedback(raw: string, original: string): Feedback | null {
  const json = jsonObject(raw);
  if (json === null) {
    return null;
  }
  let data: unknown = null;
  try {
    data = JSON.parse(json);
  } catch {
    return null;
  }
  const parsed = feedbackSchema.safeParse(data);
  if (!parsed.success) {
    return null;
  }
  const corrections = parsed.data.corrections.filter(
    (correction) =>
      correction.wrong.trim() !== correction.right.trim() &&
      correction.right.trim() !== "",
  );
  const corrected = parsed.data.corrected.trim();
  return {
    corrected: corrected === "" ? original : corrected,
    corrections,
  };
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
