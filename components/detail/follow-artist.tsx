"use client";

import { useEffect, useState } from "react";
import { Check, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { readProblem, SPOTIFY_MESSAGES } from "@/lib/spotify/errors";

/** Follows the artist in the person's own Spotify. Whether they do already is asked afterwards, so that the page does not wait for it. */
export function FollowArtist({ id }: { id: string }) {
  /** null until Spotify has answered, "unknown" when it cannot say: then there is no button that might say the wrong thing. */
  const [follows, setFollows] = useState<boolean | null | "unknown">(null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const address = `/api/artists/${id}/follow`;

  useEffect(() => {
    const leaving = new AbortController();
    fetch(address, { signal: leaving.signal })
      .then(async (response) => setFollows(response.ok ? (await response.json()).isFollowing : "unknown"))
      .catch(() => { if (!leaving.signal.aborted) setFollows("unknown"); });
    return () => leaving.abort();
  }, [address]);

  const waits = follows === null || busy;
  const change = async () => {
    if (waits) return;
    setBusy(true);
    setProblem(null);
    try {
      const response = await fetch(address, { method: follows ? "DELETE" : "PUT" });
      if (response.ok) setFollows(!follows);
      else setProblem(await readProblem(response));
    } catch {
      setProblem(SPOTIFY_MESSAGES.other);
    }
    setBusy(false);
  };

  if (follows === "unknown") return null;
  return (
    <>
      {/* Not `disabled`, which would take the keyboard's focus away while it waits */}
      <Button variant="ghost" className="detail-follow" onClick={change} aria-disabled={waits || undefined}>
        {follows ? <Check aria-hidden /> : <Plus aria-hidden />}{follows ? "Following" : "Follow"}
      </Button>
      {problem && <p role="alert" className="detail-problem">{problem}</p>}
    </>
  );
}
