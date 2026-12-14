import { useEffect, useState } from "react";

import { asrReady, loadAsr } from "../lib/asr.ts";
import { loadLlm } from "../lib/llm.ts";
import { loadVoice, voiceReady } from "../lib/tts.ts";
import { modelBuild, webGpuProblem } from "../lib/webgpu.ts";

const PERCENT = 100;

type ModelState =
  | { status: "loading"; progress: number; text: string }
  | { status: "ready" }
  | { status: "error"; message: string };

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

/**
 * Loads the language and speech models, reporting progress for each. The
 * language model goes first: it is needed for the opening question.
 * @param llmModel - WebLLM model id.
 * @param asrModel - Whisper model id.
 * @returns Load state of both models.
 */
function useModels(
  llmModel: string,
  asrModel: string,
  enabled: boolean,
  naturalVoice: boolean,
): { llm: ModelState; asr: ModelState; voice: ModelState } {
  const [llm, setLlm] = useState<ModelState>({
    status: "loading",
    progress: 0,
    text: "Checking WebGPU…",
  });
  const [asr, setAsr] = useState<ModelState>(
    asrReady(asrModel)
      ? { status: "ready" }
      : {
          status: "loading",
          progress: 0,
          text: "Waiting for the tutor model…",
        },
  );

  useEffect(() => {
    if (!enabled) {
      return undefined;
    }
    let live = true;
    const run = async () => {
      const problem = await webGpuProblem();
      if (problem !== null) {
        throw new Error(problem);
      }
      await loadLlm(await modelBuild(llmModel), (report) => {
        if (live) {
          setLlm({
            status: "loading",
            progress: report.progress,
            text: report.text,
          });
        }
      });
      if (live) {
        setLlm({ status: "ready" });
      }
    };
    run().catch((error: unknown) => {
      if (live) {
        setLlm({ status: "error", message: messageOf(error) });
      }
    });
    return () => {
      live = false;
    };
  }, [llmModel, enabled]);

  useEffect(() => {
    if (llm.status !== "ready") {
      return undefined;
    }
    let live = true;
    loadAsr(asrModel, ({ loaded, total }) => {
      if (live) {
        setAsr({
          status: "loading",
          progress: loaded / Math.max(total, 1),
          text: `Downloading speech recogniser: ${megabytes(loaded)} of ${megabytes(total)}`,
        });
      }
    })
      .then(() => {
        if (live) {
          setAsr({ status: "ready" });
        }
      })
      .catch((error: unknown) => {
        if (live) {
          setAsr({ status: "error", message: messageOf(error) });
        }
      });
    return () => {
      live = false;
    };
  }, [asrModel, llm.status]);

  const [voice, setVoice] = useState<ModelState>(
    voiceReady() || !naturalVoice
      ? { status: "ready" }
      : {
          status: "loading",
          progress: 0,
          text: "Waiting for the speech recogniser…",
        },
  );

  // The voice comes last: the conversation works without it.
  useEffect(() => {
    if (!naturalVoice || asr.status !== "ready") {
      return undefined;
    }
    let live = true;
    loadVoice((progress) => {
      if (live) {
        setVoice({
          status: "loading",
          progress,
          text: `Downloading the tutor's voice: ${Math.round(progress * PERCENT)}%`,
        });
      }
    })
      .then(() => {
        if (live) {
          setVoice({ status: "ready" });
        }
      })
      .catch((error: unknown) => {
        if (live) {
          setVoice({ status: "error", message: messageOf(error) });
        }
      });
    return () => {
      live = false;
    };
  }, [naturalVoice, asr.status]);

  return { llm, asr, voice };
}

export { useModels };
export type { ModelState };
