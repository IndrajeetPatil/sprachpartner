// Microphone capture: raw samples through an audio worklet, resampled to the
// 16 kHz Whisper expects. Audio stays in memory and is never stored.
import { WHISPER_RATE, concatChunks, resample, rms } from "./resample.ts";

/**
 * Stops every track of a microphone stream.
 * @param stream - The stream, if one was opened.
 */
function releaseMicrophone(stream: MediaStream | null): void {
  for (const track of stream?.getTracks() ?? []) {
    track.stop();
  }
}

/** Whisper reads at most 30 seconds at a time; previews use the latest. */
const PREVIEW_SECONDS = 30;

class Recorder {
  private context: AudioContext | null = null;
  private stream: MediaStream | null = null;
  private stopped = false;
  private chunks: Float32Array[] = [];

  /**
   * Starts recording.
   * @param onLevel - Called with the loudness of each block (0–1).
   */
  async start(onLevel: (level: number) => void): Promise<void> {
    this.chunks = [];
    this.stream = await navigator.mediaDevices.getUserMedia({
      audio: {
        channelCount: 1,
        echoCancellation: true,
        noiseSuppression: true,
        autoGainControl: true,
      },
    });
    // Permission may arrive after cancellation or navigation.
    if (this.stopped) {
      releaseMicrophone(this.stream);
      this.stream = null;
      return;
    }
    this.context = new AudioContext();
    await this.context.audioWorklet.addModule(
      `${import.meta.env.BASE_URL}recorder-worklet.js`,
    );
    if (this.stopped) return;
    const source = this.context.createMediaStreamSource(this.stream);
    const node = new AudioWorkletNode(this.context, "recorder");
    node.port.addEventListener("message", (event: MessageEvent) => {
      if (event.data instanceof Float32Array) {
        this.chunks.push(event.data);
        onLevel(rms(event.data));
      }
    });
    node.port.start();
    source.connect(node);
  }

  /**
   * The audio recorded so far, for a live preview.
   * @returns Up to the last 30 seconds at 16 kHz.
   */
  snapshot(): Float32Array {
    const rate = this.context?.sampleRate ?? WHISPER_RATE;
    const all = resample(concatChunks(this.chunks), rate);
    return all.slice(-PREVIEW_SECONDS * WHISPER_RATE);
  }

  /**
   * Stops recording and releases the microphone.
   * @returns All audio at 16 kHz.
   */
  async stop(): Promise<Float32Array> {
    const rate = this.context?.sampleRate ?? WHISPER_RATE;
    this.stopped = true;
    releaseMicrophone(this.stream);
    const context = this.context;
    this.context = null;
    this.stream = null;
    await context?.close();
    const audio = resample(concatChunks(this.chunks), rate);
    this.chunks = [];
    return audio;
  }
}

export { Recorder };
