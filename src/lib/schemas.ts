// Zod schemas for every value that crosses a boundary: model output, the
// IndexedDB store, and stored settings. Validate rather than assert types.
import { z } from "zod";

import { ASR_OPTIONS, LLM_OPTIONS } from "./models.ts";

const LEVELS = ["A2", "B1", "B2", "C1"] as const;
const levelSchema = z.enum(LEVELS);
type Level = z.infer<typeof levelSchema>;

const CORRECTION_TYPES = [
  "grammar",
  "vocabulary",
  "pronunciation",
  "spelling",
  "word-order",
] as const;
const correctionTypeSchema = z.enum(CORRECTION_TYPES);
type CorrectionType = z.infer<typeof correctionTypeSchema>;

const MAX_TOPIC_LENGTH = 120;
const MAX_MESSAGE_LENGTH = 4000;

const nonEmptyString = z.string().min(1);
const timestampSchema = z.number().finite().nonnegative();
const messageTextSchema = nonEmptyString.max(MAX_MESSAGE_LENGTH);

const llmModelSchema = nonEmptyString.refine(
  (id) => LLM_OPTIONS.some((option) => option.id === id),
  { message: "Unknown language model" },
);

const asrModelSchema = nonEmptyString.refine(
  (id) => ASR_OPTIONS.some((option) => option.id === id),
  { message: "Unknown speech model" },
);

const voiceSchema = z.enum(["natural", "system"]);

const correctionSchema = z
  .strictObject({
    wrong: nonEmptyString,
    right: nonEmptyString,
    type: correctionTypeSchema,
    /** Legacy stored corrections could be saved without a reason. */
    explanation: z.string(),
  })
  .readonly();
type Correction = z.infer<typeof correctionSchema>;

const feedbackSchema = z
  .strictObject({
    corrected: nonEmptyString,
    corrections: z.array(correctionSchema).readonly(),
  })
  .readonly();
type Feedback = z.infer<typeof feedbackSchema>;

const messageSchema = z
  .strictObject({
    id: nonEmptyString,
    role: z.enum(["tutor", "learner"]),
    text: nonEmptyString,
    at: timestampSchema,
    source: z.enum(["voice", "typed"]).optional(),
    feedback: feedbackSchema.optional(),
    /** The correction check was abandoned, so the sentence is unchecked. */
    unchecked: z.boolean().optional(),
    checkFailure: z.enum(["timeout", "format", "error"]).optional(),
    translation: nonEmptyString.optional(),
  })
  .readonly();
type Message = z.infer<typeof messageSchema>;

const conversationSchema = z
  .strictObject({
    id: nonEmptyString,
    topic: z.string(),
    level: levelSchema,
    model: nonEmptyString,
    asrModel: nonEmptyString.optional(),
    /** Piper voice id or "system". Earlier conversations only recorded the tutor. */
    voiceModel: nonEmptyString.optional(),
    createdAt: timestampSchema,
    updatedAt: timestampSchema,
    messages: z.array(messageSchema).readonly(),
  })
  .readonly();
type Conversation = z.infer<typeof conversationSchema>;

const vocabEntrySchema = z
  .strictObject({
    id: nonEmptyString,
    wrong: nonEmptyString,
    right: nonEmptyString,
    type: correctionTypeSchema,
    explanation: z.string(),
    example: nonEmptyString,
    conversationId: nonEmptyString,
    at: timestampSchema,
  })
  .readonly();
type VocabEntry = z.infer<typeof vocabEntrySchema>;

const settingsSchema = z
  .strictObject({
    llmModel: llmModelSchema,
    asrModel: asrModelSchema,
    level: levelSchema,
    speakReplies: z.boolean(),
    /** "natural" is the downloaded Piper voice; "system" downloads nothing. */
    voice: voiceSchema.default("natural"),
  })
  .readonly();
type Settings = z.infer<typeof settingsSchema>;

const themeSchema = z.enum(["light", "dark"]);
type Theme = z.infer<typeof themeSchema>;

export {
  LEVELS,
  CORRECTION_TYPES,
  MAX_TOPIC_LENGTH,
  MAX_MESSAGE_LENGTH,
  messageTextSchema,
  levelSchema,
  llmModelSchema,
  asrModelSchema,
  voiceSchema,
  correctionSchema,
  feedbackSchema,
  conversationSchema,
  vocabEntrySchema,
  settingsSchema,
  themeSchema,
};
export type {
  Level,
  CorrectionType,
  Correction,
  Feedback,
  Message,
  Conversation,
  VocabEntry,
  Settings,
  Theme,
};
