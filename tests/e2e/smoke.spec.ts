import { expect, test } from "@playwright/test";

test("home screen offers topics, levels, and models", async ({ page }) => {
  await page.goto("./");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    "Deutsch sprechen üben",
  );
  await expect(
    page.getByRole("combobox", { name: "Tutor model" }),
  ).toBeHidden();
  await page.getByText("More topics", { exact: true }).click();
  await page.getByRole("button", { name: "Beim Arzt" }).click();
  await expect(page.getByLabel("Worüber möchtest du sprechen?")).toHaveValue(
    "Beim Arzt",
  );
  await page.getByText("Practice settings", { exact: true }).click();
  await expect(page.getByRole("combobox", { name: "Tutor model" })).toHaveValue(
    "gemma-4-E2B-it-q4f16_1-MLC",
  );
});

test("theme colours follow the system and a saved override", async ({
  page,
}) => {
  await page.emulateMedia({ colorScheme: "dark" });
  await page.goto("./");

  const root = page.locator("html");
  const start = page.getByRole("button", { name: "Gespräch beginnen" });

  await expect(root).toHaveCSS("background-color", "rgb(23, 20, 16)");
  await expect(start).toHaveCSS("background-color", "rgb(134, 191, 164)");

  await page.getByRole("button", { name: "Dark mode" }).click();
  await expect(root).toHaveCSS("background-color", "rgb(250, 248, 244)");
  await expect(start).toHaveCSS("background-color", "rgb(20, 88, 77)");

  await page.reload();
  await expect(root).toHaveCSS("background-color", "rgb(250, 248, 244)");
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

test("the footer opens the privacy page without loading analytics locally", async ({
  page,
}) => {
  const analytics: string[] = [];
  page.on("request", (request) => {
    if (request.url().includes("googletagmanager.com")) {
      analytics.push(request.url());
    }
  });
  await page.goto("./");
  await page
    .getByRole("contentinfo")
    .getByRole("link", { name: "Datenschutz · Privacy" })
    .click();
  await expect(page).toHaveURL(/#\/datenschutz$/u);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    "Datenschutz · Privacy",
  );
  await expect(
    page.getByRole("heading", { name: "Besuche zählen · Counting visits" }),
  ).toBeVisible();
  expect(analytics).toStrictEqual([]);
});

test("an unknown conversation explains itself", async ({ page }) => {
  await page.goto("./#/chat/missing");
  await expect(
    page.getByText("This conversation no longer exists."),
  ).toBeVisible();
});

test("home defers cache scans until interaction", async ({ page }) => {
  await page.addInitScript(() => {
    const open = caches.open.bind(caches);
    caches.open = async (name) => {
      if (name === "transformers-cache") {
        document.documentElement.dataset["storageScanned"] = "true";
      }
      return open(name);
    };
  });
  await page.goto("./");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    "Deutsch sprechen üben",
  );
  await expect(page.locator("html")).not.toHaveAttribute(
    "data-storage-scanned",
  );
  const storage = page
    .locator("details")
    .filter({ hasText: "Downloaded models" });
  await expect(storage.locator("summary")).not.toContainText("0 MB");
  await storage.locator("summary").click();
  await expect(page.locator("html")).toHaveAttribute(
    "data-storage-scanned",
    "true",
  );
  await expect(
    storage.getByText("None. The first conversation asks"),
  ).toBeVisible();
});

test("cached models are listed and can be deleted", async ({ page }) => {
  await page.goto("./");
  await page
    .locator("summary")
    .filter({ hasText: "Downloaded models" })
    .click();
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
  await page
    .locator("summary")
    .filter({ hasText: "Downloaded models" })
    .click();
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

for (const width of [320, 390, 1280]) {
  for (const control of [
    { role: "link", name: "Gespräche" },
    { role: "link", name: "Wortschatz" },
    { role: "button", name: "Dark mode" },
  ] as const) {
    test(`${control.name} tooltip fits a ${width}px viewport`, async ({
      page,
    }) => {
      await page.setViewportSize({ width, height: 720 });
      await page.goto("./");
      await page
        .getByRole(control.role, { name: control.name, exact: true })
        .hover();
      const tooltip = page.getByRole("tooltip");
      await expect(tooltip).toBeVisible();
      const bounds = await tooltip.boundingBox();
      expect(bounds).not.toBeNull();
      expect(bounds!.x).toBeGreaterThanOrEqual(8);
      expect(bounds!.y).toBeGreaterThanOrEqual(8);
      expect(bounds!.x + bounds!.width).toBeLessThanOrEqual(width - 8);
      expect(bounds!.y + bounds!.height).toBeLessThanOrEqual(712);
      await page.keyboard.press("Escape");
      await expect(tooltip).toBeHidden();
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth),
      ).toBe(width);
      await page.getByRole("link", { name: "Wortschatz", exact: true }).click();
      await expect(page.getByRole("heading", { level: 1 })).toHaveText(
        "Wortschatz",
      );
      await expect(
        page.getByRole("link", { name: "Wortschatz", exact: true }),
      ).toHaveAttribute("aria-current", "page");
    });
  }
}

test("tooltips support keyboard focus, hover, wrapping, and dismissal", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 720 });
  await page.goto("./");
  const toggle = page.getByRole("button", { name: "Dark mode", exact: true });
  const tooltip = page.getByRole("tooltip");
  await toggle.hover();
  await expect(tooltip).toBeVisible();
  const initialBounds = await tooltip.boundingBox();
  // Move through the gap rather than teleporting directly onto the hint.
  await page.mouse.move(
    initialBounds!.x + initialBounds!.width / 2,
    initialBounds!.y - 4,
  );
  await expect(tooltip).toBeVisible();
  await tooltip.hover();
  await expect(tooltip).toBeVisible();
  await page.keyboard.press("Escape");
  await toggle.focus();
  await expect(tooltip).toBeVisible();
  await expect(toggle).toHaveAttribute("aria-describedby", "control-tooltip");
  await tooltip.hover();
  await expect(tooltip).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(tooltip).toBeHidden();
  await expect(toggle).not.toHaveAttribute("aria-describedby");
  // Exercise an unusually long hint and the left and bottom viewport edges.
  await toggle.evaluate((element) => {
    element.dataset["tip"] =
      "A long explanation that must wrap within the available viewport instead of overflowing off the page. ".repeat(
        4,
      );
    element.style.position = "fixed";
    element.style.left = "0";
    element.style.bottom = "0";
  });
  await toggle.hover();
  await expect(tooltip).toBeVisible();
  const bounds = await tooltip.boundingBox();
  expect(bounds!.x).toBeGreaterThanOrEqual(8);
  expect(bounds!.y).toBeGreaterThanOrEqual(8);
  expect(bounds!.x + bounds!.width).toBeLessThanOrEqual(312);
  expect(bounds!.y + bounds!.height).toBeLessThanOrEqual(712);
  await page.setViewportSize({ width: 390, height: 720 });
  await expect(tooltip).toBeHidden();
  await page.mouse.move(380, 200);
  await toggle.hover();
  await expect(tooltip).toBeVisible();
  await toggle.click();
  await expect(tooltip).toBeHidden();
  // The click swaps the icon under the pointer; the hint stays dismissed
  // until the pointer leaves and comes back.
  await page.mouse.move(380, 200);
  await toggle.hover();
  await expect(tooltip).toBeVisible();
});

