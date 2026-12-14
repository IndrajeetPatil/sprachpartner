import type { ReactElement } from "react";

const PATHS = {
  chat: "M3 3h10v7H8l-4 3v-3H3zM5.5 6.5h5",
  settings: "M2.5 4h11M2.5 12h11M5 2v4M11 10v4M2.5 8h11M8 6v4",
  sun: "M8 1v1M8 14v1M1 8h1M14 8h1M3 3l.7.7M12.3 12.3l.7.7M3 13l.7-.7M12.3 3.7l.7-.7M11 8a3 3 0 1 1-6 0 3 3 0 0 1 6 0",
  check: "M3 8.5l3.2 3L13 4.5",
  chevron: "M6 3.5L10.5 8 6 12.5",
  cross: "M4 4l8 8M12 4l-8 8",
  left: "M13 8H3m4-4L3 8l4 4",
  send: "M2.5 8h10M8.5 4l4 4-4 4",
  mic: "M8 1.75a2.25 2.25 0 0 0-2.25 2.25v4a2.25 2.25 0 0 0 4.5 0V4A2.25 2.25 0 0 0 8 1.75zM3.75 7.5a4.25 4.25 0 0 0 8.5 0M8 11.75v2.5",
  stop: "M4.5 4.5h7v7h-7z",
  speaker:
    "M2.5 6h2.5l3.5-3v10l-3.5-3H2.5zM11 5.5a3.5 3.5 0 0 1 0 5M12.75 3.75a6 6 0 0 1 0 8.5",
  translate:
    "M2 3.5h7M5.5 2v1.5M3.5 3.5c.5 2.5 2.5 4.5 5 5.5M7.5 3.5c-.5 2.5-2.5 4.5-5 5.5M8.5 14l2.75-6.5L14 14M9.4 12h3.7",
  moon: "M13.5 9.6A5.75 5.75 0 0 1 6.4 2.5a5.75 5.75 0 1 0 7.1 7.1z",
  trash: "M2.75 4.25h10.5M6.25 4.25V2.75h3.5v1.5M4.25 4.25l.6 9h6.3l.6-9",
  book: "M3 2.75h7.5a2 2 0 0 1 2 2v8.5H5a2 2 0 0 1-2-2zM3 11.25a2 2 0 0 1 2-2h7.5",
  download: "M8 2.5v8m-3.5-3.5L8 10.5 11.5 7M3 13.5h10",
  lock: "M4.25 7.25h7.5v6.25h-7.5zM5.75 7.25V5.5a2.25 2.25 0 0 1 4.5 0v1.75",
} as const;

const SIZES = {
  sm: "size-3",
  md: "size-3.5",
  lg: "size-4",
  xl: "size-5",
} as const;

type IconName = keyof typeof PATHS;

/**
 * A monochrome hairline icon; decorative, so hidden from assistive technology.
 * @param props - Icon name and size.
 * @returns The SVG icon.
 */
function Icon(
  props: Readonly<{ name: IconName; size?: keyof typeof SIZES }>,
): ReactElement {
  const { name, size = "lg" } = props;
  return (
    <svg
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={`shrink-0 ${SIZES[size]}`}
    >
      <path d={PATHS[name]} />
    </svg>
  );
}

export { Icon };
