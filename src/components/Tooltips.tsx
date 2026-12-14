import { useEffect, useLayoutEffect, useRef, useState } from "react";
import type { ReactElement } from "react";
import { createPortal } from "react-dom";

/**
 * Shared hints for data-tip controls, measured within the viewport.
 * @returns The active tooltip, outside the page's clipping containers.
 */
function Tooltips(): ReactElement | null {
  const [target, setTarget] = useState<HTMLElement | null>(null);
  const tip = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    let focused: HTMLElement | null = null;
    let hovered: HTMLElement | null = null;
    const cancelHide = () => clearTimeout(timer);
    const hide = () => {
      cancelHide();
      focused = null;
      hovered = null;
      setTarget(null);
    };
    const show = (event: Event) => {
      const element = event.target;
      if (!(element instanceof Element)) return;
      const control = element.closest<HTMLElement>("[data-tip]");
      if (event.type === "focusin") {
        focused = control;
        cancelHide();
        setTarget(focused ?? hovered);
      } else if (
        control !== null ||
        element.closest('[role="tooltip"]') !== null
      ) {
        cancelHide();
        hovered = control ?? hovered;
        setTarget(hovered ?? focused);
      }
    };
    const leave = (event: Event) => {
      if (event.type === "focusout") {
        focused = null;
        setTarget(hovered);
        return;
      }
      const next = event instanceof PointerEvent ? event.relatedTarget : null;
      if (
        next instanceof Element &&
        next.closest('[data-tip], [role="tooltip"]') !== null
      )
        return;
      cancelHide();
      // Allow the pointer to cross the small gap into the tooltip.
      timer = setTimeout(() => {
        hovered = null;
        setTarget(focused);
      }, 150);
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key === "Escape") hide();
    };
    document.addEventListener("pointerover", show);
    document.addEventListener("focusin", show);
    document.addEventListener("pointerout", leave);
    document.addEventListener("focusout", leave);
    document.addEventListener("keydown", escape);
    document.addEventListener("click", hide);
    // Scrolling or resizing invalidates the measured anchor position.
    document.addEventListener("scroll", hide, true);
    window.addEventListener("resize", hide);
    window.addEventListener("blur", hide);
    return () => {
      cancelHide();
      document.removeEventListener("pointerover", show);
      document.removeEventListener("focusin", show);
      document.removeEventListener("pointerout", leave);
      document.removeEventListener("focusout", leave);
      document.removeEventListener("keydown", escape);
      document.removeEventListener("click", hide);
      document.removeEventListener("scroll", hide, true);
      window.removeEventListener("resize", hide);
      window.removeEventListener("blur", hide);
    };
  }, []);

  useLayoutEffect(() => {
    const bubble = tip.current;
    if (target === null || bubble === null) return undefined;
    const anchor = target.getBoundingClientRect();
    const { width, height } = bubble.getBoundingClientRect();
    const margin = 8;
    const top = anchor.top - height - margin;
    bubble.style.left = `${Math.max(margin, Math.min(anchor.left + (anchor.width - width) / 2, document.documentElement.clientWidth - width - margin))}px`;
    bubble.style.top = `${Math.max(margin, Math.min(top >= margin ? top : anchor.bottom + margin, window.innerHeight - height - margin))}px`;
    const previous = target.getAttribute("aria-describedby");
    target.setAttribute(
      "aria-describedby",
      [previous, "control-tooltip"].filter(Boolean).join(" "),
    );
    return () => {
      if (previous === null) target.removeAttribute("aria-describedby");
      else target.setAttribute("aria-describedby", previous);
    };
  }, [target]);

  return target === null
    ? null
    : createPortal(
        <div
          id="control-tooltip"
          role="tooltip"
          className="tooltip"
          ref={tip}
        >
          {target.dataset["tip"]}
        </div>,
        document.body,
      );
}

export { Tooltips };
