"use client";

import { useTheme } from "next-themes";
import { useSyncExternalStore } from "react";
import { StatisticsChoice } from "@/components/ui/cookies";
import { Words } from "@/components/ui/words";
import { useIsMobile } from "@/hooks/use-mobile";
import { useSpotifyPlayer } from "@/lib/spotify/player-context";
import { Setting } from "./setting";

// The floating player listens to this event and reads this key when it starts
const CHANGED = "player-visibility-change", KEY = "floating-player-visible";
const subscribe = (onChange: () => void) => { window.addEventListener(CHANGED, onChange); return () => window.removeEventListener(CHANGED, onChange); };
const never = () => () => {};

/** What this browser remembers by itself. Nothing here waits for the server. */
export function DeviceSettings() {
  const { playbackPreference, setPlaybackPreference, isPWA } = useSpotifyPlayer();
  const { theme, setTheme } = useTheme();
  const known = useSyncExternalStore(never, () => true, () => false); // the server cannot know what this browser has chosen
  const elsewhere = useSyncExternalStore(subscribe, () => (localStorage.getItem(KEY) === "false" ? "hide" : "show"), () => null);
  const isAsked = useIsMobile() && isPWA && playbackPreference === null; // the first time a song is played

  return (
    <>
      <Setting id="play" title="Play songs">
        <Words labelledBy="play" value={!known || isAsked ? null : playbackPreference ?? "in-app"} onChange={setPlaybackPreference} answers={[["in-app", "Here"], ["spotify-app", "In Spotify"]]} />
      </Setting>
      <Setting id="elsewhere" title="Music on your other devices" className="setting-phone">
        <Words
          labelledBy="elsewhere" value={elsewhere} answers={[["show", "Show"], ["hide", "Hide"]]}
          onChange={(value) => {
            localStorage.setItem(KEY, String(value === "show"));
            window.dispatchEvent(new CustomEvent(CHANGED, { detail: { visible: value === "show" } }));
          }}
        />
      </Setting>
      <Setting id="colours" title="Colours">
        <Words labelledBy="colours" value={known ? theme ?? null : null} onChange={setTheme} answers={[["dark", "Dark"], ["light", "Light"], ["system", "Automatic"]]} />
      </Setting>
      <Setting id="visits" title="Measure my visits"><StatisticsChoice labelledBy="visits" /></Setting>
    </>
  );
}
