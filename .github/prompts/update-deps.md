---
name: update-deps
description: Update dependencies and keep the on-device tutor compatible and private
---

# Update dependencies

Read `AGENTS.md`, `README.md`, and the dependency declarations, then run
`make update-deps` to update npm dependencies, including exact pins,
catalog entries, and frozen prek hooks. Review major upgrades before keeping
them. Fix breaking APIs, types, lockfile drift, and lint or coverage
failures without weakening checks.

## Canonical pins

- Keep Vite+, Vite, Vitest, and coverage versions aligned in
  `pnpm-workspace.yaml` and `pnpm-lock.yaml`.

- Keep Node in `.node-version` aligned with `package.json`'s engine, and pnpm
  in `package.json`'s `devEngines.packageManager`. Workflows read these files;
  do not introduce independent version declarations.

- Keep `@playwright/test` and its lockfile aligned; install its matching
  Chromium before running `make test-e2e`.

- Keep prek hooks frozen to full SHAs with version comments. Pin every GitHub
  Action and reusable workflow to a full SHA, including first-party ones.

- Keep `PREK_VERSION` in `makefiles/hooks.mk` aligned with
  `minimum_prek_version` in `prek.toml` and the reusable prek workflow.

## Patched dependencies

`patches/` holds pnpm patches, each keyed to one exact version in
`pnpm-workspace.yaml`'s `patchedDependencies`. Upgrading a patched package
makes `pnpm install` fail on the now-unused patch. Every update run must
re-justify each patch, not only runs that upgrade the patched package:

1. Remove the patch file and its `patchedDependencies` entry, reinstall, and
   run the patch's removal check below.

2. If the check passes, keep the patch deleted and remove any comments,
   README text, or tests that only existed for it.

3. If it fails, regenerate the patch against the new version with
   `pnpm patch <package>@<version>` and `pnpm patch-commit`, renaming the
   file and entry to that version. Never drop a patch merely to make
   installation succeed.

| Patch | Why it exists | Remove when |
| --- | --- | --- |
| `@mintplex-labs/piper-tts-web` | Its `HF_BASE` is hard-coded to a third-party mirror on `main`; the patch points it at `VOICE_OPTION`'s repository and commit | Upstream, or a replacement library, accepts a pinned voice URL as an option; pass `VOICE_OPTION` through it, keep the base URL unit test in `src/lib/llmConfig.test.ts` meaningful, and confirm runtime files stay self-hosted |
| `@mlc-ai/web-llm` | Its declarations reference `@webgpu/types`, which duplicates TypeScript's built-in DOM WebGPU types | `make typecheck` passes without it; do not install `@webgpu/types` instead, which conflicts with the DOM lib |
| `@huggingface/transformers` | Processor subclasses override methods with incompatible return types | `make typecheck` passes without it, with `skipLibCheck: false` kept |

Keep each patch minimal and declaration-only where possible. When adding one,
add its row here with a concrete removal check.

## Model and runtime supply chain

Run `make models-audit` before changing a model pin. Review the reported
security scans and licences. Pin each download to a full commit in
`src/lib/models.ts`, including compiled WebGPU libraries, Whisper, and the
Piper voice revision applied by the patch. Never substitute `main` or bypass
an audit failure. Keep `webLlmConfig()` on every applicable WebLLM call.

Check that ONNX Runtime, phonemizer data, and worker assets remain self-hosted,
base-path aware, and compatible with the upgraded packages. Preserve local
Whisper recognition, Piper speech, and only `localService` fallback voices.

## Quality policies

Keep Stylelint limits tied to measured `src/index.css` values. Fallow uses the
shared strict policy with no baselines; fix every finding it reports.
Keep the Lighthouse task, `.lighthouserc.json`, and Pages base path aligned.

## Browser skill

Keep the globally installed `agent-browser` CLI outside project dependencies.
If updating it, read its current official documentation and CLI-served core
skill, review the upstream discovery stub, and update the vendored stub and
`skills-lock.json` together with the Skills CLI. Never edit its computed hash
by hand. Preserve the fresh-profile and synthetic-data rules in `AGENTS.md`.

## Validation and pull request

Run `make ci`, `make hooks`, `make test-e2e`, and `make audit`. The audit
requires network access to package and model metadata; report any external
blocker separately from passing local checks. Browser tests must not download
models or use personal conversations. Report separately any inference or
speech behaviour requiring a real GPU or model run that was not exercised.

Review upgraded packages' changelogs for obsolete compatibility code or agent
guidance, simplify only where behaviour stays equivalent, and rerun affected
checks. Open a ready PR following `AGENTS.md`, describing dependency groups,
compatibility fixes, model-pin changes, and validation results.
