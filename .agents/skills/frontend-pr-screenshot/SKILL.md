---
name: frontend-pr-screenshot
description: >
  Capture and post verified Sprachpartner screenshots for PRs changing frontend
  source, including behaviour-preserving changes, or when visual evidence is
  requested. Developer-tooling-only changes are exempt.
---

# Frontend PR screenshots

Capture every affected state using a fresh browser profile and synthetic data.
Never attach personal conversations, vocabulary, audio, browser storage,
credentials, or account details. Read `DESIGN.md` and `tests/e2e/smoke.spec.ts`
for the current visual rules, routes, and smoke-test setup.

## Capture

- Confirm the open PR with `gh pr view --json number`.

- Start the app using `make dev` on `http://127.0.0.1:5188/`, or `make start`
  for a production preview on port 5189. Stop only servers you started.

- Use Playwright with a fresh context. Cover affected themes, viewports,
  dialogues, and error states. The app uses hash routes: home `/`, vocabulary
  `/#/vocabulary`, and conversation `/#/chat/<id>`; there is no `/chat` page.

- For the home screen, a basic capture is:

  ```bash
  vp exec playwright screenshot \
    'http://127.0.0.1:5188/' \
    /tmp/sprachpartner-home.png \
    --wait-for-selector h1 \
    --color-scheme light \
    --timeout 15000
  ```

- Reuse the software WebGPU launch option in `playwright.config.ts` for states
  needing the start button. The download-consent dialog can be captured without
  accepting a download. Use deterministic synthetic fixtures for conversation
  and feedback states; create persisted fixtures through `src/lib/db.ts`, and
  validate their shape with `src/lib/schemas.ts`. Do not download gigabytes of
  models solely to take screenshots.

- Save captures outside Git, open every image, and check legibility, state,
  and absence of private data. Run `make test-e2e` for UI changes.

## Publish and verify

Use `gh pr comment` with `--attach '<path>#<alt>'` and a matching Markdown
image reference in the body (requires gh 2.99.0 or later). Explain the state,
viewport, theme, and use of fixtures. Read back the posted comment, confirm
that each image references an uploaded GitHub asset rather than a local path,
and verify the images are accessible. Refresh captures after frontend edits.
Follow the PR lifecycle in `AGENTS.md`.
