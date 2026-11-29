import React, { useEffect, useRef, useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  ChevronDown,
  GripVertical,
  Heart,
  ListMusic,
  MoreVertical,
  Pause,
  Play,
  Repeat,
  Repeat1,
  RotateCw,
  Shuffle,
  SkipBack,
  SkipForward,
  Trash2,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import { useApp } from "../context/AppContext";
import { artworkUrlNowPlaying } from "../utils/artworkUrls";
import { formatDuration } from "../utils/format";
import { triggerLightHaptic } from "../utils/haptics";
import { resolveDropTargetIndex } from "../utils/queueReorder";
import { AnimatedArtworkCanvas } from "./AnimatedArtworkCanvas";
import { Artwork } from "./Artwork";
import { AudioVisualizerCanvas, ReactiveSpectrumBars } from "./AudioVisualizerCanvas";
import { LyricsControlsDialog, LyricsMatchPicker } from "./Modals";
import { SyncedLyricsPanel } from "./SyncedLyricsPanel";

type QueueTab = "queue" | "related";

interface PlayerSeekBarProps {
  currentTime: number;
  maxDuration: number;
  onSeek: (targetSeconds: number) => void;
}

/**
 * Custom tactile seek bar matching PlayerSeekBar.kt & native DHUN desktop:
 * - 3px translucent groove + accent progress fill
 * - 8px solid accent dot (grows to 12px on hover/drag)
 * - Floating scrub bubble above thumb while dragging
 * - Full pointer drag, click-to-seek, and keyboard arrow semantics
 */
const PlayerSeekBar: React.FC<PlayerSeekBarProps> = ({ currentTime, maxDuration, onSeek }) => {
  const trackRef = useRef<HTMLDivElement | null>(null);
  const [dragging, setDragging] = useState(false);
  const [dragSeconds, setDragSeconds] = useState<number | null>(null);

  const displaySeconds = dragSeconds ?? Math.min(currentTime, maxDuration);
  const fraction = maxDuration > 0 ? Math.min(1, Math.max(0, displaySeconds / maxDuration)) : 0;

  const secondsFromClientX = (clientX: number) => {
    const el = trackRef.current;
    if (!el || maxDuration <= 0) return 0;
    const rect = el.getBoundingClientRect();
    const ratio = rect.width > 0 ? Math.min(1, Math.max(0, (clientX - rect.left) / rect.width)) : 0;
    return ratio * maxDuration;
  };

  return (
    <div className="w-full flex flex-col gap-0.5 select-none">
      <div
        ref={trackRef}
        role="slider"
        tabIndex={0}
        aria-label="Seek audio position"
        aria-valuemin={0}
        aria-valuemax={Math.round(maxDuration)}
        aria-valuenow={Math.round(displaySeconds)}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          setDragging(true);
          setDragSeconds(secondsFromClientX(e.clientX));
        }}
        onPointerMove={(e) => {
          if (!dragging) return;
          setDragSeconds(secondsFromClientX(e.clientX));
        }}
        onPointerUp={(e) => {
          if (!dragging) return;
          const next = secondsFromClientX(e.clientX);
          setDragging(false);
          setDragSeconds(null);
          onSeek(next);
        }}
        onPointerCancel={() => {
          setDragging(false);
          setDragSeconds(null);
        }}
        onKeyDown={(e) => {
          if (e.key === "ArrowLeft" || e.key === "ArrowDown") {
            e.preventDefault();
            onSeek(Math.max(0, currentTime - 5));
          } else if (e.key === "ArrowRight" || e.key === "ArrowUp") {
            e.preventDefault();
            onSeek(Math.min(maxDuration, currentTime + 5));
          } else if (e.key === "Home") {
            e.preventDefault();
            onSeek(0);
          } else if (e.key === "End") {
            e.preventDefault();
            onSeek(maxDuration);
          }
        }}
        className="group relative h-8 w-full flex items-center cursor-pointer touch-none"
      >
        {dragging && dragSeconds !== null && (
          <div
            className="pointer-events-none absolute -top-6 -translate-x-1/2 px-2 py-0.5 rounded-md bg-[var(--dhun-accent)] text-[var(--dhun-on-accent)] text-[11px] font-semibold tabular-nums shadow-md"
            style={{ left: `${Math.min(96, Math.max(4, fraction * 100))}%` }}
          >
            {formatDuration(dragSeconds)}
          </div>
        )}

        {/* Groove */}
        <div className="relative w-full h-[3px] group-hover:h-[4px] transition-[height] rounded-full bg-[color-mix(in_srgb,var(--dhun-text)_20%,transparent)] overflow-hidden">
          <div
            className="h-full rounded-full bg-[var(--dhun-accent)]"
            style={{ width: `${fraction * 100}%` }}
          />
        </div>

        {/* Accent thumb dot */}
        <span
          aria-hidden="true"
          className={`pointer-events-none absolute top-1/2 -translate-y-1/2 -translate-x-1/2 rounded-full bg-[var(--dhun-accent)] shadow-sm transition-transform duration-100 ${
            dragging
              ? "w-3.5 h-3.5 scale-110"
              : "w-2.5 h-2.5 group-hover:w-3 group-hover:h-3"
          }`}
          style={{ left: `${fraction * 100}%` }}
        />
      </div>

      <div className="flex justify-between text-[11px] font-medium tabular-nums text-[var(--dhun-text-tertiary)]">
        <span className={dragging ? "text-[var(--dhun-accent)]" : ""}>
          {formatDuration(displaySeconds)}
        </span>
        <span>{formatDuration(maxDuration)}</span>
      </div>
    </div>
  );
};

