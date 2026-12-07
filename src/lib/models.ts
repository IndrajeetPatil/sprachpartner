// The in-browser models the learner can choose between. `downloadMb` is the
// measured one-off download (weights plus runtime); browsers cache the files
// afterwards, so later visits download nothing.

interface LlmOption {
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
  id: string;
  label: string;
  downloadMb: number;
  note: string;
  /** Precision per ONNX graph; large encoders use half precision. */
  encoder: "fp32" | "fp16";
}

const ASR_OPTIONS: readonly AsrOption[] = [
  {
    id: "onnx-community/whisper-small",
    label: "Whisper small",
    downloadMb: 560,
    note: "Balanced accuracy and speed",
    encoder: "fp32",
  },
  {
    id: "onnx-community/whisper-base",
    label: "Whisper base",
    downloadMb: 210,
    note: "Fastest, misses more words",
    encoder: "fp32",
  },
  {
    id: "onnx-community/whisper-large-v3-turbo",
    label: "Whisper large v3 turbo",
    downloadMb: 1610,
    note: "Most accurate, slower on older GPUs",
    encoder: "fp16",
  },
];

/**
 * The natural German voice: Piper's Thorsten (114 MB) plus the phonemiser's
 * language data (17 MB) and the ONNX runtime (14 MB), all fetched on first use.
 */
const VOICE_OPTION = {
  id: "de_DE-thorsten-high",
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
  DEFAULT_LLM,
  DEFAULT_ASR,
  llmOption,
  asrOption,
};
export type { LlmOption, AsrOption };
