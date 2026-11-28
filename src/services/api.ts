import type {
  Album,
  ArtistPageData,
  FailureInfo,
  HomeFeedPage,
  HomeMood,
  HostAttempt,
  MediaItem,
  Playlist,
  SearchKind,
  SearchPageResult,
  Song,
} from "../types/dhun";

export interface ApiSourceInstance {
  id: string;
  origin: string;
  label: string;
}

export const API_SOURCES: readonly ApiSourceInstance[] = [
  { id: "innertube", origin: "", label: "YouTube Music (InnerTube)" },
];

export const REQUEST_TIMEOUT_MS = 20_000;

export const FAILURE_KIND = {
  offline: "offline",
  timeout: "timeout",
  http: "http",
  shape: "shape",
  network: "network",
} as const;

export const COUNTRY_OPTIONS: ReadonlyArray<{ code: string; label: string }> = [
  { code: "US", label: "United States" },
  { code: "IN", label: "India" },
  { code: "NP", label: "Nepal" },
  { code: "GB", label: "United Kingdom" },
  { code: "CA", label: "Canada" },
  { code: "AU", label: "Australia" },
  { code: "DE", label: "Germany" },
  { code: "FR", label: "France" },
  { code: "JP", label: "Japan" },
  { code: "KR", label: "South Korea" },
  { code: "BR", label: "Brazil" },
];

export class SourceError extends Error {
  kind: string;
  status: number | null;
  url: string;
  attempts: HostAttempt[] | null;

  constructor(
    kind: string,
    message: string,
    opts: { status?: number | null; url?: string; cause?: unknown; attempts?: HostAttempt[] | null } = {},
  ) {
    super(message);
    this.name = "SourceError";
    this.kind = kind;
    this.status = opts.status ?? null;
    this.url = opts.url ?? "";
    this.attempts = opts.attempts ?? null;
    if (opts.cause !== undefined) {
      (this as Error & { cause?: unknown }).cause = opts.cause;
    }
  }
}

export function describeFailure(error: unknown): FailureInfo {
  if (!(error instanceof SourceError)) {
    return {
      title: "Could not load YouTube Music",
      body: "The request failed before a response arrived.",
      technical: String((error as Error)?.message ?? error ?? ""),
      kind: FAILURE_KIND.network,
    };
  }
  switch (error.kind) {
    case FAILURE_KIND.offline:
      return {
        title: "You appear to be offline",
        body: "DHUN needs a connection for live YouTube Music requests, while your local library and offline downloads stay available.",
        technical: "navigator.onLine = false",
        kind: error.kind,
      };
    case FAILURE_KIND.timeout:
      return {
        title: "YouTube Music did not answer in time",
        body: `No response within ${Math.round(REQUEST_TIMEOUT_MS / 1000)} seconds. Check your connection or try refreshing.`,
        technical: error.url,
        kind: error.kind,
      };
    case FAILURE_KIND.http:
      return {
        title: `Upstream responded ${error.status ?? "with an error"}`,
        body:
          error.status === 429
            ? "Rate-limited temporarily. Wait a few seconds and try again."
            : error.message || "YouTube Music could not fulfil that request.",
        technical: `HTTP ${error.status} — ${error.url}`,
        kind: error.kind,
      };
    default:
      return {
        title: "Could not reach YouTube Music",
        body: error.message || "The request could not complete.",
        technical: error.url,
        kind: error.kind,
      };
  }
}

