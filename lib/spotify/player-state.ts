import { spotifyUrl } from "./ids";

export interface PlayerItem {
  id: string | null;
  uri: string;
  type: "track" | "episode" | "ad" | "unknown";
  name: string;
  /** For an episode: the programme. */
  artists: { name: string; url: string | null }[];
  album: { name: string; url: string | null } | null;
  coverUrl: string | null;
  explicit: boolean;
  /** The item at open.spotify.com. An advert has none. */
  url: string | null;
}

/** What Spotify lets a person do with the music at this moment. */
export interface PlayerAllowed {
  play: boolean;
  pause: boolean;
  next: boolean;
  previous: boolean;
  seek: boolean;
  /** False on a phone, whose volume only its own buttons set. */
  volume: boolean;
}

/** What a person's own Spotify does, wherever it is open. */
export interface Playback {
  /** Null when nothing plays, or has been paused for a while. */
  item: PlayerItem | null;
  isPlaying: boolean;
  /** Milliseconds, at the moment of the answer. */
  position: number;
  duration: number;
  deviceName: string | null;
  /** Whether that is something other than a computer, phone or tablet: then the person may well be in another room. */
  isOnSpeaker: boolean;
  allowed: PlayerAllowed;
  /** 0 to 100. */
  volume: number;
  /** Where a song can start, or null when Spotify is open nowhere. */
  startsOn: string | null;
}

const JUST_PAUSED_MS = 10 * 60_000;
const isOnePersons = (device: ApiDevice) => ["computer", "smartphone", "tablet"].includes(device.type?.toLowerCase() ?? "");

interface ApiImage { url: string; width?: number | null }
interface ApiDevice { id: string | null; name: string; type?: string; is_active?: boolean; is_restricted?: boolean; supports_volume?: boolean; volume_percent?: number | null }
interface ApiItem {
  id: string | null;
  uri: string;
  type: string;
  name: string;
  duration_ms?: number;
  explicit?: boolean;
  artists?: { name: string; uri: string }[];
  album?: { name: string; uri: string; images: ApiImage[] };
  show?: { name: string; uri: string };
  images?: ApiImage[];
}

/** The answer of GET /me/player. */
export interface ApiPlayback {
  timestamp?: number;
  is_playing?: boolean;
  progress_ms?: number | null;
  currently_playing_type?: string;
  item?: ApiItem | null;
  device?: ApiDevice;
  actions?: { disallows?: Partial<Record<"resuming" | "pausing" | "skipping_next" | "skipping_prev" | "seeking", boolean>> };
}

/** Spotify sends the pictures in no fixed order. */
function largest(images: ApiImage[] | undefined): string | null {
  return images?.toSorted((a, b) => (b.width ?? 0) - (a.width ?? 0))[0]?.url ?? null;
}

/** An advert or an episode lacks fields that a song has. */
function toItem(item: ApiItem | null | undefined, playingType?: string): PlayerItem | null {
  if (playingType === "ad" || item?.type === "ad") {
    return { id: null, uri: item?.uri ?? "", type: "ad", name: "Advert", artists: [], album: null, coverUrl: largest(item?.album?.images), explicit: false, url: null };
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
    explicit: item.explicit === true,
    url: spotifyUrl(item.uri),
  };
}

/** The device in use. Otherwise a computer, phone or tablet: nobody wants a song to start on a speaker in another room unasked. */
export function deviceToStartOn(devices: ApiDevice[]): string | null {
  const open = devices.filter((device) => device.id && !device.is_restricted);
  return (open.find((device) => device.is_active) ?? open.find(isOnePersons))?.id ?? null;
}

/** `now` is null when Spotify says that nothing is active. */
export function toPlayback(now: ApiPlayback | null, devices: ApiDevice[]): Playback {
  const isPlaying = now?.is_playing === true;
  const isRecent = isPlaying || Date.now() - (now?.timestamp ?? Date.now()) < JUST_PAUSED_MS;
  const can = now?.device?.is_restricted !== true;
  const not = now?.actions?.disallows;
  return {
    item: isRecent ? toItem(now?.item, now?.currently_playing_type) : null,
    isPlaying,
    position: now?.progress_ms ?? 0,
    duration: now?.item?.duration_ms ?? 0,
    deviceName: now?.device?.name ?? null,
    isOnSpeaker: !!now?.device && !isOnePersons(now.device),
    allowed: {
      play: can && !not?.resuming, pause: can && !not?.pausing, next: can && !not?.skipping_next, previous: can && !not?.skipping_prev, seek: can && !not?.seeking,
      volume: can && now?.device?.supports_volume !== false && typeof now?.device?.volume_percent === "number",
    },
    volume: now?.device?.volume_percent ?? 0,
    startsOn: deviceToStartOn(devices),
  };
}

/** 2:44, and from an hour on, as a podcast can be, 1:02:44. */
export function clockOf(ms: number) {
  const seconds = Math.floor(ms / 1000), hours = Math.floor(seconds / 3600), two = (n: number) => String(n).padStart(2, "0");
  const minutes = Math.floor(seconds / 60) % 60;
  return `${hours ? `${hours}:${two(minutes)}` : minutes}:${two(seconds % 60)}`;
}
