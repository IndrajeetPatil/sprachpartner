// Zod schemas for Hugging Face Hub and GitHub API responses audited by
// scripts/checkModels.ts.
import { z } from "zod";

const modelInfoSchema = z
  .object({
    sha: z.string().min(1),
    downloads: z.number().finite().nonnegative().optional(),
    likes: z.number().finite().nonnegative().optional(),
    gated: z.union([z.boolean(), z.string()]).optional(),
    disabled: z.boolean().optional(),
    private: z.boolean().optional(),
    cardData: z
      .object({
        license: z.string().optional(),
      })
      .readonly()
      .optional(),
  })
  .readonly();

const scannerStatusSchema = z
  .object({
    status: z.string().min(1),
  })
  .readonly();

const treeEntrySchema = z
  .object({
    type: z.enum(["file", "directory"]),
    path: z.string().min(1),
    securityFileStatus: z.record(z.string(), z.unknown()).optional(),
  })
  .readonly();

const commitInfoSchema = z
  .object({
    sha: z.string().min(1),
  })
  .readonly();

type ModelInfo = z.infer<typeof modelInfoSchema>;
type TreeEntry = z.infer<typeof treeEntrySchema>;

export {
  modelInfoSchema,
  scannerStatusSchema,
  treeEntrySchema,
  commitInfoSchema,
};
export type { ModelInfo, TreeEntry };
