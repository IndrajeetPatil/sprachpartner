import type { ReactElement } from "react";

import type { Correction, CorrectionType } from "../lib/schemas.ts";

const TYPE_LABEL: Record<CorrectionType, string> = {
  grammar: "Grammatik",
  vocabulary: "Wortschatz",
  pronunciation: "Aussprache",
  spelling: "Rechtschreibung",
  "word-order": "Wortstellung",
};

/** State hues per DESIGN.md: errors rust, mishearing ochre, wording slate. */
const TYPE_CHIP: Record<CorrectionType, string> = {
  grammar: "chip chip-rust",
  vocabulary: "chip chip-slate",
  pronunciation: "chip chip-ochre",
  spelling: "chip chip-plum",
  "word-order": "chip chip-rust",
};

/**
 * Chip naming a correction's kind.
 * @param props - Correction type.
 * @returns The chip.
 */
function TypeChip(props: Readonly<{ type: CorrectionType }>): ReactElement {
  return (
    <span className={TYPE_CHIP[props.type]}>{TYPE_LABEL[props.type]}</span>
  );
}

/**
 * The model's corrections with short English explanations.
 * @param props - Corrections.
 * @returns A list.
 */
function CorrectionList(
  props: Readonly<{ corrections: readonly Correction[] }>,
): ReactElement {
  return (
    <ul className="mt-3 space-y-2 border-t border-line pt-3 text-sm">
      {props.corrections.map((correction) => (
        <li
          key={`${correction.wrong}→${correction.right}`}
          className="flex flex-wrap items-baseline gap-x-2 gap-y-1"
        >
          <TypeChip type={correction.type} />
          <span>
            <span className="diff-removed">{correction.wrong}</span>
            {" → "}
            <span className="font-semibold text-accent">
              {correction.right}
            </span>
          </span>
          <span className="w-full text-muted">{correction.explanation}</span>
        </li>
      ))}
    </ul>
  );
}

export { CorrectionList, TypeChip, TYPE_LABEL };
