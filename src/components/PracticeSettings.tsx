import type { ReactElement } from "react";

import {
  ASR_OPTIONS,
  LLM_OPTIONS,
  VOICE_OPTION,
  formatSize,
} from "../lib/models.ts";
import type { Settings } from "../lib/schemas.ts";
import { DisclosureSummary } from "./DisclosureSummary.tsx";
import { Icon } from "./Icon.tsx";

/** What every model choice shows: its id, name, note, and download size. */
interface ModelChoice {
  id: string;
  label: string;
  note: string;
  downloadMb: number;
}

type SettingsProps = Readonly<{
  settings: Settings;
  onSettings: (settings: Settings) => void;
}>;

/**
 * The note and download size of the chosen model.
 * @param options - Every choice.
 * @param id - The chosen id.
 * @returns The note line.
 */
function choiceNote(options: readonly ModelChoice[], id: string): string {
  const chosen = options.find((option) => option.id === id);
  return chosen === undefined
    ? ""
    : `${chosen.note}, ${formatSize(chosen.downloadMb)}`;
}

/**
 * A labelled model picker with the chosen model's note and size.
 * @param props - Label, choices, the chosen id, and its setter.
 * @returns The picker.
 */
function ModelSelect(
  props: Readonly<{
    label: string;
    options: readonly ModelChoice[];
    value: string;
    onChange: (id: string) => void;
  }>,
): ReactElement {
  return (
    <label className="block">
      <span className="block font-semibold">{props.label}</span>
      <select
        className="select mt-2 w-full"
        value={props.value}
        onChange={(event) => props.onChange(event.target.value)}
      >
        {props.options.map((option) => (
          <option
            key={option.id}
            value={option.id}
          >
            {option.label}
          </option>
        ))}
      </select>
      <span className="mt-1 block text-[13px] text-muted">
        {choiceNote(props.options, props.value)}
      </span>
    </label>
  );
}

/**
 * The tutor's voice and whether replies are read aloud.
 * @param props - Settings and their setter.
 * @returns The voice controls.
 */
function VoiceSettings(props: SettingsProps): ReactElement {
  const { settings, onSettings } = props;
  return (
    <div className="mt-5 grid gap-5 sm:grid-cols-2">
      <label className="block">
        <span className="block font-semibold">Tutor's voice</span>
        <select
          className="select mt-2 w-full"
          value={settings.voice}
          onChange={(event) =>
            onSettings({
              ...settings,
              voice: event.target.value === "system" ? "system" : "natural",
            })
          }
        >
          <option value="natural">Thorsten (natural)</option>
          <option value="system">System voice</option>
        </select>
        <span className="mt-1 block text-[13px] text-muted">
          {settings.voice === "natural"
            ? `Neural German voice, ${formatSize(VOICE_OPTION.downloadMb)}`
            : "This device's built-in voice; no download, robotic"}
        </span>
      </label>
      <label className="flex min-h-11 items-center gap-3 self-center">
        <input
          type="checkbox"
          className="size-4 accent-accent"
          checked={settings.speakReplies}
          onChange={(event) =>
            onSettings({ ...settings, speakReplies: event.target.checked })
          }
        />
        Read every reply aloud automatically
      </label>
    </div>
  );
}

/**
 * Model and voice choices, folded away by default.
 * @param props - Settings and their setter.
 * @returns The settings disclosure.
 */
function PracticeSettings(props: SettingsProps): ReactElement {
  const { settings, onSettings } = props;
  return (
    <details className="group settings-disclosure">
      <DisclosureSummary>
        <span className="inline-flex items-center gap-2">
          <Icon name="settings" />
          Practice settings
        </span>
      </DisclosureSummary>
      <p className="mt-3 text-sm text-muted">
        Models download only after you confirm. Then they run from this
        browser’s cache.
      </p>
      <div className="mt-5 grid gap-5 sm:grid-cols-2">
        <ModelSelect
          label="Tutor model"
          options={LLM_OPTIONS}
          value={settings.llmModel}
          onChange={(llmModel) => onSettings({ ...settings, llmModel })}
        />
        <ModelSelect
          label="Speech recogniser"
          options={ASR_OPTIONS}
          value={settings.asrModel}
          onChange={(asrModel) => onSettings({ ...settings, asrModel })}
        />
      </div>
      <VoiceSettings
        settings={settings}
        onSettings={onSettings}
      />
    </details>
  );
}

export { PracticeSettings };
