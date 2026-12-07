// Messages between the page and the speech-recognition worker.

type AsrRequest =
  | {
      type: "load";
      model: string;
      revision: string;
      encoder: "fp32" | "fp16";
    }
  | { type: "transcribe"; id: number; audio: Float32Array };

type AsrResponse =
  | { type: "progress"; progress: number; loaded: number; total: number }
  | { type: "ready" }
  | { type: "result"; id: number; text: string }
  | { type: "error"; id: number | null; message: string };

export type { AsrRequest, AsrResponse };
