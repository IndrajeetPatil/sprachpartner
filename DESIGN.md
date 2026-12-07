---
version: alpha
name: Sprachpartner
description: >-
  Career Atlas identity applied to a conversation practice app: a calm
  reading column, serif tutor lines, and inline corrections.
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

Extends the [indrapatil.com DESIGN.md](https://github.com/IndrajeetPatil/indrajeetpatil.github.io/blob/main/DESIGN.md);
tokens mirror `src/index.css`.

## Choices

| Parameter | Value | Reason |
| --- | --- | --- |
| Accent | Teal-green | No stronger reason for another hue |
| Dark mode | Supported, class-based | Practice often happens in the evening |
| Type scale | Title 3.25rem, heading 1.75rem | A single conversation column, not a portfolio |
| Width | `max-w-4xl` | Reading width for a chat |
| Chip hues | Rust, ochre, slate, plum | Moss dropped: it reads too close to the accent beside corrections |

## State hues

| Meaning | Hue |
| --- | --- |
| Correct sentence | Accent |
| Grammar, word order | Rust |
| Vocabulary | Slate |
| Pronunciation (misheard) | Ochre |
| Spelling | Plum |

## Components

- **Tutor lines:** Fraunces at `text-xl` on open paper, with quiet icon
  buttons to read aloud and translate; an English translation follows in
  italic muted ink.

- **Learner lines:** a `bg-alt` panel with a hairline border. Corrections
  render inline: removed words in rust with a 2px strike-through (`<del>`),
  misheard words in ochre with a wavy underline, added words in semibold
  accent on a 10% accent tint (`<ins>`). Screen-reader text names each
  state. A list of chips and one-line English explanations follows.

- **Composer:** a sticky strip with the primary microphone button (rust
  while recording), a textarea, and a send button. While recording, a live
  transcript panel shows what Whisper hears above a level bar.

- **Model loading:** a banner with a 40% accent outline and a thin progress
  bar per model.

## Documentation illustrations

Generated figures in `docs/images/` follow the base document's recipe: this
project's paper, ink, hairline, and teal values; Fraunces-like serif titles
and Hanken-like sans labels; flat hairline drawing with thin directional
arrows; the accent only for the path being explained and rust only for what
never happens (data leaving the device). Technology marks appear only where
they identify a real component, small and secondary to the labels. Prompts
live in `docs/illustrations.md`.

## Drift

None known.
