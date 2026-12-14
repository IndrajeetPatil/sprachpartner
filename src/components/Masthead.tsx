import type { ReactElement } from "react";

import { Icon } from "./Icon.tsx";
import { ThemeToggle } from "./ThemeToggle.tsx";
import type { Route } from "./useRoute.ts";

/**
 * App title, navigation, and theme toggle.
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
          aria-label="Sprachpartner"
          className="flex min-w-0 items-center gap-2 font-serif text-lg font-semibold"
        >
          <img
            src={`${import.meta.env.BASE_URL}favicon.svg`}
            alt=""
            width={28}
            height={28}
          />
          <span className="hidden min-[400px]:inline">Sprachpartner</span>
        </a>
        <nav
          aria-label="Main"
          className="flex items-center gap-1"
        >
          <a
            href="#/"
            className="btn btn-quiet btn-icon nav-action"
            aria-label="Gespräche"
            data-tip="Gespräche"
            aria-current={current("home")}
          >
            <Icon
              name="chat"
              size="xl"
            />
          </a>
          <a
            href="#/vocabulary"
            className="btn btn-quiet btn-icon nav-action"
            aria-label="Wortschatz"
            data-tip="Wortschatz"
            aria-current={current("vocabulary")}
          >
            <Icon
              name="book"
              size="xl"
            />
          </a>
          <ThemeToggle />
        </nav>
      </div>
    </header>
  );
}

export { Masthead };
