import { describe, expect, test, vi } from "vite-plus/test";

import { ASR_OPTIONS, LLM_OPTIONS } from "./models.ts";
import { MAX_MESSAGE_LENGTH } from "./schemas.ts";
import type { Conversation, Settings, VocabEntry } from "./schemas.ts";

interface StoreData {
  rows: Map<string, unknown>;
}

function makeRequest(run: () => unknown): EventTarget {
  const target = new EventTarget();
  queueMicrotask(() => {
    Object.defineProperty(target, "result", { value: run() });
    target.dispatchEvent(new Event("success"));
  });
  return target;
}

function rowId(value: unknown): string {
  return typeof value === "object" && value !== null && "id" in value
    ? String(value.id)
    : "";
}

function createFakeIdb() {
  const stores = new Map<string, StoreData>([
    ["conversations", { rows: new Map() }],
    ["vocabulary", { rows: new Map() }],
    ["settings", { rows: new Map() }],
  ]);

  const makeStore = (name: string, transaction: EventTarget) => {
    const data = stores.get(name);
    return {
      transaction,
      getAll: () => makeRequest(() => [...(data?.rows.values() ?? [])]),
      get: (key: string) => makeRequest(() => data?.rows.get(key)),
      put: (value: unknown, key?: string) => {
        const request = makeRequest(() => {
          const id = key ?? rowId(value);
          data?.rows.set(id, value);
          return id;
        });
        queueMicrotask(() => transaction.dispatchEvent(new Event("complete")));
        return request;
      },
      delete: (key: string) =>
        makeRequest(() => {
          data?.rows.delete(key);
        }),
    };
  };

  const fakeDb = {
    objectStoreNames: { contains: () => true },
    transaction: (name: string) => {
      const tx = new EventTarget();
      return {
        objectStore: () => makeStore(name, tx),
      };
    },
  };

  vi.stubGlobal("indexedDB", {
    open: () => makeRequest(() => fakeDb),
  });

  return stores;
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
    vi.resetModules();
    const stores = createFakeIdb();
    const db = await import("./db.ts");

    await expect(
      db.saveConversation(sampleConversation({ createdAt: -1 })),
    ).rejects.toThrow(/>=0/u);
    expect(stores.get("conversations")?.rows.size).toBe(0);

    await db.saveConversation(sampleConversation());
    await db.saveConversation(
      sampleConversation({ id: "c2", updatedAt: 50, createdAt: 40 }),
    );
    stores.get("conversations")?.rows.set("corrupt", { id: "corrupt" });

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
    vi.resetModules();
    const stores = createFakeIdb();
    const db = await import("./db.ts");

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
    stores.get("conversations")?.rows.set("legacy-long", legacyLong);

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
    vi.resetModules();
    const stores = createFakeIdb();
    const db = await import("./db.ts");

    await db.addVocabulary([]);
    await expect(db.addVocabulary([sampleVocab({ at: -1 })])).rejects.toThrow(
      />=0/u,
    );
    expect(stores.get("vocabulary")?.rows.size).toBe(0);

    await db.addVocabulary([
      sampleVocab({ id: "v1", at: 10 }),
      sampleVocab({ id: "v2", at: 20 }),
    ]);
    stores.get("vocabulary")?.rows.set("corrupt-v", { wrong: "" });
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
    vi.resetModules();
    const stores = createFakeIdb();
    const db = await import("./db.ts");

    await expect(
      db.saveSettings(sampleSettings({ llmModel: "not-configured" })),
    ).rejects.toThrow(/Unknown language model/u);
    expect(await db.loadSettings()).toStrictEqual(db.DEFAULT_SETTINGS);

    await db.saveSettings(sampleSettings());
    expect(await db.loadSettings()).toStrictEqual(sampleSettings());

    await expect(
      db.saveSettings(sampleSettings({ asrModel: "not-configured" })),
    ).rejects.toThrow(/Unknown speech model/u);

    stores.get("settings")?.rows.set("settings", { level: "Z9" });
    expect(await db.loadSettings()).toStrictEqual(db.DEFAULT_SETTINGS);
  });
});
