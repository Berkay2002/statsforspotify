/// <reference types="../../types/spotify-player" />

"use client";

import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { SPOTIFY_PLAYER_SCRIPT } from "./config";
import { SPOTIFY_MESSAGES, type SpotifyProblemBody } from "./errors";
import { spotifyUriType, spotifyUrl } from "./ids";
import {
  INITIAL_STATE, NOTHING_ALLOWED, PLAYER_MESSAGES, playingElsewhere, playingHere, START_VOLUME,
  type PlayerState, type PlayerStatus,
} from "./player-state";

export type { PlayerAllowed, PlayerItem, PlayerState, PlayerStatus } from "./player-state";

type PlaybackPreference = "in-app" | "spotify-app";

interface SpotifyPlayerContextType extends PlayerState {
  /**
   * Loads Spotify's script and gets a player ready, without appearing as a device. Call it when a page with a play button
   * opens: phones only allow sound from a player that already exists when the button is pressed.
   */
  prepare: () => Promise<void>;
  /**
   * Starts songs (one URI or a list), or an album, artist or playlist (one URI). Without an argument it goes on after a
   * pause. Call it straight from the click: browsers stop sound that starts later.
   */
  play: (what?: string | string[]) => Promise<void>;
  pause: () => Promise<void>;
  togglePlay: () => Promise<void>;
  nextTrack: () => Promise<void>;
  previousTrack: () => Promise<void>;
  /** Milliseconds. */
  seek: (position: number) => Promise<void>;
  /** 0 to 1. Only where allowed.volume is true. */
  setVolume: (volume: number) => Promise<void>;
  /** Moves the music from the other device to this page. */
  playHere: () => Promise<void>;
  /** Pauses, leaves Spotify's list of devices and empties the player. Spotify forbids music behind a hidden player. */
  stopAndHide: () => Promise<void>;
  /** Asks once what the account plays on other devices. While something does, the answer is kept fresh. */
  checkElsewhere: () => Promise<void>;

  isPWA: boolean;
  playbackPreference: PlaybackPreference | null;
  setPlaybackPreference: (preference: PlaybackPreference) => void;
}

const SpotifyPlayerContext = createContext<SpotifyPlayerContextType | undefined>(undefined);

export const useSpotifyPlayer = () => {
  const context = useContext(SpotifyPlayerContext);
  if (!context) {
    throw new Error("useSpotifyPlayer must be used within SpotifyPlayerProvider");
  }
  return context;
};

const DEVICE_NAME = "My stats in the browser"; // shown in Spotify's list of devices, where our name may not contain "Spotify"
const LOAD_LIMIT_MS = 10_000;
const START_LIMIT_MS = 8_000;
const ELSEWHERE_EVERY_MS = 10_000;
const RENEW_AGAIN_AFTER_MS = 10 * 60_000;
const EVENTS = [
  "ready", "not_ready", "player_state_changed", "autoplay_failed",
  "initialization_error", "authentication_error", "account_error", "playback_error",
];

let script: Promise<void> | null = null;

/** Loads Spotify's script once. After a failure the next call tries again. */
function loadScript(): Promise<void> {
  if (window.Spotify) return Promise.resolve();
  return (script ??= new Promise<void>((resolve, reject) => {
    const element = document.createElement("script");
    const giveUp = () => {
      clearTimeout(timer);
      element.remove();
      script = null;
      reject(new Error("Spotify's player script did not load"));
    };
    const timer = setTimeout(giveUp, LOAD_LIMIT_MS);
    window.onSpotifyWebPlaybackSDKReady = () => {
      clearTimeout(timer);
      resolve();
    };
    element.src = SPOTIFY_PLAYER_SCRIPT;
    element.async = true;
    element.onerror = giveUp;
    document.body.appendChild(element);
  }));
}

/** Which state and sentence belong to an answer of ours that was not ok. No answer at all counts as "other". */
async function readFailure(response: Response | null): Promise<{ status: PlayerStatus; message: string; body: Partial<SpotifyProblemBody> | null }> {
  const body: Partial<SpotifyProblemBody> | null = await response?.json().catch(() => null) ?? null;
  if (body?.reason === "PREMIUM_REQUIRED") return { status: "not_premium", message: PLAYER_MESSAGES.not_premium, body };
  if (body?.problem === "reconnect") return { status: "reconnect", message: SPOTIFY_MESSAGES.reconnect, body };
  if (body?.problem === "not_allowed") return { status: "failed", message: PLAYER_MESSAGES.not_allowed, body };
  if (response?.status === 404) return { status: "failed", message: PLAYER_MESSAGES.not_ready, body };
  return { status: "failed", message: body?.error ?? SPOTIFY_MESSAGES.other, body };
}

