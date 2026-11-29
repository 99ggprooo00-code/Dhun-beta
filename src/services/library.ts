import type {
  AccentId,
  AccentMode,
  AppSettings,
  EqualizerState,
  LibraryData,
  LocalPlaylist,
  LyricsCandidate,
  LyricsProviderPref,
  LyricsTextSize,
  RepeatMode,
  Song,
  ThemeMode,
  VisualizerSensitivity,
} from "../types/dhun";
import { checkBackupText } from "./backupPolicy";
import { DEFAULT_EQUALIZER_STATE, EQUALIZER_BANDS, clampDb } from "../utils/equalizer";

export const STORAGE_KEY = "dhun.web.v3";
export const EXTRAS_STORAGE_KEY = "dhun.extras.v1";
export const FORMAT_VERSION = 3;

export const LIBRARY_LIMITS = {
  likes: 2000,
  history: 200,
  playlists: 200,
  playlistTracks: 1000,
  recentSearches: 10,
} as const;

export const THEMES: readonly ThemeMode[] = ["dark", "light", "black", "system"];
export const ACCENTS: readonly AccentId[] = ["brand", "azure", "jade", "amber", "rose", "cyan"];
export const ACCENT_MODES: readonly AccentMode[] = ["static", "artwork"];
export const LYRICS_SIZES: readonly LyricsTextSize[] = ["small", "default", "large"];
export const LYRICS_PROVIDERS: readonly LyricsProviderPref[] = ["auto", "ytm", "lrclib", "lrclib_search"];
export const VISUALIZER_SENSITIVITIES: readonly VisualizerSensitivity[] = ["relaxed", "reactive"];

export const DEFAULT_SETTINGS: AppSettings = {
  theme: "dark",
  accent: "brand",
  accentMode: "static",
  volume: 0.85,
  repeat: "off",
  shuffle: false,
  sourceId: "innertube",
  countryCode: "US",
  endlessRadio: true,
  recordHistory: true,
  lyricsEnabled: true,
  lyricsAutoScroll: true,
  lyricsTextSize: "default",
  lyricsProvider: "auto",
  lyricsRomanizationEnabled: false,
  backdropBlurPercent: 50,
  backdropBrightnessPercent: 55,
  visualizerSensitivity: "reactive",
};

export interface ExtraPersistedState {
  equalizer: EqualizerState;
  lyricsOffsets: Record<string, number>;
  lyricsMatches: Record<string, LyricsCandidate>;
}

export const DEFAULT_EXTRAS: ExtraPersistedState = {
  equalizer: DEFAULT_EQUALIZER_STATE,
  lyricsOffsets: {},
  lyricsMatches: {},
};

export function emptyLibrary(): LibraryData {
  return {
    likes: [],
    playlists: [],
    history: [],
    snapshots: {},
    recentSearches: [],
    settings: { ...DEFAULT_SETTINGS },
  };
}

function clampNumber(value: unknown, min: number, max: number, fallback: number): number {
  const num = Number(value);
  if (!Number.isFinite(num)) return fallback;
  return Math.min(max, Math.max(min, num));
}

export function createSnapshot(song: Song | null | undefined): Song | null {
  if (!song?.id) return null;
  return {
    kind: "song",
    id: String(song.id),
    title: String(song.title ?? "Untitled"),
    subtitle: String(song.subtitle ?? ""),
    artist: String(song.artist ?? ""),
    album: { id: String(song.album?.id ?? ""), name: String(song.album?.name ?? "") },
    artists: Array.isArray(song.artists)
      ? song.artists.map((a) => ({ id: String(a.id ?? ""), name: String(a.name ?? ""), image: a.image ?? "" }))
      : [],
    year: String(song.year ?? ""),
    language: String(song.language ?? ""),
    duration: clampNumber(song.duration, 0, 24 * 3600, 0),
    image: String(song.image ?? ""),
    imageSmall: String(song.imageSmall ?? song.image ?? ""),
    stream: "",
    streamQuality: "",
    hasLyrics: Boolean(song.hasLyrics),
    explicit: Boolean(song.explicit),
    playCount: Number(song.playCount ?? 0) || 0,
    url: String(song.url ?? ""),
    demo: song.demo,
  };
}