interface PlayerVolumeBarProps {
  volume: number;
  muted: boolean;
  onToggleMute: () => void;
  onChange: (nextVolume: number) => void;
}

/**
 * Custom tactile volume slider matching the native desktop DHUN player:
 * - Speaker mute icon on left
 * - Soft rounded translucent bar filled in accent
 * - Crisp vertical pill handle at current volume level
 * - Tabular percentage readout (e.g. 60%) on right
 */
const PlayerVolumeBar: React.FC<PlayerVolumeBarProps> = ({
  volume,
  muted,
  onToggleMute,
  onChange,
}) => {
  const trackRef = useRef<HTMLDivElement | null>(null);
  const [dragging, setDragging] = useState(false);

  const effective = muted ? 0 : Math.min(1, Math.max(0, volume));
  const pct = Math.round(effective * 100);

  const volumeFromClientX = (clientX: number) => {
    const el = trackRef.current;
    if (!el) return effective;
    const rect = el.getBoundingClientRect();
    if (rect.width <= 0) return effective;
    return Math.min(1, Math.max(0, (clientX - rect.left) / rect.width));
  };

  return (
    <div className="w-full max-w-[270px] mx-auto flex items-center gap-3 select-none">
      <button
        type="button"
        onClick={onToggleMute}
        aria-label={muted ? "Unmute" : "Mute"}
        className="grid place-items-center w-8 h-8 rounded-full text-[var(--dhun-text-secondary)] hover:text-[var(--dhun-text)] transition-colors shrink-0"
      >
        {muted || effective === 0 ? (
          <VolumeX className="w-4 h-4" />
        ) : (
          <Volume2 className="w-4 h-4" />
        )}
      </button>

      <div
        ref={trackRef}
        role="slider"
        tabIndex={0}
        aria-label="Volume"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={pct}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          setDragging(true);
          onChange(volumeFromClientX(e.clientX));
        }}
        onPointerMove={(e) => {
          if (!dragging) return;
          onChange(volumeFromClientX(e.clientX));
        }}
        onPointerUp={() => setDragging(false)}
        onPointerCancel={() => setDragging(false)}
        onKeyDown={(e) => {
          if (e.key === "ArrowLeft" || e.key === "ArrowDown") {
            e.preventDefault();
            onChange(Math.max(0, effective - 0.05));
          } else if (e.key === "ArrowRight" || e.key === "ArrowUp") {
            e.preventDefault();
            onChange(Math.min(1, effective + 0.05));
          }
        }}
        className="group relative flex-1 h-7 flex items-center cursor-pointer touch-none"
      >
        {/* Soft tinted capsule groove */}
        <div className="relative w-full h-[10px] rounded-full bg-[color-mix(in_srgb,var(--dhun-text)_14%,transparent)] overflow-hidden">
          <div
            className="h-full rounded-l-full"
            style={{
              width: `${pct}%`,
              background: "color-mix(in srgb, var(--dhun-accent) 72%, transparent)",
            }}
          />
        </div>

        {/* Vertical indicator bar matching native desktop slider */}
        <span
          aria-hidden="true"
          className={`pointer-events-none absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-[3.5px] rounded-full bg-[var(--dhun-accent)] shadow-sm transition-all duration-100 ${
            dragging ? "h-6 scale-x-110" : "h-[22px] group-hover:h-6"
          }`}
          style={{ left: `${pct}%` }}
        />
      </div>

      <span className="w-9 text-right text-[11px] font-medium tabular-nums text-[var(--dhun-text-secondary)] shrink-0">
        {pct}%
      </span>
    </div>
  );
};

