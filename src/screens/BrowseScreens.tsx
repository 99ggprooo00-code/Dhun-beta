import React, { useEffect, useState } from "react";
import { ArrowDown, ArrowLeft, ArrowUp, Edit2, Play, Shuffle, Trash2 } from "lucide-react";
import { useApp } from "../context/AppContext";
import type { Album, ArtistPageData, Playlist, Song } from "../types/dhun";
import { demoAlbumById, demoArtistById, demoPlaylistById } from "../data/demo";
import { describeFailure } from "../services/api";
import { formatCount, formatDuration, metaLine, pluralise } from "../utils/format";
import { triggerLightHaptic } from "../utils/haptics";
import { likedSongs, playlistSongs } from "../services/library";
import { Artwork } from "../components/Artwork";
import { TrackRow } from "../components/TrackRow";
import { HorizontalRail } from "../components/HorizontalRail";

interface EntityHeroProps {
  kicker: string;
  title: string;
  meta: string;
  description?: string;
  image?: string;
  round?: boolean;
  songs: Song[];
  extraActions?: React.ReactNode;
}

const EntityHero: React.FC<EntityHeroProps> = ({
  kicker,
  title,
  meta,
  description,
  image,
  round = false,
  songs,
  extraActions,
}) => {
  const { playQueue, goBack } = useApp();

  return (
    <div className="mb-6">
      <button
        type="button"
        onClick={() => {
          triggerLightHaptic(8);
          goBack();
        }}
        className="dhun-frosted-chip inline-flex items-center gap-1.5 mb-4 h-9 px-3.5 rounded-full text-xs font-semibold text-[var(--dhun-text)]"
      >
        <ArrowLeft className="w-4 h-4" />
        Back
      </button>

      <div className="flex flex-col sm:flex-row items-center sm:items-end gap-6">
        <div
          className={`w-44 h-44 sm:w-48 sm:h-48 overflow-hidden shadow-[0_16px_40px_-10px_rgba(0,0,0,0.55)] ring-1 ring-white/15 shrink-0 ${
            round ? "rounded-full" : "rounded-[22px]"
          }`}
        >
          <Artwork src={image} alt={title} label={title} round={round} resolution="hero" size="lg" />
        </div>

        <div className="flex flex-col gap-1.5 min-w-0 flex-1 text-center sm:text-left items-center sm:items-start">
          <span className="text-[11px] font-bold uppercase tracking-widest text-[var(--dhun-accent)]">
            {kicker}
          </span>
          <h1 className="text-2xl sm:text-3xl font-bold text-[var(--dhun-text)] break-words leading-tight">
            {title}
          </h1>
          <p className="text-xs sm:text-sm text-[var(--dhun-text-secondary)]">{meta}</p>
          {description && (
            <p className="text-xs text-[var(--dhun-text-secondary)] max-w-xl line-clamp-3 mt-0.5">
              {description}
            </p>
          )}

          <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2 mt-3">
            {songs.length > 0 && (
              <>
                <button
                  type="button"
                  onClick={() => playQueue(songs, 0)}
                  className="inline-flex items-center gap-2 h-10 px-5 rounded-full bg-[var(--dhun-accent)] text-[var(--dhun-on-accent)] text-xs font-semibold shadow-md"
                >
                  <Play className="w-4 h-4 fill-current" />
                  Play all
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const shuffled = [...songs].sort(() => Math.random() - 0.5);
                    playQueue(shuffled, 0);
                  }}
                  className="dhun-frosted-chip inline-flex items-center gap-2 h-10 px-4 rounded-full text-xs font-semibold text-[var(--dhun-text)]"
                >
                  <Shuffle className="w-4 h-4" />
                  Shuffle
                </button>
              </>
            )}
            {extraActions}
          </div>
        </div>
      </div>
    </div>
  );
};

export const AlbumScreen: React.FC<{ id: string }> = ({ id }) => {
  const { source, playQueue } = useApp();
  const [album, setAlbum] = useState<Album | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const demo = demoAlbumById(id);
    if (demo) {
      setAlbum(demo);
      setLoading(false);
      return;
    }
    const ac = new AbortController();
    setLoading(true);
    setError(null);
    void source
      .album(id, ac.signal)
      .then((res) => {
        if (!ac.signal.aborted) setAlbum(res);
      })
      .catch((err) => {
        if (!ac.signal.aborted) setError(describeFailure(err).body);
      })
      .finally(() => {
        if (!ac.signal.aborted) setLoading(false);
      });
    return () => ac.abort();
  }, [id, source]);

  if (loading) return <p className="text-sm text-[var(--dhun-text-secondary)]">Loading album…</p>;
  if (error || !album) {
    return (
      <div className="p-6 rounded-[22px] dhun-glass-dialog">
        <p className="font-semibold">Could not load album</p>
        <p className="text-xs text-[var(--dhun-text-secondary)] mt-1">{error ?? "Not found."}</p>
      </div>
    );
  }

  return (
    <div>
      <EntityHero
        kicker={album.demo ? "Sample album" : "Album"}
        title={album.title}
        meta={metaLine([
          album.artist,
          album.year,
          pluralise(album.songs.length || album.songCount, "song"),
          album.duration > 0 && formatDuration(album.duration),
        ])}
        image={album.image}
        songs={album.songs}
      />

      <ul className="flex flex-col gap-1.5">
        {album.songs.map((song, idx) => (
          <TrackRow key={song.id} song={song} index={idx} onPlay={() => playQueue(album.songs, idx)} />
        ))}
      </ul>
    </div>
  );
};

