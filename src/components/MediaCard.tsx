import React from "react";
import type { MediaItem } from "../types/dhun";
import { metaLine, pluralise } from "../utils/format";
import { Artwork } from "./Artwork";
import { useApp } from "../context/AppContext";

interface MediaCardProps {
  item: MediaItem;
  className?: string;
}

/**
 * Authentic DHUN borderless MediaCard:
 * - No rectangular card box around image+text
 * - No permanent floating play disc badge
 * - Clean rounded 1:1 cover (or circular for artist) with gentle elevation shadow
 */
export const MediaCard: React.FC<MediaCardProps> = ({ item, className = "" }) => {
  const { openMediaItem, currentTrack, playbackStatus } = useApp();

  const isArtist = item.kind === "artist";
  const isCurrent = item.kind === "song" && currentTrack?.id === item.id;
  const isPlaying = isCurrent && playbackStatus === "playing";

  const subtitle = (() => {
    switch (item.kind) {
      case "song":
        return item.artist || item.album.name || "Single";
      case "album":
        return metaLine([item.artist, item.year]);
      case "artist":
        return item.dominantLanguage || "Artist";
      case "playlist":
        return metaLine([item.owner, item.songCount ? pluralise(item.songCount, "song") : "Playlist"]);
    }
  })();

  return (
    <button
      type="button"
      onClick={() => openMediaItem(item)}
      className={`group flex flex-col gap-2.5 text-left transition-transform duration-150 hover:-translate-y-0.5 active:translate-y-0 focus-visible:outline-none ${className}`}
    >
      <div
        className={`relative aspect-square w-full overflow-hidden shadow-[0_12px_28px_-8px_rgba(0,0,0,0.48)] transition-all duration-150 ${
          isArtist ? "rounded-full" : "rounded-[18px]"
        } ${
          isCurrent
            ? "ring-2 ring-[var(--dhun-accent)]"
            : "ring-1 ring-white/10 group-hover:ring-white/25"
        }`}
      >
        <Artwork src={item.image} alt={item.title} label={item.title} round={isArtist} />
        {isPlaying && (
          <span
            aria-hidden="true"
            className="absolute right-2.5 bottom-2.5 px-2 py-1 rounded-full bg-black/55 backdrop-blur-md"
          >
            <span className="dhun-eq-bars">
              <i />
              <i />
              <i />
            </span>
          </span>
        )}
      </div>

      <div className="flex flex-col gap-0.5 min-w-0 w-full px-0.5">
        <span
          className={`text-[14px] leading-[18px] font-semibold line-clamp-2 ${
            isCurrent ? "text-[var(--dhun-accent)]" : "text-[var(--dhun-text)]"
          }`}
        >
          {item.title}
        </span>
        <span className="text-xs leading-4 text-[var(--dhun-text-secondary)] truncate">
          {subtitle || "\u00A0"}
        </span>
      </div>
    </button>
  );
};
