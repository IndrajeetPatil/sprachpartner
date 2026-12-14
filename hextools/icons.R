library(magick)

# App icons for the web manifest and iOS home screen, from public/favicon.svg:
# the favicon's mark on a full-bleed square (platforms round the corners
# themselves), and a maskable variant with the mark inside the 80% safe zone.

favicon <- readLines("public/favicon.svg", warn = FALSE) |> paste(collapse = "")
square <- sub('rx="6" ', "", favicon, fixed = TRUE)
maskable <- square |>
    sub(
        pattern = '(<rect[^>]*/>)',
        replacement = '\\1<g transform="translate(16 16) scale(0.8) translate(-16 -16)">'
    ) |>
    sub(pattern = "</svg>", replacement = "</g></svg>", fixed = TRUE)

render <- function(svg, size, path) {
    image_read(charToRaw(svg), density = 2400) |>
        image_resize(sprintf("%dx%d!", size, size)) |>
        image_write(path, format = "png")
}

render(square, 180, "public/apple-touch-icon.png")
render(square, 192, "public/icon-192.png")
render(square, 512, "public/icon-512.png")
render(maskable, 512, "public/icon-maskable-512.png")
