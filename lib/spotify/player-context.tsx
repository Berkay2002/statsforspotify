"use client";

import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import type { SpotifyProblemBody } from "./errors";
import type { Playback } from "./player-state";

/** What we know of the person's own Spotify, and when we learned it. Between two answers the song counts on from there. */
export type Now = Playback & { at: number };
type Command = "play" | "pause" | "next" | "previous" | "seek" | "volume";
interface Message { text: string; /** Where the song is at Spotify, when it did not start. */ url?: string; reconnect?: boolean }

interface SpotifyPlayer {
  /** Null until Spotify has answered. */
  now: Now | null;
  /** Where a song can start. Null when Spotify is open nowhere or the person has no Premium: then a song is a link to Spotify. */
  startsOn: string | null;
  needsPremium: boolean;
  /** The address at Spotify of what was just asked for. */
  starting: string | null;
  message: Message | null;
  dismissMessage: () => void;
  /** Whether the person has put the bar away. The next song they start brings it back. */
  isAway: boolean;
  putAway: (away: boolean) => void;
  /** Starts a song, album or artist in the person's own Spotify. */
  start: (uri: string, url: string) => Promise<void>;
  /** Shows a change at once and tells Spotify after `wait` milliseconds, because of a slider only the place where it stops counts. */
  control: (command: Command, shown?: Partial<Playback>, body?: object, wait?: number) => void;
  /** Keeps asking Spotify until the returned function is called. */
  watch: () => () => void;

  // The settings page still reads these three. They do nothing, and go when its row "Play songs" goes.
  isPWA: boolean;
  playbackPreference: "in-app" | "spotify-app" | null;
  setPlaybackPreference: (preference: "in-app" | "spotify-app") => void;
}

const Context = createContext<SpotifyPlayer | undefined>(undefined);

export function useSpotifyPlayer() {
  const context = useContext(Context);
  if (!context) throw new Error("useSpotifyPlayer must be used within SpotifyPlayerProvider");
  return context;
}

// Everybody who uses the app shares its requests to Spotify, so it asks as seldom as a bar can stand.
const WHILE_PLAYING_MS = 15_000, WHILE_PAUSED_MS = 30_000, WHILE_QUIET_MS = 60_000;
const ANSWER_LIMIT_MS = 8_000;
const SETTLES_MS = [500, 1000, 2000]; // Spotify can need a moment before its answer shows what it was told

export const positionOf = (now: Now, clock = Date.now()) => (now.isPlaying ? Math.min(now.duration, now.position + Math.max(0, clock - now.at)) : now.position);
const pauseAfter = (now: Playback | null) =>
  !now?.item ? WHILE_QUIET_MS : !now.isPlaying ? WHILE_PAUSED_MS : Math.min(WHILE_PLAYING_MS, Math.max(0, now.duration - now.position) + 1000);
const sleep = (ms: number) => new Promise((done) => setTimeout(done, ms));

async function call(action: string, body?: object) {
  const init = body && { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) };
  const response = await fetch(`/api/spotify/player/${action}`, { ...init, signal: AbortSignal.timeout(ANSWER_LIMIT_MS) }).catch(() => null);
  const answer = await response?.json().catch(() => null) ?? null;
  return response?.ok && answer ? { answer: answer as Playback, problem: null } : { answer: null, problem: (answer ?? {}) as Partial<SpotifyProblemBody> };
}

