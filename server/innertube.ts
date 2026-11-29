import {
  checkPlayability,
  parseAlbumPage,
  parseArtistPage,
  parseHomeFeedPage,
  parseLyricsBrowse,
  parseLyricsBrowseId,
  parsePlaylistPage,
  parseRadioQueuePage,
  parseSearchResults,
  parseSuggestions,
  type JsonRecord,
} from "./parsers.ts";

export const MUSIC_BASE = "https://music.youtube.com";
export const WWW_BASE = "https://www.youtube.com";
export const CLIENT_NAME_WEB_REMIX = "67";
export const CLIENT_VERSION_FALLBACK = "1.20250310.01.00";
export const INNERTUBE_USER_AGENT =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36";

const STS_REVALIDATE_EVERY = 25;
const REQUEST_TIMEOUT_MS = 18_000;
const ALT_TIMEOUT_MS = 12_000;

export const ALLOWED_COUNTRIES = new Set([
  "US", "IN", "GB", "CA", "AU", "DE", "FR", "JP", "KR", "BR",
  "MX", "ES", "IT", "NL", "SE", "NO", "ID", "PH", "SG",
]);

export function normalizeCountry(code: string | undefined | null): string {
  const upper = (code ?? "").trim().toUpperCase();
  return ALLOWED_COUNTRIES.has(upper) ? upper : "US";
}

export type SearchFilterKey = "all" | "songs" | "videos" | "artists" | "albums" | "playlists";

export const SEARCH_FILTER_PARAMS: Record<SearchFilterKey, string | null> = {
  all: null,
  songs: "EgWKAQIIAWoKEAkQBRAKEAMQBA%3D%3D",
  videos: "EgWKAQIQAWoKEAkQChAFEAMQBA%3D%3D",
  artists: "EgWKAQIgAWoKEAkQChAFEAMQBA%3D%3D",
  albums: "EgWKAQIYAWoKEAkQChAFEAMQBA%3D%3D",
  playlists: "EgWKAQIOAWoKEAkQChAFEAMQBA%3D%3D",
};

export interface AltInnertubeClient {
  label: string;
  name: string;
  version: string;
  headerId: string;
  userAgent: string;
  contextExtras?: Record<string, string>;
  thirdPartyEmbedUrl?: string;
}

export const ALT_CLIENT_VISIONOS: AltInnertubeClient = {
  label: "visionos",
  name: "VISIONOS",
  version: "1.02",
  headerId: "101",
  userAgent:
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 15_7_3) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Safari/605.1.15",
  contextExtras: {
    deviceMake: "Apple",
    deviceModel: "RealityDevice17,1",
    osName: "visionOS",
    osVersion: "26.5.23O471",
    userAgent:
      "Mozilla/5.0 (Macintosh; Intel Mac OS X 15_7_3) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Safari/605.1.15",
  },
};

export const ALT_CLIENT_TV: AltInnertubeClient = {
  label: "tv",
  name: "TVHTML5",
  version: "7.20260707.07.00",
  headerId: "7",
  userAgent:
    "Mozilla/5.0 (ChromiumStylePlatform) Cobalt/25.lts.30.1034943-gold (unlike Gecko), Unknown_TV_Unknown_0/Unknown (Unknown, Unknown)",
};

export const ALT_CLIENT_TV_DOWNGRADED: AltInnertubeClient = {
  label: "tv_downgraded",
  name: "TVHTML5",
  version: "5.20260707",
  headerId: "7",
  userAgent: "Mozilla/5.0 (ChromiumStylePlatform) Cobalt/Version",
};

export const ALT_CLIENT_TV_SIMPLY: AltInnertubeClient = {
  label: "tv_simply",
  name: "TVHTML5_SIMPLY",
  version: "1.0",
  headerId: "75",
  userAgent:
    "Mozilla/5.0 (ChromiumStylePlatform) Cobalt/25.lts.30.1034943-gold (unlike Gecko), Unknown_TV_Unknown_0/Unknown (Unknown, Unknown)",
};

export const ALT_CLIENT_MWEB: AltInnertubeClient = {
  label: "mweb",
  name: "MWEB",
  version: "2.20260708.05.00",
  headerId: "2",
  userAgent:
    "Mozilla/5.0 (iPad; CPU OS 16_7_10 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/16.6 Mobile/15E148 Safari/604.1,gzip(gfe)",
  contextExtras: {
    userAgent:
      "Mozilla/5.0 (iPad; CPU OS 16_7_10 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/16.6 Mobile/15E148 Safari/604.1,gzip(gfe)",
  },
};

