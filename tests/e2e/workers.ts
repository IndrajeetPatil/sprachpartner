import type { Page } from "@playwright/test";

/** Stand in for model workers, leaving the real queue and storage in place. */
function installWorkers(): void {
  class ModelWorker extends EventTarget {
    onmessage?: (event: MessageEvent) => void;

    postMessage(request: { kind?: string; uuid: string; voice?: string }) {
      const { kind, uuid } = request;
      if (kind === undefined) {
        this.wait(request.voice === undefined ? "speech" : "voice", (data) => {
          this.dispatchEvent(new MessageEvent("message", { data }));
        });
        return;
      }
      if (kind === "interruptGenerate") {
        document.documentElement.dataset["interrupted"] = "true";
        return;
      }
      const respond = (content?: unknown) =>
        this.onmessage?.(
          new MessageEvent("message", {
            data: { uuid, kind: "return", content },
          }),
        );
      if (kind === "chatCompletionStreamInit") {
        respond();
        return;
      }
      this.wait(kind, respond);
    }

    wait(event: string, respond: (value: unknown) => void) {
      document.documentElement.setAttribute(
        "data-" + event.toLowerCase(),
        "pending",
      );
      window.addEventListener(
        event,
        (message) => {
          document.documentElement.removeAttribute(
            "data-" + event.toLowerCase(),
          );
          if (message instanceof CustomEvent)
            respond(message.detail ?? undefined);
        },
        { once: true },
      );
    }
  }
  Object.defineProperty(window, "Worker", { value: ModelWorker });
}

/** Release a single worker request only after the app reaches it. */
async function release(page: Page, event: string, value?: unknown) {
  await page.locator(`html[data-${event.toLowerCase()}]`).waitFor();
  await page.evaluate(
    ({ name, detail }) => {
      window.dispatchEvent(new CustomEvent(name, { detail }));
    },
    { name: event, detail: value },
  );
}

async function reply(page: Page, content: string) {
  const next = "completionStreamNextChunk";
  await release(page, next, { choices: [{ delta: { content } }] });
  await release(page, next);
}

export { installWorkers, release, reply };
