"use client";

import { useEffect } from "react";
import { Ellipsis, Pause, Play } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useRest, useSpotifyPlayer } from "@/lib/spotify/player-context";

interface PlayButtonProps {
  /** The URI of a song, album or artist. */
  what: string;
  name: string;
  /** The same at open.spotify.com. */
  url: string;
}

/**
 * Plays in the person's own Spotify where that is open, and pauses it while this is what plays. Otherwise it is a plain link
 * that opens Spotify, also without JavaScript. Which of the two is known before the press: a browser blocks a page that opens after a wait.
 */
export function PlayButton({ what, name, url }: PlayButtonProps) {
  const { now, startsOn, starting, start, control, watch } = useSpotifyPlayer();
  const rests = useRest();
  useEffect(() => watch(), [watch]);

  const starts = starting === url;
  const isOn = [now?.item?.url, now?.item?.album?.url, ...(now?.item?.artists ?? []).map((artist) => artist.url)].includes(url);
  const pauses = isOn && now?.isPlaying;
  const press = () => {
    if (starting || rests()) return;
    if (!isOn) void start(what, url);
    else control(pauses ? "pause" : "play", { isPlaying: !pauses });
  };

  return (
    <Button size="icon" className="size-14 shrink-0 [&_svg]:size-7" asChild>
      <a
        href={url} target="_blank" rel="noopener noreferrer"
        {...startsOn && {
          role: "button", "aria-disabled": starting !== null || undefined,
          onClick: (event) => { event.preventDefault(); press(); },
          onKeyDown: (event) => { if (event.key === " ") { event.preventDefault(); press(); } },
        }}
        aria-label={!startsOn ? `Play ${name} on Spotify` : starts ? `Starting ${name}` : `${pauses ? "Pause" : "Play"} ${name}`}
      >
        {starts ? <Ellipsis /> : startsOn && pauses ? <Pause fill="currentColor" /> : <Play fill="currentColor" />}
      </a>
    </Button>
  );
}
