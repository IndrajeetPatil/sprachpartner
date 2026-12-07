// Microphone audio arrives at the device rate (often 44.1 or 48 kHz); Whisper
// expects 16 kHz mono. Resampling here avoids relying on browsers that can
// run an AudioContext at 16 kHz.

const WHISPER_RATE = 16_000;

/**
 * Averages samples into the target rate (a box filter, enough for speech).
 * @param input - Mono samples.
 * @param fromRate - Sample rate of the input.
 * @param toRate - Desired sample rate.
 * @returns Resampled audio.
 */
function resample(
  input: Float32Array,
  fromRate: number,
  toRate: number = WHISPER_RATE,
): Float32Array {
  if (fromRate === toRate) {
    return input;
  }
  const ratio = fromRate / toRate;
  const length = Math.floor(input.length / ratio);
  const output = new Float32Array(length);
  for (let i = 0; i < length; i += 1) {
    const start = Math.floor(i * ratio);
    const end = Math.min(
      input.length,
      Math.max(start + 1, Math.floor((i + 1) * ratio)),
    );
    let sum = 0;
    for (let j = start; j < end; j += 1) {
      sum += input[j] ?? 0;
    }
    output[i] = sum / (end - start);
  }
  return output;
}

/**
 * Concatenates recorded chunks into one buffer.
 * @param chunks - Sample blocks in order.
 * @returns All samples.
 */
function concatChunks(chunks: readonly Float32Array[]): Float32Array {
  const total = chunks.reduce((sum, chunk) => sum + chunk.length, 0);
  const output = new Float32Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    output.set(chunk, offset);
    offset += chunk.length;
  }
  return output;
}

/**
 * Root-mean-square loudness, for the recording level meter.
 * @param samples - Audio samples.
 * @returns RMS between 0 and 1.
 */
function rms(samples: Float32Array): number {
  if (samples.length === 0) {
    return 0;
  }
  let sum = 0;
  for (const sample of samples) {
    sum += sample * sample;
  }
  return Math.sqrt(sum / samples.length);
}

export { WHISPER_RATE, resample, concatChunks, rms };
