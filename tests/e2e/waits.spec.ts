import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";

import { installWorkers, release, reply } from "./workers.ts";

async function start(page: Page) {
  await page.addInitScript(installWorkers);
  await page.goto("./");
  await page.getByRole("button", { name: "Gespräch beginnen" }).click();
  await page.getByRole("button", { name: /^Download /u }).click();
  await expect(
    page.getByRole("status").filter({ hasText: "Loading tutor model" }),
  ).toBeVisible();
  await release(page, "reload");
  await expect(page.getByText(/preparing a reply/u)).toBeVisible();
}

const ready = { type: "ready" };
const check = "chatCompletionNonStreaming";
const correct = { choices: [{ message: { content: "OK" } }] };

test("a speech failure leaves text and voice usable, and retries preserve a draft", async ({
  page,
}) => {
  await start(page);
  await reply(page, "Wie geht es dir?");
  await expect(page.getByText("Wie geht es dir?")).toBeVisible();
  await release(page, "voice", ready);
  await expect(page.getByText(/You can type/u)).toBeVisible();
  const draft = page.getByRole("textbox");
  await draft.fill("Gut!");
  await release(page, "speech", {
    type: "error",
    id: null,
    message: "Offline",
  });
  await expect(page.getByRole("button", { name: /Senden/u })).toBeEnabled();
  await expect(page.getByRole("button", { name: /Read aloud/u })).toBeEnabled();
  await page.getByRole("button", { name: /Retry loading speech/u }).click();
  await release(page, "speech", ready);
  await expect(draft).toHaveValue("Gut!");
  await expect(page.getByRole("button", { name: /Sprechen/u })).toBeEnabled();
});

test("cancel a queued reply without interrupting an earlier correction", async ({
  page,
}) => {
  await start(page);
  await reply(page, "Was liest du?");
  const draft = page.getByRole("textbox");
  await draft.fill("Ein Buch.");
  await draft.press("Enter");
  await expect(page.getByText("Check queued")).toBeVisible();
  await reply(page, "Was für ein Buch?");
  await expect(page.getByText(/Wird geprüft/u)).toBeVisible();
  await draft.fill("Einen Roman.");
  await draft.press("Enter");
  await expect(page.getByText(/Reply queued/u)).toBeVisible();
  await page.getByRole("button", { name: "Cancel reply" }).click();
  await expect(page.locator("html")).not.toHaveAttribute("data-interrupted");
  await release(page, check, correct);
  await release(page, check, correct);
  await expect(page.getByText("Richtig")).toHaveCount(2);
});

test("stopping an active reply drops late output and an empty translation retries in place", async ({
  page,
}) => {
  await start(page);
  await reply(page, "Hallo!");
  const draft = page.getByRole("textbox");
  await draft.fill("Guten Tag!");
  await draft.press("Enter");
  const translate = page.getByRole("button", { name: /Translate to English/u });
  await translate.click();
  await expect(page.getByText(/Translation queued/u)).toBeVisible();
  await page.getByRole("button", { name: "Stop reply" }).click();
  await expect(page.locator("html")).toHaveAttribute(
    "data-interrupted",
    "true",
  );
  await reply(page, "Zu spät");
  await release(page, check, correct);
  await expect(page.getByText(/Translating…/u)).toBeVisible();
  await release(page, "completionStreamNextChunk");
  await expect(page.getByText(/Translation failed/u)).toBeVisible();
  await translate.click();
  await reply(page, "Hello!");
  await expect(page.getByText("Hello!")).toBeVisible();
  await expect(page.getByText("Zu spät")).toHaveCount(0);
});

test("microphone permission can be cancelled and a late stream is released", async ({
  page,
}) => {
  await page.addInitScript(() => {
    navigator.mediaDevices.getUserMedia = async () =>
      new Promise<MediaStream>((resolve) => {
        window.addEventListener("grant", () => {
          const stream = new MediaStream();
          const track = new AudioContext()
            .createMediaStreamDestination()
            .stream.getAudioTracks()[0]!;
          stream.addTrack(track);
          resolve(stream);
          requestAnimationFrame(() => {
            document.documentElement.dataset["track"] = track.readyState;
          });
        });
      });
  });
  await start(page);
  await release(page, "speech", ready);
  await reply(page, "Hallo!");
  const mic = page.getByRole("button", { name: /Sprechen/u });
  await mic.click();
  await expect(mic).toBeDisabled();
  await page.getByRole("textbox").fill("Hallo");
  const send = page.getByRole("button", { name: /Senden/u });
  await expect(send).toBeDisabled();
  await page.getByRole("button", { name: "Cancel" }).click();
  await page.evaluate(() => {
    window.dispatchEvent(new Event("grant"));
  });
  await expect(send).toBeEnabled();
  await expect(page.locator("html")).toHaveAttribute("data-track", "ended");
});

test("failed local saves explain the problem and leave the learner's input usable", async ({
  page,
}) => {
  await page.addInitScript(installWorkers);
  await page.goto("./");
  await page.getByRole("textbox").fill("Reisen");
  await page.evaluate(() => {
    let first = true;
    IDBObjectStore.prototype.put = function create(value: unknown) {
      const request = this.add(value);
      if (first) {
        first = false;
        request.addEventListener("success", () => this.transaction.abort());
      }
      return request;
    };
  });
  const begin = page.getByRole("button", { name: "Gespräch beginnen" });
  await begin.click();
  await expect(page.getByRole("alert")).toContainText("Could not save");
  await expect(page.getByRole("textbox")).toHaveValue("Reisen");
  await begin.click();
  await expect(page.getByRole("heading", { name: "Reisen" })).toBeVisible();
});

test("a long chat shows the reply on send and consent on reopening", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 680 });
  await start(page);
  await reply(page, "Was hast du heute gemacht? ".repeat(35));
  await expect(
    page.getByRole("button", { name: /Translate to English/u }),
  ).toBeInViewport();
  await page.evaluate(() => window.scrollTo(0, 0));
  await expect(page.getByRole("heading", { level: 1 })).toBeInViewport();
  const draft = page.getByRole("textbox");
  await draft.fill("Ich war im Park.");
  await draft.press("Enter");
  await expect(page.getByText(/preparing a reply/u)).toBeInViewport();
  await page.getByRole("link", { name: /Back to conversations/u }).click();
  await page.getByRole("link", { name: /Freies Gespräch/u }).click();
  await expect(
    page.getByRole("heading", { name: /^Download /u }),
  ).toBeInViewport();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
    320,
  );
});
