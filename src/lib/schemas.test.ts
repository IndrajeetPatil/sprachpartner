import { describe, expect, test } from "vite-plus/test";

import { ASR_OPTIONS, LLM_OPTIONS } from "./models.ts";
import {
  MAX_MESSAGE_LENGTH,
  conversationSchema,
  correctionSchema,
  feedbackSchema,
  levelSchema,
  messageTextSchema,
  settingsSchema,
  themeSchema,
  vocabEntrySchema,
} from "./schemas.ts";

const VALID_LLM = LLM_OPTIONS[0]?.id ?? "";
const VALID_ASR = ASR_OPTIONS[0]?.id ?? "";

function validCorrection() {
  return {
    wrong: "ich habe",
    right: "habe ich",
    type: "word-order" as const,
    explanation: "Verb second in a main clause.",
  };
}

function validFeedback() {
  return {
    corrected: "Gestern habe ich Pizza gegessen.",
    corrections: [validCorrection()],
  };
}

function validMessage() {
  return {
    id: "m",
    role: "learner" as const,
    text: "Gestern ich habe Pizza gegessen.",
    at: 1,
    source: "voice" as const,
    feedback: validFeedback(),
  };
}

function validConversation() {
  return {
    id: "a",
    topic: "",
    level: "B1" as const,
    model: "m",
    createdAt: 1,
    updatedAt: 2,
    messages: [validMessage()],
  };
}

function validVocabEntry() {
  return {
    id: "v1",
    wrong: "ich habe",
    right: "habe ich",
    type: "word-order" as const,
    explanation: "Verb second in a main clause.",
    example: "Gestern habe ich Pizza gegessen.",
    conversationId: "a",
    at: 100,
  };
}

function validSettings() {
  return {
    llmModel: VALID_LLM,
    asrModel: VALID_ASR,
    level: "B1" as const,
    speakReplies: false,
    voice: "natural" as const,
  };
}

describe("schemas", () => {
  test("accept valid records and freeze parsed outputs", () => {
    const conversation = conversationSchema.parse(validConversation());
    const vocab = vocabEntrySchema.parse(validVocabEntry());
    const settings = settingsSchema.parse(validSettings());

    expect(Object.isFrozen(conversation)).toBe(true);
    expect(Object.isFrozen(conversation.messages)).toBe(true);
    expect(Object.isFrozen(conversation.messages[0])).toBe(true);
    expect(Object.isFrozen(conversation.messages[0]?.feedback)).toBe(true);
    expect(
      Object.isFrozen(conversation.messages[0]?.feedback?.corrections),
    ).toBe(true);
    expect(Object.isFrozen(vocab)).toBe(true);
    expect(Object.isFrozen(settings)).toBe(true);
  });

  test("reject extra keys across all strict object schemas", () => {
    expect(
      correctionSchema.safeParse({ ...validCorrection(), extra: 1 }).success,
    ).toBe(false);
    expect(
      feedbackSchema.safeParse({ ...validFeedback(), extra: 1 }).success,
    ).toBe(false);
    expect(
      conversationSchema.safeParse({
        ...validConversation(),
        messages: [{ ...validMessage(), extra: 1 }],
      }).success,
    ).toBe(false);
    expect(
      conversationSchema.safeParse({ ...validConversation(), extra: 1 })
        .success,
    ).toBe(false);
    expect(
      vocabEntrySchema.safeParse({ ...validVocabEntry(), extra: 1 }).success,
    ).toBe(false);
    expect(
      settingsSchema.safeParse({ ...validSettings(), extra: 1 }).success,
    ).toBe(false);
  });

  test("reject invalid timestamps", () => {
    for (const bad of [Number.NaN, Number.POSITIVE_INFINITY, -1]) {
      expect(
        conversationSchema.safeParse({
          ...validConversation(),
          createdAt: bad,
        }).success,
      ).toBe(false);
      expect(
        conversationSchema.safeParse({
          ...validConversation(),
          updatedAt: bad,
        }).success,
      ).toBe(false);
      expect(
        conversationSchema.safeParse({
          ...validConversation(),
          messages: [{ ...validMessage(), at: bad }],
        }).success,
      ).toBe(false);
      expect(
        vocabEntrySchema.safeParse({ ...validVocabEntry(), at: bad }).success,
      ).toBe(false);
    }
    expect(
      conversationSchema.safeParse({
        ...validConversation(),
        createdAt: 0,
        updatedAt: 0,
      }).success,
    ).toBe(true);
  });

  test("enforce non-empty stored strings while preserving long historical records", () => {
    const longText = "x".repeat(MAX_MESSAGE_LENGTH + 500);
    expect(
      conversationSchema.safeParse({ ...validConversation(), topic: "x" })
        .success,
    ).toBe(true);
    expect(
      conversationSchema.safeParse({ ...validConversation(), id: "" }).success,
    ).toBe(false);
    expect(
      conversationSchema.safeParse({ ...validConversation(), model: "" })
        .success,
    ).toBe(false);
    expect(
      conversationSchema.safeParse({
        ...validConversation(),
        messages: [{ ...validMessage(), text: longText }],
      }).success,
    ).toBe(true);
    expect(
      vocabEntrySchema.safeParse({
        ...validVocabEntry(),
        example: longText,
        explanation: "",
      }).success,
    ).toBe(true);
    expect(
      conversationSchema.safeParse({
        ...validConversation(),
        messages: [{ ...validMessage(), text: "" }],
      }).success,
    ).toBe(false);
  });

  test("bound new composer input length without restricting stored arrays", () => {
    expect(messageTextSchema.safeParse("").success).toBe(false);
    expect(
      messageTextSchema.safeParse("x".repeat(MAX_MESSAGE_LENGTH)).success,
    ).toBe(true);
    expect(
      messageTextSchema.safeParse("x".repeat(MAX_MESSAGE_LENGTH + 1)).success,
    ).toBe(false);

    const manyCorrections = Array.from({ length: 51 }, () => validCorrection());
    expect(
      feedbackSchema.safeParse({
        corrected: "Hallo",
        corrections: manyCorrections,
      }).success,
    ).toBe(true);

    const manyMessages = Array.from({ length: 1001 }, (_, index) => ({
      id: `m-${index}`,
      role: "tutor" as const,
      text: "Hallo",
      at: index,
    }));
    expect(
      conversationSchema.safeParse({
        ...validConversation(),
        messages: manyMessages,
      }).success,
    ).toBe(true);
  });

  test("validate settings model IDs and default legacy voice", () => {
    expect(settingsSchema.safeParse({ level: "B1" }).success).toBe(false);
    expect(
      settingsSchema.safeParse({ ...validSettings(), llmModel: "unknown-llm" })
        .success,
    ).toBe(false);
    expect(
      settingsSchema.safeParse({ ...validSettings(), asrModel: "unknown-asr" })
        .success,
    ).toBe(false);

    const { voice: _omitted, ...legacy } = validSettings();
    expect(settingsSchema.parse(legacy).voice).toBe("natural");
  });

  test("validate levels and themes", () => {
    expect(levelSchema.safeParse("C1").success).toBe(true);
    expect(levelSchema.safeParse("Z9").success).toBe(false);
    expect(themeSchema.safeParse("light").success).toBe(true);
    expect(themeSchema.safeParse("dark").success).toBe(true);
    expect(themeSchema.safeParse("sepia").success).toBe(false);
  });
});
