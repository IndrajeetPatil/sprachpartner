import { useState } from "react";
import type { KeyboardEvent, ReactElement } from "react";

import { MAX_MESSAGE_LENGTH, messageTextSchema } from "../lib/schemas.ts";
import { Icon } from "./Icon.tsx";
import { UpdateNotice } from "./UpdateNotice.tsx";
import type { useChat } from "./useChat.ts";
import type { ModelState } from "./useModels.ts";
import { useRecorder } from "./useRecorder.ts";

/** Scales microphone loudness to the meter's width. */
const LEVEL_GAIN = 6;
const PERCENT = 100;

type Chat = ReturnType<typeof useChat>;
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
 * @param speech - Whether the speech model has loaded.
 * @returns Its look.
 */
function idleLook(speech: ModelState): MicLook {
  return {
    tone: "btn-primary",
    label: "Sprechen · Speak",
    tip: speech.status === "ready" ? "Speak" : "Microphone unavailable",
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
    speech: ModelState;
  }>,
): boolean {
  return (
    props.disabled ||
    props.speech.status !== "ready" ||
    props.recorder.state !== "idle"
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
  if (props.recorder.state === "starting") {
    return (
      <div className="mb-2 flex items-center justify-between gap-2 text-sm text-muted">
        <output>
          Starting the microphone… Allow access if your browser asks.
        </output>
        <button
          type="button"
          className="btn min-h-9"
          onClick={props.recorder.cancel}
        >
          Cancel
        </button>
      </div>
    );
  }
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
    speech: ModelState;
  }>,
): ReactElement {
  const { recorder } = props;
  const recording = recorder.state === "recording";
  const look = recording ? RECORDING_LOOK : idleLook(props.speech);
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

/**
 * The last error with a retry button, and a stop button while replying.
 * @param props - Chat state.
 * @returns The controls.
 */
function ChatControls(
  props: Readonly<{
    chat: Chat;
    busy: boolean;
  }>,
): ReactElement {
  const { chat } = props;
  return (
    <>
      {chat.error === null ? null : (
        <div
          role="alert"
          className="mb-3 flex flex-wrap items-center gap-3 rounded-md border border-line bg-surface px-4 py-3 text-sm"
        >
          <p className="flex-1 text-rust">{chat.error}</p>
          <button
            type="button"
            className="btn min-h-9"
            disabled={props.busy}
            onClick={chat.retry}
          >
            Try again
          </button>
        </div>
      )}
      {chat.replying ? (
        <div className="mb-2 flex justify-end">
          <button
            type="button"
            className="btn btn-quiet min-h-9 text-sm"
            onClick={chat.stop}
          >
            {chat.queued ? "Cancel reply" : "Stop reply"}
          </button>
        </div>
      ) : null}
    </>
  );
}

function typedAnswerReady(
  disabled: boolean,
  state: Recorder["state"],
  trimmed: string,
) {
  return (
    !disabled &&
    state === "idle" &&
    messageTextSchema.safeParse(trimmed).success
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
    chat: Chat;
    updateBlocked: boolean;
    saveFailed: boolean;
    hint: string | null;
    speech: ModelState;
  }>,
): ReactElement {
  const [text, setText] = useState("");
  const recorder = useRecorder((heard) => props.chat.send(heard, "voice"));
  const trimmed = text.trim();
  const canSend = typedAnswerReady(props.disabled, recorder.state, trimmed);
  const submit = () => {
    if (canSend) {
      props.chat.send(trimmed, "typed");
      setText("");
    }
  };
  return (
    <div className="sticky bottom-0 border-t border-line bg-bg pt-3 pb-4">
      {props.saveFailed ? (
        <p
          role="alert"
          className="mb-2 text-sm text-rust"
        >
          Could not save your latest changes. Check browser storage before
          leaving.
        </p>
      ) : null}
      <ChatControls
        chat={props.chat}
        busy={recorder.state !== "idle"}
      />
      <UpdateNotice
        blocked={updateBusy(
          props.disabled,
          props.updateBlocked,
          recorder.state,
          text,
        )}
      />
      <output className="mb-2 block text-sm text-muted empty:hidden">
        {props.hint}
      </output>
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
          speech={props.speech}
        />
        <label
          className="sr-only"
          htmlFor="composer"
        >
          Antwort tippen · Type your answer
        </label>
        <textarea
          id="composer"
          className="input min-h-12 min-w-0 flex-1 resize-none py-2.5"
          rows={1}
          maxLength={MAX_MESSAGE_LENGTH}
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
          disabled={!canSend}
        >
          <Icon name="send" />
        </button>
      </form>
    </div>
  );
}

export { Composer };
