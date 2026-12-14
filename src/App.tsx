import { useEffect, useState } from "react";
import type { ReactElement } from "react";

import { ChatScreen } from "./components/ChatScreen.tsx";
import { HomeScreen } from "./components/HomeScreen.tsx";
import { Masthead } from "./components/Masthead.tsx";
import { PrivacyScreen } from "./components/PrivacyScreen.tsx";
import { Tooltips } from "./components/Tooltips.tsx";
import { useRoute } from "./components/useRoute.ts";
import type { Route } from "./components/useRoute.ts";
import { VocabularyScreen } from "./components/VocabularyScreen.tsx";
import { DEFAULT_SETTINGS, loadSettings, saveSettings } from "./lib/db.ts";
import type { Settings } from "./lib/schemas.ts";

interface ScreenProps {
  route: Route;
  settings: Settings;
  onSettings: (next: Settings) => void;
}

// One renderer per route, so adding a screen adds no branches.
const SCREENS: Readonly<
  Record<Route["name"], (props: ScreenProps) => ReactElement>
> = {
  home: (props) => (
    <HomeScreen
      settings={props.settings}
      onSettings={props.onSettings}
    />
  ),
  chat: (props) => {
    const id = props.route.name === "chat" ? props.route.id : "";
    return (
      <ChatScreen
        key={id}
        id={id}
        settings={props.settings}
      />
    );
  },
  vocabulary: () => <VocabularyScreen />,
  privacy: () => <PrivacyScreen />,
};

/**
 * The saved settings, null until they load, with a saving setter.
 * @returns The settings and their setter.
 */
function useSettings() {
  const [settings, setSettings] = useState<Settings | null>(null);
  useEffect(() => {
    loadSettings()
      .then(setSettings)
      .catch(() => setSettings(DEFAULT_SETTINGS));
  }, []);
  const update = (next: Settings) => {
    setSettings(next);
    void saveSettings(next);
  };
  return { settings, update };
}

/**
 * A key that changes with every screen, conversations included.
 * @param route - The route.
 * @returns The key.
 */
function screenKey(route: Route): string {
  return route.name === "chat" ? `chat:${route.id}` : route.name;
}

/**
 * The footer, with the privacy link.
 * @param props - The current route.
 * @returns The footer.
 */
function Footer(props: { route: Route }): ReactElement {
  return (
    <footer className="mx-auto max-w-4xl px-5 pb-10 text-sm text-muted md:px-8">
      <a
        className="link"
        href="#/datenschutz"
        aria-current={props.route.name === "privacy" ? "page" : undefined}
      >
        Datenschutz · Privacy
      </a>
    </footer>
  );
}

/**
 * The app shell: masthead, the current screen, and the footer.
 * @returns The app.
 */
function App(): ReactElement {
  const route = useRoute();
  const { settings, update } = useSettings();

  return (
    <>
      <Masthead route={route} />
      <Tooltips key={screenKey(route)} />
      {/* The footer renders with the screen, so it never jumps down. */}
      {settings === null ? null : (
        <>
          <main className="mx-auto max-w-4xl px-5 md:px-8">
            {SCREENS[route.name]({ route, settings, onSettings: update })}
          </main>
          <Footer route={route} />
        </>
      )}
    </>
  );
}

export { App };
