import { useEffect, useRef } from "react";
import type { RefObject } from "react";

/**
 * A ref that always holds the latest value, for callbacks that must not
 * re-create when it changes.
 * @param value - The value.
 * @returns The ref.
 */
function useLatest<T>(value: T): RefObject<T> {
  const ref = useRef(value);
  useEffect(() => {
    ref.current = value;
  });
  return ref;
}

export { useLatest };