export function SpotifyPlayerProvider({ children }: { children: ReactNode }) {
  const [now, setNow] = useState<Now | null>(null);
  const [needsPremium, setNeedsPremium] = useState(false);
  const [starting, setStarting] = useState<string | null>(null);
  const [message, setMessage] = useState<Message | null>(null);
  const [isAway, putAway] = useState(false);
  const [watchers, setWatchers] = useState(0);
  const round = useRef(0); // goes up with every question and command, so that an older answer can tell that it is late
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const sliders = useRef<Partial<Record<Command, ReturnType<typeof setTimeout>>>>({});
  const askAgainAt = useRef(0);
  const failures = useRef(0);

  /** Spotify said no. A problem that lasts ends the asking until the page is opened again. */
  const holdBack = useCallback((problem: Partial<SpotifyProblemBody>, atLeast: number) => {
    const lasts = ["quota", "not_allowed", "reconnect"].includes(problem.problem ?? "");
    askAgainAt.current = lasts ? Infinity : Date.now() + Math.max(atLeast, (problem.retryAfterSeconds ?? 0) * 1000);
    if (lasts) setNow(null);
  }, []);

  /** Asks what Spotify does, more than once while the answer is not yet as `settled` wants it, and then again after a while. */
  const ask = useCallback(async function ask(settled: (now: Playback) => boolean = () => true, waits = [0]) {
    const mine = ++round.current;
    clearTimeout(timer.current);
    let known: Playback | null = null;
    for (const wait of waits) {
      if (wait) await sleep(wait);
      if (mine !== round.current || document.hidden) return; // the page asks again when it is looked at
      if (askAgainAt.current > Date.now()) break;
      const { answer, problem } = await call("now");
      if (mine !== round.current) return;
      known = answer;
      if (problem) { // nobody asked for this, so it fails in silence
        holdBack(problem, WHILE_QUIET_MS);
        if (failures.current++) setNow(null); // once can happen, but after that nobody knows what plays
        break;
      }
      failures.current = 0;
      if (settled(answer)) break;
    }
    if (known) setNow({ ...known, at: Date.now() });
    const wait = Math.max(pauseAfter(known), askAgainAt.current - Date.now());
    if (wait < Infinity) timer.current = setTimeout(() => void ask(), wait);
  }, [holdBack]);

  const stop = useCallback(() => {
    round.current++;
    clearTimeout(timer.current);
  }, []);

  const isWatched = watchers > 0;
  useEffect(() => {
    if (!isWatched) return;
    const look = () => { if (!document.hidden) void ask(); };
    look();
    document.addEventListener("visibilitychange", look);
    return () => {
      stop();
      document.removeEventListener("visibilitychange", look);
    };
  }, [isWatched, ask, stop]);

  const watch = useCallback(() => {
    setWatchers((count) => count + 1);
    return () => setWatchers((count) => count - 1);
  }, []);

  const tell = useCallback(async (command: Command, body: object, settled: (now: Playback) => boolean, url?: string) => {
    const mine = ++round.current;
    clearTimeout(timer.current);
    setMessage(null);
    const { problem } = await call(command, body);
    if (problem) {
      const free = problem.reason === "PREMIUM_REQUIRED";
      if (free) setNeedsPremium(true);
      else if (problem.problem === "quota" || problem.problem === "slow_down" || problem.problem === "reconnect") holdBack(problem, 0);
      setMessage(problem.problem === "reconnect" ? { text: "Your connection to Spotify has ended", reconnect: true }
        : { text: free ? "Playing from here needs Spotify Premium" : url ? "Spotify did not start it" : "Spotify did not do that", url });
    }
    if (mine === round.current) await (problem ? ask() : ask(settled, SETTLES_MS));
  }, [ask, holdBack]);

  const start = useCallback(async (uri: string, url: string) => {
    putAway(false);
    setStarting(url);
    const device = now?.startsOn, before = now?.item?.uri;
    await tell("play", { uri, device }, (next) => next.isPlaying && (next.item?.uri !== before || next.item?.uri === uri), url);
    setStarting((current) => (current === url ? null : current));
  }, [now, tell]);

  const control = useCallback((command: Command, shown: Partial<Playback> = {}, body: object = {}, wait = 0) => {
    round.current++; // an answer that is on its way is older than this
    const before = now?.item?.uri;
    setNow((known) => known && { ...known, position: positionOf(known), at: Date.now(), ...shown });
    clearTimeout(sliders.current[command]);
    const send = () => void tell(command, body, (next) =>
      command === "next" || command === "previous" ? next.item?.uri !== before : shown.isPlaying === undefined || next.isPlaying === shown.isPlaying);
    if (wait) sliders.current[command] = setTimeout(send, wait);
    else send();
  }, [now, tell]);

  const dismissMessage = useCallback(() => setMessage(null), []);

  return (
    <Context.Provider value={{
      now, startsOn: needsPremium ? null : now?.startsOn ?? null, needsPremium, starting, message, dismissMessage, isAway, putAway, start, control, watch,
      isPWA: false, playbackPreference: null, setPlaybackPreference: () => {},
    }}>
      {children}
    </Context.Provider>
  );
}
