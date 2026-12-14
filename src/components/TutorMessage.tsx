import type { ReactElement } from "react";

import type { Message } from "../lib/schemas.ts";
import { speak } from "../lib/speech.ts";
import { Icon } from "./Icon.tsx";

/**
 * Whether the message has neither a translation nor one under way.
 * @param message - The tutor's message.
 * @param translating - Translation streaming in, if any.
 * @returns True when a translation can be requested.
 */
function isUntranslated(
  message: Message,
  translating: string | undefined,
): boolean {
  return message.translation === undefined && translating === undefined;
}

/**
 * The English line under a tutor message.
 * @param message - The tutor's message.
 * @param translating - Translation streaming in, if any.
 * @returns The text, or null when there is none.
 */
function translationText(
  message: Message,
  translating: string | undefined,
): string | null {
  if (message.translation !== undefined) {
    return message.translation;
  }
  if (translating === undefined) {
    return null;
  }
  return translating === "" ? "Übersetze… · Translating…" : translating;
}

/**
 * The translation, once requested.
 * @param props - The message and any translation streaming in.
 * @returns The line, or null.
 */
function Translation(
  props: Readonly<{ message: Message; translating: string | undefined }>,
): ReactElement | null {
  const text = translationText(props.message, props.translating);
  if (text === null) {
    return null;
  }
  return (
    <p
      lang="en"
      className="mt-1 italic text-muted"
      aria-live="polite"
      aria-busy={props.translating !== undefined}
    >
      {text}
    </p>
  );
}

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
      <Translation
        message={message}
        translating={props.translating}
      />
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
        {isUntranslated(message, props.translating) ? (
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
