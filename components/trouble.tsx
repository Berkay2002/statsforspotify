"use client";

import { PageHeading } from "@/components/page-heading";
import { Notice } from "@/components/ui/notice";

/** A page that could not be shown. `message` is ours; what the machine says goes to the console, not here. */
export function Trouble({ message, retry }: { message?: string | null; retry: () => void }) {
  return (
    <div className="bleed">
      <PageHeading title="This page didn’t open" />
      <Notice action={<button type="button" className="band-button band-button-start" onClick={retry}>Try again</button>}>{message ?? "Nothing you have saved is lost. Try again, or come back in a minute."}</Notice>
    </div>
  );
}
