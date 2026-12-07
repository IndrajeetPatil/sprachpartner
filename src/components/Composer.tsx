import { useState } from "react";
import type { ReactElement } from "react";

import { Icon } from "./Icon.tsx";
import { useRecorder } from "./useRecorder.ts";

/** Scales microphone loudness to the meter's width. */
const LEVEL_GAIN = 6;
const PERCENT = 100;

/**
 * The learner's input: speak with the microphone or type.
 * @param props - Whether input is accepted, whether speech is ready, and the send handler.
 * @returns The composer.
 */
function Composer(
  props: Readonly<{
    disabled: boolean;
    speechReady: boolean;
    onSend: (text: string, source: "voice" | "typed") => void;
  }>,
): ReactElement {
  const [text, setText] = useState("");
  const recorder = useRecorder((heard) => props.onSend(heard, "voice"));
  const recording = recorder.state === "recording";
  const submit = () => {
    const trimmed = text.trim();
    if (trimmed !== "" && !props.disabled) {
      props.onSend(trimmed, "typed");
      setText("");
    }
  };
  const status =
    recorder.state === "transcribing"
      ? "Wird erkannt… · Recognising…"
      : recording
        ? recorder.interim === ""
          ? "Ich höre zu… · Listening…"
          : recorder.interim
        : null;
  return (
    <div className="sticky bottom-0 border-t border-line bg-bg pt-3 pb-4">
      {status === null ? null : (
        <div
          className="mb-2 rounded-md border border-line bg-surface px-3 py-2"
          aria-live="polite"
        >
          <p className="text-[13px] text-muted">
            Live-Transkript · What I hear
          </p>
          <p className="text-lg">{status}</p>
          <progress
            className="progress-bar mt-2"
            max={PERCENT}
            value={Math.min(PERCENT, recorder.level * LEVEL_GAIN * PERCENT)}
            aria-label="Microphone level"
          />
        </div>
      )}
      {recorder.error === null ? null : (
        <p
          role="alert"
          className="mb-2 rounded-md border border-rust/40 bg-surface px-3 py-2 text-sm text-rust"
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
        <button
          type="button"
          className={`btn btn-icon size-12 shrink-0 ${recording ? "btn-recording" : "btn-primary"}`}
          aria-label={
            recording ? "Aufnahme beenden · Stop and send" : "Sprechen · Speak"
          }
          data-tip={
            recording
              ? "Stop and send"
              : props.speechReady
                ? "Speak"
                : "Speech model loading"
          }
          disabled={
            !recording &&
            (props.disabled ||
              !props.speechReady ||
              recorder.state === "transcribing")
          }
          onClick={recording ? recorder.finish : recorder.start}
        >
          <Icon
            name={recording ? "stop" : "mic"}
            size="xl"
          />
        </button>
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
          placeholder="Sprich oder tippe auf Deutsch…"
          value={text}
          disabled={recording}
          onChange={(event) => setText(event.target.value)}
          onKeyDown={(event) => {
            if (
              event.key === "Enter" &&
              !event.shiftKey &&
              !event.nativeEvent.isComposing
            ) {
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
          disabled={props.disabled || text.trim() === ""}
        >
          <Icon name="send" />
        </button>
      </form>
    </div>
  );
}

export { Composer };