export const ALT_CLIENT_IOS: AltInnertubeClient = {
  label: "ios",
  name: "IOS",
  version: "20.10.4",
  headerId: "5",
  userAgent: "com.google.ios.youtube/20.10.4 (iPhone16,2; U; CPU iOS 18_3_2 like Mac OS X;)",
  contextExtras: {
    deviceMake: "Apple",
    deviceModel: "iPhone16,2",
    osName: "iOS",
    osVersion: "18.3.2.22D82",
  },
};

export const ALT_CLIENT_ANDROID_VR: AltInnertubeClient = {
  label: "android_vr",
  name: "ANDROID_VR",
  version: "1.62.27",
  headerId: "28",
  userAgent:
    "com.google.android.apps.youtube.vr.oculus/1.62.27 (Linux; U; Android 12L; eureka-user Build/SQ3A.220605.009.A1) gzip",
  contextExtras: {
    deviceMake: "Oculus",
    deviceModel: "Quest 3",
    androidSdkVersion: "32",
    osName: "Android",
    osVersion: "12L",
  },
};

export function parseVisitorDataFromHomepage(html: string): string | null {
  if (!html) return null;
  const match =
    /"visitorData"\s*:\s*"([^"]+)"/.exec(html) ?? /"VISITOR_DATA"\s*:\s*"([^"]+)"/.exec(html);
  return match?.[1]?.trim() || null;
}

export function parsePlayerJsUrl(watchHtml: string): string | null {
  if (!watchHtml) return null;
  const match = /"((?:https?:\/\/(?:www\.)?youtube\.com)?\/s\/player\/[^"]+?\/base\.js)"/.exec(watchHtml);
  if (!match?.[1]) return null;
  return match[1].startsWith("http") ? match[1] : `${WWW_BASE}${match[1]}`;
}

export function parseSignatureTimestampFromPlayerJs(playerJs: string): string | null {
  if (!playerJs) return null;
  const match = /signatureTimestamp\s*:\s*(\d+)/.exec(playerJs);
  return match?.[1] ?? null;
}

class RateLimitGate {
  private blockedUntil = 0;

  trip(seconds: number): void {
    const until = Date.now() + Math.max(1, seconds) * 1000;
    if (until > this.blockedUntil) this.blockedUntil = until;
  }

  async waitIfTripped(): Promise<void> {
    const remain = this.blockedUntil - Date.now();
    if (remain > 0) {
      await new Promise((r) => setTimeout(r, Math.min(remain, 15_000)));
    }
  }
}

export class InnerTubeError extends Error {
  readonly code: "RATE_LIMITED" | "AUTH_REQUIRED" | "UNAVAILABLE" | "NETWORK" | "PARSE";
  constructor(
    code: "RATE_LIMITED" | "AUTH_REQUIRED" | "UNAVAILABLE" | "NETWORK" | "PARSE",
    message: string,
  ) {
    super(message);
    this.code = code;
  }
}

const globalRateGate = new RateLimitGate();

export class InnerTubeClient {
  private cachedClientVersion: string | null = null;
  private cachedMusicVisitorData: string | null = null;
  private cachedVisitorData: string | null = null;
  private cachedSts: { jsUrl: string; sts: string } | null = null;
  private stsUses = 0;
  private sessionPromise: Promise<string> | null = null;

  async getSessionVersion(forceRefresh = false): Promise<string> {
    if (this.cachedClientVersion && !forceRefresh) return this.cachedClientVersion;
    if (!forceRefresh && this.sessionPromise) return this.sessionPromise;

    this.sessionPromise = (async () => {
      try {
        const res = await fetch(`${MUSIC_BASE}/`, {
          headers: {
            "User-Agent": INNERTUBE_USER_AGENT,
            "Accept-Language": "en-US,en;q=0.9",
            Origin: MUSIC_BASE,
            Referer: `${MUSIC_BASE}/`,
          },
          signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
        });
        const html = await res.text();
        const verMatch = /"INNERTUBE_CLIENT_VERSION"\s*:\s*"([0-9.]+)"/.exec(html);
        const version = verMatch?.[1] ?? CLIENT_VERSION_FALLBACK;
        const vd = parseVisitorDataFromHomepage(html);
        if (vd) this.cachedMusicVisitorData = vd;
        this.cachedClientVersion = version;
        return version;
      } catch {
        this.cachedClientVersion = this.cachedClientVersion ?? CLIENT_VERSION_FALLBACK;
        return this.cachedClientVersion;
      } finally {
        this.sessionPromise = null;
      }
    })();
    return this.sessionPromise;
  }

