import React, { useEffect, useState } from "react";
import {
  Check,
  Clock,
  Disc,
  Download,
  FileText,
  Heart,
  ListMusic,
  ListPlus,
  Minus,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  Sliders,
  Trash2,
  User,
  X,
} from "lucide-react";
import { useApp } from "../context/AppContext";
import type { LyricsCandidate, LyricsProviderPref } from "../types/dhun";
import { searchLyricsCandidates } from "../services/lyrics";
import { TTML_MAX_INPUT_CHARS } from "../utils/ttmlParser";
import { artworkUrlList } from "../utils/artworkUrls";
import { formatDuration, pluralise } from "../utils/format";
import { Artwork } from "./Artwork";
import { EqualizerPanel } from "./EqualizerPanel";

const PROVIDER_OPTIONS: Array<{ id: LyricsProviderPref; label: string }> = [
  { id: "auto", label: "Auto" },
  { id: "ytm", label: "YouTube Music" },
  { id: "lrclib", label: "LRCLIB" },
  { id: "lrclib_search", label: "LRCLIB Search" },
];

export const LyricsControlsDialog: React.FC<{
  isOpen: boolean;
  onClose: () => void;
  onOpenMatchPicker: (showTtml?: boolean) => void;
}> = ({ isOpen, onClose, onOpenMatchPicker }) => {
  const {
    currentTrack,
    lyrics,
    library,
    updateSettings,
    setLyricsOffset,
    clearManualLyricsMatch,
    refreshLyrics,
  } = useApp();

  if (!isOpen || !currentTrack) return null;

  const offsetSec = lyrics.offsetMs / 1000;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[var(--dhun-scrim)] p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Lyrics controls"
        className="dhun-glass-dialog relative overflow-hidden w-full max-w-md rounded-t-[28px] sm:rounded-[var(--dhun-shape-card-large)] p-5 pb-6 shadow-2xl flex flex-col gap-4"
        onClick={(e) => e.stopPropagation()}
      >
        {currentTrack.image && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -inset-8 -z-10 bg-cover bg-center opacity-20 blur-2xl"
            style={{ backgroundImage: `url("${artworkUrlList(currentTrack.image)}")` }}
          />
        )}

        <div className="w-10 h-1 mx-auto rounded-full bg-[var(--dhun-border-strong)] sm:hidden" />

        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h3 className="text-base font-semibold text-[var(--dhun-text)]">Lyrics</h3>
            <p className="text-xs text-[var(--dhun-text-secondary)] truncate">
              {currentTrack.title} · {currentTrack.artist}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close lyrics controls"
            className="dhun-frosted-chip w-9 h-9 grid place-items-center rounded-full shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Action rail: Edit / Refetch / Search */}
        <div className="grid grid-cols-3 gap-2">
          <button
            type="button"
            onClick={() => {
              onClose();
              onOpenMatchPicker(true);
            }}
            className="dhun-content-row flex flex-col items-center justify-center gap-1.5 py-2.5 rounded-[var(--dhun-shape-medium)] text-xs font-semibold text-[var(--dhun-text)]"
          >
            <FileText className="w-4 h-4 text-[var(--dhun-accent)]" />
            <span>Edit TTML</span>
          </button>

          <button
            type="button"
            onClick={() => {
              clearManualLyricsMatch(currentTrack.id);
              refreshLyrics();
            }}
            className="dhun-content-row flex flex-col items-center justify-center gap-1.5 py-2.5 rounded-[var(--dhun-shape-medium)] text-xs font-semibold text-[var(--dhun-text)]"
          >
            <RefreshCw className="w-4 h-4 text-[var(--dhun-accent)]" />
            <span>Refetch</span>
          </button>

          <button
            type="button"
            onClick={() => {
              onClose();
              onOpenMatchPicker(false);
            }}
            className="dhun-content-row flex flex-col items-center justify-center gap-1.5 py-2.5 rounded-[var(--dhun-shape-medium)] text-xs font-semibold text-[var(--dhun-text)]"
          >
            <Search className="w-4 h-4 text-[var(--dhun-accent)]" />
            <span>Search</span>
          </button>
        </div>

        {/* Romanization toggle */}
        <div className="dhun-content-row flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-[var(--dhun-shape-medium)]">
          <div>
            <div className="text-sm font-medium text-[var(--dhun-text)]">Romanized lyrics</div>
            <div className="text-[11px] text-[var(--dhun-text-secondary)]">
              Show phonetic transliteration under non-Latin lines
            </div>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={library.settings.lyricsRomanizationEnabled}
            onClick={() =>
              updateSettings({
                lyricsRomanizationEnabled: !library.settings.lyricsRomanizationEnabled,
              })
            }
            className={`px-3.5 py-1.5 rounded-full text-xs font-semibold transition-colors ${
              library.settings.lyricsRomanizationEnabled
                ? "bg-[var(--dhun-accent)] text-[var(--dhun-on-accent)]"
                : "bg-[var(--dhun-surface-variant)] text-[var(--dhun-text-secondary)]"
            }`}
          >
            {library.settings.lyricsRomanizationEnabled ? "On" : "Off"}
          </button>
        </div>

        {/* Lyrics provider selector */}
        <div className="flex flex-col gap-2">
          <div className="text-xs font-semibold text-[var(--dhun-text-secondary)]">
            Lyrics provider
          </div>
          <div className="flex flex-wrap gap-1.5">
            {PROVIDER_OPTIONS.map((opt) => {
              const active = library.settings.lyricsProvider === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => updateSettings({ lyricsProvider: opt.id })}
                  className={`px-3 py-1.5 rounded-full text-xs font-semibold border transition-colors ${
                    active
                      ? "bg-[var(--dhun-accent)] border-[var(--dhun-accent)] text-[var(--dhun-on-accent)]"
                      : "dhun-frosted-chip text-[var(--dhun-text-secondary)]"
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Timing offset slider (-10s to +10s) */}
        <div className="dhun-content-row flex flex-col gap-2 p-3.5 rounded-[var(--dhun-shape-medium)]">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-[var(--dhun-text-secondary)]">
              Timing offset
            </span>
            <div className="flex items-center gap-2">
              <span className="text-xs font-semibold tabular-nums text-[var(--dhun-text)]">
                {offsetSec > 0 ? "+" : ""}
                {offsetSec.toFixed(2)}s
              </span>
              {lyrics.offsetMs !== 0 && (
                <button
                  type="button"
                  onClick={() => setLyricsOffset(currentTrack.id, 0)}
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-[var(--dhun-accent)] hover:underline"
                >
                  <RotateCcw className="w-3 h-3" />
                  Reset
                </button>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setLyricsOffset(currentTrack.id, Math.max(-10_000, lyrics.offsetMs - 250))}
              aria-label="Delay lyrics by 0.25s"
              className="dhun-frosted-chip p-1.5 rounded-full"
            >
              <Minus className="w-3.5 h-3.5" />
            </button>
            <input
              type="range"
              min={-10_000}
              max={10_000}
              step={100}
              value={lyrics.offsetMs}
              onChange={(e) => setLyricsOffset(currentTrack.id, Number(e.target.value))}
              aria-label="Lyrics sync offset"
              className="dhun-range flex-1 cursor-pointer"
            />
            <button
              type="button"
              onClick={() => setLyricsOffset(currentTrack.id, Math.min(10_000, lyrics.offsetMs + 250))}
              aria-label="Advance lyrics by 0.25s"
              className="dhun-frosted-chip p-1.5 rounded-full"
            >
              <Plus className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="flex justify-between text-[10px] tabular-nums text-[var(--dhun-text-tertiary)] px-7">
            <span>-10s</span>
            <span>-5s</span>
            <span>0</span>
            <span>+5s</span>
            <span>+10s</span>
          </div>
        </div>

        <button
          type="button"
          onClick={() => {
            onClose();
            onOpenMatchPicker(false);
          }}
          className="text-center text-xs font-semibold text-[var(--dhun-accent)] hover:underline pt-1"
        >
          Find lyrics matches for this song
        </button>
      </div>
    </div>
  );
};

export const LyricsMatchPicker: React.FC<{
  isOpen: boolean;
  onClose: () => void;
  initialShowTtml?: boolean;
}> = ({ isOpen, onClose, initialShowTtml = false }) => {
  const {
    currentTrack,
    selectLyricsCandidate,
    clearManualLyricsMatch,
    applyLocalTtmlLyrics,
  } = useApp();

  const [searchQuery, setSearchQuery] = useState("");
  const [searching, setSearching] = useState(false);
  const [candidates, setCandidates] = useState<LyricsCandidate[]>([]);
  const [searchError, setSearchError] = useState<string | null>(null);

  const [showTtml, setShowTtml] = useState(initialShowTtml);
  const [ttmlInput, setTtmlInput] = useState("");
  const [ttmlError, setTtmlError] = useState<string | null>(null);

  useEffect(() => {
    setShowTtml(initialShowTtml);
  }, [initialShowTtml, isOpen]);

  useEffect(() => {
    if (!isOpen || !currentTrack) return;
    const initial = `${currentTrack.title} ${currentTrack.artist}`.trim();
    setSearchQuery(initial);
    if (initialShowTtml) return;
    const ac = new AbortController();
    setSearching(true);
    setSearchError(null);
    void searchLyricsCandidates(initial, ac.signal)
      .then((res) => {
        if (!ac.signal.aborted) setCandidates(res);
      })
      .catch((err) => {
        if (!ac.signal.aborted) {
          setSearchError((err as Error)?.message ?? "Could not search LRCLIB.");
        }
      })
      .finally(() => {
        if (!ac.signal.aborted) setSearching(false);
      });
    return () => ac.abort();
  }, [isOpen, currentTrack?.id, initialShowTtml]);

  if (!isOpen || !currentTrack) return null;

  const runSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!searchQuery.trim()) return;
    setSearching(true);
    setSearchError(null);
    try {
      const res = await searchLyricsCandidates(searchQuery);
      setCandidates(res);
    } catch (err) {
      setSearchError((err as Error)?.message ?? "Could not search LRCLIB.");
    } finally {
      setSearching(false);
    }
  };

  const applyTtml = (e: React.FormEvent) => {
    e.preventDefault();
    setTtmlError(null);
    try {
      applyLocalTtmlLyrics(currentTrack.id, ttmlInput, currentTrack.title, currentTrack.artist);
      onClose();
    } catch (err) {
      setTtmlError((err as Error)?.message ?? "Could not parse TTML.");
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[var(--dhun-scrim)] p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Choose lyric match"
        className="dhun-glass-dialog relative overflow-hidden w-full max-w-xl max-h-[85dvh] flex flex-col rounded-t-[28px] sm:rounded-[var(--dhun-shape-card-large)] p-5 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-3 mb-3">
          <div>
            <h3 className="text-base font-semibold text-[var(--dhun-text)]">Choose lyric match</h3>
            <p className="text-xs text-[var(--dhun-text-secondary)]">
              Search LRCLIB or apply a local TTML timed lyrics document
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close match picker"
            className="dhun-frosted-chip w-9 h-9 grid place-items-center rounded-full"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={runSearch} className="flex gap-2 mb-3">
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Song title and artist"
            className="flex-1 min-w-0 h-11 px-3.5 rounded-[var(--dhun-shape-medium)] border border-[var(--dhun-border-strong)] bg-[var(--dhun-surface-variant)] text-sm text-[var(--dhun-text)]"
          />
          <button
            type="submit"
            className="px-4 h-11 rounded-full bg-[var(--dhun-accent)] text-[var(--dhun-on-accent)] text-sm font-semibold"
          >
            Search
          </button>
        </form>

        <div className="flex items-center justify-between gap-2 mb-3">
          <button
            type="button"
            onClick={() => {
              clearManualLyricsMatch(currentTrack.id);
              onClose();
            }}
            className="text-xs font-semibold text-[var(--dhun-accent)] hover:underline"
          >
            Use automatic matching
          </button>

          <button
            type="button"
            onClick={() => setShowTtml((v) => !v)}
            className="text-xs font-semibold text-[var(--dhun-text-secondary)] hover:text-[var(--dhun-text)]"
          >
            {showTtml ? "Hide TTML editor" : "Paste / Edit local TTML"}
          </button>
        </div>

        {showTtml && (
          <form onSubmit={applyTtml} className="mb-3 flex flex-col gap-2 p-3 rounded-[var(--dhun-shape-medium)] bg-[var(--dhun-surface-variant)] border border-[var(--dhun-border)]">
            <label className="text-xs font-semibold text-[var(--dhun-text-secondary)]">
              Paste TTML lyrics XML (up to {TTML_MAX_INPUT_CHARS.toLocaleString()} characters)
            </label>
            <textarea
              value={ttmlInput}
              onChange={(e) => setTtmlInput(e.target.value)}
              maxLength={TTML_MAX_INPUT_CHARS}
              rows={5}
              placeholder='<tt><body><div><p begin="00:12.40" end="00:16.10">Line text</p></div></body></tt>'
              className="w-full p-2.5 rounded-[var(--dhun-shape-small)] border border-[var(--dhun-border-strong)] bg-[var(--dhun-background)] text-xs font-mono text-[var(--dhun-text)]"
            />
            {ttmlError && <p className="text-xs text-[var(--dhun-error)]">{ttmlError}</p>}
            <div className="flex justify-end">
              <button
                type="submit"
                className="px-4 h-9 rounded-full bg-[var(--dhun-accent)] text-[var(--dhun-on-accent)] text-xs font-semibold"
              >
                Apply TTML lyrics
              </button>
            </div>
          </form>
        )}

        <div className="overflow-y-auto flex-1 flex flex-col gap-2 pr-1">
          {searching && (
            <p className="text-sm text-[var(--dhun-text-secondary)] py-4">Searching LRCLIB…</p>
          )}
          {searchError && (
            <p className="text-sm text-[var(--dhun-error)] py-2">{searchError}</p>
          )}
          {!searching && !searchError && candidates.length === 0 && (
            <p className="text-sm text-[var(--dhun-text-secondary)] py-4">
              No matching entries returned.
            </p>
          )}
          {candidates.map((cand) => (
            <button
              key={cand.id}
              type="button"
              onClick={() => {
                selectLyricsCandidate(currentTrack.id, cand);
                onClose();
              }}
              className="dhun-content-row flex items-center justify-between gap-3 p-3 rounded-[var(--dhun-shape-medium)] text-left"
            >
              <div className="min-w-0">
                <div className="text-sm font-semibold text-[var(--dhun-text)] truncate">
                  {cand.trackName}
                </div>
                <div className="text-xs text-[var(--dhun-text-secondary)] truncate">
                  {cand.artistName}
                  {cand.albumName ? ` · ${cand.albumName}` : ""}
                  {cand.duration ? ` · ${formatDuration(cand.duration)}` : ""}
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <span className="text-[11px] font-semibold uppercase text-[var(--dhun-accent)]">
                  {cand.syncedLyrics ? "Synced" : cand.instrumental ? "Instrumental" : "Plain"}
                </span>
                <Check className="w-4 h-4 text-[var(--dhun-text-tertiary)]" />
              </div>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
};

export const GlobalModals: React.FC = () => {
  const {
    trackMenuSong,
    closeTrackMenu,
    addToPlaylistSong,
    openAddToPlaylist,
    closeAddToPlaylist,
    playlistFormMode,
    closePlaylistFormModal,
    confirmDialog,
    closeConfirm,
    shortcutsOpen,
    setShortcutsOpen,
    equalizerModalOpen,
    setEqualizerModalOpen,
    sleepTimerRemainingSec,
    setSleepTimerMinutes,
    playNextInQueue,
    enqueueTrack,
    isLiked,
    toggleLike,
    isDownloaded,
    downloadingIds,
    downloadSong,
    deleteDownload,
    navigate,
    library,
    createPlaylist,
    renamePlaylist,
    addTrackToPlaylist,
  } = useApp();

  const [playlistNameInput, setPlaylistNameInput] = useState("");
  const [sleepPickerOpen, setSleepPickerOpen] = useState(false);

  useEffect(() => {
    if (playlistFormMode?.mode === "create") setPlaylistNameInput("");
    else if (playlistFormMode?.mode === "rename") setPlaylistNameInput(playlistFormMode.initialName);
  }, [playlistFormMode]);

  useEffect(() => {
    if (!trackMenuSong) setSleepPickerOpen(false);
  }, [trackMenuSong]);

  const handlePlaylistSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = playlistNameInput.trim();
    if (!trimmed || !playlistFormMode) return;
    if (playlistFormMode.mode === "create") {
      const id = createPlaylist(trimmed);
      if (id && addToPlaylistSong) {
        addTrackToPlaylist(id, addToPlaylistSong);
        closeAddToPlaylist();
      }
    } else {
      renamePlaylist(playlistFormMode.id, trimmed);
    }
    closePlaylistFormModal();
  };

  return (
    <>
      {/* Track overflow sheet (blurred cover inside .dhun-glass-dialog matching TrackMenuSurface) */}
      {trackMenuSong && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[var(--dhun-scrim)] p-0 sm:p-4"
          onClick={closeTrackMenu}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label={`Actions for ${trackMenuSong.title}`}
            className="dhun-glass-dialog relative overflow-hidden w-full max-w-lg rounded-t-[28px] sm:rounded-[var(--dhun-shape-card-large)] p-4 pb-6 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            {trackMenuSong.image && (
              <div
                aria-hidden="true"
                className="pointer-events-none absolute -inset-8 -z-10 bg-cover bg-center opacity-20 blur-2xl"
                style={{ backgroundImage: `url("${artworkUrlList(trackMenuSong.image)}")` }}
              />
            )}

            <div className="w-12 h-1 mx-auto mb-3 rounded-full bg-[var(--dhun-border-strong)] sm:hidden" />

            <div className="flex items-center gap-3 pb-3 border-b border-[var(--dhun-border)]">
              <div className="w-12 h-12 rounded-[var(--dhun-shape-medium)] overflow-hidden shrink-0">
                <Artwork
                  src={trackMenuSong.imageSmall || trackMenuSong.image}
                  alt={trackMenuSong.title}
                  label={trackMenuSong.title}
                  size="sm"
                />
              </div>
              <div className="flex-1 min-w-0">
                <div className="text-base font-semibold truncate text-[var(--dhun-text)]">
                  {trackMenuSong.title}
                </div>
                <div className="text-xs text-[var(--dhun-text-secondary)] truncate">
                  {trackMenuSong.artist}
                </div>
              </div>
              <button
                type="button"
                onClick={closeTrackMenu}
                aria-label="Close menu"
                className="dhun-frosted-chip w-9 h-9 grid place-items-center rounded-full"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex flex-col mt-2">
              <button
                type="button"
                onClick={() => {
                  playNextInQueue(trackMenuSong);
                  closeTrackMenu();
                }}
                className="flex items-center gap-3 min-h-11 px-2.5 rounded-[var(--dhun-shape-medium)] hover:bg-[var(--dhun-overlay-hover)] text-sm font-medium text-left"
              >
                <ListPlus className="w-5 h-5 text-[var(--dhun-text-secondary)]" />
                Play next in queue
              </button>

              <button
                type="button"
                onClick={() => {
                  enqueueTrack(trackMenuSong);
                  closeTrackMenu();
                }}
                className="flex items-center gap-3 min-h-11 px-2.5 rounded-[var(--dhun-shape-medium)] hover:bg-[var(--dhun-overlay-hover)] text-sm font-medium text-left"
              >
                <ListMusic className="w-5 h-5 text-[var(--dhun-text-secondary)]" />
                Add to queue
              </button>

              <button
                type="button"
                onClick={() => {
                  toggleLike(trackMenuSong);
                  closeTrackMenu();
                }}
                className="flex items-center gap-3 min-h-11 px-2.5 rounded-[var(--dhun-shape-medium)] hover:bg-[var(--dhun-overlay-hover)] text-sm font-medium text-left"
              >
                <Heart
                  className={`w-5 h-5 ${
                    isLiked(trackMenuSong.id) ? "text-[var(--dhun-accent)] fill-current" : "text-[var(--dhun-text-secondary)]"
                  }`}
                />
                {isLiked(trackMenuSong.id) ? "Remove from Liked Songs" : "Add to Liked Songs"}
              </button>

              <button
                type="button"
                onClick={() => {
                  const s = trackMenuSong;
                  closeTrackMenu();
                  openAddToPlaylist(s);
                }}
                className="flex items-center gap-3 min-h-11 px-2.5 rounded-[var(--dhun-shape-medium)] hover:bg-[var(--dhun-overlay-hover)] text-sm font-medium text-left"
              >
                <Plus className="w-5 h-5 text-[var(--dhun-text-secondary)]" />
                Add to playlist…
              </button>

              {!trackMenuSong.demo && (
                <button
                  type="button"
                  onClick={() => {
                    const s = trackMenuSong;
                    closeTrackMenu();
                    if (isDownloaded(s.id)) {
                      void deleteDownload(s.id);
                    } else {
                      void downloadSong(s);
                    }
                  }}
                  className="flex items-center gap-3 min-h-11 px-2.5 rounded-[var(--dhun-shape-medium)] hover:bg-[var(--dhun-overlay-hover)] text-sm font-medium text-left"
                >
                  {isDownloaded(trackMenuSong.id) ? (
                    <>
                      <Trash2 className="w-5 h-5 text-[var(--dhun-error)]" />
                      Remove offline download
                    </>
                  ) : (
                    <>
                      <Download className="w-5 h-5 text-[var(--dhun-text-secondary)]" />
                      {downloadingIds.includes(trackMenuSong.id) ? "Downloading…" : "Save for offline"}
                    </>
                  )}
                </button>
              )}

              <button
                type="button"
                onClick={() => {
                  closeTrackMenu();
                  setEqualizerModalOpen(true);
                }}
                className="flex items-center gap-3 min-h-11 px-2.5 rounded-[var(--dhun-shape-medium)] hover:bg-[var(--dhun-overlay-hover)] text-sm font-medium text-left"
              >
                <Sliders className="w-5 h-5 text-[var(--dhun-text-secondary)]" />
                Equalizer (10-band)
              </button>

              <div className="flex flex-col">
                <button
                  type="button"
                  onClick={() => setSleepPickerOpen((v) => !v)}
                  className="flex items-center justify-between gap-3 min-h-11 px-2.5 rounded-[var(--dhun-shape-medium)] hover:bg-[var(--dhun-overlay-hover)] text-sm font-medium text-left"
                >
                  <span className="inline-flex items-center gap-3">
                    <Clock className="w-5 h-5 text-[var(--dhun-text-secondary)]" />
                    Sleep timer
                  </span>
                  {sleepTimerRemainingSec !== null && (
                    <span className="text-xs tabular-nums text-[var(--dhun-accent)] font-semibold">
                      {formatDuration(sleepTimerRemainingSec)}
                    </span>
                  )}
                </button>
                {sleepPickerOpen && (
                  <div className="flex flex-wrap gap-1.5 px-3 py-2">
                    {[15, 30, 45, 60].map((mins) => (
                      <button
                        key={mins}
                        type="button"
                        onClick={() => {
                          setSleepTimerMinutes(mins);
                          closeTrackMenu();
                        }}
                        className="dhun-frosted-chip px-3 py-1 rounded-full text-xs font-semibold"
                      >
                        {mins}m
                      </button>
                    ))}
                    {sleepTimerRemainingSec !== null && (
                      <button
                        type="button"
                        onClick={() => {
                          setSleepTimerMinutes(null);
                          closeTrackMenu();
                        }}
                        className="px-3 py-1 rounded-full text-xs font-semibold bg-[var(--dhun-error-container)] text-[var(--dhun-error)]"
                      >
                        Off
                      </button>
                    )}
                  </div>
                )}
              </div>

              {trackMenuSong.album.id && (
                <button
                  type="button"
                  onClick={() => {
                    const id = trackMenuSong.album.id;
                    closeTrackMenu();
                    navigate({ name: "album", id });
                  }}
                  className="flex items-center gap-3 min-h-11 px-2.5 rounded-[var(--dhun-shape-medium)] hover:bg-[var(--dhun-overlay-hover)] text-sm font-medium text-left"
                >
                  <Disc className="w-5 h-5 text-[var(--dhun-text-secondary)]" />
                  Go to album: {trackMenuSong.album.name}
                </button>
              )}

              {trackMenuSong.artists
                .filter((a) => a.id)
                .map((artist) => (
                  <button
                    key={artist.id}
                    type="button"
                    onClick={() => {
                      closeTrackMenu();
                      navigate({ name: "artist", id: artist.id });
                    }}
                    className="flex items-center gap-3 min-h-11 px-2.5 rounded-[var(--dhun-shape-medium)] hover:bg-[var(--dhun-overlay-hover)] text-sm font-medium text-left"
                  >
                    <User className="w-5 h-5 text-[var(--dhun-text-secondary)]" />
                    Go to artist: {artist.name}
                  </button>
                ))}
            </div>
          </div>
        </div>
      )}

      {/* Equalizer Modal */}
      {equalizerModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[var(--dhun-scrim)] p-0 sm:p-4"
          onClick={() => setEqualizerModalOpen(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="10-band Equalizer"
            className="dhun-glass-dialog w-full max-w-2xl max-h-[90dvh] overflow-y-auto rounded-t-[28px] sm:rounded-[var(--dhun-shape-card-large)] p-5 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex justify-end mb-1">
              <button
                type="button"
                onClick={() => setEqualizerModalOpen(false)}
                aria-label="Close equalizer"
                className="dhun-frosted-chip w-9 h-9 grid place-items-center rounded-full"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <EqualizerPanel />
          </div>
        </div>
      )}

      {/* Add to Playlist Picker */}
      {addToPlaylistSong && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[var(--dhun-scrim)] p-0 sm:p-4"
          onClick={closeAddToPlaylist}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Add track to playlist"
            className="dhun-glass-dialog w-full max-w-md rounded-t-[28px] sm:rounded-[var(--dhun-shape-card-large)] p-5 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between mb-3">
              <div>
                <h3 className="text-base font-semibold">Add to playlist</h3>
                <p className="text-xs text-[var(--dhun-text-secondary)] truncate max-w-[260px]">
                  {addToPlaylistSong.title}
                </p>
              </div>
              <button
                type="button"
                onClick={closeAddToPlaylist}
                aria-label="Close"
                className="dhun-frosted-chip w-9 h-9 grid place-items-center rounded-full"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {library.playlists.length === 0 ? (
              <p className="text-sm text-[var(--dhun-text-secondary)] py-2">
                No playlists yet. Create your first playlist below.
              </p>
            ) : (
              <div className="flex flex-col gap-1.5 max-h-64 overflow-y-auto mb-3">
                {library.playlists.map((pl) => {
                  const alreadyIn = pl.trackIds.includes(addToPlaylistSong.id);
                  return (
                    <button
                      key={pl.id}
                      type="button"
                      onClick={() => {
                        addTrackToPlaylist(pl.id, addToPlaylistSong);
                        closeAddToPlaylist();
                      }}
                      className="dhun-content-row flex items-center justify-between gap-2 p-3 rounded-[var(--dhun-shape-medium)] text-left"
                    >
                      <div className="min-w-0">
                        <div className="text-sm font-semibold truncate">{pl.name}</div>
                        <div className="text-xs text-[var(--dhun-text-secondary)]">
                          {pluralise(pl.trackIds.length, "song")}
                        </div>
                      </div>
                      {alreadyIn && <Check className="w-4 h-4 text-[var(--dhun-accent)] shrink-0" />}
                    </button>
                  );
                })}
              </div>
            )}

            <form
              onSubmit={(e) => {
                e.preventDefault();
                const name = playlistNameInput.trim();
                if (!name) return;
                const newId = createPlaylist(name);
                if (newId) {
                  addTrackToPlaylist(newId, addToPlaylistSong);
                  setPlaylistNameInput("");
                  closeAddToPlaylist();
                }
              }}
              className="flex gap-2 pt-2 border-t border-[var(--dhun-border)]"
            >
              <input
                type="text"
                value={playlistNameInput}
                onChange={(e) => setPlaylistNameInput(e.target.value)}
                placeholder="New playlist name…"
                maxLength={120}
                className="flex-1 min-w-0 h-11 px-3 rounded-[var(--dhun-shape-medium)] border border-[var(--dhun-border-strong)] bg-[var(--dhun-surface-variant)] text-sm"
              />
              <button
                type="submit"
                className="px-4 h-11 rounded-full bg-[var(--dhun-accent)] text-[var(--dhun-on-accent)] text-xs font-semibold"
              >
                Create & Add
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Create / Rename Playlist Dialog */}
      {playlistFormMode && !addToPlaylistSong && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[var(--dhun-scrim)] p-4"
          onClick={closePlaylistFormModal}
        >
          <div
            role="dialog"
            aria-modal="true"
            className="dhun-glass-dialog w-full max-w-sm rounded-[var(--dhun-shape-card-large)] p-5 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="text-base font-semibold mb-3">
              {playlistFormMode.mode === "create" ? "Create playlist" : "Rename playlist"}
            </h3>
            <form onSubmit={handlePlaylistSubmit} className="flex flex-col gap-3">
              <input
                type="text"
                autoFocus
                value={playlistNameInput}
                onChange={(e) => setPlaylistNameInput(e.target.value)}
                placeholder="Playlist name"
                maxLength={120}
                className="h-11 px-3.5 rounded-[var(--dhun-shape-medium)] border border-[var(--dhun-border-strong)] bg-[var(--dhun-surface-variant)] text-sm"
              />
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={closePlaylistFormModal}
                  className="px-4 h-10 rounded-full border border-[var(--dhun-border-strong)] text-xs font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 h-10 rounded-full bg-[var(--dhun-accent)] text-[var(--dhun-on-accent)] text-xs font-semibold"
                >
                  {playlistFormMode.mode === "create" ? "Create" : "Save"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Confirm Dialog */}
      {confirmDialog && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[var(--dhun-scrim)] p-4"
          onClick={closeConfirm}
        >
          <div
            role="alertdialog"
            aria-modal="true"
            className="dhun-glass-dialog w-full max-w-sm rounded-[var(--dhun-shape-card-large)] p-5 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="text-base font-semibold text-[var(--dhun-text)]">{confirmDialog.title}</h3>
            <p className="text-sm text-[var(--dhun-text-secondary)] mt-2">{confirmDialog.body}</p>
            <div className="flex justify-end gap-2 mt-5">
              <button
                type="button"
                onClick={closeConfirm}
                className="px-4 h-10 rounded-full border border-[var(--dhun-border-strong)] text-xs font-semibold"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={async () => {
                  await confirmDialog.onConfirm();
                  closeConfirm();
                }}
                className={`px-4 h-10 rounded-full text-xs font-semibold ${
                  confirmDialog.destructive
                    ? "bg-[var(--dhun-error)] text-[var(--dhun-on-error)]"
                    : "bg-[var(--dhun-accent)] text-[var(--dhun-on-accent)]"
                }`}
              >
                {confirmDialog.confirmLabel}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Keyboard Shortcuts Modal */}
      {shortcutsOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[var(--dhun-scrim)] p-4"
          onClick={() => setShortcutsOpen(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Keyboard shortcuts"
            className="dhun-glass-dialog w-full max-w-md rounded-[var(--dhun-shape-card-large)] p-5 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-base font-semibold">Keyboard shortcuts</h3>
              <button
                type="button"
                onClick={() => setShortcutsOpen(false)}
                aria-label="Close"
                className="dhun-frosted-chip w-9 h-9 grid place-items-center rounded-full"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <dl className="flex flex-col gap-2 text-sm">
              {[
                ["Space / K", "Play or pause"],
                ["← / → or J / L", "Seek back / forward 10s"],
                ["↑ / ↓", "Volume up / down"],
                ["N / P", "Next / previous track"],
                ["S / R", "Toggle shuffle / cycle repeat"],
                ["M", "Mute or unmute"],
                ["F", "Expand or collapse player"],
                ["Q", "Open or close queue sheet"],
                ["/", "Jump to Search"],
                ["?", "Show keyboard shortcuts"],
              ].map(([key, desc]) => (
                <div
                  key={key}
                  className="flex items-center justify-between gap-4 py-1.5 border-b border-[var(--dhun-border)]"
                >
                  <dt>
                    <kbd className="px-2 py-0.5 rounded bg-[var(--dhun-surface-variant)] border border-[var(--dhun-border-strong)] font-mono text-xs">
                      {key}
                    </kbd>
                  </dt>
                  <dd className="text-xs text-[var(--dhun-text-secondary)]">{desc}</dd>
                </div>
              ))}
            </dl>
          </div>
        </div>
      )}
    </>
  );
};