test("reopening uses the conversation's models after settings change", async ({
  page,
}) => {
  await page.goto("./");
  await page.getByText("Practice settings", { exact: true }).click();
  const tutor = page.getByRole("combobox", { name: "Tutor model" });
  const speech = page.getByRole("combobox", { name: "Speech recogniser" });
  const voice = page.getByRole("combobox", { name: "Tutor's voice" });
  await tutor.selectOption("Qwen3.5-4B-q4f16_1-MLC");
  await speech.selectOption("onnx-community/whisper-base");
  await voice.selectOption("system");
  await page.getByRole("button", { name: "Gespräch beginnen" }).click();
  await expect(page.getByLabel("Conversation models")).toContainText(
    "Qwen 3.5 4B",
  );
  const chat = page.url();
  await page.getByRole("link", { name: "Not now" }).click();
  await page.getByText("Practice settings", { exact: true }).click();
  await tutor.selectOption("gemma-4-E2B-it-q4f16_1-MLC");
  await speech.selectOption("onnx-community/whisper-small");
  await voice.selectOption("natural");
  await page.goto(chat);
  await page.reload();
  const models = page.getByLabel("Conversation models");
  await expect(models).toContainText("Qwen 3.5 4B");
  await expect(models).toContainText("Whisper base");
  await expect(models).toContainText("System voice");
  await expect(page.getByText("Tutor: Qwen 3.5 4B")).toBeVisible();
  await expect(page.getByText("Speech: Whisper base")).toBeVisible();
  await expect(page.getByText(/Voice: Thorsten/u)).toHaveCount(0);
});
