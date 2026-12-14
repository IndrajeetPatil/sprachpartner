// Speech recognition with Whisper, entirely on this device: Transformers.js
// runs the model with WebGPU when available, else WebAssembly.
import { env, pipeline } from "@huggingface/transformers";
import type {
  AutomaticSpeechRecognitionPipeline,
  ProgressInfo,
} from "@huggingface/transformers";
import onnxMjs from "onnxruntime-web/ort-wasm-simd-threaded.asyncify.mjs?url";
import onnxWasm from "onnxruntime-web/ort-wasm-simd-threaded.asyncify.wasm?url";

import type { AsrRequest, AsrResponse } from "./asrProtocol.ts";

// Serve the ONNX runtime from this site rather than a public CDN.
const onnxBackend = env.backends.onnx;
if (onnxBackend.wasm !== undefined) {
  onnxBackend.wasm.wasmPaths = {
    mjs: new URL(onnxMjs, location.href).href,
    wasm: new URL(onnxWasm, location.href).href,
  };
}

let recogniser: AutomaticSpeechRecognitionPipeline | null = null;
let loadedModel = "";

/**
 * Sends a typed message to the page.
 * @param message - Response.
 */
function post(message: AsrResponse): void {
  globalThis.postMessage(message);
}

/**
 * Forwards aggregate download progress.
 * @param info - Transformers.js progress event.
 */
function onProgress(info: ProgressInfo): void {
  if (info.status === "progress_total") {
    post({
      type: "progress",
      loaded: info.loaded,
      total: info.total,
    });
  }
}

/**
 * Where the model runs and at what precision: WebGPU when available, else
 * quantised on WebAssembly.
 * @param encoder - Encoder precision on WebGPU.
 * @returns Pipeline device and dtype options.
 */
function placement(encoder: "fp32" | "fp16") {
  return "gpu" in navigator
    ? {
        device: "webgpu" as const,
        dtype: { encoder_model: encoder, decoder_model_merged: "q4" as const },
      }
    : {
        device: "wasm" as const,
        dtype: {
          encoder_model: "q8" as const,
          decoder_model_merged: "q8" as const,
        },
      };
}

/**
 * Loads a Whisper model unless it is already loaded.
 * @param model - Hugging Face model id.
 * @param revision - Commit to download.
 * @param encoder - Encoder precision.
 */
async function load(
  model: string,
  revision: string,
  encoder: "fp32" | "fp16",
): Promise<void> {
  if (recogniser !== null && loadedModel === model) {
    post({ type: "ready" });
    return;
  }
  await recogniser?.dispose();
  recogniser = null;
  recogniser = await pipeline("automatic-speech-recognition", model, {
    revision,
    ...placement(encoder),
    progress_callback: onProgress,
  });
  loadedModel = model;
  post({ type: "ready" });
}

/**
 * The text of a pipeline result, which may come wrapped in an array.
 * @param output - Pipeline output.
 * @returns The transcript, empty when there is none.
 */
function transcriptOf(
  output: { text: string } | readonly { text: string }[],
): string {
  const result = Array.isArray(output) ? output[0] : output;
  return result?.text ?? "";
}

/**
 * Transcribes German speech.
 * @param id - Request id, echoed back.
 * @param audio - 16 kHz mono samples.
 */
async function transcribe(id: number, audio: Float32Array): Promise<void> {
  if (recogniser === null) {
    throw new Error("speech model not loaded");
  }
  const output = await recogniser(audio, {
    language: "german",
    task: "transcribe",
    chunk_length_s: 30,
  });
  post({ type: "result", id, text: transcriptOf(output) });
}

globalThis.addEventListener("message", (event: MessageEvent<AsrRequest>) => {
  const request = event.data;
  const task =
    request.type === "load"
      ? load(request.model, request.revision, request.encoder)
      : transcribe(request.id, request.audio);
  task.catch((error: unknown) => {
    post({
      type: "error",
      id: request.type === "transcribe" ? request.id : null,
      message: error instanceof Error ? error.message : String(error),
    });
  });
});
