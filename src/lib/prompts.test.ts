import { describe, expect, test } from "vite-plus/test";

import {
  HISTORY_WINDOW,
  START_CUE,
  feedbackMessages,
  parseFeedback,
  replyMessages,
  restoreCheck,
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

  test("gives a fresh example when retrying a deterministic check", () => {
    expect(
      feedbackMessages("Hallo", "", "voice", "A2", true).at(-1)?.content,
    ).toContain("Return just OK");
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
      "meine Freunde -> meinen Freunden | Grammar | 'mit' takes the dative | always",
    ].join("\n");
    expect(
      parseFeedback(raw, "Gestern ich habe mit meine Freunde gespielt."),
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
          wrong: "meine Freunde",
          right: "meinen Freunden",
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

  test("anchors edits even when the model omits the rest of the answer", () => {
    const original = "Meine Fahrrad ist neu. Ich fahre damit zur Arbeit.";
    const edit = "Meine → Mein | grammar | Fahrrad is neuter.";
    const feedback = parseFeedback(edit, original);
    expect(feedback?.corrected).toBe(
      "Mein Fahrrad ist neu. Ich fahre damit zur Arbeit.",
    );
    expect(
      parseFeedback(`Mein Fahrrad ist neu.\n${edit}`, original),
    ).toStrictEqual(feedback);
    expect(parseFeedback("Mein Fahrrad ist neu.", original)).toBeNull();
    expect(
      parseFeedback("Mein Fahrrad ist neu | grammar | bad", original),
    ).toBeNull();
  });

  test("preserves punctuation and applies only grounded corrections", () => {
    const raw = [
      "```text",
      "schön → schöner | grammar | Adjective ending.",
      "schön -> schön | spelling | fine",
      "schön -> hübsch | style | casual",
      "eine -> einen | grammar | invented",
      "tag -> Tag | spelling | Noun.",
      "```",
    ].join("\n");
    const result = parseFeedback(
      raw,
      "Was für ein schöner Morgen! Ein schön tag.",
    );
    expect(result?.corrected).toBe(
      "Was für ein schöner Morgen! Ein schöner Tag.",
    );
    expect(result?.corrections).toHaveLength(2);
  });

  test.each([
    "",
    "```\n```",
    "OK but wrong",
    "OK\nunknown",
    "Hallo",
    "Hallo -> Hallo | grammar | noop",
    "Ha -> Hi | spelling | substring",
    "Hallo -> | vocabulary | empty",
    "Hallo -> . | vocabulary | empty",
    "Hallo -> Hi -> Hey | spelling | multiple",
    "Hallo -> Hi | style | unknown",
    "Hallo -> Hi | grammar | first\nHallo -> Hey | grammar | second",
  ])("returns null for unusable output %s", (raw) => {
    expect(parseFeedback(raw, "Hallo")).toBeNull();
  });

  test("rejects ambiguous, overlapping, and cross-sentence edits", () => {
    expect(
      parseFeedback("zu -> zur | grammar | article", "zu Fuß zu Arbeit"),
    ).toBeNull();
    expect(
      parseFeedback(
        "zu Fuß -> mit dem Rad | vocabulary | test\nFuß -> Bus | vocabulary | test",
        "zu Fuß",
      ),
    ).toBeNull();
    expect(
      parseFeedback(
        "Brot. Ich -> Brot | grammar | test",
        "Ich esse Brot. Ich gehe.",
      ),
    ).toBeNull();
    expect(
      parseFeedback(
        "ich esse heute noch ein Brot -> ja | grammar | test",
        "ich esse heute noch ein Brot",
      ),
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

test("reopens interrupted checks and unsafe saved rewrites for retry", () => {
  const learner = message("learner", "Ein Tag. Zwei Tage.");
  expect(restoreCheck(learner).unchecked).toBe(true);
  for (const corrected of [
    "Ein Tag.",
    "Ein Tag. Zwei Tage | grammar | reason",
  ]) {
    const restored = restoreCheck({
      ...learner,
      feedback: { corrected, corrections: [] },
    });
    expect(restored.feedback).toBeUndefined();
    expect(restored.checkFailure).toBe("format");
  }
  const safe = {
    ...learner,
    feedback: { corrected: "Ein Tag! Zwei Tage.", corrections: [] },
  };
  expect(restoreCheck(safe)).toBe(safe);
  const tutor = message("tutor", "Hallo");
  expect(restoreCheck(tutor)).toBe(tutor);
});
