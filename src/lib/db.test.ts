import {
  IDBCursor,
  IDBDatabase,
  IDBFactory,
  IDBIndex,
  IDBObjectStore,
  IDBRequest,
  IDBTransaction,
} from "fake-indexeddb";
import { openDB } from "idb";
import { describe, expect, test, vi } from "vite-plus/test";

import { ASR_OPTIONS, LLM_OPTIONS } from "./models.ts";
import { MAX_MESSAGE_LENGTH } from "./schemas.ts";
import type { Conversation, Settings, VocabEntry } from "./schemas.ts";

async function createFakeDb() {
  vi.stubGlobal("indexedDB", new IDBFactory());
  vi.stubGlobal("IDBCursor", IDBCursor);
  vi.stubGlobal("IDBDatabase", IDBDatabase);
  vi.stubGlobal("IDBIndex", IDBIndex);
  vi.stubGlobal("IDBObjectStore", IDBObjectStore);
  vi.stubGlobal("IDBRequest", IDBRequest);
  vi.stubGlobal("IDBTransaction", IDBTransaction);
  vi.resetModules();
  const db = await import("./db.ts");
  // Trigger database creation so tests can also inject raw corrupt records.
  await db.loadSettings();
  const raw = await openDB("sprachpartner", 1);
  return { db, raw };
}

const VALID_LLM = LLM_OPTIONS[0]?.id ?? "";
const VALID_ASR = ASR_OPTIONS[0]?.id ?? "";

function sampleConversation(
  overrides: Partial<Conversation> = {},
): Conversation {
  return {
    id: "c1",
    topic: "Reisen",
    level: "B1",
    model: VALID_LLM,
    createdAt: 10,
    updatedAt: 20,
    messages: [
      { id: "m1", role: "tutor", text: "Hallo!", at: 10 },
      { id: "m2", role: "learner", text: "Guten Tag.", at: 15 },
    ],
    ...overrides,
  };
}

function sampleVocab(overrides: Partial<VocabEntry> = {}): VocabEntry {
  return {
    id: "v1",
    wrong: "gehe",
    right: "ging",
    type: "grammar",
    explanation: "Use past tense.",
    example: "Gestern ging ich.",
    conversationId: "c1",
    at: 30,
    ...overrides,
  };
}

function sampleSettings(overrides: Partial<Settings> = {}): Settings {
  return {
    llmModel: VALID_LLM,
    asrModel: VALID_ASR,
    level: "B2",
    speakReplies: true,
    voice: "system",
    ...overrides,
  };
}

describe("db validation boundaries", () => {
  test("validates conversations on write and skips/restores corrupt reads", async () => {
    const { db, raw } = await createFakeDb();

    await expect(
      db.saveConversation(sampleConversation({ createdAt: -1 })),
    ).rejects.toThrow(/>=0/u);
    expect(await raw.count("conversations")).toBe(0);

    await db.saveConversation(sampleConversation());
    await db.saveConversation(
      sampleConversation({ id: "c2", updatedAt: 50, createdAt: 40 }),
    );
    await raw.put("conversations", { id: "corrupt" });

    const listed = await db.listConversations();
    expect(listed.map((item) => item.id)).toStrictEqual(["c2", "c1"]);

    const fetched = await db.getConversation("c1");
    expect(fetched?.messages[1]?.unchecked).toBe(true);
    expect(await db.getConversation("corrupt")).toBeNull();

    await db.deleteConversation("c2");
    expect((await db.listConversations()).map((item) => item.id)).toStrictEqual(
      ["c1"],
    );
  });

  test("preserves previously valid legacy stored conversations", async () => {
    const { db, raw } = await createFakeDb();

    const legacyLong = sampleConversation({
      id: "legacy-long",
      updatedAt: 5,
      createdAt: 5,
      messages: [
        {
          id: "m-long",
          role: "learner",
          text: "x".repeat(MAX_MESSAGE_LENGTH + 250),
          at: 5,
          feedback: {
            corrected: "x".repeat(MAX_MESSAGE_LENGTH + 250),
            corrections: [
              {
                wrong: "x",
                right: "y",
                type: "grammar",
                explanation: "",
              },
            ],
          },
        },
      ],
    });
    await raw.put("conversations", legacyLong);

    const listed = await db.listConversations();
    expect(listed.map((item) => item.id)).toStrictEqual(["legacy-long"]);
    const fetched = await db.getConversation("legacy-long");
    expect(fetched?.messages[0]?.text.length).toBe(MAX_MESSAGE_LENGTH + 250);

    await db.saveConversation({
      ...legacyLong,
      updatedAt: 6,
    });
    expect((await db.getConversation("legacy-long"))?.updatedAt).toBe(6);
  });

  test("validates vocabulary entries on write and skips corrupt reads", async () => {
    const { db, raw } = await createFakeDb();

    await db.addVocabulary([]);
    await expect(db.addVocabulary([sampleVocab({ at: -1 })])).rejects.toThrow(
      />=0/u,
    );
    expect(await raw.count("vocabulary")).toBe(0);

    await db.addVocabulary([
      sampleVocab({ id: "v1", at: 10 }),
      sampleVocab({ id: "v2", at: 20 }),
    ]);
    await raw.put("vocabulary", { id: "corrupt-v", wrong: "" });
    expect((await db.listVocabulary()).map((item) => item.id)).toStrictEqual([
      "v2",
      "v1",
    ]);

    await db.deleteVocabulary("v1");
    expect((await db.listVocabulary()).map((item) => item.id)).toStrictEqual([
      "v2",
    ]);
  });

  test("validates settings on write and falls back on corrupt stored settings", async () => {
    const { db, raw } = await createFakeDb();

    await expect(
      db.saveSettings(sampleSettings({ llmModel: "not-configured" })),
    ).rejects.toThrow(/Unknown language model/u);
    expect(await db.loadSettings()).toStrictEqual(db.DEFAULT_SETTINGS);

    await db.saveSettings(sampleSettings());
    expect(await db.loadSettings()).toStrictEqual(sampleSettings());

    await expect(
      db.saveSettings(sampleSettings({ asrModel: "not-configured" })),
    ).rejects.toThrow(/Unknown speech model/u);

    await raw.put("settings", { level: "Z9" }, "settings");
    expect(await db.loadSettings()).toStrictEqual(db.DEFAULT_SETTINGS);
  });
});
