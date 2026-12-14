import { useState } from "react";
import type { ReactElement } from "react";

import { formatSize } from "../lib/models.ts";
import { DisclosureSummary } from "./DisclosureSummary.tsx";
import { Icon } from "./Icon.tsx";
import { useCachedModels } from "./useCachedModels.ts";
import type { CachedModel } from "./useCachedModels.ts";

/**
 * One cached model with a two-step delete, so a stray click cannot throw
 * away gigabytes that would have to be downloaded again.
 * @param props - The model and the delete handler.
 * @returns A row.
 */
function ModelRow(
  props: Readonly<{
    model: CachedModel;
    onDelete: (model: CachedModel) => Promise<void>;
  }>,
): ReactElement {
  const { model } = props;
  const [confirming, setConfirming] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const size = formatSize(model.megabytes);
  return (
    <li className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-line py-3">
      <span className="min-w-0 flex-1">
        {model.label}
        <span className="folio-mark ml-3">{size}</span>
      </span>
      {confirming ? (
        <span className="flex items-center gap-2">
          <span className="text-sm text-muted">Delete {size}?</span>
          <button
            type="button"
            className="btn min-h-9 border-line text-rust"
            disabled={deleting}
            onClick={() => {
              setDeleting(true);
              void props.onDelete(model).finally(() => setDeleting(false));
            }}
          >
            {deleting ? "Deleting…" : "Delete"}
          </button>
          <button
            type="button"
            className="btn btn-quiet min-h-9"
            disabled={deleting}
            onClick={() => setConfirming(false)}
          >
            Cancel
          </button>
        </span>
      ) : (
        <button
          type="button"
          className="btn btn-quiet btn-icon"
          aria-label={`Delete ${model.label}, ${size}`}
          data-tip="Delete"
          onClick={() => setConfirming(true)}
        >
          <Icon name="trash" />
        </button>
      )}
    </li>
  );
}

type CachedModels = ReturnType<typeof useCachedModels>;

/**
 * What the browser promises about keeping the files.
 * @param persisted - Whether the browser granted persistent storage.
 * @returns The sentence.
 */
function keepingNote(persisted: boolean): string {
  return persisted
    ? "The browser has agreed to keep them until you delete them here or clear the site's data."
    : "The browser may remove them if the disk runs low; they would then be downloaded again, after asking.";
}

/**
 * The stored models, or why there are none to list.
 * @param props - Cached models, persistence, the delete handler, and the total.
 * @returns The disclosure's contents.
 */
function StorageContents(
  props: Readonly<{ cached: CachedModels; total: number }>,
): ReactElement {
  const { models, persisted, remove } = props.cached;
  if (models === null) {
    return <p className="mt-3 text-muted">Checking the browser's storage…</p>;
  }
  if (models.length === 0) {
    return (
      <p className="mt-3 text-muted">
        None. The first conversation asks before downloading anything.
      </p>
    );
  }
  return (
    <>
      <p className="mt-2 max-w-2xl text-sm text-muted">
        {formatSize(props.total)} stored in this browser for this site only.{" "}
        {keepingNote(persisted)} Deleting a model affects only this browser.
      </p>
      <ul className="mt-3">
        {models.map((model) => (
          <ModelRow
            key={model.id}
            model={model}
            onDelete={remove}
          />
        ))}
      </ul>
    </>
  );
}

/**
 * The models stored in this browser, so the learner decides when they go.
 * @returns The storage section.
 */
function ModelStorage(): ReactElement {
  const [open, setOpen] = useState(false);
  const cached = useCachedModels(open);
  const { models } = cached;
  const total = (models ?? []).reduce((sum, model) => sum + model.megabytes, 0);
  return (
    <details
      className="group settings-disclosure mt-8"
      onToggle={(event) => setOpen(event.currentTarget.open)}
    >
      <DisclosureSummary>
        <span className="inline-flex flex-wrap items-center gap-x-2 gap-y-1">
          <Icon name="download" />
          Downloaded models
          {models === null ? null : (
            <span className="folio-mark">{formatSize(total)}</span>
          )}
        </span>
      </DisclosureSummary>
      <StorageContents
        cached={cached}
        total={total}
      />
    </details>
  );
}

export { ModelStorage };