  private buildContext(version: string, country = "US"): JsonRecord {
    return {
      client: {
        clientName: "WEB_REMIX",
        clientVersion: version,
        hl: "en",
        gl: normalizeCountry(country),
      },
      user: {},
    };
  }

  private async postJson(
    endpoint: string,
    payload: Record<string, unknown>,
    country = "US",
    continuationToken?: string,
  ): Promise<JsonRecord> {
    let version = await this.getSessionVersion(false);
    let revalidated = false;
    let lastError: Error = new InnerTubeError("NETWORK", `Failed calling /${endpoint}`);

    for (let attempt = 0; attempt < 3; attempt += 1) {
      await globalRateGate.waitIfTripped();
      if (attempt > 0) {
        await new Promise((r) => setTimeout(r, 500 * attempt));
      }

      const url = new URL(`${MUSIC_BASE}/youtubei/v1/${endpoint}`);
      url.searchParams.set("alt", "json");
      if (continuationToken) {
        url.searchParams.set("ctoken", continuationToken);
        url.searchParams.set("continuation", continuationToken);
      }

      const bodyObj = {
        ...payload,
        context: this.buildContext(version, country),
      };

      const headers: Record<string, string> = {
        "User-Agent": INNERTUBE_USER_AGENT,
        "Accept-Language": "en-US,en;q=0.9",
        Origin: MUSIC_BASE,
        Referer: `${MUSIC_BASE}/`,
        "X-YouTube-Client-Name": CLIENT_NAME_WEB_REMIX,
        "X-YouTube-Client-Version": version,
        "Content-Type": "application/json",
      };
      if (this.cachedMusicVisitorData) {
        headers["X-Goog-Visitor-Id"] = this.cachedMusicVisitorData;
      }
      const ytCookie = process.env.DHUN_YT_COOKIE?.trim();
      if (ytCookie) {
        headers.Cookie = ytCookie;
      }

      try {
        const res = await fetch(url.toString(), {
          method: "POST",
          headers,
          body: JSON.stringify(bodyObj),
          signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
        });

        if (res.status === 429) {
          const retryAfter = Number(res.headers.get("Retry-After")) || 15;
          globalRateGate.trip(retryAfter);
          lastError = new InnerTubeError("RATE_LIMITED", `YouTube Music rate limited (${retryAfter}s)`);
          continue;
        }
        if (res.status >= 500) {
          lastError = new InnerTubeError("NETWORK", `HTTP ${res.status} from /${endpoint}`);
          continue;
        }
        if ((res.status === 400 || res.status === 404) && !revalidated) {
          revalidated = true;
          version = await this.getSessionVersion(true);
          lastError = new InnerTubeError("PARSE", `HTTP ${res.status} from /${endpoint}`);
          continue;
        }
        if (!res.ok) {
          throw new InnerTubeError("PARSE", `HTTP ${res.status} from /${endpoint}`);
        }
        return (await res.json()) as JsonRecord;
      } catch (err) {
        if (err instanceof InnerTubeError && err.code === "PARSE" && revalidated && attempt >= 1) {
          throw err;
        }
        lastError = err as Error;
      }
    }
    throw lastError;
  }

  async homeFeedPage(country = "US", continuationToken?: string) {
    const json = await this.postJson("browse", { browseId: "FEmusic_home" }, country, continuationToken);
    const page1 = parseHomeFeedPage(json);
    if (!continuationToken && page1.quickPicks.length === 0 && page1.continuationToken) {
      try {
        const json2 = await this.postJson(
          "browse",
          { browseId: "FEmusic_home" },
          country,
          page1.continuationToken,
        );
        const page2 = parseHomeFeedPage(json2);
        const seenSectionIds = new Set(page1.sections.map((s) => s.title.toLowerCase()));
        const mergedSections = [
          ...page1.sections,
          ...page2.sections.filter((s) => !seenSectionIds.has(s.title.toLowerCase())),
        ];
        return {
          sections: mergedSections,
          quickPicks: page2.quickPicks,
          continuationToken: page2.continuationToken,
        };
      } catch {
        return page1;
      }
    }
    return page1;
  }

