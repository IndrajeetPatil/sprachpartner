import { DEFAULT_ASR, DEFAULT_LLM } from "./models.ts";
// The only storage: an IndexedDB database in this browser. Nothing is sent
// anywhere. Every read is validated, so a corrupt record is skipped rather
// than breaking the app.
import { restoreCheck } from "./prompts.ts";
import {
  conversationSchema,
  settingsSchema,
  vocabEntrySchema,
} from "./schemas.ts";
import type { Conversation, Settings, VocabEntry } from "./schemas.ts";

const DB_NAME = "sprachpartner";
const DB_VERSION = 1;
const CONVERSATIONS = "conversations";
const VOCABULARY = "vocabulary";
const SETTINGS = "settings";
const SETTINGS_KEY = "settings";

const DEFAULT_SETTINGS: Settings = {
  llmModel: DEFAULT_LLM,
  asrModel: DEFAULT_ASR,
  level: "B1",
  speakReplies: false,
  voice: "natural",
};

let opening: Promise<IDBDatabase> | null = null;

/**
 * Wraps an IndexedDB request in a promise.
 * @param request - Request.
 * @returns Its result.
 */
async function done<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.addEventListener("success", () => resolve(request.result));
    request.addEventListener("error", () =>
      reject(request.error ?? new Error("IndexedDB request failed")),
    );
  });
}

/**
 * Opens (and on first use creates) the database.
 * @returns The database.
 */
async function open(): Promise<IDBDatabase> {
  opening ??= new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.addEventListener("upgradeneeded", () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(CONVERSATIONS)) {
        db.createObjectStore(CONVERSATIONS, { keyPath: "id" });
      }
      if (!db.objectStoreNames.contains(VOCABULARY)) {
        db.createObjectStore(VOCABULARY, { keyPath: "id" });
      }
      if (!db.objectStoreNames.contains(SETTINGS)) {
        db.createObjectStore(SETTINGS);
      }
    });
    request.addEventListener("success", () => resolve(request.result));
    request.addEventListener("error", () =>
      reject(request.error ?? new Error("cannot open IndexedDB")),
    );
  });
  return opening;
}

/**
 * An object store in a fresh transaction.
 * @param name - Store name.
 * @param mode - Transaction mode.
 * @returns The store.
 */
async function store(
  name: string,
  mode: IDBTransactionMode = "readonly",
): Promise<IDBObjectStore> {
  return (await open()).transaction(name, mode).objectStore(name);
}

/**
 * All conversations, newest first.
 * @returns Valid conversations.
 */
async function listConversations(): Promise<Conversation[]> {
  const rows = await done((await store(CONVERSATIONS)).getAll());
  return rows
    .flatMap((row: unknown) => {
      const parsed = conversationSchema.safeParse(row);
      return parsed.success ? [parsed.data] : [];
    })
    .toSorted((left, right) => right.updatedAt - left.updatedAt);
}

/**
 * One conversation.
 * @param id - Conversation id.
 * @returns The conversation, or null.
 */
async function getConversation(id: string): Promise<Conversation | null> {
  const row: unknown = await done((await store(CONVERSATIONS)).get(id));
  const parsed = conversationSchema.safeParse(row);
  return parsed.success
    ? { ...parsed.data, messages: parsed.data.messages.map(restoreCheck) }
    : null;
}

/**
 * Saves a conversation.
 * @param conversation - Conversation to store.
 */
async function saveConversation(conversation: Conversation): Promise<void> {
  const validated = conversationSchema.parse(conversation);
  const target = await store(CONVERSATIONS, "readwrite");
  // A put can succeed before the browser aborts the transaction at commit.
  await new Promise<void>((resolve, reject) => {
    const { transaction } = target;
    transaction.addEventListener("complete", () => resolve());
    transaction.addEventListener("abort", () =>
      reject(transaction.error ?? new Error("Could not save the conversation")),
    );
    target.put(validated);
  });
}

/**
 * Deletes a conversation; its vocabulary stays.
 * @param id - Conversation id.
 */
async function deleteConversation(id: string): Promise<void> {
  await done((await store(CONVERSATIONS, "readwrite")).delete(id));
}

/**
 * All collected corrections, newest first.
 * @returns Valid entries.
 */
async function listVocabulary(): Promise<VocabEntry[]> {
  const rows = await done((await store(VOCABULARY)).getAll());
  return rows
    .flatMap((row: unknown) => {
      const parsed = vocabEntrySchema.safeParse(row);
      return parsed.success ? [parsed.data] : [];
    })
    .toSorted((left, right) => right.at - left.at);
}

/**
 * Adds corrections to the vocabulary list.
 * @param entries - New entries.
 */
async function addVocabulary(entries: readonly VocabEntry[]): Promise<void> {
  if (entries.length === 0) {
    return;
  }
  const validated = entries.map((entry) => vocabEntrySchema.parse(entry));
  const target = await store(VOCABULARY, "readwrite");
  await Promise.all(validated.map(async (entry) => done(target.put(entry))));
}

/**
 * Removes one vocabulary entry.
 * @param id - Entry id.
 */
async function deleteVocabulary(id: string): Promise<void> {
  await done((await store(VOCABULARY, "readwrite")).delete(id));
}

/**
 * Stored settings, or the defaults.
 * @returns Settings.
 */
async function loadSettings(): Promise<Settings> {
  const row: unknown = await done((await store(SETTINGS)).get(SETTINGS_KEY));
  const parsed = settingsSchema.safeParse(row);
  return parsed.success ? parsed.data : DEFAULT_SETTINGS;
}

/**
 * Stores settings.
 * @param settings - Settings.
 */
async function saveSettings(settings: Settings): Promise<void> {
  const validated = settingsSchema.parse(settings);
  await done((await store(SETTINGS, "readwrite")).put(validated, SETTINGS_KEY));
}

export {
  DEFAULT_SETTINGS,
  listConversations,
  getConversation,
  saveConversation,
  deleteConversation,
  listVocabulary,
  addVocabulary,
  deleteVocabulary,
  loadSettings,
  saveSettings,
};
