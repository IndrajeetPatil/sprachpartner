// Splits a reply into sentences so speech can start after the first one
// instead of waiting for the whole reply to be synthesised.

/** Sentence end: terminal punctuation, optional closing quote, then space. */
const SENTENCE_END = /(?<=[.!?…]["“”»«]?)\s+/u;

/**
 * Splits text into sentences.
 * @param text - Any text.
 * @returns Non-empty, trimmed sentences in order.
 */
function splitSentences(text: string): string[] {
  return text
    .split(SENTENCE_END)
    .map((sentence) => sentence.trim())
    .filter((sentence) => sentence !== "");
}

export { splitSentences };