export function pruneSnapshots(library: LibraryData): LibraryData {
  const referenced = new Set<string>([
    ...library.likes,
    ...library.history.map((e) => e.id),
    ...library.playlists.flatMap((p) => p.trackIds),
  ]);
  const snapshots: Record<string, Song> = {};
  for (const [id, song] of Object.entries(library.snapshots ?? {})) {
    if (referenced.has(id)) snapshots[id] = song;
  }
  return { ...library, snapshots };
}

export function normaliseLibrary(raw: unknown): LibraryData {
  const base = emptyLibrary();
  if (!raw || typeof raw !== "object") return base;
  const r = raw as Record<string, unknown>;

  const snapshots: Record<string, Song> = {};
  if (r.snapshots && typeof r.snapshots === "object") {
    for (const [id, value] of Object.entries(r.snapshots as Record<string, unknown>)) {
      const snap = createSnapshot(value as Song);
      if (snap && snap.id === String(id)) snapshots[id] = snap;
    }
  }

  const likes = [
    ...new Set(
      (Array.isArray(r.likes) ? r.likes : [])
        .filter((e) => typeof e === "string" || typeof e === "number")
        .map(String)
        .filter(Boolean),
    ),
  ].slice(0, LIBRARY_LIMITS.likes);

  const history = (Array.isArray(r.history) ? r.history : [])
    .map((entry) => {
      if (typeof entry === "string") return { id: entry, at: 0 };
      const rec = entry as Record<string, unknown>;
      return { id: String(rec?.id ?? ""), at: Number(rec?.at ?? 0) || 0 };
    })
    .filter((e) => e.id)
    .slice(0, LIBRARY_LIMITS.history);

  const playlists: LocalPlaylist[] = (Array.isArray(r.playlists) ? r.playlists : [])
    .map((entry) => {
      const rec = entry as Record<string, unknown>;
      const id = String(rec?.id ?? "");
      const name = String(rec?.name ?? "").trim();
      if (!id || !name) return null;
      return {
        id,
        name: name.slice(0, 120),
        description: String(rec?.description ?? "").slice(0, 400),
        trackIds: [
          ...new Set((Array.isArray(rec?.trackIds) ? rec.trackIds : []).map(String)),
        ]
          .filter(Boolean)
          .slice(0, LIBRARY_LIMITS.playlistTracks),
        createdAt: Number(rec?.createdAt ?? 0) || 0,
        updatedAt: Number(rec?.updatedAt ?? 0) || 0,
      };
    })
    .filter((p): p is LocalPlaylist => Boolean(p))
    .slice(0, LIBRARY_LIMITS.playlists);

  const rawSettings = (r.settings && typeof r.settings === "object" ? r.settings : {}) as Record<string, unknown>;
  const rawCountry =
    typeof rawSettings.countryCode === "string" && /^[A-Za-z]{2}$/.test(rawSettings.countryCode)
      ? rawSettings.countryCode.toUpperCase()
      : DEFAULT_SETTINGS.countryCode;
  const settings: AppSettings = {
    theme: THEMES.includes(rawSettings.theme as ThemeMode)
      ? (rawSettings.theme as ThemeMode)
      : DEFAULT_SETTINGS.theme,
    accent: ACCENTS.includes(rawSettings.accent as AccentId)
      ? (rawSettings.accent as AccentId)
      : DEFAULT_SETTINGS.accent,
    accentMode: ACCENT_MODES.includes(rawSettings.accentMode as AccentMode)
      ? (rawSettings.accentMode as AccentMode)
      : DEFAULT_SETTINGS.accentMode,
    volume: clampNumber(rawSettings.volume, 0, 1, DEFAULT_SETTINGS.volume),
    repeat: ["off", "all", "one"].includes(String(rawSettings.repeat))
      ? (rawSettings.repeat as RepeatMode)
      : "off",
    shuffle: Boolean(rawSettings.shuffle),
    sourceId: typeof rawSettings.sourceId === "string" ? rawSettings.sourceId.slice(0, 40) : DEFAULT_SETTINGS.sourceId,
    countryCode: rawCountry,
    endlessRadio:
      typeof rawSettings.endlessRadio === "boolean"
        ? rawSettings.endlessRadio
        : DEFAULT_SETTINGS.endlessRadio,
    recordHistory:
      typeof rawSettings.recordHistory === "boolean"
        ? rawSettings.recordHistory
        : DEFAULT_SETTINGS.recordHistory,
    lyricsEnabled:
      typeof rawSettings.lyricsEnabled === "boolean"
        ? rawSettings.lyricsEnabled
        : DEFAULT_SETTINGS.lyricsEnabled,
    lyricsAutoScroll:
      typeof rawSettings.lyricsAutoScroll === "boolean"
        ? rawSettings.lyricsAutoScroll
        : DEFAULT_SETTINGS.lyricsAutoScroll,
    lyricsTextSize: LYRICS_SIZES.includes(rawSettings.lyricsTextSize as LyricsTextSize)
      ? (rawSettings.lyricsTextSize as LyricsTextSize)
      : DEFAULT_SETTINGS.lyricsTextSize,
    lyricsProvider: LYRICS_PROVIDERS.includes(rawSettings.lyricsProvider as LyricsProviderPref)
      ? (rawSettings.lyricsProvider as LyricsProviderPref)
      : DEFAULT_SETTINGS.lyricsProvider,
    lyricsRomanizationEnabled:
      typeof rawSettings.lyricsRomanizationEnabled === "boolean"
        ? rawSettings.lyricsRomanizationEnabled
        : DEFAULT_SETTINGS.lyricsRomanizationEnabled,
    backdropBlurPercent: clampNumber(rawSettings.backdropBlurPercent, 25, 150, DEFAULT_SETTINGS.backdropBlurPercent),
    backdropBrightnessPercent: clampNumber(
      rawSettings.backdropBrightnessPercent,
      35,
      110,
      DEFAULT_SETTINGS.backdropBrightnessPercent,
    ),
    visualizerSensitivity: VISUALIZER_SENSITIVITIES.includes(
      rawSettings.visualizerSensitivity as VisualizerSensitivity,
    )
      ? (rawSettings.visualizerSensitivity as VisualizerSensitivity)
      : DEFAULT_SETTINGS.visualizerSensitivity,
  };

  const recentSearches = [
    ...new Set((Array.isArray(r.recentSearches) ? r.recentSearches : []).map((e) => String(e ?? "").trim())),
  ]
    .filter(Boolean)
    .slice(0, LIBRARY_LIMITS.recentSearches);

  return pruneSnapshots({ likes, playlists, history, snapshots, recentSearches, settings });
}

