import type { ReactElement } from "react";

import { Icon } from "./Icon.tsx";
import { ThemeToggle } from "./ThemeToggle.tsx";
import type { Route } from "./useRoute.ts";

/**
 * App title, navigation and theme toggle.
 * @param props - Current route.
 * @returns The header.
 */
function Masthead(props: Readonly<{ route: Route }>): ReactElement {
  const current = (name: Route["name"]) =>
    props.route.name === name ? "page" : undefined;
  return (
    <header className="border-b border-line">
      <div className="mx-auto flex max-w-4xl items-center justify-between gap-4 px-5 py-3 md:px-8">
        <a
          href="#/"
          className="font-serif text-lg font-semibold"
        >
          Sprachpartner
        </a>
        <nav
          aria-label="Main"
          className="flex items-center gap-1"
        >
          <a
            href="#/"
            className="btn btn-quiet min-h-9 px-3 text-sm aria-[current=page]:text-accent"
            aria-current={current("home")}
          >
            Gespräche
          </a>
          <a
            href="#/vocabulary"
            className="btn btn-quiet min-h-9 px-3 text-sm aria-[current=page]:text-accent"
            aria-current={current("vocabulary")}
          >
            <Icon
              name="book"
              size="md"
            />
            Wortschatz
          </a>
          <ThemeToggle />
        </nav>
      </div>
    </header>
  );
}

export { Masthead };
