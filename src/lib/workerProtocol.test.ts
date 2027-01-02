import { describe, expect, test } from "vite-plus/test";

import {
  asrRequestSchema,
  asrResponseSchema,
  parseWhisperOutput,
  whisperOutputSchema,
} from "./asrProtocol.ts";
import { ttsRequestSchema, ttsResponseSchema } from "./ttsProtocol.ts";
import { settle, waitForLoad } from "./workerClient.ts";
import type { LoadProgress, Pending } from "./workerClient.ts";

class FakeWorker extends EventTarget {
  emit(data: unknown): void {
    this.dispatchEvent(new MessageEvent("message", { data }));
  }
}

describe("ASR protocol schemas", () => {
  test("accept valid requests and reject malformed or extra-key payloads", () => {
    expect(
      asrRequestSchema.safeParse({
        type: "load",
        model: "onnx-community/whisper-small",
        revision: "36050c46d777d46dc4b5f43f6d90574fc38f8732",
        encoder: "fp32",
      }).success,
    ).toBe(true);

    expect(
      asrRequestSchema.safeParse({
        type: "transcribe",
        id: 1,
        audio: new Float32Array([0.1, -0.1]),
      }).success,
    ).toBe(true);

    expect(
      asrRequestSchema.safeParse({
        type: "transcribe",
        id: 1,
        audio: [0.1, -0.1],
      }).success,
    ).toBe(false);

    expect(
      asrRequestSchema.safeParse({
        type: "load",
        model: "m",
        revision: "r",
        encoder: "fp32",
        extra: true,
      }).success,
    ).toBe(false);
  });

  test("validate ASR responses and Whisper pipeline outputs", () => {
    expect(
      asrResponseSchema.safeParse({ type: "progress", loaded: 10, total: 100 })
        .success,
    ).toBe(true);
    expect(
      asrResponseSchema.safeParse({ type: "progress", loaded: -1, total: 100 })
        .success,
    ).toBe(false);
    expect(
      asrResponseSchema.safeParse({ type: "result", id: 0, text: "Hallo" })
        .success,
    ).toBe(false);
    expect(
      asrResponseSchema.safeParse({ type: "ready", extra: 1 }).success,
    ).toBe(false);

    expect(whisperOutputSchema.safeParse({ text: "Hallo" }).success).toBe(true);
    expect(
      whisperOutputSchema.safeParse([{ text: "Hallo", chunks: [] }]).success,
    ).toBe(true);
    expect(
      whisperOutputSchema.safeParse({ text: "Hallo", extra: 1 }).success,
    ).toBe(false);
    expect(parseWhisperOutput({ text: "Guten Tag" })).toBe("Guten Tag");
    expect(parseWhisperOutput([{ text: "Hallo" }])).toBe("Hallo");
    expect(parseWhisperOutput([])).toBe("");
    expect(parseWhisperOutput({ bad: true })).toBe("");
  });
});

describe("TTS protocol schemas", () => {
  test("accept valid requests/responses and reject extra keys or wrong payloads", () => {
    expect(
      ttsRequestSchema.safeParse({
        type: "load",
        voice: "de_DE-thorsten-high",
        assets: {
          onnxWasm: "https://example.test/ort.wasm",
          piperWasm: "https://example.test/piper.wasm",
          piperData: "https://example.test/piper.data",
        },
      }).success,
    ).toBe(true);

    expect(
      ttsRequestSchema.safeParse({ type: "speak", id: 1, text: "" }).success,
    ).toBe(false);

    expect(
      ttsResponseSchema.safeParse({
        type: "audio",
        id: 2,
        wav: new Blob(["wav"]),
      }).success,
    ).toBe(true);

    expect(
      ttsResponseSchema.safeParse({
        type: "audio",
        id: 2,
        wav: "not-a-blob",
      }).success,
    ).toBe(false);

    expect(
      ttsResponseSchema.safeParse({
        type: "error",
        id: null,
        message: "boom",
        extra: 1,
      }).success,
    ).toBe(false);
  });
});

describe("workerClient", () => {
  test("settle resolves or rejects pending requests and ignores unknown ids", async () => {
    const pending = new Map<number, Pending<string>>();
    const resolved = new Promise<string>((resolve, reject) => {
      pending.set(1, { resolve, reject });
    });
    const rejected = new Promise<string>((resolve, reject) => {
      pending.set(2, { resolve, reject });
    });

    settle(pending, 1, { value: "ok" });
    settle(pending, 2, { error: "failed" });
    settle(pending, 99, { value: "ignored" });

    await expect(resolved).resolves.toBe("ok");
    await expect(rejected).rejects.toThrow("failed");
    expect(pending.size).toBe(0);
  });

  test("waitForLoad ignores malformed or unrelated messages and settles on ready/error", async () => {
    const worker = new FakeWorker();
    const seen: LoadProgress[] = [];
    const loading = waitForLoad(worker, asrResponseSchema, (progress) =>
      seen.push(progress),
    );

    worker.emit({ type: "bogus" });
    worker.dispatchEvent(new Event("message"));
    worker.emit({ type: "ready", extra: true });
    worker.emit({ type: "result", id: 1, text: "late" });
    worker.emit({ type: "error", id: 1, message: "per-request" });
    worker.emit({ type: "progress", loaded: 50, total: 100 });
    worker.emit({ type: "ready" });

    await expect(loading).resolves.toBeUndefined();
    expect(seen).toStrictEqual([{ type: "progress", loaded: 50, total: 100 }]);

    const failing = waitForLoad(worker, asrResponseSchema, () => {});
    worker.emit({ type: "error", id: null, message: "load failed" });
    await expect(failing).rejects.toThrow("load failed");
  });
});
