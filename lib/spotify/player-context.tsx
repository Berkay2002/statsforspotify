"use client";

import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { toast } from "sonner";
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
  /** Brings it back from the menu under their name, or says why there is nothing to show. */
  bringBack: () => void;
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
const REST_MS = 500;
const SETTLES_MS = [500, 1000, 2000]; // Spotify can need a moment before its answer shows what it was told

export const positionOf = (now: Now, clock = Date.now()) => (now.isPlaying ? Math.min(now.duration, now.position + Math.max(0, clock - now.at)) : now.position);
function pauseAfter(now: Playback | null) {
  if (!now?.item) return WHILE_QUIET_MS;
  if (!now.isPlaying) return WHILE_PAUSED_MS;
  const rest = now.duration - now.position; // an advert has no length, and a song that has ended has nothing left
  return rest > 0 ? Math.min(WHILE_PLAYING_MS, rest + 1000) : WHILE_PLAYING_MS;
}
/** For a button whose second press takes back the first, such as play and pause: a double press on it is one press. Says whether to pass over this one. */
export function useRest() {
  const until = useRef(0);
  return useCallback(() => {
    if (Date.now() < until.current) return true;
    until.current = Date.now() + REST_MS;
    return false;
  }, []);
}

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
  const isAwaited = useRef(false); // somebody asked to see what plays, and hears it when that is nothing
  const queue = useRef<Promise<unknown>>(Promise.resolve()); // Spotify may turn around two commands that are on their way at once
  const doubt = useRef<((now: Playback) => boolean) | null>(null); // what would prove the message on the screen untrue

  /** Spotify said no. A problem that lasts ends the asking until the page is opened again. */
  const holdBack = useCallback((problem: Partial<SpotifyProblemBody>, atLeast: number) => {
    const lasts = ["quota", "not_allowed", "reconnect"].includes(problem.problem ?? "");
    askAgainAt.current = lasts ? Infinity : Date.now() + Math.max(atLeast, (problem.retryAfterSeconds ?? 0) * 1000);
    if (lasts) setNow(null);
  }, []);

  /** Asks what Spotify does, more than once while the answer is not yet as `settled` wants it, and then again after a while. */
  const ask = useCallback(async function ask(settled: (now: Playback) => boolean = () => true, waits = [0]): Promise<"settled" | "not settled" | "no answer" | "replaced"> {
    const mine = ++round.current;
    clearTimeout(timer.current);
    let known: Playback | null = null;
    for (const wait of waits) {
      if (wait) await sleep(wait);
      if (mine !== round.current || document.hidden) return "replaced"; // the page asks again when it is looked at
      if (askAgainAt.current > Date.now()) break;
      const { answer, problem } = await call("now");
      if (mine !== round.current) return "replaced";
      known = answer;
      if (problem) { // nobody asked for this, so it fails in silence
        holdBack(problem, doubt.current ? WHILE_PLAYING_MS : WHILE_QUIET_MS);
        if (failures.current++) setNow(null); // once can happen, but after that nobody knows what plays
        break;
      }
      failures.current = 0;
      if (doubt.current?.(answer)) {
        doubt.current = null;
        setMessage(null);
      }
      if (settled(answer)) break;
    }
    if (known) setNow({ ...known, at: Date.now() });
    if (isAwaited.current && !known?.item) toast(known ? "Nothing is playing in your Spotify" : "Spotify is not answering");
    isAwaited.current = false;
    const wait = Math.max(doubt.current ? Math.min(WHILE_PLAYING_MS, pauseAfter(known)) : pauseAfter(known), askAgainAt.current - Date.now());
    if (wait < Infinity) timer.current = setTimeout(() => void ask(), wait);
    return !known ? "no answer" : settled(known) ? "settled" : "not settled";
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

  /** `settled` is how the person hears that it was done. Without it only the failure of the command itself counts. */
  const tell = useCallback(async (command: Command, body: object, settled?: (now: Playback) => boolean, url?: string | null) => {
    const mine = ++round.current;
    clearTimeout(timer.current);
    setMessage(null);
    doubt.current = null;
    const sent = queue.current.then(() => call(command, body));
    queue.current = sent;
    const { problem } = await sent;
    if (!problem) {
      askAgainAt.current = 0; // it answers again
      if (mine === round.current) await ask(settled, SETTLES_MS);
      return;
    }
    doubt.current = settled ?? null;
    let text = url ? "Spotify did not start it" : "Spotify did not do that";
    if (!problem.problem) { // no answer in time, so perhaps it was done all the same
      const outcome = await ask(settled, SETTLES_MS);
      if (outcome === "settled" || outcome === "replaced") return;
      if (outcome === "no answer") text = "Spotify is not answering";
    } else if (problem.reason === "PREMIUM_REQUIRED") {
      setNeedsPremium(true);
      text = "Playing from here needs Spotify Premium";
    } else if (["quota", "slow_down", "reconnect"].includes(problem.problem)) holdBack(problem, 0);
    setMessage(problem.problem === "reconnect" ? { text: "Your connection to Spotify has ended", reconnect: true } : { text, url: url ?? undefined });
    if (problem.problem && mine === round.current) await ask();
  }, [ask, holdBack]);

  const start = useCallback(async (uri: string, url: string) => {
    putAway(false);
    setStarting(url);
    const device = now?.startsOn, before = now?.item?.uri;
    await tell("play", { uri, device }, (next) => next.isPlaying && (next.item?.uri !== before || next.item?.uri === uri), url);
    setStarting((current) => (current === url ? null : current));
  }, [now, tell]);

  const control = useCallback((command: Command, shown: Partial<Playback> = {}, body: object = {}, wait = 0) => {
    const slides = command === "seek" || command === "volume";
    round.current++; // an answer that is on its way is older than this
    const before = now?.item?.uri;
    setNow((known) => known && { ...known, position: positionOf(known), at: Date.now(), ...shown });
    clearTimeout(sliders.current[command]);
    const send = () => void tell(command, body, slides ? undefined : (next) =>
      command === "next" || command === "previous" ? next.item?.uri !== before : next.isPlaying === shown.isPlaying, command === "play" ? now?.item?.url : null);
    if (wait) sliders.current[command] = setTimeout(send, wait);
    else send();
  }, [now, tell]);

  const bringBack = useCallback(() => {
    isAwaited.current = true;
    putAway(false);
    if (isWatched) void ask(); // otherwise the bar asks as soon as it is there
  }, [ask, isWatched]);

  const dismissMessage = useCallback(() => {
    doubt.current = null;
    setMessage(null);
  }, []);

  return (
    <Context.Provider value={{
      now, startsOn: needsPremium ? null : now?.startsOn ?? null, needsPremium, starting, message, dismissMessage, isAway, putAway, bringBack, start, control, watch,
      isPWA: false, playbackPreference: null, setPlaybackPreference: () => {},
    }}>
      {children}
    </Context.Provider>
  );
}
