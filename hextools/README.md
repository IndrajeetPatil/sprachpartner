# hextools

This folder contains the artwork and scripts for the hex sticker logo, the
social preview card, and the app icons.

## Generating the logo

The sticker artwork is `data.svg`, an original vector drawing in the app's
palette: the learner's speech bubble holds a waveform, and the tutor's teal
bubble answers with a struck-through word beside its correction. `sticker.py`
is a self-contained [uv script](https://docs.astral.sh/uv/guides/scripts/):
its dependencies are declared inline, and it downloads the Rubik and Aller
fonts on first run. Regenerate the sticker from the repository root with:

```bash
./hextools/sticker.py
```

The sticker is written to `docs/images/logo.png`.

## Generating the social card

`social-card.R` renders the 1280 × 640 social preview card: the sticker on
paper beside the title, tagline, and URL. It writes `docs/images/social-card.png`
for the GitHub social preview and `public/social-card.png` for the app's Open
Graph tags. It needs the Fraunces and Hanken Grotesk fonts installed. Run it
after `sticker.py` so it picks up the current sticker:

```bash
Rscript hextools/social-card.R
```

Upload the image under **Settings → General → Social preview**.

## Generating the app icons

`icons.R` renders the web manifest and iOS home-screen icons in `public/` from
`public/favicon.svg`: full-bleed squares at 180, 192, and 512 pixels, and a
maskable 512-pixel icon with the mark inside the safe zone. Run it after
changing the favicon:

```bash
Rscript hextools/icons.R
```