async function fetchYtmJson<T>(url: string, signal?: AbortSignal): Promise<T> {
  if (signal?.aborted) {
    throw new SourceError(FAILURE_KIND.timeout, "Request aborted", { url });
  }
  if (typeof navigator !== "undefined" && navigator.onLine === false) {
    throw new SourceError(FAILURE_KIND.offline, "Browser reports offline", { url });
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  const onAbort = () => controller.abort();
  signal?.addEventListener("abort", onAbort, { once: true });

  try {
    const res = await fetch(url, {
      method: "GET",
      cache: "no-store",
      headers: { Accept: "application/json" },
      signal: controller.signal,
    });
    if (!res.ok) {
      let msg = `HTTP ${res.status}`;
      try {
        const body = (await res.json()) as { error?: string };
        if (body?.error) msg = body.error;
      } catch {
        // ignore JSON parse error
      }
      throw new SourceError(FAILURE_KIND.http, msg, { status: res.status, url });
    }
    return (await res.json()) as T;
  } catch (err) {
    if (err instanceof SourceError) throw err;
    if ((err as Error)?.name === "AbortError") {
      throw new SourceError(FAILURE_KIND.timeout, "Request timed out", { url, cause: err });
    }
    throw new SourceError(FAILURE_KIND.network, (err as Error)?.message ?? "Network failure", {
      url,
      cause: err,
    });
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener("abort", onAbort);
  }
}

export interface CatalogueSourceStatus {
  origin: ApiSourceInstance;
  origins: readonly ApiSourceInstance[];
  attempts: HostAttempt[];
}

export function streamProxyUrl(videoId: string, country = "US", quality = "high", retry = false): string {
  const qs = new URLSearchParams({ quality, country });
  if (retry) qs.set("retry", "1");
  return `/api/ytm/stream/${encodeURIComponent(videoId)}?${qs.toString()}`;
}

export function fallbackStreamProxyUrl(videoId: string, title: string, artist = ""): string {
  const qs = new URLSearchParams({
    videoId,
    title: title.slice(0, 160),
    artist: artist.slice(0, 160),
  });
  return `/api/ytm/stream-fallback?${qs.toString()}`;
}

export interface StreamResolutionResult {
  ok: boolean;
  source: string;
  isPreview: boolean;
  streamUrl: string | null;
  primaryError?: string;
  error?: string;
}

export async function resolvePlayableStream(
  videoId: string,
  opts: { country?: string; quality?: string; retry?: boolean; title?: string; artist?: string },
  signal?: AbortSignal,
): Promise<StreamResolutionResult> {
  const qs = new URLSearchParams({
    quality: opts.quality ?? "high",
    country: opts.country ?? "US",
  });
  if (opts.retry) qs.set("retry", "1");
  if (opts.title) qs.set("title", opts.title.slice(0, 160));
  if (opts.artist) qs.set("artist", opts.artist.slice(0, 160));
  return fetchYtmJson<StreamResolutionResult>(
    `/api/ytm/stream-resolve/${encodeURIComponent(videoId)}?${qs.toString()}`,
    signal,
  );
}

export class CatalogueSource {
  private countryCode: string;
  private lastAttempts: HostAttempt[] = [];

  constructor(countryCode = "US", _onOriginChange?: (origin: ApiSourceInstance) => void) {
    this.countryCode = countryCode || "US";
  }

  setCountry(countryCode: string): void {
    this.countryCode = (countryCode || "US").toUpperCase();
  }

  getCountry(): string {
    return this.countryCode;
  }

  status(): CatalogueSourceStatus {
    return {
      origin: API_SOURCES[0],
      origins: API_SOURCES,
      attempts: [...this.lastAttempts],
    };
  }

  private recordOk(url: string): void {
    this.lastAttempts = [
      { id: "innertube", label: API_SOURCES[0].label, origin: url, kind: "ok", status: 200, message: "" },
    ];
  }

  private recordFail(url: string, err: unknown): void {
    const srcErr = err instanceof SourceError ? err : new SourceError(FAILURE_KIND.network, String(err), { url });
    this.lastAttempts = [
      {
        id: "innertube",
        label: API_SOURCES[0].label,
        origin: url,
        kind: srcErr.kind,
        status: srcErr.status,
        message: srcErr.message,
      },
    ];
  }

  async home(continuation?: string, signal?: AbortSignal): Promise<HomeFeedPage> {
    const qs = new URLSearchParams({ country: this.countryCode });
    if (continuation) qs.set("continuation", continuation);
    const url = `/api/ytm/home?${qs.toString()}`;
    try {
      const page = await fetchYtmJson<HomeFeedPage>(url, signal);
      this.recordOk(url);
      return page;
    } catch (err) {
      this.recordFail(url, err);
      throw err;
    }
  }

  async searchPage(
    kind: SearchKind,
    query: string,
    continuation?: string,
    signal?: AbortSignal,
  ): Promise<SearchPageResult> {
    const qs = new URLSearchParams({
      kind,
      country: this.countryCode,
    });
    if (continuation) {
      qs.set("continuation", continuation);
    } else {
      qs.set("q", query.trim());
    }
    const url = `/api/ytm/search?${qs.toString()}`;
    try {
      const res = await fetchYtmJson<SearchPageResult>(url, signal);
      this.recordOk(url);
      return res;
    } catch (err) {
      this.recordFail(url, err);
      throw err;
    }
  }

  async search(kind: SearchKind, query: string, _page = 0, signal?: AbortSignal): Promise<MediaItem[]> {
    const trimmed = query.trim();
    if (!trimmed) return [];
    const res = await this.searchPage(kind, trimmed, undefined, signal);
    switch (kind) {
      case "videos":
        return res.videos;
      case "albums":
        return res.albums;
      case "artists":
        return res.artists;
      case "playlists":
        return res.playlists;
      case "songs":
      default:
        return res.songs;
    }
  }

  async searchSuggestions(query: string, signal?: AbortSignal): Promise<string[]> {
    const trimmed = query.trim();
    if (!trimmed) return [];
    const url = `/api/ytm/suggestions?q=${encodeURIComponent(trimmed)}&country=${encodeURIComponent(this.countryCode)}`;
    try {
      const res = await fetchYtmJson<{ suggestions: string[] }>(url, signal);
      return Array.isArray(res.suggestions) ? res.suggestions : [];
    } catch {
      return [];
    }
  }

  async album(id: string, signal?: AbortSignal): Promise<Album> {
    const url = `/api/ytm/album/${encodeURIComponent(id)}?country=${encodeURIComponent(this.countryCode)}`;
    try {
      const data = await fetchYtmJson<Album>(url, signal);
      this.recordOk(url);
      return data;
    } catch (err) {
      this.recordFail(url, err);
      throw err;
    }
  }

  async artist(id: string, signal?: AbortSignal): Promise<ArtistPageData> {
    const url = `/api/ytm/artist/${encodeURIComponent(id)}?country=${encodeURIComponent(this.countryCode)}`;
    try {
      const data = await fetchYtmJson<ArtistPageData>(url, signal);
      this.recordOk(url);
      return data;
    } catch (err) {
      this.recordFail(url, err);
      throw err;
    }
  }

  async playlist(id: string, signal?: AbortSignal): Promise<Playlist> {
    const url = `/api/ytm/playlist/${encodeURIComponent(id)}?country=${encodeURIComponent(this.countryCode)}`;
    try {
      const data = await fetchYtmJson<Playlist>(url, signal);
      this.recordOk(url);
      return data;
    } catch (err) {
      this.recordFail(url, err);
      throw err;
    }
  }

  async radioNext(
    params: { videoId?: string; continuation?: string },
    signal?: AbortSignal,
  ): Promise<{ tracks: Song[]; continuationToken: string | null }> {
    const qs = new URLSearchParams({ country: this.countryCode });
    if (params.continuation) qs.set("continuation", params.continuation);
    else if (params.videoId) qs.set("videoId", params.videoId);
    const url = `/api/ytm/next?${qs.toString()}`;
    return fetchYtmJson<{ tracks: Song[]; continuationToken: string | null }>(url, signal);
  }

  async suggestions(id: string, signal?: AbortSignal): Promise<Song[]> {
    const page = await this.radioNext({ videoId: id }, signal);
    return page.tracks.slice(0, 20);
  }

  async ytmLyrics(videoId: string, signal?: AbortSignal): Promise<string | null> {
    const url = `/api/ytm/lyrics/${encodeURIComponent(videoId)}?country=${encodeURIComponent(this.countryCode)}`;
    try {
      const data = await fetchYtmJson<{ plainLyrics: string | null }>(url, signal);
      return data.plainLyrics ?? null;
    } catch {
      return null;
    }
  }
}

export const HOME_MOODS: ReadonlyArray<{ id: HomeMood; label: string; keywords: readonly string[]; query?: string }> = [
  { id: "for-you", label: "For you", keywords: [] },
  { id: "focus", label: "Focus", keywords: ["focus", "instrumental", "lofi", "study", "ambient", "classical"], query: "lofi focus instrumental" },
  { id: "chill", label: "Chill", keywords: ["chill", "relax", "acoustic", "unplugged", "mood", "late night"], query: "chill acoustic music" },
  { id: "workout", label: "Workout", keywords: ["workout", "gym", "energy", "fitness", "cardio", "pump"], query: "workout energy hits" },
  { id: "party", label: "Party", keywords: ["party", "dance", "club", "dj", "remix"], query: "party dance hits" },
];
