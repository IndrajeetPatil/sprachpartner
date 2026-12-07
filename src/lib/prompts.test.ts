import { describe, expect, test } from "vite-plus/test";

import {
  HISTORY_WINDOW,
  START_CUE,
  feedbackMessages,
  parseFeedback,
  replyMessages,
  translateMessages,
  tutorSystemPrompt,
} from "./prompts.ts";
import type { Message } from "./schemas.ts";

/**
 * A test message.
 * @param role - Speaker.
 * @param text - Text.
 * @returns Message.
 */
function message(role: Message["role"], text: string): Message {
  return { id: text, role, text, at: 0 };
}

describe("tutorSystemPrompt", () => {
  test("names the topic and level", () => {
    const prompt = tutorSystemPrompt(" Reisen ", "B2");
    expect(prompt).toContain("„Reisen“");
    expect(prompt).toContain("Niveau des Lernenden: B2");
  });

  test("lets the tutor choose when no topic is given", () => {
    expect(tutorSystemPrompt("", "A2")).toContain(
      "Wähle selbst ein alltägliches Thema",
    );
  });
});

describe("replyMessages", () => {
  test("opens with a cue so turns alternate", () => {
    const turns = replyMessages("Essen", "B1", []);
    expect(turns.map((turn) => turn.role)).toStrictEqual(["system", "user"]);
    expect(turns[1]?.content).toBe(START_CUE);
  });

  test("maps roles and keeps only the recent window", () => {
    const history = Array.from({ length: HISTORY_WINDOW + 4 }, (_, index) =>
      message(index % 2 === 0 ? "tutor" : "learner", `m${index}`),
    );
    const turns = replyMessages("", "B1", history);
    expect(turns.at(-1)).toStrictEqual({
      role: "user",
      content: `m${HISTORY_WINDOW + 3}`,
    });
    expect(turns[1]?.role).toBe("user");
    expect(turns.length).toBeLessThanOrEqual(HISTORY_WINDOW + 2);
  });
});

describe("feedbackMessages", () => {
  test("uses speech rules for voice input and includes the tutor's question", () => {
    const [system, user] = feedbackMessages(
      "Ich koche",
      "Was machst du?",
      "voice",
      "B1",
    );
    expect(system?.content).toContain("pronunciation mistake");
    expect(system?.content).toContain("ignore punctuation");
    expect(user?.content).toBe(
      "Tutor asked: Was machst du?\nLearner: Ich koche",
    );
  });

  test("uses spelling rules for typed input", () => {
    const [system, user] = feedbackMessages("ich koche", "", "typed", "A2");
    expect(system?.content).toContain("lowercase nouns as spelling");
    expect(system?.content).toContain("A2");
    expect(user?.content).toBe("Learner: ich koche");
  });
});

describe("parseFeedback", () => {
  test("reads the corrected sentence and one correction per line", () => {
    const raw = [
      "Gestern habe ich mit meinen Freunden gespielt.",
      "ich habe -> habe ich | word-order | Verb second.",
      "meine -> meinen | Grammar | 'mit' takes the dative | always",
    ].join("\n");
    expect(
      parseFeedback(raw, "Gestern ich habe mit meine Freunde gespielt"),
    ).toStrictEqual({
      corrected: "Gestern habe ich mit meinen Freunden gespielt.",
      corrections: [
        {
          wrong: "ich habe",
          right: "habe ich",
          type: "word-order",
          explanation: "Verb second.",
        },
        {
          wrong: "meine",
          right: "meinen",
          type: "grammar",
          explanation: "'mit' takes the dative | always",
        },
      ],
    });
  });

  test("treats OK as a correct sentence", () => {
    expect(parseFeedback("OK.", "Hallo")).toStrictEqual({
      corrected: "Hallo",
      corrections: [],
    });
  });

  test("drops no-op, unknown-type, and invented corrections", () => {
    const raw = [
      "```",
      "Ich habe Kopfschmerzen.",
      "Kopfschmerzen -> Kopfschmerzen | spelling | fine",
      "schmerzen -> Schmerzen | spelling | Nouns are capitalised.",
      "habe -> hab | style | casual",
      "-> habe | grammar | empty",
      "```",
    ].join("\n");
    expect(parseFeedback(raw, "Ich habe Kopfschmerzen")).toStrictEqual({
      corrected: "Ich habe Kopfschmerzen",
      corrections: [],
    });
  });

  test("keeps a changed sentence even when no correction line survives", () => {
    expect(
      parseFeedback("Ich bin gegangen.", "Ich habe gegangen"),
    ).toStrictEqual({
      corrected: "Ich bin gegangen.",
      corrections: [],
    });
  });

  test("returns null for unusable output instead of claiming no mistakes", () => {
    expect(parseFeedback("", "Hallo")).toBeNull();
    expect(parseFeedback("```\n```", "Hallo")).toBeNull();
    expect(
      parseFeedback("hallo -> Hallo | spelling | Capital.", "hallo"),
    ).toBeNull();
  });
});

describe("translateMessages", () => {
  test("passes the text through as the user turn", () => {
    expect(translateMessages("Guten Tag").at(-1)).toStrictEqual({
      role: "user",
      content: "Guten Tag",
    });
  });
});
