/// <reference types="../../types/spotify-player" />

import { spotifyUrl } from "./ids";

export type PlayerStatus =
  | "idle" // nothing asked for yet, or hidden
  | "loading" // starting the player or a song
  | "ready" // connected, nothing plays
  | "playing"
  | "paused"
  | "elsewhere" // the account plays on another device: show it, offer "Play here", no other buttons
  | "not_premium"
  | "reconnect" // Spotify must be connected again: link to /auth/callback?action=login
  | "blocked" // the browser stopped the sound: the next press of play works
  | "failed";

export interface PlayerItem {
  id: string | null;
  uri: string;
  type: "track" | "episode" | "ad" | "unknown";
  name: string;
  /** For an episode: the programme. */
  artists: { name: string; url: string | null }[];
  album: { name: string; url: string | null } | null;
  coverUrl: string | null;
  /** null until it is known. */
  explicit: boolean | null;
  /** The item at open.spotify.com. An advert has none. */
  url: string | null;
}

/** Which buttons work at this moment. */
export interface PlayerAllowed {
  play: boolean;
  pause: boolean;
  next: boolean;
  previous: boolean;
  seek: boolean;
  /** False on iPhone and iPad, where a page cannot set the volume. */
  volume: boolean;
}

export interface PlayerState {
  status: PlayerStatus;
  /** A sentence for the person, whenever something did not work. */
  message: string | null;
  item: PlayerItem | null;
  /** Whether music sounds, here or on the other device. */
  isPlaying: boolean;
  /** Milliseconds, as of the last report. Count on from here while isPlaying. */
  position: number;
  duration: number;
  /** The name of the other device, when status is "elsewhere". */
  deviceName: string | null;
  allowed: PlayerAllowed;
  volume: number;
  /** For "Play on Spotify": the current item, or what the person last asked for. */
  spotifyUrl: string | null;
}

export const NOTHING_ALLOWED: PlayerAllowed = { play: false, pause: false, next: false, previous: false, seek: false, volume: false };
export const START_VOLUME = 0.5;
export const INITIAL_STATE: PlayerState = {
  status: "idle", message: null, item: null, isPlaying: false, position: 0, duration: 0,
  deviceName: null, allowed: NOTHING_ALLOWED, volume: START_VOLUME, spotifyUrl: null,
};

export const PLAYER_MESSAGES = {
  not_premium: "Playing music here needs Spotify Premium. You can still play it on Spotify.",
  // Spotify gives no reason with every refusal.
  not_allowed: "Spotify refused to play here. Most likely your account has no Premium. It can also be that you are not invited to this app, or that the app lacks a permission.",
  blocked: "Tap play once more. Your browser stopped the sound.",
  no_script: "Spotify's player did not load. A blocker in your browser may have stopped it.",
  unsupported: "This browser cannot play music from Spotify.",
  not_ready: "The player is not ready. Try again.",
  offline: "The player lost its connection to Spotify. Try again.",
  song: "This song could not be played here.",
} as const;

/** Spotify sends the pictures in no fixed order. */
function largest(images: { url: string; width?: number | null }[] | undefined): string | null {
  return images?.toSorted((a, b) => (b.width ?? 0) - (a.width ?? 0))[0]?.url ?? null;
}

interface ApiItem {
  id: string | null;
  uri: string;
  type: string;
  name: string;
  explicit?: boolean;
  artists?: { name: string; uri: string }[];
  album?: { name: string; uri: string; images: { url: string; width?: number | null }[] };
  show?: { name: string; uri: string };
  images?: { url: string; width?: number | null }[];
}

/** From the player's own report and from the Web API alike. An advert or an episode lacks fields that a song has. */
export function toPlayerItem(item: ApiItem | null | undefined, playingType?: string): PlayerItem | null {
  if (playingType === "ad" || item?.type === "ad") {
    return { id: null, uri: item?.uri ?? "", type: "ad", name: "Advert", artists: [], album: null, coverUrl: largest(item?.album?.images), explicit: null, url: null };
  }
  if (!item) return null;
  const links = (list: { name: string; uri: string }[]) => list.map(({ name, uri }) => ({ name, url: spotifyUrl(uri) }));
  return {
    id: item.id,
    uri: item.uri,
    type: item.type === "track" || item.type === "episode" ? item.type : "unknown",
    name: item.name,
    artists: links(item.show ? [item.show] : item.artists ?? []),
    album: item.album ? links([item.album])[0] : null,
    coverUrl: largest(item.album?.images ?? item.images),
    explicit: item.explicit ?? null,
    url: spotifyUrl(item.uri),
  };
}

export function allowedFrom(disallows: Partial<Spotify.PlaybackState["disallows"]> | undefined, volume: boolean): PlayerAllowed {
  return {
    play: !disallows?.resuming,
    pause: !disallows?.pausing,
    next: !disallows?.skipping_next,
    previous: !disallows?.skipping_prev,
    seek: !disallows?.seeking,
    volume,
  };
}

/** What our own player reports. A pause is no news while a song is starting or right after a fault. */
export function playingHere(before: PlayerState, state: Spotify.PlaybackState, volumeSettable: boolean): PlayerState {
  const track = toPlayerItem(state.track_window.current_track);
  // The report leaves out whether a song is explicit. Keep what was looked up for this song.
  const item = track && track.explicit === null && track.uri === before.item?.uri ? { ...track, explicit: before.item.explicit } : track;
  const waits = ["loading", "blocked", "failed"].includes(before.status);
  return {
    ...before,
    status: !state.paused ? "playing" : waits ? before.status : "paused",
    message: !state.paused ? null : before.message,
    item,
    isPlaying: !state.paused,
    position: state.position,
    duration: state.duration,
    deviceName: null,
    allowed: allowedFrom(state.disallows, volumeSettable),
    spotifyUrl: item?.url ?? before.spotifyUrl,
  };
}

interface ApiPlayback {
  is_playing?: boolean;
  progress_ms?: number | null;
  currently_playing_type?: string;
  item?: (ApiItem & { duration_ms?: number }) | null;
  device?: { id: string | null; name: string };
}

/** What the Web API says about the other devices of the account. An answer that is only paused still shows the song. */
export function playingElsewhere(before: PlayerState, now: ApiPlayback, connected: boolean): PlayerState {
  if (!["idle", "ready", "elsewhere"].includes(before.status)) return before;
  const item = toPlayerItem(now.item, now.currently_playing_type);
  if (!item) {
    return before.status === "elsewhere" ? { ...INITIAL_STATE, volume: before.volume, status: connected ? "ready" : "idle" } : before;
  }
  return {
    ...before,
    status: "elsewhere",
    message: null,
    item,
    isPlaying: now.is_playing === true,
    position: now.progress_ms ?? 0,
    duration: now.item?.duration_ms ?? 0,
    deviceName: now.device?.name ?? null,
    allowed: NOTHING_ALLOWED,
    spotifyUrl: item.url,
  };
}
