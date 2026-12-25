"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { PlayerView } from "@/components/ui/player-view";
import { useIsMobile } from "@/hooks/use-mobile";
import { usePlayerPopout } from "@/hooks/use-player-popout";
import { useSpotifyPlayer } from "@/lib/spotify/player-context";

const REST_MS = 500; // between two presses on the same player, which would otherwise cancel each other out at Spotify
const SETTLE_MS = 300; // a slider only tells Spotify where it stopped

/** Tells the page how much room the player takes above the floating bar, or at the bottom of a computer's screen. */
function takeRoom(player: HTMLElement | null) {
  if (!player) return;
  const page = document.documentElement;
  const measure = () => {
    const bar = document.getElementById("bottom-nav"); // both stand in the dock. Beside each other, the player takes no room of its own
    const above = bar?.offsetHeight ? bar.offsetTop - player.offsetTop : player.offsetHeight;
    page.style.setProperty("--player", `${Math.max(0, Math.round(above))}px`);
  };
  const observer = new ResizeObserver(measure);
  observer.observe(player);
  window.addEventListener("resize", measure);
  return () => {
    observer.disconnect();
    window.removeEventListener("resize", measure);
    page.style.removeProperty("--player");
  };
}

/** What plays, at the foot of every signed-in page. Belongs in the dock of the frame, before the phone's floating bar. */
export function FloatingPlayer() {
  const player = useSpotifyPlayer();
  const { status, message, item, isPlaying, position, duration, spotifyUrl, seek, setVolume, stopAndHide, checkElsewhere, isPWA } = player;
  const isMobile = useIsMobile();
  const [open, setOpen] = useState(false);
  const report = [item?.uri, position, isPlaying, duration].join();
  const [time, setTime] = useState({ report, at: position, flows: false });
  if (time.report !== report) setTime({ report, at: position, flows: false });
  const [level, setLevel] = useState<number | null>(null); // while the slider is ahead of the player
  const volume = level ?? player.volume;
  const [isPlayerHidden, setIsPlayerHidden] = useState(() => typeof window !== "undefined" && localStorage.getItem("floating-player-visible") === "false");
  const { popout, open: openPopout, close: closePopout, error: popoutError, supported } = usePlayerPopout();
  const start = useRef({ at: position, since: 0 });
  const loudness = useRef(player.volume || 0.5); // to go back to after a mute
  const restsUntil = useRef(0);
  const seekTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const volumeTimer = useRef<ReturnType<typeof setTimeout>>(undefined);

  const isElsewhere = status === "elsewhere";
  const isVisible = (item !== null || status === "loading") && !(isMobile && isPlayerHidden && isElsewhere);

  // Listen for visibility changes from settings
  useEffect(() => {
    const handleVisibilityChange = (event: Event) => {
      const { visible } = (event as CustomEvent<{ visible: boolean }>).detail;
      setIsPlayerHidden(!visible);
      if (isMobile && !visible) void stopAndHide();
    };
    window.addEventListener("player-visibility-change", handleVisibilityChange);
    return () => window.removeEventListener("player-visibility-change", handleVisibilityChange);
  }, [isMobile, stopAndHide]);

  // Leaving the signed-in pages takes the player away, and Spotify forbids music without one
  useEffect(() => () => void stopAndHide(), [stopAndHide]);

  // Nobody sees it, so stop asking Spotify about the other device
  useEffect(() => {
    if (isMobile && isPlayerHidden && isElsewhere) void stopAndHide();
  }, [isMobile, isPlayerHidden, isElsewhere, stopAndHide]);

  useEffect(() => {
    if (!isVisible) closePopout();
  }, [isVisible, closePopout]);

  useEffect(() => {
    if ((isMobile || isPWA) && !isPlayerHidden) void checkElsewhere();
  }, [isMobile, isPWA, isPlayerHidden, checkElsewhere]);

  // Counts on from the last report. By the clock, because a browser slows down timers in a tab that nobody looks at.
  useEffect(() => {
    start.current = { at: position, since: Date.now() };
    if (!isPlaying) return;
    const timer = setInterval(() => setTime((before) => ({ ...before, at: Math.min(duration, start.current.at + Date.now() - start.current.since), flows: true })), 1000);
    return () => clearInterval(timer);
  }, [position, item?.uri, isPlaying, duration]);

  useEffect(() => () => {
    clearTimeout(seekTimer.current);
    clearTimeout(volumeTimer.current);
  }, []);

  const press = (action: () => Promise<void>) => () => {
    if (Date.now() < restsUntil.current) return;
    restsUntil.current = Date.now() + REST_MS;
    void action();
  };

  const seekTo = (at: number) => {
    start.current = { at, since: Date.now() };
    setTime({ report, at, flows: false });
    clearTimeout(seekTimer.current);
    seekTimer.current = setTimeout(() => void seek(at), SETTLE_MS);
  };

  const changeVolume = (wanted: number, wait = SETTLE_MS) => {
    if (wanted) loudness.current = wanted;
    setLevel(wanted);
    clearTimeout(volumeTimer.current); // a slider that has not settled yet must not undo a mute
    volumeTimer.current = setTimeout(() => void setVolume(wanted).then(() => setLevel(null)), wait);
  };

  const close = useCallback(() => {
    setOpen(false);
    void stopAndHide();
  }, [stopAndHide]);

  const says = message && status === "reconnect" ? "Your connection to Spotify has ended" : message ?? popoutError; // what to do is the link under it
  const words = says && (
    <div className="player-says">
      <p role="alert">{says}</p>
      {message && (
        <div className="player-ways"> {/* the song itself links to Spotify already, so this is only for when it cannot play here */}
          {status === "reconnect" && <a href="/auth/callback?action=login">Connect again</a>}
          {spotifyUrl && (!isVisible || status === "failed" || status === "not_premium") && <a href={spotifyUrl} target="_blank" rel="noopener noreferrer">Open Spotify</a>}
          {!isVisible && <button type="button" onClick={close}>Close</button>}
        </div>
      )}
    </div>
  );

  // A start that failed has no song to show, but the person has to read why.
  if (!isVisible) return message ? <div ref={takeRoom} className="player">{words}</div> : null;

  const view = (
    <PlayerView
      {...player} time={time.at} flows={time.flows} volume={volume} open={open} inWindow={!!popout} onOpen={setOpen}
      onToggle={press(player.togglePlay)} onPrevious={press(player.previousTrack)} onNext={press(player.nextTrack)} onSeek={seekTo}
      onVolume={changeVolume} onMute={() => changeVolume(volume ? 0 : loudness.current, 0)} onPlayHere={() => void player.playHere()}
      onClose={close} onWindow={popout ? closePopout : supported && !isElsewhere ? openPopout : undefined}
    >
      {words}
    </PlayerView>
  );
  return popout ? createPortal(view, popout.document.body) : <div ref={takeRoom} className="player-place">{view}</div>;
}
