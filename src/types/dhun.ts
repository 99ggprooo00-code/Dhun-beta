export type ThemeMode = "dark" | "light" | "black" | "system";
export type ResolvedTheme = "dark" | "light" | "black";
export type AccentId = "brand" | "azure" | "jade" | "amber" | "rose" | "cyan";
export type AccentMode = "static" | "artwork";
export type RepeatMode = "off" | "all" | "one";
export type SearchKind = "songs" | "videos" | "albums" | "artists" | "playlists";
export type HomeMood = "for-you" | "focus" | "chill" | "workout" | "party";
export type LyricsTextSize = "small" | "default" | "large";
export type LyricsProviderPref = "auto" | "ytm" | "lrclib" | "lrclib_search";
export type VisualizerSensitivity = "relaxed" | "reactive";

export type PlaybackStatus =
  | "idle"
  | "loading"
  | "playing"
  | "paused"
  | "ended"
  | "error"
  | "blocked";

export interface ArtistCredit {
  id: string;
  name: string;
  image?: string;
}

export interface AlbumRef {
  id: string;
  name: string;
}

export interface Song {
  kind: "song";
  id: string;
  title: string;
  subtitle: string;
  artist: string;
  artists: ArtistCredit[];
  album: AlbumRef;
  year: string;
  language: string;
  duration: number; // seconds
  image: string;
  imageSmall: string;
  stream: string;
  streamQuality: string;
  hasLyrics: boolean;
  explicit: boolean;
  playCount: number;
  url: string;
  demo?: boolean;
}

export interface Album {
  kind: "album";
  id: string;
  title: string;
  artist: string;
  artists: ArtistCredit[];
  year: string;
  language: string;
  songCount: number;
  duration: number;
  image: string;
  songs: Song[];
  url: string;
  demo?: boolean;
}

export interface Artist {
  kind: "artist";
  id: string;
  title: string;
  image: string;
  imageSmall: string;
  description: string;
  followerCount: number;
  verified: boolean;
  dominantLanguage: string;
  dominantType: string;
  url: string;
  demo?: boolean;
}

export interface ArtistPageData {
  artist: Artist;
  monthlyListeners?: string | null;
  songs: Song[];
  topSongsPlaylistId?: string | null;
  albums: Album[];
  singles?: Album[];
  featuredPlaylists?: Playlist[];
  relatedArtists?: Artist[];
}

export interface Playlist {
  kind: "playlist";
  id: string;
  title: string;
  description: string;
  owner: string;
  year: string;
  language: string;
  songCount: number;
  duration: number;
  image: string;
  songs: Song[];
  url: string;
  demo?: boolean;
}

export type MediaItem = Song | Album | Artist | Playlist;

export interface HomeSection {
  id: string;
  title: string;
  subtitle?: string;
  kind: "songs" | "albums" | "artists" | "playlists";
  items: MediaItem[];
}

export interface HomeFeedPage {
  sections: HomeSection[];
  quickPicks: Song[];
  continuationToken: string | null;
}

export interface SearchPageResult {
  query: string;
  songs: Song[];
  videos: Song[];
  albums: Album[];
  artists: Artist[];
  playlists: Playlist[];
  continuationToken: string | null;
}

export interface LocalPlaylist {
  id: string;
  name: string;
  description: string;
  trackIds: string[];
  createdAt: number;
  updatedAt: number;
}

export interface HistoryEntry {
  id: string;
  at: number;
}

export interface AppSettings {
  theme: ThemeMode;
  accent: AccentId;
  accentMode: AccentMode;
  volume: number;
  repeat: RepeatMode;
  shuffle: boolean;
  sourceId: string;
  countryCode: string;
  endlessRadio: boolean;
  recordHistory: boolean;
  lyricsEnabled: boolean;
  lyricsAutoScroll: boolean;
  lyricsTextSize: LyricsTextSize;
  lyricsProvider: LyricsProviderPref;
  lyricsRomanizationEnabled: boolean;
  backdropBlurPercent: number;
  backdropBrightnessPercent: number;
  visualizerSensitivity: VisualizerSensitivity;
}

export interface LibraryData {
  likes: string[];
  playlists: LocalPlaylist[];
  history: HistoryEntry[];
  snapshots: Record<string, Song>;
  recentSearches: string[];
  settings: AppSettings;
}

export interface LyricsWord {
  startIndex: number;
  endIndex: number;
  startTimeMs: number;
  endTimeMs: number | null;
}

export interface LyricsLine {
  startTimeMs: number | null;
  endTimeMs?: number | null;
  text: string;
  words: LyricsWord[];
  translation: string | null;
  romanized?: string | null;
  isBackground?: boolean;
  agent?: string;
}

export interface LyricsCandidate {
  id: number | string;
  trackName: string;
  artistName: string;
  albumName: string;
  duration: number | null;
  instrumental: boolean;
  plainLyrics: string;
  syncedLyrics: string;
  provider?: string;
}

export interface LyricsState {
  status: "idle" | "loading" | "synced" | "plain" | "instrumental" | "not_found" | "error";
  lines: LyricsLine[];
  plainText: string;
  sourceLabel: string;
  offsetMs: number;
  errorMessage?: string;
}

export interface EqualizerPreset {
  id: string;
  displayName: string;
  preampDb: number;
  gainsDb: number[];
}

export interface EqualizerState {
  enabled: boolean;
  presetId: string;
  preampDb: number;
  gainsDb: number[];
}

export type DownloadStatus = "completed" | "downloading" | "failed";

export interface DownloadItem {
  songId: string;
  song: Song;
  status: DownloadStatus;
  bytes: number;
  downloadedAt: number;
  errorMessage?: string;
}

export interface FailureInfo {
  title: string;
  body: string;
  technical: string;
  kind: string;
}

export interface HostAttempt {
  id: string;
  label: string;
  origin: string;
  kind: string;
  status: number | null;
  message: string;
}

export type Route =
  | { name: "home" }
  | { name: "search"; query?: string; kind?: SearchKind }
  | { name: "library"; tab?: "playlists" | "downloads" | "history" }
  | { name: "liked" }
  | { name: "collection"; id: string }
  | { name: "album"; id: string }
  | { name: "artist"; id: string }
  | { name: "playlist"; id: string }
  | { name: "settings" }
  | { name: "about"; docId?: string };
