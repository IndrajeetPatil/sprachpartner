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
    expect(system?.content).toContain("pronunciation");
    expect(system?.content).toContain("Ignore punctuation");
    expect(user?.content).toContain('"Was machst du?"');
    expect(user?.content).toContain('"Ich koche"');
  });

  test("uses spelling rules for typed input", () => {
    const [system, user] = feedbackMessages("ich koche", "", "typed", "A2");
    expect(system?.content).toContain('"spelling"');
    expect(user?.content).not.toContain("tutor had just asked");
  });
});

describe("parseFeedback", () => {
  test("accepts valid feedback and drops no-op corrections", () => {
    const raw = JSON.stringify({
      corrected: " Ich bin gegangen. ",
      corrections: [
        { wrong: "habe", right: "bin", type: "grammar", explanation: "sein" },
        {
          wrong: "gegangen",
          right: "gegangen",
          type: "grammar",
          explanation: "",
        },
        { wrong: "x", right: " ", type: "spelling", explanation: "" },
      ],
    });
    expect(parseFeedback(raw, "Ich habe gegangen")).toStrictEqual({
      corrected: "Ich bin gegangen.",
      corrections: [
        { wrong: "habe", right: "bin", type: "grammar", explanation: "sein" },
      ],
    });
  });

  test("returns null for unusable output instead of claiming no mistakes", () => {
    expect(parseFeedback("not json", "Hallo")).toBeNull();
    expect(parseFeedback("{ broken }", "Hallo")).toBeNull();
    expect(parseFeedback('{"corrected": 3}', "Hallo")).toBeNull();
  });

  test("reads JSON wrapped in code fences or chatter", () => {
    const raw =
      'Here you go:\n```json\n{"corrected": "Hallo!", "corrections": []}\n```';
    expect(parseFeedback(raw, "Hallo")).toStrictEqual({
      corrected: "Hallo!",
      corrections: [],
    });
  });

  test("keeps the original when the correction is empty", () => {
    expect(
      parseFeedback('{"corrected": "", "corrections": []}', "Hallo")?.corrected,
    ).toBe("Hallo");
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
