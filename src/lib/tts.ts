// Page-side client for the Piper voice worker.
import piperData from "@diffusionstudio/piper-wasm/build/piper_phonemize.data?url";
import piperWasm from "@diffusionstudio/piper-wasm/build/piper_phonemize.wasm?url";
import onnxWasm from "onnxruntime-web/ort-wasm-simd-threaded.wasm?url";

import type { TtsRequest, TtsResponse } from "./ttsProtocol.ts";

/** Thorsten, the best-rated German Piper voice. */
const VOICE = "de_DE-thorsten-high";

let worker: Worker | null = null;
let loading: Promise<void> | null = null;
let progressListener: (progress: number) => void = () => {};
let ready = false;
let nextId = 1;
const pending = new Map<
  number,
  { resolve: (wav: Blob) => void; reject: (error: Error) => void }
>();

/**
 * Routes worker messages to the speak promises waiting for them.
 * @param event - Worker message.
 */
function onMessage(event: MessageEvent<TtsResponse>): void {
  const message = event.data;
  if (message.type === "audio") {
    pending.get(message.id)?.resolve(message.wav);
    pending.delete(message.id);
  } else if (message.type === "error" && message.id !== null) {
    pending.get(message.id)?.reject(new Error(message.message));
    pending.delete(message.id);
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
  const target = getWorker();
  loading ??= new Promise<void>((resolve, reject) => {
    const listener = (event: MessageEvent<TtsResponse>) => {
      const message = event.data;
      if (message.type === "progress" && message.total > 0) {
        progressListener(message.loaded / message.total);
      } else if (message.type === "ready") {
        target.removeEventListener("message", listener);
        ready = true;
        resolve();
      } else if (message.type === "error" && message.id === null) {
        target.removeEventListener("message", listener);
        loading = null;
        reject(new Error(message.message));
      }
    };
    target.addEventListener("message", listener);
    send({
      type: "load",
      voice: VOICE,
      assets: {
        onnxWasm: new URL(onnxWasm, location.href).href,
        piperWasm: new URL(piperWasm, location.href).href,
        piperData: new URL(piperData, location.href).href,
      },
    });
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

export { VOICE, loadVoice, voiceReady, synthesise };
