import type { ReactElement } from "react";

import { diffWords, hasChanges } from "../lib/diff.ts";
import type { Feedback, Message } from "../lib/schemas.ts";
import { CorrectionDiff } from "./CorrectionDiff.tsx";
import { CorrectionList } from "./CorrectionList.tsx";
import { Icon } from "./Icon.tsx";
import type { Phase } from "./useChat.ts";

/**
 * Whether the check found anything to correct.
 * @param text - What the learner said.
 * @param feedback - The check's result.
 * @returns True when a word changed or a correction was listed.
 */
function feedbackChanged(text: string, feedback: Feedback): boolean {
  return (
    feedback.corrections.length > 0 ||
    hasChanges(diffWords(text, feedback.corrected))
  );
}

/**
 * Whether the message was checked and found correct.
 * @param message - The learner's message.
 * @returns True when checked with nothing to correct.
 */
function isCorrect(message: Message): boolean {
  return (
    message.feedback !== undefined &&
    !feedbackChanged(message.text, message.feedback)
  );
}

/**
 * Whether the message was spoken or typed.
 * @param props - The message source.
 * @returns The label.
 */
function SourceLabel(
  props: Readonly<{ source: Message["source"] }>,
): ReactElement {
  if (props.source !== "voice") {
    return <>Du · You</>;
  }
  return (
    <>
      <Icon
        name="mic"
        size="sm"
      />
      Gehört · Heard
    </>
  );
}

interface LearnerProps {
  message: Message;
  checking: Phase | undefined;
  canCheck: boolean;
  onCheck: (message: Message) => void;
}

const FAILURE_TEXT = {
  timeout: "Check timed out",
  format: "Unusable model response",
  error: "Model error",
};

function failureText(reason: Message["checkFailure"]): string {
  return reason === undefined ? "Not checked" : FAILURE_TEXT[reason];
}

const CHECK_STATUS = {
  queued: "Check queued",
  running: "Wird geprüft… · Checking…",
};

function MessageStatus(props: Readonly<LearnerProps>): ReactElement | null {
  const { message, checking } = props;
  if (checking !== undefined) {
    return <output className="ml-auto">{CHECK_STATUS[checking]}</output>;
  }
  if (isCorrect(message)) {
    return (
      <span className="chip chip-accent ml-auto">
        <Icon
          name="check"
          size="sm"
        />
        Richtig
      </span>
    );
  }
  if (message.unchecked !== true) {
    return null;
  }
  return (
    <span className="ml-auto inline-flex flex-wrap items-center gap-x-2">
      <span>Nicht geprüft · {failureText(message.checkFailure)}</span>
      <button
        type="button"
        className="link min-h-9 disabled:opacity-50"
        disabled={!props.canCheck}
        onClick={() => props.onCheck(message)}
      >
        Check again
      </button>
    </span>
  );
}

/**
 * The sentence, marked up with corrections once checked.
 * @param props - The message.
 * @returns The sentence and its corrections.
 */
function MessageBody(props: Readonly<{ message: Message }>): ReactElement {
  const { text, feedback } = props.message;
  if (feedback === undefined) {
    return <p className="text-lg leading-relaxed">{text}</p>;
  }
  return (
    <>
      <CorrectionDiff
        text={text}
        feedback={feedback}
      />
      {feedback.corrections.length > 0 ? (
        <CorrectionList corrections={feedback.corrections} />
      ) : null}
    </>
  );
}

/**
 * What the learner said, with corrections once checked.
 * @param props - The message and whether it is being checked now.
 * @returns The message row.
 */
function LearnerMessage(props: Readonly<LearnerProps>): ReactElement {
  return (
    <li className="ml-auto w-full max-w-[85%] rounded-lg border border-line bg-bg-alt px-4 py-3">
      <p className="mb-1 flex flex-wrap items-center gap-2 text-[13px] text-muted">
        <SourceLabel source={props.message.source} />
        <MessageStatus {...props} />
      </p>
      <MessageBody message={props.message} />
    </li>
  );
}

export { LearnerMessage };
