// Page-side client for the WebLLM worker: loads one model at a time and
// exposes the three calls the tutor needs.
import type { InitProgressReport, WebWorkerMLCEngine } from "@mlc-ai/web-llm";

import { webLlmConfig } from "./modelCache.ts";
import { llmOption } from "./models.ts";
import {
  feedbackMessages,
  parseFeedback,
  replyMessages,
  translateMessages,
} from "./prompts.ts";
import type { ChatTurn } from "./prompts.ts";
import type { Feedback, Level, Message } from "./schemas.ts";

let engine: WebWorkerMLCEngine | null = null;
/**
 * Model calls run one at a time on the GPU; queueing them here lets callers
 * fire requests freely (a translation during a correction check) without
 * the engine rejecting overlapping requests.
 */
let queue: Promise<unknown> = Promise.resolve();

/**
 * Milliseconds as seconds for the timing log.
 * @param ms - Duration.
 * @returns For example "2.4 s".
 */
function seconds(ms: number): string {
  return `${(ms / 1000).toFixed(1)} s`;
}

/**
 * A token rate for the timing log.
 * @param value - Tokens per second, if reported.
 * @returns Rounded rate, or "?".
 */
function rate(value: number | undefined): string {
  return value === undefined ? "?" : Math.round(value).toString();
}

interface Usage {
  prompt_tokens: number;
  completion_tokens: number;
  extra?: { prefill_tokens_per_s?: number; decode_tokens_per_s?: number };
}

/** Stands in for usage that WebLLM did not report. */
const NO_USAGE: Partial<Usage> = {};

/**
 * A token count for the timing log.
 * @param value - Tokens, if reported.
 * @returns The count, or "?".
 */
function count(value: number | undefined): string {
  return value === undefined ? "?" : value.toString();
}

/**
 * Token counts and speeds for the timing log.
 * @param usage - What WebLLM reported, if anything.
 * @returns The usage text.
 */
function usageText(usage: Usage | undefined): string {
  const {
    prompt_tokens: prompt,
    completion_tokens: output,
    extra,
  } = usage ?? NO_USAGE;
  const { prefill_tokens_per_s: prefill, decode_tokens_per_s: decode } =
    extra ?? {};
  return (
    `prompt ${count(prompt)} tokens at ${rate(prefill)}/s, ` +
    `output ${count(output)} tokens at ${rate(decode)}/s`
  );
}

/**
 * Logs where a model call spent its time, for diagnosing slow turns in the
 * browser console.
 * @param label - Call kind.
 * @param queuedAt - When the call was requested.
 * @param startedAt - When it reached the model.
 * @param usage - Token counts and speeds reported by WebLLM.
 */
function logTiming(
  label: string,
  queuedAt: number,
  startedAt: number,
  usage: Usage | undefined,
): void {
  console.info(
    `[tutor] ${label}: queued ${seconds(startedAt - queuedAt)}, ran ${seconds(performance.now() - startedAt)}; ` +
      usageText(usage),
  );
}

/**
 * Runs a model call after every call queued before it.
 * @param task - The call, given the time it started.
 * @returns Its result.
 */
async function exclusive<T>(
  task: (queuedAt: number) => Promise<T>,
): Promise<T> {
  const queuedAt = performance.now();
  const result = queue.then(async () => task(queuedAt));
  queue = result.catch(() => undefined);
  return result;
}
let loadedModel = "";
let progressListener: (report: InitProgressReport) => void = () => {};

/**
 * Loads a model, reusing the worker; a second call for the same model joins
 * the first.
 * @param model - WebLLM model id.
 * @param onProgress - Download and compile progress.
 * @returns Resolves when the model can generate.
 */
async function loadLlm(
  model: string,
  onProgress: (report: InitProgressReport) => void,
): Promise<void> {
  progressListener = onProgress;
  // A warm-up or a previous chat may still be using the same worker.
  return exclusive(async () => {
    if (engine !== null && loadedModel === model) {
      return;
    }
    loadedModel = "";
    if (engine === null) {
      // Loaded on demand: the library is large and the home screen needs none of it.
      const { CreateWebWorkerMLCEngine } = await import("@mlc-ai/web-llm");
      engine = await CreateWebWorkerMLCEngine(
        new Worker(new URL("llmWorker.ts", import.meta.url), {
          type: "module",
        }),
        model,
        {
          appConfig: await webLlmConfig(),
          initProgressCallback: (report) => progressListener(report),
        },
      );
    } else {
      engine.setInitProgressCallback((report) => progressListener(report));
      await engine.reload(model);
    }
    loadedModel = model;
  });
}

/**
 * The loaded engine.
 * @returns The engine.
 */
function ready(): WebWorkerMLCEngine {
  if (engine === null) {
    throw new Error("language model not loaded");
  }
  return engine;
}

/**
 * WebLLM-specific request options for the loaded model.
 * @returns Options that turn off visible reasoning where a model has it.
 */
function extraBody(): { extra_body?: { enable_thinking: boolean } } {
  return llmOption(loadedModel).thinking
    ? { extra_body: { enable_thinking: false } }
    : {};
}

