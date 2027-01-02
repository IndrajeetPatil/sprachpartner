import { describe, expect, test } from "vite-plus/test";

import {
  commitInfoSchema,
  modelInfoSchema,
  scannerStatusSchema,
  treeEntrySchema,
} from "./modelAuditSchemas.ts";

describe("modelAuditSchemas", () => {
  test("parse valid Hugging Face and GitHub API payloads and strip extra fields", () => {
    const info = modelInfoSchema.parse({
      sha: "abc123",
      downloads: 100,
      likes: 5,
      gated: false,
      private: false,
      disabled: false,
      cardData: { license: "mit", extra: true },
      siblings: [],
    });
    expect(info).toStrictEqual({
      sha: "abc123",
      downloads: 100,
      likes: 5,
      gated: false,
      private: false,
      disabled: false,
      cardData: { license: "mit" },
    });

    expect(
      treeEntrySchema.safeParse({
        type: "file",
        path: "model.onnx",
        securityFileStatus: { status: "safe" },
        size: 1024,
      }).success,
    ).toBe(true);

    expect(
      commitInfoSchema.safeParse({ sha: "deadbeef", html_url: "https://..." })
        .success,
    ).toBe(true);

    expect(scannerStatusSchema.safeParse({ status: "safe" }).success).toBe(
      true,
    );
  });

  test("reject malformed API payloads", () => {
    expect(modelInfoSchema.safeParse({ sha: "" }).success).toBe(false);
    expect(
      modelInfoSchema.safeParse({ sha: "abc", downloads: -5 }).success,
    ).toBe(false);
    expect(
      treeEntrySchema.safeParse({ type: "symlink", path: "a" }).success,
    ).toBe(false);
    expect(commitInfoSchema.safeParse({}).success).toBe(false);
    expect(scannerStatusSchema.safeParse({ status: 42 }).success).toBe(false);
  });
});
