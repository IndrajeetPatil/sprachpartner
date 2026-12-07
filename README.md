# Sprachpartner

Practise speaking German with a tutor that runs entirely in your browser. The
tutor asks questions about a topic you pick (or one it picks), listens to your
answers, and marks mistakes Grammarly-style: wrong words struck through in
red, corrections in green, likely mispronunciations underlined.

> [!NOTE]
> Everything runs on your device. Speech recognition, the language model,
> and storage all live in the browser; nothing you say or type is sent
> anywhere. The only network traffic is the one-off model download.

## How it works

```mermaid
flowchart LR
  mic[Microphone] --> rec[Audio worklet<br/>16 kHz resample]
  rec --> asr[Whisper<br/>Transformers.js, WebGPU]
  asr --> text[Transcript]
  keys[Keyboard] --> text
  text --> check[Correction call<br/>JSON schema]
  text --> reply[Tutor reply<br/>streamed]
  check --> diff[Word diff<br/>struck / added]
  subgraph llm [WebLLM worker, WebGPU]
    check
    reply
  end
  diff --> idb[(IndexedDB)]
  reply --> idb
```

| Part | Choice | Why |
| --- | --- | --- |
| Language model | [WebLLM](https://github.com/mlc-ai/web-llm) on WebGPU, default Gemma 4 E2B | Fastest in-browser inference; Gemma, Ministral, and Qwen handle everyday German well |
| Speech recognition | Whisper through [Transformers.js](https://github.com/huggingface/transformers.js) | Runs locally; the browser's Web Speech API sends audio to a server in Chrome |
| Corrections | A separate JSON-schema call, then a word-level diff | Small models converse better when not also emitting JSON; the diff is deterministic |
| Pronunciation | The model flags real words that make no sense in context but sound like one that fits (*Kirche* for *Küche*) | Whisper hears words, not phonemes, so this catches the mispronunciations that change meaning |
| Storage | IndexedDB | Conversations, collected corrections, and settings stay in this browser |
| Read-aloud | `speechSynthesis`, on-device voices only | Network voices would send text away |

Pyodide was considered and rejected: running a language model through
Python compiled to WebAssembly is far slower than WebGPU.

## Requirements

- A browser with WebGPU: recent Chrome or Edge, or Safari 26 or later.
  Firefox's WebGPU support is still partial.

- Roughly 4 GB of free GPU memory for the default model (Apple silicon Macs
  and most discrete GPUs). The first conversation downloads about 3.8 GB,
  which the browser then caches.

## Model storage

| Question | Answer |
| --- | --- |
| When are models downloaded? | Only after you confirm on the first conversation, which shows each model's size |
| Where are they kept? | In the browser's Cache Storage for this site, inside the browser profile; other browsers, profiles, and site addresses keep their own copies |
| Can the browser remove them? | Accepting a download asks for persistent storage; if the browser declines, it may evict the models when the disk runs low, and the app asks again before redownloading |
| How do I delete them? | On the home screen under *Downloaded models*, or by clearing the site's data |

## Development

Install the [Vite+](https://viteplus.dev) CLI, then:

| Command | Does |
| --- | --- |
| `make install` | Install dependencies from the lockfile |
| `make dev` | Dev server on <http://127.0.0.1:5188> |
| `make ci` | Format, lint, types, file names, unit tests, and the build |
| `make test-e2e` | Playwright smoke tests (no model downloads) |
| `make hooks-install` | Install the prek Git hooks |

Pushes to `main` deploy to GitHub Pages through
[`pages.yml`](.github/workflows/pages.yml).

## Limitations

- Pronunciation feedback is word-level. Accent, vowel length, and intonation
  are not scored; a mispronounced word that Whisper still recognises
  correctly passes.

- Small models occasionally miss a mistake or flag a correct sentence.
  Choose Qwen 3.5 9B for stricter checking if your GPU allows it.
