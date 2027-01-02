// Messages between the page and the speech-recognition worker, and the
// Whisper pipeline output shape.
import { z } from "zod";

import {
  errorMessageSchema,
  progressMessageSchema,
  readyMessageSchema,
} from "./workerClient.ts";

const asrRequestSchema = z.discriminatedUnion("type", [
  z
    .strictObject({
      type: z.literal("load"),
      model: z.string().min(1),
      revision: z.string().min(1),
      encoder: z.enum(["fp32", "fp16"]),
    })
    .readonly(),
  z
    .strictObject({
      type: z.literal("transcribe"),
      id: z.number().int().positive(),
      audio: z.custom<Float32Array>((value) => value instanceof Float32Array),
    })
    .readonly(),
]);

const asrResponseSchema = z.discriminatedUnion("type", [
  progressMessageSchema,
  readyMessageSchema,
  z
    .strictObject({
      type: z.literal("result"),
      id: z.number().int().positive(),
      text: z.string(),
    })
    .readonly(),
  errorMessageSchema,
]);

const whisperItemSchema = z
  .strictObject({
    text: z.string(),
    chunks: z.array(z.unknown()).readonly().optional(),
  })
  .readonly();

const whisperOutputSchema = z.union([
  whisperItemSchema,
  z.array(whisperItemSchema).readonly(),
]);

type AsrRequest = z.infer<typeof asrRequestSchema>;
type AsrResponse = z.infer<typeof asrResponseSchema>;

/**
 * Extracts the transcript string from a Whisper pipeline result.
 * @param output - Raw pipeline output.
 * @returns The transcript, or empty when invalid or missing.
 */
function parseWhisperOutput(output: unknown): string {
  const parsed = whisperOutputSchema.safeParse(output);
  if (!parsed.success) {
    return "";
  }
  const list = Array.isArray(parsed.data) ? parsed.data : [parsed.data];
  return list[0]?.text ?? "";
}

export {
  asrRequestSchema,
  asrResponseSchema,
  whisperOutputSchema,
  parseWhisperOutput,
};
export type { AsrRequest, AsrResponse };
