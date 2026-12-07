// Whether a model is already in this browser's cache, so the app only asks
// for consent when something would actually be downloaded.

/** Cache Storage name Transformers.js stores model files under. */
const TRANSFORMERS_CACHE = "transformers-cache";

/**
 * Whether WebLLM has every file of a model cached.
 * @param id - WebLLM model id.
 * @returns True when nothing needs downloading.
 */
async function llmCached(id: string): Promise<boolean> {
  const { hasModelInCache } = await import("@mlc-ai/web-llm");
  return hasModelInCache(id).catch(() => false);
}

/**
 * Whether a Whisper model's weights are cached.
 * @param id - Hugging Face model id.
 * @returns True when both ONNX graphs are cached.
 */
async function asrCached(id: string): Promise<boolean> {
  if (!("caches" in globalThis)) {
    return false;
  }
  const cache = await caches.open(TRANSFORMERS_CACHE);
  const urls = (await cache.keys()).map((request) => request.url);
  const has = (file: string) =>
    urls.some((url) => url.includes(`/${id}/`) && url.includes(file));
  return has("encoder_model") && has("decoder_model_merged");
}

/**
 * Deletes every cached file of a WebLLM model (weights, runtime, config).
 * @param id - WebLLM model id.
 */
async function deleteLlm(id: string): Promise<void> {
  const { deleteModelAllInfoInCache } = await import("@mlc-ai/web-llm");
  await deleteModelAllInfoInCache(id);
}

/**
 * Deletes every cached file of a Whisper model.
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

/**
 * What the browser reveals about the connection. Only Chromium exposes this,
 * so absence means "unknown", never "safe".
 * @returns Connection hints.
 */
function connection(): Connection {
  const info = (
    navigator as Navigator & {
      connection?: { saveData?: boolean; type?: string };
    }
  ).connection;
  return {
    saveData: info?.saveData === true,
    cellular: info?.type === "cellular",
  };
}

export {
  llmCached,
  asrCached,
  deleteLlm,
  deleteAsr,
  voiceCached,
  deleteVoice,
  persistStorage,
  storagePersisted,
  connection,
};
export type { Connection };
