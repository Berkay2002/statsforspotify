"use client";

import { useEffect, useRef, useState, type CSSProperties, type ReactNode, type Ref } from "react";
import { ChevronDown, ChevronUp, Pause, Play, SkipBack, SkipForward, Volume2, VolumeX, X } from "lucide-react";
import { Cover } from "@/components/bands/cover";
import { Explicit } from "@/components/bands/band-picture";
import { SpotifyIcon } from "@/components/spotify-logo";
import { changeAndFocus } from "@/lib/focus";
import { recall } from "@/lib/remember";
import { positionOf, useRest, useSpotifyPlayer } from "@/lib/spotify/player-context";
import { clockOf } from "@/lib/spotify/player-state";
import { widthOf } from "@/lib/stats/bands";

const SETTLE_MS = 300;

/** Tells the page how much room the bar takes above the floating bar, or at the bottom of a computer's screen. */
function takeRoom(player: HTMLElement | null) {
  if (!player) return;
  const page = document.documentElement, dock = player.parentElement!, bar = document.getElementById("bottom-nav");
  const measure = () => {
    // Both stand in the dock. Beside each other, the player takes no room of its own
    const above = bar?.offsetHeight ? bar.offsetTop - player.offsetTop : player.offsetHeight;
    page.style.setProperty("--player", `${Math.max(0, Math.round(above))}px`);
    page.style.setProperty("--player-room", `${window.innerHeight - (dock.offsetHeight - player.offsetTop - player.offsetHeight)}px`); // on a phone: from the top of the screen to its foot
    if (player.contains(document.activeElement)) document.activeElement!.scrollIntoView({ block: "nearest" }); // with less room the button in use may have gone out of sight
  };
  const observer = new ResizeObserver(measure);
  observer.observe(player);
  if (bar) observer.observe(bar);
  window.addEventListener("resize", measure);
  return () => {
    observer.disconnect();
    window.removeEventListener("resize", measure);
    page.style.removeProperty("--player");
    page.style.removeProperty("--player-room");
  };
}

/** For the parts that go when Spotify says something new, without a press: a keyboard that was in one goes on at Play, or else in the page. */
function keepKeyboard(part: HTMLElement | null) {
  return () => {
    if (!part?.contains(document.activeElement)) return;
    const play = document.querySelector<HTMLElement>("button.player-play");
    (play && !part.contains(play) ? play : document.getElementById("main"))?.focus();
  };
}

/** A button that stays reachable when Spotify does not allow it, so that it can say why. */
function Key({ label, why, onPress, className = "", children, ...props }: { label: string; why?: string | false; onPress: () => void; className?: string; children: ReactNode; ref?: Ref<HTMLButtonElement>; "aria-expanded"?: boolean }) {
  return (
    <button type="button" {...props} className={`player-key ${className}`} aria-label={label} title={why || label} aria-disabled={!!why || undefined} onClick={() => { if (!why) onPress(); }}>
      {children}
    </button>
  );
}

/**
 * What the person's own Spotify plays, at the foot of every signed-in page, with its buttons. Nothing sounds from here. One song
 * is one band, printed from left to right as it plays, and it ends with the cover. Belongs in the dock, before the phone's floating bar.
 */
