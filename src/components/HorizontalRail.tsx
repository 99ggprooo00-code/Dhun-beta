import React from "react";
import type { MediaItem } from "../types/dhun";
import { MediaCard } from "./MediaCard";

interface HorizontalRailProps {
  title: string;
  subtitle?: string;
  items: MediaItem[];
  onMore?: () => void;
  moreLabel?: string;
}

export const HorizontalRail: React.FC<HorizontalRailProps> = ({
  title,
  subtitle,
  items,
  onMore,
  moreLabel = "More",
}) => {
  if (!items.length) return null;

  return (
    <section className="mt-7">
      <div className="flex items-end justify-between gap-4 mb-3">
        <div className="min-w-0">
          <h2 className="m-0 text-[21px] leading-7 font-semibold text-[var(--dhun-text)] tracking-tight truncate">
            {title}
          </h2>
          {subtitle && (
            <p className="mt-0.5 text-xs text-[var(--dhun-text-secondary)] truncate">
              {subtitle}
            </p>
          )}
        </div>
        {onMore && (
          <button
            type="button"
            onClick={onMore}
            className="text-xs font-semibold text-[var(--dhun-text-secondary)] hover:text-[var(--dhun-accent)] transition-colors whitespace-nowrap shrink-0"
          >
            {moreLabel}
          </button>
        )}
      </div>

      <div className="dhun-rail-scroll grid grid-flow-col auto-cols-[minmax(142px,41%)] sm:auto-cols-[minmax(156px,26%)] lg:auto-cols-[minmax(164px,19.5%)] gap-3.5 overflow-x-auto pb-2 snap-x snap-mandatory">
        {items.map((item) => (
          <MediaCard key={`${item.kind}-${item.id}`} item={item} className="snap-start" />
        ))}
      </div>
    </section>
  );
};
