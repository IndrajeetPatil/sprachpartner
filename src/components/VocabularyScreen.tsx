import { useEffect, useState } from "react";
import type { ReactElement } from "react";

import { deleteVocabulary, listVocabulary } from "../lib/db.ts";
import { CORRECTION_TYPES } from "../lib/schemas.ts";
import type { CorrectionType, VocabEntry } from "../lib/schemas.ts";
import { TYPE_LABEL, TypeChip } from "./CorrectionList.tsx";
import { Icon } from "./Icon.tsx";

/**
 * Every correction collected across conversations, to review later.
 * @returns The vocabulary screen.
 */
function VocabularyScreen(): ReactElement {
  const [entries, setEntries] = useState<VocabEntry[] | null>(null);
  const [filter, setFilter] = useState<CorrectionType | "all">("all");

  useEffect(() => {
    void listVocabulary().then(setEntries);
  }, []);

  const remove = async (id: string) => {
    await deleteVocabulary(id);
    setEntries(await listVocabulary());
  };

  const shown = (entries ?? []).filter(
    (entry) => filter === "all" || entry.type === filter,
  );
  const count = (type: CorrectionType | "all") =>
    (entries ?? []).filter((entry) => type === "all" || entry.type === type)
      .length;

  return (
    <div className="py-10">
      <h1 className="text-title">Wortschatz</h1>
      <p className="mt-3 max-w-2xl text-lg text-muted">
        Every correction from your conversations, newest first. Read the right
        form aloud a few times; the ones you keep getting wrong are the ones to
        practise.
      </p>
      <fieldset className="mt-8 flex flex-wrap gap-2">
        <legend className="sr-only">Filter by kind</legend>
        {(["all", ...CORRECTION_TYPES] as const).map((type) => (
          <button
            key={type}
            type="button"
            className="btn min-h-9 px-3 py-1 text-sm aria-pressed:border-accent aria-pressed:bg-accent aria-pressed:text-surface"
            aria-pressed={filter === type}
            onClick={() => setFilter(type)}
          >
            {type === "all" ? "Alle" : TYPE_LABEL[type]}
            <span className="tabular-nums">{count(type)}</span>
          </button>
        ))}
      </fieldset>
      {entries !== null && shown.length === 0 ? (
        <p className="mt-8 text-muted">
          Nothing here yet. Corrections appear as you talk with the tutor.
        </p>
      ) : (
        <ul className="mt-6">
          {shown.map((entry) => (
            <li
              key={entry.id}
              className="flex items-start gap-3 border-b border-line py-4"
            >
              <div className="min-w-0 flex-1">
                <p className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                  <TypeChip type={entry.type} />
                  <span className="text-lg">
                    <span className="diff-removed">{entry.wrong}</span>
                    {" → "}
                    <span className="font-semibold text-accent">
                      {entry.right}
                    </span>
                  </span>
                </p>
                <p className="mt-1 text-sm text-muted">{entry.explanation}</p>
                <p className="mt-1 font-serif italic">{entry.example}</p>
              </div>
              <button
                type="button"
                className="btn btn-quiet btn-icon"
                aria-label={`Remove ${entry.right}`}
                data-tip="Remove"
                onClick={() => void remove(entry.id)}
              >
                <Icon name="trash" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export { VocabularyScreen };
