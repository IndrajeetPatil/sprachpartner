// Messages between the page and the text-to-speech worker.

interface TtsAssets {
  /** ONNX Runtime WebAssembly binary, served by this site. */
  onnxWasm: string;
  /** espeak-ng phonemiser binary and its language data, served by this site. */
  piperWasm: string;
  piperData: string;
}

type TtsRequest =
  | { type: "load"; voice: string; assets: TtsAssets }
  | { type: "speak"; id: number; text: string };

type TtsResponse =
  | { type: "progress"; loaded: number; total: number }
  | { type: "ready" }
  | { type: "audio"; id: number; wav: Blob }
  | { type: "error"; id: number | null; message: string };

export type { TtsAssets, TtsRequest, TtsResponse };
