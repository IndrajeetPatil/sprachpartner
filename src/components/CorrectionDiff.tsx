import { Fragment } from "react";
import type { ReactElement } from "react";

import { diffWords } from "../lib/diff.ts";
import type { Segment } from "../lib/diff.ts";
import type { Feedback } from "../lib/schemas.ts";

/**
 * One changed span: the learner's words struck through (or, when misheard,
 * wavy-underlined), then the correction.
 * @param props - The change.
 * @returns Inline markup.
 */
function Change(
  props: Readonly<{ segment: Extract<Segment, { kind: "change" }> }>,
): ReactElement {
  const { removed, added, type } = props.segment;
  const misheard = type === "pronunciation";
  return (
    <>
      {removed === "" ? null : (
        <del className={misheard ? "diff-misheard" : "diff-removed"}>
          <span className="sr-only">{misheard ? "misheard: " : "wrong: "}</span>
          {removed}
        </del>
      )}
      {removed !== "" && added !== "" ? " " : null}
      {added === "" ? null : (
        <ins className="diff-added">
          <span className="sr-only">correct: </span>
          {added}
        </ins>
      )}
    </>
  );
}

/**
 * The learner's sentence with corrections marked inline.
 * @param props - Original text and the model's feedback.
 * @returns The annotated sentence.
 */
function CorrectionDiff(
  props: Readonly<{ text: string; feedback: Feedback }>,
): ReactElement {
  const segments = diffWords(
    props.text,
    props.feedback.corrected,
    props.feedback.corrections,
  );
  return (
    <p className="text-lg leading-relaxed">
      {segments.map((segment, index) => (
        // Segments have no identity beyond their position in the sentence.
        // oxlint-disable-next-line react/no-array-index-key
        <Fragment key={index}>
          {index > 0 ? " " : null}
          {segment.kind === "same" ? (
            segment.text
          ) : (
            <Change segment={segment} />
          )}
        </Fragment>
      ))}
    </p>
  );
}

export { CorrectionDiff };
