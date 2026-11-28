import React, { useCallback, useEffect, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Heart,
  RefreshCw,
  Settings,
} from "lucide-react";
import { useApp } from "../context/AppContext";
import type { HomeSection, MediaItem, Song } from "../types/dhun";
import { HOME_MOODS, describeFailure } from "../services/api";
import { DEMO_NOTICE, demoHome } from "../data/demo";
import { greetingFor } from "../utils/format";
import { historySongsWithTimestamps, likedSongs } from "../services/library";
import { HorizontalRail } from "../components/HorizontalRail";
import { TrackRow } from "../components/TrackRow";

function deduplicateSections(sections: HomeSection[]): HomeSection[] {
  const seenSections = new Set<string>();
  return sections
    .filter((sec) => {
      const key = sec.title.trim().toLowerCase();
      if (!key || seenSections.has(key) || sec.items.length === 0) return false;
      seenSections.add(key);
      return true;
    })
    .map((sec) => {
      const seenItems = new Set<string>();
      const items = sec.items.filter((item) => {
        const k = `${item.kind}:${item.id}`;
        if (seenItems.has(k)) return false;
        seenItems.add(k);
        return true;
      });
      return { ...sec, items };
    })
    .filter((sec) => sec.items.length > 0);
}

export const HomeScreen: React.FC = () => {
  const {
    source,
    setSourceMode,
    sourceMode,
    homeMood,
    setHomeMood,
    library,
    downloads,
    playQueue,
    navigate,
    sleepTimerRemainingSec,
    setSleepTimerMinutes,
  } = useApp();

  const [sections, setSections] = useState<HomeSection[]>([]);
  const [quickPicks, setQuickPicks] = useState<Song[]>([]);
  const [continuationToken, setContinuationToken] = useState<string | null>(null);
  const [moodRail, setMoodRail] = useState<HomeSection | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [failureInfo, setFailureInfo] = useState<ReturnType<typeof describeFailure> | null>(null);
  const [sampleDismissed, setSampleDismissed] = useState(false);
  const [sleepPickerOpen, setSleepPickerOpen] = useState(false);

  const country = library.settings.countryCode || "US";

  const loadFeed = useCallback(
    async (signal?: AbortSignal) => {
      setLoading(true);
      setFailureInfo(null);
      setSourceMode("connecting");
      try {
        const page = await source.home(undefined, signal);
        if (signal?.aborted) return;
        const cleanSections = deduplicateSections(page.sections);
        setSections(cleanSections);
        setQuickPicks(page.quickPicks);
        setContinuationToken(page.continuationToken);
        setSourceMode("live");
      } catch (err) {
        if (signal?.aborted) return;
        setFailureInfo(describeFailure(err));
        const fallback = demoHome();
        setSections(fallback);
        setQuickPicks(
          fallback[0]?.items.filter((i): i is Song => i.kind === "song") ?? [],
        );
        setContinuationToken(null);
        setSourceMode("sample");
      } finally {
        if (!signal?.aborted) setLoading(false);
      }
    },
    [country, setSourceMode, source],
  );

  useEffect(() => {
    const ac = new AbortController();
    void loadFeed(ac.signal);
    return () => ac.abort();
  }, [loadFeed]);

  // When switching mood chips (Focus, Chill, Workout, Party), load a tailored mood shelf
  useEffect(() => {
    const moodCfg = HOME_MOODS.find((m) => m.id === homeMood);
    if (!moodCfg?.query) {
      setMoodRail(null);
      return;
    }
    const ac = new AbortController();
    void source
      .search("songs", moodCfg.query, 0, ac.signal)
      .then((items: MediaItem[]) => {
        if (ac.signal.aborted || items.length === 0) return;
        setMoodRail({
          id: `mood-${homeMood}`,
          title: `${moodCfg.label} mix`,
          kind: "songs",
          items,
        });
      })
      .catch(() => {
        if (!ac.signal.aborted) setMoodRail(null);
      });
    return () => ac.abort();
  }, [homeMood, source, country]);

  const loadMoreHome = async () => {
    if (!continuationToken || loadingMore) return;
    setLoadingMore(true);
    try {
      const next = await source.home(continuationToken);
      setSections((prev) => deduplicateSections([...prev, ...next.sections]));
      setContinuationToken(next.continuationToken);
    } catch {
      // keep existing sections
    } finally {
      setLoadingMore(false);
    }
  };

  const greeting = greetingFor();
  const likedList = likedSongs(library);
  const recentTracks = historySongsWithTimestamps(library)
    .map((h) => h.song)
    .slice(0, 12);

  // If mood filter selected, prioritise matching home sections alongside moodRail
  const orderedSections = (() => {
    const base = moodRail ? [moodRail, ...sections] : sections;
    const moodCfg = HOME_MOODS.find((m) => m.id === homeMood);
    if (!moodCfg || moodCfg.keywords.length === 0) return base;
    const score = (title: string) => {
      const low = title.toLowerCase();
      return moodCfg.keywords.some((kw) => low.includes(kw)) ? 0 : 1;
    };
    return [...base].sort((a, b) => score(a.title) - score(b.title));
  })();

  const recommendedTracks =
    quickPicks.length > 0
      ? quickPicks.slice(0, 10)
      : sections.find((s) => s.kind === "songs")?.items.filter((i): i is Song => i.kind === "song") ?? [];

  return (
    <div>
      {/* Authentic Top Greeting Header (DHUN eyebrow + greeting + subtle Settings button) */}
      <div className="flex items-start justify-between gap-3 mb-4">
        <div>
          <p className="dhun-brand-wordmark text-[11px] font-bold uppercase text-[var(--dhun-accent)] mb-1">
            DHUN
          </p>
          <h1 className="text-[28px] leading-9 font-bold text-[var(--dhun-text)] tracking-tight">
            {greeting}
          </h1>
        </div>

        <button
          type="button"
          onClick={() => navigate({ name: "settings" })}
          aria-label="Settings"
          className="md:hidden grid place-items-center w-10 h-10 rounded-full dhun-frosted-chip text-[var(--dhun-text-secondary)] hover:text-[var(--dhun-text)] shrink-0"
        >
          <Settings className="w-[18px] h-[18px]" />
        </button>
      </div>

      {/* Mood Filter Chips */}
      <div className="flex flex-wrap items-center gap-2 mb-2.5">
        {HOME_MOODS.map((m) => {
          const active = homeMood === m.id;
          return (
            <button
              key={m.id}
              type="button"
              onClick={() => setHomeMood(m.id)}
              aria-pressed={active}
              className={`min-h-9 px-4 rounded-full text-xs font-semibold transition-all ${
                active
                  ? "bg-[var(--dhun-accent)] text-[var(--dhun-on-accent)] shadow-md"
                  : "dhun-frosted-chip text-[var(--dhun-text)]"
              }`}
            >
              {m.label}
            </button>
          );
        })}
      </div>

      {/* Assist Action Chips Row (Liked songs, Offline, Sleep timer) */}
      <div className="relative flex flex-wrap items-center gap-2 mb-5">
        <button
          type="button"
          onClick={() => navigate({ name: "liked" })}
          className="dhun-frosted-chip inline-flex items-center gap-1.5 min-h-9 px-3.5 rounded-full text-xs font-medium text-[var(--dhun-text)]"
        >
          <Heart className="w-3.5 h-3.5 text-[var(--dhun-accent)] fill-current" />
          <span>Liked songs</span>
          {likedList.length > 0 && (
            <span className="text-[var(--dhun-text-secondary)] tabular-nums">({likedList.length})</span>
          )}
        </button>

        <button
          type="button"
          onClick={() => navigate({ name: "library", tab: "downloads" })}
          className="dhun-frosted-chip inline-flex items-center gap-1.5 min-h-9 px-3.5 rounded-full text-xs font-medium text-[var(--dhun-text)]"
        >
          <CheckCircle2 className="w-3.5 h-3.5 text-[var(--dhun-text-secondary)]" />
          <span>Offline</span>
          {downloads.length > 0 && (
            <span className="text-[var(--dhun-text-secondary)] tabular-nums">({downloads.length})</span>
          )}
        </button>

        <div className="relative">
          <button
            type="button"
            onClick={() => setSleepPickerOpen((v) => !v)}
            className={`inline-flex items-center gap-1.5 min-h-9 px-3.5 rounded-full text-xs font-medium transition-colors ${
              sleepTimerRemainingSec !== null
                ? "bg-[var(--dhun-accent-container)] text-[var(--dhun-on-accent-container)] border border-[var(--dhun-accent)]/40"
                : "dhun-frosted-chip text-[var(--dhun-text)]"
            }`}
          >
            <Clock className="w-3.5 h-3.5" />
            <span>
              {sleepTimerRemainingSec !== null
                ? `${Math.ceil(sleepTimerRemainingSec / 60)}m timer`
                : "Sleep timer"}
            </span>
          </button>

          {sleepPickerOpen && (
            <div className="dhun-glass-dialog absolute left-0 top-11 z-30 w-44 p-1.5 rounded-[18px] shadow-2xl flex flex-col">
              {[15, 30, 45, 60].map((mins) => (
                <button
                  key={mins}
                  type="button"
                  onClick={() => {
                    setSleepTimerMinutes(mins);
                    setSleepPickerOpen(false);
                  }}
                  className="text-left px-3 py-2 text-xs font-medium rounded-xl hover:bg-[var(--dhun-overlay-hover)]"
                >
                  {mins} minutes
                </button>
              ))}
              {sleepTimerRemainingSec !== null && (
                <button
                  type="button"
                  onClick={() => {
                    setSleepTimerMinutes(null);
                    setSleepPickerOpen(false);
                  }}
                  className="text-left px-3 py-2 text-xs font-medium rounded-xl text-[var(--dhun-error)] hover:bg-[var(--dhun-overlay-hover)]"
                >
                  Turn off timer
                </button>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Sample / Offline Fallback Notice */}
      {sourceMode === "sample" && !sampleDismissed && (
        <div
          role="status"
          className="mb-6 p-4 rounded-[20px] dhun-glass-dialog border border-[var(--dhun-warning)]/60 flex flex-wrap items-center justify-between gap-3"
        >
          <div className="flex items-start gap-3 flex-1 min-w-[240px]">
            <AlertTriangle className="w-5 h-5 text-[var(--dhun-warning)] shrink-0 mt-0.5" />
            <div className="text-xs text-[var(--dhun-text-secondary)]">
              <strong className="text-[var(--dhun-text)] block text-sm mb-0.5">
                {failureInfo?.title ?? "Sample catalogue active"}
              </strong>
              <span>{DEMO_NOTICE}</span>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => void loadFeed()}
              className="inline-flex items-center gap-1.5 px-3.5 h-9 rounded-full bg-[var(--dhun-accent)] text-[var(--dhun-on-accent)] text-xs font-semibold"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              Retry
            </button>
            <button
              type="button"
              onClick={() => setSampleDismissed(true)}
              className="px-3 h-9 rounded-full text-xs text-[var(--dhun-text-secondary)] hover:bg-[var(--dhun-overlay-hover)]"
            >
              Dismiss
            </button>
          </div>
        </div>
      )}

      {/* Loading Skeleton */}
      {loading && (
        <div className="flex flex-col gap-5 mt-4" aria-label="Loading YouTube Music feed">
          <div>
            <div className="dhun-skeleton h-6 w-44 rounded-lg mb-3" />
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3.5">
              {[1, 2, 3, 4, 5].map((i) => (
                <div key={i} className="flex flex-col gap-2">
                  <div className="dhun-skeleton aspect-square w-full rounded-[18px]" />
                  <div className="dhun-skeleton h-3.5 w-3/4 rounded" />
                  <div className="dhun-skeleton h-3 w-1/2 rounded" />
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Recommended songs shelf (first artwork rail, matching reference screenshot) */}
      {!loading && recommendedTracks.length > 0 && homeMood === "for-you" && (
        <HorizontalRail title="Recommended songs" items={recommendedTracks} />
      )}

      {/* Listen again from local history */}
      {!loading && recentTracks.length > 0 && (
        <HorizontalRail
          title="Listen again"
          items={recentTracks}
          moreLabel="History"
          onMore={() => navigate({ name: "library", tab: "history" })}
        />
      )}

      {/* Quick picks compact frosted list when available */}
      {!loading && quickPicks.length > 0 && (
        <section className="mt-7">
          <div className="flex items-baseline justify-between mb-3">
            <h2 className="text-[21px] leading-7 font-semibold text-[var(--dhun-text)] tracking-tight">
              Quick picks
            </h2>
            <button
              type="button"
              onClick={() => playQueue(quickPicks, 0)}
              className="text-xs font-semibold text-[var(--dhun-accent)] hover:underline"
            >
              Play all
            </button>
          </div>
          <ul className="grid grid-cols-1 md:grid-cols-2 gap-1.5">
            {quickPicks.slice(0, 6).map((song, idx) => (
              <TrackRow
                key={song.id}
                song={song}
                compact
                onPlay={() => playQueue(quickPicks, idx)}
              />
            ))}
          </ul>
        </section>
      )}

      {/* Dynamic InnerTube Home Shelves */}
      {!loading &&
        orderedSections.map((section) => (
          <HorizontalRail
            key={section.id}
            title={section.title}
            items={section.items}
          />
        ))}

      {/* Pagination & Refresh Footer */}
      {!loading && (
        <div className="flex flex-wrap items-center justify-center gap-3 mt-10 mb-2">
          {continuationToken && (
            <button
              type="button"
              disabled={loadingMore}
              onClick={() => void loadMoreHome()}
              className="dhun-frosted-chip inline-flex items-center gap-2 h-10 px-5 rounded-full text-xs font-semibold text-[var(--dhun-text)] disabled:opacity-50"
            >
              {loadingMore ? "Loading more…" : "Load more music"}
            </button>
          )}
          <button
            type="button"
            onClick={() => void loadFeed()}
            className="dhun-frosted-chip inline-flex items-center gap-2 h-10 px-5 rounded-full text-xs font-semibold text-[var(--dhun-text-secondary)] hover:text-[var(--dhun-text)]"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Refresh music
          </button>
        </div>
      )}
    </div>
  );
};