export const ArtistScreen: React.FC<{ id: string }> = ({ id }) => {
  const { source, playQueue } = useApp();
  const [data, setData] = useState<ArtistPageData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const demo = demoArtistById(id);
    if (demo) {
      setData(demo);
      setLoading(false);
      return;
    }
    const ac = new AbortController();
    setLoading(true);
    setError(null);
    void source
      .artist(id, ac.signal)
      .then((res) => {
        if (!ac.signal.aborted) setData(res);
      })
      .catch((err) => {
        if (!ac.signal.aborted) setError(describeFailure(err).body);
      })
      .finally(() => {
        if (!ac.signal.aborted) setLoading(false);
      });
    return () => ac.abort();
  }, [id, source]);

  if (loading) return <p className="text-sm text-[var(--dhun-text-secondary)]">Loading artist…</p>;
  if (error || !data) {
    return (
      <div className="p-6 rounded-[22px] dhun-glass-dialog">
        <p className="font-semibold">Could not load artist</p>
        <p className="text-xs text-[var(--dhun-text-secondary)] mt-1">{error ?? "Not found."}</p>
      </div>
    );
  }

  return (
    <div>
      <EntityHero
        kicker={data.artist.demo ? "Sample artist" : "Artist"}
        title={data.artist.title}
        meta={metaLine([
          data.monthlyListeners || (data.artist.followerCount > 0 ? `${formatCount(data.artist.followerCount)} listeners` : ""),
          data.artist.dominantLanguage,
        ])}
        description={data.artist.description}
        image={data.artist.image}
        round
        songs={data.songs}
      />

      {data.songs.length > 0 && (
        <section>
          <h2 className="text-[21px] font-semibold mb-3">Top songs</h2>
          <ul className="flex flex-col gap-1.5">
            {data.songs.map((song, idx) => (
              <TrackRow key={song.id} song={song} index={idx} onPlay={() => playQueue(data.songs, idx)} />
            ))}
          </ul>
        </section>
      )}

      {data.albums.length > 0 && <HorizontalRail title="Albums" items={data.albums} />}
      {data.singles && data.singles.length > 0 && <HorizontalRail title="Singles & EPs" items={data.singles} />}
      {data.featuredPlaylists && data.featuredPlaylists.length > 0 && (
        <HorizontalRail title="Featured playlists" items={data.featuredPlaylists} />
      )}
      {data.relatedArtists && data.relatedArtists.length > 0 && (
        <HorizontalRail title="Fans might also like" items={data.relatedArtists} />
      )}
    </div>
  );
};

export const PlaylistScreen: React.FC<{ id: string }> = ({ id }) => {
  const { source, playQueue } = useApp();
  const [playlist, setPlaylist] = useState<Playlist | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const demo = demoPlaylistById(id);
    if (demo) {
      setPlaylist(demo);
      setLoading(false);
      return;
    }
    const ac = new AbortController();
    setLoading(true);
    setError(null);
    void source
      .playlist(id, ac.signal)
      .then((res) => {
        if (!ac.signal.aborted) setPlaylist(res);
      })
      .catch((err) => {
        if (!ac.signal.aborted) setError(describeFailure(err).body);
      })
      .finally(() => {
        if (!ac.signal.aborted) setLoading(false);
      });
    return () => ac.abort();
  }, [id, source]);

  if (loading) return <p className="text-sm text-[var(--dhun-text-secondary)]">Loading playlist…</p>;
  if (error || !playlist) {
    return (
      <div className="p-6 rounded-[22px] dhun-glass-dialog">
        <p className="font-semibold">Could not load playlist</p>
        <p className="text-xs text-[var(--dhun-text-secondary)] mt-1">{error ?? "Not found."}</p>
      </div>
    );
  }

  return (
    <div>
      <EntityHero
        kicker={playlist.demo ? "Sample playlist" : "Playlist"}
        title={playlist.title}
        meta={metaLine([
          playlist.owner,
          pluralise(playlist.songs.length || playlist.songCount, "song"),
          playlist.duration > 0 && formatDuration(playlist.duration),
        ])}
        description={playlist.description}
        image={playlist.image}
        songs={playlist.songs}
      />

      <ul className="flex flex-col gap-1.5">
        {playlist.songs.map((song, idx) => (
          <TrackRow key={song.id} song={song} index={idx} onPlay={() => playQueue(playlist.songs, idx)} />
        ))}
      </ul>
    </div>
  );
};

