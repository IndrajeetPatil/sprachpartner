import { useCallback, useEffect, useState } from "react";

import { isTranscribing, transcribe } from "../lib/asr.ts";
import { Recorder } from "../lib/recorder.ts";
import { rms } from "../lib/resample.ts";
import { SILENCE_RMS } from "../lib/transcript.ts";
import { useLatest } from "./useLatest.ts";

type RecorderState = "idle" | "recording" | "transcribing";

/** How often the live transcript refreshes while speaking. */
const PREVIEW_MS = 1500;

interface UseRecorder {
  state: RecorderState;
  /** Live transcript while recording. */
  interim: string;
  level: number;
  error: string | null;
  start: () => void;
  finish: () => void;
}

/**
 * Transcribes the latest audio for the live preview, unless the recogniser
 * is busy or the learner is silent.
 * @param recorder - The recording.
 * @param onText - Receives the preview text.
 */
function preview(recorder: Recorder, onText: (text: string) => void): void {
  const audio = recorder.snapshot();
  if (isTranscribing() || rms(audio) < SILENCE_RMS) {
    return;
  }
  transcribe(audio)
    .then(onText)
    .catch(() => {});
}

/** The recording in progress and its live-preview timer. */
class Session {
  private recorder: Recorder | null = null;
  private timer: number | undefined;

  /**
   * Makes a recording the current one.
   * @param recorder - The recording.
   */
  begin(recorder: Recorder): void {
    this.recorder = recorder;
  }

  /**
   * Whether a recording is still the current one.
   * @param recorder - The recording.
   * @returns True when it is.
   */
  holds(recorder: Recorder): boolean {
    return this.recorder === recorder;
  }

  /**
   * Refreshes the live preview of a recording on an interval, while it is
   * still the current one.
   * @param recorder - The recording.
   * @param onText - Receives the preview text.
   */
  watch(recorder: Recorder, onText: (text: string) => void): void {
    this.timer = window.setInterval(() => {
      preview(recorder, (text) => {
        if (this.holds(recorder)) {
          onText(text);
        }
      });
    }, PREVIEW_MS);
  }

  /**
   * Stops the preview and forgets the current recording.
   * @returns The recording, if there was one.
   */
  end(): Recorder | null {
    clearInterval(this.timer);
    const recorder = this.recorder;
    this.recorder = null;
    return recorder;
  }
}

/**
 * Why the microphone could not start.
 * @param caught - The error from starting it.
 * @returns A message for the learner.
 */
function microphoneError(caught: unknown): string {
  return caught instanceof DOMException && caught.name === "NotAllowedError"
    ? "Microphone access was blocked. Allow it in the browser's site settings."
    : "Could not start the microphone.";
}

/**
 * Stops a recording and transcribes all of it.
 * @param recorder - The recording.
 * @returns The transcript.
 * @throws When nothing was heard or no words were recognised.
 */
async function finalTranscript(recorder: Recorder): Promise<string> {
  const audio = await recorder.stop();
  if (rms(audio) < SILENCE_RMS) {
    throw new Error("Nothing was heard. Check the microphone and try again.");
  }
  const text = await transcribe(audio);
  if (text === "") {
    throw new Error(
      "No words were recognised. Try again a little closer to the microphone.",
    );
  }
  return text;
}

/**
 * The recording session, stopped when the component unmounts.
 * @returns The session.
 */
function useSession(): Session {
  const [session] = useState(() => new Session());
  useEffect(
    () => () => {
      void session.end()?.stop();
    },
    [session],
  );
  return session;
}

/**
 * What the recorder shows.
 * @returns Each value with its setter.
 */
function useRecorderView() {
  const [state, setState] = useState<RecorderState>("idle");
  const [interim, setInterim] = useState("");
  const [level, setLevel] = useState(0);
  const [error, setError] = useState<string | null>(null);
  return {
    state,
    setState,
    interim,
    setInterim,
    level,
    setLevel,
    error,
    setError,
  };
}

/**
 * Records speech, shows a live transcript, and hands the final transcript on.
 * @param onTranscript - Called with the final text.
 * @returns Recorder state and controls.
 */
function useRecorder(onTranscript: (text: string) => void): UseRecorder {
  const view = useRecorderView();
  const { setState, setInterim, setLevel, setError } = view;
  const session = useSession();
  const onTranscriptRef = useLatest(onTranscript);

  const start = useCallback(() => {
    setError(null);
    setInterim("");
    const next = new Recorder();
    session.begin(next);
    void (async () => {
      try {
        await next.start(setLevel);
      } catch (caught: unknown) {
        session.end();
        setError(microphoneError(caught));
        return;
      }
      setState("recording");
      session.watch(next, setInterim);
    })();
  }, [session, setError, setInterim, setLevel, setState]);

  const finish = useCallback(() => {
    const current = session.end();
    if (current === null) {
      return;
    }
    setState("transcribing");
    setLevel(0);
    finalTranscript(current)
      .then((text) => onTranscriptRef.current(text))
      .catch((caught: unknown) => {
        setError(caught instanceof Error ? caught.message : String(caught));
      })
      .finally(() => {
        setState("idle");
        setInterim("");
      });
  }, [onTranscriptRef, session, setError, setInterim, setLevel, setState]);

  return {
    state: view.state,
    interim: view.interim,
    level: view.level,
    error: view.error,
    start,
    finish,
  };
}

export { useRecorder };
