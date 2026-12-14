import type { ReactElement, ReactNode } from "react";

import { Icon } from "./Icon.tsx";

/**
 * The label of a `<details>` with the `group` class, with a chevron that
 * stays centred on the label and turns when it opens.
 * @param props - Extra classes and the label.
 * @returns The summary.
 */
function DisclosureSummary(
  props: Readonly<{ className?: string; children: ReactNode }>,
): ReactElement {
  return (
    <summary
      className={`disclosure-label flex items-center gap-2 ${props.className ?? ""}`}
    >
      <span className="transition-transform group-open:rotate-90">
        <Icon
          name="chevron"
          size="sm"
        />
      </span>
      {props.children}
    </summary>
  );
}

export { DisclosureSummary };
