import type { ReactElement } from "react";

import type { Message } from "../lib/schemas.ts";
import { speak } from "../lib/speech.ts";
import { Icon } from "./Icon.tsx";

/**
 * A tutor message with read-aloud and translation controls.
 * @param props - Message, whether a translation is possible now, handler.
 * @returns The message row.
 */
function TutorMessage(
  props: Readonly<{
    message: Message;
    canTranslate: boolean;
    /** Translation streaming in; undefined when none is running. */
    translating: string | undefined;
    canSpeak: boolean;
    naturalVoice: boolean;
    onTranslate: (id: string) => void;
  }>,
): ReactElement {
  const { message } = props;
  return (
    <li className="w-full max-w-[85%]">
      <p className="font-serif text-xl leading-relaxed">{message.text}</p>
      {message.translation === undefined &&
      props.translating === undefined ? null : (
        <p
          lang="en"
          className="mt-1 italic text-muted"
          aria-live="polite"
          aria-busy={props.translating !== undefined}
        >
          {message.translation ??
            (props.translating === ""
              ? "Übersetze… · Translating…"
              : props.translating)}
        </p>
      )}
      <div className="mt-1 flex gap-1">
        {props.canSpeak ? (
          <button
            type="button"
            className="btn btn-quiet btn-icon min-h-9 size-9"
            aria-label="Vorlesen · Read aloud"
            data-tip="Read aloud"
            onClick={() => {
              void speak(message.text, props.naturalVoice).catch(() => {});
            }}
          >
            <Icon name="speaker" />
          </button>
        ) : null}
        {message.translation === undefined &&
        props.translating === undefined ? (
          <button
            type="button"
            className="btn btn-quiet btn-icon min-h-9 size-9"
            aria-label="Übersetzen · Translate to English"
            data-tip="Translate"
            disabled={!props.canTranslate}
            onClick={() => props.onTranslate(message.id)}
          >
            <Icon name="translate" />
          </button>
        ) : null}
      </div>
    </li>
  );
}

export { TutorMessage };