export function FloatingPlayer() {
  const { now, needsPremium, message, dismissMessage, isAway, putAway, control, watch } = useSpotifyPlayer();
  const [isHidden, setIsHidden] = useState(() => typeof window !== "undefined" && recall("floating-player-visible") === "false");
  const [open, setOpen] = useState(false);
  const [clock, setClock] = useState(0);
  const loudness = useRef(50); // to go back to after a mute
  const rests = useRest();
  const isShown = !isHidden && !isAway, isPlaying = now?.isPlaying;

  useEffect(() => {
    const onChoice = (event: Event) => { // the choice in the settings
      setIsHidden(!(event as CustomEvent<{ visible: boolean }>).detail.visible);
      putAway(false);
    };
    window.addEventListener("player-visibility-change", onChoice);
    return () => window.removeEventListener("player-visibility-change", onChoice);
  }, [putAway]);

  useEffect(() => (isShown ? watch() : undefined), [isShown, watch]);

  useEffect(() => {
    if (!isPlaying || !isShown) return;
    const timer = setInterval(() => setClock(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [isPlaying, isShown]);

  const closeMessage = () => changeAndFocus(dismissMessage, "button.player-play");
  const words = message && (
    <div ref={keepKeyboard} className="player-says">
      <p role="alert">{message.text}</p>
      <div className="player-ways">
        {message.reconnect && <a href="/auth/callback?action=login">Connect again</a>}
        {message.url && <a href={message.url} target="_blank" rel="noopener noreferrer" onClick={closeMessage}>Open in Spotify</a>}
        <button type="button" onClick={closeMessage}>Close</button>
      </div>
    </div>
  );
  const item = isShown ? now?.item : null;
  // The same three around the message as below, so that it stays, and the keyboard in it, when the song comes or goes
  if (!now || !item) return words && <div ref={takeRoom} className="player-place"><section className="player"><div className="player-parts">{words}</div></section></div>;

  const { duration, allowed, volume, deviceName, isOnSpeaker } = now;
  const time = positionOf(now, clock);
  const why = needsPremium && "Playing from here needs Spotify Premium";
  const press = (...command: Parameters<typeof control>) => () => control(...command);
  const showMore = () => changeAndFocus(() => setOpen(true), ".player-less");
  const showLess = () => changeAndFocus(() => setOpen(false), ".player-expand");
  const setVolume = (percent: number, wait = SETTLE_MS) => {
    if (percent) loudness.current = percent;
    control("volume", { volume: percent }, { percent }, wait);
  };
  const Glyph = isPlaying ? Pause : Play;
  const whyNotToggle = why || (!(isPlaying ? allowed.pause : allowed.play) && "Spotify does not allow this right now");

  // Drawn twice: on the bare band, and on top of that on the ink, which is cut off at the time played. So every letter keeps its contrast.
  const names = (
    <>
      <div className="player-names">
        <p className="player-name" dir="auto" style={{ "--len": widthOf(item.name) + (item.explicit ? 3 : 0) } as CSSProperties}>{item.name}{item.explicit && <> <Explicit /></>}</p>
        {!!item.artists.length && <p className="player-by" dir="auto">{item.artists.map((artist) => artist.name).join(", ")}</p>}
        {(open || isOnSpeaker) && deviceName && <p className="player-by player-where">On {deviceName}</p>}
      </div>
      {(!!duration || !open) && (
        <p className="player-time" aria-hidden>{!!duration && <><span>{clockOf(time)}</span> <span>{clockOf(duration)}</span></>}{!open && <ChevronUp />}</p>
      )}
    </>
  );

  return (
    <div ref={takeRoom} className="player-place">
      <section className="player" aria-label="Your Spotify" data-open={open || undefined} onKeyDown={(event) => { if (open && event.key === "Escape") showLess(); }}>
        <div className="player-parts">
          {words}
          <Key ref={keepKeyboard} label={isPlaying ? "Pause" : "Play"} why={whyNotToggle} onPress={() => { if (!rests()) control(isPlaying ? "pause" : "play", { isPlaying: !isPlaying }); }} className="player-play"><Glyph fill="currentColor" aria-hidden /></Key>
          <div ref={keepKeyboard} className="player-band" data-flows={(isPlaying && clock > now.at) || undefined} style={{ "--played": duration ? time / duration : 0 } as CSSProperties}>
            {!!duration && (
              <input
                ref={keepKeyboard} type="range" className="player-seek" aria-label="Seek" aria-valuetext={`${clockOf(time)} of ${clockOf(duration)}`} min={0} max={duration} step={1000} value={time}
                disabled={!!why || !allowed.seek} onChange={(event) => { const position = Number(event.target.value); control("seek", { position }, { position }, SETTLE_MS); }}
              />
            )}
            {names}
            <div className="player-ink" aria-hidden>
              <span className="player-key player-play" aria-disabled={!!whyNotToggle || undefined}><Glyph fill="currentColor" /></span>
              {names}
            </div>
            {!open && <>
              <button type="button" className="player-expand" aria-label="Show more" aria-expanded={false} onClick={showMore} />
              <button type="button" className="player-caret" tabIndex={-1} aria-hidden onClick={showMore} /> {/* the same for a mouse, over the arrow at the far end of a wide bar */}
            </>}
          </div>
          <div ref={keepKeyboard} className="player-keys">
            {open && <Key label="Previous" why={why || (!allowed.previous && "Spotify does not allow going back from this song")} onPress={press("previous", { position: 0 })}><SkipBack fill="currentColor" aria-hidden /></Key>}
            <Key label="Next" why={why || (!allowed.next && "Spotify does not allow skipping this song")} onPress={press("next", { position: 0 })}><SkipForward fill="currentColor" aria-hidden /></Key>
            {open && <>
              {allowed.volume && !why && (
                <div ref={keepKeyboard} className="player-volume">
                  <Key label={volume ? "Mute" : "Unmute"} onPress={() => { if (volume) loudness.current = volume; setVolume(volume ? 0 : loudness.current, 0); }}>{volume ? <Volume2 aria-hidden /> : <VolumeX aria-hidden />}</Key>
                  <input type="range" aria-label="Volume" min={0} max={100} value={volume} style={{ "--level": volume / 100 } as CSSProperties} onChange={(event) => setVolume(Number(event.target.value))} />
                </div>
              )}
              <Key label="Show less" onPress={showLess} className="player-less" aria-expanded><ChevronDown aria-hidden /></Key>
              <Key label="Put away" onPress={() => changeAndFocus(() => { setOpen(false); putAway(true); })} className="player-close"><X aria-hidden /></Key>
            </>}
          </div>
          {item.url && (
            <a ref={keepKeyboard} className="player-link" href={item.url} target="_blank" rel="noopener noreferrer" aria-label={`Open ${item.name} in Spotify`}>
              <SpotifyIcon /><Cover key={item.coverUrl} src={item.coverUrl} sizes="210px" eager />
            </a>
          )}
        </div>
      </section>
    </div>
  );
}
