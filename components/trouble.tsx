"use client";

import { useRouter } from "next/navigation";
import { startTransition, useEffect } from "react";
import { PageHeading } from "@/components/page-heading";
import { Notice } from "@/components/ui/notice";
import { spotifyMessageFromDigest } from "@/lib/spotify/errors";

/** A page that could not be shown, for error.tsx. The words are ours; what the machine says goes to the console. */
export function Trouble({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  const router = useRouter();
  useEffect(() => { console.error(error); }, [error]);
  // Without the refresh the same failed answer from the server would be shown again
  const retry = () => startTransition(() => { router.refresh(); reset(); });
  return (
    <div className="bleed">
      <PageHeading title="This page didn’t open" />
      <Notice action={<button type="button" className="band-button band-button-start" onClick={retry}>Try again</button>}>{spotifyMessageFromDigest(error.digest) ?? "Nothing you have saved is lost. Try again, or come back in a minute."}</Notice>
    </div>
  );
}
