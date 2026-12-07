import { describe, expect, test } from "vite-plus/test";

import { conversationSchema, settingsSchema } from "./schemas.ts";

describe("schemas", () => {
  test("accept a stored conversation and reject an unknown level", () => {
    const conversation = {
      id: "a",
      topic: "",
      level: "B1",
      model: "m",
      createdAt: 1,
      updatedAt: 2,
      messages: [
        { id: "m", role: "learner", text: "Hallo", at: 1, source: "voice" },
      ],
    };
    expect(conversationSchema.safeParse(conversation).success).toBe(true);
    expect(
      conversationSchema.safeParse({ ...conversation, level: "Z9" }).success,
    ).toBe(false);
  });

  test("reject incomplete settings", () => {
    expect(settingsSchema.safeParse({ level: "B1" }).success).toBe(false);
  });
});
