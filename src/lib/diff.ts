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
 * A table cell, zero outside the table.
 * @param table - LCS table.
 * @param i - Row.
 * @param j - Column.
 * @returns The cell value.
 */
function cell(table: readonly (readonly number[])[], i: number, j: number) {
  return table[i]?.[j] ?? 0;
}

/**
 * One row of the LCS table, computed from the row below it.
 * @param word - The original key for this row.
 * @param right - Corrected keys.
 * @param below - The next row down.
 * @returns The row.
 */
function lcsRow(
  word: string,
  right: readonly string[],
  below: readonly number[],
): number[] {
  const row = Array.from({ length: right.length + 1 }, () => 0);
  for (let j = right.length - 1; j >= 0; j -= 1) {
    row[j] =
      word === right[j]
        ? cell([below], 0, j + 1) + 1
        : Math.max(cell([below], 0, j), cell([row], 0, j + 1));
  }
  return row;
}

/**
 * Longest-common-subsequence table over word keys.
 * @param left - Original keys.
 * @param right - Corrected keys.
 * @returns Table where cell [i][j] is the LCS length of left[i:] and right[j:].
 */
function lcsTable(left: readonly string[], right: readonly string[]) {
  const table = [Array.from({ length: right.length + 1 }, () => 0)];
  for (const word of left.toReversed()) {
    table.unshift(lcsRow(word, right, table[0] ?? []));
  }
  return table;
}

type Op = { kind: "same" | "removed" | "added"; text: string };

/** Keys on both sides of the diff and their LCS table. */
interface Walk {
  left: readonly string[];
  right: readonly string[];
  table: readonly (readonly number[])[];
}

/** How far each operation moves through the original and the correction. */
const ADVANCE: Readonly<Record<Op["kind"], readonly [number, number]>> = {
  same: [1, 1],
  added: [0, 1],
  removed: [1, 0],
};

/**
 * Whether the walk should take the next corrected word as an addition.
 * @param walk - Keys and table.
 * @param i - Position in the original.
 * @param j - Position in the correction.
 * @returns True to add, false to remove.
 */
function takesAdded(walk: Walk, i: number, j: number): boolean {
  return (
    j < walk.right.length &&
    (i >= walk.left.length ||
      cell(walk.table, i, j + 1) >= cell(walk.table, i + 1, j))
  );
}

/**
 * The next operation at a position of the walk.
 * @param walk - Keys and table.
 * @param i - Position in the original.
 * @param j - Position in the correction.
 * @returns The operation kind.
 */
function nextKind(walk: Walk, i: number, j: number): Op["kind"] {
  if (walk.left[i] === walk.right[j]) {
    return "same";
  }
  return takesAdded(walk, i, j) ? "added" : "removed";
}

/**
 * Walks the LCS table into a sequence of keep, remove and add operations.
 * @param original - Original words.
 * @param corrected - Corrected words.
 * @returns The operations in reading order.
 */
function operations(original: string[], corrected: string[]): Op[] {
  const left = original.map(wordKey);
  const right = corrected.map(wordKey);
  const walk: Walk = { left, right, table: lcsTable(left, right) };
  const ops: Op[] = [];
  let i = 0;
  let j = 0;
  while (i < left.length || j < right.length) {
    const kind = nextKind(walk, i, j);
    const text = kind === "removed" ? original[i] : corrected[j];
    ops.push({ kind, text: text ?? "" });
    const [di, dj] = ADVANCE[kind];
    i += di;
    j += dj;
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
 * Whether two non-empty phrases overlap, either containing the other.
 * @param a - A phrase.
 * @param b - Another phrase.
 * @returns True when they overlap.
 */
function overlaps(a: string, b: string): boolean {
  return a !== "" && b !== "" && (a.includes(b) || b.includes(a));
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
  const match = corrections.find(
    (correction) =>
      overlaps(gone, loose(correction.wrong)) ||
      overlaps(come, loose(correction.right)),
  );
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
