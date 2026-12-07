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
 * Loads every model in the settings that is already cached.
 * @param settings - The learner's model choices.
 */
async function warmUp(settings: Settings): Promise<void> {
  if ((await webGpuProblem()) !== null) {
    return;
  }
  const build = await modelBuild(settings.llmModel);
  const [llm, asr, voice] = await Promise.all([
    llmCached(build),
    asrCached(settings.asrModel),
    settings.voice === "natural" ? voiceCached(VOICE_OPTION.id) : false,
  ]);
  // Speech and voice run on other workers, so they load alongside the model.
  await Promise.all([
    llm ? loadLlm(build, quiet) : null,
    asr ? loadAsr(settings.asrModel, quiet) : null,
    voice ? loadVoice(quiet) : null,
  ]);
}

export { warmUp };
