import { describe, expect, test } from "vite-plus/test";

import { diffWords, hasChanges, wordKey } from "./diff.ts";

describe("diffWords", () => {
  test("keeps an unchanged sentence as plain words", () => {
    const segments = diffWords("Ich gehe heute.", "Ich gehe heute.");
    expect(hasChanges(segments)).toBe(false);
    expect(segments.map((segment) => segment.kind)).toStrictEqual([
      "same",
      "same",
      "same",
    ]);
  });

  test("ignores punctuation the recogniser added or dropped", () => {
    expect(hasChanges(diffWords("Ich gehe heute", "Ich gehe heute."))).toBe(
      false,
    );
    expect(hasChanges(diffWords("Ja, gerne", "Ja gerne!"))).toBe(false);
  });

  test("merges a replacement into one change tagged by its correction", () => {
    const segments = diffWords(
      "Gestern habe ich ins Kino gegangen",
      "Gestern bin ich ins Kino gegangen",
      [{ wrong: "habe", right: "bin", type: "grammar", explanation: "" }],
    );
    expect(segments[1]).toStrictEqual({
      kind: "change",
      removed: "habe",
      added: "bin",
      type: "grammar",
    });
  });

  test("tags misheard words as pronunciation", () => {
    const segments = diffWords(
      "Ich koche in der Kirche",
      "Ich koche in der Küche",
      [
        {
          wrong: "Kirche",
          right: "Küche",
          type: "pronunciation",
          explanation: "",
        },
      ],
    );
    expect(segments.at(-1)).toMatchObject({
      kind: "change",
      type: "pronunciation",
    });
  });

  test("reports pure insertions and deletions", () => {
    expect(diffWords("Ich gehe Schule", "Ich gehe zur Schule")).toContainEqual({
      kind: "change",
      removed: "",
      added: "zur",
      type: null,
    });
    expect(diffWords("Ich bin bin müde", "Ich bin müde")).toContainEqual({
      kind: "change",
      removed: "bin",
      added: "",
      type: null,
    });
  });

  test("treats capitalisation as a change", () => {
    expect(hasChanges(diffWords("das auto", "das Auto"))).toBe(true);
  });

  test("handles empty input", () => {
    expect(diffWords("", "")).toStrictEqual([]);
    expect(diffWords("", "Hallo")).toStrictEqual([
      { kind: "change", removed: "", added: "Hallo", type: null },
    ]);
  });
});

describe("wordKey", () => {
  test("strips surrounding punctuation but keeps punctuation-only tokens", () => {
    expect(wordKey("„Hallo“,")).toBe("Hallo");
    expect(wordKey("–")).toBe("–");
  });
});
