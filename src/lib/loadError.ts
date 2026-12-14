// Turns a model-loading failure into advice the learner can act on. Browsers
// report a full disk badly: Chrome rejects a cache write of a large download
// with "Cache.add() encountered a network error", which reads like a
// connection problem.

/** What went wrong, in plain words, and the browser's own message. */
interface LoadError {
  message: string;
  detail: string | null;
}

const STORAGE_FAILURE =
  /QuotaExceededError|quota|Cache\.(?:add|addAll|put)\(\) encountered a network error/iu;

const STORAGE_ADVICE =
  "The browser could not save the downloaded files. This usually means the device is running out of disk space: free up a few gigabytes, then reload the page to try again. Files that finished downloading are kept.";

/**
 * Explains why a model could not load.
 * @param raw - The error message the browser or the model library gave.
 * @returns Advice, with the raw message as detail when the advice replaces it.
 */
function explainLoadError(raw: string): LoadError {
  return STORAGE_FAILURE.test(raw)
    ? { message: STORAGE_ADVICE, detail: raw }
    : { message: raw, detail: null };
}

export { explainLoadError };
