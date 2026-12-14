// Starts loading already-downloaded models while the learner is still on the
// home screen, so a conversation can begin without the load wait. Models that
// are not downloaded are left alone: downloading always needs consent.
import { loadAsr } from "./asr.ts";
import { loadLlm } from "./llm.ts";
import { asrCached, llmCached, voiceCached } from "./modelCache.ts";
import { VOICE_OPTION } from "./models.ts";
import type { Settings } from "./schemas.ts";
import { loadVoice } from "./tts.ts";
import { modelBuild, webGpuProblem } from "./webgpu.ts";

/** Ignores progress: the chat screen reports it if the learner gets there first. */
const quiet = () => {};

/**
 * Whether the natural voice is chosen and already downloaded.
 * @param settings - The learner's model choices.
 * @returns True when the voice should load.
 */
async function voiceWanted(settings: Settings): Promise<boolean> {
  return settings.voice === "natural" && voiceCached(VOICE_OPTION.id);
}

/**
 * Loads every model in the settings that is already cached.
 * @param settings - The learner's model choices.
 */
async function warmUp(
  settings: Settings,
  active: () => boolean,
): Promise<void> {
  if ((await webGpuProblem()) !== null) {
    return;
  }
  const build = await modelBuild(settings.llmModel);
  const loads: readonly [Promise<boolean>, () => Promise<void>][] = [
    [llmCached(build), async () => loadLlm(build, quiet)],
    [
      asrCached(settings.asrModel),
      async () => loadAsr(settings.asrModel, quiet),
    ],
    [voiceWanted(settings), async () => loadVoice(quiet)],
  ];
  const cached = await Promise.all(loads.map(async ([isCached]) => isCached));
  if (!active()) {
    return;
  }
  // Speech and voice run on other workers, so they load alongside the model.
  await Promise.all(
    loads.filter((_, index) => cached[index]).map(async ([, load]) => load()),
  );
}

export { warmUp };