export const SpotifyPlayerProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [state, setState] = useState<PlayerState>(INITIAL_STATE);
  const [isPWA, setIsPWA] = useState(false);
  const [playbackPreference, setPlaybackPreferenceState] = useState<PlaybackPreference | null>(null);

  const playerRef = useRef<Spotify.PlayerInstance | null>(null);
  const deviceIdRef = useRef<Promise<string | null> | null>(null);
  const settleRef = useRef<((deviceId: string | null) => void) | null>(null); // answers whoever waits for the device
  const roundRef = useRef(0); // goes up with every disconnect, so that a start from before it can tell that it is over
  const renewNextRef = useRef(false);
  const startTimerRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const playsHereRef = useRef(false);
  const volumeSettableRef = useRef(false);
  const renewedAtRef = useRef(0);
  const askAgainAtRef = useRef(0);

  useEffect(() => {
    setIsPWA(window.matchMedia("(display-mode: standalone)").matches ||
      (window.navigator as { standalone?: boolean }).standalone === true);
    const saved = localStorage.getItem("spotify-playback-preference");
    if (saved === "in-app" || saved === "spotify-app") setPlaybackPreferenceState(saved);
  }, []);

  const disconnect = useCallback(() => {
    const player = playerRef.current;
    playerRef.current = null;
    deviceIdRef.current = null;
    playsHereRef.current = false;
    renewNextRef.current = false;
    roundRef.current++;
    clearTimeout(startTimerRef.current);
    settleRef.current?.(null);
    if (!player) return;
    for (const event of EVENTS) player.removeListener(event);
    player.disconnect();
  }, []);

  useEffect(() => disconnect, [disconnect]);

  /** Our player cannot go on: say why, and leave Spotify's list of devices. */
  const endWith = useCallback((status: PlayerStatus, message: string) => {
    disconnect();
    setState((before) => ({ ...before, status, message, isPlaying: false, allowed: NOTHING_ALLOWED }));
  }, [disconnect]);

  const checkElsewhere = useCallback(async () => {
    if (playsHereRef.current || document.hidden || Date.now() < askAgainAtRef.current) return;
    const response = await fetch("/api/spotify/player/now").catch(() => null);
    if (playsHereRef.current) return; // music started here in the meantime
    if (!response?.ok) {
      // Nobody asked for this, so it fails in silence. The quota is shared by everybody who uses the app: once it is used up, stop.
      const { body } = await readFailure(response);
      askAgainAtRef.current = body?.problem === "quota" ? Infinity : Date.now() + (body?.retryAfterSeconds ?? 0) * 1000;
      return;
    }
    const now = await response.json();
    setState((before) => playingElsewhere(before, now, playerRef.current !== null));
  }, []);

  /** Needs Spotify's script. The player only becomes a device once it connects. */
  const createPlayer = useCallback((): Spotify.PlayerInstance => {
    const player = new window.Spotify.Player({
      name: DEVICE_NAME,
      volume: START_VOLUME,
      enableMediaSession: true,
      // Spotify's script asks for a key when it connects and each time the last one has run out.
      getOAuthToken: async (give) => {
        const response = await fetch(`/api/spotify/player/token${renewNextRef.current ? "?renew=1" : ""}`).catch(() => null);
        if (player !== playerRef.current) return;
        renewNextRef.current = false;
        if (response?.ok) return give((await response.json()).token);
        const { status, message } = await readFailure(response);
        endWith(status, message);
      },
    });
    playerRef.current = player;

    player.addListener("ready", ({ device_id }) => {
      settleRef.current?.(device_id);
      deviceIdRef.current = Promise.resolve(device_id);
      // iPhones always read as 1, whatever was asked for.
      void player.getVolume().then((volume) => { volumeSettableRef.current = volume !== 1; });
      setState((before) => before.status === "failed" ? { ...before, status: before.item ? "paused" : "ready", message: null } : before);
    });
    player.addListener("not_ready", () => {
      setState((before) => ({ ...before, status: "failed", message: PLAYER_MESSAGES.offline, isPlaying: false }));
    });
    player.addListener("player_state_changed", (report) => {
      if (!report) { // the music moved to another device, or stopped there
        if (!playsHereRef.current) return;
        playsHereRef.current = false;
        setState((before) => ({ ...before, status: "elsewhere", message: null, isPlaying: false, deviceName: null, allowed: NOTHING_ALLOWED }));
        void checkElsewhere();
        return;
      }
      playsHereRef.current = true;
      if (!report.paused) clearTimeout(startTimerRef.current);
      setState((before) => playingHere(before, report, volumeSettableRef.current));
    });
    player.addListener("autoplay_failed", () => {
      clearTimeout(startTimerRef.current);
      setState((before) => ({ ...before, status: "blocked", message: PLAYER_MESSAGES.blocked, isPlaying: false }));
    });
    player.addListener("playback_error", () => {
      clearTimeout(startTimerRef.current);
      setState((before) => ({ ...before, status: "failed", message: PLAYER_MESSAGES.song, isPlaying: false }));
    });
    player.addListener("account_error", () => endWith("not_premium", PLAYER_MESSAGES.not_premium));
    player.addListener("initialization_error", () => endWith("failed", PLAYER_MESSAGES.unsupported));
    player.addListener("authentication_error", () => {
      // The key was refused. That says nothing about Premium: try once more with a new key.
      if (Date.now() - renewedAtRef.current < RENEW_AGAIN_AFTER_MS) return endWith("reconnect", SPOTIFY_MESSAGES.reconnect);
      renewedAtRef.current = Date.now();
      renewNextRef.current = true;
      player.disconnect();
      void player.connect();
    });
    return player;
  }, [checkElsewhere, endWith]);

  const prepare = useCallback(async () => {
    const round = roundRef.current;
    // Nobody pressed play yet, so a script that does not load is reported by the press that needs it.
    const loaded = await loadScript().then(() => true, () => false);
    if (loaded && round === roundRef.current && !playerRef.current) createPlayer();
  }, [createPlayer]);

  /** The id of this page as a Spotify device, or null when it could not become one. The reason is in the state by then. */
  const connect = useCallback((): Promise<string | null> => {
    return (deviceIdRef.current ??= (async () => {
      const round = roundRef.current;
      const loaded = await loadScript().then(() => true, () => false);
      if (round !== roundRef.current) return null; // the person left while the script was loading
      if (!loaded) {
        endWith("failed", PLAYER_MESSAGES.no_script);
        return null;
      }

      const player = playerRef.current ?? createPlayer();
      return new Promise<string | null>((resolve) => {
        const timer = setTimeout(() => endWith("failed", PLAYER_MESSAGES.not_ready), LOAD_LIMIT_MS);
        settleRef.current = (deviceId) => {
          clearTimeout(timer);
          resolve(deviceId);
        };
        void player.connect().then((connected) => {
          if (!connected && player === playerRef.current && !renewNextRef.current) endWith("failed", PLAYER_MESSAGES.not_ready);
        });
      });
    })());
  }, [createPlayer, endWith]);

  /** Sends one start command for this device. What played before goes on when the command fails. */
  const start = useCallback(async (action: "play" | "transfer", what: object, url: string | null) => {
    // Browsers only allow sound that begins in the click itself, so this comes before anything that waits.
    if (window.Spotify && !playerRef.current) createPlayer();
    void playerRef.current?.activateElement();
    let earlier: PlayerState = INITIAL_STATE;
    setState((before) => {
      earlier = before;
      return { ...before, status: "loading", message: null, isPlaying: before.isPlaying && playsHereRef.current, spotifyUrl: url ?? before.spotifyUrl };
    });

    const deviceId = await connect();
    if (!deviceId) return;
    const round = roundRef.current;
    const send = () => fetch(`/api/spotify/player/${action}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ device_id: deviceId, ...what }),
    }).catch(() => null);
    let response = await send();
    if (response?.status === 404) { // Spotify's servers can need a moment before they know a new device
      await new Promise((resolve) => setTimeout(resolve, 1000));
      response = await send();
    }
    if (!response?.ok) {
      const { status, message } = await readFailure(response);
      if (round !== roundRef.current) return;
      const goesOn = playsHereRef.current && (earlier.status === "playing" || earlier.status === "paused");
      setState((before) => ({ ...before, status: goesOn ? earlier.status : status, message }));
      return;
    }

    if (round !== roundRef.current) return;
    clearTimeout(startTimerRef.current);
    startTimerRef.current = setTimeout(() => {
      setState((before) => {
        if (before.status !== "loading") return before;
        // The song is there but silent: the browser holds it back without saying so.
        return playsHereRef.current
          ? { ...before, status: "blocked", message: PLAYER_MESSAGES.blocked }
          : { ...before, status: "failed", message: PLAYER_MESSAGES.not_ready };
      });
    }, START_LIMIT_MS);
  }, [connect, createPlayer]);

  /** For the buttons of our own player. Without one, or when it refuses, they do nothing worse than report it. */
  const control = useCallback(async (command: (player: Spotify.PlayerInstance) => Promise<void>) => {
    const player = playerRef.current;
    if (!player || !playsHereRef.current) return;
    await command(player).catch(() => {
      setState((before) => ({ ...before, message: PLAYER_MESSAGES.not_ready }));
    });
  }, []);

  const play = useCallback(async (what?: string | string[]) => {
    if (what === undefined || what.length === 0) {
      return control((player) => {
        void player.activateElement();
        return player.resume();
      });
    }
    const isSong = typeof what === "string" && ["track", "episode"].includes(spotifyUriType(what) ?? "");
    const uris = isSong ? [what] : what;
    await start("play", typeof uris === "string" ? { context_uri: uris } : { uris }, spotifyUrl(typeof uris === "string" ? uris : uris[0]));
  }, [control, start]);

  const playHere = useCallback(() => start("transfer", {}, null), [start]);
  const pause = useCallback(() => control((player) => player.pause()), [control]);
  const nextTrack = useCallback(() => control((player) => player.nextTrack()), [control]);
  const previousTrack = useCallback(() => control((player) => player.previousTrack()), [control]);
  const seek = useCallback((position: number) => control((player) => player.seek(position)), [control]);
  const isPlaying = state.isPlaying;
  const togglePlay = useCallback(() => (isPlaying ? pause() : play()), [isPlaying, pause, play]);

  const setVolume = useCallback(async (volume: number) => {
    if (!volumeSettableRef.current) return;
    const wanted = Math.max(0, Math.min(1, volume));
    await control((player) => player.setVolume(wanted));
    setState((before) => ({ ...before, volume: wanted }));
  }, [control]);

  const stopAndHide = useCallback(async () => {
    if (playsHereRef.current) await playerRef.current?.pause().catch(() => {});
    disconnect();
    setState(INITIAL_STATE);
  }, [disconnect]);

  const elsewhere = state.status === "elsewhere";
  useEffect(() => {
    if (!elsewhere) return;
    const ask = () => void checkElsewhere();
    const timer = isPlaying ? setInterval(ask, ELSEWHERE_EVERY_MS) : undefined;
    document.addEventListener("visibilitychange", ask);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", ask);
    };
  }, [elsewhere, isPlaying, checkElsewhere]);

  // Spotify's player leaves out whether a song is explicit, which has to be shown. Look it up once for each song.
  const unknownSong = state.item?.type === "track" && state.item.explicit === null ? state.item.id : null;
  useEffect(() => {
    if (!unknownSong) return;
    let left = false;
    void fetch(`/api/spotify/tracks/${unknownSong}`).then((response) => response.ok ? response.json() : null, () => null).then((track) => {
      if (left || !track) return;
      setState((before) => before.item?.id === unknownSong ? { ...before, item: { ...before.item, explicit: track.explicit === true } } : before);
    });
    return () => { left = true; };
  }, [unknownSong]);

  const setPlaybackPreference = useCallback((preference: PlaybackPreference) => {
    setPlaybackPreferenceState(preference);
    localStorage.setItem("spotify-playback-preference", preference);
  }, []);

  return (
    <SpotifyPlayerContext.Provider
      value={{
        ...state, prepare, play, pause, togglePlay, nextTrack, previousTrack, seek, setVolume, playHere, stopAndHide, checkElsewhere,
        isPWA, playbackPreference, setPlaybackPreference,
      }}
    >
      {children}
    </SpotifyPlayerContext.Provider>
  );
};
