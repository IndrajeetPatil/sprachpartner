import { useEffect, useState } from "react";
import type { ReactElement } from "react";

import { ChatScreen } from "./components/ChatScreen.tsx";
import { HomeScreen } from "./components/HomeScreen.tsx";
import { Masthead } from "./components/Masthead.tsx";
import { Tooltips } from "./components/Tooltips.tsx";
import { useRoute } from "./components/useRoute.ts";
import { VocabularyScreen } from "./components/VocabularyScreen.tsx";
import { DEFAULT_SETTINGS, loadSettings, saveSettings } from "./lib/db.ts";
import type { Settings } from "./lib/schemas.ts";

/**
 * The app shell: masthead and the current screen.
 * @returns The app.
 */
function App(): ReactElement {
  const route = useRoute();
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

  return (
    <>
      <Masthead route={route} />
      <Tooltips
        key={`${route.name}:${route.name === "chat" ? route.id : ""}`}
      />
      <main className="mx-auto max-w-4xl px-5 md:px-8">
        {settings === null ? null : route.name === "chat" ? (
          <ChatScreen
            key={route.id}
            id={route.id}
            settings={settings}
          />
        ) : route.name === "vocabulary" ? (
          <VocabularyScreen />
        ) : (
          <HomeScreen
            settings={settings}
            onSettings={update}
          />
        )}
      </main>
    </>
  );
}

export { App };