export const CollectionScreen: React.FC<{ id: string }> = ({ id }) => {
  const {
    library,
    playQueue,
    openRenamePlaylistModal,
    openConfirm,
    deletePlaylist,
    removeTrackFromPlaylist,
    movePlaylistTrack,
    navigate,
  } = useApp();

  const pl = library.playlists.find((p) => p.id === id);
  if (!pl) {
    return (
      <div className="p-6 rounded-[22px] dhun-glass-dialog">
        <p className="font-semibold">Playlist not found</p>
        <button
          type="button"
          onClick={() => navigate({ name: "library", tab: "playlists" })}
          className="mt-3 px-4 h-10 rounded-full bg-[var(--dhun-accent)] text-[var(--dhun-on-accent)] text-xs font-semibold"
        >
          Go to Library
        </button>
      </div>
    );
  }

  const songs = playlistSongs(library, pl);
  const totalSec = songs.reduce((sum, s) => sum + (s.duration || 0), 0);

  return (
    <div>
      <EntityHero
        kicker="Your playlist"
        title={pl.name}
        meta={metaLine([pluralise(songs.length, "song"), totalSec > 0 && formatDuration(totalSec)])}
        description={pl.description}
        image={songs[0]?.image}
        songs={songs}
        extraActions={
          <>
            <button
              type="button"
              onClick={() => openRenamePlaylistModal(pl.id, pl.name)}
              className="dhun-frosted-chip inline-flex items-center gap-1.5 h-10 px-4 rounded-full text-xs font-semibold"
            >
              <Edit2 className="w-3.5 h-3.5" />
              Rename
            </button>
            <button
              type="button"
              onClick={() =>
                openConfirm({
                  title: `Delete "${pl.name}"?`,
                  body: "This removes the local playlist. Your liked songs and downloaded tracks stay intact.",
                  confirmLabel: "Delete playlist",
                  destructive: true,
                  onConfirm: () => {
                    deletePlaylist(pl.id);
                    navigate({ name: "library", tab: "playlists" });
                  },
                })
              }
              className="dhun-frosted-chip inline-flex items-center gap-1.5 h-10 px-4 rounded-full text-[var(--dhun-error)] text-xs font-semibold"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Delete
            </button>
          </>
        }
      />

      {songs.length === 0 ? (
        <div className="p-8 text-center">
          <p className="font-semibold">This playlist is empty</p>
          <p className="text-xs text-[var(--dhun-text-secondary)] mt-1">
            Use the three-dot menu on any track to add songs here.
          </p>
        </div>
      ) : (
        <ul className="flex flex-col gap-1.5">
          {songs.map((song, idx) => (
            <TrackRow
              key={song.id}
              song={song}
              index={idx}
              onPlay={() => playQueue(songs, idx)}
              contextMenuExtra={
                <div className="flex items-center">
                  <button
                    type="button"
                    disabled={idx === 0}
                    onClick={() => movePlaylistTrack(pl.id, idx, idx - 1)}
                    aria-label="Move track up"
                    className="w-9 h-9 grid place-items-center rounded-full text-[var(--dhun-text-secondary)] hover:bg-[var(--dhun-overlay-hover)] disabled:opacity-25"
                  >
                    <ArrowUp className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    disabled={idx === songs.length - 1}
                    onClick={() => movePlaylistTrack(pl.id, idx, idx + 1)}
                    aria-label="Move track down"
                    className="w-9 h-9 grid place-items-center rounded-full text-[var(--dhun-text-secondary)] hover:bg-[var(--dhun-overlay-hover)] disabled:opacity-25"
                  >
                    <ArrowDown className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => removeTrackFromPlaylist(pl.id, song.id)}
                    aria-label={`Remove ${song.title} from playlist`}
                    className="w-9 h-9 grid place-items-center rounded-full text-[var(--dhun-text-secondary)] hover:text-[var(--dhun-error)] hover:bg-[var(--dhun-overlay-hover)]"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              }
            />
          ))}
        </ul>
      )}
    </div>
  );
};

export const LikedSongsScreen: React.FC = () => {
  const { library, playQueue } = useApp();
  const songs = likedSongs(library);
  const totalSec = songs.reduce((sum, s) => sum + (s.duration || 0), 0);

  return (
    <div>
      <EntityHero
        kicker="Saved collection"
        title="Liked Songs"
        meta={metaLine([pluralise(songs.length, "song"), totalSec > 0 && formatDuration(totalSec)])}
        image={songs[0]?.image}
        songs={songs}
      />

      {songs.length === 0 ? (
        <div className="p-8 text-center">
          <p className="font-semibold">No liked songs yet</p>
          <p className="text-xs text-[var(--dhun-text-secondary)] mt-1">
            Tap the heart on any song to save it in your Liked Songs folder.
          </p>
        </div>
      ) : (
        <ul className="flex flex-col gap-1.5">
          {songs.map((song, idx) => (
            <TrackRow key={song.id} song={song} index={idx} onPlay={() => playQueue(songs, idx)} />
          ))}
        </ul>
      )}
    </div>
  );
};
