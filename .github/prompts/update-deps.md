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

- Preserve the Piper patch in `patches/` and its `patchedDependencies` entry.
  Verify an upgrade still pins voice downloads and self-hosts runtime files;
  do not drop the patch merely to make installation succeed. Keep the
  WebLLM and Transformers declaration patches while upstream types require
  them for `make typecheck` with `skipLibCheck: false`.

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
shared strict policy with committed baselines for existing findings; fix new
findings, and prune resolved entries rather than growing those baselines.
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
