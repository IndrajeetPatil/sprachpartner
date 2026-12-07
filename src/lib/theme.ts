// Light or dark colours: the stored choice, else the system setting. The
// inline script in index.html applies the same rule before first paint, so
// keep the storage key in step. Theme lives in localStorage because it must be
// read synchronously before the page paints.
import { themeSchema } from "./schemas.ts";
import type { Theme } from "./schemas.ts";

const STORAGE_KEY = "sprachpartner.theme";
const DARK_QUERY = "(prefers-color-scheme: dark)";

/**
 * The theme to show.
 * @returns Stored choice or the system preference.
 */
function preferredTheme(): Theme {
  const parsed = themeSchema.safeParse(localStorage.getItem(STORAGE_KEY));
  if (parsed.success) {
    return parsed.data;
  }
  return globalThis.matchMedia(DARK_QUERY).matches ? "dark" : "light";
}

/**
 * Applies and remembers a theme.
 * @param theme - Theme.
 */
function applyTheme(theme: Theme): void {
  document.documentElement.classList.toggle("dark", theme === "dark");
  const system = globalThis.matchMedia(DARK_QUERY).matches ? "dark" : "light";
  if (theme === system) {
    localStorage.removeItem(STORAGE_KEY);
  } else {
    localStorage.setItem(STORAGE_KEY, theme);
  }
}

export { STORAGE_KEY, preferredTheme, applyTheme };
