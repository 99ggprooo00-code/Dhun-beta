import React, { useEffect, useState } from "react";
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
import { artworkUrlList, artworkUrlNowPlaying } from "../utils/artworkUrls";
import { formatDuration } from "../utils/format";
import { Artwork } from "./Artwork";
import { AudioVisualizerCanvas } from "./AudioVisualizerCanvas";
import { LyricsControlsDialog, LyricsMatchPicker } from "./Modals";
import { SyncedLyricsPanel } from "./SyncedLyricsPanel";

type QueueTab = "queue" | "related";

export const FullPlayer: React.FC = () => {
  const {
    currentTrack,
    isPlayerExpanded,
    setPlayerExpanded,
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
  const [queueSheetOpen, setQueueSheetOpen] = useState(false);
  const [queueTab, setQueueTab] = useState<QueueTab>("queue");
  const [lyricsControlsOpen, setLyricsControlsOpen] = useState(false);
  const [matchPickerOpen, setMatchPickerOpen] = useState(false);
  const [matchPickerTtml, setMatchPickerTtml] = useState(false);
  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const [viewport, setViewport] = useState(() => ({
    w: typeof window !== "undefined" ? window.innerWidth : 1024,
    h: typeof window !== "undefined" ? window.innerHeight : 768,
  }));

  useEffect(() => {
    const onResize = () => setViewport({ w: window.innerWidth, h: window.innerHeight });
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);

  if (!isPlayerExpanded || !currentTrack) return null;

  const isWideLandscape = viewport.w >= 900 && viewport.w > viewport.h;
  const isPlaying = playbackStatus === "playing";
  const isLoading = playbackStatus === "loading";
  const liked = isLiked(currentTrack.id);
  const maxDuration = Math.max(duration || currentTrack.duration || 1, 1);
  const heroArtUrl = artworkUrlNowPlaying(currentTrack.image || currentTrack.imageSmall);
  const sheetBackdropUrl = artworkUrlList(currentTrack.imageSmall || currentTrack.image);

  const openMatchPicker = (showTtml = false) => {
    setMatchPickerTtml(Boolean(showTtml));
    setMatchPickerOpen(true);
  };

  const renderMetadataRow = () => (
    <div className="w-full flex items-center justify-between gap-3">
      <div className="min-w-0 flex-1 text-left">
        <h2 className="text-[20px] sm:text-[22px] leading-tight font-semibold text-[var(--dhun-text)] truncate">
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
                    onClick={() => navigate({ name: "artist", id: artist.id })}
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
              onClick={() => navigate({ name: "album", id: currentTrack.album.id })}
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
          className="w-10 h-10 grid place-items-center rounded-full border border-[var(--dhun-glass-edge)] bg-[var(--dhun-chip-bg)] hover:bg-[var(--dhun-chip-bg-hover)] text-[var(--dhun-text)] backdrop-blur-[var(--dhun-blur-sheet)] transition-colors"
        >
          <MoreVertical className="w-5 h-5" />
        </button>

        <button
          type="button"
          onClick={() => toggleLike(currentTrack)}
          aria-label={liked ? "Unlike song" : "Like song"}
          className={`w-10 h-10 grid place-items-center rounded-full border border-[var(--dhun-glass-edge)] bg-[var(--dhun-chip-bg)] hover:bg-[var(--dhun-chip-bg-hover)] backdrop-blur-[var(--dhun-blur-sheet)] transition-colors ${
            liked ? "text-[var(--dhun-accent)]" : "text-[var(--dhun-text)]"
          }`}
        >
          <Heart className={`w-5 h-5 ${liked ? "fill-current" : ""}`} />
        </button>
      </div>
    </div>
  );

  const renderSeekAndTransport = (compact = false) => (
    <div className={`w-full flex flex-col ${compact ? "gap-2" : "gap-3"}`}>
      {playbackError && (
        <div
          className="w-full px-3 py-2 rounded-[var(--dhun-shape-medium)] border border-[var(--dhun-glass-edge)] text-xs text-[var(--dhun-error)] flex items-center justify-between gap-2"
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

      {!playbackError && streamNotice && (
        <div className="w-full px-2.5 py-1.5 rounded-[var(--dhun-shape-medium)] border border-[var(--dhun-glass-edge)] bg-[var(--dhun-chip-bg)] text-[11px] text-[var(--dhun-text-secondary)] flex items-center justify-between gap-2">
          <span className="truncate text-left flex-1">{streamNotice}</span>
          <button
            type="button"
            onClick={retryPlayback}
            aria-label="Retry primary YouTube Music stream"
            className="inline-flex items-center gap-1 text-[var(--dhun-accent)] hover:underline shrink-0 font-medium"
          >
            <RotateCw className="w-3 h-3" />
            <span>Retry</span>
          </button>
        </div>
      )}

      {/* Seek bar */}
      <div className="w-full flex flex-col gap-1">
        <input
          type="range"
          min={0}
          max={maxDuration}
          step={0.5}
          value={Math.min(currentTime, maxDuration)}
          onChange={(e) => seekTo(Number(e.target.value))}
          aria-label="Seek audio position"
          className="dhun-range w-full h-1.5 cursor-pointer"
        />
        <div className="flex justify-between text-[11px] font-medium tabular-nums text-[var(--dhun-text-tertiary)]">
          <span>{formatDuration(currentTime)}</span>
          <span>{formatDuration(maxDuration)}</span>
        </div>
      </div>

      {/* Bare oversized transport icons (NO accent circle around Play/Pause) */}
      <div className="w-full flex items-center justify-center gap-7 sm:gap-10">
        <button
          type="button"
          onClick={prevTrack}
          aria-label="Previous track"
          className="grid place-items-center w-12 h-12 rounded-full text-[var(--dhun-text)] hover:bg-[var(--dhun-overlay-hover)] active:scale-95 transition"
        >
          <SkipBack className="w-8 h-8 fill-current" />
        </button>

        <button
          type="button"
          onClick={togglePlayPause}
          aria-label={isPlaying ? "Pause" : "Play"}
          className="grid place-items-center w-15 h-15 rounded-full text-[var(--dhun-text)] hover:bg-[var(--dhun-overlay-hover)] active:scale-95 transition"
        >
          {isLoading ? (
            <span className="w-8 h-8 rounded-full border-[3px] border-[var(--dhun-border-strong)] border-t-[var(--dhun-text)] animate-spin" />
          ) : isPlaying ? (
            <Pause className="w-10 h-10 fill-current" />
          ) : (
            <Play className="w-10 h-10 fill-current ml-1" />
          )}
        </button>

        <button
          type="button"
          onClick={nextTrack}
          aria-label="Next track"
          className="grid place-items-center w-12 h-12 rounded-full text-[var(--dhun-text)] hover:bg-[var(--dhun-overlay-hover)] active:scale-95 transition"
        >
          <SkipForward className="w-8 h-8 fill-current" />
        </button>
      </div>

      {/* Slim volume slider */}
      {!compact && (
        <div className="w-full max-w-xs mx-auto flex items-center gap-2.5 pt-0.5">
          <button
            type="button"
            onClick={toggleMute}
            aria-label={muted ? "Unmute" : "Mute"}
            className="grid place-items-center w-8 h-8 rounded-full text-[var(--dhun-text-secondary)] hover:text-[var(--dhun-text)]"
          >
            {muted || library.settings.volume === 0 ? (
              <VolumeX className="w-4 h-4" />
            ) : (
              <Volume2 className="w-4 h-4" />
            )}
          </button>
          <input
            type="range"
            min={0}
            max={1}
            step={0.02}
            value={muted ? 0 : library.settings.volume}
            onChange={(e) => setVolume(Number(e.target.value))}
            aria-label="Volume"
            className="dhun-range flex-1 h-1 cursor-pointer"
          />
        </div>
      )}
    </div>
  );

  const renderBottomActionStrip = () => {
    if (queueSheetOpen && !isWideLandscape) return null;
    return (
      <div className="w-full flex items-center justify-around pt-1 border-t border-[var(--dhun-glass-edge)]/60">
        <button
          type="button"
          onClick={() => {
            setQueueSheetOpen((v) => !v);
            setQueueTab("queue");
          }}
          aria-label="Toggle queue sheet"
          aria-pressed={queueSheetOpen}
          className={`grid place-items-center w-11 h-11 rounded-full hover:bg-[var(--dhun-overlay-hover)] transition-colors ${
            queueSheetOpen ? "text-[var(--dhun-accent)]" : "text-[var(--dhun-text-secondary)]"
          }`}
        >
          <ListMusic className="w-5 h-5" />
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
          <Shuffle className="w-5 h-5" />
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
            <Repeat1 className="w-5 h-5" />
          ) : (
            <Repeat className="w-5 h-5" />
          )}
        </button>

        <button
          type="button"
          onClick={() => {
            setLyricsDominant((v) => !v);
            if (!isWideLandscape) setQueueSheetOpen(false);
          }}
          aria-label="Toggle synced lyrics"
          aria-pressed={lyricsDominant}
          className={`grid place-items-center min-w-11 h-11 px-2 rounded-full transition-colors ${
            lyricsDominant
              ? "text-[var(--dhun-on-accent)]"
              : "text-[var(--dhun-text-secondary)] hover:bg-[var(--dhun-overlay-hover)]"
          }`}
        >
          <span
            className={`inline-flex items-center justify-center px-2 py-0.5 text-[11px] font-bold tracking-tight rounded-md border ${
              lyricsDominant
                ? "bg-[var(--dhun-accent)] border-[var(--dhun-accent)] text-[var(--dhun-on-accent)]"
                : "border-current"
            }`}
          >
            CC
          </span>
        </button>
      </div>
    );
  };

  const renderControlGlassSurface = (compact = false) => (
    <div
      className={`w-full flex flex-col rounded-[28px] border border-[var(--dhun-glass-edge)] shadow-[0_18px_48px_rgba(0,0,0,0.28)] ${
        compact ? "gap-2.5 px-4 py-3" : "gap-3 px-4 py-3.5 sm:px-5 sm:py-4"
      }`}
      style={{
        background: "color-mix(in srgb, var(--dhun-glass-dialog) 72%, transparent)",
        backdropFilter: "blur(var(--dhun-blur-sheet)) saturate(170%)",
        WebkitBackdropFilter: "blur(var(--dhun-blur-sheet)) saturate(170%)",
      }}
    >
      {renderMetadataRow()}
      {renderSeekAndTransport(compact)}
      {renderBottomActionStrip()}
    </div>
  );

  const renderQueuePanelContent = () => (
    <div className="flex-1 min-h-0 flex flex-col">
      {/* Header row inside glass sheet */}
      <div className="flex items-center justify-between gap-3 px-5 pt-3 pb-2">
        <span className="text-base font-semibold text-[var(--dhun-text)]">
          {queueTab === "queue" ? "Up next" : "Related"}
        </span>
        <div className="w-10 h-1 rounded-full bg-[var(--dhun-border-strong)]" />
        <button
          type="button"
          onClick={() => setQueueSheetOpen(false)}
          aria-label="Close queue sheet"
          className="w-8 h-8 grid place-items-center rounded-full border border-[var(--dhun-glass-edge)] bg-[var(--dhun-chip-bg)] hover:bg-[var(--dhun-chip-bg-hover)] text-[var(--dhun-text)]"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Segmented Queue | Related tabs */}
      <div className="px-5 pb-2">
        <div className="grid grid-cols-2 p-1 rounded-full bg-[var(--dhun-chip-bg)] border border-[var(--dhun-glass-edge)]">
          <button
            type="button"
            onClick={() => setQueueTab("queue")}
            className={`h-9 rounded-full text-xs font-semibold transition-colors ${
              queueTab === "queue"
                ? "bg-[var(--dhun-surface-elevated)] text-[var(--dhun-text)] shadow-sm"
                : "text-[var(--dhun-text-secondary)] hover:text-[var(--dhun-text)]"
            }`}
          >
            Queue
          </button>
          <button
            type="button"
            onClick={() => setQueueTab("related")}
            className={`h-9 rounded-full text-xs font-semibold transition-colors ${
              queueTab === "related"
                ? "bg-[var(--dhun-surface-elevated)] text-[var(--dhun-text)] shadow-sm"
                : "text-[var(--dhun-text-secondary)] hover:text-[var(--dhun-text)]"
            }`}
          >
            Related
          </button>
        </div>
      </div>

      {queueTab === "queue" && (
        <div className="flex items-center justify-between px-5 pb-2 text-xs text-[var(--dhun-text-secondary)]">
          <span>
            {queue.length > 0 ? `${Math.max(1, queueIndex + 1)} of ${queue.length}` : "Empty queue"}
          </span>
          <span>Drag to reorder</span>
        </div>
      )}

      <div className="flex-1 min-h-0 overflow-y-auto px-4 pb-6">
        {queueTab === "queue" ? (
          <ul className="flex flex-col gap-1.5">
            {queue.map((song, idx) => {
              const isCurr = idx === queueIndex;
              return (
                <li
                  key={`${song.id}-${idx}`}
                  draggable
                  onDragStart={() => setDragIndex(idx)}
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={() => {
                    if (dragIndex !== null && dragIndex !== idx) {
                      moveQueueItem(dragIndex, idx);
                    }
                    setDragIndex(null);
                  }}
                  onDragEnd={() => setDragIndex(null)}
                  className={`dhun-content-row flex items-center gap-1.5 px-2 py-1.5 rounded-[var(--dhun-shape-large)] ${
                    isCurr
                      ? "border-[var(--dhun-accent)] bg-[color-mix(in_srgb,var(--dhun-accent)_16%,transparent)]"
                      : ""
                  } ${dragIndex === idx ? "opacity-55" : ""}`}
                >
                  <span
                    aria-hidden="true"
                    className="p-1 text-[var(--dhun-text-tertiary)] cursor-grab active:cursor-grabbing"
                  >
                    <GripVertical className="w-4 h-4" />
                  </span>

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

                  <div className="flex items-center shrink-0">
                    <button
                      type="button"
                      disabled={idx === 0}
                      onClick={() => moveQueueItem(idx, idx - 1)}
                      aria-label="Move up"
                      className="p-1.5 rounded-full text-[var(--dhun-text-secondary)] hover:bg-[var(--dhun-overlay-hover)] disabled:opacity-30"
                    >
                      <ArrowUp className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={idx === queue.length - 1}
                      onClick={() => moveQueueItem(idx, idx + 1)}
                      aria-label="Move down"
                      className="p-1.5 rounded-full text-[var(--dhun-text-secondary)] hover:bg-[var(--dhun-overlay-hover)] disabled:opacity-30"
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
          <p className="text-sm text-[var(--dhun-text-secondary)] px-2 py-6 text-center">
            No related tracks available yet for this song.
          </p>
        ) : (
          <ul className="flex flex-col gap-1.5">
            {suggestions.map((song, idx) => (
              <li key={song.id}>
                <button
                  type="button"
                  onClick={() => playQueue(suggestions, idx)}
                  className="dhun-content-row w-full flex items-center gap-3 p-2 rounded-[var(--dhun-shape-large)] text-left"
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

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Full audio player"
      className="fixed inset-0 z-40 flex flex-col overflow-hidden bg-[var(--dhun-background)]"
    >
      {/* Blurred 1024px Artwork Bleed Backdrop + Web Audio API Canvas Visualizer */}
      <div aria-hidden="true" className="absolute inset-0 z-0 overflow-hidden pointer-events-none">
        {heroArtUrl && (
          <div
            className="absolute -inset-1/4 bg-center bg-cover scale-115 transition-all duration-500"
            style={{
              backgroundImage: `url("${heroArtUrl}")`,
              filter: `blur(42px) saturate(165%) brightness(${(library.settings.backdropBrightnessPercent / 100).toFixed(2)})`,
            }}
          />
        )}
        <div
          className="absolute inset-0 transition-opacity duration-300"
          style={{
            background:
              "linear-gradient(180deg, var(--dhun-hero-veil-top), transparent 26%, var(--dhun-hero-veil-bottom) 74%, var(--dhun-glass-strong))",
          }}
        />
        <AudioVisualizerCanvas
          analyser={analyserNode}
          isPlaying={isPlaying}
          themeKey={`${resolvedTheme}-${library.settings.accent}-${currentTrack.id}`}
        />
        {lyricsDominant && (
          <div className="absolute inset-0 bg-black/30 transition-opacity duration-300" />
        )}
      </div>

      {/* Header */}
      <header className="relative z-10 w-full max-w-6xl mx-auto px-5 pt-4 pb-2 flex items-center justify-between gap-3 shrink-0">
        <button
          type="button"
          onClick={() => setPlayerExpanded(false)}
          aria-label="Minimise player"
          className="w-10 h-10 grid place-items-center rounded-full border border-[var(--dhun-glass-edge)] bg-[var(--dhun-glass-dialog)] text-[var(--dhun-text)] backdrop-blur-[var(--dhun-blur-sheet)] shadow-md hover:bg-[var(--dhun-chip-bg-hover)] transition-colors"
        >
          <ChevronDown className="w-5 h-5" />
        </button>

        <span className="px-3.5 py-1.5 rounded-full border border-[var(--dhun-glass-edge)] bg-[var(--dhun-glass-dialog)] backdrop-blur-[var(--dhun-blur-sheet)] shadow-sm text-[11px] font-semibold tracking-[0.22em] uppercase text-[var(--dhun-text)]">
          NOW PLAYING
        </span>

        <div className="w-10 flex justify-end">
          {sleepTimerRemainingSec !== null && (
            <span className="px-2.5 py-1 rounded-full border border-[var(--dhun-glass-edge)] bg-[var(--dhun-glass-dialog)] backdrop-blur-[var(--dhun-blur-sheet)] text-[11px] font-semibold tabular-nums text-[var(--dhun-accent)]">
              {formatDuration(sleepTimerRemainingSec)}
            </span>
          )}
        </div>
      </header>

      {/* Main Content */}
      {isWideLandscape ? (
        /* Landscape 2-Column Layout */
        <div className="relative z-10 flex-1 min-h-0 w-full max-w-6xl mx-auto px-8 pb-6 pt-2 grid grid-cols-[minmax(340px,440px)_1fr] gap-8 items-center">
          <div className="flex flex-col items-center gap-4 min-h-0">
            <div className="dhun-feather-edges w-[min(32vw,310px)] max-h-[310px] aspect-square overflow-hidden shrink-0">
              <Artwork
                src={heroArtUrl}
                alt={currentTrack.title}
                label={currentTrack.title}
                size="lg"
              />
            </div>

            {renderControlGlassSurface(false)}
          </div>

          <div className="h-full max-h-[620px] min-h-[360px] flex flex-col min-w-0">
            {lyricsDominant ? (
              <SyncedLyricsPanel onOpenMatchPicker={openMatchPicker} />
            ) : (
              <div
                className="dhun-glass-dialog relative overflow-hidden flex-1 min-h-0 rounded-[28px] border border-[var(--dhun-glass-edge)] shadow-2xl flex flex-col"
                style={{
                  background: "var(--dhun-glass-dialog)",
                  backdropFilter: "blur(var(--dhun-blur-sheet)) saturate(165%)",
                  WebkitBackdropFilter: "blur(var(--dhun-blur-sheet)) saturate(165%)",
                }}
              >
                {sheetBackdropUrl && (
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute -inset-8 -z-10 bg-cover bg-center opacity-20 blur-2xl"
                    style={{ backgroundImage: `url("${sheetBackdropUrl}")` }}
                  />
                )}
                {renderQueuePanelContent()}
              </div>
            )}
          </div>
        </div>
      ) : (
        /* Portrait / Standard Layout */
        <div className="relative z-10 flex-1 min-h-0 flex flex-col">
          <div
            className={`w-full max-w-md mx-auto px-5 flex flex-col items-center transition-all duration-300 ${
              queueSheetOpen
                ? "shrink-0 gap-2.5 pt-1 pb-2.5"
                : "flex-1 min-h-0 justify-between gap-3 pt-1 pb-[calc(18px+env(safe-area-inset-bottom,0px))]"
            }`}
          >
            {/* Hero Stage: Feathered Sharp Square Artwork OR Card-less Centered Lyrics */}
            {lyricsDominant && !queueSheetOpen ? (
              <div className="flex-1 min-h-[220px] w-full flex flex-col min-w-0">
                <SyncedLyricsPanel onOpenMatchPicker={openMatchPicker} />
              </div>
            ) : (
              <div
                className={`dhun-feather-edges aspect-square overflow-hidden shrink-0 transition-all duration-300 ${
                  queueSheetOpen
                    ? "w-24 h-24 sm:w-28 sm:h-28"
                    : "w-[min(68vw,290px)] sm:w-[min(36vh,320px)]"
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

            {renderControlGlassSurface(queueSheetOpen)}
          </div>

          {/* Slide-up Frosted Queue / Related Sheet */}
          {queueSheetOpen && (
            <div
              className="dhun-glass-dialog relative overflow-hidden flex-1 min-h-[210px] w-full max-w-lg mx-auto rounded-t-[28px] border-t border-x border-[var(--dhun-glass-edge)] shadow-2xl flex flex-col"
              style={{
                background: "var(--dhun-glass-dialog)",
                backdropFilter: "blur(var(--dhun-blur-sheet)) saturate(165%)",
                WebkitBackdropFilter: "blur(var(--dhun-blur-sheet)) saturate(165%)",
              }}
            >
              {sheetBackdropUrl && (
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute -inset-8 -z-10 bg-cover bg-center opacity-25 blur-2xl"
                  style={{ backgroundImage: `url("${sheetBackdropUrl}")` }}
                />
              )}
              {renderQueuePanelContent()}
            </div>
          )}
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
