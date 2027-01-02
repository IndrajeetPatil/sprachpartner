// Messages between the page and the text-to-speech worker.
import { z } from "zod";

import {
  errorMessageSchema,
  progressMessageSchema,
  readyMessageSchema,
} from "./workerClient.ts";

const ttsAssetsSchema = z
  .strictObject({
    /** ONNX Runtime WebAssembly binary, served by this site. */
    onnxWasm: z.string().min(1),
    /** espeak-ng phonemiser binary and its language data, served by this site. */
    piperWasm: z.string().min(1),
    piperData: z.string().min(1),
  })
  .readonly();

const ttsRequestSchema = z.discriminatedUnion("type", [
  z
    .strictObject({
      type: z.literal("load"),
      voice: z.string().min(1),
      assets: ttsAssetsSchema,
    })
    .readonly(),
  z
    .strictObject({
      type: z.literal("speak"),
      id: z.number().int().positive(),
      text: z.string().min(1),
    })
    .readonly(),
]);

const ttsResponseSchema = z.discriminatedUnion("type", [
  progressMessageSchema,
  readyMessageSchema,
  z
    .strictObject({
      type: z.literal("audio"),
      id: z.number().int().positive(),
      wav: z.instanceof(Blob),
    })
    .readonly(),
  errorMessageSchema,
]);

type TtsRequest = z.infer<typeof ttsRequestSchema>;
type TtsResponse = z.infer<typeof ttsResponseSchema>;

export { ttsRequestSchema, ttsResponseSchema };
export type { TtsRequest, TtsResponse };
