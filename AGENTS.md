# AGENTS.md

German speaking practice: a static React app on GitHub Pages that runs a
language model (WebLLM), Whisper (Transformers.js), and a Piper voice in the
browser, and stores everything in IndexedDB. Start with the [README](README.md).

## Commands

Run `make ci` before every push, `make test-e2e` for UI changes, and
`make link-check` when Markdown links change. `make`
lists every target. Fix failures rather than weakening a check; coverage
floors only rise. Run `make ci`, `make test-e2e`, and `make lighthouse`
sequentially: each rebuilds the shared `dist/` directory.

## Task guidance

Load the matching local skill before working in its area:

| Task | Guidance |
| --- | --- |
| Documentation artwork | [Documentation illustrations](.agents/skills/documentation-illustrations/SKILL.md), `DESIGN.md`, and `docs/illustrations.md` |
| Browser exploration or QA | [Agent browser](.agents/skills/agent-browser/SKILL.md); use a fresh profile and synthetic data |
| Frontend source PRs | [Frontend PR screenshots](.agents/skills/frontend-pr-screenshot/SKILL.md), even with no visible change; tooling-only changes are exempt |
| Open issues | [Address issues](.github/prompts/address-issues.md) |
| Review feedback | [Address review](.github/prompts/address-review.md) |
| Dependency maintenance | [Update dependencies](.github/prompts/update-deps.md) |
| Safe simplification | [Simplify codebase](.github/prompts/simplify-codebase.md) |

Caller and reusable workflow concurrency groups must differ, including when
compared without case, so a call cannot cancel its own parent. Keep
`.github/workflows/actions.lock` in sync with `.github/workflows/`: after any
`uses:` change, run `make actions-lock` (never edit `actions.lock` by hand),
and use `make actions-lock-verify` to verify it without modifying files.

Use Vite+ (`vp`) and the existing Make targets. Tooling commands live in
`makefiles/`; run `make hooks-push` to check the pre-push stage explicitly.
Lists sit one entry per line. Tombi (`tombi.toml`) formats TOML and keeps an
array expanded when its last item has a trailing comma (Oxfmt skips TOML);
ryl (`.ryl.toml`) forbids YAML flow sequences and mappings such as `[main]`.
`make lint-toml` and `make lint-yaml` run them, as do the prek hooks.
Fallow uses strict rules with no baselines: fix every finding instead of
suppressing it, splitting large functions and hooks into small ones. CSS limits are measured against
`src/index.css`, and Lighthouse audits the GitHub Pages base path. Do not
copy backend, container, or server-deployment commands into this static browser app.
Keep the vendored browser skill byte-for-byte upstream; project privacy and
fixture rules live here and in the screenshot skill. Never reuse a signed-in
personal browser profile for app tests or screenshots.

## Invariants

- What the learner says never leaves the device. No remote APIs and no
  network speech services: the voice is Piper with `localService` system
  voices as the only fallback, and speech recognition stays on Whisper rather
  than the Web Speech API. Runtime files (ONNX Runtime, phonemizer data) are
  self-hosted, never loaded from a CDN. The only other network traffic is same-origin update checks without
  conversation content, the consented model download and the site-wide Google Analytics tag in
  `index.html`, which counts page visits, skips localhost, and must never
  receive conversation content or custom events. Keep the privacy screen,
  README, and `public/llms.txt` in step with any change to this.

- Storage goes only through `src/lib/db.ts`; validate every stored or
  model-produced value with the Zod schemas in `src/lib/schemas.ts`. The
  theme is the one `localStorage` value, because it is read before paint.

- Never change the meaning of a stored field without bumping `DB_VERSION`
  and still reading older records.

- Model output is untrusted: `parseFeedback` must never throw, and malformed
  output degrades to "not checked", never to "correct". Only a standalone
  OK confirms a message. Build inline feedback from short, unambiguous edits
  to the original text so a missing sentence cannot become a deletion.

- The tutor's reply and the correction check are separate calls, and the
  reply always runs first. The check answers in plain lines, not JSON:
  decoding is slow, so every output token counts.

- The build stays static and base-path aware: no absolute `/…` URLs (use
  `import.meta.env.BASE_URL`), hash routes only. The one exception is
  `index.html` asset paths that Vite rewrites to hashed, base-prefixed files,
  such as the font preloads.

- The React Compiler memoises every component and hook, so write no
  `useCallback`, `useMemo`, or `memo`. The build fails on code it cannot
  compile, such as `try` with `finally` inside a component or hook; move that
  code into a plain async function.

- Derive controls from React state, including worker readiness. Test delayed
  worker responses in both orders with synthetic data so a late result
  cannot leave a control hidden or interrupt another task.

- `@mlc-ai/web-llm` is imported dynamically so the home screen stays small.
  Cache inspection and cached-model warm-up wait for user interaction.

- Every model download is pinned to a full commit hash in
  `src/lib/models.ts`; never load from `main`. Pass `webLlmConfig()` to
  every WebLLM call that takes an app config, and run `make models-audit`
  before changing a pin.

- Tests and screenshots use a fresh browser profile, never real
  conversations.

## Design

UI and styling follow [DESIGN.md](DESIGN.md).

## Learn from mistakes

When a check failure, review finding, or mistake exposes missing, ambiguous,
or incorrect guidance, fix the general rule in the same PR. Keep prompts,
skills, commands, and documentation aligned with the actual repository.

## Pull requests

- Write every commit message and PR title as `type(scope): description`,
  lowercase and imperative, with an allowed type (`build`, `chore`, `ci`,
  `docs`, `feat`, `fix`, `perf`, `refactor`, `revert`, `style`, `test`).

- Open PRs ready for review with `gh pr create`, never as drafts. Keep the
  title and body aligned with the final net diff. Never add agent or tool
  attribution to commits, PRs, issues, or comments.

- Run `make ci` before every push, `make hooks` for changed guidance and
  implementation, and `make test-e2e` for UI changes. Fix failures without
  reducing coverage floors or disabling checks. For frontend source changes,
  post verified screenshots using the local screenshot skill unprompted.

- After opening or pushing, wait for every hosted check, required or not.
  Inspect failed jobs, fix the cause, run local checks, push, and repeat.
  Queued, failing, or skipped required checks are not success.

- Wait for the owner's automatic Codex review; do not request one. Evaluate
  findings on technical merit, fix merited issues, reply to review comments,
  and resolve addressed threads. Continue until the current head is approved
  with no unresolved findings. If Codex chooses not to review a small follow-up
  push, its earlier approval stands once its findings are resolved. Silence
  before any approval and local self-review do not satisfy the gate.

- Never write `@codex` in PR titles, bodies, or comments, even in backticks:
  it cancels automatic review. Say "a Codex review request" instead. The only
  exception is after explicitly exhausted review usage has refreshed: recheck
  the live PR and post `@codex review` once. Until then, leave the PR open,
  report the usage blocker, and continue independently actionable CI fixes.

- Immediately before squash-merging an authorised PR, recheck the current
  head, review threads, and all checks. Merge only with green CI and the
  approval above; never bypass branch protections.

- Update from `main` only for conflicts or a change the PR depends on, never
  merely to bring the branch up to date. After merging, switch to `main` and
  fast-forward pull the merged result.

- Fix small, low-risk problems near touched files in separate cleanup commits.
  Describe any such work under "Drive-by cleanup" in the PR body; keep large
  refactors and unrelated upgrades out of scope.

- Report local validation, hosted CI, review, and merge state separately. If
  an external blocker prevents completion, leave the PR open and name it.