export function loadLibraryFromStorage(): { library: LibraryData; persistent: boolean } {
  try {
    localStorage.setItem(`${STORAGE_KEY}.probe`, "1");
    const ok = localStorage.getItem(`${STORAGE_KEY}.probe`) === "1";
    localStorage.removeItem(`${STORAGE_KEY}.probe`);
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { library: emptyLibrary(), persistent: ok };
    const parsed = JSON.parse(raw);
    return { library: normaliseLibrary(parsed), persistent: ok };
  } catch {
    return { library: emptyLibrary(), persistent: false };
  }
}

export function saveLibraryToStorage(library: LibraryData): boolean {
  try {
    const kept = pruneSnapshots(library);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(kept));
    return true;
  } catch {
    return false;
  }
}

export function loadExtrasFromStorage(): ExtraPersistedState {
  try {
    const raw = localStorage.getItem(EXTRAS_STORAGE_KEY);
    if (!raw) return DEFAULT_EXTRAS;
    const parsed = JSON.parse(raw) as Partial<ExtraPersistedState>;
    const eq = parsed.equalizer;
    const gainsDb = Array.isArray(eq?.gainsDb) && eq.gainsDb.length === EQUALIZER_BANDS.length
      ? eq.gainsDb.map((g) => clampDb(g))
      : [...DEFAULT_EQUALIZER_STATE.gainsDb];
    return {
      equalizer: {
        enabled: Boolean(eq?.enabled),
        presetId: String(eq?.presetId ?? "flat"),
        preampDb: clampDb(eq?.preampDb ?? 12),
        gainsDb,
      },
      lyricsOffsets: parsed.lyricsOffsets && typeof parsed.lyricsOffsets === "object" ? parsed.lyricsOffsets : {},
      lyricsMatches: parsed.lyricsMatches && typeof parsed.lyricsMatches === "object" ? parsed.lyricsMatches : {},
    };
  } catch {
    return DEFAULT_EXTRAS;
  }
}

