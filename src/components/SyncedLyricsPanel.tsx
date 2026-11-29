import React, { useEffect, useMemo, useRef, useState } from "react";
import { ArrowDownToLine, Search } from "lucide-react";
import { useApp } from "../context/AppContext";
import type { LyricsLine } from "../types/dhun";
import { activeLineIndexAt } from "../utils/lrcParser";
import { computeWordSweepTokens, interpolatePlaybackMs } from "../utils/lyricsSync";

interface SyncedLyricsPanelProps {
  onOpenMatchPicker?: (showTtml?: boolean) => void;
}

export const SyncedLyricsPanel: React.FC<SyncedLyricsPanelProps> = ({ onOpenMatchPicker }) => {
  const {
    currentTrack,
    currentTime,
    playbackStatus,
    seekTo,
    lyrics,
    library,
  } = useApp();

  const [autoFollow, setAutoFollow] = useState(library.settings.lyricsAutoScroll);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const lineRefs = useRef<Array<HTMLDivElement | null>>([]);
  const wordRefs = useRef<Map<number, HTMLButtonElement | null>>(new Map());
  const ignoreNextScrollRef = useRef(false);

  const isPlaying = playbackStatus === "playing";
  const anchorRef = useRef({ timeSec: currentTime, perfMs: typeof performance !== "undefined" ? performance.now() : 0 });
  anchorRef.current = {
    timeSec: currentTime,
    perfMs: typeof performance !== "undefined" ? performance.now() : 0,
  };

  const baseActiveIdx = useMemo(
    () => (lyrics.status === "synced" ? activeLineIndexAt(lyrics.lines, currentTime * 1000, lyrics.offsetMs) : -1),
    [lyrics.status, lyrics.lines, currentTime, lyrics.offsetMs],
  );
  const [activeIdx, setActiveIdx] = useState<number>(baseActiveIdx);
  const activeIdxRef = useRef<number>(activeIdx);
  activeIdxRef.current = activeIdx;

  useEffect(() => {
    setActiveIdx(baseActiveIdx);
  }, [baseActiveIdx]);

  // Helper to apply karaoke progress styling directly to a word button DOM element (zero React re-renders)
  const applyWordProgressToEl = (el: HTMLButtonElement, progress: number) => {
    const pct = Math.round(progress * 100);
    const isCurrentlySinging = progress > 0.02 && progress < 0.99;
    const isSung = progress >= 0.99;

    if (isSung) {
      el.style.color = "var(--dhun-text)";
      el.style.backgroundImage = "none";
      el.style.webkitBackgroundClip = "";
      el.style.backgroundClip = "";
      el.style.textShadow = "0 0 18px color-mix(in srgb, var(--dhun-accent) 42%, transparent)";
      el.style.filter = "";
      el.style.transform = "";
      el.style.display = "inline";
    } else if (progress <= 0.005) {
      el.style.color = "color-mix(in srgb, var(--dhun-text) 38%, transparent)";
      el.style.backgroundImage = "none";
      el.style.webkitBackgroundClip = "";
      el.style.backgroundClip = "";
      el.style.textShadow = "";
      el.style.filter = "";
      el.style.transform = "";
      el.style.display = "inline";
    } else {
      el.style.backgroundImage = `linear-gradient(90deg, var(--dhun-text) ${pct}%, color-mix(in srgb, var(--dhun-text) 38%, transparent) ${Math.min(100, pct + 8)}%)`;
      el.style.webkitBackgroundClip = "text";
      el.style.backgroundClip = "text";
      el.style.color = "transparent";
      el.style.textShadow = "";
      el.style.filter = isCurrentlySinging
        ? "drop-shadow(0 0 12px color-mix(in srgb, var(--dhun-accent) 48%, transparent))"
        : "";
      el.style.display = isCurrentlySinging ? "inline-block" : "inline";
      el.style.transform = isCurrentlySinging ? "translateY(-1px)" : "";
    }
  };

  // Throttled ~30fps DOM-driven karaoke sweep clock (never calls React setState per frame)
  useEffect(() => {
    if (!isPlaying || lyrics.status !== "synced") return;

    const reduceMotion =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduceMotion) return;

    let rafId = 0;
    let lastTickMs = 0;

    const tick = (now: number) => {
      if (!document.hidden && now - lastTickMs >= 32) {
        lastTickMs = now;
        const nextMs = interpolatePlaybackMs(
          anchorRef.current.timeSec,
          anchorRef.current.perfMs,
          now,
          true,
        );
        const nextIdx = activeLineIndexAt(lyrics.lines, nextMs, lyrics.offsetMs);
        if (nextIdx !== activeIdxRef.current) {
          activeIdxRef.current = nextIdx;
          setActiveIdx(nextIdx);
        } else if (nextIdx >= 0) {
          const line = lyrics.lines[nextIdx];
          if (line && line.startTimeMs !== null) {
            const nextLineStartMs =
              lyrics.lines.slice(nextIdx + 1).find((l) => l.startTimeMs !== null)?.startTimeMs ?? null;
            const tokens = computeWordSweepTokens(line, nextLineStartMs, nextMs + lyrics.offsetMs);
            for (let i = 0; i < tokens.length; i += 1) {
              const tok = tokens[i];
              if (tok.isWhitespace) continue;
              const el = wordRefs.current.get(i);
              if (el) applyWordProgressToEl(el, tok.progress);
            }
          }
        }
      }
      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [isPlaying, lyrics.status, lyrics.lines, lyrics.offsetMs]);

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
      ? "text-lg sm:text-xl leading-7"
      : library.settings.lyricsTextSize === "large"
        ? "text-2xl sm:text-[30px] leading-[1.32]"
        : "text-xl sm:text-[25px] leading-[1.35]";

  const renderKaraokeLine = (
    line: LyricsLine,
    nextLineStartMs: number | null,
    isActive: boolean,
    isPast: boolean,
  ) => {
    if (lyrics.status !== "synced" || line.startTimeMs === null) {
      return <span>{line.text}</span>;
    }

    if (!isActive) {
      return (
        <span className={isPast ? "opacity-45" : "opacity-65"}>
          {line.text}
        </span>
      );
    }

    const adjustedMs = currentTime * 1000 + lyrics.offsetMs;
    const tokens = computeWordSweepTokens(line, nextLineStartMs, adjustedMs);

    return (
      <span className="inline">
        {tokens.map((tok, i) => {
          if (tok.isWhitespace) {
            return <span key={`ws-${i}`}>{tok.text}</span>;
          }

          const pct = Math.round(tok.progress * 100);
          const isCurrentlySinging = tok.progress > 0.02 && tok.progress < 0.99;
          const isSung = tok.progress >= 0.99;

          const wordStyle: React.CSSProperties = isSung
            ? {
                color: "var(--dhun-text)",
                textShadow: "0 0 18px color-mix(in srgb, var(--dhun-accent) 42%, transparent)",
              }
            : tok.progress <= 0.005
              ? {
                  color: "color-mix(in srgb, var(--dhun-text) 38%, transparent)",
                }
              : {
                  backgroundImage: `linear-gradient(90deg, var(--dhun-text) ${pct}%, color-mix(in srgb, var(--dhun-text) 38%, transparent) ${Math.min(100, pct + 8)}%)`,
                  WebkitBackgroundClip: "text",
                  backgroundClip: "text",
                  color: "transparent",
                  filter: isCurrentlySinging
                    ? "drop-shadow(0 0 12px color-mix(in srgb, var(--dhun-accent) 48%, transparent))"
                    : undefined,
                };

          const targetSeekMs = tok.startTimeMs ?? line.startTimeMs ?? 0;

          return (
            <button
              key={`w-${i}`}
              ref={(el) => {
                if (el) wordRefs.current.set(i, el);
                else wordRefs.current.delete(i);
              }}
              type="button"
              data-karaoke-word="true"
              onClick={(e) => {
                e.stopPropagation();
                seekTo(Math.max(0, (targetSeekMs - lyrics.offsetMs) / 1000));
                setAutoFollow(true);
              }}
              style={wordStyle}
              className={`inline p-0 m-0 border-0 bg-transparent font-inherit cursor-pointer transition-transform duration-150 align-baseline ${
                isCurrentlySinging ? "-translate-y-[1px] inline-block" : ""
              }`}
            >
              {tok.text}
            </button>
          );
        })}
      </span>
    );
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
        className="dhun-fade-vertical flex-1 min-h-0 overflow-y-auto px-3 sm:px-6 flex flex-col items-center [&::-webkit-scrollbar]:hidden [scrollbar-width:none]"
      >
        <div className="w-full max-w-2xl py-[36%] flex flex-col items-center gap-4">
          {lyrics.lines.map((line, idx) => {
            const isActive = idx === activeIdx;
            const isPast = activeIdx >= 0 && idx < activeIdx;
            const clickable = line.startTimeMs !== null;
            const showRomanized =
              library.settings.lyricsRomanizationEnabled && Boolean(line.romanized);
            const nextLineStartMs =
              lyrics.lines.slice(idx + 1).find((l) => l.startTimeMs !== null)?.startTimeMs ?? null;

            return (
              <div
                key={`${idx}-${line.startTimeMs ?? "plain"}`}
                ref={(el) => {
                  lineRefs.current[idx] = el;
                }}
                role={clickable ? "group" : undefined}
                aria-current={isActive ? "true" : undefined}
                data-lyric-active={isActive ? "true" : "false"}
                onClick={() => {
                  if (line.startTimeMs !== null) {
                    seekTo(Math.max(0, (line.startTimeMs - lyrics.offsetMs) / 1000));
                    setAutoFollow(true);
                  }
                }}
                className={`w-full text-center transition-all duration-300 ease-out px-3 py-1.5 select-none ${sizeClass} ${
                  clickable ? "cursor-pointer hover:text-[var(--dhun-text)]" : "cursor-default"
                } ${
                  line.isBackground ? "text-[0.84em] opacity-85" : ""
                } ${
                  isActive
                    ? "text-[var(--dhun-text)] font-bold scale-[1.03] drop-shadow-[0_2px_16px_rgba(0,0,0,0.35)]"
                    : lyrics.status === "synced"
                      ? "text-[var(--dhun-text)] font-semibold hover:opacity-85"
                      : "text-[var(--dhun-text-secondary)] font-medium"
                }`}
              >
                {line.agent && (
                  <span className="block text-[10px] uppercase tracking-wider text-[var(--dhun-text-tertiary)] mb-0.5">
                    {line.agent}
                  </span>
                )}
                <div className="break-words">
                  {renderKaraokeLine(line, nextLineStartMs, isActive, isPast)}
                </div>
                {showRomanized && (
                  <div
                    className={`text-xs sm:text-sm font-normal mt-1 transition-opacity ${
                      isActive ? "text-[var(--dhun-text-secondary)] opacity-95" : "text-[var(--dhun-text-tertiary)] opacity-60"
                    }`}
                  >
                    {line.romanized}
                  </div>
                )}
                {line.translation && (
                  <div
                    className={`text-xs sm:text-sm font-normal italic mt-1 transition-opacity ${
                      isActive ? "text-[var(--dhun-text-secondary)] opacity-95" : "text-[var(--dhun-text-tertiary)] opacity-60"
                    }`}
                  >
                    {line.translation}
                  </div>
                )}
              </div>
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
