// Only the Spotify boundary is replaced. The player, hooks, controls, and browser APIs are real.
import { useState } from "react";
import type { useSpotifyPlayer as real } from "../../lib/spotify/player-context";

const idle = async () => {};
const everything = { play: true, pause: true, next: true, previous: true, seek: true, volume: true };
/** The test page can ask for another state with window.dispatchEvent(new CustomEvent("test-player", { detail })). */
export function useSpotifyPlayer(): Partial<ReturnType<typeof real>> {
  const [state, setState] = useState<Partial<ReturnType<typeof real>>>({
    status: "paused", message: null, deviceName: null, allowed: everything,
    item: {
      id: "test", uri: "spotify:track:test", type: "track", name: "Test track", artists: [{ name: "Test artist", url: null }],
      album: { name: "Test album", url: null }, coverUrl: "/test-album.svg", explicit: false, url: "https://open.spotify.com/track/test",
    },
    spotifyUrl: "https://open.spotify.com/track/test",
    isPlaying: false, position: 20000, duration: 180000, volume: 0.5,
  });
  useState(() => window.addEventListener("test-player", (event) => setState(state => ({ ...state, ...(event as CustomEvent).detail }))));
  const rename = (name: string) => setState(state => ({ ...state, item: { ...state.item!, name } }));
  const [stopAndHide] = useState(() => async () => setState(state => ({ ...state, status: "idle", item: null, message: null, isPlaying: false })));
  return {
    ...state, isPWA: false, checkElsewhere: idle, playHere: idle, stopAndHide,
    togglePlay: async () => setState(state => ({ ...state, isPlaying: !state.isPlaying })),
    nextTrack: async () => rename("Next track"),
    previousTrack: async () => rename("Previous track"),
    seek: async (position: number) => setState(state => ({ ...state, position })),
    setVolume: async (volume: number) => setState(state => ({ ...state, volume })),
  };
}