  async search(query: string, kind: SearchFilterKey = "songs", country = "US") {
    const params = SEARCH_FILTER_PARAMS[kind] ?? null;
    const payload: Record<string, unknown> = { query };
    if (params) payload.params = params;
    const json = await this.postJson("search", payload, country);
    return parseSearchResults(query, json, kind);
  }

  async searchContinuation(
    continuationToken: string,
    kind: SearchFilterKey = "songs",
    country = "US",
  ) {
    const json = await this.postJson("search", { continuation: continuationToken }, country);
    return parseSearchResults("", json, kind);
  }

  async suggestions(query: string, country = "US"): Promise<string[]> {
    const json = await this.postJson("music/get_search_suggestions", { input: query }, country);
    return parseSuggestions(json);
  }

  async artistPage(browseId: string, country = "US") {
    const json = await this.postJson("browse", { browseId }, country);
    return parseArtistPage(json, browseId);
  }

  async albumPage(browseId: string, country = "US") {
    const json = await this.postJson("browse", { browseId }, country);
    return parseAlbumPage(json, browseId);
  }

  async playlistPage(rawId: string, country = "US") {
    const browseId = rawId.startsWith("PL") ? `VL${rawId}` : rawId;
    const json = await this.postJson("browse", { browseId }, country);
    return parsePlaylistPage(json, rawId);
  }

  async radioQueuePage(videoId: string, country = "US") {
    const json = await this.postJson(
      "next",
      { videoId, playlistId: `RDAMVM${videoId}` },
      country,
    );
    return parseRadioQueuePage(json);
  }

  async radioQueueContinuation(continuationToken: string, country = "US") {
    const json = await this.postJson("browse", {}, country, continuationToken);
    return parseRadioQueuePage(json);
  }

  async getLyrics(videoId: string, country = "US"): Promise<{ plainLyrics: string } | null> {
    const nextJson = await this.postJson("next", { videoId }, country);
    const browseId = parseLyricsBrowseId(nextJson);
    if (!browseId) return null;
    const browseJson = await this.postJson("browse", { browseId }, country);
    return parseLyricsBrowse(browseJson);
  }

  async visitorDataOrNull(forceRefresh = false): Promise<string | null> {
    if (this.cachedVisitorData && !forceRefresh) return this.cachedVisitorData;
    try {
      const res = await fetch(`${WWW_BASE}/`, {
        headers: {
          "User-Agent": INNERTUBE_USER_AGENT,
          "Accept-Language": "en-US,en;q=0.9",
        },
        signal: AbortSignal.timeout(ALT_TIMEOUT_MS),
      });
      const html = await res.text();
      const vd = parseVisitorDataFromHomepage(html);
      if (vd) this.cachedVisitorData = vd;
      return vd;
    } catch {
      return null;
    }
  }

  async signatureTimestampOrNull(videoId: string, forceRefresh = false): Promise<string | null> {
    if (!forceRefresh && this.cachedSts && this.stsUses < STS_REVALIDATE_EVERY) {
      this.stsUses += 1;
      return this.cachedSts.sts;
    }
    try {
      const watchRes = await fetch(`${WWW_BASE}/watch?v=${encodeURIComponent(videoId)}`, {
        headers: {
          "User-Agent": INNERTUBE_USER_AGENT,
          "Accept-Language": "en-US,en;q=0.9",
        },
        signal: AbortSignal.timeout(ALT_TIMEOUT_MS),
      });
      const watchHtml = await watchRes.text();
      const jsUrl = parsePlayerJsUrl(watchHtml);
      if (!jsUrl) {
        this.stsUses = 0;
        return this.cachedSts?.sts ?? null;
      }
      if (!forceRefresh && this.cachedSts?.jsUrl === jsUrl) {
        this.stsUses = 0;
        return this.cachedSts.sts;
      }
      const jsRes = await fetch(jsUrl, {
        headers: {
          "User-Agent": INNERTUBE_USER_AGENT,
          "Accept-Language": "en-US,en;q=0.9",
        },
        signal: AbortSignal.timeout(ALT_TIMEOUT_MS),
      });
      const js = await jsRes.text();
      const sts = parseSignatureTimestampFromPlayerJs(js);
      if (sts) {
        this.cachedSts = { jsUrl, sts };
        this.stsUses = 0;
      }
      return sts;
    } catch {
      this.stsUses = 0;
      return this.cachedSts?.sts ?? null;
    }
  }