interface ReplyRequest {
  topic: string;
  level: Level;
  messages: readonly Message[];
  onText: (text: string) => void;
  onStart: () => void;
  signal: AbortSignal;
}

/** Only an active reply owns the engine interrupt. Skip cancelled queue entries. */
async function streamReply(request: ReplyRequest): Promise<string> {
  const { topic, level, messages, onText, signal, onStart } = request;
  return exclusive(async (queuedAt) => {
    signal.throwIfAborted();
    onStart();
    signal.addEventListener("abort", interrupt);
    try {
      return await streamCompletion(
        {
          label: "reply",
          messages: replyMessages(topic, level, messages),
          temperature: 0.8,
          maxTokens: 160,
          onText,
        },
        queuedAt,
      );
    } finally {
      signal.removeEventListener("abort", interrupt);
    }
  });
}

function chunkDelta(chunk: {
  choices: readonly { delta: { content?: string | null } }[];
}): string {
  return chunk.choices[0]?.delta.content ?? "";
}

async function streamCompletion(
  options: {
    label: string;
    messages: ChatTurn[];
    temperature: number;
    maxTokens: number;
    onText: (text: string) => void;
  },
  queuedAt: number,
): Promise<string> {
  const startedAt = performance.now();
  const chunks = await ready().chat.completions.create({
    messages: options.messages,
    stream: true,
    stream_options: { include_usage: true },
    temperature: options.temperature,
    max_tokens: options.maxTokens,
    ...extraBody(),
  });
  let text = "";
  let usage: Usage | undefined = undefined;
  for await (const chunk of chunks) {
    text += chunkDelta(chunk);
    usage = chunk.usage ?? usage;
    options.onText(stripThinking(text));
  }
  logTiming(options.label, queuedAt, startedAt, usage);
  return stripThinking(text).trim();
}

/**
 * Removes any reasoning block a model emitted despite being told not to.
 * @param text - Model output.
 * @returns Text without think tags.
 */
function stripThinking(text: string): string {
  return text.replaceAll(/<think>[\s\S]*?(?:<\/think>|$)/gu, "").trimStart();
}

/**
 * A non-streamed, deterministic completion; callers run it through
 * {@link exclusive}. No schema-constrained decoding: compiling a JSON grammar
 * for a large vocabulary can stall the first request for over a minute, and
 * plain lines need far fewer tokens than JSON.
 * @param messages - Chat turns.
 * @param queuedAt - When the call was requested, for the timing log.
 * @returns The model's text.
 */
async function complete(
  messages: ChatTurn[],
  queuedAt: number,
): Promise<string> {
  const startedAt = performance.now();
  const reply = await ready().chat.completions.create({
    messages,
    stream: false,
    temperature: 0,
    max_tokens: 200,
    ...extraBody(),
  });
  logTiming("check", queuedAt, startedAt, reply.usage);
  return stripThinking(reply.choices[0]?.message.content ?? "");
}

function checkResult(timedOut: boolean, raw: string, text: string) {
  return timedOut
    ? ("timeout" as const)
    : (parseFeedback(raw, text) ?? ("format" as const));
}

/** A correction that takes longer than this is abandoned. */
const CHECK_TIMEOUT_MS = 60_000;

/**
 * Checks one learner message.
 * @param text - What the learner said.
 * @param tutorText - The tutor's preceding message.
 * @param source - Speech or keyboard.
 * @param level - Learner level.
 * @param retry - Whether to prompt with a fresh example.
 * @returns Corrections or the reason the check failed.
 */
async function checkSentence(
  text: string,
  tutorText: string,
  source: "voice" | "typed",
  level: Level,
  retry: boolean,
  onStart: () => void,
): Promise<Feedback | NonNullable<Message["checkFailure"]>> {
  // The timer starts when the check reaches the model, not while it waits
  // behind the tutor's reply in the queue.
  return exclusive(async (queuedAt) => {
    onStart();
    let timedOut = false;
    const timer = setTimeout(() => {
      timedOut = true;
      interrupt();
    }, CHECK_TIMEOUT_MS);
    let raw: string;
    try {
      raw = await complete(
        feedbackMessages(text, tutorText, source, level, retry),
        queuedAt,
      );
    } catch {
      return timedOut ? "timeout" : "error";
    } finally {
      clearTimeout(timer);
    }
    return checkResult(timedOut, raw, text);
  });
}

/**
 * Translates a tutor message into English, streaming the text as it comes.
 * @param text - German text.
 * @param onText - Called with the translation so far.
 * @returns English translation.
 */
async function translate(
  text: string,
  onText: (translation: string) => void,
  onStart: () => void,
): Promise<string> {
  return exclusive(async (queuedAt) => {
    onStart();
    return streamCompletion(
      {
        label: "translate",
        messages: translateMessages(text),
        temperature: 0.3,
        maxTokens: 300,
        onText,
      },
      queuedAt,
    );
  });
}

/** Stops the current generation. */
function interrupt(): void {
  engine?.interruptGenerate();
}

export { loadLlm, streamReply, checkSentence, translate };
