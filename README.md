# Sprachpartner <img src="docs/images/logo.png" align="right" width="240" alt="sprachpartner hex sticker" />

Practise speaking German with a tutor that runs entirely in your browser. The
tutor asks questions about a topic you pick (or one it picks), listens to your
answers, and marks mistakes Grammarly-style: wrong words struck through in
red, corrections in green, likely mispronunciations underlined.

> [!NOTE]
> Everything you say stays on your device. Speech recognition, the language
> model, and storage all live in the browser; nothing you say or type is sent
> anywhere. The network carries only the one-off model download and, as on the
> rest of indrapatil.com, Google Analytics visit counts, plus checks of this site for app updates. The in-app
> [privacy page](https://www.indrapatil.com/sprachpartner/#/datenschutz) has
> the details.

**Try it:** <https://www.indrapatil.com/sprachpartner/>

## How it works

![Microphone audio flows through an audio worklet and Whisper into a transcript, then to the tutor model on WebGPU, which replies first through the Piper voice and checks the sentence in the background to show inline corrections. Conversations live in IndexedDB and model files in Cache Storage and OPFS, downloaded once from Hugging Face after consent; nothing leaves the browser.](docs/images/architecture.webp)

| Part | Choice | Why |
| --- | --- | --- |
| Language model | [WebLLM](https://github.com/mlc-ai/web-llm) on WebGPU, default Gemma 4 E2B | Fastest in-browser inference; Gemma, Ministral, and Qwen handle everyday German well |
| Speech recognition | Whisper through [Transformers.js](https://github.com/huggingface/transformers.js) | Runs locally; the browser's Web Speech API sends audio to a server in Chrome |
| Voice | [Piper](https://github.com/rhasspy/piper) with the Thorsten (high) German voice, in a worker | Natural speech without a network voice; on-device system voices are the fallback |
| Corrections | A separate call after the reply, then a word-level diff | Small models converse better when not also correcting; the diff is deterministic |
| Pronunciation | The model flags real words that make no sense in context but sound like one that fits (*Kirche* for *Küche*) | Whisper hears words, not phonemes, so this catches the mispronunciations that change meaning |
| Storage | IndexedDB | Conversations, collected corrections, and settings stay in this browser |

### One turn

The GPU runs one model call at a time, so the reply always goes first and
the correction check queues behind it. With automatic playback enabled,
the natural voice prepares complete sentences while the reply streams.
Playback starts once the reply is complete.

The checker proposes short edits. The app applies each to a unique phrase
in your original message, preserving the rest. If a check times out, fails,
or produces no usable feedback, choose **Check again** on that message to
retry without asking the tutor for another reply.

![Timeline of one turn: you speak or type, see the live transcript, and send; the GPU queue streams the tutor reply and then runs the correction check; the voice worker synthesises the reply sentence by sentence and plays it.](docs/images/turn-lifecycle.webp)

![A short article correction preserves the second sentence. Unusable responses and timeouts leave the original message unchecked with a Check again action.](docs/images/corrections.webp)

Each conversation shows the model for replies, corrections, and translations,
the speech recogniser, and the selected voice. Reopening it uses those choices.
Older conversations use your current settings for speech choices marked
*Not recorded*. Automatic playback always follows your current preference.

### Tech stack

![The tech stack in four bands: interface (React, Tailwind CSS, TypeScript, and Zod), on-device AI (WebLLM with Gemma 4 E2B, Transformers.js with Whisper, Piper TTS with the Thorsten voice, ONNX Runtime Web, and WebGPU), browser storage (IndexedDB, Cache Storage, and the Origin Private File System), and tooling and hosting (Vite+, pnpm, Playwright, GitHub Actions, and GitHub Pages).](docs/images/tech-stack.webp)

Pyodide was considered and rejected: running a language model through
Python compiled to WebAssembly is far slower than WebGPU.

## Requirements

- A browser with WebGPU: recent Chrome or Edge, or Safari 26 or later.
  Firefox's WebGPU support is still partial.

- Roughly 4 GB of free GPU memory for the default model (Apple silicon Macs
  and most discrete GPUs). The first conversation downloads about 3.5 GB,
  which the browser then caches.

## Website updates

An open conversation keeps running its current version. While the tab is visible,
the app checks this site for updates once a minute and when you return to it.
A **New version available** notice offers **Refresh** between turns, once replies,
checks, translations, and recording have finished and the answer box is empty.
Refreshing restores saved conversations and keeps cached model files. It is
always your choice. Update checks contain no conversation content.

## Model storage

| Question | Answer |
| --- | --- |
| When are models downloaded? | Only after you confirm on the first conversation, which shows each model's size |
| Where are they kept? | In the browser's Cache Storage and Origin Private File System for this site, inside the browser profile; other browsers, profiles, and site addresses keep their own copies |
| Can the browser remove them? | Accepting a download asks for persistent storage; if the browser declines, it may evict the models when the disk runs low, and the app asks again before redownloading |
| How do I delete them? | On the home screen under *Downloaded models*, or by clearing the site's data |

## Development

Install the [Vite+](https://viteplus.dev) CLI, then:

| Command | Does |
| --- | --- |
| `make install` | Install dependencies from the lockfile |
| `make dev` | Dev server on <http://127.0.0.1:5188> |
| `make ci` | Format, lint, types, file names, CSS, dead code, duplication, complexity, Markdown, TOML, YAML, spelling, unit tests, and the build |
| `make test-e2e` | Playwright smoke tests (no model downloads) |
| `make lighthouse` | Five mobile audits of the Pages build, with median score gates |
| `make link-check` | Check links and anchors in Markdown docs, as CI does |
| `make security` | Secret, workflow, actions lockfile, and npm dependency checks |
| `make actions-lock` | Regenerate and verify `.github/workflows/actions.lock` |
| `make actions-lock-verify` | Verify `.github/workflows/actions.lock` without modifying it |
| `make audit` | Known npm vulnerabilities and the model audit |
| `make models-audit` | Hugging Face security scans, licence, and popularity of each pinned model |
| `make update-deps` | Update npm packages and prek hooks |
| `make hooks-install` | Install the pinned prek pre-commit, pre-push, and commit-msg hooks |
| `make hooks` | Run every pre-commit hook on all files |
| `make hooks-push` | Run type checks, unit tests, and lockfile verification before pushing |

The tooling policy follows [Einbürgerungstest](https://github.com/IndrajeetPatil/einbuergerungstest),
with app-specific model/runtime settings, coverage floors, CSS measurements,
and Fallow entry points. Fallow runs without baselines, so any finding fails
the checks. The Oxlint
categories remain correctness, suspicious, and performance; adopting the reference's additional
style and complexity rules requires a separate application refactor. The
standalone TypeScript check keeps dependency declaration checking enabled,
with type-only patches for WebLLM and Transformers.js. Python data-pipeline
checks are omitted because this app has no Python sources.

Agent task guidance is indexed in [AGENTS.md](AGENTS.md), with reusable
[task prompts](.github/prompts/) and [local skills](.agents/skills/) for
maintenance, review, browser QA, screenshots, and documentation artwork.

Pushes to `main` deploy to GitHub Pages through
[`pages.yml`](.github/workflows/pages.yml).

## Model supply chain

Every download is pinned to a commit, so an upstream change never alters
what the app runs:

| Download | Source | Pinned in |
| --- | --- | --- |
| Language models (f16 and f32 builds) | `mlc-ai/*` on Hugging Face | `LLM_REVISIONS` in [`models.ts`](src/lib/models.ts) |
| Compiled WebGPU libraries | `mlc-ai/binary-mlc-llm-libs` on GitHub | `MODEL_LIB_REVISION` |
| Whisper | `onnx-community/whisper-*` | each `ASR_OPTIONS` entry |
| Thorsten voice | upstream `rhasspy/piper-voices` | `VOICE_OPTION`, applied by the pnpm patch in [`patches/`](patches) |

Before moving a pin, run `make models-audit`: it fails on any security
finding from Hugging Face's scanners at the pinned commit and reports
licence, downloads, likes, and whether a newer commit exists.

## Limitations

- Pronunciation feedback is word-level. Accent, vowel length, and intonation
  are not scored; a mispronounced word that Whisper still recognises
  correctly passes.

- Small models occasionally miss a mistake or flag a correct sentence.
  Choose Qwen 3.5 9B for stricter checking if your GPU allows it.
