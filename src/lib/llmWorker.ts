// Runs WebLLM off the main thread so generation never blocks the interface.
import { WebWorkerMLCEngineHandler } from "@mlc-ai/web-llm";

const handler = new WebWorkerMLCEngineHandler();
globalThis.addEventListener("message", (event: MessageEvent) => {
  handler.onmessage(event);
});
