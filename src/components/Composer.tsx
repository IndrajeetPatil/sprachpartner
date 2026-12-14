import { useState } from "react";
import type { KeyboardEvent, ReactElement } from "react";

import { Icon } from "./Icon.tsx";
import { UpdateNotice } from "./UpdateNotice.tsx";
import { useRecorder } from "./useRecorder.ts";

/** Scales microphone loudness to the meter's width. */
const LEVEL_GAIN = 6;
const PERCENT = 100;

type Recorder = ReturnType<typeof useRecorder>;

/** How the microphone button looks in each state. */
interface MicLook {
  tone: string;
  label: string;
  tip: string;
  icon: "stop" | "mic";
}

const RECORDING_LOOK: MicLook = {
  tone: "btn-recording",
  label: "Aufnahme beenden · Stop and send",
  tip: "Stop and send",
  icon: "stop",
};

/**
 * The microphone button while not recording.
 * @param speechReady - Whether the speech model has loaded.
 * @returns Its look.
 */
function idleLook(speechReady: boolean): MicLook {
  return {
    tone: "btn-primary",
    label: "Sprechen · Speak",
    tip: speechReady ? "Speak" : "Speech model loading",
    icon: "mic",
  };
}

/**
 * Whether the microphone cannot start a recording.
 * @param props - Recorder, whether input is accepted, and speech readiness.
 * @returns True when starting is blocked.
 */
function micBlocked(
  props: Readonly<{
    recorder: Recorder;
    disabled: boolean;
    speechReady: boolean;
  }>,
): boolean {
  return (
    props.disabled ||
    !props.speechReady ||
    props.recorder.state === "transcribing"
  );
}

/**
 * The live transcript line, if the recorder has something to show.
 * @param recorder - Recorder state.
 * @returns The line, or null when idle.
 */
function liveStatus(recorder: Recorder): string | null {
  if (recorder.state === "transcribing") {
    return "Wird erkannt… · Recognising…";
  }
  if (recorder.state !== "recording") {
    return null;
  }
  return recorder.interim === ""
    ? "Ich höre zu… · Listening…"
    : recorder.interim;
}

/**
 * Whether Enter, without Shift or an open input-method composition, sends.
 * @param event - Key event from the text area.
 * @returns True when the key sends the answer.
 */
function isSendKey(event: KeyboardEvent): boolean {
  return (
    event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing
  );
}

/**
 * What the recorder hears, with a loudness meter.
 * @param props - Recorder state.
 * @returns The panel, or null when idle.
 */
function LiveTranscript(props: Readonly<{ recorder: Recorder }>) {
  const status = liveStatus(props.recorder);
  if (status === null) {
    return null;
  }
  return (
    <div
      className="mb-2 rounded-md border border-line bg-surface px-3 py-2"
      aria-live="polite"
    >
      <p className="text-[13px] text-muted">Live-Transkript · What I hear</p>
      <p className="text-lg">{status}</p>
      <progress
        className="progress-bar mt-2"
        max={PERCENT}
        value={Math.min(PERCENT, props.recorder.level * LEVEL_GAIN * PERCENT)}
        aria-label="Microphone level"
      />
    </div>
  );
}

/**
 * Starts recording, or stops and sends.
 * @param props - Recorder, whether input is accepted, and speech readiness.
 * @returns The button.
 */
function MicButton(
  props: Readonly<{
    recorder: Recorder;
    disabled: boolean;
    speechReady: boolean;
  }>,
): ReactElement {
  const { recorder } = props;
  const recording = recorder.state === "recording";
  const look = recording ? RECORDING_LOOK : idleLook(props.speechReady);
  return (
    <button
      type="button"
      className={`btn btn-icon size-12 shrink-0 ${look.tone}`}
      aria-label={look.label}
      data-tip={look.tip}
      disabled={!recording && micBlocked(props)}
      onClick={recording ? recorder.finish : recorder.start}
    >
      <Icon
        name={look.icon}
        size="xl"
      />
    </button>
  );
}

function updateBusy(
  disabled: boolean,
  busy: boolean,
  state: string,
  text: string,
): boolean {
  return disabled || busy || state !== "idle" || text !== "";
}

/**
 * The learner's input: speak with the microphone or type.
 * @param props - Whether input is accepted, whether speech is ready, and the send handler.
 * @returns The composer.
 */
function Composer(
  props: Readonly<{
    disabled: boolean;
    updateBlocked: boolean;
    speechReady: boolean;
    onSend: (text: string, source: "voice" | "typed") => void;
  }>,
): ReactElement {
  const [text, setText] = useState("");
  const recorder = useRecorder((heard) => props.onSend(heard, "voice"));
  const trimmed = text.trim();
  const submit = () => {
    if (trimmed !== "" && !props.disabled) {
      props.onSend(trimmed, "typed");
      setText("");
    }
  };
  return (
    <div className="sticky bottom-0 border-t border-line bg-bg pt-3 pb-4">
      <UpdateNotice
        blocked={updateBusy(
          props.disabled,
          props.updateBlocked,
          recorder.state,
          text,
        )}
      />
      <LiveTranscript recorder={recorder} />
      {recorder.error === null ? null : (
        <p
          role="alert"
          className="mb-2 rounded-md border border-line bg-surface px-3 py-2 text-sm text-rust"
        >
          {recorder.error}
        </p>
      )}
      <form
        className="flex items-end gap-2"
        onSubmit={(event) => {
          event.preventDefault();
          submit();
        }}
      >
        <MicButton
          recorder={recorder}
          disabled={props.disabled}
          speechReady={props.speechReady}
        />
        <label
          className="sr-only"
          htmlFor="composer"
        >
          Antwort tippen · Type your answer
        </label>
        <textarea
          id="composer"
          className="input min-h-12 flex-1 resize-none py-2.5"
          rows={1}
          placeholder="Deine Antwort…"
          value={text}
          disabled={recorder.state === "recording"}
          onChange={(event) => setText(event.target.value)}
          onKeyDown={(event) => {
            if (isSendKey(event)) {
              event.preventDefault();
              submit();
            }
          }}
        />
        <button
          type="submit"
          className="btn btn-icon size-12 shrink-0"
          aria-label="Senden · Send"
          data-tip="Send"
          disabled={props.disabled || trimmed === ""}
        >
          <Icon name="send" />
        </button>
      </form>
    </div>
  );
}

export { Composer };
