---
version: alpha
name: Sprachpartner
description: >-
  A quiet conversation practice app: paper and ink, a focused start flow,
  restrained icon controls, serif tutor lines, and inline corrections.
colors:
  bg: "#faf8f4"
  bg-alt: "#f2efe8"
  surface: "#fdfcf9"
  text: "#201d18"
  text-muted: "#5d574c"
  accent: "#14584d"
  accent-light: "#0e7466"
  border: "#e3ded2"
  chip-rust: "#9a3d2e"
  chip-ochre: "#7a5410"
  chip-slate: "#3f5b7d"
  chip-plum: "#7d3f68"
  bg-dark: "#171410"
  bg-alt-dark: "#1d1a15"
  surface-dark: "#211d17"
  text-dark: "#ede8de"
  text-muted-dark: "#a9a294"
  accent-dark: "#86bfa4"
  accent-light-dark: "#a9d3bb"
  border-dark: "#3a352c"
  chip-rust-dark: "#e8a290"
  chip-ochre-dark: "#dcb877"
  chip-slate-dark: "#a3bedd"
  chip-plum-dark: "#dda7cd"
typography:
  title:
    fontFamily: Fraunces Variable
    fontSize: 3.25rem
    fontWeight: 600
    lineHeight: 1.05
  heading:
    fontFamily: Fraunces Variable
    fontSize: 1.75rem
    fontWeight: 600
    lineHeight: 1.15
  body:
    fontFamily: Hanken Grotesk Variable
    fontSize: 1rem
    fontWeight: 400
    lineHeight: 1.7
rounded:
  sm: 4px
  md: 6px
  lg: 8px
---

# DESIGN.md

The design tokens mirror `src/index.css`, where each `light-dark()` pair
contains the light and dark colours in that order. The theme toggle sets the
root's `color-scheme` through the `.dark` class.

## Choices

| Parameter | Value | Reason |
| --- | --- | --- |
| Accent | Teal-green | No stronger reason for another hue |
| Dark mode | Supported, class-based | Practice often happens in the evening |
| Type scale | Title 3.25rem, heading 1.75rem | A single conversation column, not a portfolio |
| Width | `max-w-4xl` | Reading width for a chat |
| Chip hues | Rust, ochre, slate, and plum | Distinguish correction types from the teal accent |
| Density | One primary task at a time | Topic, level, and begin stay visible; specialist controls unfold on demand |
| Navigation | App mark and quiet icon controls | Familiar shapes replace repeated labels; accessible names and tooltips preserve meaning |

## State hues

| Meaning | Hue |
| --- | --- |
| Correct sentence | Accent |
| Grammar, word order | Rust |
| Vocabulary | Slate |
| Pronunciation (misheard) | Ochre |
| Spelling | Plum |

## Restraint and hierarchy

- Keep the page a reading column with generous space, a serif heading, and
  one short supporting sentence. Avoid stacked introductions, bilingual
  repetitions, decorative labels, and cards around every group.

- Give the primary action a visible verb and the filled accent treatment.
  Keep field labels, privacy assurances, errors, download sizes, and consent
  visible. Essential information never depends on a tooltip.

- Use progressive disclosure for secondary choices: four suggested topics
  followed by **More topics**, then **Practice settings** for the tutor model,
  recogniser, voice, and automatic playback. **Downloaded models** opens the
  browser storage controls. These disclosures start closed; the level and
  start button remain in the main flow.

- Use the existing speech-bubble app mark beside the wordmark. Below 400px,
  keep the mark and accessible app name without the visible wordmark. Do not
  add decorative technology logos or provider badges to the practice flow.

- Use a consistent monochrome, rounded-line icon vocabulary for navigation
  and familiar secondary actions: conversations, vocabulary, theme, back,
  read aloud, translate, send, and delete. The primary start action keeps its
  text label. Icon controls have explicit accessible names and 44px targets
  in the masthead; smaller message controls retain at least 36px targets.

- Distinguish the current destination with `aria-current`, a quiet neutral
  background, and accent ink. Topic and filter choices use faint backgrounds;
  selected choices also use semibold text and `aria-pressed`. Do not rely on
  colour alone.

- Use neutral hairline borders for panels, chips, alerts, and disclosures.
  State colours belong in text, icons, and faint fills, never coloured box
  edges, accent bars, or glows. Focus outlines remain clearly visible.

## Tooltips

- All short control hints use `data-tip` and the shared `Tooltips` layer.
  Keep the control's accessible name independent of its tooltip; never use
  native `title` tooltips or isolated CSS pseudo-element tooltips.

- Show hints on pointer hover and keyboard focus, associate the visible hint
  through `aria-describedby`, and allow Escape to dismiss it. The pointer can
  move onto the hint without closing it. Do not put links, buttons, or
  essential instructions inside a tooltip; touch users need visible labels
  or an accessible disclosure for essential information.

- Render hints outside clipping containers, measure them before paint, and
  keep an 8px viewport inset on every edge. Prefer above the control, flip
  below when needed, clamp horizontally and vertically, and wrap long text.
  Dismiss stale positions on activation, navigation, scroll, resize, or window
  blur.

- Verify top, bottom, left, and right edge placement, keyboard dismissal,
  long hints, and narrow layouts. Test both themes and a 320px viewport;
  neither controls nor hints may cause horizontal page overflow.

## Components

- **Home:** topic input and a few soft suggestions, followed by level and
  **Gespräch beginnen**. A short lock-marked privacy assurance stays visible.
  Settings and storage use open-paper disclosures separated by neutral rules.

- **Tutor lines:** Fraunces at `text-xl` on open paper, with quiet icon
  buttons to read aloud and translate; an English translation follows in
  italic muted ink.

- **Learner lines:** a `bg-alt` panel with a neutral hairline border.
  Corrections render inline: removed words in rust with a 2px strike-through
  (`<del>`), misheard words in ochre with a wavy underline, and added words in
  semibold accent on a 10% accent tint (`<ins>`). Screen-reader text names
  each state. Chips and one-line English explanations follow.

- **Composer:** a sticky strip with the primary microphone button (rust
  while recording), a textarea, and a send button. While recording, a live
  transcript panel shows what Whisper hears above a level bar.

- **Model loading:** a neutral hairline panel with a thin accent progress
  bar per model. Errors use rust text within the same neutral frame.

## Documentation illustrations

Generated figures in `docs/images/` follow the base document's recipe: this
project's paper, ink, hairline, and teal values; Fraunces-like serif titles
and Hanken-like sans labels; flat hairline drawing with thin directional
arrows; the accent only for the path being explained and rust only for what
never happens (data leaving the device). Technology marks appear only where
they identify a real component, small and secondary to the labels. Prompts
live in `docs/illustrations.md`.
