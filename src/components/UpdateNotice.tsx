import { useEffect, useState } from "react";
import type { ReactElement } from "react";

/** Hashed entry point identifies the deployed build without sending app data. */
function entry(html: Document): string | null {
  return (
    html
      .querySelector<HTMLScriptElement>('script[type="module"][src]')
      ?.getAttribute("src") ?? null
  );
}

async function deployedEntry(): Promise<string | null> {
  const response = await fetch(import.meta.env.BASE_URL, { cache: "no-store" });
  if (!response.ok) return null;
  const contentType = response.headers.get("content-type") ?? "";
  if (!contentType.toLowerCase().includes("text/html")) return null;
  return entry(
    new DOMParser().parseFromString(await response.text(), "text/html"),
  );
}

function changed(current: string, next: string | null, live: boolean): boolean {
  return live && next !== null && next !== current;
}

/** Check only while visible, leaving offline sessions alone. */
function useUpdateAvailable(): boolean {
  const [available, setAvailable] = useState(false);
  useEffect(() => {
    const current = entry(document);
    if (current === null) {
      return undefined;
    }
    let live = true;
    let pending = false;
    const check = async () => {
      if (document.visibilityState !== "visible" || pending) return;
      pending = true;
      await deployedEntry()
        .then((next) => {
          if (changed(current, next, live)) setAvailable(true);
        })
        .catch(() => undefined)
        .finally(() => {
          pending = false;
        });
    };
    void check();
    const timer = window.setInterval(() => void check(), 60_000);
    const onVisible = () => void check();
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      live = false;
      clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, []);
  return available;
}

/** Refresh is always chosen by the learner, and offered only at an idle point. */
function UpdateNotice(
  props: Readonly<{ blocked?: boolean }>,
): ReactElement | null {
  const available = useUpdateAvailable();
  if (!available || props.blocked) return null;
  return (
    <output className="mb-3 flex flex-wrap items-center gap-3 rounded-md border border-line bg-surface px-4 py-3 text-sm">
      <p className="flex-1">
        New version available. Your saved conversations stay here.
      </p>
      <button
        type="button"
        className="btn min-h-9"
        onClick={() => location.reload()}
      >
        Refresh
      </button>
    </output>
  );
}

export { UpdateNotice };
