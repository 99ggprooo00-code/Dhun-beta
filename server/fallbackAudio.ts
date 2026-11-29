import { Readable } from "node:stream";
import type { Request, Response } from "express";

const ALLOWED_FALLBACK_AUDIO_HOSTS = [
  /(^|\.)audio-ssl\.itunes\.apple\.com$/i,
  /(^|\.)mzstatic\.com$/i,
  /(^|\.)dzcdn\.net$/i,
  /(^|\.)deezer\.com$/i,
  /(^|\.)audius\.co$/i,
  /(^|\.)audius\.org$/i,
];

const PRIVATE_IP_RE =
  /^(127\.|10\.|192\.168\.|169\.254\.|172\.(1[6-9]|2\d|3[01])\.|0\.|::1$|fc00:|fd00:|fe80:)/i;

export function isAllowedFallbackAudioUrl(rawUrl: string): boolean {
  try {
    const u = new URL(rawUrl);
    if (u.protocol !== "https:") return false;
    if (u.username || u.password) return false;
    const host = u.hostname.toLowerCase();
    if (host === "localhost" || PRIVATE_IP_RE.test(host)) return false;
    return ALLOWED_FALLBACK_AUDIO_HOSTS.some((re) => re.test(host));
  } catch {
    return false;
  }
}

export interface FallbackAudioMatch {
  audioUrl: string;
  mimeType: string;
  sourceLabel: "fallback-itunes" | "fallback-deezer" | "fallback-audius";
  isPreview: boolean;
}

const fallbackCache = new Map<string, { match: FallbackAudioMatch; expiresAt: number }>();
const FALLBACK_CACHE_TTL_MS = 20 * 60 * 1000;

function normalizeMatchText(s: string): string {
  return s
    .toLowerCase()
    .replace(/\([^)]*\)|\[[^\]]*\]/g, " ")
    .replace(/[^a-z0-9\u0900-\u097f]+/g, " ")
    .trim();
}

function tokenOverlapScore(query: string, candidate: string): number {
  const qTokens = new Set(normalizeMatchText(query).split(/\s+/).filter((t) => t.length >= 2));
  const cTokens = new Set(normalizeMatchText(candidate).split(/\s+/).filter((t) => t.length >= 2));
  if (qTokens.size === 0 || cTokens.size === 0) return 0;
  let hits = 0;
  for (const t of qTokens) {
    if (cTokens.has(t)) hits += 1;
  }
  return hits / qTokens.size;
}

async function searchItunesPreview(title: string, artist: string): Promise<FallbackAudioMatch | null> {
  const cleanedTitle = title.replace(/\([^)]*\)|\[[^\]]*\]/g, "").trim() || title.trim();
  const terms = [
    artist ? `${cleanedTitle} ${artist}` : cleanedTitle,
    cleanedTitle,
  ];

  for (const term of terms) {
    try {
      const url = new URL("https://itunes.apple.com/search");
      url.searchParams.set("term", term);
      url.searchParams.set("media", "music");
      url.searchParams.set("entity", "song");
      url.searchParams.set("limit", "6");

      const res = await fetch(url.toString(), {
        headers: { Accept: "application/json" },
        signal: AbortSignal.timeout(7_000),
      });
      if (!res.ok) continue;
      const json = (await res.json()) as {
        results?: Array<{ trackName?: string; artistName?: string; previewUrl?: string }>;
      };
      const results = Array.isArray(json.results) ? json.results : [];
      let best: { item: (typeof results)[number]; score: number } | null = null;
      for (const item of results) {
        if (!item.previewUrl || !isAllowedFallbackAudioUrl(item.previewUrl)) continue;
        const titleScore = tokenOverlapScore(cleanedTitle, item.trackName ?? "");
        const artistScore = artist ? tokenOverlapScore(artist, item.artistName ?? "") : 0.4;
        const score = titleScore * 0.7 + artistScore * 0.3;
        if (!best || score > best.score) best = { item, score };
      }
      if (best && best.score >= 0.3 && best.item.previewUrl) {
        return {
          audioUrl: best.item.previewUrl,
          mimeType: "audio/mp4",
          sourceLabel: "fallback-itunes",
          isPreview: true,
        };
      }
    } catch {
      // try next search term
    }
  }
  return null;
}

async function searchDeezerPreview(title: string, artist: string): Promise<FallbackAudioMatch | null> {
  const cleanedTitle = title.replace(/\([^)]*\)|\[[^\]]*\]/g, "").trim() || title.trim();
  const query = artist ? `${cleanedTitle} ${artist}` : cleanedTitle;
  try {
    const url = new URL("https://api.deezer.com/search");
    url.searchParams.set("q", query);
    url.searchParams.set("limit", "6");
    const res = await fetch(url.toString(), {
      headers: { Accept: "application/json" },
      signal: AbortSignal.timeout(7_000),
    });
    if (!res.ok) return null;
    const json = (await res.json()) as {
      data?: Array<{ title?: string; artist?: { name?: string }; preview?: string }>;
    };
    const list = Array.isArray(json.data) ? json.data : [];
    let best: { item: (typeof list)[number]; score: number } | null = null;
    for (const item of list) {
      if (!item.preview || !isAllowedFallbackAudioUrl(item.preview)) continue;
      const titleScore = tokenOverlapScore(cleanedTitle, item.title ?? "");
      const artistScore = artist ? tokenOverlapScore(artist, item.artist?.name ?? "") : 0.4;
      const score = titleScore * 0.7 + artistScore * 0.3;
      if (!best || score > best.score) best = { item, score };
    }
    if (best && best.score >= 0.3 && best.item.preview) {
      return {
        audioUrl: best.item.preview,
        mimeType: "audio/mpeg",
        sourceLabel: "fallback-deezer",
        isPreview: true,
      };
    }
  } catch {
    return null;
  }
  return null;
}

