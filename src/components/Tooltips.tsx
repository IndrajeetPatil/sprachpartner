import { useEffect, useLayoutEffect, useRef, useState } from "react";
import type { ReactElement } from "react";
import { createPortal } from "react-dom";

/**
 * Whether the pointer is over a control with a hint, or over the hint.
 * @param element - The element under the pointer.
 * @param control - Its nearest control with a hint, if any.
 * @param dismissed - A control whose hint a click closed.
 * @returns True when the hint should show or stay.
 */
function isTipArea(
  element: Element,
  control: HTMLElement | null,
  dismissed: HTMLElement | null,
): boolean {
  return control === null
    ? element.closest('[role="tooltip"]') !== null
    : control !== dismissed;
}

/**
 * Related target of a pointer event, if the event is a pointer event.
 * @param event - The DOM event.
 * @returns The related target, or null.
 */
function pointerRelatedTarget(event: Event): EventTarget | null {
  return event instanceof PointerEvent ? event.relatedTarget : null;
}

/**
 * Whether the pointer left for another hinted control or the hint itself.
 * @param event - The pointer-out event.
 * @returns True when the hint should stay.
 */
function staysOnTip(event: Event): boolean {
  const next = pointerRelatedTarget(event);
  return (
    next instanceof Element &&
    next.closest('[data-tip], [role="tooltip"]') !== null
  );
}

/**
 * The hinted control a pointer click landed on. Keyboard clicks report no
 * click count and dismiss nothing beyond the open hint.
 * @param event - The click event.
 * @returns The control, or null.
 */
function clickedControl(event: Event): HTMLElement | null {
  const element = event.target;
  return event instanceof MouseEvent &&
    event.detail > 0 &&
    element instanceof Element
    ? element.closest<HTMLElement>("[data-tip]")
    : null;
}

/**
 * A dismissed control, until the pointer moves out of it.
 * @param event - The pointer-out event.
 * @param dismissed - A control whose hint a click closed.
 * @returns The control while the pointer stays within it, otherwise null.
 */
function stillDismissed(
  event: Event,
  dismissed: HTMLElement | null,
): HTMLElement | null {
  const next = pointerRelatedTarget(event);
  return next instanceof Node && dismissed?.contains(next) === true
    ? dismissed
    : null;
}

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
    // A clicked control's hint stays closed until the pointer leaves it, even
    // when the click swaps the content under the pointer.
    let dismissed: HTMLElement | null = null;
    const cancelHide = () => clearTimeout(timer);
    const hide = () => {
      cancelHide();
      focused = null;
      hovered = null;
      setTarget(null);
    };
    const focus = (control: HTMLElement | null) => {
      focused = control;
      cancelHide();
      setTarget(focused ?? hovered);
    };
    const hover = (control: HTMLElement | null) => {
      cancelHide();
      hovered = control ?? hovered;
      setTarget(hovered ?? focused);
    };
    const show = (event: Event) => {
      const element = event.target;
      if (!(element instanceof Element)) return;
      const control = element.closest<HTMLElement>("[data-tip]");
      if (event.type === "focusin") {
        focus(control);
      } else if (isTipArea(element, control, dismissed)) {
        hover(control);
      }
    };
    const leave = (event: Event) => {
      if (event.type === "focusout") {
        focused = null;
        setTarget(hovered);
        return;
      }
      dismissed = stillDismissed(event, dismissed);
      if (staysOnTip(event)) return;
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
    const dismiss = (event: MouseEvent) => {
      hide();
      dismissed = clickedControl(event);
    };
    document.addEventListener("pointerover", show);
    document.addEventListener("focusin", show);
    document.addEventListener("pointerout", leave);
    document.addEventListener("focusout", leave);
    document.addEventListener("keydown", escape);
    document.addEventListener("click", dismiss);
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
      document.removeEventListener("click", dismiss);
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
