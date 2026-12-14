import { useEffect, useState } from "react";

type Route =
  | { name: "home" }
  | { name: "chat"; id: string }
  | { name: "vocabulary" }
  | { name: "privacy" };

const STATIC_ROUTES: Readonly<Record<string, Route>> = {
  "#/vocabulary": { name: "vocabulary" },
  "#/datenschutz": { name: "privacy" },
};

/**
 * Reads the hash route; hash routes keep the static build path-independent.
 * @param hash - `location.hash`.
 * @returns The route.
 */
function parseRoute(hash: string): Route {
  const chat = /^#\/chat\/([\w-]+)$/u.exec(hash);
  if (chat?.[1] !== undefined) {
    return { name: "chat", id: chat[1] };
  }
  return STATIC_ROUTES[hash] ?? { name: "home" };
}

/**
 * The current route, following hash changes.
 * @returns Route.
 */
function useRoute(): Route {
  const [route, setRoute] = useState(() => parseRoute(location.hash));
  useEffect(() => {
    const onChange = () => setRoute(parseRoute(location.hash));
    globalThis.addEventListener("hashchange", onChange);
    return () => globalThis.removeEventListener("hashchange", onChange);
  }, []);
  return route;
}

/**
 * Navigates to a route.
 * @param route - Target.
 */
function go(route: Route): void {
  location.hash =
    route.name === "chat"
      ? `#/chat/${route.id}`
      : (Object.keys(STATIC_ROUTES).find(
          (hash) => STATIC_ROUTES[hash]?.name === route.name,
        ) ?? "#/");
}

export { useRoute, go };
export type { Route };
