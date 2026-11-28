import React, { useEffect, useRef, useState } from "react";
import { ArrowDownToLine, Search } from "lucide-react";
import { useApp } from "../context/AppContext";
import type { LyricsLine } from "../types/dhun";
import { activeLineIndexAt } from "../utils/lrcParser";

interface SyncedLyricsPanelProps {
  onOpenMatchPicker?: (showTtml?: boolean) => void;
}

export const SyncedLyricsPanel: React.FC<SyncedLyricsPanelProps> = ({ onOpenMatchPicker }) => {
  const {
    currentTrack,
    currentTime,
    seekTo,
    lyrics,
    library,
  } = useApp();

  const [autoFollow, setAutoFollow] = useState(library.settings.lyricsAutoScroll);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const lineRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const ignoreNextScrollRef = useRef(false);

  const positionMs = currentTime * 1000;
  const activeIdx =
    lyrics.status === "synced" ? activeLineIndexAt(lyrics.lines, positionMs, lyrics.offsetMs) : -1;

  useEffect(() => {
    setAutoFollow(library.settings.lyricsAutoScroll);
  }, [currentTrack?.id, library.settings.lyricsAutoScroll]);

  useEffect(() => {
    if (!autoFollow || activeIdx < 0) return;
    const el = lineRefs.current[activeIdx];
    const container = containerRef.current;
    if (!el || !container) return;
    ignoreNextScrollRef.current = true;
    const targetTop = el.offsetTop - container.clientHeight * 0.42 + el.clientHeight * 0.5;
    container.scrollTo({ top: Math.max(0, targetTop), behavior: "smooth" });
  }, [activeIdx, autoFollow]);

  if (!currentTrack) return null;

  if (!library.settings.lyricsEnabled) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center text-center px-6 py-10">
        <p className="text-base font-medium text-[var(--dhun-text-secondary)]">
          Lyrics are turned off in Settings.
        </p>
      </div>
    );
  }

  if (currentTrack.demo) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center text-center px-6 py-10">
        <p className="text-base font-medium text-[var(--dhun-text-secondary)]">
          Sample catalogue tracks do not include lyrics lookups.
        </p>
      </div>
    );
  }

  const sizeClass =
    library.settings.lyricsTextSize === "small"
      ? "text-base sm:text-lg leading-7"
      : library.settings.lyricsTextSize === "large"
        ? "text-2xl sm:text-[28px] leading-9"
        : "text-xl sm:text-2xl leading-8";

  const renderLineText = (line: LyricsLine, isActive: boolean) => {
    if (!line.words.length || line.startTimeMs === null) {
      return <span>{line.text}</span>;
    }
    const adjustedMs = positionMs + lyrics.offsetMs;
    const segments: React.ReactNode[] = [];
    let cursor = 0;

    line.words.forEach((word, idx) => {
      if (word.startIndex > cursor) {
        segments.push(
          <span key={`gap-${idx}`} className={isActive ? "opacity-90" : "opacity-65"}>
            {line.text.slice(cursor, word.startIndex)}
          </span>,
        );
      }
      const lit = isActive && adjustedMs >= word.startTimeMs;
      segments.push(
        <span
          key={`w-${idx}`}
          role="button"
          tabIndex={-1}
          onClick={(e) => {
            e.stopPropagation();
            seekTo(Math.max(0, (word.startTimeMs - lyrics.offsetMs) / 1000));
            setAutoFollow(true);
          }}
          className={`transition-all duration-150 ${
            lit
              ? "text-[var(--dhun-text)] font-bold opacity-100 drop-shadow-[0_0_10px_color-mix(in_srgb,var(--dhun-accent)_40%,transparent)]"
              : isActive
                ? "text-[var(--dhun-text)] opacity-60 hover:opacity-90"
                : "opacity-75 hover:opacity-100"
          }`}
        >
          {line.text.slice(word.startIndex, word.endIndex)}
        </span>,
      );
      cursor = word.endIndex;
    });

    if (cursor < line.text.length) {
      segments.push(<span key="tail">{line.text.slice(cursor)}</span>);
    }
    return <>{segments}</>;
  };

  if (lyrics.status === "loading") {
    return (
      <div className="flex-1 flex flex-col items-center justify-center gap-3 px-6 py-10 text-center">
        <span className="w-7 h-7 rounded-full border-2 border-[var(--dhun-border-strong)] border-t-[var(--dhun-accent)] animate-spin" />
        <p className="text-sm font-medium text-[var(--dhun-text-secondary)]">
          Loading lyrics…
        </p>
      </div>
    );
  }

  if (lyrics.status === "instrumental") {
    return (
      <div className="flex-1 flex flex-col items-center justify-center gap-2 px-6 py-10 text-center">
        <p className="text-xl font-semibold text-[var(--dhun-text)]">Instrumental</p>
        <p className="text-sm text-[var(--dhun-text-secondary)]">
          {lyrics.sourceLabel || "This track has no vocals."}
        </p>
      </div>
    );
  }

  if (lyrics.status === "not_found" || lyrics.status === "error") {
    return (
      <div className="flex-1 flex flex-col items-center justify-center gap-3 px-6 py-10 text-center max-w-md mx-auto">
        <p className="text-lg font-semibold text-[var(--dhun-text)]">
          {lyrics.status === "error" ? "Could not load lyrics" : "No lyrics found"}
        </p>
        <p className="text-sm text-[var(--dhun-text-secondary)]">
          {lyrics.errorMessage ??
            `No synced or plain lyrics matched "${currentTrack.title}" automatically.`}
        </p>
        {onOpenMatchPicker && (
          <button
            type="button"
            onClick={() => onOpenMatchPicker(false)}
            className="dhun-frosted-chip mt-2 inline-flex items-center gap-2 px-4 py-2 rounded-full text-xs font-semibold text-[var(--dhun-text)]"
          >
            <Search className="w-3.5 h-3.5" />
            Find lyrics matches
          </button>
        )}
      </div>
    );
  }

  return (
    <div className="relative flex-1 min-h-0 flex flex-col">
      <div
        ref={containerRef}
        onScroll={() => {
          if (ignoreNextScrollRef.current) {
            ignoreNextScrollRef.current = false;
            return;
          }
          if (lyrics.status === "synced") setAutoFollow(false);
        }}
        className="dhun-fade-vertical flex-1 min-h-0 overflow-y-auto px-3 sm:px-6 flex flex-col items-center gap-3.5 [&::-webkit-scrollbar]:hidden [scrollbar-width:none]"
      >
        <div className="w-full max-w-xl py-[38%] flex flex-col items-center gap-3">
          {lyrics.lines.map((line, idx) => {
            const isActive = idx === activeIdx;
            const clickable = line.startTimeMs !== null;
            const showRomanized =
              library.settings.lyricsRomanizationEnabled && Boolean(line.romanized);

            return (
              <button
                key={`${idx}-${line.startTimeMs ?? "plain"}`}
                ref={(el) => {
                  lineRefs.current[idx] = el;
                }}
                type="button"
                disabled={!clickable}
                onClick={() => {
                  if (line.startTimeMs !== null) {
                    seekTo(Math.max(0, (line.startTimeMs - lyrics.offsetMs) / 1000));
                    setAutoFollow(true);
                  }
                }}
                className={`w-full text-center transition-all duration-250 rounded-2xl px-4 py-2 ${sizeClass} ${
                  clickable ? "cursor-pointer hover:text-[var(--dhun-text)]" : "cursor-default"
                } ${
                  line.isBackground ? "text-[0.84em] opacity-85" : ""
                } ${
                  isActive
                    ? "dhun-lyrics-active-pill text-[var(--dhun-text)] font-semibold scale-[1.02]"
                    : lyrics.status === "synced"
                      ? "text-[var(--dhun-text-tertiary)] font-medium"
                      : "text-[var(--dhun-text-secondary)] font-medium"
                }`}
              >
                {line.agent && (
                  <span className="block text-[10px] uppercase tracking-wider text-[var(--dhun-text-tertiary)] mb-0.5">
                    {line.agent}
                  </span>
                )}
                <div className="break-words">{renderLineText(line, isActive)}</div>
                {showRomanized && (
                  <div className="text-xs sm:text-sm font-normal text-[var(--dhun-text-secondary)] mt-1">
                    {line.romanized}
                  </div>
                )}
                {line.translation && (
                  <div className="text-xs sm:text-sm font-normal italic text-[var(--dhun-text-secondary)] mt-1">
                    {line.translation}
                  </div>
                )}
              </button>
            );
          })}

          <div className="pt-8 text-center text-[11px] font-medium text-[var(--dhun-text-tertiary)]">
            {lyrics.sourceLabel || "Lyrics"}
            {lyrics.offsetMs !== 0 &&
              ` · Sync ${lyrics.offsetMs > 0 ? "+" : ""}${(lyrics.offsetMs / 1000).toFixed(2)}s`}
          </div>
        </div>
      </div>

      {!autoFollow && lyrics.status === "synced" && (
        <div className="pointer-events-none absolute inset-x-0 bottom-3 flex justify-center">
          <button
            type="button"
            onClick={() => setAutoFollow(true)}
            className="pointer-events-auto dhun-frosted-chip inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full text-xs font-semibold text-[var(--dhun-text)] shadow-lg"
          >
            <ArrowDownToLine className="w-3.5 h-3.5 text-[var(--dhun-accent)]" />
            Follow lyrics
          </button>
        </div>
      )}
    </div>
  );
};
