// Reads tutor messages aloud: with the Piper neural voice when it is loaded,
// otherwise with the system's German voice. Only on-device system voices are
// used, since some browsers offer network voices that send text to a server.
import { splitSentences } from "./sentences.ts";
import { synthesise, voiceReady } from "./tts.ts";

let playing: HTMLAudioElement | null = null;
/** Bumped on every new utterance or stop, so stale playback gives up. */
let generation = 0;

/** Recently synthesised sentences, so replaying a message is instant. */
const CACHE_LIMIT = 60;
const synthesised = new Map<string, Promise<Blob>>();

/**
 * Synthesises one sentence, reusing earlier audio for the same sentence.
 * @param sentence - Text.
 * @returns WAV audio.
 */
async function sentenceAudio(sentence: string): Promise<Blob> {
  let audio = synthesised.get(sentence);
  if (audio === undefined) {
    audio = synthesise(sentence);
    audio.catch(() => synthesised.delete(sentence));
    synthesised.set(sentence, audio);
    const oldest = synthesised.keys().next().value;
    if (synthesised.size > CACHE_LIMIT && oldest !== undefined) {
      synthesised.delete(oldest);
    }
  }
  return audio;
}

/**
 * Starts synthesising the finished sentences of a reply that is still being
 * written, so reading it aloud can begin without waiting.
 * @param text - The reply so far.
 * @param complete - Whether the reply is finished, making the last sentence final too.
 */
function prefetchSpeech(text: string, complete: boolean): void {
  if (!voiceReady()) {
    return;
  }
  const sentences = splitSentences(text);
  const finished = complete ? sentences : sentences.slice(0, -1);
  for (const sentence of finished) {
    void sentenceAudio(sentence).catch(() => undefined);
  }
}

/**
 * Plays WAV audio to the end.
 * @param wav - Audio.
 * @param run - Generation this playback belongs to.
 * @returns Resolves when playback ends or is stopped.
 */
async function play(wav: Blob, run: number): Promise<void> {
  if (run !== generation) {
    return;
  }
  const element = new Audio(URL.createObjectURL(wav));
  playing = element;
  const ended = new Promise<void>((resolve) => {
    element.addEventListener("ended", () => resolve());
    element.addEventListener("pause", () => resolve());
    element.addEventListener("error", () => resolve());
  });
  try {
    // Stopping while playback starts rejects play(); that is a normal stop.
    await element.play();
    await ended;
  } catch {
    element.pause();
  } finally {
    URL.revokeObjectURL(element.src);
  }
}

/**
 * Starts synthesising one sentence.
 * @param sentences - The utterance's sentences.
 * @param index - Which sentence.
 * @returns Its audio, or null past the last sentence.
 */
function audioAt(
  sentences: readonly string[],
  index: number,
): Promise<Blob> | null {
  const sentence = sentences[index];
  return sentence === undefined ? null : sentenceAudio(sentence);
}

/**
 * Speaks with Piper sentence by sentence: the next sentence is synthesised
 * while the current one plays.
 * @param text - Text to read.
 * @param run - Generation of this utterance.
 */
async function speakNatural(text: string, run: number): Promise<void> {
  const sentences = splitSentences(text);
  let next = audioAt(sentences, 0);
  // Sentences play one after another, so each await must finish in order.
  for (let index = 0; next !== null; index += 1) {
    // oxlint-disable-next-line no-await-in-loop
    const wav = await next;
    next = audioAt(sentences, index + 1);
    if (run !== generation) {
      return;
    }
    // oxlint-disable-next-line no-await-in-loop
    await play(wav, run);
  }
}

/**
 * The best on-device German system voice, if there is one.
 * @returns A voice, or null.
 */
function germanVoice(): SpeechSynthesisVoice | null {
  if (!("speechSynthesis" in globalThis)) {
    return null;
  }
  return bestVoice(
    speechSynthesis
      .getVoices()
      .filter((voice) => voice.lang.startsWith("de") && voice.localService),
  );
}

/**
 * Prefers the default de-DE voice, then any de-DE voice, then any German one.
 * @param voices - On-device German voices.
 * @returns The best voice, or null.
 */
function bestVoice(
  voices: readonly SpeechSynthesisVoice[],
): SpeechSynthesisVoice | null {
  const standard = voices.filter((voice) => voice.lang === "de-DE");
  return (
    standard.find((voice) => voice.default) ?? standard[0] ?? voices[0] ?? null
  );
}

/** Stops whatever is speaking. */
function stopSpeaking(): void {
  generation += 1;
  if ("speechSynthesis" in globalThis) {
    speechSynthesis.cancel();
  }
  playing?.pause();
  playing = null;
}

/**
 * Speaks with the system voice.
 * @param text - Text to read.
 * @returns False when there is no on-device German voice.
 */
function speakWithSystem(text: string): boolean {
  const voice = germanVoice();
  if (voice === null) {
    return false;
  }
  const utterance = new SpeechSynthesisUtterance(text);
  utterance.voice = voice;
  utterance.lang = voice.lang;
  utterance.rate = 0.95;
  speechSynthesis.speak(utterance);
  return true;
}

/**
 * Speaks German text, interrupting anything already playing.
 * @param text - Text to read.
 * @param natural - Prefer the Piper voice when it is loaded.
 */
async function speak(text: string, natural: boolean): Promise<void> {
  stopSpeaking();
  if (natural && voiceReady()) {
    await speakNatural(text, generation);
    return;
  }
  speakWithSystem(text);
}

/**
 * Whether any voice can read aloud.
 * @param natural - Whether the Piper voice is chosen.
 * @returns True when speaking is possible.
 */
function canSpeak(natural: boolean): boolean {
  return (natural && voiceReady()) || germanVoice() !== null;
}

export { speak, canSpeak, prefetchSpeech };
