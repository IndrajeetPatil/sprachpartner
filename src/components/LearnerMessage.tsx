import type { ReactElement } from "react";

import { diffWords, hasChanges } from "../lib/diff.ts";
import type { Message } from "../lib/schemas.ts";
import { CorrectionDiff } from "./CorrectionDiff.tsx";
import { CorrectionList } from "./CorrectionList.tsx";
import { Icon } from "./Icon.tsx";

/**
 * What the learner said, with corrections once checked.
 * @param props - The message and whether it is being checked now.
 * @returns The message row.
 */
function LearnerMessage(
  props: Readonly<{ message: Message; checking: boolean }>,
): ReactElement {
  const { message, checking } = props;
  const feedback = message.feedback;
  const changed =
    feedback !== undefined &&
    (feedback.corrections.length > 0 ||
      hasChanges(diffWords(message.text, feedback.corrected)));
  return (
    <li className="ml-auto w-full max-w-[85%] rounded-lg border border-line bg-bg-alt px-4 py-3">
      <p className="mb-1 flex items-center gap-2 text-[13px] text-muted">
        {message.source === "voice" ? (
          <>
            <Icon
              name="mic"
              size="sm"
            />
            Gehört · Heard
          </>
        ) : (
          "Du · You"
        )}
        {feedback !== undefined && !changed ? (
          <span className="chip chip-accent ml-auto">
            <Icon
              name="check"
              size="sm"
            />
            Richtig
          </span>
        ) : null}
        {message.unchecked === true ? (
          <span className="ml-auto">
            Nicht geprüft · Could not check this sentence
          </span>
        ) : null}
        {checking ? (
          <span className="ml-auto">Wird geprüft… · Checking…</span>
        ) : null}
      </p>
      {feedback === undefined ? (
        <p className="text-lg leading-relaxed">{message.text}</p>
      ) : (
        <CorrectionDiff
          text={message.text}
          feedback={feedback}
        />
      )}
      {feedback !== undefined && feedback.corrections.length > 0 ? (
        <CorrectionList corrections={feedback.corrections} />
      ) : null}
    </li>
  );
}

export { LearnerMessage };
