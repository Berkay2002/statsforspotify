import { flushSync } from "react-dom";

/** For a press that takes its own button away: the keyboard goes on at the first of `selector`, or else in the page, and not at the top of the document. */
export function changeAndFocus(change: () => void, selector?: string) {
  flushSync(change);
  const place = selector ? document.querySelector<HTMLElement>(selector) : null;
  place?.focus();
  if (!place || document.activeElement !== place) document.getElementById("main")?.focus({ preventScroll: true }); // it can be hidden
}
