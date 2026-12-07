// WebLLM needs WebGPU. Check up front so the page can explain instead of
// failing halfway through a download.

/**
 * Whether this browser can run the language model.
 * @returns A reason it cannot, or null when WebGPU is available.
 */
async function webGpuProblem(): Promise<string | null> {
  const gpu = (
    navigator as Navigator & {
      gpu?: { requestAdapter: () => Promise<unknown> };
    }
  ).gpu;
  if (gpu === undefined) {
    return "This browser has no WebGPU. Use a recent Chrome, Edge, or Safari 26 or later.";
  }
  try {
    const adapter = await gpu.requestAdapter();
    return adapter === null
      ? "WebGPU is present but no GPU adapter is available."
      : null;
  } catch {
    return "WebGPU is present but no GPU adapter is available.";
  }
}

/**
 * Whether the GPU supports half-precision shaders, which the smaller
 * `q4f16` model builds need; others fall back to `q4f32` builds.
 * @returns True when `shader-f16` is available.
 */
async function supportsF16(): Promise<boolean> {
  const gpu = (
    navigator as Navigator & {
      gpu?: {
        requestAdapter: () => Promise<{ features: ReadonlySet<string> } | null>;
      };
    }
  ).gpu;
  const adapter = await gpu?.requestAdapter().catch(() => null);
  return adapter?.features.has("shader-f16") ?? false;
}

/**
 * The build of a model this GPU can run: GPUs without half-precision shaders
 * need the f32 build.
 * @param id - Model id of the f16 build.
 * @returns The id to load.
 */
async function modelBuild(id: string): Promise<string> {
  return (await supportsF16()) ? id : id.replace("q4f16_1", "q4f32_1");
}

export { webGpuProblem, modelBuild };
