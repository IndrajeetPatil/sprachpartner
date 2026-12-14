# hextools

This folder contains the artwork and R scripts for the hex sticker logo, the
social preview card, and the app icons.

## Generating the logo

The sticker artwork is `data.svg`, an original vector drawing in the app's
palette: the learner's speech bubble holds a waveform, and the tutor's teal
bubble answers with a struck-through word beside its correction. To regenerate
the sticker:

1. **Install R dependencies**:

   ```r
   install.packages(c("hexSticker", "magick", "showtext"))
   ```

2. **Run the script** from the repository root:

   ```bash
   Rscript hextools/script.R
   ```

   The sticker is written to `docs/images/logo.png`.

## Generating the social card

`social-card.R` renders the 1280 × 640 social preview card: the sticker on
paper beside the title, tagline, and URL. It writes `docs/images/social-card.png`
for the GitHub social preview and `public/social-card.png` for the app's Open
Graph tags. It needs the Fraunces and Hanken Grotesk fonts installed. Run it
after `script.R` so it picks up the current sticker:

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
