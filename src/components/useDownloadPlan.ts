import { useEffect, useState } from "react";

import {
  asrCached,
  llmCached,
  persistStorage,
  voiceCached,
} from "../lib/modelCache.ts";
import { VOICE_OPTION, asrOption, llmOption } from "../lib/models.ts";
import { modelBuild } from "../lib/webgpu.ts";
import type { Download } from "./DownloadConsent.tsx";

/**
 * Works out which models still need downloading and holds the learner's
 * consent. Cached models need no consent.
 * @param llmModel - WebLLM model id.
 * @param asrModel - Whisper model id.
 * @returns Pending downloads (null while checking), consent, and its setter.
 */
function useDownloadPlan(
  llmModel: string,
  asrModel: string,
  naturalVoice: boolean,
): { downloads: Download[] | null; accepted: boolean; accept: () => void } {
  const [downloads, setDownloads] = useState<Download[] | null>(null);
  const [accepted, setAccepted] = useState(false);

  useEffect(() => {
    let live = true;
    const llm = llmOption(llmModel);
    const asr = asrOption(asrModel);
    const everything: Download[] = [
      { label: `Tutor: ${llm.label}`, megabytes: llm.downloadMb },
      { label: `Speech: ${asr.label}`, megabytes: asr.downloadMb },
      ...(naturalVoice
        ? [
            {
              label: `Voice: ${VOICE_OPTION.label}`,
              megabytes: VOICE_OPTION.downloadMb,
            },
          ]
        : []),
    ];
    const check = async () => {
      const build = await modelBuild(llmModel);
      const cached = await Promise.all([
        llmCached(build),
        asrCached(asrModel),
        voiceCached(VOICE_OPTION.id),
      ]);
      return everything.filter((_, index) => cached[index] !== true);
    };
    void check()
      // If the cache cannot be read, assume everything must be downloaded:
      // asking needlessly is better than downloading unasked.
      .catch(() => everything)
      .then((pending) => {
        if (live) {
          setDownloads(pending);
          setAccepted(pending.length === 0);
        }
      });
    return () => {
      live = false;
    };
  }, [llmModel, asrModel, naturalVoice]);

  const accept = () => {
    setAccepted(true);
    // Ask the browser to keep the models; the download goes ahead either way.
    void persistStorage().catch(() => false);
  };

  return { downloads, accepted, accept };
}

export { useDownloadPlan };
