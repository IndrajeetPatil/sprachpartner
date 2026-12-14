import { useEffect, useState } from "react";

import { asrReady, loadAsr } from "../lib/asr.ts";
import { loadLlm } from "../lib/llm.ts";
import { explainLoadError } from "../lib/loadError.ts";
import { loadVoice, voiceReady } from "../lib/tts.ts";
import { modelBuild, webGpuProblem } from "../lib/webgpu.ts";

const PERCENT = 100;

type ModelState =
  | { status: "loading"; progress: number | undefined; text: string }
  | { status: "ready" }
  | {
      status: "error";
      message: string;
      detail: string | null;
      retry: () => void;
    };

/**
 * Formats a byte count for progress text.
 * @param bytes - Bytes.
 * @returns Megabytes, rounded.
 */
function megabytes(bytes: number): string {
  return `${Math.round(bytes / 1_048_576).toLocaleString("en-GB")} MB`;
}

/**
 * Error text for any thrown value.
 * @param error - Thrown value.
 * @returns Message.
 */
function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

/** Receives load progress, from 0 to 1, with a description. */
type Report = (progress: number, text: string) => void;

/** Loads one model, reporting progress as it goes. */
type Loader = (model: string, report: Report) => Promise<void>;

const READY: ModelState = { status: "ready" };

/**
 * A model that is waiting to load.
 * @param text - What it waits for.
 * @returns The state.
 */
function waiting(text: string): ModelState {
  return { status: "loading", progress: undefined, text };
}

/**
 * The speech recogniser's state before it loads.
 * @param asrModel - Whisper model id.
 * @returns Ready when it is already loaded.
 */
function speechBefore(asrModel: string): ModelState {
  return asrReady(asrModel)
    ? READY
    : waiting("The microphone will be available when this finishes.");
}

/**
 * The voice's state before it loads.
 * @param naturalVoice - Whether the natural voice is wanted.
 * @returns Ready when it is loaded or not wanted.
 */
function voiceBefore(naturalVoice: boolean): ModelState {
  return voiceReady() || !naturalVoice
    ? READY
    : waiting("You can read the tutor’s messages while the voice loads.");
}

/**
 * Loads the tutor model, after checking that WebGPU can run it.
 * @param llmModel - WebLLM model id.
 * @param report - Receives progress.
 */
async function loadTutor(llmModel: string, report: Report): Promise<void> {
  const problem = await webGpuProblem();
  if (problem !== null) {
    throw new Error(problem);
  }
  const build = await modelBuild(llmModel);
  report(0, "The first start can take a few minutes. Keep this tab open.");
  await loadLlm(build, ({ progress, text }) => {
    report(progress, text);
  });
}

/**
 * Loads the speech recogniser.
 * @param asrModel - Whisper model id.
 * @param report - Receives progress.
 */
async function loadSpeech(asrModel: string, report: Report): Promise<void> {
  await loadAsr(asrModel, ({ loaded, total }) => {
    report(
      loaded / Math.max(total, 1),
      `Downloading speech recogniser: ${megabytes(loaded)} of ${megabytes(total)}`,
    );
  });
}

/**
 * Loads the tutor's natural voice, the one voice there is.
 * @param _model - Unused.
 * @param report - Receives progress.
 */
async function loadTutorVoice(_model: string, report: Report): Promise<void> {
  await loadVoice((progress) => {
    report(
      progress,
      `Downloading the tutor's voice: ${Math.round(progress * PERCENT)}%`,
    );
  });
}

/**
 * Loads a model once it is wanted, tracking its state.
 * @param wanted - Whether to load it now.
 * @param initial - State before loading.
 * @param load - Loads it.
 * @param model - Model id; it reloads when this changes.
 * @returns The model's state.
 */
function useLoad(
  wanted: boolean,
  initial: ModelState,
  load: Loader,
  model: string,
): ModelState {
  const [state, setState] = useState(initial);
  const [before] = useState(initial);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (!wanted) {
      return undefined;
    }
    let live = true;
    const update = (next: ModelState) => {
      if (live) {
        setState(next);
      }
    };
    load(model, (progress, text) => {
      update({
        status: "loading",
        progress: progress > 0 ? progress : undefined,
        text,
      });
    })
      .then(() => {
        update(READY);
      })
      .catch((error: unknown) => {
        update({
          status: "error",
          ...explainLoadError(messageOf(error)),
          retry: () => {
            setState(before);
            setAttempt(attempt + 1);
          },
        });
      });
    return () => {
      live = false;
    };
  }, [wanted, load, model, attempt, before]);
  return state;
}

/**
 * Loads the language and speech models, reporting progress for each. The
 * language model goes first: it is needed for the opening question. The
 * two independent speech workers then load alongside the conversation.
 * @param llmModel - WebLLM model id.
 * @param asrModel - Whisper model id.
 * @param enabled - Whether loading may start.
 * @param naturalVoice - Whether the natural voice is wanted.
 * @returns Load state of every model.
 */
function useModels(
  llmModel: string,
  asrModel: string,
  enabled: boolean,
  naturalVoice: boolean,
): { llm: ModelState; asr: ModelState; voice: ModelState } {
  const llm = useLoad(
    enabled,
    waiting("Checking WebGPU…"),
    loadTutor,
    llmModel,
  );
  const asr = useLoad(
    llm.status === "ready",
    speechBefore(asrModel),
    loadSpeech,
    asrModel,
  );
  const voice = useLoad(
    naturalVoice && llm.status === "ready",
    voiceBefore(naturalVoice),
    loadTutorVoice,
    "",
  );
  return { llm, asr, voice };
}

export { useModels };
export type { ModelState };
