// Neural German speech with Piper, off the main thread so synthesis never
// freezes the page. The voice is stored in the origin-private file system;
// the runtime files come from this site, so the only download is the voice.
import { TtsSession } from "@mintplex-labs/piper-tts-web";

import { ttsRequestSchema } from "./ttsProtocol.ts";
import type { TtsResponse } from "./ttsProtocol.ts";

let session: TtsSession | null = null;
/** One synthesis at a time: the ONNX session is not re-entrant. */
let queue: Promise<unknown> = Promise.resolve();

/**
 * Sends a typed message to the page.
 * @param message - Response.
 */
function post(message: TtsResponse): void {
  globalThis.postMessage(message);
}

globalThis.addEventListener("message", (event: MessageEvent) => {
  const parsed = ttsRequestSchema.safeParse(event.data);
  if (!parsed.success) {
    post({
      type: "error",
      id: null,
      message: "Invalid voice worker request",
    });
    return;
  }
  const request = parsed.data;
  const task = async () => {
    if (request.type === "load") {
      session ??= await TtsSession.create({
        voiceId: request.voice,
        progress: ({ url, loaded, total }) => {
          // Only the voice itself reports byte progress worth showing.
          if (url.endsWith(".onnx")) {
            post({ type: "progress", loaded, total });
          }
        },
        wasmPaths: {
          // ONNX Runtime accepts explicit file URLs in place of a directory,
          // which the hashed build file names need; the library types only
          // the directory form.
          // oxlint-disable-next-line typescript/no-unsafe-type-assertion
          onnxWasm: { wasm: request.assets.onnxWasm } as unknown as string,
          piperWasm: request.assets.piperWasm,
          piperData: request.assets.piperData,
        },
      });
      post({ type: "ready" });
      return;
    }
    if (session === null) {
      throw new Error("voice not loaded");
    }
    const current = session;
    const wav = queue.then(async () => current.predict(request.text));
    queue = wav.catch(() => undefined);
    post({ type: "audio", id: request.id, wav: await wav });
  };
  task().catch((error: unknown) => {
    post({
      type: "error",
      id: request.type === "speak" ? request.id : null,
      message: error instanceof Error ? error.message : String(error),
    });
  });
});
