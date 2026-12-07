// Page-side client for the speech-recognition worker.
import type { AsrRequest, AsrResponse } from "./asrProtocol.ts";
import { asrOption } from "./models.ts";
import { cleanTranscript } from "./transcript.ts";

interface LoadProgress {
  progress: number;
  loaded: number;
  total: number;
}

let worker: Worker | null = null;
let nextId = 1;
let busy = false;
const pending = new Map<
  number,
  { resolve: (text: string) => void; reject: (error: Error) => void }
>();
let loading: {
  model: string;
  promise: Promise<void>;
  onProgress: (progress: LoadProgress) => void;
} | null = null;
let ready = "";

/**
 * The worker, created on first use.
 * @returns The speech worker.
 */
function getWorker(): Worker {
  if (worker === null) {
    worker = new Worker(new URL("asrWorker.ts", import.meta.url), {
      type: "module",
    });
  }
  return worker;
}

/**
 * Sends a typed request.
 * @param request - Request.
 * @param transfer - Buffers to transfer.
 */
function send(request: AsrRequest, transfer: Transferable[] = []): void {
  getWorker().postMessage(request, transfer);
}

/**
 * Loads a Whisper model in the worker.
 * @param model - Model id.
 * @param onProgress - Download progress callback.
 * @returns Resolves when the model is ready.
 */
async function loadAsr(
  model: string,
  onProgress: (progress: LoadProgress) => void,
): Promise<void> {
  if (ready === model) {
    return;
  }
  if (loading?.model === model) {
    loading.onProgress = onProgress;
    return loading.promise;
  }
  const target = getWorker();
  const promise = new Promise<void>((resolve, reject) => {
    const listener = (event: MessageEvent<AsrResponse>) => {
      const message = event.data;
      if (message.type === "progress") {
        loading?.onProgress(message);
      } else if (message.type === "ready") {
        target.removeEventListener("message", listener);
        ready = model;
        loading = null;
        resolve();
      } else if (message.type === "error" && message.id === null) {
        target.removeEventListener("message", listener);
        loading = null;
        reject(new Error(message.message));
      }
    };
    target.addEventListener("message", listener);
  });
  loading = { model, promise, onProgress };
  const { revision, encoder } = asrOption(model);
  send({ type: "load", model, revision, encoder });
  return promise;
}

/**
 * Routes transcription results to their callers.
 * @param event - Worker message.
 */
function onResult(event: MessageEvent<AsrResponse>): void {
  const message = event.data;
  if (message.type === "result") {
    pending.get(message.id)?.resolve(cleanTranscript(message.text));
    pending.delete(message.id);
  } else if (message.type === "error" && message.id !== null) {
    pending.get(message.id)?.reject(new Error(message.message));
    pending.delete(message.id);
  }
}

/**
 * Transcribes German speech in the worker.
 * @param audio - 16 kHz mono samples; the buffer is transferred.
 * @returns Cleaned transcript.
 */
async function transcribe(audio: Float32Array): Promise<string> {
  const target = getWorker();
  target.removeEventListener("message", onResult);
  target.addEventListener("message", onResult);
  const id = nextId;
  nextId += 1;
  busy = true;
  try {
    return await new Promise<string>((resolve, reject) => {
      pending.set(id, { resolve, reject });
      send({ type: "transcribe", id, audio }, [audio.buffer]);
    });
  } finally {
    busy = pending.size > 0;
  }
}

/**
 * Whether a transcription is in flight, so live previews can skip a beat.
 * @returns True while the worker is transcribing.
 */
function isTranscribing(): boolean {
  return busy;
}

/**
 * Whether a model is loaded and ready.
 * @param model - Model id.
 * @returns True when ready.
 */
function asrReady(model: string): boolean {
  return ready === model;
}

export { loadAsr, transcribe, isTranscribing, asrReady };
export type { LoadProgress };
