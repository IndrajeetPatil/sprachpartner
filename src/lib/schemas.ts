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

const MAX_ID_LENGTH = 128;
const MAX_TOPIC_LENGTH = 120;
const MAX_MESSAGE_LENGTH = 4000;
const MAX_CORRECTION_TEXT_LENGTH = 500;
const MAX_MODEL_ID_LENGTH = 200;
const MAX_CORRECTIONS = 50;
const MAX_MESSAGES = 1000;

const idSchema = z.string().min(1).max(MAX_ID_LENGTH);
const timestampSchema = z.number().finite().nonnegative();
const messageTextSchema = z.string().min(1).max(MAX_MESSAGE_LENGTH);
const correctionTextSchema = z.string().min(1).max(MAX_CORRECTION_TEXT_LENGTH);
const modelIdSchema = z.string().min(1).max(MAX_MODEL_ID_LENGTH);

const llmModelSchema = modelIdSchema.refine(
  (id) => LLM_OPTIONS.some((option) => option.id === id),
  { message: "Unknown language model" },
);

const asrModelSchema = modelIdSchema.refine(
  (id) => ASR_OPTIONS.some((option) => option.id === id),
  { message: "Unknown speech model" },
);

const voiceSchema = z.enum(["natural", "system"]);

const correctionSchema = z
  .strictObject({
    wrong: correctionTextSchema,
    right: correctionTextSchema,
    type: correctionTypeSchema,
    explanation: correctionTextSchema,
  })
  .readonly();
type Correction = z.infer<typeof correctionSchema>;

const feedbackSchema = z
  .strictObject({
    corrected: messageTextSchema,
    corrections: z.array(correctionSchema).max(MAX_CORRECTIONS).readonly(),
  })
  .readonly();
type Feedback = z.infer<typeof feedbackSchema>;

const messageSchema = z
  .strictObject({
    id: idSchema,
    role: z.enum(["tutor", "learner"]),
    text: messageTextSchema,
    at: timestampSchema,
    source: z.enum(["voice", "typed"]).optional(),
    feedback: feedbackSchema.optional(),
    /** The correction check was abandoned, so the sentence is unchecked. */
    unchecked: z.boolean().optional(),
    checkFailure: z.enum(["timeout", "format", "error"]).optional(),
    translation: messageTextSchema.optional(),
  })
  .readonly();
type Message = z.infer<typeof messageSchema>;

const conversationSchema = z
  .strictObject({
    id: idSchema,
    topic: z.string().max(MAX_TOPIC_LENGTH),
    level: levelSchema,
    model: modelIdSchema,
    asrModel: modelIdSchema.optional(),
    /** Piper voice id or "system". Earlier conversations only recorded the tutor. */
    voiceModel: modelIdSchema.optional(),
    createdAt: timestampSchema,
    updatedAt: timestampSchema,
    messages: z.array(messageSchema).max(MAX_MESSAGES).readonly(),
  })
  .readonly();
type Conversation = z.infer<typeof conversationSchema>;

const vocabEntrySchema = z
  .strictObject({
    id: idSchema,
    wrong: correctionTextSchema,
    right: correctionTextSchema,
    type: correctionTypeSchema,
    explanation: correctionTextSchema,
    example: messageTextSchema,
    conversationId: idSchema,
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
