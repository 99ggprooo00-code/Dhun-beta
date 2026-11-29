import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import type {
  AccentId,
  AppSettings,
  DownloadItem,
  EqualizerState,
  HomeMood,
  LibraryData,
  LyricsCandidate,
  LyricsState,
  MediaItem,
  PlaybackStatus,
  ResolvedTheme,
  Route,
  SearchKind,
  Song,
  ThemeMode,
} from "../types/dhun";
import {
  API_SOURCES,
  CatalogueSource,
  fallbackStreamProxyUrl,
  resolvePlayableStream,
  streamProxyUrl,
} from "../services/api";
import { YtIframeController } from "../services/ytIframePlayer";
import {
  addToPlaylistInLibrary,
  createPlaylistInLibrary,
  deletePlaylistInLibrary,
  emptyLibrary,
  exportLibraryJson,
  importLibraryJson,
  loadExtrasFromStorage,
  loadLibraryFromStorage,
  movePlaylistTrackInLibrary,
  recordPlayInLibrary,
  rememberSearchInLibrary,
  removeFromPlaylistInLibrary,
  renamePlaylistInLibrary,
  saveExtrasToStorage,
  saveLibraryToStorage,
  toggleLikeInLibrary,
  type ExtraPersistedState,
} from "../services/library";
import {
  clearAllDownloads,
  downloadTrackOffline,
  getOfflineAudioObjectUrl,
  listDownloads,
  removeDownload,
} from "../services/downloads";
import { buildLyricsLines, fetchLyricsForTrack } from "../services/lyrics";
import { parseTtmlToLyrics } from "../utils/ttmlParser";
import { artworkUrlList, artworkUrlNowPlaying } from "../utils/artworkUrls";
import {
  DEFAULT_EQUALIZER_STATE,
  EQUALIZER_PRESETS,
  WebAudioEqualizer,
  clampDb,
  findMatchingPreset,
} from "../utils/equalizer";
import { extractImageAccent, extractSeedAccent } from "../utils/format";
import { reorderQueueList } from "../utils/queueReorder";

export interface ConfirmState {
  title: string;
  body: string;
  confirmLabel: string;
  destructive?: boolean;
  onConfirm: () => void | Promise<void>;
}

export interface ToastMessage {
  id: number;
  text: string;
  tone?: "default" | "warn";
}

