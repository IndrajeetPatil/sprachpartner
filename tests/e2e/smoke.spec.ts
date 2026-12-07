import { expect, test } from "@playwright/test";

test("home screen offers topics, levels, and models", async ({ page }) => {
  await page.goto("./");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    "Deutsch sprechen üben",
  );
  await page.getByRole("button", { name: "Beim Arzt" }).click();
  await expect(page.getByLabel("Worüber möchtest du sprechen?")).toHaveValue(
    "Beim Arzt",
  );
  await expect(page.getByRole("combobox", { name: "Tutor model" })).toHaveValue(
    "gemma-4-E2B-it-q4f16_1-MLC",
  );
});

test("settings persist in IndexedDB", async ({ page }) => {
  await page.goto("./");
  await page
    .getByRole("combobox", { name: "Niveau · Level" })
    .selectOption("C1");
  await page.reload();
  await expect(
    page.getByRole("combobox", { name: "Niveau · Level" }),
  ).toHaveValue("C1");
});

test("vocabulary screen starts empty", async ({ page }) => {
  await page.goto("./#/vocabulary");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    "Wortschatz",
  );
  await expect(page.getByText("Nothing here yet.")).toBeVisible();
});

test("an unknown conversation explains itself", async ({ page }) => {
  await page.goto("./#/chat/missing");
  await expect(
    page.getByText("This conversation no longer exists."),
  ).toBeVisible();
});

test("cached models are listed and can be deleted", async ({ page }) => {
  await page.goto("./");
  await expect(
    page.getByText("None. The first conversation asks"),
  ).toBeVisible();
  // Stand-in cache entries: no real model is downloaded in tests.
  await page.evaluate(async () => {
    const cache = await caches.open("transformers-cache");
    const base =
      "https://huggingface.co/onnx-community/whisper-base/resolve/main/onnx/";
    await cache.put(`${base}encoder_model.onnx`, new Response("x"));
    await cache.put(`${base}decoder_model_merged_q4.onnx`, new Response("x"));
  });
  await page.reload();
  const row = page
    .getByRole("listitem")
    .filter({ hasText: "Speech: Whisper base" });
  await expect(row).toContainText("210 MB");
  await row
    .getByRole("button", { name: /Delete Speech: Whisper base/ })
    .click();
  await row.getByRole("button", { name: "Delete", exact: true }).click();
  await expect(
    page.getByText("None. The first conversation asks"),
  ).toBeVisible();
  expect(
    await page.evaluate(
      async () =>
        (await (await caches.open("transformers-cache")).keys()).length,
    ),
  ).toBe(0);
});

test("starting a conversation asks before downloading", async ({ page }) => {
  await page.goto("./");
  await page.getByRole("button", { name: "Gespräch beginnen" }).click();
  await expect(
    page.getByRole("heading", { name: "Download 3.5 GB first?" }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Download 3.5 GB" }),
  ).toBeVisible();
  await expect(
    page.getByText("Voice: Thorsten (natural German voice)"),
  ).toBeVisible();
  await page.getByRole("link", { name: "Not now" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    "Deutsch sprechen üben",
  );
});
