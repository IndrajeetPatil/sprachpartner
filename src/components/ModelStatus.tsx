import type { ReactElement } from "react";

import type { ModelState } from "./useModels.ts";

/**
 * Load progress or an error for one model.
 * @param props - Label and state.
 * @returns A banner, or nothing once ready.
 */
function ModelStatus(
  props: Readonly<{ label: string; state: ModelState }>,
): ReactElement | null {
  const { state } = props;
  if (state.status === "ready") {
    return null;
  }
  if (state.status === "error") {
    return (
      <div
        role="alert"
        className="rounded-md border border-line bg-surface px-4 py-3 text-sm"
      >
        <p className="font-semibold text-rust">{props.label} could not load</p>
        <p className="text-muted">{state.message}</p>
        {state.detail === null ? null : (
          <p className="folio-mark mt-1 break-words">{state.detail}</p>
        )}
      </div>
    );
  }
  return (
    <div className="rounded-md border border-line bg-surface px-4 py-3 text-sm">
      <p className="font-semibold">{props.label}</p>
      <progress
        className="progress-bar my-2"
        max={1}
        value={state.progress}
        aria-label={`${props.label} progress`}
      />
      <p className="folio-mark break-words">{state.text}</p>
    </div>
  );
}

export { ModelStatus };
