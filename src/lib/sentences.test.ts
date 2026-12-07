import { describe, expect, test } from "vite-plus/test";

import { splitSentences } from "./sentences.ts";

describe("splitSentences", () => {
  test("splits on terminal punctuation", () => {
    expect(
      splitSentences("Das klingt toll! Wohin bist du gefahren? Ich auch."),
    ).toStrictEqual([
      "Das klingt toll!",
      "Wohin bist du gefahren?",
      "Ich auch.",
    ]);
  });

  test("keeps closing quotes with their sentence", () => {
    expect(splitSentences("Er sagte „Hallo.“ Dann ging er.")).toStrictEqual([
      "Er sagte „Hallo.“",
      "Dann ging er.",
    ]);
  });

  test("keeps text without punctuation and drops blanks", () => {
    expect(splitSentences("  Guten Tag  ")).toStrictEqual(["Guten Tag"]);
    expect(splitSentences("   ")).toStrictEqual([]);
  });
});