function parseHashRoute(): Route {
  const raw = window.location.hash.replace(/^#\/?/, "");
  if (!raw || raw === "home") return { name: "home" };
  const [segment, ...rest] = raw.split("/");
  const arg = decodeURIComponent(rest.join("/"));
  switch (segment) {
    case "search":
      return { name: "search", query: arg || undefined };
    case "library":
      if (arg === "downloads" || arg === "history") return { name: "library", tab: arg };
      return { name: "library", tab: "playlists" };
    case "liked":
      return { name: "liked" };
    case "collection":
      return arg ? { name: "collection", id: arg } : { name: "library", tab: "playlists" };
    case "album":
      return arg ? { name: "album", id: arg } : { name: "home" };
    case "artist":
      return arg ? { name: "artist", id: arg } : { name: "home" };
    case "playlist":
      return arg ? { name: "playlist", id: arg } : { name: "home" };
    case "settings":
      return { name: "settings" };
    case "about":
      return { name: "about", docId: arg || "about" };
    default:
      return { name: "home" };
  }
}

export function routeToHash(route: Route): string {
  switch (route.name) {
    case "home":
      return "#/home";
    case "search":
      return route.query ? `#/search/${encodeURIComponent(route.query)}` : "#/search";
    case "library":
      return `#/library/${route.tab ?? "playlists"}`;
    case "liked":
      return "#/liked";
    case "collection":
      return `#/collection/${encodeURIComponent(route.id)}`;
    case "album":
      return `#/album/${encodeURIComponent(route.id)}`;
    case "artist":
      return `#/artist/${encodeURIComponent(route.id)}`;
    case "playlist":
      return `#/playlist/${encodeURIComponent(route.id)}`;
    case "settings":
      return "#/settings";
    case "about":
      return `#/about/${encodeURIComponent(route.docId ?? "about")}`;
  }
}

function shuffleTracks(list: Song[], keepFirstId?: string): Song[] {
  const copy = [...list];
  if (keepFirstId) {
    const idx = copy.findIndex((s) => s.id === keepFirstId);
    if (idx > 0) {
      const [first] = copy.splice(idx, 1);
      for (let i = copy.length - 1; i > 0; i -= 1) {
        const j = Math.floor(Math.random() * (i + 1));
        [copy[i], copy[j]] = [copy[j], copy[i]];
      }
      return [first, ...copy];
    }
  }
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

interface AppContextValue {
  route: Route;
  navigate: (route: Route) => void;
  goBack: () => void;

  // Theme & Settings
  library: LibraryData;
  libraryPersistent: boolean;
  resolvedTheme: ResolvedTheme;
  updateSettings: (patch: Partial<AppSettings>) => void;

  // Catalogue Source
  source: CatalogueSource;
  sourceMode: "live" | "sample" | "connecting";
  setSourceMode: (mode: "live" | "sample" | "connecting") => void;
  homeMood: HomeMood;
  setHomeMood: (mood: HomeMood) => void;

  // Library actions
  isLiked: (songId: string) => boolean;
  toggleLike: (song: Song) => void;
  rememberSearch: (query: string) => void;
  clearRecentSearches: () => void;
  clearHistory: () => void;
  removeHistoryItem: (songId: string) => void;
  createPlaylist: (name: string) => string | null;
  renamePlaylist: (id: string, name: string) => void;
  deletePlaylist: (id: string) => void;
  addTrackToPlaylist: (playlistId: string, song: Song) => boolean;
  removeTrackFromPlaylist: (playlistId: string, songId: string) => void;
  movePlaylistTrack: (playlistId: string, fromIndex: number, toIndex: number) => void;
  exportLibrary: () => string;
  importLibrary: (jsonText: string) => void;
  eraseLibrary: () => void;

  // Player
  queue: Song[];
  queueIndex: number;
  currentTrack: Song | null;
  playbackStatus: PlaybackStatus;
  playbackError: string | null;
  streamNotice: string | null;
  currentTime: number;
  duration: number;
  isPlayerExpanded: boolean;
  setPlayerExpanded: (expanded: boolean) => void;
  queueSheetOpen: boolean;
  setQueueSheetOpen: React.Dispatch<React.SetStateAction<boolean>>;
  muted: boolean;
  toggleMute: () => void;
  suggestions: Song[];
  playQueue: (tracks: Song[], startIndex?: number) => void;
  playTrack: (song: Song) => void;
  retryPlayback: () => void;
  togglePlayPause: () => void;
  seekTo: (seconds: number) => void;
  nextTrack: () => void;
  prevTrack: () => void;
  playNextInQueue: (song: Song) => void;
  enqueueTrack: (song: Song) => void;
  removeQueueItem: (index: number) => void;
  moveQueueItem: (from: number, to: number) => void;
  cycleRepeat: () => void;
  toggleShuffle: () => void;
  setVolume: (v: number) => void;
  sleepTimerRemainingSec: number | null;
  setSleepTimerMinutes: (minutes: number | null) => void;

  // Equalizer & Visualizer
  equalizer: EqualizerState;
  eqCorsNote: string | null;
  analyserNode: AnalyserNode | null;
  setEqualizerEnabled: (enabled: boolean) => void;
  setEqualizerPreset: (presetId: string) => void;
  setEqualizerBand: (bandIndex: number, gainDb: number) => void;
  setEqualizerPreamp: (preampDb: number) => void;

  // Lyrics
  lyrics: LyricsState;
  setLyricsOffset: (songId: string, offsetMs: number) => void;
  selectLyricsCandidate: (songId: string, candidate: LyricsCandidate) => void;
  clearManualLyricsMatch: (songId: string) => void;
  clearAllLyricsPreferences: () => void;
  refreshLyrics: () => void;
  applyLocalTtmlLyrics: (songId: string, ttmlText: string, trackTitle: string, artistName: string) => void;

  // Offline Downloads
  downloads: DownloadItem[];
  downloadingIds: string[];
  isDownloaded: (songId: string) => boolean;
  downloadSong: (song: Song) => Promise<void>;
  deleteDownload: (songId: string) => Promise<void>;
  clearDownloads: () => Promise<void>;

  // Modals & Toasts
  trackMenuSong: Song | null;
  openTrackMenu: (song: Song) => void;
  closeTrackMenu: () => void;
  addToPlaylistSong: Song | null;
  openAddToPlaylist: (song: Song) => void;
  closeAddToPlaylist: () => void;
  playlistFormMode: { mode: "create" } | { mode: "rename"; id: string; initialName: string } | null;
  openCreatePlaylistModal: () => void;
  openRenamePlaylistModal: (id: string, initialName: string) => void;
  closePlaylistFormModal: () => void;
  confirmDialog: ConfirmState | null;
  openConfirm: (cfg: ConfirmState) => void;
  closeConfirm: () => void;
  shortcutsOpen: boolean;
  setShortcutsOpen: (open: boolean) => void;
  equalizerModalOpen: boolean;
  setEqualizerModalOpen: (open: boolean) => void;
  toast: ToastMessage | null;
  showToast: (text: string, tone?: "default" | "warn") => void;

  // Helper navigation
  openMediaItem: (item: MediaItem) => void;
}

const AppContext = createContext<AppContextValue | null>(null);

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [route, setRoute] = useState<Route>(() => parseHashRoute());

  const initialStorage = useMemo(() => loadLibraryFromStorage(), []);
  const [library, setLibrary] = useState<LibraryData>(initialStorage.library);
  const [libraryPersistent, setLibraryPersistent] = useState<boolean>(initialStorage.persistent);
  const [extras, setExtras] = useState<ExtraPersistedState>(() => loadExtrasFromStorage());

  const [homeMood, setHomeMood] = useState<HomeMood>("for-you");
  const [sourceMode, setSourceMode] = useState<"live" | "sample" | "connecting">("connecting");

  // Player state
  const [queue, setQueue] = useState<Song[]>([]);
  const [originalQueue, setOriginalQueue] = useState<Song[]>([]);
  const [queueIndex, setQueueIndex] = useState<number>(-1);
  const [playbackStatus, setPlaybackStatus] = useState<PlaybackStatus>("idle");
  const [playbackError, setPlaybackError] = useState<string | null>(null);
  const [streamNotice, setStreamNotice] = useState<string | null>(null);
  const [currentTime, setCurrentTime] = useState<number>(0);
  const [duration, setDuration] = useState<number>(0);
  const [muted, setMuted] = useState<boolean>(false);
  const [isPlayerExpanded, setPlayerExpanded] = useState<boolean>(false);
  const [queueSheetOpen, setQueueSheetOpen] = useState<boolean>(false);
  const [suggestions, setSuggestions] = useState<Song[]>([]);
  const [sleepTimerRemainingSec, setSleepTimerRemainingSec] = useState<number | null>(null);
  const [eqCorsNote, setEqCorsNote] = useState<string | null>(null);
  const [analyserNode, setAnalyserNode] = useState<AnalyserNode | null>(null);

  // Lyrics state
  const [lyrics, setLyrics] = useState<LyricsState>({
    status: "idle",
    lines: [],
    plainText: "",
    sourceLabel: "",
    offsetMs: 0,
  });

  // Downloads state
  const [downloads, setDownloads] = useState<DownloadItem[]>([]);
  const [downloadingIds, setDownloadingIds] = useState<string[]>([]);

  // Modals & Toast
  const [trackMenuSong, setTrackMenuSong] = useState<Song | null>(null);
  const [addToPlaylistSong, setAddToPlaylistSong] = useState<Song | null>(null);
  const [playlistFormMode, setPlaylistFormMode] = useState<
    { mode: "create" } | { mode: "rename"; id: string; initialName: string } | null
  >(null);
  const [confirmDialog, setConfirmDialog] = useState<ConfirmState | null>(null);
  const [shortcutsOpen, setShortcutsOpen] = useState<boolean>(false);
  const [equalizerModalOpen, setEqualizerModalOpen] = useState<boolean>(false);
  const [lyricsRefreshNonce, setLyricsRefreshNonce] = useState<number>(0);
  const [toast, setToast] = useState<ToastMessage | null>(null);

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const ytControllerRef = useRef<YtIframeController | null>(null);
  const activeEngineRef = useRef<"audio" | "yt-iframe">("audio");
  const nextTrackRef = useRef<() => void>(() => {});
  const onYtErrorFallbackRef = useRef<(song: Song, token: number) => void>(() => {});
  const eqEngineRef = useRef<WebAudioEqualizer | null>(null);
  const activeObjectUrlRef = useRef<string | null>(null);
  const playTokenRef = useRef<number>(0);
  const streamProbeAbortRef = useRef<AbortController | null>(null);
  const activePlaybackMetaRef = useRef<{
    song: Song | null;
    mode: "offline" | "ytm" | "ytm-retry" | "yt-iframe" | "fallback";
    retriedMidstream: boolean;
    fallbackAttempted: boolean;
  }>({ song: null, mode: "ytm", retriedMidstream: false, fallbackAttempted: false });
  const recordedPlayIdRef = useRef<string | null>(null);
  const radioFetchingForIdRef = useRef<string | null>(null);
  const radioContinuationRef = useRef<string | null>(null);
  const fadeTokenRef = useRef<number>(0);
  const fadeRafRef = useRef<number | null>(null);
  const targetVolumeRef = useRef<number>(library.settings.volume);
  const mutedRef = useRef<boolean>(muted);
  const queueIndexRef = useRef<number>(queueIndex);

  targetVolumeRef.current = library.settings.volume;
  mutedRef.current = muted;
  queueIndexRef.current = queueIndex;

  const currentTrack = queueIndex >= 0 && queueIndex < queue.length ? queue[queueIndex] : null;

  const showToast = useCallback((text: string, tone: "default" | "warn" = "default") => {
    setToast({ id: Date.now(), text, tone });
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 3200);
    return () => clearTimeout(t);
  }, [toast]);

  // Persist library
  const commitLibrary = useCallback((updater: (prev: LibraryData) => LibraryData) => {
    setLibrary((prev) => {
      const next = updater(prev);
      const ok = saveLibraryToStorage(next);
      setLibraryPersistent(ok);
      return next;
    });
  }, []);

  const commitExtras = useCallback((updater: (prev: ExtraPersistedState) => ExtraPersistedState) => {
    setExtras((prev) => {
      const next = updater(prev);
      saveExtrasToStorage(next);
      return next;
    });
  }, []);

  // Source instance
  const source = useMemo(() => {
    return new CatalogueSource(library.settings.countryCode || "US");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    source.setCountry(library.settings.countryCode || "US");
  }, [library.settings.countryCode, source]);

  // Hash navigation with explicit in-app history stack (works reliably inside iframes & mobile PWAs)
  const currentHashRef = useRef<string>(
    typeof window !== "undefined" ? window.location.hash || "#/home" : "#/home",
  );
  const routeHistoryRef = useRef<string[]>([]);

  useEffect(() => {
    const onHash = () => {
      const nextHash = window.location.hash || "#/home";
      currentHashRef.current = nextHash;
      setRoute(parseHashRoute());
    };
    window.addEventListener("hashchange", onHash);
    if (!window.location.hash) {
      window.history.replaceState(null, "", "#/home");
      currentHashRef.current = "#/home";
    }
    return () => window.removeEventListener("hashchange", onHash);
  }, []);

  const navigate = useCallback((nextRoute: Route) => {
    const targetHash = routeToHash(nextRoute);
    const prevHash = currentHashRef.current || window.location.hash || "#/home";
    if (prevHash !== targetHash) {
      const hist = routeHistoryRef.current;
      if (hist[hist.length - 1] !== prevHash) {
        hist.push(prevHash);
        if (hist.length > 50) hist.shift();
      }
      currentHashRef.current = targetHash;
      window.location.hash = targetHash;
    }
    setRoute(nextRoute);
    setPlayerExpanded(false);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }, []);

  const goBack = useCallback(() => {
    const curr = currentHashRef.current || window.location.hash || "#/home";
    let prevHash: string | undefined;
    while (routeHistoryRef.current.length > 0) {
      const candidate = routeHistoryRef.current.pop();
      if (candidate && candidate !== curr) {
        prevHash = candidate;
        break;
      }
    }
    if (prevHash) {
      currentHashRef.current = prevHash;
      window.location.hash = prevHash;
      setRoute(parseHashRoute());
      setPlayerExpanded(false);
      window.scrollTo({ top: 0, behavior: "smooth" });
    } else {
      navigate({ name: "home" });
    }
  }, [navigate]);

  // System theme tracking & DOM attributes
  const [systemDark, setSystemDark] = useState<boolean>(() =>
    typeof window !== "undefined" ? window.matchMedia("(prefers-color-scheme: dark)").matches : true,
  );

  useEffect(() => {
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    const listener = (e: MediaQueryListEvent) => setSystemDark(e.matches);
    mq.addEventListener("change", listener);
    return () => mq.removeEventListener("change", listener);
  }, []);

  const resolvedTheme: ResolvedTheme = useMemo(() => {
    const t: ThemeMode = library.settings.theme;
    if (t === "system") return systemDark ? "dark" : "light";
    return t;
  }, [library.settings.theme, systemDark]);

  useEffect(() => {
    const root = document.documentElement;
    root.dataset.dhunTheme = resolvedTheme;
    root.dataset.dhunAccent = library.settings.accent;
    root.dataset.dhunVisualizer = library.settings.visualizerSensitivity || "reactive";
  }, [resolvedTheme, library.settings.accent, library.settings.visualizerSensitivity]);

  // Dynamic artwork accent mode
  useEffect(() => {
    const root = document.documentElement;
    if (library.settings.accentMode !== "artwork" || !currentTrack) {
      root.style.removeProperty("--dhun-accent");
      root.style.removeProperty("--dhun-on-accent");
      root.style.removeProperty("--dhun-accent-container");
      root.style.removeProperty("--dhun-on-accent-container");
      return;
    }
    let cancelled = false;
    const applyTokens = (tokens: ReturnType<typeof extractSeedAccent>) => {
      if (cancelled) return;
      root.style.setProperty("--dhun-accent", tokens.accent);
      root.style.setProperty("--dhun-on-accent", tokens.onAccent);
      root.style.setProperty("--dhun-accent-container", tokens.container);
      root.style.setProperty("--dhun-on-accent-container", tokens.onContainer);
    };
    const seedTokens = extractSeedAccent(currentTrack.image || currentTrack.id, resolvedTheme);
    applyTokens(seedTokens);

    if (currentTrack.image) {
      void extractImageAccent(currentTrack.image, currentTrack.id, resolvedTheme).then(applyTokens);
    }
    return () => {
      cancelled = true;
    };
  }, [library.settings.accentMode, currentTrack, resolvedTheme]);

  // Load downloads on boot
  useEffect(() => {
    void listDownloads().then(setDownloads);
  }, []);

  // Create audio element + lazy YouTube browser fallback controller once
  useEffect(() => {
    const audio = new Audio();
    audio.preload = "auto";
    (audio as unknown as { playsInline?: boolean }).playsInline = true;
    audio.crossOrigin = "anonymous";
    audio.volume = library.settings.volume;
    audioRef.current = audio;
    eqEngineRef.current = new WebAudioEqualizer();
    ytControllerRef.current = new YtIframeController({
      onPlaying: () => {
        if (activeEngineRef.current !== "yt-iframe") return;
        setPlaybackStatus("playing");
        setPlaybackError(null);
      },
      onPaused: () => {
        if (activeEngineRef.current !== "yt-iframe") return;
        setPlaybackStatus((prev) => (prev === "ended" || prev === "error" || prev === "idle" ? prev : "paused"));
      },
      onBuffering: () => {
        if (activeEngineRef.current !== "yt-iframe") return;
        setPlaybackStatus("loading");
      },
      onEnded: () => {
        if (activeEngineRef.current !== "yt-iframe") return;
        nextTrackRef.current();
      },
      onProgress: (time, dur) => {
        if (activeEngineRef.current !== "yt-iframe") return;
        setCurrentTime(time);
        if (dur > 0) setDuration(dur);
      },
      onRuntimeError: () => {
        if (activeEngineRef.current !== "yt-iframe") return;
        const song = activePlaybackMetaRef.current.song;
        if (song) {
          onYtErrorFallbackRef.current(song, playTokenRef.current);
        } else {
          setPlaybackStatus("error");
          setPlaybackError("The audio stream could not be reached.");
        }
      },
    });

    return () => {
      fadeTokenRef.current += 1;
      if (fadeRafRef.current !== null) {
        cancelAnimationFrame(fadeRafRef.current);
        fadeRafRef.current = null;
      }
      audio.pause();
      audio.src = "";
      ytControllerRef.current?.destroy();
      ytControllerRef.current = null;
      if (activeObjectUrlRef.current) {
        URL.revokeObjectURL(activeObjectUrlRef.current);
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const cancelAudioFade = useCallback(() => {
    fadeTokenRef.current += 1;
    if (fadeRafRef.current !== null) {
      cancelAnimationFrame(fadeRafRef.current);
      fadeRafRef.current = null;
    }
  }, []);

  const fadeOutAudio = useCallback(
    (durationMs = 160): Promise<void> => {
      const audio = audioRef.current;
      if (!audio || audio.paused || activeEngineRef.current !== "audio" || mutedRef.current || audio.volume <= 0.02) {
        return Promise.resolve();
      }
      cancelAudioFade();
      const token = ++fadeTokenRef.current;
      const startVol = audio.volume;
      const startAt = performance.now();
      return new Promise<void>((resolve) => {
        const step = (now: number) => {
          if (token !== fadeTokenRef.current) {
            resolve();
            return;
          }
          const t = Math.min(1, (now - startAt) / Math.max(1, durationMs));
          const eased = 1 - t * t;
          audio.volume = Math.max(0, startVol * eased);
          if (t < 1) {
            fadeRafRef.current = requestAnimationFrame(step);
          } else {
            fadeRafRef.current = null;
            audio.volume = 0;
            resolve();
          }
        };
        fadeRafRef.current = requestAnimationFrame(step);
      });
    },
    [cancelAudioFade],
  );

  const fadeInAudio = useCallback(
    (durationMs = 420) => {
      const audio = audioRef.current;
      if (!audio) return;
      cancelAudioFade();
      const target = mutedRef.current ? 0 : Math.min(1, Math.max(0, targetVolumeRef.current));
      if (target <= 0.01) {
        audio.volume = 0;
        return;
      }
      const token = ++fadeTokenRef.current;
      const startAt = performance.now();
      audio.volume = Math.min(target, 0.04);
      const step = (now: number) => {
        if (token !== fadeTokenRef.current) return;
        const desired = mutedRef.current ? 0 : Math.min(1, Math.max(0, targetVolumeRef.current));
        const t = Math.min(1, (now - startAt) / Math.max(1, durationMs));
        const eased = 1 - Math.pow(1 - t, 3);
        audio.volume = desired * eased;
        if (t < 1) {
          fadeRafRef.current = requestAnimationFrame(step);
        } else {
          fadeRafRef.current = null;
          audio.volume = desired;
        }
      };
      fadeRafRef.current = requestAnimationFrame(step);
    },
    [cancelAudioFade],
  );

  // Sync volume & mute across both engines
  useEffect(() => {
    cancelAudioFade();
    if (audioRef.current) {
      audioRef.current.volume = muted ? 0 : library.settings.volume;
    }
    ytControllerRef.current?.setVolume(library.settings.volume, muted);
  }, [cancelAudioFade, library.settings.volume, muted]);

  // Apply equalizer whenever EQ settings or audio readiness change
  useEffect(() => {
    if (!audioRef.current || !eqEngineRef.current) return;
    if (!extras.equalizer.enabled) {
      eqEngineRef.current.attachAndApply(audioRef.current, extras.equalizer, Boolean(currentTrack));
      setAnalyserNode(eqEngineRef.current.getAnalyser());
      setEqCorsNote(null);
      return;
    }
    const ok = eqEngineRef.current.attachAndApply(audioRef.current, extras.equalizer, true);
    setAnalyserNode(eqEngineRef.current.getAnalyser());
    if (!ok) {
      setEqCorsNote("Browser audio filtering could not attach to this stream; standard playback remains active.");
    } else {
      setEqCorsNote(null);
    }
  }, [extras.equalizer, currentTrack?.id]);

  // Probe candidate stream before handing to <audio> so HTTP 502/403 can retry & fall back cleanly
  const probePlayableStream = useCallback(
    async (
      url: string,
      signal: AbortSignal,
    ): Promise<{ ok: boolean; error?: string; source?: string; isPreview?: boolean }> => {
      try {
        const res = await fetch(url, {
          method: "GET",
          headers: { Range: "bytes=0-1" },
          cache: "no-store",
          signal,
        });
        if (res.ok || res.status === 206) {
          void res.body?.cancel().catch(() => {});
          return {
            ok: true,
            source: res.headers.get("x-dhun-stream-source") ?? undefined,
            isPreview: res.headers.get("x-dhun-stream-preview") === "1",
          };
        }
        const body = (await res.json().catch(() => null)) as { error?: string } | null;
        return { ok: false, error: body?.error || `Stream returned HTTP ${res.status}` };
      } catch (err) {
        if ((err as Error)?.name === "AbortError") {
          return { ok: false, error: "aborted" };
        }
        return { ok: false, error: (err as Error)?.message || "Network error probing stream" };
      }
    },
    [],
  );

  // Load track stream into <audio> (primary YTM) with browser YT IFrame & audio fallback
  const startPlaybackForTrack = useCallback(
    async (song: Song, opts?: { forcePrimaryRetry?: boolean }) => {
      const audio = audioRef.current;
      if (!audio) return;
      const token = ++playTokenRef.current;
      streamProbeAbortRef.current?.abort();
      const probeAc = new AbortController();
      streamProbeAbortRef.current = probeAc;

      const wasPlayingAudio = !audio.paused && activeEngineRef.current === "audio" && Boolean(audio.getAttribute("src"));
      if (wasPlayingAudio) {
        await fadeOutAudio(160);
        if (token !== playTokenRef.current || probeAc.signal.aborted) return;
      }

      activeEngineRef.current = "audio";
      ytControllerRef.current?.stop();
      recordedPlayIdRef.current = null;
      setPlaybackError(null);
      setStreamNotice(null);
      setCurrentTime(0);
      setDuration(song.duration || 0);

      if (activeObjectUrlRef.current) {
        URL.revokeObjectURL(activeObjectUrlRef.current);
        activeObjectUrlRef.current = null;
      }

      if (song.demo) {
        cancelAudioFade();
        audio.volume = mutedRef.current ? 0 : targetVolumeRef.current;
        activePlaybackMetaRef.current = { song, mode: "offline", retriedMidstream: false, fallbackAttempted: true };
        audio.pause();
        audio.removeAttribute("src");
        audio.load();
        setPlaybackStatus("error");
        setPlaybackError("Sample track — bundled example rows have no audio file.");
        return;
      }

      setPlaybackStatus("loading");
      const country = library.settings.countryCode || "US";

      const recordHistoryOnce = () => {
        if (library.settings.recordHistory && recordedPlayIdRef.current !== song.id) {
          recordedPlayIdRef.current = song.id;
          commitLibrary((prev) => recordPlayInLibrary(prev, song));
        }
      };

      const startAudioElement = async (
        streamUrl: string,
        mode: "offline" | "ytm" | "ytm-retry" | "fallback",
        notice: string | null,
      ) => {
        activeEngineRef.current = "audio";
        activePlaybackMetaRef.current = {
          song,
          mode,
          retriedMidstream: mode === "ytm-retry",
          fallbackAttempted: mode === "fallback",
        };
        setStreamNotice(notice);

        audio.crossOrigin = "anonymous";
        audio.src = streamUrl;
        audio.load();

        if (eqEngineRef.current) {
          eqEngineRef.current.attachAndApply(audio, extras.equalizer, true);
          setAnalyserNode(eqEngineRef.current.getAnalyser());
        }

        try {
          await audio.play();
          if (token !== playTokenRef.current) return;
          fadeInAudio(440);
          setPlaybackError(null);
          setPlaybackStatus("playing");
          recordHistoryOnce();
        } catch (err) {
          if (token !== playTokenRef.current) return;
          const name = (err as Error)?.name;
          if (name === "NotAllowedError") {
            cancelAudioFade();
            audio.volume = mutedRef.current ? 0 : targetVolumeRef.current;
            setPlaybackStatus("blocked");
            setPlaybackError("Browser autoplay was blocked. Tap Play to start audio.");
          } else {
            if (audio.crossOrigin) {
              audio.crossOrigin = null;
              audio.src = streamUrl;
              try {
                await audio.play();
                if (token !== playTokenRef.current) return;
                fadeInAudio(440);
                setPlaybackError(null);
                setPlaybackStatus("playing");
                recordHistoryOnce();
                return;
              } catch {
                // fall through to error
              }
            }
            cancelAudioFade();
            audio.volume = mutedRef.current ? 0 : targetVolumeRef.current;
            setPlaybackStatus("error");
            setPlaybackError((err as Error)?.message || "Playback could not start.");
          }
        }
      };

      // 1. Prefer offline downloaded audio if present
      const offlineUrl = await getOfflineAudioObjectUrl(song.id);
      if (token !== playTokenRef.current) {
        if (offlineUrl) URL.revokeObjectURL(offlineUrl);
        return;
      }
      if (offlineUrl) {
        activeObjectUrlRef.current = offlineUrl;
        await startAudioElement(offlineUrl, "offline", null);
        return;
      }

      // 2. Try primary YouTube Music server extraction
      const resolved = await resolvePlayableStream(
        song.id,
        {
          country,
          quality: "high",
          retry: Boolean(opts?.forcePrimaryRetry),
          title: song.title,
          artist: song.artist,
        },
        probeAc.signal,
      ).catch(() => null);

      if (token !== playTokenRef.current || probeAc.signal.aborted) return;

      if (resolved?.ok && resolved.streamUrl && (resolved.source === "ytm" || resolved.source === "ytm-retry")) {
        const mode = resolved.source === "ytm-retry" ? "ytm-retry" : "ytm";
        await startAudioElement(resolved.streamUrl, mode, null);
        return;
      }

      // 3. Server YTM stream was blocked on host IP: try full-length YouTube Music browser relay
      if (ytControllerRef.current && (typeof navigator === "undefined" || navigator.onLine !== false)) {
        audio.pause();
        audio.removeAttribute("src");
        activeEngineRef.current = "yt-iframe";
        activePlaybackMetaRef.current = {
          song,
          mode: "yt-iframe",
          retriedMidstream: true,
          fallbackAttempted: false,
        };
        const ytRes = await ytControllerRef.current.loadAndPlay(
          song.id,
          muted ? 0 : library.settings.volume,
          muted,
          probeAc.signal,
        );
        if (token !== playTokenRef.current || probeAc.signal.aborted) {
          ytControllerRef.current.stop();
          return;
        }
        if (ytRes.ok) {
          setStreamNotice("YouTube web player active (audio proxy blocked on host)");
          if (ytRes.autoplayBlocked) {
            setPlaybackStatus("blocked");
            setPlaybackError("Browser autoplay was blocked. Tap Play to start audio.");
          } else {
            setPlaybackError(null);
            setPlaybackStatus("playing");
            recordHistoryOnce();
          }
          return;
        }
        activeEngineRef.current = "audio";
      }

      // 4. Server audio fallback (Audius full-length first -> 30s iTunes/Deezer preview)
      if (resolved?.ok && resolved.streamUrl) {
        const notice = resolved.isPreview
          ? "30s audio preview active (YTM stream blocked on host)"
          : "Fallback audio stream active";
        await startAudioElement(resolved.streamUrl, "fallback", notice);
        return;
      }

      const primaryFailureReason = resolved?.error || resolved?.primaryError || "";
      if (song.title) {
        const fbUrl = fallbackStreamProxyUrl(song.id, song.title, song.artist);
        const fbCheck = await probePlayableStream(fbUrl, probeAc.signal);
        if (token !== playTokenRef.current || probeAc.signal.aborted) return;
        if (fbCheck.ok) {
          const notice = fbCheck.isPreview
            ? "30s audio preview active (YTM stream blocked on host)"
            : "Fallback audio stream active";
          await startAudioElement(fbUrl, "fallback", notice);
          return;
        }
      }

      activePlaybackMetaRef.current = {
        song,
        mode: "ytm",
        retriedMidstream: true,
        fallbackAttempted: true,
      };
      audio.pause();
      audio.removeAttribute("src");
      audio.load();
      setPlaybackStatus("error");
      setPlaybackError(
        primaryFailureReason || "No playable audio stream was found for this track.",
      );
    },
    [
      cancelAudioFade,
      commitLibrary,
      extras.equalizer,
      fadeInAudio,
      fadeOutAudio,
      library.settings.countryCode,
      library.settings.recordHistory,
      library.settings.volume,
      muted,
      probePlayableStream,
    ],
  );

  // Advance track helpers
  const nextTrack = useCallback(() => {
    if (!queue.length) return;
    if (library.settings.repeat === "one" && currentTrack) {
      void startPlaybackForTrack(currentTrack);
      return;
    }
    const nextIdx = queueIndex + 1;
    if (nextIdx < queue.length) {
      setQueueIndex(nextIdx);
      void startPlaybackForTrack(queue[nextIdx]);
    } else if (library.settings.repeat === "all") {
      setQueueIndex(0);
      void startPlaybackForTrack(queue[0]);
    } else {
      setPlaybackStatus("ended");
    }
  }, [currentTrack, library.settings.repeat, queue, queueIndex, startPlaybackForTrack]);

  const prevTrack = useCallback(() => {
    const audio = audioRef.current;
    if (audio && audio.currentTime > 3) {
      audio.currentTime = 0;
      setCurrentTime(0);
      return;
    }
    if (!queue.length) return;
    const prevIdx = queueIndex > 0 ? queueIndex - 1 : library.settings.repeat === "all" ? queue.length - 1 : 0;
    setQueueIndex(prevIdx);
    void startPlaybackForTrack(queue[prevIdx]);
  }, [library.settings.repeat, queue, queueIndex, startPlaybackForTrack]);

  // Attach HTMLAudioElement listeners with mid-stream retry & fallback recovery
  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;

    const onTime = () => {
      if (activeEngineRef.current !== "audio") return;
      setCurrentTime(audio.currentTime || 0);
      if (Number.isFinite(audio.duration) && audio.duration > 0) {
        setDuration(audio.duration);
      }
    };
    const onPlay = () => {
      if (activeEngineRef.current !== "audio") return;
      setPlaybackError(null);
      setPlaybackStatus("playing");
      if (eqEngineRef.current) {
        eqEngineRef.current.attachAndApply(audio, extras.equalizer, true);
        setAnalyserNode(eqEngineRef.current.getAnalyser());
      }
    };
    const onPause = () => {
      if (activeEngineRef.current !== "audio") return;
      setPlaybackStatus((prev) => (prev === "ended" || prev === "error" || prev === "idle" ? prev : "paused"));
    };
    const onWaiting = () => {
      if (activeEngineRef.current !== "audio") return;
      setPlaybackStatus((prev) => (prev === "playing" ? "loading" : prev));
    };
    const onPlaying = () => {
      if (activeEngineRef.current !== "audio") return;
      setPlaybackError(null);
      setPlaybackStatus("playing");
    };
    const onEnded = () => {
      if (activeEngineRef.current !== "audio") return;
      nextTrack();
    };
    const onError = () => {
      if (activeEngineRef.current !== "audio") return;
      const currentSrc = audio.getAttribute("src") || "";
      if (!currentSrc) return;
      const tokenAtError = playTokenRef.current;
      const meta = activePlaybackMetaRef.current;
      const resumeAt = Number.isFinite(audio.currentTime) ? audio.currentTime : 0;

      // Attempt automatic mid-stream recovery before reporting failure
      if (meta.song && (!meta.retriedMidstream || !meta.fallbackAttempted)) {
        const song = meta.song;
        const country = library.settings.countryCode || "US";
        setPlaybackStatus("loading");
        void (async () => {
          const ac = new AbortController();
          if (!meta.retriedMidstream && meta.mode === "ytm") {
            meta.retriedMidstream = true;
            const retryUrl = streamProxyUrl(song.id, country, "high", true);
            const check = await probePlayableStream(retryUrl, ac.signal);
            if (tokenAtError !== playTokenRef.current) return;
            if (check.ok) {
              meta.mode = "ytm-retry";
              audio.src = retryUrl;
              audio.load();
              if (resumeAt > 1) audio.currentTime = resumeAt;
              await audio.play().catch(() => {});
              return;
            }
          }
          if (!meta.fallbackAttempted) {
            meta.fallbackAttempted = true;
            const fbUrl = fallbackStreamProxyUrl(song.id, song.title, song.artist);
            const fbCheck = await probePlayableStream(fbUrl, ac.signal);
            if (tokenAtError !== playTokenRef.current) return;
            if (fbCheck.ok) {
              meta.mode = "fallback";
              setStreamNotice(
                fbCheck.isPreview
                  ? "30s audio preview active (YTM stream blocked on host)"
                  : "Fallback audio stream active",
              );
              audio.src = fbUrl;
              audio.load();
              await audio.play().catch(() => {});
              return;
            }
          }
          if (tokenAtError !== playTokenRef.current) return;
          setPlaybackStatus("error");
          setPlaybackError("The audio stream could not be decoded or reached.");
        })();
        return;
      }

      setPlaybackStatus("error");
      const src = audio.currentSrc || audio.src || "";
      if (src.includes("/api/ytm/stream")) {
        void fetch(src, { headers: { Range: "bytes=0-15" } })
          .then(async (res) => {
            if (tokenAtError !== playTokenRef.current) return;
            if (!res.ok) {
              const body = (await res.json().catch(() => null)) as { error?: string } | null;
              if (body?.error) {
                setPlaybackError(body.error);
                return;
              }
            }
            setPlaybackError("The audio stream could not be decoded or reached.");
          })
          .catch(() => {
            if (tokenAtError === playTokenRef.current) {
              setPlaybackError("The audio stream could not be decoded or reached.");
            }
          });
      } else {
        setPlaybackError("The audio stream could not be decoded or reached.");
      }
    };

    audio.addEventListener("timeupdate", onTime);
    audio.addEventListener("durationchange", onTime);
    audio.addEventListener("play", onPlay);
    audio.addEventListener("pause", onPause);
    audio.addEventListener("waiting", onWaiting);
    audio.addEventListener("playing", onPlaying);
    audio.addEventListener("ended", onEnded);
    audio.addEventListener("error", onError);
    return () => {
      audio.removeEventListener("timeupdate", onTime);
      audio.removeEventListener("durationchange", onTime);
      audio.removeEventListener("play", onPlay);
      audio.removeEventListener("pause", onPause);
      audio.removeEventListener("waiting", onWaiting);
      audio.removeEventListener("playing", onPlaying);
      audio.removeEventListener("ended", onEnded);
      audio.removeEventListener("error", onError);
    };
  }, [extras.equalizer, library.settings.countryCode, nextTrack, probePlayableStream]);

  // Fetch Related tracks via InnerTube /next + Seamless Endless Radio refill
  useEffect(() => {
    if (!currentTrack || currentTrack.demo) {
      setSuggestions([]);
      radioContinuationRef.current = null;
      return;
    }
    const ac = new AbortController();
    const isNearEnd = queueIndex >= queue.length - 2;
    const continuation =
      isNearEnd && radioFetchingForIdRef.current === currentTrack.id && radioContinuationRef.current
        ? radioContinuationRef.current
        : undefined;

    void source
      .radioNext(
        continuation ? { continuation } : { videoId: currentTrack.id },
        ac.signal,
      )
      .then((page) => {
        if (ac.signal.aborted) return;
        radioContinuationRef.current = page.continuationToken;
        const list = page.tracks.filter((s) => s.id !== currentTrack.id);
        setSuggestions(list.slice(0, 25));

        if (
          library.settings.endlessRadio &&
          isNearEnd &&
          list.length > 0 &&
          (radioFetchingForIdRef.current !== currentTrack.id || Boolean(continuation))
        ) {
          radioFetchingForIdRef.current = currentTrack.id;
          setQueue((prev) => {
            const existing = new Set(prev.map((s) => s.id));
            const fresh = list.filter((s) => !existing.has(s.id));
            return fresh.length ? [...prev, ...fresh.slice(0, 10)] : prev;
          });
        }
      })
      .catch(() => {
        if (!ac.signal.aborted) setSuggestions([]);
      });
    return () => ac.abort();
  }, [currentTrack?.id, library.settings.endlessRadio, queueIndex, queue.length, source]);

  // Fetch Synced Lyrics when track, provider, or romanization changes
  useEffect(() => {
    if (!currentTrack || currentTrack.demo || !library.settings.lyricsEnabled) {
      setLyrics({ status: "idle", lines: [], plainText: "", sourceLabel: "", offsetMs: 0 });
      return;
    }

    const savedOffset = extras.lyricsOffsets[currentTrack.id] ?? 0;
    const savedMatch = extras.lyricsMatches[currentTrack.id];
    const romanize = library.settings.lyricsRomanizationEnabled;

    if (savedMatch) {
      if (savedMatch.instrumental) {
        setLyrics({
          status: "instrumental",
          lines: [],
          plainText: "",
          sourceLabel: `Selected · ${savedMatch.artistName} — ${savedMatch.trackName}`,
          offsetMs: savedOffset,
        });
        return;
      }
      const built = buildLyricsLines(
        {
          syncedLyrics: savedMatch.syncedLyrics,
          plainLyrics: savedMatch.plainLyrics,
          instrumental: false,
          sourceLabel: savedMatch.provider || "Selected",
        },
        romanize,
      );
      setLyrics({
        status: built.mode === "synced" ? "synced" : built.mode === "plain" ? "plain" : "not_found",
        lines: built.lines,
        plainText: savedMatch.plainLyrics,
        sourceLabel: `${savedMatch.provider || "LRCLIB"} · ${savedMatch.artistName} — ${savedMatch.trackName}`,
        offsetMs: savedOffset,
      });
      return;
    }

    const ac = new AbortController();
    setLyrics({
      status: "loading",
      lines: [],
      plainText: "",
      sourceLabel: library.settings.lyricsProvider === "ytm" ? "YouTube Music" : "LRCLIB",
      offsetMs: savedOffset,
    });
    void fetchLyricsForTrack(
      {
        videoId: currentTrack.id,
        country: library.settings.countryCode,
        provider: library.settings.lyricsProvider,
        title: currentTrack.title,
        artist: currentTrack.artist,
        album: currentTrack.album.name,
        durationSec: currentTrack.duration,
      },
      ac.signal,
    )
      .then((res) => {
        if (ac.signal.aborted) return;
        if (!res) {
          setLyrics({ status: "not_found", lines: [], plainText: "", sourceLabel: "LRCLIB", offsetMs: savedOffset });
          return;
        }
        if (res.instrumental) {
          setLyrics({
            status: "instrumental",
            lines: [],
            plainText: "",
            sourceLabel: res.sourceLabel,
            offsetMs: savedOffset,
          });
          return;
        }
        const built = buildLyricsLines(res, romanize);
        setLyrics({
          status: built.mode === "synced" ? "synced" : built.mode === "plain" ? "plain" : "not_found",
          lines: built.lines,
          plainText: res.plainLyrics,
          sourceLabel: res.sourceLabel,
          offsetMs: savedOffset,
        });
      })
      .catch((err) => {
        if (ac.signal.aborted) return;
        setLyrics({
          status: "error",
          lines: [],
          plainText: "",
          sourceLabel: "LRCLIB",
          offsetMs: savedOffset,
          errorMessage: (err as Error)?.message ?? "Could not fetch lyrics.",
        });
      });

    return () => ac.abort();
  }, [
    currentTrack?.id,
    library.settings.lyricsEnabled,
    library.settings.lyricsProvider,
    library.settings.lyricsRomanizationEnabled,
    library.settings.countryCode,
    extras.lyricsOffsets,
    extras.lyricsMatches,
    lyricsRefreshNonce,
  ]);

  useEffect(() => {
    nextTrackRef.current = nextTrack;
  }, [nextTrack]);

  useEffect(() => {
    onYtErrorFallbackRef.current = (song, token) => {
      if (token !== playTokenRef.current || !song.title) {
        setPlaybackStatus("error");
        setPlaybackError("The audio stream could not be reached.");
        return;
      }
      const audio = audioRef.current;
      if (!audio) return;
      activeEngineRef.current = "audio";
      setPlaybackStatus("loading");
      void (async () => {
        const ac = new AbortController();
        const fbUrl = fallbackStreamProxyUrl(song.id, song.title, song.artist);
        const fbCheck = await probePlayableStream(fbUrl, ac.signal);
        if (token !== playTokenRef.current) return;
        if (fbCheck.ok) {
          activePlaybackMetaRef.current = {
            song,
            mode: "fallback",
            retriedMidstream: true,
            fallbackAttempted: true,
          };
          setStreamNotice(
            fbCheck.isPreview
              ? "30s audio preview active (YTM stream blocked on host)"
              : "Fallback audio stream active",
          );
          audio.src = fbUrl;
          audio.load();
          await audio.play().catch(() => {});
          return;
        }
        setPlaybackStatus("error");
        setPlaybackError("The audio stream could not be reached.");
      })();
    };
  }, [probePlayableStream]);

  // Sleep Timer countdown
  useEffect(() => {
    if (sleepTimerRemainingSec === null) return;
    const id = window.setInterval(() => {
      setSleepTimerRemainingSec((prev) => {
        if (prev === null) return null;
        if (prev <= 1) {
          audioRef.current?.pause();
          ytControllerRef.current?.pause();
          showToast("Sleep timer ended — playback paused.");
          return null;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [sleepTimerRemainingSec !== null, showToast]);

  const setSleepTimerMinutes = useCallback(
    (minutes: number | null) => {
      if (!minutes || minutes <= 0) {
        setSleepTimerRemainingSec(null);
        showToast("Sleep timer cancelled.");
      } else {
        setSleepTimerRemainingSec(minutes * 60);
        showToast(`Sleep timer set for ${minutes} minutes.`);
      }
    },
    [showToast],
  );

  // Player controls
  const playQueue = useCallback(
    (tracks: Song[], startIndex = 0) => {
      if (!tracks.length) return;
      const clampedIdx = Math.max(0, Math.min(tracks.length - 1, startIndex));
      const target = tracks[clampedIdx];
      setOriginalQueue(tracks);
      if (library.settings.shuffle) {
        const shuffled = shuffleTracks(tracks, target.id);
        setQueue(shuffled);
        setQueueIndex(0);
        void startPlaybackForTrack(shuffled[0]);
      } else {
        setQueue(tracks);
        setQueueIndex(clampedIdx);
        void startPlaybackForTrack(target);
      }
    },
    [library.settings.shuffle, startPlaybackForTrack],
  );

  const playTrack = useCallback(
    (song: Song) => {
      const idx = queue.findIndex((s) => s.id === song.id);
      if (idx >= 0) {
        setQueueIndex(idx);
        void startPlaybackForTrack(queue[idx]);
      } else {
        playQueue([song], 0);
      }
    },
    [playQueue, queue, startPlaybackForTrack],
  );

  const retryPlayback = useCallback(() => {
    if (!currentTrack) return;
    void startPlaybackForTrack(currentTrack, { forcePrimaryRetry: true });
  }, [currentTrack, startPlaybackForTrack]);

  const togglePlayPause = useCallback(() => {
    const audio = audioRef.current;
    if (!audio || !currentTrack) return;
    if (currentTrack.demo) {
      showToast("Sample tracks carry no audio.", "warn");
      return;
    }
    if (activeEngineRef.current === "yt-iframe" && ytControllerRef.current) {
      if (playbackStatus === "playing") {
        ytControllerRef.current.pause();
        setPlaybackStatus("paused");
      } else {
        setPlaybackError(null);
        ytControllerRef.current.play();
        setPlaybackStatus("playing");
      }
      return;
    }
    if (audio.paused) {
      if (!audio.src) {
        void startPlaybackForTrack(currentTrack);
      } else {
        void audio.play().catch((err) => {
          setPlaybackStatus("blocked");
          setPlaybackError((err as Error)?.message ?? "Playback blocked.");
        });
      }
    } else {
      audio.pause();
    }
  }, [currentTrack, playbackStatus, showToast, startPlaybackForTrack]);

  const seekTo = useCallback((seconds: number) => {
    const clamped = Math.max(0, seconds);
    if (activeEngineRef.current === "yt-iframe" && ytControllerRef.current) {
      ytControllerRef.current.seekTo(clamped);
      setCurrentTime(clamped);
      return;
    }
    const audio = audioRef.current;
    if (!audio) return;
    audio.currentTime = clamped;
    setCurrentTime(clamped);
  }, []);

  const playNextInQueue = useCallback(
    (song: Song) => {
      if (!queue.length || queueIndex < 0) {
        playQueue([song], 0);
        return;
      }
      setQueue((prev) => {
        const filtered = prev.filter((s, i) => !(s.id === song.id && i > queueIndex));
        const insertAt = Math.min(filtered.length, queueIndex + 1);
        const next = [...filtered];
        next.splice(insertAt, 0, song);
        return next;
      });
      showToast(`Playing "${song.title}" next`);
    },
    [playQueue, queue.length, queueIndex, showToast],
  );

  const enqueueTrack = useCallback(
    (song: Song) => {
      if (!queue.length) {
        playQueue([song], 0);
        return;
      }
      setQueue((prev) => (prev.some((s) => s.id === song.id) ? prev : [...prev, song]));
      showToast(`Added "${song.title}" to queue`);
    },
    [playQueue, queue.length, showToast],
  );

  const removeQueueItem = useCallback(
    (index: number) => {
      setQueue((prev) => {
        if (index < 0 || index >= prev.length) return prev;
        const next = prev.filter((_, i) => i !== index);
        if (index < queueIndex) {
          setQueueIndex((i) => Math.max(0, i - 1));
        } else if (index === queueIndex) {
          if (next.length === 0) {
            audioRef.current?.pause();
            ytControllerRef.current?.stop();
            activeEngineRef.current = "audio";
            setQueueIndex(-1);
            setPlaybackStatus("idle");
          } else {
            const nextIdx = Math.min(index, next.length - 1);
            setQueueIndex(nextIdx);
            void startPlaybackForTrack(next[nextIdx]);
          }
        }
        return next;
      });
    },
    [queueIndex, startPlaybackForTrack],
  );

  const moveQueueItem = useCallback(
    (from: number, to: number) => {
      setQueue((prev) => {
        const result = reorderQueueList(prev, queueIndexRef.current, from, to);
        if (result.currentIndex !== queueIndexRef.current) {
          queueIndexRef.current = result.currentIndex;
          setQueueIndex(result.currentIndex);
        }
        return result.items;
      });
    },
    [],
  );

  const updateSettings = useCallback(
    (patch: Partial<AppSettings>) => {
      commitLibrary((prev) => ({
        ...prev,
        settings: { ...prev.settings, ...patch },
      }));
    },
    [commitLibrary],
  );

  const cycleRepeat = useCallback(() => {
    const order: Array<AppSettings["repeat"]> = ["off", "all", "one"];
    const next = order[(order.indexOf(library.settings.repeat) + 1) % order.length];
    updateSettings({ repeat: next });
  }, [library.settings.repeat, updateSettings]);

  const toggleShuffle = useCallback(() => {
    const nextShuffle = !library.settings.shuffle;
    updateSettings({ shuffle: nextShuffle });
    if (!queue.length) return;
    if (nextShuffle) {
      const shuffled = shuffleTracks(queue, currentTrack?.id);
      setQueue(shuffled);
      setQueueIndex(currentTrack ? 0 : -1);
    } else if (originalQueue.length) {
      setQueue(originalQueue);
      const idx = currentTrack ? originalQueue.findIndex((s) => s.id === currentTrack.id) : 0;
      setQueueIndex(idx >= 0 ? idx : 0);
    }
  }, [currentTrack, library.settings.shuffle, originalQueue, queue, updateSettings]);

  const setVolume = useCallback(
    (v: number) => {
      const clamped = Math.max(0, Math.min(1, v));
      setMuted(clamped === 0);
      updateSettings({ volume: clamped });
    },
    [updateSettings],
  );

  const toggleMute = useCallback(() => {
    setMuted((m) => !m);
  }, []);

  // Background playback & OS notification drawer (MediaSession) integration
  useEffect(() => {
    if (!("mediaSession" in navigator) || !currentTrack) return;
    const resumeExplicit = () => {
      const audio = audioRef.current;
      if (activeEngineRef.current === "yt-iframe" && ytControllerRef.current) {
        ytControllerRef.current.play();
        setPlaybackStatus("playing");
        return;
      }
      if (!audio) return;
      if (!audio.src) {
        void startPlaybackForTrack(currentTrack);
      } else if (audio.paused) {
        void audio.play().then(() => setPlaybackStatus("playing")).catch(() => {});
      }
    };
    const pauseExplicit = () => {
      if (activeEngineRef.current === "yt-iframe" && ytControllerRef.current) {
        ytControllerRef.current.pause();
        setPlaybackStatus("paused");
        return;
      }
      audioRef.current?.pause();
    };
    const stopExplicit = () => {
      pauseExplicit();
      seekTo(0);
    };
    const smallArtwork = currentTrack.imageSmall || currentTrack.image;
    const largeArtwork = currentTrack.image || currentTrack.imageSmall;
    try {
      navigator.mediaSession.metadata = new MediaMetadata({
        title: currentTrack.title,
        artist: currentTrack.artist || "Unknown artist",
        album: currentTrack.album.name || "DHUN",
        artwork: largeArtwork
          ? [
              { src: artworkUrlList(smallArtwork || largeArtwork), sizes: "192x192", type: "image/jpeg" },
              { src: artworkUrlList(smallArtwork || largeArtwork), sizes: "544x544", type: "image/jpeg" },
              { src: artworkUrlNowPlaying(largeArtwork), sizes: "1024x1024", type: "image/jpeg" },
            ]
          : [],
      });
      navigator.mediaSession.playbackState =
        playbackStatus === "playing"
          ? "playing"
          : playbackStatus === "paused" || playbackStatus === "blocked" || playbackStatus === "loading"
            ? "paused"
            : "none";
      navigator.mediaSession.setActionHandler("play", resumeExplicit);
      navigator.mediaSession.setActionHandler("pause", pauseExplicit);
      navigator.mediaSession.setActionHandler("stop", stopExplicit);
      navigator.mediaSession.setActionHandler("nexttrack", nextTrack);
      navigator.mediaSession.setActionHandler("previoustrack", prevTrack);
      navigator.mediaSession.setActionHandler("seekbackward", (d) => {
        const offset = typeof d.seekOffset === "number" ? d.seekOffset : 10;
        const pos = audioRef.current?.currentTime ?? currentTime;
        seekTo(Math.max(0, pos - offset));
      });
      navigator.mediaSession.setActionHandler("seekforward", (d) => {
        const offset = typeof d.seekOffset === "number" ? d.seekOffset : 10;
        const pos = audioRef.current?.currentTime ?? currentTime;
        seekTo(pos + offset);
      });
      navigator.mediaSession.setActionHandler("seekto", (d) => {
        if (typeof d.seekTime === "number") seekTo(d.seekTime);
      });
    } catch {
      // ignore unsupported MediaSession handlers
    }
  }, [currentTrack, nextTrack, playbackStatus, prevTrack, seekTo, startPlaybackForTrack]);

  // Keep OS notification scrubber & lock-screen progress synced
  const positionSecond = Math.floor(currentTime);
  useEffect(() => {
    if (!("mediaSession" in navigator) || !currentTrack) return;
    if (typeof navigator.mediaSession.setPositionState !== "function") return;
    const effectiveDur = Math.max(duration || currentTrack.duration || 0, 0);
    if (!Number.isFinite(effectiveDur) || effectiveDur <= 0) return;
    try {
      navigator.mediaSession.setPositionState({
        duration: effectiveDur,
        playbackRate: 1,
        position: Math.min(effectiveDur, Math.max(0, currentTime)),
      });
    } catch {
      // ignore invalid position state
    }
  }, [currentTrack, duration, positionSecond, playbackStatus]);

  // Resync elapsed clock & status when returning from background tab / OS media drawer
  useEffect(() => {
    const onVisibilityChange = () => {
      if (document.visibilityState !== "visible") return;
      if (activeEngineRef.current === "audio" && audioRef.current) {
        const audio = audioRef.current;
        if (Number.isFinite(audio.currentTime)) setCurrentTime(audio.currentTime);
        if (Number.isFinite(audio.duration) && audio.duration > 0) setDuration(audio.duration);
        if (!audio.paused && audio.src) setPlaybackStatus("playing");
      }
    };
    document.addEventListener("visibilitychange", onVisibilityChange);
    return () => document.removeEventListener("visibilitychange", onVisibilityChange);
  }, []);

  // Library actions
  const isLiked = useCallback((songId: string) => library.likes.includes(songId), [library.likes]);

  const toggleLike = useCallback(
    (song: Song) => {
      const res = toggleLikeInLibrary(library, song);
      commitLibrary(() => res.library);
      showToast(res.liked ? `Liked "${song.title}"` : `Removed "${song.title}" from Liked Songs`);
    },
    [commitLibrary, library, showToast],
  );

  const rememberSearch = useCallback(
    (query: string) => {
      commitLibrary((prev) => rememberSearchInLibrary(prev, query));
    },
    [commitLibrary],
  );

  const clearRecentSearches = useCallback(() => {
    commitLibrary((prev) => ({ ...prev, recentSearches: [] }));
    showToast("Cleared recent searches");
  }, [commitLibrary, showToast]);

  const clearHistory = useCallback(() => {
    commitLibrary((prev) => ({ ...prev, history: [] }));
    showToast("Cleared listening history");
  }, [commitLibrary, showToast]);

  const removeHistoryItem = useCallback(
    (songId: string) => {
      commitLibrary((prev) => ({
        ...prev,
        history: prev.history.filter((e) => e.id !== songId),
      }));
    },
    [commitLibrary],
  );

  const createPlaylist = useCallback(
    (name: string): string | null => {
      const res = createPlaylistInLibrary(library, name);
      if (!res.playlist) return null;
      commitLibrary(() => res.library);
      showToast(`Created playlist "${res.playlist.name}"`);
      return res.playlist.id;
    },
    [commitLibrary, library, showToast],
  );

  const renamePlaylist = useCallback(
    (id: string, name: string) => {
      commitLibrary((prev) => renamePlaylistInLibrary(prev, id, name));
      showToast("Renamed playlist");
    },
    [commitLibrary, showToast],
  );

  const deletePlaylist = useCallback(
    (id: string) => {
      commitLibrary((prev) => deletePlaylistInLibrary(prev, id));
      showToast("Deleted playlist");
    },
    [commitLibrary, showToast],
  );

  const addTrackToPlaylist = useCallback(
    (playlistId: string, song: Song): boolean => {
      const res = addToPlaylistInLibrary(library, playlistId, song);
      if (!res.added) {
        if (res.reason === "duplicate") showToast("Track is already in that playlist.");
        return false;
      }
      commitLibrary(() => res.library);
      showToast(`Added "${song.title}" to playlist`);
      return true;
    },
    [commitLibrary, library, showToast],
  );

  const removeTrackFromPlaylist = useCallback(
    (playlistId: string, songId: string) => {
      commitLibrary((prev) => removeFromPlaylistInLibrary(prev, playlistId, songId));
      showToast("Removed track from playlist");
    },
    [commitLibrary, showToast],
  );

  const movePlaylistTrack = useCallback(
    (playlistId: string, fromIndex: number, toIndex: number) => {
      commitLibrary((prev) => movePlaylistTrackInLibrary(prev, playlistId, fromIndex, toIndex));
    },
    [commitLibrary],
  );

  const exportLibrary = useCallback(() => exportLibraryJson(library), [library]);

  const importLibrary = useCallback(
    (jsonText: string) => {
      const next = importLibraryJson(jsonText);
      commitLibrary(() => next);
      showToast("Library imported successfully");
    },
    [commitLibrary, showToast],
  );

  const eraseLibrary = useCallback(() => {
    commitLibrary((prev) => ({
      ...emptyLibrary(),
      settings: prev.settings,
    }));
    showToast("Library erased (settings preserved)");
  }, [commitLibrary, showToast]);

  // Equalizer actions
  const setEqualizerEnabled = useCallback(
    (enabled: boolean) => {
      commitExtras((prev) => ({
        ...prev,
        equalizer: { ...prev.equalizer, enabled },
      }));
    },
    [commitExtras],
  );

  const setEqualizerPreset = useCallback(
    (presetId: string) => {
      const preset = EQUALIZER_PRESETS.find((p) => p.id === presetId);
      if (!preset) return;
      commitExtras((prev) => ({
        ...prev,
        equalizer: {
          ...prev.equalizer,
          presetId: preset.id,
          preampDb: preset.preampDb,
          gainsDb: [...preset.gainsDb],
        },
      }));
    },
    [commitExtras],
  );

  const setEqualizerBand = useCallback(
    (bandIndex: number, gainDb: number) => {
      commitExtras((prev) => {
        const nextGains = [...prev.equalizer.gainsDb];
        nextGains[bandIndex] = clampDb(gainDb);
        const match = findMatchingPreset(nextGains, prev.equalizer.preampDb);
        return {
          ...prev,
          equalizer: {
            ...prev.equalizer,
            gainsDb: nextGains,
            presetId: match ? match.id : "custom",
          },
        };
      });
    },
    [commitExtras],
  );

  const setEqualizerPreamp = useCallback(
    (preampDb: number) => {
      commitExtras((prev) => {
        const clamped = clampDb(preampDb);
        const match = findMatchingPreset(prev.equalizer.gainsDb, clamped);
        return {
          ...prev,
          equalizer: {
            ...prev.equalizer,
            preampDb: clamped,
            presetId: match ? match.id : "custom",
          },
        };
      });
    },
    [commitExtras],
  );

  // Lyrics actions
  const setLyricsOffset = useCallback(
    (songId: string, offsetMs: number) => {
      commitExtras((prev) => ({
        ...prev,
        lyricsOffsets: { ...prev.lyricsOffsets, [songId]: offsetMs },
      }));
      setLyrics((prev) => ({ ...prev, offsetMs }));
    },
    [commitExtras],
  );

  const selectLyricsCandidate = useCallback(
    (songId: string, candidate: LyricsCandidate) => {
      commitExtras((prev) => ({
        ...prev,
        lyricsMatches: { ...prev.lyricsMatches, [songId]: candidate },
      }));
      showToast(`Matched lyrics: ${candidate.trackName}`);
    },
    [commitExtras, showToast],
  );

  const clearManualLyricsMatch = useCallback(
    (songId: string) => {
      commitExtras((prev) => {
        const next = { ...prev.lyricsMatches };
        delete next[songId];
        return { ...prev, lyricsMatches: next };
      });
      showToast("Restored automatic lyric matching");
    },
    [commitExtras, showToast],
  );

  const clearAllLyricsPreferences = useCallback(() => {
    commitExtras((prev) => ({
      ...prev,
      lyricsOffsets: {},
      lyricsMatches: {},
    }));
    showToast("Cleared saved lyric matches and timing offsets");
  }, [commitExtras, showToast]);

  const refreshLyrics = useCallback(() => {
    setLyricsRefreshNonce((n) => n + 1);
  }, []);

  const applyLocalTtmlLyrics = useCallback(
    (songId: string, ttmlText: string, trackTitle: string, artistName: string) => {
      const parsed = parseTtmlToLyrics(ttmlText);
      const candidate: LyricsCandidate = {
        id: `ttml-${Date.now()}`,
        trackName: trackTitle,
        artistName: artistName || "Local TTML",
        albumName: "Custom TTML",
        duration: null,
        instrumental: false,
        plainLyrics: parsed.plainLyrics,
        syncedLyrics: parsed.syncedLrc,
        provider: "Local TTML",
      };
      commitExtras((prev) => ({
        ...prev,
        lyricsMatches: { ...prev.lyricsMatches, [songId]: candidate },
      }));
      showToast("Applied local TTML lyrics");
    },
    [commitExtras, showToast],
  );

  // Offline Download actions
  const isDownloaded = useCallback(
    (songId: string) => downloads.some((d) => d.songId === songId && d.status === "completed"),
    [downloads],
  );

  const downloadSong = useCallback(
    async (song: Song) => {
      if (song.demo) {
        showToast("Sample tracks carry no audio.", "warn");
        return;
      }
      if (downloadingIds.includes(song.id)) return;
      setDownloadingIds((prev) => [...prev, song.id]);
      try {
        const streamUrl =
          song.stream && song.stream.startsWith("/api/ytm/stream/")
            ? song.stream
            : streamProxyUrl(song.id, library.settings.countryCode || "US");
        let item: DownloadItem;
        try {
          item = await downloadTrackOffline(song, streamUrl);
        } catch {
          item = await downloadTrackOffline(
            song,
            fallbackStreamProxyUrl(song.id, song.title, song.artist),
          );
        }
        setDownloads((prev) => [item, ...prev.filter((d) => d.songId !== song.id)]);
        showToast(`Saved "${song.title}" for offline playback`);
      } catch (err) {
        const msg = (err as Error)?.message ?? "Download failed.";
        showToast(msg, "warn");
      } finally {
        setDownloadingIds((prev) => prev.filter((id) => id !== song.id));
      }
    },
    [downloadingIds, library.settings.countryCode, showToast],
  );

  const deleteDownload = useCallback(
    async (songId: string) => {
      await removeDownload(songId);
      setDownloads((prev) => prev.filter((d) => d.songId !== songId));
      showToast("Removed offline download");
    },
    [showToast],
  );

  const clearDownloads = useCallback(async () => {
    await clearAllDownloads();
    setDownloads([]);
    showToast("Cleared all offline downloads");
  }, [showToast]);

  const openMediaItem = useCallback(
    (item: MediaItem) => {
      if (item.kind === "song") {
        playTrack(item);
      } else if (item.kind === "album") {
        navigate({ name: "album", id: item.id });
      } else if (item.kind === "artist") {
        navigate({ name: "artist", id: item.id });
      } else if (item.kind === "playlist") {
        navigate({ name: "playlist", id: item.id });
      }
    },
    [navigate, playTrack],
  );

  const value: AppContextValue = {
    route,
    navigate,
    goBack,
    library,
    libraryPersistent,
    resolvedTheme,
    updateSettings,
    source,
    sourceMode,
    setSourceMode,
    homeMood,
    setHomeMood,
    isLiked,
    toggleLike,
    rememberSearch,
    clearRecentSearches,
    clearHistory,
    removeHistoryItem,
    createPlaylist,
    renamePlaylist,
    deletePlaylist,
    addTrackToPlaylist,
    removeTrackFromPlaylist,
    movePlaylistTrack,
    exportLibrary,
    importLibrary,
    eraseLibrary,
    queue,
    queueIndex,
    currentTrack,
    playbackStatus,
    playbackError,
    streamNotice,
    currentTime,
    duration,
    isPlayerExpanded,
    setPlayerExpanded,
    queueSheetOpen,
    setQueueSheetOpen,
    muted,
    toggleMute,
    suggestions,
    playQueue,
    playTrack,
    retryPlayback,
    togglePlayPause,
    seekTo,
    nextTrack,
    prevTrack,
    playNextInQueue,
    enqueueTrack,
    removeQueueItem,
    moveQueueItem,
    cycleRepeat,
    toggleShuffle,
    setVolume,
    sleepTimerRemainingSec,
    setSleepTimerMinutes,
    equalizer: extras.equalizer ?? DEFAULT_EQUALIZER_STATE,
    eqCorsNote,
    analyserNode,
    setEqualizerEnabled,
    setEqualizerPreset,
    setEqualizerBand,
    setEqualizerPreamp,
    lyrics,
    setLyricsOffset,
    selectLyricsCandidate,
    clearManualLyricsMatch,
    clearAllLyricsPreferences,
    refreshLyrics,
    applyLocalTtmlLyrics,
    downloads,
    downloadingIds,
    isDownloaded,
    downloadSong,
    deleteDownload,
    clearDownloads,
    trackMenuSong,
    openTrackMenu: (s) => setTrackMenuSong(s),
    closeTrackMenu: () => setTrackMenuSong(null),
    addToPlaylistSong,
    openAddToPlaylist: (s) => setAddToPlaylistSong(s),
    closeAddToPlaylist: () => setAddToPlaylistSong(null),
    playlistFormMode,
    openCreatePlaylistModal: () => setPlaylistFormMode({ mode: "create" }),
    openRenamePlaylistModal: (id, initialName) => setPlaylistFormMode({ mode: "rename", id, initialName }),
    closePlaylistFormModal: () => setPlaylistFormMode(null),
    confirmDialog,
    openConfirm: (cfg) => setConfirmDialog(cfg),
    closeConfirm: () => setConfirmDialog(null),
    shortcutsOpen,
    setShortcutsOpen,
    equalizerModalOpen,
    setEqualizerModalOpen,
    toast,
    showToast,
    openMediaItem,
  };

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
};

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error("useApp must be used inside AppProvider");
  return ctx;
}

export { API_SOURCES };
export type { AccentId, SearchKind };
