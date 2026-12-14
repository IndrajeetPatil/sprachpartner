import type { ReactElement } from "react";

import { connection } from "../lib/modelCache.ts";
import { formatSize } from "../lib/models.ts";
import { Icon } from "./Icon.tsx";

interface Download {
  label: string;
  megabytes: number;
}

/**
 * Advice for the learner's connection.
 * @param link - What the browser reports about the connection.
 * @returns The advice, and whether it warrants a warning.
 */
function dataAdvice(link: ReturnType<typeof connection>): {
  urgent: boolean;
  text: string;
} {
  if (link.cellular) {
    return {
      urgent: true,
      text: "You seem to be on mobile data. This download could use a large part of a data plan; connect to Wi-Fi first.",
    };
  }
  if (link.saveData) {
    return {
      urgent: true,
      text: "Your browser asks sites to save data. Consider waiting for an unmetered connection.",
    };
  }
  return {
    urgent: false,
    text: "Use Wi-Fi or another unmetered connection: on mobile data this can be expensive. Keep the tab open until it finishes.",
  };
}

/**
 * Asks before downloading models, naming each file set and its size, so
 * nobody spends mobile data by accident.
 * @param props - What would be downloaded and the consent handler.
 * @returns The confirmation panel.
 */
function DownloadConsent(
  props: Readonly<{ downloads: readonly Download[]; onAccept: () => void }>,
): ReactElement {
  const total = props.downloads.reduce((sum, item) => sum + item.megabytes, 0);
  const advice = dataAdvice(connection());
  return (
    <section
      aria-labelledby="download-heading"
      className="rounded-lg border border-line bg-surface px-5 py-5"
    >
      <h2
        id="download-heading"
        className="text-heading"
      >
        Download {formatSize(total)} first?
      </h2>
      <p className="mt-2 max-w-2xl text-muted">
        The tutor runs on this device, so its models must be downloaded once.
        The browser keeps them afterwards; later conversations download nothing,
        even offline. Make sure the device has at least {formatSize(total)} of
        free disk space.
      </p>
      <ul className="mt-4 max-w-md">
        {props.downloads.map((item) => (
          <li
            key={item.label}
            className="flex justify-between gap-4 border-b border-line py-2"
          >
            <span>{item.label}</span>
            <span className="tabular-nums text-muted">
              {formatSize(item.megabytes)}
            </span>
          </li>
        ))}
      </ul>
      <p
        role={advice.urgent ? "alert" : undefined}
        className={`mt-4 max-w-2xl text-sm ${advice.urgent ? "font-semibold text-rust" : "text-muted"}`}
      >
        {advice.text}
      </p>
      <div className="mt-5 flex flex-wrap items-center gap-3">
        <button
          type="button"
          className="btn btn-primary"
          onClick={props.onAccept}
        >
          <Icon name="download" />
          Download {formatSize(total)}
        </button>
        <a
          href="#/"
          className="btn btn-quiet"
        >
          Not now
        </a>
      </div>
    </section>
  );
}

export { DownloadConsent };
export type { Download };
