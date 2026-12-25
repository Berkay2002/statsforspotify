"use client";

import { useEffect } from "react";
import { Trouble } from "@/components/trouble";
import { spotifyMessageFromDigest } from "@/lib/spotify/errors";

export default function ErrorPage({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => { console.error(error); }, [error]);
  return <main className="px-(--gutter) pt-4"><Trouble message={spotifyMessageFromDigest(error.digest)} retry={reset} /></main>;
}
