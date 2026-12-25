"use client";

import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useSpotifyPlayer } from "@/lib/spotify/player-context";

interface PlaybackPreferenceDialogProps {
  open: boolean;
  onClose: () => void;
  url: string;
  onPlayInApp: () => void;
}

/** Asked once, at the first play in the installed app on a phone. The answer is kept, and can be changed in the settings. */
export function PlaybackPreferenceDialog({ open, onClose, url, onPlayInApp }: PlaybackPreferenceDialogProps) {
  const { setPlaybackPreference } = useSpotifyPlayer();
  return (
    <Dialog open={open} onOpenChange={onClose}>
      <DialogContent aria-describedby={undefined}>
        <DialogHeader><DialogTitle>Where should music play?</DialogTitle></DialogHeader>
        <div className="play-choice">
          {/* The press itself must start the player: a browser stops sound that begins later */}
          <button type="button" className="band-button" onClick={() => { onPlayInApp(); setPlaybackPreference("in-app"); onClose(); }}>Play here</button>
          <a className="band-button" href={url} target="_blank" rel="noopener noreferrer" onClick={() => { setPlaybackPreference("spotify-app"); onClose(); }}>Open Spotify</a>
        </div>
      </DialogContent>
    </Dialog>
  );
}
