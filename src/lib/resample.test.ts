import { describe, expect, test } from "vite-plus/test";

import { WHISPER_RATE, concatChunks, resample, rms } from "./resample.ts";

describe("resample", () => {
  test("returns the input unchanged at the target rate", () => {
    const input = new Float32Array([0.1, 0.2]);
    expect(resample(input, WHISPER_RATE)).toBe(input);
  });

  test("averages blocks when downsampling", () => {
    const output = resample(new Float32Array([1, 3, 5, 7, 9, 11]), 48_000);
    expect([...output]).toStrictEqual([3, 9]);
  });

  test("handles non-integer ratios without dropping the tail", () => {
    const output = resample(new Float32Array(441).fill(0.5), 44_100);
    expect(output).toHaveLength(160);
    expect(output.every((sample) => Math.abs(sample - 0.5) < 1e-6)).toBe(true);
  });
});

describe("concatChunks", () => {
  test("joins chunks in order", () => {
    const joined = concatChunks([
      new Float32Array([1, 2]),
      new Float32Array([3]),
    ]);
    expect([...joined]).toStrictEqual([1, 2, 3]);
  });
});

describe("rms", () => {
  test("is zero for silence and empty input", () => {
    expect(rms(new Float32Array(4))).toBe(0);
    expect(rms(new Float32Array())).toBe(0);
  });

  test("measures loudness", () => {
    expect(rms(new Float32Array([0.5, -0.5]))).toBeCloseTo(0.5);
  });
});