  async playerResponse(videoId: string, country = "US"): Promise<JsonRecord> {
    const json = await this.postJson(
      "player",
      { videoId, contentCheckOk: true, racyCheckOk: true },
      country,
    );
    const play = checkPlayability(json);
    if (!play.ok) {
      const code =
        play.status === "LOGIN_REQUIRED"
          ? "AUTH_REQUIRED"
          : play.status === "UNPLAYABLE" || play.status === "ERROR" || play.status === "LIVE_STREAM_OFFLINE"
            ? "UNAVAILABLE"
            : "PARSE";
      throw new InnerTubeError(code, `status=${play.status}; ${play.reason}`);
    }
    return play.root;
  }

  async altPlayerResponse(
    videoId: string,
    alt: AltInnertubeClient,
    visitorData: string | null,
    signatureTimestamp: string | null,
    country = "US",
    signal?: AbortSignal,
  ): Promise<JsonRecord> {
    const clientObj: Record<string, unknown> = {
      clientName: alt.name,
      clientVersion: alt.version,
      hl: "en",
      gl: normalizeCountry(country),
      ...(alt.contextExtras ?? {}),
    };
    if (visitorData) clientObj.visitorData = visitorData;

    const context: Record<string, unknown> = { client: clientObj };
    if (alt.thirdPartyEmbedUrl) {
      context.thirdParty = { embedUrl: alt.thirdPartyEmbedUrl };
    }

    const body: Record<string, unknown> = {
      context,
      videoId,
      contentCheckOk: true,
      racyCheckOk: true,
    };
    const stsNum = signatureTimestamp ? Number(signatureTimestamp) : NaN;
    if (Number.isInteger(stsNum) && stsNum > 0) {
      body.playbackContext = { contentPlaybackContext: { signatureTimestamp: stsNum } };
    }

    const headers: Record<string, string> = {
      "User-Agent": alt.userAgent,
      "Accept-Language": "en-US,en;q=0.9",
      "X-YouTube-Client-Name": alt.headerId,
      "X-YouTube-Client-Version": alt.version,
      "Content-Type": "application/json",
    };
    if (visitorData) headers["X-Goog-Visitor-Id"] = visitorData;
    const ytCookie = process.env.DHUN_YT_COOKIE?.trim();
    if (ytCookie) headers.Cookie = ytCookie;

    await globalRateGate.waitIfTripped();
    const timeoutSignal = AbortSignal.timeout(ALT_TIMEOUT_MS);
    const combinedSignal = signal ? AbortSignal.any([signal, timeoutSignal]) : timeoutSignal;

    const res = await fetch(`${WWW_BASE}/youtubei/v1/player?prettyPrint=false`, {
      method: "POST",
      headers,
      body: JSON.stringify(body),
      signal: combinedSignal,
    });
    if (res.status === 429) {
      const retryAfter = Number(res.headers.get("Retry-After")) || 15;
      globalRateGate.trip(retryAfter);
      throw new InnerTubeError("RATE_LIMITED", `HTTP 429 from ${alt.label} /player`);
    }
    if (!res.ok) {
      throw new InnerTubeError(res.status >= 500 ? "NETWORK" : "PARSE", `HTTP ${res.status} from ${alt.label} /player`);
    }
    const json = (await res.json()) as JsonRecord;
    const play = checkPlayability(json);
    if (!play.ok) {
      const code =
        play.status === "LOGIN_REQUIRED"
          ? "AUTH_REQUIRED"
          : play.status === "UNPLAYABLE" || play.status === "ERROR" || play.status === "LIVE_STREAM_OFFLINE"
            ? "UNAVAILABLE"
            : "PARSE";
      throw new InnerTubeError(code, `${alt.label}: status=${play.status}; ${play.reason}`);
    }
    return play.root;
  }
}

export const innerTubeClient = new InnerTubeClient();
