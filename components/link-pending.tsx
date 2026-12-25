"use client";

import { useLinkStatus } from "next/link";

/** Inside a link in a bar: the marker moves there at once, and the old page steps back until the new one is here. The look is in parts.css. */
export function LinkPending() {
  return useLinkStatus().pending ? <i data-waiting hidden /> : null;
}
