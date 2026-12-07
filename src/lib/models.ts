// The in-browser models the learner can choose between. `downloadMb` is the
// measured one-off download (weights plus runtime); browsers cache the files
// afterwards, so later visits download nothing.
//
// Every download is pinned to a commit, so a repository changing upstream
// never changes what the app runs. `make models-audit` reports Hugging Face's
// security scans, licence, and popularity for each pin and whether a newer
// commit exists; update a revision only after that audit passes.

interface LlmOption {
  /** WebLLM id of the f16 build; the weights live in `mlc-ai/<id>`. */
  id: string;
  label: string;
  downloadMb: number;
  note: string;
  /** Qwen models think aloud unless told not to. */
  thinking: boolean;
}

const LLM_OPTIONS: readonly LlmOption[] = [
  {
    id: "gemma-4-E2B-it-q4f16_1-MLC",
    label: "Gemma 4 E2B",
    downloadMb: 2800,
    note: "Strong multilingual model, good German for its size",
    thinking: false,
  },
  {
    id: "Ministral-3-3B-Instruct-2512-BF16-q4f16_1-MLC",
    label: "Ministral 3 3B",
    downloadMb: 1930,
    note: "Mistral's European-language model; smallest download",
    thinking: false,
  },
  {
    id: "Qwen3.5-4B-q4f16_1-MLC",
    label: "Qwen 3.5 4B",
    downloadMb: 2370,
    note: "Careful with grammar, slightly slower",
    thinking: true,
  },
  {
    id: "Qwen3.5-9B-q4f16_1-MLC",
    label: "Qwen 3.5 9B",
    downloadMb: 5040,
    note: "Best corrections; needs a recent GPU with 8 GB or more",
    thinking: true,
  },
];

interface AsrOption {
  /** Hugging Face model id. */
  id: string;
  /** Hugging Face commit of the model. */
  revision: string;
  label: string;
  downloadMb: number;
  note: string;
  /** Precision per ONNX graph; large encoders use half precision. */
  encoder: "fp32" | "fp16";
}

const ASR_OPTIONS: readonly AsrOption[] = [
  {
    id: "onnx-community/whisper-small",
    revision: "36050c46d777d46dc4b5f43f6d90574fc38f8732",
    label: "Whisper small",
    downloadMb: 560,
    note: "Balanced accuracy and speed",
    encoder: "fp32",
  },
  {
    id: "onnx-community/whisper-base",
    revision: "27a07b4b52b3a4c5886134bb4320e93e1a4bbc7c",
    label: "Whisper base",
    downloadMb: 210,
    note: "Fastest, misses more words",
    encoder: "fp32",
  },
  {
    id: "onnx-community/whisper-large-v3-turbo",
    revision: "360ebcde2559d60bb474678be3c1de9ef347d01a",
    label: "Whisper large v3 turbo",
    downloadMb: 1610,
    note: "Most accurate, slower on older GPUs",
    encoder: "fp16",
  },
];

/**
 * Hugging Face commit of `mlc-ai/<build>` for every WebLLM build the app can
 * load: each model's f16 build and the f32 build that GPUs without
 * half-precision shaders fall back to.
 */
const LLM_REVISIONS: Readonly<Record<string, string>> = {
  "gemma-4-E2B-it-q4f16_1-MLC": "633df598b7a473759367855273c63912c9e2bc9a",
  "gemma-4-E2B-it-q4f32_1-MLC": "db5bcb53aa58acb27777ba02a891ff5c95d26ccf",
  "Ministral-3-3B-Instruct-2512-BF16-q4f16_1-MLC":
    "eebad8da4ac64947d8dc9507007fc0279bf52454",
  "Ministral-3-3B-Instruct-2512-BF16-q4f32_1-MLC":
    "37ac6cfe41d24aff036c6b3fe37e1469272c4cb4",
  "Qwen3.5-4B-q4f16_1-MLC": "44b42469f9e192814bfd90440e3b377d89ba7a13",
  "Qwen3.5-4B-q4f32_1-MLC": "ce39652c7b493d59331e40ef9c7a87de5a47abe3",
  "Qwen3.5-9B-q4f16_1-MLC": "c7c5d3f5a81e37b8facbb72970940a1b131314a8",
  "Qwen3.5-9B-q4f32_1-MLC": "f8f042bfb68cb88573af4c8e0ef9b1a26bef4ad0",
};

/**
 * Commit of mlc-ai/binary-mlc-llm-libs on GitHub that serves the compiled
 * WebGPU model libraries. They are executable code, so they are pinned too.
 */
const MODEL_LIB_REVISION = "5b7251f3bdce957be2a7bf73a6f6c560d9874df4";

/**
 * The natural German voice: Piper's Thorsten (114 MB) plus the phonemiser's
 * language data (17 MB) and the ONNX runtime (14 MB), all fetched on first use.
 * piper-tts-web hard-codes a third-party mirror on `main`; the pnpm patch in
 * `patches/` points it at this upstream repository and commit instead, and a
 * unit test keeps the two in step.
 */
const VOICE_OPTION = {
  id: "de_DE-thorsten-high",
  repo: "rhasspy/piper-voices",
  path: "de/de_DE/thorsten/high",
  revision: "7e394cbe8861b97c4b4bccbae60f2ce57dcd916f",
  label: "Thorsten (natural German voice)",
  downloadMb: 145,
} as const;

const DEFAULT_LLM = LLM_OPTIONS[0]?.id ?? "";
const DEFAULT_ASR = ASR_OPTIONS[0]?.id ?? "";

/**
 * Looks up a language model by id, falling back to the default.
 * @param id - Model id.
 * @returns The option.
 */
function llmOption(id: string): LlmOption {
  const fallback = LLM_OPTIONS[0];
  if (fallback === undefined) {
    throw new Error("no language models configured");
  }
  const base = id.replace("q4f32_1", "q4f16_1");
  return LLM_OPTIONS.find((option) => option.id === base) ?? fallback;
}

/**
 * Looks up a speech model by id, falling back to the default.
 * @param id - Model id.
 * @returns The option.
 */
function asrOption(id: string): AsrOption {
  const fallback = ASR_OPTIONS[0];
  if (fallback === undefined) {
    throw new Error("no speech models configured");
  }
  return ASR_OPTIONS.find((option) => option.id === id) ?? fallback;
}

/**
 * A download size for people deciding whether to spend their data on it.
 * @param megabytes - Size in MB.
 * @returns For example "2.8 GB" or "560 MB".
 */
function formatSize(megabytes: number): string {
  const perGb = 1000;
  return megabytes >= perGb
    ? `${(megabytes / perGb).toLocaleString("en-GB", { maximumFractionDigits: 1 })} GB`
    : `${megabytes.toLocaleString("en-GB")} MB`;
}

export {
  formatSize,
  LLM_OPTIONS,
  ASR_OPTIONS,
  VOICE_OPTION,
  LLM_REVISIONS,
  MODEL_LIB_REVISION,
  DEFAULT_LLM,
  DEFAULT_ASR,
  llmOption,
  asrOption,
};
export type { LlmOption, AsrOption };
