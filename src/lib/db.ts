import { openDB } from "idb";
import type { DBSchema, IDBPDatabase } from "idb";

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

/** Stored values stay `unknown` until a Zod schema has checked them. */
interface SprachpartnerDb extends DBSchema {
  [CONVERSATIONS]: { key: string; value: unknown };
  [VOCABULARY]: { key: string; value: unknown };
  [SETTINGS]: { key: string; value: unknown };
}

let connection: Promise<IDBPDatabase<SprachpartnerDb>> | null = null;

/**
 * Opens (and on first use creates) the database.
 * @returns The database.
 */
async function open(): Promise<IDBPDatabase<SprachpartnerDb>> {
  connection ??= openDB<SprachpartnerDb>(DB_NAME, DB_VERSION, {
    upgrade: (db) => {
      if (!db.objectStoreNames.contains(CONVERSATIONS)) {
        db.createObjectStore(CONVERSATIONS, { keyPath: "id" });
      }
      if (!db.objectStoreNames.contains(VOCABULARY)) {
        db.createObjectStore(VOCABULARY, { keyPath: "id" });
      }
      if (!db.objectStoreNames.contains(SETTINGS)) {
        db.createObjectStore(SETTINGS);
      }
    },
  });
  return connection;
}

/**
 * All conversations, newest first.
 * @returns Valid conversations.
 */
async function listConversations(): Promise<Conversation[]> {
  const rows = await (await open()).getAll(CONVERSATIONS);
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
  const row: unknown = await (await open()).get(CONVERSATIONS, id);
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
  await (await open()).put(CONVERSATIONS, validated);
}

/**
 * Deletes a conversation; its vocabulary stays.
 * @param id - Conversation id.
 */
async function deleteConversation(id: string): Promise<void> {
  await (await open()).delete(CONVERSATIONS, id);
}

/**
 * All collected corrections, newest first.
 * @returns Valid entries.
 */
async function listVocabulary(): Promise<VocabEntry[]> {
  const rows = await (await open()).getAll(VOCABULARY);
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
  const db = await open();
  const transaction = db.transaction(VOCABULARY, "readwrite");
  await Promise.all([
    ...validated.map(async (entry) => transaction.store.put(entry)),
    transaction.done,
  ]);
}

/**
 * Removes one vocabulary entry.
 * @param id - Entry id.
 */
async function deleteVocabulary(id: string): Promise<void> {
  await (await open()).delete(VOCABULARY, id);
}

/**
 * Stored settings, or the defaults.
 * @returns Settings.
 */
async function loadSettings(): Promise<Settings> {
  const row: unknown = await (await open()).get(SETTINGS, SETTINGS_KEY);
  const parsed = settingsSchema.safeParse(row);
  return parsed.success ? parsed.data : DEFAULT_SETTINGS;
}

/**
 * Stores settings.
 * @param settings - Settings.
 */
async function saveSettings(settings: Settings): Promise<void> {
  const validated = settingsSchema.parse(settings);
  await (await open()).put(SETTINGS, validated, SETTINGS_KEY);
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
