import { describe, expect, test } from "vite-plus/test";

import { cleanTranscript } from "./transcript.ts";

describe("cleanTranscript", () => {
  test("removes subtitle hallucinations and sound tags", () => {
    expect(cleanTranscript(" Untertitel im Auftrag des ZDF, 2021.")).toBe("");
    expect(cleanTranscript("Vielen Dank fürs Zuschauen!")).toBe("");
    expect(
      cleanTranscript("[Musik] Ich gehe (lacht) nach Hause *hustet*"),
    ).toBe("Ich gehe nach Hause");
  });

  test("keeps ordinary speech and normalises spaces", () => {
    expect(cleanTranscript("  Ich   wohne in Berlin. ")).toBe(
      "Ich wohne in Berlin.",
    );
  });
});
