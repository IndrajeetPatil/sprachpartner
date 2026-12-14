import { describe, expect, test } from "vite-plus/test";

import { explainLoadError } from "./loadError.ts";

describe("explainLoadError", () => {
  test.each([
    "NetworkError: Failed to execute 'add' on 'Cache': Cache.add() encountered a network error",
    "Failed to execute 'put' on 'Cache': Cache.put() encountered a network error",
    "QuotaExceededError: The quota has been exceeded.",
  ])("explains a storage failure: %s", (raw) => {
    const explained = explainLoadError(raw);
    expect(explained.message).toContain("disk space");
    expect(explained.detail).toBe(raw);
  });

  test("passes other errors through unchanged", () => {
    expect(explainLoadError("WebGPU is not available")).toStrictEqual({
      message: "WebGPU is not available",
      detail: null,
    });
  });
});
