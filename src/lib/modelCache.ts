// Whether a model is already in this browser's cache, so the app only asks
// for consent when something would actually be downloaded.
import type { AppConfig } from "@mlc-ai/web-llm";
import { z } from "zod";

import { pinnedAppConfig } from "./llmConfig.ts";
import { asrOption } from "./models.ts";

/** Cache Storage name Transformers.js stores model files under. */
const TRANSFORMERS_CACHE = "transformers-cache";

let appConfig: Promise<AppConfig> | null = null;

/**
 * The pinned WebLLM configuration, built once. Loads WebLLM on first use.
 * @returns Configuration for every WebLLM call that takes one.
 */
async function webLlmConfig(): Promise<AppConfig> {
  appConfig ??= import("@mlc-ai/web-llm").then(({ prebuiltAppConfig }) =>
    pinnedAppConfig(prebuiltAppConfig),
  );
  return appConfig;
}

/**
 * Whether WebLLM has every file of the pinned build of a model cached.
 * @param id - WebLLM model id.
 * @returns True when nothing needs downloading.
 */
async function llmCached(id: string): Promise<boolean> {
  const { hasModelInCache } = await import("@mlc-ai/web-llm");
  return hasModelInCache(id, await webLlmConfig()).catch(() => false);
}

/**
 * Whether any build of a model takes up space: the pinned one, or one
 * downloaded before models were pinned, which only deletion still reaches.
 * @param id - WebLLM model id.
 * @returns True when some build is cached.
 */
async function llmStored(id: string): Promise<boolean> {
  const { hasModelInCache } = await import("@mlc-ai/web-llm");
  return (await llmCached(id)) || hasModelInCache(id).catch(() => false);
}

/**
 * Cached Transformers.js URLs of a Whisper model's two ONNX graphs.
 * @param id - Hugging Face model id.
 * @param revision - Only count files of this commit, if given.
 * @returns True when both graphs are cached.
 */
async function hasWhisperGraphs(
  id: string,
  revision?: string,
): Promise<boolean> {
  if (!("caches" in globalThis)) {
    return false;
  }
  const cache = await caches.open(TRANSFORMERS_CACHE);
  const urls = (await cache.keys())
    .map((request) => request.url)
    .filter(
      (url) =>
        url.includes(`/${id}/`) &&
        (revision === undefined || url.includes(`/${revision}/`)),
    );
  const has = (file: string) => urls.some((url) => url.includes(file));
  return has("encoder_model") && has("decoder_model_merged");
}

/**
 * Whether the pinned commit of a Whisper model is cached.
 * @param id - Hugging Face model id.
 * @returns True when both ONNX graphs are cached.
 */
async function asrCached(id: string): Promise<boolean> {
  return hasWhisperGraphs(id, asrOption(id).revision);
}

/**
 * Whether any commit of a Whisper model takes up space.
 * @param id - Hugging Face model id.
 * @returns True when some copy is cached.
 */
async function asrStored(id: string): Promise<boolean> {
  return hasWhisperGraphs(id);
}

/**
 * Deletes every cached file of a WebLLM model (weights, runtime, config),
 * including a build downloaded before models were pinned.
 * @param id - WebLLM model id.
 */
async function deleteLlm(id: string): Promise<void> {
  const { deleteModelAllInfoInCache } = await import("@mlc-ai/web-llm");
  await deleteModelAllInfoInCache(id, await webLlmConfig());
  await deleteModelAllInfoInCache(id).catch(() => undefined);
}

/**
 * Deletes every cached file of a Whisper model, whatever its commit.
 * @param id - Hugging Face model id.
 */
async function deleteAsr(id: string): Promise<void> {
  if (!("caches" in globalThis)) {
    return;
  }
  const cache = await caches.open(TRANSFORMERS_CACHE);
  const requests = (await cache.keys()).filter((request) =>
    request.url.includes(`/${id}/`),
  );
  await Promise.all(requests.map(async (request) => cache.delete(request)));
}

/**
 * Asks the browser not to evict the models when disk space runs low. Browsers
 * may decline; the models then stay until the browser needs the space.
 * @returns Whether storage is now persistent.
 */
async function persistStorage(): Promise<boolean> {
  if (!("storage" in navigator) || !("persist" in navigator.storage)) {
    return false;
  }
  return (await navigator.storage.persisted()) || navigator.storage.persist();
}

/**
 * Whether the browser has agreed to keep this site's storage.
 * @returns True when storage is persistent.
 */
async function storagePersisted(): Promise<boolean> {
  if (!("storage" in navigator) || !("persisted" in navigator.storage)) {
    return false;
  }
  return navigator.storage.persisted();
}

/**
 * Whether the Piper voice is stored in the origin-private file system.
 * @param id - Piper voice id.
 * @returns True when stored.
 */
async function voiceCached(id: string): Promise<boolean> {
  const { stored } = await import("@mintplex-labs/piper-tts-web");
  return (await stored()).includes(id);
}

/**
 * Deletes the stored Piper voice.
 * @param id - Piper voice id.
 */
async function deleteVoice(id: string): Promise<void> {
  const { remove } = await import("@mintplex-labs/piper-tts-web");
  await remove(id);
}

interface Connection {
  /** The person asked browsers to save data. */
  saveData: boolean;
  /** The device reports a mobile-network connection. */
  cellular: boolean;
}

const networkInfoSchema = z
  .object({
    saveData: z.boolean().optional(),
    type: z.string().optional(),
  })
  .readonly();

/**
 * What the browser reveals about the connection. Only Chromium exposes this,
 * so absence means "unknown", never "safe".
 * @returns Connection hints.
 */
function connection(): Connection {
  if (!("connection" in navigator)) {
    return { saveData: false, cellular: false };
  }
  const parsed = networkInfoSchema.safeParse(navigator["connection"]);
  if (!parsed.success) {
    return { saveData: false, cellular: false };
  }
  return {
    saveData: parsed.data.saveData === true,
    cellular: parsed.data.type === "cellular",
  };
}

export {
  webLlmConfig,
  llmCached,
  llmStored,
  asrCached,
  asrStored,
  deleteLlm,
  deleteAsr,
  voiceCached,
  deleteVoice,
  persistStorage,
  storagePersisted,
  connection,
};
