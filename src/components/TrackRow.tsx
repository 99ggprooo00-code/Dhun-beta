import React from "react";
import { CheckCircle2, Heart, MoreVertical, Pause, Play } from "lucide-react";
import type { Song } from "../types/dhun";
import { formatDuration, metaLine } from "../utils/format";
import { Artwork } from "./Artwork";
import { useApp } from "../context/AppContext";

interface TrackRowProps {
  song: Song;
  index?: number;
  onPlay?: () => void;
  contextMenuExtra?: React.ReactNode;
  subtitleOverride?: string;
  compact?: boolean;
}

export const TrackRow: React.FC<TrackRowProps> = ({
  song,
  index,
  onPlay,
  contextMenuExtra,
  subtitleOverride,
  compact = false,
}) => {
  const { currentTrack, playbackStatus, isLiked, toggleLike, openTrackMenu, isDownloaded, playTrack } =
    useApp();

  const isCurrent = currentTrack?.id === song.id;
  const isPlaying = isCurrent && playbackStatus === "playing";
  const liked = isLiked(song.id);
  const downloaded = isDownloaded(song.id);

  const handlePlay = () => {
    if (onPlay) onPlay();
    else playTrack(song);
  };

  return (
    <li
      className={`dhun-list-row relative group grid grid-cols-[1fr_auto] items-center gap-1 rounded-[16px] ${
        isCurrent
          ? "bg-[color-mix(in_srgb,var(--dhun-accent)_13%,transparent)]"
          : ""
      }`}
    >
      {isCurrent && (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute left-0.5 top-2.5 bottom-2.5 w-[3px] rounded-full bg-[var(--dhun-accent)]"
        />
      )}
      <button
        type="button"
        onClick={handlePlay}
        className={`grid items-center gap-3 w-full text-left rounded-[16px] ${
          compact
            ? "grid-cols-[48px_1fr_auto] min-h-[60px] p-1.5"
            : "grid-cols-[54px_1fr_auto] min-h-[68px] p-2"
        }`}
      >
        <div
          className={`relative overflow-hidden shrink-0 ${
            compact ? "w-12 h-12 rounded-[10px]" : "w-[54px] h-[54px] rounded-[12px]"
          }`}
        >
          <Artwork src={song.imageSmall || song.image} alt={song.title} label={song.title} size="sm" />
          <span
            aria-hidden="true"
            className={`absolute inset-0 grid place-items-center bg-black/50 text-white transition-opacity ${
              isCurrent ? "opacity-100" : "opacity-0 group-hover:opacity-100"
            }`}
          >
            {isPlaying ? (
              <Pause className="w-5 h-5 fill-current" />
            ) : isCurrent ? (
              <Play className="w-5 h-5 fill-current ml-0.5" />
            ) : index !== undefined ? (
              <span className="text-xs font-semibold">{index + 1}</span>
            ) : (
              <Play className="w-5 h-5 fill-current ml-0.5" />
            )}
          </span>
          {isPlaying && (
            <span className="dhun-eq-bars absolute inset-x-0 bottom-1.5 pointer-events-none">
              <i />
              <i />
              <i />
            </span>
          )}
        </div>

        <div className="flex flex-col gap-0.5 min-w-0">
          <span
            className={`text-[15px] leading-5 font-medium truncate ${
              isCurrent ? "text-[var(--dhun-accent)]" : "text-[var(--dhun-text)]"
            }`}
          >
            {song.title}
          </span>
          <span className="text-xs leading-4 text-[var(--dhun-text-secondary)] truncate flex items-center gap-1.5">
            {downloaded && (
              <CheckCircle2
                className="w-3.5 h-3.5 text-[var(--dhun-accent)] shrink-0"
                aria-label="Downloaded offline"
              />
            )}
            <span className="truncate">
              {subtitleOverride ?? metaLine([song.artist, song.album.name, song.demo && "Sample"])}
            </span>
          </span>
        </div>

        <span className="text-[12px] text-[var(--dhun-text-secondary)] tabular-nums pr-1">
          {song.duration > 0 ? formatDuration(song.duration) : ""}
        </span>
      </button>

      <div className="flex items-center pr-1">
        {contextMenuExtra}
        {!compact && (
          <button
            type="button"
            onClick={() => toggleLike(song)}
            aria-label={liked ? `Unlike ${song.title}` : `Like ${song.title}`}
            aria-pressed={liked}
            className={`grid place-items-center w-10 h-10 rounded-full transition-colors hover:bg-[var(--dhun-overlay-hover)] ${
              liked ? "text-[var(--dhun-accent)]" : "text-[var(--dhun-text-secondary)] hover:text-[var(--dhun-text)]"
            }`}
          >
            <Heart className={`w-4.5 h-4.5 ${liked ? "fill-current" : ""}`} />
          </button>
        )}
        <button
          type="button"
          onClick={() => openTrackMenu(song)}
          aria-label={`More actions for ${song.title}`}
          className="grid place-items-center w-10 h-10 rounded-full text-[var(--dhun-text-secondary)] hover:text-[var(--dhun-text)] hover:bg-[var(--dhun-overlay-hover)] transition-colors"
        >
          <MoreVertical className="w-4.5 h-4.5" />
        </button>
      </div>
    </li>
  );
};
