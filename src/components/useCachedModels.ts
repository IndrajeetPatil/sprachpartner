import { useEffect, useState } from "react";

import {
  asrStored,
  deleteAsr,
  deleteLlm,
  llmStored,
  deleteVoice,
  storagePersisted,
  voiceCached,
} from "../lib/modelCache.ts";
import { ASR_OPTIONS, LLM_OPTIONS, VOICE_OPTION } from "../lib/models.ts";

interface CachedModel {
  /** Id of the cached build, which deletion needs. */
  id: string;
  kind: "llm" | "asr" | "voice";
  label: string;
  megabytes: number;
}

/**
 * Every model build that may be cached: both f16 and f32 language-model
 * builds, since the GPU decides which one was downloaded.
 * @returns Candidates to check.
 */
function candidates(): CachedModel[] {
  return [
    ...LLM_OPTIONS.flatMap((option) =>
      [option.id, option.id.replace("q4f16_1", "q4f32_1")].map((id) => ({
        id,
        kind: "llm" as const,
        label: `Tutor: ${option.label}`,
        megabytes: option.downloadMb,
      })),
    ),
    ...ASR_OPTIONS.map((option) => ({
      id: option.id,
      kind: "asr" as const,
      label: `Speech: ${option.label}`,
      megabytes: option.downloadMb,
    })),
    {
      id: VOICE_OPTION.id,
      kind: "voice",
      label: `Voice: ${VOICE_OPTION.label}`,
      megabytes: VOICE_OPTION.downloadMb,
    },
  ];
}

/**
 * Whether one candidate is in the cache.
 * @param model - Candidate.
 * @returns True when cached.
 */
async function isCached(model: CachedModel): Promise<boolean> {
  const check = { llm: llmStored, asr: asrStored, voice: voiceCached }[
    model.kind
  ];
  return check(model.id);
}

/** Cached models, and whether storage is persistent. */
interface Scan {
  models: CachedModel[];
  persisted: boolean;
}

/** What the hook reports before the first scan. */
const NOT_SCANNED = { models: null, persisted: false };

/** Deletes a cached model of each kind. */
const REMOVERS = { llm: deleteLlm, asr: deleteAsr, voice: deleteVoice };

/**
 * Checks the cache for every candidate.
 * @returns Cached models and whether storage is persistent.
 */
async function scan(): Promise<Scan> {
  const all = candidates();
  const flags = await Promise.all(
    all.map(async (model) => isCached(model).catch(() => false)),
  );
  return {
    models: all.filter((_, index) => flags[index] === true),
    persisted: await storagePersisted().catch(() => false),
  };
}

/**
 * The models this browser has cached, with a delete action.
 * @param enabled - Scan only when the storage disclosure is open.
 * @returns Cached models (null while checking), persistence, and remove.
 */
function useCachedModels(enabled: boolean): {
  models: CachedModel[] | null;
  persisted: boolean;
  remove: (model: CachedModel) => Promise<void>;
} {
  const [found, setFound] = useState<Scan | null>(null);

  useEffect(() => {
    if (!enabled) {
      return undefined;
    }
    let live = true;
    void (async () => {
      const next = await scan();
      if (live) {
        setFound(next);
      }
    })();
    return () => {
      live = false;
    };
  }, [enabled]);

  const remove = async (model: CachedModel) => {
    await REMOVERS[model.kind](model.id);
    setFound(await scan());
  };

  return { ...(found ?? NOT_SCANNED), remove };
}

export { useCachedModels };
export type { CachedModel };
