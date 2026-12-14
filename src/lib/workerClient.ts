// Page-side plumbing shared by the speech-recognition and voice workers.

/** A caller waiting for a worker reply. */
interface Pending<T> {
  resolve: (value: T) => void;
  reject: (error: Error) => void;
}

/** Bytes downloaded so far, across every file of a load. */
interface LoadProgress {
  loaded: number;
  total: number;
}

/** The worker messages that matter while a model or voice loads. */
type LoadMessage =
  | ({ type: "progress" } & LoadProgress)
  | { type: "ready" }
  | { type: "error"; id: number | null; message: string }
  | { type: "result" | "audio" };

/**
 * Settles and forgets the caller waiting for a reply.
 * @param pending - Callers by request id.
 * @param id - Request id from the reply.
 * @param outcome - The reply's value, or its error message.
 */
function settle<T>(
  pending: Map<number, Pending<T>>,
  id: number,
  outcome: { value: T } | { error: string },
): void {
  const waiter = pending.get(id);
  pending.delete(id);
  if ("error" in outcome) {
    waiter?.reject(new Error(outcome.error));
  } else {
    waiter?.resolve(outcome.value);
  }
}

/**
 * Whether a message ends the load, and how.
 * @param message - A worker message.
 * @returns "ready", the load error, or null when the load continues.
 */
function loadOutcome(message: LoadMessage): "ready" | Error | null {
  if (message.type === "ready") {
    return "ready";
  }
  return message.type === "error" && message.id === null
    ? new Error(message.message)
    : null;
}

/**
 * Waits for the worker to report that a load finished.
 * @param target - The worker that is loading.
 * @param onProgress - Receives each progress message.
 * @returns Resolves on `ready`; rejects on an error not tied to a request.
 */
async function waitForLoad(
  target: Worker,
  onProgress: (progress: LoadProgress) => void,
): Promise<void> {
  return new Promise<void>((resolve, reject) => {
    const listener = (event: MessageEvent<LoadMessage>) => {
      const message = event.data;
      if (message.type === "progress") {
        onProgress(message);
        return;
      }
      const outcome = loadOutcome(message);
      if (outcome === null) {
        return;
      }
      target.removeEventListener("message", listener);
      if (outcome === "ready") {
        resolve();
      } else {
        reject(outcome);
      }
    };
    target.addEventListener("message", listener);
  });
}

export { settle, waitForLoad };
export type { LoadProgress, Pending };
