import { describe, expect, test, vi } from "vite-plus/test";

import { ASR_OPTIONS, LLM_OPTIONS } from "./models.ts";
import { applyTheme, preferredTheme } from "./theme.ts";

function installThemeGlobals(initial: string | null, systemDark: boolean) {
  const storage = new Map<string, string>();
  if (initial !== null) {
    storage.set("sprachpartner.theme", initial);
  }
  const classes = new Set<string>();
  vi.stubGlobal("localStorage", {
    getItem: (key: string) => storage.get(key) ?? null,
    setItem: (key: string, value: string) => {
      storage.set(key, value);
    },
    removeItem: (key: string) => {
      storage.delete(key);
    },
  });
  vi.stubGlobal("matchMedia", () => ({ matches: systemDark }));
  vi.stubGlobal("document", {
    documentElement: {
      classList: {
        toggle: (name: string, force: boolean) => {
          if (force) {
            classes.add(name);
          } else {
            classes.delete(name);
          }
          return force;
        },
      },
    },
  });
  return { storage, classes };
}

describe("theme", () => {
  test("reads valid stored theme and falls back on corrupt or missing values", () => {
    installThemeGlobals("dark", false);
    expect(preferredTheme()).toBe("dark");

    installThemeGlobals("invalid", true);
    expect(preferredTheme()).toBe("dark");

    installThemeGlobals(null, false);
    expect(preferredTheme()).toBe("light");
  });

  test("applies theme class and stores only overrides to system preference", () => {
    const { storage, classes } = installThemeGlobals(null, false);

    applyTheme("dark");
    expect(classes.has("dark")).toBe(true);
    expect(storage.get("sprachpartner.theme")).toBe("dark");

    applyTheme("light");
    expect(classes.has("dark")).toBe(false);
    expect(storage.has("sprachpartner.theme")).toBe(false);

    const darkSystem = installThemeGlobals(null, true);
    applyTheme("light");
    expect(darkSystem.classes.has("dark")).toBe(false);
    expect(darkSystem.storage.get("sprachpartner.theme")).toBe("light");
  });

  test("model constants used by schemas stay non-empty", () => {
    expect(LLM_OPTIONS.length).toBeGreaterThan(0);
    expect(ASR_OPTIONS.length).toBeGreaterThan(0);
  });
});
