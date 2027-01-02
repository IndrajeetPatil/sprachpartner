// Page-side client for the Piper voice worker.
import piperData from "@diffusionstudio/piper-wasm/build/piper_phonemize.data?url";
import piperWasm from "@diffusionstudio/piper-wasm/build/piper_phonemize.wasm?url";
import onnxWasm from "onnxruntime-web/ort-wasm-simd-threaded.wasm?url";

import { ttsResponseSchema } from "./ttsProtocol.ts";
import type { TtsRequest, TtsResponse } from "./ttsProtocol.ts";
import { settle, waitForLoad } from "./workerClient.ts";
import type { Pending } from "./workerClient.ts";

/** Thorsten, the best-rated German Piper voice. */
const VOICE = "de_DE-thorsten-high";

let worker: Worker | null = null;
let loading: Promise<void> | null = null;
let progressListener: (progress: number) => void = () => {};
let ready = false;
let nextId = 1;
const pending = new Map<number, Pending<Blob>>();

function dispatchReply(message: TtsResponse): void {
  if (message.type === "audio") {
    settle(pending, message.id, { value: message.wav });
  } else if (message.type === "error" && message.id !== null) {
    settle(pending, message.id, { error: message.message });
  }
}

/**
 * Routes worker messages to the speak promises waiting for them.
 * @param event - Worker message.
 */
function onMessage(event: MessageEvent): void {
  const parsed = ttsResponseSchema.safeParse(event.data);
  if (parsed.success) {
    dispatchReply(parsed.data);
  }
}

/**
 * The worker, created on first use.
 * @returns The worker.
 */
function getWorker(): Worker {
  if (worker === null) {
    worker = new Worker(new URL("ttsWorker.ts", import.meta.url), {
      type: "module",
    });
    worker.addEventListener("message", onMessage);
  }
  return worker;
}

/**
 * Sends a typed request.
 * @param request - Request.
 */
function send(request: TtsRequest): void {
  getWorker().postMessage(request, []);
}

/**
 * Loads the voice, downloading it on first use.
 * @param onProgress - Download progress between 0 and 1.
 * @returns Resolves when the voice can speak.
 */
async function loadVoice(
  onProgress: (progress: number) => void,
): Promise<void> {
  if (ready) {
    return;
  }
  progressListener = onProgress;
  if (loading !== null) {
    return loading;
  }
  loading = waitForLoad(getWorker(), ttsResponseSchema, ({ loaded, total }) =>
    progressListener(loaded / Math.max(total, 1)),
  ).then(
    () => {
      ready = true;
    },
    (error: unknown) => {
      loading = null;
      throw error;
    },
  );
  send({
    type: "load",
    voice: VOICE,
    assets: {
      onnxWasm: new URL(onnxWasm, location.href).href,
      piperWasm: new URL(piperWasm, location.href).href,
      piperData: new URL(piperData, location.href).href,
    },
  });
  return loading;
}

/**
 * Whether the voice is loaded in this tab.
 * @returns True when ready.
 */
function voiceReady(): boolean {
  return ready;
}

/**
 * Synthesises German speech.
 * @param text - Text to speak.
 * @returns WAV audio.
 */
async function synthesise(text: string): Promise<Blob> {
  const id = nextId;
  nextId += 1;
  return new Promise<Blob>((resolve, reject) => {
    pending.set(id, { resolve, reject });
    send({ type: "speak", id, text });
  });
}

export { loadVoice, voiceReady, synthesise };
