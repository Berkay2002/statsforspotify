"use client";

import { useEffect, useState } from "react";
import { Ellipsis, Pause, Play } from "lucide-react";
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

const look = { size: "icon", className: "size-14 [&_svg]:size-7" } as const;

/** Plays a song, an album or an artist, and pauses it while that is what plays. */
export function PlayButton({ what, name, url, disabled, title }: PlayButtonProps) {
  const { status, item, isPlaying, spotifyUrl, prepare, play, pause, isPWA, playbackPreference } = useSpotifyPlayer();
  const isMobile = useIsMobile();
  const [isAsking, setIsAsking] = useState(false);
  const playsHere = playbackPreference !== "spotify-app";
  const starts = status === "loading" && spotifyUrl === url;
  const isOn = (status === "playing" || status === "paused") && [item?.url, item?.album?.url, ...(item?.artists ?? []).map((artist) => artist.url)].includes(url);

  useEffect(() => {
    if (playsHere) void prepare();
  }, [playsHere, prepare]);

  if (!playsHere) {
    return (
      <Button {...look} asChild>
        <a href={url} target="_blank" rel="noopener noreferrer" aria-label={`Play ${name} on Spotify`}><Play fill="currentColor" /></a>
      </Button>
    );
  }

  return (
    <>
      <Button
        {...look}
        disabled={disabled}
        aria-disabled={status === "loading" || undefined} // not `disabled`, which would lose the keyboard's place
        aria-label={starts ? `Starting ${name}` : isOn && isPlaying ? `Pause ${name}` : `Play ${name}`}
        title={title}
        onClick={() => {
          if (status === "loading") return;
          if (isOn) void (isPlaying ? pause() : play());
          else if (isPWA && isMobile && playbackPreference === null) setIsAsking(true);
          else void play(what);
        }}
      >
        {starts ? <Ellipsis /> : isOn && isPlaying ? <Pause fill="currentColor" /> : <Play fill="currentColor" />}
      </Button>
      <PlaybackPreferenceDialog open={isAsking} onClose={() => setIsAsking(false)} url={url} onPlayInApp={() => void play(what)} />
    </>
  );
}
