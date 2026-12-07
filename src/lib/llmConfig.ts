// WebLLM's prebuilt model list points at each repository's `main` branch.
// This narrows it to the app's builds and pins their weights and compiled
// libraries to the commits in models.ts.
import type { AppConfig, ModelRecord } from "@mlc-ai/web-llm";

import { LLM_REVISIONS, MODEL_LIB_REVISION } from "./models.ts";

const LIB_REPOSITORY =
  "https://raw.githubusercontent.com/mlc-ai/binary-mlc-llm-libs/";

/**
 * Pins one model record to a weights commit and the libraries commit.
 * @param record - WebLLM's prebuilt record, which follows `main`.
 * @param revision - Hugging Face commit of the weights.
 * @returns The record with both URLs pinned.
 */
function pinRecord(record: ModelRecord, revision: string): ModelRecord {
  if (record.model.includes("/resolve/")) {
    throw new Error(`${record.model_id} already names a revision`);
  }
  const unpinnedLib = `${LIB_REPOSITORY}main/`;
  if (!record.model_lib.startsWith(unpinnedLib)) {
    throw new Error(`${record.model_id} loads its library from elsewhere`);
  }
  return {
    ...record,
    model: `${record.model.replace(/\/+$/u, "")}/resolve/${revision}/`,
    model_lib: record.model_lib.replace(
      unpinnedLib,
      `${LIB_REPOSITORY}${MODEL_LIB_REVISION}/`,
    ),
  };
}

/**
 * The app's WebLLM configuration: only its own builds, each pinned.
 * @param prebuilt - WebLLM's `prebuiltAppConfig`.
 * @returns A configuration to pass to every WebLLM call that takes one.
 */
function pinnedAppConfig(prebuilt: AppConfig): AppConfig {
  const model_list = Object.entries(LLM_REVISIONS).map(([id, revision]) => {
    const record = prebuilt.model_list.find((entry) => entry.model_id === id);
    if (record === undefined) {
      throw new Error(`WebLLM has no prebuilt model ${id}`);
    }
    return pinRecord(record, revision);
  });
  return { ...prebuilt, model_list };
}

export { pinnedAppConfig };
