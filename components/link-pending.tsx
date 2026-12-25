"use client";

import { useLinkStatus } from "next/link";

/** Inside a link: it answers a tap at once. In a bar the marker moves there, in a list the name gets a line in the same colour. The look is in parts.css, bands.css and lists.css. */
export function LinkPending() {
  return useLinkStatus().pending ? <i data-waiting hidden /> : null;
}
