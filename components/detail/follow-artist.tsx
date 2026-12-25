"use client";

import { useEffect, useState } from "react";
import { Check, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { readProblem, SPOTIFY_MESSAGES } from "@/lib/spotify/errors";

/** Follows the artist in the person's own Spotify. Whether they do already is asked afterwards, so that the page does not wait for it. */
export function FollowArtist({ id }: { id: string }) {
  const [follows, setFollows] = useState<boolean | null>(null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const address = `/api/artists/${id}/follow`;

  useEffect(() => {
    const leaving = new AbortController();
    fetch(address, { signal: leaving.signal })
      .then(async (response) => setFollows(response.ok ? (await response.json()).isFollowing : false))
      .catch(() => { if (!leaving.signal.aborted) setFollows(false); });
    return () => leaving.abort();
  }, [address]);

  const change = async () => {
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

  return (
    <>
      <Button variant="ghost" className="detail-follow" onClick={change} disabled={follows === null || busy}>
        {follows ? <Check aria-hidden /> : <Plus aria-hidden />}{follows ? "Following" : "Follow"}
      </Button>
      {problem && <p role="alert" className="detail-problem">{problem}</p>}
    </>
  );
}
