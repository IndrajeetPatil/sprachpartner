# AGENTS.md

German speaking practice: a static React app on GitHub Pages that runs a
language model (WebLLM), Whisper (Transformers.js), and a Piper voice in the
browser, and stores everything in IndexedDB. Start with the [README](README.md).

## Commands

Run `make ci` before every push and `make test-e2e` for UI changes. `make`
lists every target. Fix failures rather than weakening a check; coverage
floors only rise.

## Invariants

- Nothing leaves the device. No analytics, no remote APIs, no network
  speech services: the voice is Piper with `localService` system voices as
  the only fallback, and speech recognition stays on Whisper rather than the
  Web Speech API. Runtime files (ONNX Runtime, phonemizer data) are
  self-hosted, never loaded from a CDN.

- Storage goes only through `src/lib/db.ts`; validate every stored or
  model-produced value with the Zod schemas in `src/lib/schemas.ts`. The
  theme is the one `localStorage` value, because it is read before paint.

- Never change the meaning of a stored field without bumping `DB_VERSION`
  and still reading older records.

- Model output is untrusted: `parseFeedback` must never throw, and malformed
  output degrades to "not checked", never to "correct".

- The tutor's reply and the correction check are separate calls, and the
  reply always runs first. The check answers in plain lines, not JSON:
  decoding is slow, so every output token counts.

- The build stays static and base-path aware: no absolute `/…` URLs (use
  `import.meta.env.BASE_URL`), hash routes only.

- `@mlc-ai/web-llm` is imported dynamically so the home screen stays small.

- Every model download is pinned to a full commit hash in
  `src/lib/models.ts`; never load from `main`. Pass `webLlmConfig()` to
  every WebLLM call that takes an app config, and run `make models-audit`
  before changing a pin.

- Tests and screenshots use a fresh browser profile, never real
  conversations.

## Design

UI and styling follow [DESIGN.md](DESIGN.md).
