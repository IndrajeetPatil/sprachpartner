// Whisper was trained on subtitled video, so on silence or noise it tends to
// "hear" credits such as "Untertitel im Auftrag des ZDF". Drop those.

const HALLUCINATIONS = [
  /untertitel(?:ung)?\b[^.!?]*[.!?]?/giu,
  /vielen dank fürs zuschauen[.!?]?/giu,
  /copyright\b[^.!?]*[.!?]?/giu,
  /swr \d{4}[.!?]?/giu,
  /\*[^*]*\*/gu,
  /\[[^\]]*\]/gu,
  /\([^)]*\)/gu,
];

/** Below this loudness the recording is treated as silence. */
const SILENCE_RMS = 0.004;

/**
 * Removes known recogniser artefacts and normalises spacing.
 * @param text - Raw recogniser output.
 * @returns Clean text, possibly empty.
 */
function cleanTranscript(text: string): string {
  let clean = text;
  for (const pattern of HALLUCINATIONS) {
    clean = clean.replaceAll(pattern, " ");
  }
  return clean.replaceAll(/\s+/gu, " ").trim();
}

export { SILENCE_RMS, cleanTranscript };
