import React, { useCallback, useEffect, useRef, useState } from "react";
import { Clock, Search as SearchIcon, X } from "lucide-react";
import { useApp } from "../context/AppContext";
import type { MediaItem, SearchKind, Song } from "../types/dhun";
import { describeFailure } from "../services/api";
import { DEMO_NOTICE, searchDemo } from "../data/demo";
import { TrackRow } from "../components/TrackRow";
import { MediaCard } from "../components/MediaCard";

const FILTERS: Array<{ id: SearchKind; label: string }> = [
  { id: "songs", label: "Songs" },
  { id: "artists", label: "Artists" },
  { id: "albums", label: "Albums" },
  { id: "playlists", label: "Playlists" },
  { id: "videos", label: "Videos" },
];

export const SearchScreen: React.FC = () => {
  const { route, source, library, rememberSearch, clearRecentSearches, playQueue } = useApp();

  const initialQuery = route.name === "search" ? route.query ?? "" : "";
  const initialKind: SearchKind = route.name === "search" && route.kind ? route.kind : "songs";

  const [query, setQuery] = useState(initialQuery);
  const [kind, setKind] = useState<SearchKind>(initialKind);
  const [results, setResults] = useState<MediaItem[]>([]);
  const [continuationToken, setContinuationToken] = useState<string | null>(null);
  const [suggestions, setSuggestions] = useState<string[]>([]);
  const [suggestionsOpen, setSuggestionsOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [errorText, setErrorText] = useState<string | null>(null);
  const [usingSample, setUsingSample] = useState(false);

  const inputRef = useRef<HTMLInputElement | null>(null);

  const runSearch = useCallback(
    async (q: string, targetKind: SearchKind, recordHistory = true) => {
      const trimmed = q.trim();
      setSuggestionsOpen(false);
      if (!trimmed) {
        setResults([]);
        setContinuationToken(null);
        setErrorText(null);
        setUsingSample(false);
        return;
      }
      if (recordHistory) rememberSearch(trimmed);
      setLoading(true);
      setErrorText(null);
      setUsingSample(false);
      try {
        const res = await source.searchPage(targetKind, trimmed);
        const list: MediaItem[] =
          targetKind === "videos"
            ? res.videos
            : targetKind === "albums"
              ? res.albums
              : targetKind === "artists"
                ? res.artists
                : targetKind === "playlists"
                  ? res.playlists
                  : res.songs;
        setResults(list);
        setContinuationToken(res.continuationToken);
      } catch (err) {
        const info = describeFailure(err);
        setErrorText(`${info.title} — ${info.body}`);
        const fallback = searchDemo(targetKind, trimmed) as MediaItem[];
        setResults(fallback);
        setContinuationToken(null);
        setUsingSample(true);
      } finally {
        setLoading(false);
      }
    },
    [rememberSearch, source],
  );

  const loadMore = async () => {
    if (!continuationToken || loadingMore) return;
    setLoadingMore(true);
    try {
      const res = await source.searchPage(kind, query, continuationToken);
      const more: MediaItem[] =
        kind === "videos"
          ? res.videos
          : kind === "albums"
            ? res.albums
            : kind === "artists"
              ? res.artists
              : kind === "playlists"
                ? res.playlists
                : res.songs;
      setResults((prev) => {
        const seen = new Set(prev.map((i) => `${i.kind}:${i.id}`));
        return [...prev, ...more.filter((i) => !seen.has(`${i.kind}:${i.id}`))];
      });
      setContinuationToken(res.continuationToken);
    } catch {
      // ignore continuation error
    } finally {
      setLoadingMore(false);
    }
  };

  useEffect(() => {
    if (route.name === "search" && route.query) {
      setQuery(route.query);
      if (route.kind) setKind(route.kind);
      void runSearch(route.query, route.kind ?? kind, false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [route.name === "search" ? route.query : undefined]);

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  // Debounced live YTM search suggestions
  useEffect(() => {
    const trimmed = query.trim();
    if (!trimmed || loading || results.length > 0) {
      setSuggestions([]);
      return;
    }
    const ac = new AbortController();
    const timer = window.setTimeout(() => {
      void source.searchSuggestions(trimmed, ac.signal).then((list) => {
        if (!ac.signal.aborted) {
          setSuggestions(list);
          if (list.length > 0) setSuggestionsOpen(true);
        }
      });
    }, 260);
    return () => {
      window.clearTimeout(timer);
      ac.abort();
    };
  }, [query, loading, results.length, source]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void runSearch(query, kind, true);
  };

  const handleKindChange = (nextKind: SearchKind) => {
    setKind(nextKind);
    if (query.trim()) {
      void runSearch(query, nextKind, false);
    }
  };

  const trackResults =
    kind === "songs" || kind === "videos"
      ? results.filter((r): r is Song => r.kind === "song")
      : [];

  return (
    <div className="min-h-[68dvh] flex flex-col">
      {/* Frosted pill search bar matching android-search.webp */}
      <div className="relative">
        <form
          onSubmit={handleSubmit}
          className="dhun-frosted-chip flex items-center gap-2 h-12 px-4 rounded-full focus-within:border-[var(--dhun-accent)]"
        >
          <SearchIcon className="w-[18px] h-[18px] text-[var(--dhun-text-secondary)] shrink-0" />
          <input
            ref={inputRef}
            type="search"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              if (!e.target.value.trim()) {
                setResults([]);
                setContinuationToken(null);
              }
            }}
            placeholder="Search songs, artists, albums..."
            aria-label="Search YouTube Music"
            className="flex-1 min-w-0 h-full bg-transparent border-0 text-[15px] text-[var(--dhun-text)] placeholder:text-[var(--dhun-text-tertiary)] focus:outline-none"
          />
          {query && (
            <button
              type="button"
              onClick={() => {
                setQuery("");
                setResults([]);
                setSuggestions([]);
                setContinuationToken(null);
                setErrorText(null);
                inputRef.current?.focus();
              }}
              aria-label="Clear search"
              className="w-8 h-8 grid place-items-center rounded-full text-[var(--dhun-text-secondary)] hover:bg-[var(--dhun-overlay-hover)]"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </form>

        {/* Live suggestions dropdown */}
        {suggestionsOpen && suggestions.length > 0 && (
          <div className="dhun-glass-dialog absolute inset-x-0 top-14 z-30 rounded-[20px] p-1.5 shadow-2xl">
            {suggestions.slice(0, 7).map((term) => (
              <button
                key={term}
                type="button"
                onClick={() => {
                  setQuery(term);
                  void runSearch(term, kind, true);
                }}
                className="flex items-center gap-3 w-full px-3 py-2.5 rounded-xl text-left text-sm text-[var(--dhun-text)] hover:bg-[var(--dhun-overlay-hover)]"
              >
                <SearchIcon className="w-4 h-4 text-[var(--dhun-text-tertiary)] shrink-0" />
                <span className="truncate">{term}</span>
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Clean Underline Category Filter Strip */}
      <div
        className="flex items-center gap-1 overflow-x-auto border-b border-[var(--dhun-border)] mt-3 pb-0.5"
        role="tablist"
        aria-label="Search filters"
      >
        {FILTERS.map((f) => {
          const active = kind === f.id;
          return (
            <button
              key={f.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => handleKindChange(f.id)}
              className={`relative px-3.5 py-2.5 text-xs font-semibold whitespace-nowrap transition-colors ${
                active
                  ? "text-[var(--dhun-text)]"
                  : "text-[var(--dhun-text-secondary)] hover:text-[var(--dhun-text)]"
              }`}
            >
              <span>{f.label}</span>
              <span
                aria-hidden="true"
                className={`absolute inset-x-3 bottom-0 h-[2px] rounded-full transition-all ${
                  active ? "bg-[var(--dhun-accent)]" : "bg-transparent"
                }`}
              />
            </button>
          );
        })}
      </div>

      {/* Idle State */}
      {!query.trim() && !results.length && (
        <div className="flex-1 flex flex-col justify-center">
          {library.recentSearches.length > 0 ? (
            <section className="mt-8 mb-auto">
              <div className="flex items-center justify-between mb-3">
                <h2 className="text-sm font-semibold uppercase tracking-wider text-[var(--dhun-text-secondary)]">
                  Recent searches
                </h2>
                <button
                  type="button"
                  onClick={clearRecentSearches}
                  className="text-xs font-semibold text-[var(--dhun-text-secondary)] hover:text-[var(--dhun-error)]"
                >
                  Clear all
                </button>
              </div>
              <div className="flex flex-wrap gap-2">
                {library.recentSearches.map((term) => (
                  <button
                    key={term}
                    type="button"
                    onClick={() => {
                      setQuery(term);
                      void runSearch(term, kind, true);
                    }}
                    className="dhun-frosted-chip inline-flex items-center gap-2 min-h-9 px-3.5 rounded-full text-xs font-medium text-[var(--dhun-text)]"
                  >
                    <Clock className="w-3.5 h-3.5 text-[var(--dhun-text-secondary)]" />
                    {term}
                  </button>
                ))}
              </div>
            </section>
          ) : (
            <p className="text-center text-sm text-[var(--dhun-text-secondary)] px-6">
              Search YouTube Music for songs, albums, and artists
            </p>
          )}
        </div>
      )}

      {/* Sample / Error notice */}
      {usingSample && (
        <div className="mt-5 p-3.5 rounded-[18px] dhun-glass-dialog border border-[var(--dhun-warning)]/60 text-xs text-[var(--dhun-text-secondary)]">
          <strong className="text-[var(--dhun-text)] block mb-0.5">{errorText}</strong>
          {DEMO_NOTICE}
        </div>
      )}

      {/* Loading */}
      {loading && (
        <div className="mt-6 flex flex-col gap-2.5">
          {[1, 2, 3, 4, 5].map((i) => (
            <div key={i} className="flex items-center gap-3 p-2">
              <div className="dhun-skeleton w-14 h-14 rounded-[12px]" />
              <div className="flex-1 flex flex-col gap-2">
                <div className="dhun-skeleton h-4 w-1/2 rounded" />
                <div className="dhun-skeleton h-3 w-1/3 rounded" />
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Empty results */}
      {!loading && query.trim() && results.length === 0 && (
        <div className="mt-10 p-8 text-center">
          <p className="text-base font-semibold text-[var(--dhun-text)]">
            No {kind} found for “{query.trim()}”
          </p>
          <p className="text-xs text-[var(--dhun-text-secondary)] mt-1">
            Try another spelling or switch the category filter above.
          </p>
        </div>
      )}

      {/* Results */}
      {!loading && results.length > 0 && (
        <section className="mt-5">
          {kind === "songs" || kind === "videos" ? (
            <ul className="flex flex-col gap-1.5">
              {trackResults.map((song, idx) => (
                <TrackRow
                  key={song.id}
                  song={song}
                  onPlay={() => playQueue(trackResults, idx)}
                />
              ))}
            </ul>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-4">
              {results.map((item) => (
                <MediaCard key={`${item.kind}-${item.id}`} item={item} />
              ))}
            </div>
          )}

          {continuationToken && (
            <div className="flex justify-center mt-6">
              <button
                type="button"
                disabled={loadingMore}
                onClick={() => void loadMore()}
                className="dhun-frosted-chip h-10 px-5 rounded-full text-xs font-semibold text-[var(--dhun-text)] disabled:opacity-50"
              >
                {loadingMore ? "Loading…" : "Load more results"}
              </button>
            </div>
          )}
        </section>
      )}
    </div>
  );
};
