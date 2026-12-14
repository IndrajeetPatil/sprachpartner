import { useCallback, useEffect, useState } from "react";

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

/**
 * Checks the cache for every candidate.
 * @returns Cached models and whether storage is persistent.
 */
async function scan(): Promise<{ models: CachedModel[]; persisted: boolean }> {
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
  const [models, setModels] = useState<CachedModel[] | null>(null);
  const [persisted, setPersisted] = useState(false);

  const refresh = useCallback(async () => {
    const found = await scan();
    setModels(found.models);
    setPersisted(found.persisted);
  }, []);

  useEffect(() => {
    if (!enabled) {
      return undefined;
    }
    let live = true;
    void scan().then((found) => {
      if (live) {
        setModels(found.models);
        setPersisted(found.persisted);
      }
    });
    return () => {
      live = false;
    };
  }, [enabled]);

  const remove = useCallback(
    async (model: CachedModel) => {
      const remover = { llm: deleteLlm, asr: deleteAsr, voice: deleteVoice }[
        model.kind
      ];
      await remover(model.id);
      await refresh();
    },
    [refresh],
  );

  return { models, persisted, remove };
}

export { useCachedModels };
export type { CachedModel };