export function saveExtrasToStorage(extras: ExtraPersistedState): void {
  try {
    localStorage.setItem(EXTRAS_STORAGE_KEY, JSON.stringify(extras));
  } catch {
    // non-fatal
  }
}

export function exportLibraryJson(library: LibraryData): string {
  return JSON.stringify(
    {
      app: "DHUN web",
      version: FORMAT_VERSION,
      exportedAt: new Date().toISOString(),
      ...pruneSnapshots(library),
    },
    null,
    2,
  );
}

export function importLibraryJson(text: string): LibraryData {
  checkBackupText(text);
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new Error("The selected file is not valid JSON.");
  }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    throw new Error("Invalid backup: expected a JSON object.");
  }
  const obj = parsed as Record<string, unknown>;
  if (obj.app !== "DHUN web") {
    throw new Error("Invalid library: this file is not a DHUN web export.");
  }
  if (obj.version !== FORMAT_VERSION) {
    throw new Error(`Invalid library: export version must be ${FORMAT_VERSION}.`);
  }
  return normaliseLibrary(obj);
}

/* Pure Library Mutations */

export function toggleLikeInLibrary(library: LibraryData, song: Song): { library: LibraryData; liked: boolean } {
  const id = String(song.id);
  const exists = library.likes.includes(id);
  if (!exists && library.likes.length >= LIBRARY_LIMITS.likes) {
    return { library, liked: false };
  }
  const likes = exists ? library.likes.filter((e) => e !== id) : [id, ...library.likes];
  const snap = createSnapshot(song);
  const snapshots = !exists && snap ? { ...library.snapshots, [id]: snap } : library.snapshots;
  return { library: pruneSnapshots({ ...library, likes, snapshots }), liked: !exists };
}

export function recordPlayInLibrary(library: LibraryData, song: Song, now = Date.now()): LibraryData {
  const id = String(song.id);
  if (!id || song.demo) return library;
  const history = [{ id, at: now }, ...library.history.filter((e) => e.id !== id)].slice(
    0,
    LIBRARY_LIMITS.history,
  );
  const snap = createSnapshot(song);
  return pruneSnapshots({
    ...library,
    history,
    snapshots: snap ? { ...library.snapshots, [id]: snap } : library.snapshots,
  });
}

export function rememberSearchInLibrary(library: LibraryData, query: string): LibraryData {
  const trimmed = query.trim();
  if (!trimmed) return library;
  const recentSearches = [trimmed, ...library.recentSearches.filter((e) => e !== trimmed)].slice(
    0,
    LIBRARY_LIMITS.recentSearches,
  );
  return { ...library, recentSearches };
}

