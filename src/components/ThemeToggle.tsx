import { useState } from "react";
import type { ReactElement } from "react";

import { applyTheme, preferredTheme } from "../lib/theme.ts";
import { Icon } from "./Icon.tsx";

/**
 * Switches between light and dark colours.
 * @returns The icon toggle.
 */
function ThemeToggle(): ReactElement {
  const [dark, setDark] = useState(() => preferredTheme() === "dark");
  return (
    <button
      type="button"
      className="btn btn-quiet btn-icon min-h-9 size-9 aria-pressed:text-accent"
      aria-pressed={dark}
      aria-label="Dark mode"
      data-tip="Dark mode"
      onClick={() => {
        applyTheme(dark ? "light" : "dark");
        setDark(!dark);
      }}
    >
      <Icon name="moon" />
    </button>
  );
}

export { ThemeToggle };
