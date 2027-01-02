// Page-side plumbing shared by the speech-recognition and voice workers.
import { z } from "zod";

/** A caller waiting for a worker reply. */
interface Pending<T> {
  resolve: (value: T) => void;
  reject: (error: Error) => void;
}

const progressMessageSchema = z
  .strictObject({
    type: z.literal("progress"),
    loaded: z.number().finite().nonnegative(),
    total: z.number().finite().nonnegative(),
  })
  .readonly();

const readyMessageSchema = z
  .strictObject({
    type: z.literal("ready"),
  })
  .readonly();

const errorMessageSchema = z
  .strictObject({
    type: z.literal("error"),
    id: z.number().int().positive().nullable(),
    message: z.string(),
  })
  .readonly();

/** Bytes downloaded so far, across every file of a load. */
interface LoadProgress {
  loaded: number;
  total: number;
}

/** The worker messages that matter while a model or voice loads. */
type LoadMessage =
  | z.infer<typeof progressMessageSchema>
  | z.infer<typeof readyMessageSchema>
  | z.infer<typeof errorMessageSchema>
  | { readonly type: "result" | "audio" };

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

function handleLoadMessage<T extends LoadMessage>(
  schema: z.ZodType<T>,
  event: Event,
  onProgress: (progress: LoadProgress) => void,
): "ready" | Error | null {
  if (!(event instanceof MessageEvent)) {
    return null;
  }
  const parsed = schema.safeParse(event.data);
  if (!parsed.success) {
    return null;
  }
  const message = parsed.data;
  if (message.type === "progress") {
    onProgress(message);
    return null;
  }
  return loadOutcome(message);
}

/**
 * Waits for the worker to report that a load finished.
 * @param target - The worker that is loading.
 * @param schema - Schema validating messages from the worker.
 * @param onProgress - Receives each progress message.
 * @returns Resolves on `ready`; rejects on an error not tied to a request.
 */
async function waitForLoad<T extends LoadMessage>(
  target: EventTarget,
  schema: z.ZodType<T>,
  onProgress: (progress: LoadProgress) => void,
): Promise<void> {
  return new Promise<void>((resolve, reject) => {
    const listener = (event: Event) => {
      const outcome = handleLoadMessage(schema, event, onProgress);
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

export {
  progressMessageSchema,
  readyMessageSchema,
  errorMessageSchema,
  settle,
  waitForLoad,
};
export type { LoadProgress, Pending };
