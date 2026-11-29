import React from "react";
import { Download, Heart, History, ListMusic, Play, Plus, Settings, Trash2 } from "lucide-react";
import { useApp } from "../context/AppContext";
import { dayBucketLabel, formatBytes, metaLine, pluralise, relativeTimeLabel } from "../utils/format";
import { triggerLightHaptic } from "../utils/haptics";
import { historySongsWithTimestamps, likedSongs, playlistSongs } from "../services/library";
import { Artwork } from "../components/Artwork";
import { TrackRow } from "../components/TrackRow";

export const LibraryScreen: React.FC = () => {
  const {
    route,
    navigate,
    library,
    downloads,
    deleteDownload,
    clearDownloads,
    playQueue,
    openCreatePlaylistModal,
    openConfirm,
    clearHistory,
    removeHistoryItem,
  } = useApp();

  const activeTab = route.name === "library" ? route.tab ?? "playlists" : "playlists";
  const likedList = likedSongs(library);
  const historyItems = historySongsWithTimestamps(library);
  const totalDownloadBytes = downloads.reduce((sum, d) => sum + (d.bytes || 0), 0);

  const groupedHistory = historyItems.reduce<Array<{ day: string; items: typeof historyItems }>>(
    (groups, entry) => {
      const label = dayBucketLabel(entry.at);
      const last = groups[groups.length - 1];
      if (last && last.day === label) last.items.push(entry);
      else groups.push({ day: label, items: [entry] });
      return groups;
    },
    [],
  );

  return (
    <div>
      {/* Header matching DHUN mobile/desktop style */}
      <div className="flex items-start justify-between gap-3 mb-5">
        <div>
          <p className="dhun-brand-wordmark text-[11px] font-bold uppercase text-[var(--dhun-accent)] mb-1">
            DHUN
          </p>
          <h1 className="text-[28px] leading-9 font-bold text-[var(--dhun-text)] tracking-tight">
            Your library
          </h1>
          <p className="text-xs text-[var(--dhun-text-secondary)] mt-1">
            {metaLine([
              pluralise(library.playlists.length, "playlist"),
              pluralise(likedList.length, "liked song"),
              pluralise(downloads.length, "offline track"),
            ])}
          </p>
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

      {/* Clean Library Tab Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--dhun-border)] mb-6 pb-0.5">
        <div className="flex items-center gap-1 overflow-x-auto" role="tablist" aria-label="Library sections">
          {(
            [
              { id: "playlists", label: "Playlists", count: library.playlists.length + 1, icon: ListMusic },
              { id: "downloads", label: "Downloads", count: downloads.length, icon: Download },
              { id: "history", label: "History", count: historyItems.length, icon: History },
            ] as const
          ).map((tab) => {
            const active = activeTab === tab.id;
            const Icon = tab.icon;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => {
                  triggerLightHaptic(8);
                  navigate({ name: "library", tab: tab.id });
                }}
                className={`relative px-3.5 py-2.5 text-xs font-semibold inline-flex items-center gap-2 whitespace-nowrap transition-colors ${
                  active
                    ? "text-[var(--dhun-text)]"
                    : "text-[var(--dhun-text-secondary)] hover:text-[var(--dhun-text)]"
                }`}
              >
                <Icon className="w-3.5 h-3.5 shrink-0" />
                <span>{tab.label}</span>
                <span className="opacity-70 tabular-nums">{tab.count}</span>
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

        {activeTab === "playlists" && (
          <button
            type="button"
            onClick={openCreatePlaylistModal}
            className="inline-flex items-center gap-1.5 h-8 px-3 mb-1 rounded-lg text-xs font-semibold text-[var(--dhun-accent)] hover:bg-[var(--dhun-overlay-hover)] transition-colors"
          >
            <Plus className="w-4 h-4" />
            New playlist
          </button>
        )}
      </div>

      {/* Playlists Tab (Borderless Liked Songs & user playlists artwork grid) */}
      {activeTab === "playlists" && (
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-4">
          <button
            type="button"
            onClick={() => navigate({ name: "liked" })}
            className="group flex flex-col gap-2.5 text-left transition-transform duration-150 hover:-translate-y-0.5"
          >
            <div
              className="relative aspect-square w-full rounded-[18px] grid place-items-center overflow-hidden shadow-[0_12px_28px_-8px_rgba(0,0,0,0.48)] ring-1 ring-white/15"
              style={{
                background:
                  "linear-gradient(135deg, var(--dhun-accent-container), color-mix(in srgb, var(--dhun-accent) 45%, var(--dhun-surface-elevated)))",
              }}
            >
              <Heart className="w-12 h-12 text-[var(--dhun-accent)] fill-current" />
            </div>
            <div className="min-w-0 px-0.5">
              <div className="text-[14px] font-semibold truncate text-[var(--dhun-text)]">Liked Songs</div>
              <div className="text-xs text-[var(--dhun-text-secondary)]">
                {pluralise(likedList.length, "song")}
              </div>
            </div>
          </button>

          {library.playlists.map((pl) => {
            const songs = playlistSongs(library, pl);
            return (
              <button
                key={pl.id}
                type="button"
                onClick={() => navigate({ name: "collection", id: pl.id })}
                className="group flex flex-col gap-2.5 text-left transition-transform duration-150 hover:-translate-y-0.5"
              >
                <div className="relative aspect-square w-full rounded-[18px] overflow-hidden shadow-[0_12px_28px_-8px_rgba(0,0,0,0.48)] ring-1 ring-white/10 group-hover:ring-white/25">
                  <Artwork src={songs[0]?.image} alt={pl.name} label={pl.name} />
                </div>
                <div className="min-w-0 px-0.5">
                  <div className="text-[14px] font-semibold truncate text-[var(--dhun-text)]">{pl.name}</div>
                  <div className="text-xs text-[var(--dhun-text-secondary)]">
                    {pluralise(songs.length, "song")}
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      )}

      {/* Downloads Tab */}
      {activeTab === "downloads" && (
        <div>
          <div className="dhun-content-row flex flex-wrap items-center justify-between gap-3 p-4 mb-4 rounded-[20px]">
            <div>
              <div className="text-sm font-semibold text-[var(--dhun-text)]">
                Offline storage ({pluralise(downloads.length, "track")})
              </div>
              <div className="text-xs text-[var(--dhun-text-secondary)]">
                Using {formatBytes(totalDownloadBytes)} in browser IndexedDB
              </div>
            </div>
            {downloads.length > 0 && (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() =>
                    playQueue(
                      downloads.map((d) => d.song),
                      0,
                    )
                  }
                  className="inline-flex items-center gap-1.5 h-9 px-4 rounded-full bg-[var(--dhun-accent)] text-[var(--dhun-on-accent)] text-xs font-semibold"
                >
                  <Play className="w-3.5 h-3.5 fill-current" />
                  Play offline
                </button>
                <button
                  type="button"
                  onClick={() =>
                    openConfirm({
                      title: "Remove all downloads?",
                      body: "Deletes all locally cached audio files from this browser.",
                      confirmLabel: "Clear all",
                      destructive: true,
                      onConfirm: clearDownloads,
                    })
                  }
                  className="dhun-frosted-chip h-9 px-4 rounded-full text-xs font-semibold text-[var(--dhun-error)]"
                >
                  Clear all
                </button>
              </div>
            )}
          </div>

          {downloads.length === 0 ? (
            <div className="p-8 text-center">
              <p className="font-semibold text-[var(--dhun-text)]">No offline tracks yet</p>
              <p className="text-xs text-[var(--dhun-text-secondary)] mt-1">
                Open the three-dot menu on any track and choose “Save for offline”.
              </p>
            </div>
          ) : (
            <ul className="flex flex-col gap-1.5">
              {downloads.map((dl, idx) => (
                <TrackRow
                  key={dl.songId}
                  song={dl.song}
                  subtitleOverride={metaLine([dl.song.artist, formatBytes(dl.bytes)])}
                  onPlay={() =>
                    playQueue(
                      downloads.map((d) => d.song),
                      idx,
                    )
                  }
                  contextMenuExtra={
                    <button
                      type="button"
                      onClick={() => void deleteDownload(dl.songId)}
                      aria-label={`Delete offline copy of ${dl.song.title}`}
                      className="w-10 h-10 grid place-items-center rounded-full text-[var(--dhun-text-secondary)] hover:text-[var(--dhun-error)] hover:bg-[var(--dhun-overlay-hover)]"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  }
                />
              ))}
            </ul>
          )}
        </div>
      )}

      {/* History Tab */}
      {activeTab === "history" && (
        <div>
          <div className="flex items-center justify-between mb-4">
            <span className="text-xs text-[var(--dhun-text-secondary)]">
              {library.settings.recordHistory
                ? "Listening history recording is on."
                : "Listening history recording is paused in Settings."}
            </span>
            {historyItems.length > 0 && (
              <button
                type="button"
                onClick={() =>
                  openConfirm({
                    title: "Clear listening history?",
                    body: "Removes all recently played entries from this browser.",
                    confirmLabel: "Clear history",
                    destructive: true,
                    onConfirm: clearHistory,
                  })
                }
                className="text-xs font-semibold text-[var(--dhun-error)] hover:underline"
              >
                Clear history
              </button>
            )}
          </div>

          {groupedHistory.length === 0 ? (
            <div className="p-8 text-center">
              <p className="font-semibold text-[var(--dhun-text)]">Nothing played yet</p>
              <p className="text-xs text-[var(--dhun-text-secondary)] mt-1">
                Tracks you play appear here grouped by day.
              </p>
            </div>
          ) : (
            <div className="flex flex-col gap-6">
              {groupedHistory.map((group) => (
                <section key={group.day}>
                  <h2 className="text-xs font-semibold uppercase tracking-wider text-[var(--dhun-text-secondary)] mb-2">
                    {group.day}
                  </h2>
                  <ul className="flex flex-col gap-1.5">
                    {group.items.map(({ song, at }) => (
                      <TrackRow
                        key={`${song.id}-${at}`}
                        song={song}
                        subtitleOverride={metaLine([song.artist, relativeTimeLabel(at)])}
                        onPlay={() =>
                          playQueue(
                            historyItems.map((h) => h.song),
                            historyItems.findIndex((h) => h.song.id === song.id),
                          )
                        }
                        contextMenuExtra={
                          <button
                            type="button"
                            onClick={() => removeHistoryItem(song.id)}
                            aria-label={`Remove ${song.title} from history`}
                            className="w-10 h-10 grid place-items-center rounded-full text-[var(--dhun-text-secondary)] hover:text-[var(--dhun-error)] hover:bg-[var(--dhun-overlay-hover)]"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        }
                      />
                    ))}
                  </ul>
                </section>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
