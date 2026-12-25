import type { CSSProperties, ReactNode } from "react";
import { ChevronDown, Ellipsis, Pause, PictureInPicture2, Play, SkipBack, SkipForward, Undo2, Volume2, VolumeX, X } from "lucide-react";
import { Cover } from "@/components/bands/cover";
import { Explicit } from "@/components/bands/band-picture";
import { SpotifyIcon } from "@/components/spotify-logo";
import type { PlayerItem, PlayerState } from "@/lib/spotify/player-state";
import { widthOf } from "@/lib/stats/bands";

interface PlayerViewProps extends Pick<PlayerState, "status" | "isPlaying" | "duration" | "deviceName" | "allowed" | "spotifyUrl"> {
  /** null while the first song is on its way. */
  item: PlayerItem | null;
  /** Milliseconds, counted on since the last report. */
  time: number;
  /** Whether the time has only gone on, and has not jumped. */
  flows: boolean;
  /** 0 to 1. */
  volume: number;
  /** At rest there is the button, the song, the artist, the time and the cover. Opened, all names in full and every other button. */
  open: boolean;
  /** In the small window of its own. */
  inWindow: boolean;
  onOpen: (open: boolean) => void;
  onToggle: () => void;
  onPrevious: () => void;
  onNext: () => void;
  onSeek: (time: number) => void;
  onVolume: (volume: number) => void;
  onMute: () => void;
  onPlayHere: () => void;
  onClose: () => void;
  /** To the small window and back. Undefined where the browser has none. */
  onWindow?: () => void;
  children?: ReactNode;
}

const clock = (ms: number) => `${Math.floor(ms / 60_000)}:${String(Math.floor(ms / 1000) % 60).padStart(2, "0")}`;

/** A button that stays reachable when Spotify does not allow it, so that it can say why. */
function Key({ label, off, why, onPress, className = "", children }: { label: string; off?: boolean; why?: string; onPress: () => void; className?: string; children: ReactNode }) {
  return (
    <button type="button" className={`player-key ${className}`} aria-label={label} title={off ? why : label} aria-disabled={off || undefined} onClick={() => { if (!off) onPress(); }}>
      {children}
    </button>
  );
}

/**
 * One song as one band: it starts with the button where a rank would stand, is printed from left to right as the song plays, and
 * ends with the cover. The same parts make the strip on a computer and a phone, and the small window.
 */
export function PlayerView({ status, item, isPlaying, time, flows, duration, deviceName, allowed, spotifyUrl, volume, open, inWindow,
  onOpen, onToggle, onPrevious, onNext, onSeek, onVolume, onMute, onPlayHere, onClose, onWindow, children }: PlayerViewProps) {
  const elsewhere = status === "elsewhere";
  const starting = status === "loading";
  const name = item?.name ?? "Starting";
  const where = elsewhere && (deviceName ? `${isPlaying ? "Playing" : "Paused"} on ${deviceName}` : "On another device");
  const Glyph = starting ? Ellipsis : isPlaying && !elsewhere ? Pause : Play;
  const off = !elsewhere && !(isPlaying ? allowed.pause : allowed.play);

  // Drawn twice: on the bare band, and on top of that on the ink, which is cut off at the time played. So every letter keeps its contrast.
  const words = (
    <>
      <div className="player-names">
        <p className="player-name" dir="auto" style={{ "--len": widthOf(name) + (item?.explicit ? 3 : 0) } as CSSProperties}>{name}{item?.explicit && <> <Explicit /></>}</p>
        {!!item?.artists.length && <p className="player-by" dir="auto">{item.artists.map((artist) => artist.name).join(", ")}</p>}
        {where && <p className="player-by">{where}</p>}
      </div>
      {!!duration && !elsewhere && <p className="player-time" aria-hidden><span>{clock(time)}</span> <span>{clock(duration)}</span></p>}
    </>
  );

  return (
    <section className="player" aria-label="Now playing player" data-open={open || undefined} data-window={inWindow || undefined}>
      <div className="player-parts">
        {children}
        <div className="player-band" data-flows={(flows && isPlaying) || undefined} style={{ "--played": duration ? Math.min(1, time / duration) : 0 } as CSSProperties}>
          {!!duration && !elsewhere && (
            <input
              type="range" className="player-seek" aria-label="Seek" aria-valuetext={`${clock(time)} of ${clock(duration)}`}
              min={0} max={duration} step={1000} value={Math.min(time, duration)} disabled={!allowed.seek} onChange={(event) => onSeek(Number(event.target.value))}
            />
          )}
          {item ? <Key label={elsewhere ? "Play here" : isPlaying ? "Pause" : "Play"} off={off} why="Spotify does not allow this right now" onPress={elsewhere ? onPlayHere : onToggle} className="player-play"><Glyph fill="currentColor" aria-hidden /></Key>
            : <span className="player-key player-play"><Glyph aria-hidden /></span>}
          {words}
          {item && !elsewhere && <div className="player-ink" aria-hidden>
            <span className="player-key player-play" aria-disabled={off || undefined}><Glyph fill="currentColor" /></span>
            {words}
          </div>}
          {item && !open && <button type="button" className="player-expand" aria-label="Expand player" onClick={() => onOpen(true)} />}
        </div>
        {item && open && (
          <div className="player-keys">
            {!elsewhere && <>
              <Key label="Previous track" off={!allowed.previous} why="Spotify does not allow going back from this song" onPress={onPrevious}><SkipBack fill="currentColor" aria-hidden /></Key>
              <Key label="Next track" off={!allowed.next} why="Spotify does not allow skipping this song" onPress={onNext}><SkipForward fill="currentColor" aria-hidden /></Key>
            </>}
            {allowed.volume && (
              <div className="player-volume">
                <Key label={volume ? "Mute" : "Unmute"} onPress={onMute}>{volume ? <Volume2 aria-hidden /> : <VolumeX aria-hidden />}</Key>
                <input type="range" aria-label="Volume" min={0} max={1} step={0.01} value={volume} style={{ "--level": volume } as CSSProperties} onChange={(event) => onVolume(Number(event.target.value))} />
              </div>
            )}
            {onWindow && <Key label={inWindow ? "Back to the page" : "Open in a small window"} onPress={onWindow}>{inWindow ? <Undo2 aria-hidden /> : <PictureInPicture2 aria-hidden />}</Key>}
            <Key label={elsewhere ? "Hide player" : "Stop and close"} onPress={onClose} className="player-close"><X aria-hidden /></Key>
            <Key label="Minimize player" onPress={() => onOpen(false)}><ChevronDown aria-hidden /></Key>
          </div>
        )}
        {item && (
          <a className="player-link" href={item.url ?? spotifyUrl ?? "https://open.spotify.com"} target="_blank" rel="noopener noreferrer" aria-label={`Play ${name} on Spotify`}>
            <SpotifyIcon /><Cover key={item.coverUrl} src={item.coverUrl} sizes={inWindow || open ? "400px" : "110px"} eager />
          </a>
        )}
      </div>
    </section>
  );
}
