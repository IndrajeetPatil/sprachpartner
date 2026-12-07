import { useCallback, useEffect, useRef, useState } from "react";

import { isTranscribing, transcribe } from "../lib/asr.ts";
import { Recorder } from "../lib/recorder.ts";
import { rms } from "../lib/resample.ts";
import { SILENCE_RMS } from "../lib/transcript.ts";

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
 * Records speech, shows a live transcript, and hands the final transcript on.
 * @param onTranscript - Called with the final text.
 * @returns Recorder state and controls.
 */
function useRecorder(onTranscript: (text: string) => void): UseRecorder {
  const [state, setState] = useState<RecorderState>("idle");
  const [interim, setInterim] = useState("");
  const [level, setLevel] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const recorder = useRef<Recorder | null>(null);
  const timer = useRef<number | undefined>(undefined);
  const onTranscriptRef = useRef(onTranscript);
  useEffect(() => {
    onTranscriptRef.current = onTranscript;
  });

  useEffect(
    () => () => {
      clearInterval(timer.current);
      void recorder.current?.stop();
    },
    [],
  );

  const start = useCallback(() => {
    setError(null);
    setInterim("");
    const next = new Recorder();
    recorder.current = next;
    next
      .start(setLevel)
      .then(() => {
        setState("recording");
        timer.current = window.setInterval(() => {
          const audio = next.snapshot();
          if (isTranscribing() || rms(audio) < SILENCE_RMS) {
            return;
          }
          transcribe(audio)
            .then((text) => {
              if (recorder.current === next) {
                setInterim(text);
              }
            })
            .catch(() => {});
        }, PREVIEW_MS);
      })
      .catch((caught: unknown) => {
        recorder.current = null;
        setError(
          caught instanceof DOMException && caught.name === "NotAllowedError"
            ? "Microphone access was blocked. Allow it in the browser's site settings."
            : "Could not start the microphone.",
        );
      });
  }, []);

  const finish = useCallback(() => {
    const current = recorder.current;
    if (current === null) {
      return;
    }
    clearInterval(timer.current);
    recorder.current = null;
    setState("transcribing");
    setLevel(0);
    const run = async () => {
      const audio = await current.stop();
      if (rms(audio) < SILENCE_RMS) {
        throw new Error(
          "Nothing was heard. Check the microphone and try again.",
        );
      }
      const text = await transcribe(audio);
      if (text === "") {
        throw new Error(
          "No words were recognised. Try again a little closer to the microphone.",
        );
      }
      onTranscriptRef.current(text);
    };
    run()
      .catch((caught: unknown) => {
        setError(caught instanceof Error ? caught.message : String(caught));
      })
      .finally(() => {
        setState("idle");
        setInterim("");
      });
  }, []);

  return { state, interim, level, error, start, finish };
}

export { useRecorder };
export type { RecorderState };
