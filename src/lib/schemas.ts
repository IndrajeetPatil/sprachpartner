// Zod schemas for every value that crosses a boundary: model output, the
// IndexedDB store, and stored settings. Validate rather than assert types.
import { z } from "zod";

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

const correctionSchema = z.object({
  wrong: z.string(),
  right: z.string(),
  type: correctionTypeSchema,
  explanation: z.string(),
});
type Correction = z.infer<typeof correctionSchema>;

const feedbackSchema = z.object({
  corrected: z.string(),
  corrections: z.array(correctionSchema),
});
type Feedback = z.infer<typeof feedbackSchema>;

const messageSchema = z.object({
  id: z.string(),
  role: z.enum(["tutor", "learner"]),
  text: z.string(),
  at: z.number(),
  source: z.enum(["voice", "typed"]).optional(),
  feedback: feedbackSchema.optional(),
  /** The correction check was abandoned, so the sentence is unchecked. */
  unchecked: z.boolean().optional(),
  checkFailure: z.enum(["timeout", "format", "error"]).optional(),
  translation: z.string().optional(),
});
type Message = z.infer<typeof messageSchema>;

const conversationSchema = z.object({
  id: z.string(),
  topic: z.string(),
  level: levelSchema,
  model: z.string(),
  asrModel: z.string().optional(),
  /** Piper voice id or "system". Earlier conversations only recorded the tutor. */
  voiceModel: z.string().optional(),
  createdAt: z.number(),
  updatedAt: z.number(),
  messages: z.array(messageSchema),
});
type Conversation = z.infer<typeof conversationSchema>;

const vocabEntrySchema = z.object({
  id: z.string(),
  wrong: z.string(),
  right: z.string(),
  type: correctionTypeSchema,
  explanation: z.string(),
  example: z.string(),
  conversationId: z.string(),
  at: z.number(),
});
type VocabEntry = z.infer<typeof vocabEntrySchema>;

const settingsSchema = z.object({
  llmModel: z.string(),
  asrModel: z.string(),
  level: levelSchema,
  speakReplies: z.boolean(),
  /** "natural" is the downloaded Piper voice; "system" downloads nothing. */
  voice: z.enum(["natural", "system"]).default("natural"),
});
type Settings = z.infer<typeof settingsSchema>;

const themeSchema = z.enum(["light", "dark"]);
type Theme = z.infer<typeof themeSchema>;

export {
  LEVELS,
  CORRECTION_TYPES,
  levelSchema,
  correctionSchema,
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
