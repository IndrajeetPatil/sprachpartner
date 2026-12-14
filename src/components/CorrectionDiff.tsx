import { Fragment } from "react";
import type { ReactElement } from "react";

import { diffWords } from "../lib/diff.ts";
import type { Segment } from "../lib/diff.ts";
import type { Feedback } from "../lib/schemas.ts";

/**
 * The learner's words: struck through, or wavy-underlined when misheard.
 * @param props - The removed words and whether they were misheard.
 * @returns Inline markup, or null when nothing was removed.
 */
function Removed(
  props: Readonly<{ text: string; misheard: boolean }>,
): ReactElement | null {
  if (props.text === "") {
    return null;
  }
  return (
    <del className={props.misheard ? "diff-misheard" : "diff-removed"}>
      <span className="sr-only">
        {props.misheard ? "misheard: " : "wrong: "}
      </span>
      {props.text}
    </del>
  );
}

/**
 * The correction's words.
 * @param props - The added words.
 * @returns Inline markup, or null when nothing was added.
 */
function Added(props: Readonly<{ text: string }>): ReactElement | null {
  if (props.text === "") {
    return null;
  }
  return (
    <ins className="diff-added">
      <span className="sr-only">correct: </span>
      {props.text}
    </ins>
  );
}

/**
 * One changed span: the learner's words, then the correction.
 * @param props - The change.
 * @returns Inline markup.
 */
function Change(
  props: Readonly<{ segment: Extract<Segment, { kind: "change" }> }>,
): ReactElement {
  const { removed, added, type } = props.segment;
  return (
    <>
      <Removed
        text={removed}
        misheard={type === "pronunciation"}
      />
      {removed !== "" && added !== "" ? " " : null}
      <Added text={added} />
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