export function createPlaylistInLibrary(library: LibraryData, name: string, now = Date.now()) {
  const trimmed = name.trim();
  if (!trimmed) return { library, playlist: null };
  const playlist: LocalPlaylist = {
    id: `pl-${Math.floor(now).toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
    name: trimmed.slice(0, 120),
    description: "",
    trackIds: [],
    createdAt: now,
    updatedAt: now,
  };
  return {
    library: { ...library, playlists: [playlist, ...library.playlists].slice(0, LIBRARY_LIMITS.playlists) },
    playlist,
  };
}

export function renamePlaylistInLibrary(library: LibraryData, id: string, name: string, now = Date.now()): LibraryData {
  const trimmed = name.trim();
  if (!trimmed) return library;
  return {
    ...library,
    playlists: library.playlists.map((p) => (p.id === id ? { ...p, name: trimmed.slice(0, 120), updatedAt: now } : p)),
  };
}

export function deletePlaylistInLibrary(library: LibraryData, id: string): LibraryData {
  return pruneSnapshots({
    ...library,
    playlists: library.playlists.filter((p) => p.id !== id),
  });
}

export function addToPlaylistInLibrary(
  library: LibraryData,
  playlistId: string,
  song: Song,
  now = Date.now(),
): { library: LibraryData; added: boolean; reason?: string } {
  const id = String(song.id);
  const target = library.playlists.find((p) => p.id === playlistId);
  if (!target) return { library, added: false, reason: "missing" };
  if (target.trackIds.includes(id)) return { library, added: false, reason: "duplicate" };
  if (target.trackIds.length >= LIBRARY_LIMITS.playlistTracks) return { library, added: false, reason: "limit" };

  const snap = createSnapshot(song);
  return {
    library: pruneSnapshots({
      ...library,
      playlists: library.playlists.map((p) =>
        p.id === playlistId ? { ...p, trackIds: [...p.trackIds, id], updatedAt: now } : p,
      ),
      snapshots: snap ? { ...library.snapshots, [id]: snap } : library.snapshots,
    }),
    added: true,
  };
}

export function removeFromPlaylistInLibrary(
  library: LibraryData,
  playlistId: string,
  songId: string,
  now = Date.now(),
): LibraryData {
  return pruneSnapshots({
    ...library,
    playlists: library.playlists.map((p) =>
      p.id === playlistId
        ? { ...p, trackIds: p.trackIds.filter((id) => id !== songId), updatedAt: now }
        : p,
    ),
  });
}

export function movePlaylistTrackInLibrary(
  library: LibraryData,
  playlistId: string,
  fromIndex: number,
  toIndex: number,
  now = Date.now(),
): LibraryData {
  return {
    ...library,
    playlists: library.playlists.map((p) => {
      if (p.id !== playlistId) return p;
      if (
        fromIndex < 0 ||
        toIndex < 0 ||
        fromIndex >= p.trackIds.length ||
        toIndex >= p.trackIds.length ||
        fromIndex === toIndex
      ) {
        return p;
      }
      const next = [...p.trackIds];
      const [moved] = next.splice(fromIndex, 1);
      next.splice(toIndex, 0, moved);
      return { ...p, trackIds: next, updatedAt: now };
    }),
  };
}

export function playlistSongs(library: LibraryData, playlist: LocalPlaylist): Song[] {
  return playlist.trackIds.map((id) => library.snapshots[id]).filter((s): s is Song => Boolean(s));
}

export function likedSongs(library: LibraryData): Song[] {
  return library.likes.map((id) => library.snapshots[id]).filter((s): s is Song => Boolean(s));
}

export function historySongsWithTimestamps(library: LibraryData): Array<{ song: Song; at: number }> {
  return library.history
    .map((entry) => {
      const song = library.snapshots[entry.id];
      return song ? { song, at: entry.at } : null;
    })
    .filter((item): item is { song: Song; at: number } => Boolean(item));
}
