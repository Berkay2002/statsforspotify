"use client";

import { useEffect, useState } from "react";
import { Play } from "lucide-react";
import { Button } from "@/components/ui/button";
import { PlaybackPreferenceDialog } from "@/components/playback-preference-dialog";
import { useIsMobile } from "@/hooks/use-mobile";
import { useSpotifyPlayer } from "@/lib/spotify/player-context";

interface PlayButtonProps {
  /** The Spotify URI, or a list of songs. */
  what: string | string[];
  name: string;
  /** The same thing at open.spotify.com, for people who would rather listen there. */
  url: string;
  disabled?: boolean;
  title?: string;
}

const look = { size: "lg", className: "rounded-full h-14 w-14 p-0" } as const;

export function PlayButton({ what, name, url, disabled, title }: PlayButtonProps) {
  const { status, prepare, play, isPWA, playbackPreference } = useSpotifyPlayer();
  const isMobile = useIsMobile();
  const [isAsking, setIsAsking] = useState(false);
  const playsHere = playbackPreference !== "spotify-app";

  useEffect(() => {
    if (playsHere) void prepare();
  }, [playsHere, prepare]);

  if (!playsHere) {
    return (
      <Button {...look} asChild>
        <a href={url} target="_blank" rel="noopener noreferrer" aria-label={`Play ${name} on Spotify`}>
          <Play className="h-6 w-6 fill-current" />
        </a>
      </Button>
    );
  }

  return (
    <>
      <Button
        {...look}
        disabled={disabled || status === "loading"}
        aria-label={`Play ${name}`}
        title={title}
        onClick={() => {
          if (isPWA && isMobile && playbackPreference === null) setIsAsking(true);
          else void play(what);
        }}
      >
        <Play className="h-6 w-6 fill-current" />
      </Button>
      <PlaybackPreferenceDialog
        open={isAsking}
        onClose={() => setIsAsking(false)}
        url={url}
        onPlayInApp={() => void play(what)}
      />
    </>
  );
}
