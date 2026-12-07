import { HF_BASE } from "@mintplex-labs/piper-tts-web";
import type { AppConfig, ModelRecord } from "@mlc-ai/web-llm";
import { describe, expect, it } from "vite-plus/test";

import { pinnedAppConfig } from "./llmConfig.ts";
import {
  ASR_OPTIONS,
  LLM_OPTIONS,
  LLM_REVISIONS,
  MODEL_LIB_REVISION,
  VOICE_OPTION,
} from "./models.ts";

const COMMIT = /^[0-9a-f]{40}$/u;
const LIBS = "https://raw.githubusercontent.com/mlc-ai/binary-mlc-llm-libs/";

/**
 * A prebuilt record as WebLLM ships it, following `main`.
 * @param id - Model id.
 * @returns The record.
 */
function prebuiltRecord(id: string): ModelRecord {
  return {
    model: `https://huggingface.co/mlc-ai/${id}`,
    model_id: id,
    model_lib: `${LIBS}main/web-llm-models/v0_2_87/base/${id}-webgpu.wasm`,
  };
}

const prebuilt: AppConfig = {
  model_list: [
    ...Object.keys(LLM_REVISIONS).map(prebuiltRecord),
    prebuiltRecord("Unused-q4f16_1-MLC"),
  ],
};

describe("model pins", () => {
  it("pins every download to a full commit hash", () => {
    const revisions = [
      ...Object.values(LLM_REVISIONS),
      MODEL_LIB_REVISION,
      ...ASR_OPTIONS.map((option) => option.revision),
      VOICE_OPTION.revision,
    ];
    for (const revision of revisions) {
      expect(revision).toMatch(COMMIT);
    }
  });

  it("pins both builds of every language model", () => {
    for (const { id } of LLM_OPTIONS) {
      expect(LLM_REVISIONS[id]).toMatch(COMMIT);
      expect(LLM_REVISIONS[id.replace("q4f16_1", "q4f32_1")]).toMatch(COMMIT);
    }
  });

  it("keeps the patched Piper base URL on the pinned voice commit", () => {
    expect(HF_BASE).toBe(
      `https://huggingface.co/${VOICE_OPTION.repo}/resolve/${VOICE_OPTION.revision}`,
    );
  });
});

describe("pinnedAppConfig", () => {
  it("keeps only the app's builds, each pinned", () => {
    const config = pinnedAppConfig(prebuilt);
    expect(config.model_list.map((record) => record.model_id)).toStrictEqual(
      Object.keys(LLM_REVISIONS),
    );
    for (const record of config.model_list) {
      expect(record.model).toBe(
        `https://huggingface.co/mlc-ai/${record.model_id}/resolve/${LLM_REVISIONS[record.model_id] ?? ""}/`,
      );
      expect(record.model_lib).toBe(
        `${LIBS}${MODEL_LIB_REVISION}/web-llm-models/v0_2_87/base/${record.model_id}-webgpu.wasm`,
      );
    }
  });

  it("fails when WebLLM drops a pinned build", () => {
    expect(() => pinnedAppConfig({ model_list: [] })).toThrow(
      /no prebuilt model/u,
    );
  });

  it("refuses records that already name a revision", () => {
    const record = prebuiltRecord("gemma-4-E2B-it-q4f16_1-MLC");
    record.model += "/resolve/main/";
    expect(() => pinnedAppConfig({ model_list: [record] })).toThrow(
      /already names a revision/u,
    );
  });

  it("refuses libraries served from elsewhere", () => {
    const record = prebuiltRecord("gemma-4-E2B-it-q4f16_1-MLC");
    record.model_lib = "https://example.org/lib.wasm";
    expect(() => pinnedAppConfig({ model_list: [record] })).toThrow(
      /loads its library from elsewhere/u,
    );
  });
});
