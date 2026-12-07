// Word-level diff between what the learner said and the corrected sentence,
// rendered Grammarly-style: removed words struck through, added words shown.
import type { Correction, CorrectionType } from "./schemas.ts";

type Segment =
  | { kind: "same"; text: string }
  | {
      kind: "change";
      removed: string;
      added: string;
      type: CorrectionType | null;
    };

const EDGE_PUNCTUATION = /^[\p{P}\p{S}]+|[\p{P}\p{S}]+$/gu;

/**
 * The comparison key of a word: its letters without surrounding punctuation,
 * so a comma the recogniser added or dropped never counts as a mistake.
 * @param word - A whitespace-delimited token.
 * @returns The key; the token itself when it is punctuation only.
 */
function wordKey(word: string): string {
  const key = word.replaceAll(EDGE_PUNCTUATION, "");
  return key === "" ? word : key;
}

/**
 * Splits text into whitespace-delimited words.
 * @param text - Any text.
 * @returns The words, without empty strings.
 */
function words(text: string): string[] {
  return text.split(/\s+/u).filter((word) => word !== "");
}

/**
 * Longest-common-subsequence table over word keys.
 * @param left - Original keys.
 * @param right - Corrected keys.
 * @returns Table where cell [i][j] is the LCS length of left[i:] and right[j:].
 */
function lcsTable(left: string[], right: string[]): number[][] {
  const table = Array.from({ length: left.length + 1 }, () =>
    Array.from({ length: right.length + 1 }, () => 0),
  );
  for (let i = left.length - 1; i >= 0; i -= 1) {
    const row = table[i] ?? [];
    const below = table[i + 1] ?? [];
    for (let j = right.length - 1; j >= 0; j -= 1) {
      row[j] =
        left[i] === right[j]
          ? (below[j + 1] ?? 0) + 1
          : Math.max(below[j] ?? 0, row[j + 1] ?? 0);
    }
  }
  return table;
}

type Op = { kind: "same" | "removed" | "added"; text: string };

/**
 * Walks the LCS table into a sequence of keep, remove and add operations.
 * @param original - Original words.
 * @param corrected - Corrected words.
 * @returns The operations in reading order.
 */
function operations(original: string[], corrected: string[]): Op[] {
  const left = original.map(wordKey);
  const right = corrected.map(wordKey);
  const table = lcsTable(left, right);
  const ops: Op[] = [];
  let i = 0;
  let j = 0;
  while (i < left.length || j < right.length) {
    const down = table[i + 1]?.[j] ?? 0;
    const across = table[i]?.[j + 1] ?? 0;
    if (i < left.length && j < right.length && left[i] === right[j]) {
      ops.push({ kind: "same", text: corrected[j] ?? "" });
      i += 1;
      j += 1;
    } else if (j < right.length && (i >= left.length || across >= down)) {
      ops.push({ kind: "added", text: corrected[j] ?? "" });
      j += 1;
    } else {
      ops.push({ kind: "removed", text: original[i] ?? "" });
      i += 1;
    }
  }
  return ops;
}

/**
 * Joins two optional phrases with a space.
 * @param head - Existing text, possibly empty.
 * @param tail - Text to append.
 * @returns The joined text.
 */
function join(head: string, tail: string): string {
  return head === "" ? tail : `${head} ${tail}`;
}

/**
 * Normalises a phrase for loose matching against a correction.
 * @param text - Any text.
 * @returns Lower-case words without punctuation.
 */
function loose(text: string): string {
  return words(text).map(wordKey).join(" ").toLocaleLowerCase("de");
}

/**
 * The type of the correction that best explains a change, if any.
 * @param removed - Words the learner used.
 * @param added - Words that replace them.
 * @param corrections - The model's listed corrections.
 * @returns The matching correction's type, or null.
 */
function changeType(
  removed: string,
  added: string,
  corrections: readonly Correction[],
): CorrectionType | null {
  const gone = loose(removed);
  const come = loose(added);
  const match = corrections.find((correction) => {
    const wrong = loose(correction.wrong);
    const right = loose(correction.right);
    return (
      (gone !== "" &&
        wrong !== "" &&
        (wrong.includes(gone) || gone.includes(wrong))) ||
      (come !== "" &&
        right !== "" &&
        (right.includes(come) || come.includes(right)))
    );
  });
  return match?.type ?? null;
}

/**
 * Diffs the learner's sentence against its correction, merging adjacent
 * removals and additions into single changes tagged with a correction type.
 * @param original - What the learner said or typed.
 * @param corrected - The minimally corrected sentence.
 * @param corrections - The model's listed corrections, used to tag changes.
 * @returns Segments in reading order.
 */
function diffWords(
  original: string,
  corrected: string,
  corrections: readonly Correction[] = [],
): Segment[] {
  const segments: Segment[] = [];
  let removed = "";
  let added = "";
  const flush = () => {
    if (removed !== "" || added !== "") {
      segments.push({
        kind: "change",
        removed,
        added,
        type: changeType(removed, added, corrections),
      });
      removed = "";
      added = "";
    }
  };
  for (const op of operations(words(original), words(corrected))) {
    if (op.kind === "same") {
      flush();
      segments.push({ kind: "same", text: op.text });
    } else if (op.kind === "removed") {
      removed = join(removed, op.text);
    } else {
      added = join(added, op.text);
    }
  }
  flush();
  return segments;
}

/**
 * Whether a diff contains any change.
 * @param segments - Output of {@link diffWords}.
 * @returns True when at least one word changed.
 */
function hasChanges(segments: readonly Segment[]): boolean {
  return segments.some((segment) => segment.kind === "change");
}

export { diffWords, hasChanges, wordKey };
export type { Segment };
