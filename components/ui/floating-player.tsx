"use client";

import React, { useState, useEffect, useRef, useCallback } from "react";
import { createPortal } from "react-dom";
import { motion, AnimatePresence } from "framer-motion";
import Image from "next/image";
import { Button } from "@/components/ui/button";
import {
  Play,
  Pause,
  SkipBack,
  SkipForward,
  Volume2,
  VolumeX,
  Minimize2,
  Maximize2,
  Music,
  GripVertical,
  PictureInPicture2,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { useSpotifyPlayer } from "@/lib/spotify/player-context";
import { useIsMobile } from "@/hooks/use-mobile";
import { usePlayerPosition } from "@/hooks/use-player-position";
import { usePlayerPopout } from "@/hooks/use-player-popout";
import { PipPlayer } from "@/components/ui/pip-player";

const formatTime = (ms: number = 0) => {
  const seconds = Math.floor(ms / 1000);
  const minutes = Math.floor(seconds / 60);
  const remainingSeconds = seconds % 60;
  return `${minutes}:${remainingSeconds.toString().padStart(2, "0")}`;
};

function PlayerLinks({ needsReconnect, spotifyUrl }: { needsReconnect: boolean; spotifyUrl: string | null }) {
  return (
    <div className="flex gap-4 text-xs text-white underline">
      {needsReconnect && <a href="/auth/callback?action=login">Connect Spotify again</a>}
      {spotifyUrl && <a href={spotifyUrl} target="_blank" rel="noopener noreferrer">Open Spotify</a>}
    </div>
  );
}

interface FloatingPlayerProps {
  className?: string;
}

export const FloatingPlayer: React.FC<FloatingPlayerProps> = ({ className }) => {
  const {
    status,
    message,
    item,
    isPlaying,
    position,
    duration,
    volume,
    allowed,
    deviceName,
    spotifyUrl,
    togglePlay,
    nextTrack,
    previousTrack,
    seek,
    setVolume,
    playHere,
    stopAndHide,
    isPWA,
    checkElsewhere,
  } = useSpotifyPlayer();

  const isMobile = useIsMobile();
  const [isMinimized, setIsMinimized] = useState(() => {
    if (typeof window === 'undefined') return false;
    const saved = localStorage.getItem('floating-player-minimized');
    return saved === 'true';
  });
  const [showPopoutOptions, setShowPopoutOptions] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const [savedVolume, setSavedVolume] = useState(0.5);
  const [isPlayerHidden, setIsPlayerHidden] = useState(() => {
    if (typeof window === 'undefined') return false;
    const saved = localStorage.getItem('floating-player-visible');
    return saved !== null ? saved === 'false' : false;
  });
  const playerRef = useRef<HTMLDivElement>(null);
  const [localPosition, setLocalPosition] = useState(0);
  const [isActionCooldown, setIsActionCooldown] = useState(false);
  const seekTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const volumeTimeoutRef = useRef<NodeJS.Timeout | null>(null);

  const isElsewhere = status === "elsewhere";

  // Listen for visibility changes from settings
  useEffect(() => {
    const handleVisibilityChange = (event: CustomEvent<{ visible: boolean }>) => {
      setIsPlayerHidden(!event.detail.visible);
      if (isMobile && !event.detail.visible) void stopAndHide();
    };

    window.addEventListener('player-visibility-change', handleVisibilityChange as EventListener);
    return () => {
      window.removeEventListener('player-visibility-change', handleVisibilityChange as EventListener);
    };
  }, [isMobile, stopAndHide]);

  // Leaving the signed-in pages takes the player away, and Spotify forbids music without one
  useEffect(() => () => void stopAndHide(), [stopAndHide]);

  // Nobody sees it, so stop asking Spotify about the other device
  useEffect(() => {
    if (isMobile && isPlayerHidden && isElsewhere) void stopAndHide();
  }, [isMobile, isPlayerHidden, isElsewhere, stopAndHide]);

  // Derive visibility from track state and user preference (mobile only)
  const { popout, open: openPopout, close: closePopout, error: popoutError } = usePlayerPopout();
  const isVisible = item !== null && !(isMobile && isPlayerHidden && isElsewhere);
  const mobileLayout = isMobile && !popout;
  const { position: playerPosition, isDragging, dragHandleProps } = usePlayerPosition(
    playerRef, isVisible && !isMobile && !popout
  );

  useEffect(() => {
    if (!isVisible) closePopout();
  }, [isVisible, closePopout]);

  // Save minimized state to localStorage when it changes
  useEffect(() => {
    localStorage.setItem('floating-player-minimized', String(isMinimized));
  }, [isMinimized]);

  // Trigger playback check when component mounts on mobile/PWA
  useEffect(() => {
    if ((isMobile || isPWA) && !isPlayerHidden) {
      void checkElsewhere();
    }
  }, [isMobile, isPWA, isPlayerHidden, checkElsewhere]);

  // Sync local position with player state
  useEffect(() => {
    setLocalPosition(position);
  }, [position]);

  // Real-time position updates when playing
  useEffect(() => {
    if (!isPlaying) return;

    const interval = setInterval(() => {
      setLocalPosition((prev) => {
        const next = prev + 1000;
        return next >= duration ? duration : next;
      });
    }, 1000);

    return () => clearInterval(interval);
  }, [isPlaying, duration]);

  // Throttled action handler with cooldown
  const throttledAction = useCallback((action: () => void, cooldownMs: number = 500) => {
    if (isActionCooldown) return;
    
    setIsActionCooldown(true);
    action();
    
    setTimeout(() => {
      setIsActionCooldown(false);
    }, cooldownMs);
  }, [isActionCooldown]);

  // Throttled button handlers
  const handleTogglePlay = useCallback(() => {
    throttledAction(() => togglePlay(), 500);
  }, [throttledAction, togglePlay]);

  const handleNextTrack = useCallback(() => {
    throttledAction(() => nextTrack(), 800);
  }, [throttledAction, nextTrack]);

  const handlePreviousTrack = useCallback(() => {
    throttledAction(() => previousTrack(), 800);
  }, [throttledAction, previousTrack]);

  // Debounced volume handler
  const handleVolumeChange = useCallback((newVolume: number) => {
    // Update UI immediately
    if (newVolume > 0) {
      setIsMuted(false);
      setSavedVolume(newVolume);
    } else {
      setIsMuted(true);
    }
    
    // Debounce API call
    if (volumeTimeoutRef.current) {
      clearTimeout(volumeTimeoutRef.current);
    }
    
    volumeTimeoutRef.current = setTimeout(() => {
      setVolume(newVolume);
    }, 300);
  }, [setVolume]);

  const toggleMute = useCallback(() => {
    throttledAction(() => {
      // A pending slider update must not undo an immediate mute/unmute action.
      if (volumeTimeoutRef.current) clearTimeout(volumeTimeoutRef.current);
      if (isMuted || volume === 0) {
        setVolume(savedVolume || 0.5);
        setIsMuted(false);
      } else {
        setSavedVolume(volume);
        setVolume(0);
        setIsMuted(true);
      }
    }, 400);
  }, [throttledAction, isMuted, savedVolume, volume, setVolume]);

  // Debounced seek handler
  const seekTo = useCallback((newPosition: number) => {
    // Update UI immediately
    setLocalPosition(newPosition);
    
    // Debounce API call
    if (seekTimeoutRef.current) {
      clearTimeout(seekTimeoutRef.current);
    }
    
    seekTimeoutRef.current = setTimeout(() => {
      seek(newPosition);
    }, 300);
  }, [seek]);

  const handleSeek = useCallback((e: React.MouseEvent<HTMLDivElement>) => {
    if (!allowed.seek) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const percentage = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    seekTo(Math.floor(percentage * duration));
  }, [allowed.seek, duration, seekTo]);

  // Cleanup timeouts on unmount
  useEffect(() => {
    return () => {
      if (seekTimeoutRef.current) clearTimeout(seekTimeoutRef.current);
      if (volumeTimeoutRef.current) clearTimeout(volumeTimeoutRef.current);
    };
  }, []);

  if (!isVisible || !item) {
    if (!message) return null;
    // A start that failed has no song to show, but the person has to read why.
    return createPortal(
      <div className="fixed inset-x-3 bottom-24 z-[100] mx-auto max-w-sm space-y-2 rounded-2xl border border-white/10 bg-[#111111] p-4 text-sm text-white shadow-2xl">
        <p role="alert">{message}</p>
        <PlayerLinks needsReconnect={status === "reconnect"} spotifyUrl={spotifyUrl} />
        <Button variant="ghost" size="sm" onClick={() => void stopAndHide()}>Close</Button>
      </div>,
      document.body
    );
  }

  const canToggle = isPlaying ? allowed.pause : allowed.play;
  const progressPercentage = duration > 0 ? (localPosition / duration) * 100 : 0;

  if (popout) {
    return createPortal(
      <PipPlayer
        item={item} allowed={allowed} isPlaying={isPlaying} position={localPosition} duration={duration}
        volume={isMuted ? 0 : volume} disabled={isActionCooldown}
        onTogglePlay={handleTogglePlay} onPrevious={handlePreviousTrack} onNext={handleNextTrack}
        onSeek={seekTo} onVolumeChange={handleVolumeChange} onToggleMute={toggleMute} onReturn={closePopout}
      />,
      popout.document.body
    );
  }

  const widget = (
    <AnimatePresence>
      <motion.div
        ref={playerRef}
        role="region"
        aria-label="Now playing player"
        className={cn(
          "z-[100] bg-[#111111] border border-white/10 shadow-2xl pointer-events-auto",
          "fixed",
          isDragging && "cursor-grabbing",
          mobileLayout ? "inset-x-3 rounded-2xl" : "rounded-2xl",
          !mobileLayout && "w-72 max-w-[calc(100vw-16px)] max-h-[calc(100dvh-16px)] overflow-y-auto",
          className
        )}
        style={mobileLayout ? {
          bottom: 'calc(5.5rem + env(safe-area-inset-bottom, 0px))'
        } : { 
          left: playerPosition.x, 
          top: playerPosition.y 
        }}
        initial={false}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0 }}
        transition={{ type: "spring", stiffness: 300, damping: 30 }}
      >
        <div className="flex items-center gap-1 px-3 pt-2 pb-1">
          {!mobileLayout ? (
            <Button
              variant="ghost"
              className="min-w-0 flex-1 justify-start gap-1 px-1 h-8 text-white/60 cursor-grab active:cursor-grabbing touch-none"
              aria-label="Move player"
              title="Drag to move. Use arrow keys to move, Shift for larger steps, or Home to reset."
              {...dragHandleProps}
            >
              <GripVertical className="h-4 w-4" />
              <span className="text-xs">Now Playing</span>
            </Button>
          ) : (
            <div className="flex flex-1 items-center gap-2 text-xs text-white/60">
              <Music className="h-4 w-4 text-green-500" />Now Playing
            </div>
          )}
          {!mobileLayout && (
            <Button
              variant="ghost" size="icon"
              className="h-8 w-8 text-white/60 hover:text-white"
              aria-label="Desktop player options"
              title="Open desktop player options"
              onClick={() => setShowPopoutOptions(value => !value)}
              aria-expanded={showPopoutOptions}
            >
              <PictureInPicture2 className="h-4 w-4" />
            </Button>
          )}
          <Button
            variant="ghost" size="icon"
            className="h-8 w-8 text-white/60 hover:text-white"
            aria-label={isMinimized ? "Expand player" : "Minimize player"}
            onClick={() => setIsMinimized(value => !value)}
          >
            {isMinimized ? <Maximize2 className="h-3 w-3" /> : <Minimize2 className="h-3 w-3" />}
          </Button>
        </div>
        {showPopoutOptions && !mobileLayout && (
          <div className="mx-3 my-2 space-y-2 rounded-lg bg-white/5 p-3 text-xs text-white/70">
            <p>Keep this player above other apps in a separate window. You can move and resize it. Keep this website tab open.</p>
            <Button className="w-full" size="sm" onClick={openPopout}>Open desktop player</Button>
            {popoutError && <p role="alert">{popoutError}</p>}
          </div>
        )}

        <motion.div
          className="relative z-10 p-4 pt-2"
          initial={false}
          animate={{ height: isMinimized ? "auto" : "auto" }}
        >
          <div className="flex flex-col gap-4">
            {/* Track Info */}
            <div className="flex items-center gap-3">
              <div className={cn("relative shrink-0 rounded-lg overflow-hidden bg-white/10", isMinimized ? "h-12 w-12" : "h-14 w-14")}>
                {item.coverUrl ? (
                  <Image
                    src={item.coverUrl}
                    alt={item.album?.name ?? item.name}
                    fill
                    className="object-cover"
                    sizes="56px"
                  />
                ) : (
                  <div className="h-full w-full flex items-center justify-center bg-linear-to-br from-green-500 to-green-600">
                    <Music className="h-6 w-6 text-white" />
                  </div>
                )}
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-sm font-medium text-white truncate">{item.name}</p>
                <p className="text-xs text-white/60 truncate">{item.artists.map(a => a.name).join(", ")}</p>
              </div>
              {isMinimized && !isElsewhere && (
                <div className="flex items-center gap-2 ml-4">
                  <Button
                    size="icon"
                    className="h-8 w-8 rounded-full bg-green-500 hover:bg-green-600 text-black disabled:opacity-50 disabled:cursor-not-allowed"
                    aria-label={isPlaying ? "Pause" : "Play"}
                    onClick={handleTogglePlay}
                    disabled={isActionCooldown || !canToggle}
                  >
                    {isPlaying ? (
                      <Pause className="h-4 w-4" />
                    ) : (
                      <Play className="h-4 w-4 fill-current" />
                    )}
                  </Button>

                </div>
              )}
            </div>

            {message && <p role="alert" className="text-xs text-white">{message}</p>}
            {isElsewhere && (
              <div className="flex items-center justify-between gap-2 text-xs text-white/60">
                <span>Playing on {deviceName ?? "another device"}</span>
                <Button size="sm" onClick={() => void playHere()}>Play here</Button>
              </div>
            )}
            <PlayerLinks needsReconnect={status === "reconnect"} spotifyUrl={spotifyUrl} />

            {/* Minimized Progress Bar */}
            {isMinimized && (
              <div
                className="h-1 bg-white/20 rounded-full cursor-pointer relative overflow-hidden"
                onClick={handleSeek}
              >
                <motion.div
                  className="absolute top-0 left-0 h-full bg-green-500 rounded-full"
                  style={{ width: `${progressPercentage}%` }}
                  initial={{ width: 0 }}
                  animate={{ width: `${progressPercentage}%` }}
                  transition={{ type: "spring", stiffness: 300, damping: 30 }}
                />
              </div>
            )}

            {/* Progress Bar */}
            {!isMinimized && (
              <div className="space-y-1">
                <div
                  className="h-1 bg-white/20 rounded-full cursor-pointer relative overflow-hidden"
                  onClick={handleSeek}
                >
                  <motion.div
                    className="absolute top-0 left-0 h-full bg-green-500 rounded-full"
                    style={{ width: `${progressPercentage}%` }}
                    initial={{ width: 0 }}
                    animate={{ width: `${progressPercentage}%` }}
                    transition={{ type: "spring", stiffness: 300, damping: 30 }}
                  />
                </div>
                <div className="flex items-center justify-between text-xs text-white/60">
                  <span>{formatTime(localPosition)}</span>
                  <span>{formatTime(duration)}</span>
                </div>
              </div>
            )}

            {/* Controls */}
            {!isMinimized && !isElsewhere && (
              <div className="flex items-center justify-center gap-2">
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-8 w-8 text-white/80 hover:text-white disabled:opacity-50 disabled:cursor-not-allowed"
                  aria-label="Previous track"
                  onClick={handlePreviousTrack}
                  disabled={isActionCooldown || !allowed.previous}
                >
                  <SkipBack className="h-4 w-4" />
                </Button>
                <Button
                  size="icon"
                  className="h-10 w-10 rounded-full bg-green-500 hover:bg-green-600 text-black disabled:opacity-50 disabled:cursor-not-allowed"
                  aria-label={isPlaying ? "Pause" : "Play"}
                    onClick={handleTogglePlay}
                  disabled={isActionCooldown || !canToggle}
                >
                  {isPlaying ? (
                    <Pause className="h-5 w-5" />
                  ) : (
                    <Play className="h-5 w-5 fill-current" />
                  )}
                </Button>
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-8 w-8 text-white/80 hover:text-white disabled:opacity-50 disabled:cursor-not-allowed"
                  aria-label="Next track"
                  onClick={handleNextTrack}
                  disabled={isActionCooldown || !allowed.next}
                >
                  <SkipForward className="h-4 w-4" />
                </Button>
              </div>
            )}

            {/* Volume */}
            {!isMinimized && allowed.volume && (
              <div className="flex items-center gap-2">
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-6 w-6 text-white/60 hover:text-white"
                  aria-label={isMuted || volume === 0 ? "Unmute" : "Mute"}
                  onClick={toggleMute}
                >
                  {isMuted || volume === 0 ? (
                    <VolumeX className="h-3 w-3" />
                  ) : (
                    <Volume2 className="h-3 w-3" />
                  )}
                </Button>
                <div className="flex-1 h-1 bg-white/20 rounded-full cursor-pointer relative"
                  onClick={(e) => {
                    const rect = e.currentTarget.getBoundingClientRect();
                    const x = e.clientX - rect.left;
                    const percentage = Math.max(0, Math.min(100, (x / rect.width) * 100));
                    handleVolumeChange(percentage / 100);
                  }}
                >
                  <div
                    className="absolute top-0 left-0 h-full bg-white/60 rounded-full"
                    style={{ width: `${isMuted ? 0 : volume * 100}%` }}
                  />
                </div>
              </div>
            )}
          </div>
        </motion.div>
      </motion.div>
    </AnimatePresence>
  );

  return createPortal(widget, document.body);
};