async function searchAudiusStream(title: string, artist: string): Promise<FallbackAudioMatch | null> {
  const cleanedTitle = title.replace(/\([^)]*\)|\[[^\]]*\]/g, "").trim() || title.trim();
  const query = artist ? `${cleanedTitle} ${artist}` : cleanedTitle;
  try {
    const url = new URL("https://discoveryprovider.audius.co/v1/tracks/search");
    url.searchParams.set("query", query);
    url.searchParams.set("app_name", "DHUN");
    const res = await fetch(url.toString(), {
      headers: { Accept: "application/json" },
      signal: AbortSignal.timeout(7_000),
    });
    if (!res.ok) return null;
    const json = (await res.json()) as {
      data?: Array<{ id?: string; title?: string; user?: { name?: string } }>;
    };
    const list = Array.isArray(json.data) ? json.data : [];
    for (const item of list.slice(0, 5)) {
      if (!item.id) continue;
      const titleScore = tokenOverlapScore(cleanedTitle, item.title ?? "");
      const artistScore = artist ? tokenOverlapScore(artist, item.user?.name ?? "") : 0.4;
      if (titleScore * 0.7 + artistScore * 0.3 < 0.65) continue;
      const streamUrl = `https://discoveryprovider.audius.co/v1/tracks/${encodeURIComponent(item.id)}/stream?app_name=DHUN`;
      if (!isAllowedFallbackAudioUrl(streamUrl)) continue;
      return {
        audioUrl: streamUrl,
        mimeType: "audio/mpeg",
        sourceLabel: "fallback-audius",
        isPreview: false,
      };
    }
  } catch {
    return null;
  }
  return null;
}

export async function resolveFallbackAudio(
  videoId: string,
  title: string,
  artist: string,
): Promise<FallbackAudioMatch | null> {
  const cacheKey = `${videoId}:${title.toLowerCase()}:${artist.toLowerCase()}`;
  const cached = fallbackCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.match;
  }

  const match =
    (await searchAudiusStream(title, artist)) ??
    (await searchItunesPreview(title, artist)) ??
    (await searchDeezerPreview(title, artist));

  if (match) {
    fallbackCache.set(cacheKey, { match, expiresAt: Date.now() + FALLBACK_CACHE_TTL_MS });
  }
  return match;
}

async function fetchAllowlistedWithManualRedirects(
  startUrl: string,
  headers: Record<string, string>,
): Promise<globalThis.Response> {
  let currentUrl = startUrl;
  for (let hop = 0; hop < 3; hop += 1) {
    if (!isAllowedFallbackAudioUrl(currentUrl)) {
      throw new Error("Blocked non-allowlisted fallback audio host");
    }
    const res = await fetch(currentUrl, {
      headers,
      redirect: "manual",
      signal: AbortSignal.timeout(20_000),
    });
    if (res.status >= 300 && res.status < 400) {
      const location = res.headers.get("location");
      if (!location) return res;
      currentUrl = new URL(location, currentUrl).toString();
      continue;
    }
    return res;
  }
  throw new Error("Too many fallback stream redirects");
}

export async function proxyFallbackAudioRequest(
  req: Request,
  res: Response,
  videoId: string,
  title: string,
  artist: string,
): Promise<void> {
  const match = await resolveFallbackAudio(videoId, title, artist);
  if (!match) {
    res.status(404).json({ error: "No fallback audio stream matched this track." });
    return;
  }

  const rangeHeader =
    typeof req.headers.range === "string" && /^bytes=\d*-\d*$/i.test(req.headers.range.trim())
      ? req.headers.range.trim()
      : undefined;

  const headers: Record<string, string> = { Accept: "*/*" };
  if (rangeHeader) headers.Range = rangeHeader;

  const upstream = await fetchAllowlistedWithManualRedirects(match.audioUrl, headers);
  if (!upstream.ok && upstream.status !== 206) {
    res.status(502).json({ error: `Fallback audio upstream returned HTTP ${upstream.status}` });
    return;
  }

  res.status(upstream.status);
  res.setHeader("Content-Type", upstream.headers.get("content-type") ?? match.mimeType);
  res.setHeader("Accept-Ranges", upstream.headers.get("accept-ranges") ?? "bytes");
  const contentLength = upstream.headers.get("content-length");
  if (contentLength) res.setHeader("Content-Length", contentLength);
  const contentRange = upstream.headers.get("content-range");
  if (contentRange) res.setHeader("Content-Range", contentRange);
  res.setHeader("X-Dhun-Stream-Source", match.sourceLabel);
  res.setHeader("X-Dhun-Stream-Preview", match.isPreview ? "1" : "0");
  res.setHeader("Cache-Control", "no-store");

  if (!upstream.body) {
    res.end();
    return;
  }

  const nodeStream = Readable.fromWeb(upstream.body as Parameters<typeof Readable.fromWeb>[0]);
  req.on("close", () => {
    nodeStream.destroy();
  });
  nodeStream.on("error", () => {
    if (!res.headersSent) res.status(502).end();
    else res.end();
  });
  nodeStream.pipe(res);
}
