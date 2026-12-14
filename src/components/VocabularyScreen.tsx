import { useEffect, useState } from "react";
import type { ReactElement } from "react";

import { deleteVocabulary, listVocabulary } from "../lib/db.ts";
import { CORRECTION_TYPES } from "../lib/schemas.ts";
import type { CorrectionType, VocabEntry } from "../lib/schemas.ts";
import { TYPE_LABEL, TypeChip } from "./CorrectionList.tsx";
import { Icon } from "./Icon.tsx";

type Filter = CorrectionType | "all";

const FILTERS: readonly Filter[] = ["all", ...CORRECTION_TYPES];

/**
 * Whether an entry passes a filter.
 * @param entry - The entry.
 * @param filter - The filter.
 * @returns True when it is shown.
 */
function matches(entry: VocabEntry, filter: Filter): boolean {
  return filter === "all" || entry.type === filter;
}

/**
 * The saved vocabulary, with a way to remove entries.
 * @returns The entries (null while loading) and a remover.
 */
function useVocabulary() {
  const [entries, setEntries] = useState<VocabEntry[] | null>(null);
  useEffect(() => {
    void listVocabulary().then(setEntries);
  }, []);
  const remove = async (id: string) => {
    await deleteVocabulary(id);
    setEntries(await listVocabulary());
  };
  return { entries, remove };
}

/**
 * Buttons that filter the list by kind, each with its count.
 * @param props - Entries, the current filter, and its setter.
 * @returns The filter buttons.
 */
function FilterChoices(props: {
  entries: readonly VocabEntry[];
  filter: Filter;
  onFilter: (next: Filter) => void;
}): ReactElement {
  return (
    <fieldset className="mt-8 flex flex-wrap gap-2">
      <legend className="sr-only">Filter by kind</legend>
      {FILTERS.map((type) => (
        <button
          key={type}
          type="button"
          className="topic-choice"
          aria-pressed={props.filter === type}
          onClick={() => props.onFilter(type)}
        >
          {type === "all" ? "Alle" : TYPE_LABEL[type]}
          <span className="tabular-nums">
            {props.entries.filter((entry) => matches(entry, type)).length}
          </span>
        </button>
      ))}
    </fieldset>
  );
}

/**
 * One saved correction.
 * @param props - The entry and its remover.
 * @returns The list item.
 */
function VocabularyItem(props: {
  entry: VocabEntry;
  onRemove: (id: string) => Promise<void>;
}): ReactElement {
  const { entry } = props;
  return (
    <li className="flex items-start gap-3 border-b border-line py-4">
      <div className="min-w-0 flex-1">
        <p className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
          <TypeChip type={entry.type} />
          <span className="text-lg">
            <span className="diff-removed">{entry.wrong}</span>
            {" → "}
            <span className="font-semibold text-accent">{entry.right}</span>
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
        onClick={() => void props.onRemove(entry.id)}
      >
        <Icon name="trash" />
      </button>
    </li>
  );
}

/**
 * Every correction collected across conversations, to review later.
 * @returns The vocabulary screen.
 */
function VocabularyScreen(): ReactElement {
  const { entries, remove } = useVocabulary();
  const [filter, setFilter] = useState<Filter>("all");
  const all = entries ?? [];
  const shown = all.filter((entry) => matches(entry, filter));

  return (
    <div className="py-10">
      <h1 className="text-title">Wortschatz</h1>
      <p className="mt-3 max-w-2xl text-lg text-muted">
        Your corrections, collected in one place. A few words to practise before
        your next conversation.
      </p>
      <FilterChoices
        entries={all}
        filter={filter}
        onFilter={setFilter}
      />
      {entries !== null && shown.length === 0 ? (
        <p className="mt-8 text-muted">
          Nothing here yet. Corrections appear as you talk with the tutor.
        </p>
      ) : (
        <ul className="mt-6">
          {shown.map((entry) => (
            <VocabularyItem
              key={entry.id}
              entry={entry}
              onRemove={remove}
            />
          ))}
        </ul>
      )}
    </div>
  );
}

export { VocabularyScreen };