export const FullPlayer: React.FC = () => {
  const {
    currentTrack,
    isPlayerExpanded,
    setPlayerExpanded,
    queueSheetOpen,
    setQueueSheetOpen,
    playbackStatus,
    playbackError,
    streamNotice,
    retryPlayback,
    analyserNode,
    resolvedTheme,
    currentTime,
    duration,
    seekTo,
    togglePlayPause,
    nextTrack,
    prevTrack,
    queue,
    queueIndex,
    playQueue,
    removeQueueItem,
    moveQueueItem,
    suggestions,
    library,
    cycleRepeat,
    toggleShuffle,
    setVolume,
    muted,
    toggleMute,
    isLiked,
    toggleLike,
    openTrackMenu,
    sleepTimerRemainingSec,
    navigate,
  } = useApp();

  const [lyricsDominant, setLyricsDominant] = useState(false);
  const [queueTab, setQueueTab] = useState<QueueTab>("queue");
  const [lyricsControlsOpen, setLyricsControlsOpen] = useState(false);
  const [matchPickerOpen, setMatchPickerOpen] = useState(false);
  const [matchPickerTtml, setMatchPickerTtml] = useState(false);
  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const [dropTarget, setDropTarget] = useState<{
    index: number;
    position: "above" | "below";
  } | null>(null);
  const queueRowRefs = useRef<Array<HTMLLIElement | null>>([]);
  const pointerDragRef = useRef<{
    active: boolean;
    pointerId: number;
    fromIndex: number;
  } | null>(null);
  const [viewport, setViewport] = useState(() => ({
    w: typeof window !== "undefined" ? window.innerWidth : 1024,
    h: typeof window !== "undefined" ? window.innerHeight : 768,
  }));

  useEffect(() => {
    const onResize = () => setViewport({ w: window.innerWidth, h: window.innerHeight });
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);

  useEffect(() => {
    if (dragIndex === null) return;
    const resolveTargetFromY = (
      clientY: number,
    ): { index: number; position: "above" | "below" } => {
      if (queue.length === 0) return { index: 0, position: "above" };
      for (let i = 0; i < queue.length; i += 1) {
        const el = queueRowRefs.current[i];
        if (!el) continue;
        const rect = el.getBoundingClientRect();
        if (clientY <= rect.bottom) {
          const position = clientY < rect.top + rect.height / 2 ? "above" : "below";
          return { index: i, position };
        }
      }
      return { index: queue.length - 1, position: "below" };
    };

    const onPointerMove = (e: PointerEvent) => {
      const state = pointerDragRef.current;
      if (!state || !state.active || state.pointerId !== e.pointerId) return;
      setDropTarget(resolveTargetFromY(e.clientY));
    };

    const finishPointerDrag = (e: PointerEvent, commit: boolean) => {
      const state = pointerDragRef.current;
      if (!state || !state.active || state.pointerId !== e.pointerId) return;
      const from = state.fromIndex;
      const target = resolveTargetFromY(e.clientY);
      pointerDragRef.current = null;
      setDragIndex(null);
      setDropTarget(null);
      if (commit) {
        const dest = resolveDropTargetIndex(from, target.index, target.position, queue.length);
        if (dest !== from) {
          moveQueueItem(from, dest);
          triggerLightHaptic(8);
        }
      }
    };

    const onPointerUp = (e: PointerEvent) => finishPointerDrag(e, true);
    const onPointerCancel = (e: PointerEvent) => finishPointerDrag(e, false);

    window.addEventListener("pointermove", onPointerMove);
    window.addEventListener("pointerup", onPointerUp);
    window.addEventListener("pointercancel", onPointerCancel);
    return () => {
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerup", onPointerUp);
      window.removeEventListener("pointercancel", onPointerCancel);
    };
  }, [dragIndex, moveQueueItem, queue.length]);

  if (!isPlayerExpanded || !currentTrack) return null;

  const isWideLandscape = viewport.w >= 900 && viewport.w > viewport.h;
  const isCompactPortrait = !isWideLandscape && viewport.h <= 660;
  const isPlaying = playbackStatus === "playing";
  const isLoading = playbackStatus === "loading";
  const liked = isLiked(currentTrack.id);
  const maxDuration = Math.max(duration || currentTrack.duration || 1, 1);
  const heroArtUrl = artworkUrlNowPlaying(currentTrack.image || currentTrack.imageSmall);

  const openMatchPicker = (showTtml = false) => {
    setMatchPickerTtml(Boolean(showTtml));
    setMatchPickerOpen(true);
  };

  const handleOpenArtist = (artistId: string) => {
    setPlayerExpanded(false);
    navigate({ name: "artist", id: artistId });
  };

  const handleOpenAlbum = (albumId: string) => {
    setPlayerExpanded(false);
    navigate({ name: "album", id: albumId });
  };

  const renderMetadataRow = () => (
    <div className="w-full flex items-center justify-between gap-3">
      <div className="min-w-0 flex-1 text-left">
        <h2 className="text-[21px] sm:text-[23px] leading-tight font-bold text-[var(--dhun-text)] truncate tracking-tight">
          {currentTrack.title}
        </h2>
        <div className="mt-1 text-sm text-[var(--dhun-text-secondary)] truncate">
          {currentTrack.artists.length > 0 ? (
            currentTrack.artists.map((artist, idx) => (
              <React.Fragment key={`${artist.id || artist.name}-${idx}`}>
                {idx > 0 && <span className="opacity-60"> • </span>}
                {artist.id ? (
                  <button
                    type="button"
                    onClick={() => handleOpenArtist(artist.id)}
                    className="hover:text-[var(--dhun-accent)] hover:underline transition-colors"
                  >
                    {artist.name}
                  </button>
                ) : (
                  <span>{artist.name}</span>
                )}
              </React.Fragment>
            ))
          ) : currentTrack.album.id ? (
            <button
              type="button"
              onClick={() => handleOpenAlbum(currentTrack.album.id)}
              className="hover:text-[var(--dhun-accent)] hover:underline transition-colors"
            >
              {currentTrack.album.name || "Unknown artist"}
            </button>
          ) : (
            <span>{currentTrack.artist || "Unknown artist"}</span>
          )}
        </div>
      </div>

      <div className="flex items-center gap-2 shrink-0">
        <button
          type="button"
          onClick={() => {
            if (lyricsDominant) {
              setLyricsControlsOpen(true);
            } else {
              openTrackMenu(currentTrack);
            }
          }}
          aria-label={lyricsDominant ? "Lyrics controls" : "Track options"}
          className="w-10 h-10 grid place-items-center rounded-full border border-[var(--dhun-glass-edge)] bg-[var(--dhun-chip-bg)] hover:bg-[var(--dhun-chip-bg-hover)] text-[var(--dhun-text)] backdrop-blur-md transition-colors"
        >
          <MoreVertical className="w-[18px] h-[18px]" />
        </button>

        <button
          type="button"
          onClick={() => toggleLike(currentTrack)}
          aria-label={liked ? "Unlike song" : "Like song"}
          className={`w-10 h-10 grid place-items-center rounded-full border border-[var(--dhun-glass-edge)] bg-[var(--dhun-chip-bg)] hover:bg-[var(--dhun-chip-bg-hover)] backdrop-blur-md transition-colors ${
            liked ? "text-[var(--dhun-accent)]" : "text-[var(--dhun-text)]"
          }`}
        >
          <Heart className={`w-[18px] h-[18px] ${liked ? "fill-current" : ""}`} />
        </button>
      </div>
    </div>
  );

  const renderControlCluster = (compact = false) => (
    <div className={`w-full flex flex-col ${compact ? "gap-2.5" : "gap-3.5"}`}>
      {playbackError && (
        <div
          className="w-full px-3.5 py-2 rounded-[var(--dhun-shape-large)] border border-[var(--dhun-glass-edge)] text-xs text-[var(--dhun-error)] flex items-center justify-between gap-2"
          style={{
            background: "color-mix(in srgb, var(--dhun-error-container) 78%, var(--dhun-glass-dialog))",
            backdropFilter: "blur(var(--dhun-blur-sheet))",
            WebkitBackdropFilter: "blur(var(--dhun-blur-sheet))",
          }}
        >
          <span className="truncate text-left flex-1">{playbackError}</span>
          <button
            type="button"
            onClick={retryPlayback}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full border border-[var(--dhun-glass-edge)] bg-[var(--dhun-chip-bg)] text-[var(--dhun-text)] font-medium shrink-0 hover:bg-[var(--dhun-chip-bg-hover)]"
          >
            <RotateCw className="w-3 h-3" />
            <span>Retry</span>
          </button>
        </div>
      )}

      {renderMetadataRow()}

      {!playbackError && streamNotice && (
        <div className="w-full -mt-1.5 flex items-center justify-between gap-2 text-[11px] text-[var(--dhun-text-tertiary)]">
          <span className="truncate text-left flex-1">{streamNotice}</span>
          <button
            type="button"
            onClick={retryPlayback}
            aria-label="Retry primary YouTube Music stream"
            className="inline-flex items-center gap-1 text-[var(--dhun-accent)] hover:underline shrink-0 font-semibold"
          >
            <RotateCw className="w-3 h-3" />
            <span>Retry</span>
          </button>
        </div>
      )}

      {/* Sleek tactile progress bar */}
      <PlayerSeekBar
        currentTime={currentTime}
        maxDuration={maxDuration}
        onSeek={seekTo}
      />

      {/* Bare oversized transport icons (NO card enclosure, NO solid circle disc) */}
      <div className="w-full max-w-[300px] mx-auto flex items-center justify-between px-2">
        <button
          type="button"
          onClick={prevTrack}
          aria-label="Previous track"
          className="grid place-items-center w-12 h-12 rounded-full text-[var(--dhun-text)] hover:bg-[var(--dhun-overlay-hover)] active:scale-95 transition"
        >
          <SkipBack className="w-6 h-6 fill-current" />
        </button>

        <button
          type="button"
          onClick={togglePlayPause}
          aria-label={isPlaying ? "Pause" : "Play"}
          className="grid place-items-center w-14 h-14 rounded-full text-[var(--dhun-text)] hover:bg-[var(--dhun-overlay-hover)] active:scale-95 transition"
        >
          {isLoading ? (
            <span className="w-7 h-7 rounded-full border-[3px] border-[var(--dhun-border-strong)] border-t-[var(--dhun-text)] animate-spin" />
          ) : isPlaying ? (
            <Pause className="w-8 h-8 fill-current" />
          ) : (
            <Play className="w-8 h-8 fill-current ml-0.5" />
          )}
        </button>

        <button
          type="button"
          onClick={nextTrack}
          aria-label="Next track"
          className="grid place-items-center w-12 h-12 rounded-full text-[var(--dhun-text)] hover:bg-[var(--dhun-overlay-hover)] active:scale-95 transition"
        >
          <SkipForward className="w-6 h-6 fill-current" />
        </button>
      </div>

      {/* Volume capsule bar + vertical thumb + percentage readout */}
      {!compact && (
        <PlayerVolumeBar
          volume={library.settings.volume}
          muted={muted}
          onToggleMute={toggleMute}
          onChange={setVolume}
        />
      )}

      {/* Bare bottom action strip (Queue | Shuffle | Repeat | CC) */}
      {!(queueSheetOpen && !isWideLandscape) && (
        <div className="w-full flex items-center justify-between px-1 pt-0.5">
          <button
            type="button"
            onClick={() => {
              triggerLightHaptic(10);
              setQueueSheetOpen((v) => !v);
              setQueueTab("queue");
            }}
            aria-label="Toggle queue sheet"
            aria-pressed={queueSheetOpen}
            className={`grid place-items-center w-11 h-11 rounded-full hover:bg-[var(--dhun-overlay-hover)] transition-colors ${
              queueSheetOpen ? "text-[var(--dhun-accent)]" : "text-[var(--dhun-text-secondary)]"
            }`}
          >
            <ListMusic className="w-[21px] h-[21px]" />
          </button>

          <button
            type="button"
            onClick={toggleShuffle}
            aria-label="Toggle shuffle"
            aria-pressed={library.settings.shuffle}
            className={`grid place-items-center w-11 h-11 rounded-full hover:bg-[var(--dhun-overlay-hover)] transition-colors ${
              library.settings.shuffle ? "text-[var(--dhun-accent)]" : "text-[var(--dhun-text-secondary)]"
            }`}
          >
            <Shuffle className="w-[21px] h-[21px]" />
          </button>

          <button
            type="button"
            onClick={cycleRepeat}
            aria-label={`Repeat mode: ${library.settings.repeat}`}
            className={`grid place-items-center w-11 h-11 rounded-full hover:bg-[var(--dhun-overlay-hover)] transition-colors ${
              library.settings.repeat !== "off"
                ? "text-[var(--dhun-accent)]"
                : "text-[var(--dhun-text-secondary)]"
            }`}
          >
            {library.settings.repeat === "one" ? (
              <Repeat1 className="w-[21px] h-[21px]" />
            ) : (
              <Repeat className="w-[21px] h-[21px]" />
            )}
          </button>

          <button
            type="button"
            onClick={() => {
              setLyricsDominant((v) => !v);
              setQueueSheetOpen(false);
            }}
            aria-label="Toggle synced lyrics"
            aria-pressed={lyricsDominant}
            className={`grid place-items-center w-11 h-11 rounded-full hover:bg-[var(--dhun-overlay-hover)] transition-colors ${
              lyricsDominant
                ? "text-[var(--dhun-accent)]"
                : "text-[var(--dhun-text-secondary)]"
            }`}
          >
            <span
              className={`inline-flex items-center justify-center px-1.5 py-0.5 text-[10px] font-bold tracking-tight rounded-[5px] border-[1.5px] leading-none ${
                lyricsDominant
                  ? "bg-[var(--dhun-accent)] border-[var(--dhun-accent)] text-[var(--dhun-on-accent)]"
                  : "border-current"
              }`}
            >
              CC
            </span>
          </button>
        </div>
      )}
    </div>
  );

  const renderQueuePanelContent = () => (
    <div className="flex-1 min-h-0 flex flex-col">
      {/* Grab pill + Header */}
      <div className="pt-2.5 flex justify-center">
        <div className="w-9 h-1 rounded-full bg-[var(--dhun-glass-edge)]" />
      </div>

      <div className="flex items-center justify-between gap-3 px-5 pt-2 pb-1">
        <span className="text-base font-semibold text-[var(--dhun-text)]">
          {queueTab === "queue" ? "Up next" : "Related"}
        </span>
        <button
          type="button"
          onClick={() => setQueueSheetOpen(false)}
          aria-label="Close queue sheet"
          className="w-9 h-9 grid place-items-center rounded-full border border-[var(--dhun-glass-edge)] bg-[var(--dhun-chip-bg)] hover:bg-[var(--dhun-chip-bg-hover)] text-[var(--dhun-text)]"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Native PanelTabRow (underline + gentle accent tint, no double nested pills) */}
      <div className="grid grid-cols-2 px-3 border-b border-[var(--dhun-border)]">
        {(
          [
            { id: "queue", label: "Queue" },
            { id: "related", label: "Related" },
          ] as const
        ).map((tab) => {
          const selected = queueTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setQueueTab(tab.id)}
              className={`relative flex flex-col items-center justify-center h-11 rounded-t-xl text-sm font-medium transition-colors ${
                selected
                  ? "text-[var(--dhun-text)] bg-[color-mix(in_srgb,var(--dhun-accent)_10%,transparent)]"
                  : "text-[var(--dhun-text-secondary)] hover:text-[var(--dhun-text)]"
              }`}
            >
              <span>{tab.label}</span>
              <span
                aria-hidden="true"
                className={`absolute bottom-0 h-[2px] rounded-full transition-all duration-150 ${
                  selected ? "w-10 bg-[var(--dhun-accent)]" : "w-0 bg-transparent"
                }`}
              />
            </button>
          );
        })}
      </div>

      {queueTab === "queue" && (
        <div className="flex items-center justify-between px-5 pt-3 pb-1.5 text-xs text-[var(--dhun-text-tertiary)]">
          <span>
            {queue.length > 0 ? `${Math.max(1, queueIndex + 1)} of ${queue.length}` : "Empty queue"}
          </span>
          <span>Drag to reorder</span>
        </div>
      )}

      <div className="flex-1 min-h-0 overflow-y-auto px-3 pb-6 pt-1">
        {queueTab === "queue" ? (
          <ul className="flex flex-col gap-0.5" data-testid="queue-reorder-list">
            {queue.map((song, idx) => {
              const isCurr = idx === queueIndex;
              const showDropAbove =
                dropTarget?.index === idx &&
                dropTarget.position === "above" &&
                dragIndex !== null &&
                dragIndex !== idx;
              const showDropBelow =
                dropTarget?.index === idx &&
                dropTarget.position === "below" &&
                dragIndex !== null &&
                dragIndex !== idx;
              return (
                <li
                  key={`${song.id}-${idx}`}
                  ref={(el) => {
                    queueRowRefs.current[idx] = el;
                  }}
                  draggable
                  onDragStart={(e) => {
                    e.dataTransfer.effectAllowed = "move";
                    e.dataTransfer.setData("text/plain", String(idx));
                    setDragIndex(idx);
                    setDropTarget({ index: idx, position: "above" });
                  }}
                  onDragOver={(e) => {
                    e.preventDefault();
                    e.dataTransfer.dropEffect = "move";
                    const rect = e.currentTarget.getBoundingClientRect();
                    const position = e.clientY < rect.top + rect.height / 2 ? "above" : "below";
                    if (dropTarget?.index !== idx || dropTarget?.position !== position) {
                      setDropTarget({ index: idx, position });
                    }
                  }}
                  onDrop={(e) => {
                    e.preventDefault();
                    if (dragIndex !== null) {
                      const rect = e.currentTarget.getBoundingClientRect();
                      const position = e.clientY < rect.top + rect.height / 2 ? "above" : "below";
                      const dest = resolveDropTargetIndex(dragIndex, idx, position, queue.length);
                      if (dest !== dragIndex) {
                        moveQueueItem(dragIndex, dest);
                        triggerLightHaptic(8);
                      }
                    }
                    setDragIndex(null);
                    setDropTarget(null);
                  }}
                  onDragEnd={() => {
                    setDragIndex(null);
                    setDropTarget(null);
                  }}
                  className={`dhun-list-row relative group flex items-center gap-1.5 px-2 py-1.5 rounded-[var(--dhun-shape-large)] transition-all ${
                    isCurr
                      ? "bg-[color-mix(in_srgb,var(--dhun-accent)_14%,transparent)]"
                      : ""
                  } ${dragIndex === idx ? "opacity-55 scale-[0.985]" : ""}`}
                >
                  {isCurr && (
                    <span
                      aria-hidden="true"
                      className="absolute left-0.5 top-2.5 bottom-2.5 w-[3px] rounded-full bg-[var(--dhun-accent)]"
                    />
                  )}
                  {showDropAbove && (
                    <span
                      aria-hidden="true"
                      className="pointer-events-none absolute -top-0.5 left-3 right-3 h-[2px] rounded-full bg-[var(--dhun-accent)]"
                    />
                  )}
                  {showDropBelow && (
                    <span
                      aria-hidden="true"
                      className="pointer-events-none absolute -bottom-0.5 left-3 right-3 h-[2px] rounded-full bg-[var(--dhun-accent)]"
                    />
                  )}

                  <button
                    type="button"
                    aria-label={`Drag to reorder ${song.title}`}
                    onPointerDown={(e) => {
                      if (e.button !== 0 && e.pointerType === "mouse") return;
                      e.preventDefault();
                      pointerDragRef.current = {
                        active: true,
                        pointerId: e.pointerId,
                        fromIndex: idx,
                      };
                      setDragIndex(idx);
                      setDropTarget({ index: idx, position: "above" });
                      triggerLightHaptic(6);
                    }}
                    className="p-1.5 rounded-lg text-[var(--dhun-text-tertiary)] opacity-60 group-hover:opacity-100 hover:bg-[var(--dhun-overlay-hover)] cursor-grab active:cursor-grabbing touch-none shrink-0"
                  >
                    <GripVertical className="w-4 h-4" />
                  </button>

                  <button
                    type="button"
                    onClick={() => playQueue(queue, idx)}
                    className="flex items-center gap-3 flex-1 min-w-0 text-left py-0.5"
                  >
                    <div className="w-10 h-10 rounded-[var(--dhun-shape-small)] overflow-hidden shrink-0">
                      <Artwork src={song.imageSmall || song.image} alt={song.title} label={song.title} size="sm" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div
                        className={`text-sm font-medium truncate ${
                          isCurr ? "text-[var(--dhun-accent)]" : "text-[var(--dhun-text)]"
                        }`}
                      >
                        {song.title}
                      </div>
                      <div className="text-xs text-[var(--dhun-text-secondary)] truncate">
                        {song.artist}
                      </div>
                    </div>
                    <span className="text-xs tabular-nums text-[var(--dhun-text-tertiary)] shrink-0">
                      {formatDuration(song.duration)}
                    </span>
                  </button>

                  <div className="flex items-center shrink-0 opacity-75 group-hover:opacity-100 transition-opacity">
                    <button
                      type="button"
                      disabled={idx === 0}
                      onClick={() => {
                        moveQueueItem(idx, idx - 1);
                        triggerLightHaptic(6);
                      }}
                      aria-label={`Move ${song.title} up`}
                      className="p-1.5 rounded-full text-[var(--dhun-text-secondary)] hover:bg-[var(--dhun-overlay-hover)] disabled:opacity-25"
                    >
                      <ArrowUp className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={idx === queue.length - 1}
                      onClick={() => {
                        moveQueueItem(idx, idx + 1);
                        triggerLightHaptic(6);
                      }}
                      aria-label={`Move ${song.title} down`}
                      className="p-1.5 rounded-full text-[var(--dhun-text-secondary)] hover:bg-[var(--dhun-overlay-hover)] disabled:opacity-25"
                    >
                      <ArrowDown className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => removeQueueItem(idx)}
                      aria-label={`Remove ${song.title} from queue`}
                      className="p-1.5 rounded-full text-[var(--dhun-text-secondary)] hover:text-[var(--dhun-error)] hover:bg-[var(--dhun-overlay-hover)]"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        ) : suggestions.length === 0 ? (
          <p className="text-sm text-[var(--dhun-text-secondary)] px-2 py-8 text-center">
            No related tracks available yet for this song.
          </p>
        ) : (
          <ul className="flex flex-col gap-0.5 pt-2">
            {suggestions.map((song, idx) => (
              <li key={song.id}>
                <button
                  type="button"
                  onClick={() => playQueue(suggestions, idx)}
                  className="dhun-list-row w-full flex items-center gap-3 p-2 rounded-[var(--dhun-shape-large)] text-left"
                >
                  <div className="w-10 h-10 rounded-[var(--dhun-shape-small)] overflow-hidden shrink-0">
                    <Artwork src={song.imageSmall || song.image} alt={song.title} label={song.title} size="sm" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="text-sm font-medium text-[var(--dhun-text)] truncate">
                      {song.title}
                    </div>
                    <div className="text-xs text-[var(--dhun-text-secondary)] truncate">
                      {song.artist}
                    </div>
                  </div>
                  <span className="text-xs tabular-nums text-[var(--dhun-text-tertiary)] shrink-0">
                    {formatDuration(song.duration)}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );

  const renderHeader = () => (
    <header className="relative z-10 w-full px-5 pt-2.5 pb-1 flex flex-col shrink-0">
      {/* Subtle grab handle pill matching native PlayerHeader */}
      <div className="flex justify-center pb-1">
        <span
          aria-hidden="true"
          className="w-9 h-[3.5px] rounded-full bg-[var(--dhun-glass-edge)]"
        />
      </div>

      <div className="flex items-center justify-between gap-3 h-11">
        <button
          type="button"
          onClick={() => {
            triggerLightHaptic(8);
            setPlayerExpanded(false);
          }}
          aria-label="Minimise player"
          className="w-10 h-10 grid place-items-center rounded-full border border-[var(--dhun-glass-edge)] bg-[var(--dhun-chip-bg)] text-[var(--dhun-text)] backdrop-blur-md shadow-sm hover:bg-[var(--dhun-chip-bg-hover)] transition-colors"
        >
          <ChevronDown className="w-5 h-5" />
        </button>

        {/* Bare tracked small-caps NOW PLAYING label (zero enclosing pill box) */}
        <span className="text-[11px] font-semibold tracking-[0.26em] uppercase text-[var(--dhun-text-secondary)] drop-shadow-[0_1px_6px_rgba(0,0,0,0.45)]">
          NOW PLAYING
        </span>

        <div className="min-w-10 flex items-center justify-end gap-2">
          <ReactiveSpectrumBars
            analyser={analyserNode}
            isPlaying={isPlaying}
            sensitivity={library.settings.visualizerSensitivity}
            barCount={5}
            className="h-3.5"
          />
          {sleepTimerRemainingSec !== null && (
            <span className="text-[11px] font-semibold tabular-nums text-[var(--dhun-accent)]">
              {formatDuration(sleepTimerRemainingSec)}
            </span>
          )}
        </div>
      </div>
    </header>
  );

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Full audio player"
      className="fixed inset-0 md:left-[84px] z-40 flex flex-col overflow-hidden bg-[var(--dhun-background)]"
    >
      {/* Apple Music-Style Animated Artwork Canvas + Ambient Scrim + Real-Time Web Audio Visualizer */}
      <div aria-hidden="true" className="absolute inset-0 z-0 overflow-hidden pointer-events-none">
        <AnimatedArtworkCanvas
          artworkUrl={heroArtUrl}
          trackKey={currentTrack.id}
          isPlaying={isPlaying}
          blurPercent={library.settings.backdropBlurPercent}
          brightnessPercent={library.settings.backdropBrightnessPercent}
          resolvedTheme={resolvedTheme}
        />

        {/* Native playerAmbientScrimStops: glowing open middle, rich readability veil at bottom */}
        <div
          className="absolute inset-0"
          style={{
            background:
              "linear-gradient(180deg, color-mix(in srgb, var(--dhun-background) 12%, transparent) 0%, transparent 24%, transparent 50%, color-mix(in srgb, var(--dhun-background) 16%, transparent) 66%, color-mix(in srgb, var(--dhun-background) 42%, transparent) 82%, color-mix(in srgb, var(--dhun-background) 78%, transparent) 100%)",
          }}
        />

        <AudioVisualizerCanvas
          analyser={analyserNode}
          isPlaying={isPlaying}
          themeKey={`${resolvedTheme}-${library.settings.accent}-${currentTrack.id}`}
          sensitivity={library.settings.visualizerSensitivity}
        />

        {lyricsDominant && (
          <div
            className="absolute inset-0 transition-opacity duration-300"
            style={{
              background: "color-mix(in srgb, var(--dhun-background) 42%, transparent)",
            }}
          />
        )}
      </div>

      {/* Main Content */}
      {isWideLandscape ? (
        /* Desktop / Landscape Wide Composition (matching FullPlayerLayoutMode.Wide & desktop screenshot) */
        <div className="relative z-10 flex-1 min-h-0 flex flex-row">
          {/* Left / Center Stage: Overlay Header + Generous Feathered Hero Artwork or Open Lyrics */}
          <div className="relative flex-1 min-w-0 min-h-0 flex flex-col">
            <div className="absolute inset-x-0 top-0 z-20">{renderHeader()}</div>

            <div className="flex-1 min-h-0 flex items-center justify-center px-10 pt-16 pb-10">
              {lyricsDominant ? (
                <div className="w-full h-full max-w-2xl flex flex-col min-h-0">
                  <SyncedLyricsPanel onOpenMatchPicker={openMatchPicker} />
                </div>
              ) : (
                <div
                  className={`dhun-feather-edges w-[min(46vw,58vh,460px)] aspect-square overflow-hidden shrink-0 transition-transform duration-500 ease-out ${
                    isPlaying ? "scale-[1.015]" : "scale-100"
                  }`}
                >
                  <Artwork
                    src={heroArtUrl}
                    alt={currentTrack.title}
                    label={currentTrack.title}
                    size="lg"
                  />
                </div>
              )}
            </div>
          </div>

          {/* Right Bottom-Docked Cardless Control Column (34% width, clamped cleanly) */}
          <div className="w-[clamp(320px,34vw,410px)] shrink-0 flex flex-col justify-end px-8 pb-7">
            {renderControlCluster(false)}
          </div>
        </div>
      ) : (
        /* Portrait / Standard Layout */
        <div className="relative z-10 flex-1 min-h-0 flex flex-col">
          {renderHeader()}

          <div
            className={`w-full max-w-[480px] mx-auto px-6 flex flex-col items-center transition-all duration-300 ${
              queueSheetOpen
                ? "shrink-0 gap-2 pt-1 pb-3"
                : "flex-1 min-h-0 gap-3 pt-1 pb-[calc(18px+env(safe-area-inset-bottom,0px))]"
            }`}
          >
            {/* Hero Stage: Centered Feathered Square Artwork OR Open Cardless Lyrics */}
            {lyricsDominant && !queueSheetOpen ? (
              <div className="flex-1 min-h-[220px] w-full flex flex-col min-w-0">
                <SyncedLyricsPanel onOpenMatchPicker={openMatchPicker} />
              </div>
            ) : queueSheetOpen ? (
              <div className="dhun-feather-edges w-24 h-24 sm:w-28 sm:h-28 aspect-square overflow-hidden shrink-0 transition-all duration-300">
                <Artwork
                  src={heroArtUrl}
                  alt={currentTrack.title}
                  label={currentTrack.title}
                  size="lg"
                />
              </div>
            ) : (
              <div className="flex-1 min-h-0 w-full flex items-center justify-center py-1">
                <div
                  className={`dhun-feather-edges w-full max-w-[min(86vw,44vh,372px)] max-h-full aspect-square overflow-hidden shrink-0 transition-transform duration-300 ${
                    isPlaying ? "scale-[1.015]" : "scale-100"
                  }`}
                >
                  <Artwork
                    src={heroArtUrl}
                    alt={currentTrack.title}
                    label={currentTrack.title}
                    size="lg"
                  />
                </div>
              </div>
            )}

            {renderControlCluster(isCompactPortrait || queueSheetOpen)}
          </div>
        </div>
      )}

      {/* Slide-Over Glass Queue / Related Sheet using DHUN glass tokens */}
      {queueSheetOpen && (
        <div
          className={`fixed inset-0 md:left-[84px] z-30 flex bg-black/40 ${
            isWideLandscape ? "items-stretch justify-end p-3" : "items-end justify-center"
          }`}
          onClick={() => setQueueSheetOpen(false)}
        >
          <div
            role="region"
            aria-label="Up next queue sheet"
            onClick={(e) => e.stopPropagation()}
            className={`dhun-glass-dialog relative overflow-hidden border border-[var(--dhun-glass-edge)] shadow-2xl flex flex-col transition-transform duration-200 ${
              isWideLandscape
                ? "w-full max-w-[400px] h-full rounded-[24px]"
                : "w-full max-w-[560px] h-[min(66dvh,580px)] rounded-t-[28px] border-b-0"
            }`}
            style={{
              background: "var(--dhun-glass-dialog)",
              backdropFilter: "blur(var(--dhun-blur-sheet)) saturate(165%)",
              WebkitBackdropFilter: "blur(var(--dhun-blur-sheet)) saturate(165%)",
            }}
          >
            {renderQueuePanelContent()}
          </div>
        </div>
      )}

      <LyricsControlsDialog
        isOpen={lyricsControlsOpen}
        onClose={() => setLyricsControlsOpen(false)}
        onOpenMatchPicker={openMatchPicker}
      />

      <LyricsMatchPicker
        isOpen={matchPickerOpen}
        onClose={() => setMatchPickerOpen(false)}
        initialShowTtml={matchPickerTtml}
      />
    </div>
  );
};
