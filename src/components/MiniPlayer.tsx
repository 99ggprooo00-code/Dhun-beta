import React from "react";
import { Pause, Play, SkipBack, SkipForward } from "lucide-react";
import { useApp } from "../context/AppContext";
import { Artwork } from "./Artwork";
import { ReactiveSpectrumBars } from "./AudioVisualizerCanvas";
import { artworkUrlList } from "../utils/artworkUrls";
import { formatDuration } from "../utils/format";
import { triggerLightHaptic } from "../utils/haptics";

interface MiniPlayerProps {
  mode?: "docked" | "floating";
}

/**
 * AcrylicSurface MiniPlayer matching MiniPlayer.kt & reference screenshots:
 * - Thin top progress bar
 * - Blurred artwork acrylic surface behind controls
 * - 48px artwork, title + truncated "artist · duration", bare |<, tonal play disc, bare >|
 */
export const MiniPlayer: React.FC<MiniPlayerProps> = ({ mode = "floating" }) => {
  const {
    currentTrack,
    playbackStatus,
    currentTime,
    duration,
    analyserNode,
    library,
    togglePlayPause,
    nextTrack,
    prevTrack,
    setPlayerExpanded,
  } = useApp();

  if (!currentTrack) return null;

  const effectiveDuration = duration > 0 ? duration : currentTrack.duration;
  const progress =
    effectiveDuration > 0
      ? Math.min(100, Math.max(0, (currentTime / effectiveDuration) * 100))
      : 0;
  const isPlaying = playbackStatus === "playing";
  const isLoading = playbackStatus === "loading";
  const isError = playbackStatus === "error";
  const stateLabel = isLoading
    ? "Loading"
    : isPlaying
      ? "Playing"
      : isError
        ? "Stream unavailable"
        : "Paused";
  const durationLabel =
    effectiveDuration > 0
      ? mode === "docked"
        ? formatDuration(effectiveDuration)
        : `${formatDuration(currentTime)} / ${formatDuration(effectiveDuration)}`
      : stateLabel;
  const coverUrl =
    currentTrack.imageSmall || currentTrack.image
      ? artworkUrlList(currentTrack.imageSmall || currentTrack.image)
      : "";

  const content = (
    <div
      className={`relative overflow-hidden ${
        mode === "docked"
          ? "rounded-t-[26px]"
          : "rounded-[24px] border border-[var(--dhun-glass-edge)] shadow-2xl"
      }`}
    >
      {/* Blurred Acrylic Background */}
      {coverUrl && (
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-center bg-cover scale-125 pointer-events-none"
          style={{
            backgroundImage: `url("${coverUrl}")`,
            filter: "blur(26px) saturate(150%)",
          }}
        />
      )}
      <div
        aria-hidden="true"
        className="absolute inset-0 pointer-events-none"
        style={{
          background:
            "linear-gradient(180deg, color-mix(in srgb, var(--dhun-background) 40%, transparent) 0%, color-mix(in srgb, var(--dhun-background) 56%, transparent) 100%)",
        }}
      />

      {/* Top hairline progress track */}
      <div className="relative z-10 h-[3px] w-full bg-white/10">
        <div
          className="h-full bg-[var(--dhun-accent)] transition-[width] duration-150"
          style={{ width: `${progress}%` }}
        />
      </div>

      {/* Player Strip */}
      <div className="relative z-10 flex items-center gap-2 px-3 py-2 min-w-0">
        <button
          type="button"
          onClick={() => {
            triggerLightHaptic(10);
            setPlayerExpanded(true);
          }}
          aria-label={`Open full player for ${currentTrack.title}`}
          className="flex items-center gap-3 flex-1 min-w-0 py-0.5 text-left rounded-xl hover:bg-white/5 transition-colors"
        >
          <div className="relative w-12 h-12 rounded-[12px] overflow-hidden shrink-0 shadow-md">
            <Artwork
              src={currentTrack.imageSmall || currentTrack.image}
              alt={currentTrack.title}
              label={currentTrack.title}
              size="sm"
            />
          </div>
          <div className="flex flex-col min-w-0 flex-1">
            <div className="flex items-center gap-2 min-w-0">
              <span className="text-[14px] leading-5 font-semibold truncate text-[var(--dhun-text)]">
                {currentTrack.title}
              </span>
              {isPlaying && (
                <ReactiveSpectrumBars
                  analyser={analyserNode}
                  isPlaying={isPlaying}
                  sensitivity={library.settings.visualizerSensitivity}
                  barCount={4}
                  className="h-3 shrink-0"
                />
              )}
            </div>
            <div className="flex items-center gap-1.5 min-w-0 text-xs leading-4 text-[var(--dhun-text-secondary)]">
              <span className="truncate min-w-0">
                {currentTrack.artist || "Unknown artist"} · {durationLabel}
              </span>
            </div>
          </div>
        </button>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => {
              triggerLightHaptic(10);
              prevTrack();
            }}
            aria-label="Previous track"
            className="grid place-items-center w-9 h-9 rounded-full text-[var(--dhun-text-secondary)] hover:text-[var(--dhun-text)] hover:bg-white/10 transition-colors"
          >
            <SkipBack className="w-4 h-4 fill-current" />
          </button>

          <button
            type="button"
            onClick={() => {
              triggerLightHaptic(10);
              togglePlayPause();
            }}
            aria-label={isPlaying ? "Pause" : "Play"}
            className="grid place-items-center w-11 h-11 rounded-full transition-transform active:scale-95"
            style={{
              background: "color-mix(in srgb, var(--dhun-accent) 26%, rgba(255,255,255,0.12))",
              color: "var(--dhun-accent)",
            }}
          >
            {isLoading ? (
              <span className="w-4 h-4 rounded-full border-2 border-current/30 border-t-current animate-spin" />
            ) : isPlaying ? (
              <Pause className="w-5 h-5 fill-current" />
            ) : (
              <Play className="w-5 h-5 fill-current ml-0.5" />
            )}
          </button>

          <button
            type="button"
            onClick={() => {
              triggerLightHaptic(10);
              nextTrack();
            }}
            aria-label="Next track"
            className="grid place-items-center w-9 h-9 rounded-full text-[var(--dhun-text-secondary)] hover:text-[var(--dhun-text)] hover:bg-white/10 transition-colors"
          >
            <SkipForward className="w-4 h-4 fill-current" />
          </button>
        </div>
      </div>
    </div>
  );

  if (mode === "docked") {
    return content;
  }

  return (
    <div className="hidden md:block fixed bottom-4 left-[104px] right-6 z-30 max-w-[var(--dhun-pane-master-max)] mx-auto pointer-events-auto">
      {content}
    </div>
  );
};
