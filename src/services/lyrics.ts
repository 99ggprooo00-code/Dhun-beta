import type { LyricsCandidate, LyricsLine, LyricsProviderPref } from "../types/dhun";
import { isSyncedLrc, parseLrc } from "../utils/lrcParser";

export interface LyricsResultShape {
  syncedLyrics: string;
  plainLyrics: string;
  instrumental: boolean;
  sourceLabel: string;
}

const LRCLIB_BASE = "https://lrclib.net/api";

function normaliseLrcCandidate(raw: Record<string, unknown>): LyricsCandidate | null {
  if (!raw || typeof raw !== "object" || !raw.id) return null;
  return {
    id: Number(raw.id),
    trackName: String(raw.trackName ?? raw.name ?? ""),
    artistName: String(raw.artistName ?? ""),
    albumName: String(raw.albumName ?? ""),
    duration: raw.duration !== null && raw.duration !== undefined ? Number(raw.duration) : null,
    instrumental: Boolean(raw.instrumental),
    plainLyrics: String(raw.plainLyrics ?? ""),
    syncedLyrics: String(raw.syncedLyrics ?? ""),
    provider: "LRCLIB",
  };
}

async function fetchYtmPlainLyrics(
  videoId: string,
  country = "US",
  signal?: AbortSignal,
): Promise<LyricsResultShape | null> {
  const res = await fetch(
    `/api/ytm/lyrics/${encodeURIComponent(videoId)}?country=${encodeURIComponent(country)}`,
    { method: "GET", cache: "no-store", signal },
  );
  if (!res.ok) return null;
  const data = (await res.json()) as { plainLyrics?: string | null };
  const plain = (data.plainLyrics ?? "").trim();
  if (!plain) return null;
  return {
    syncedLyrics: "",
    plainLyrics: plain,
    instrumental: false,
    sourceLabel: "YouTube Music",
  };
}

async function fetchLrclibExactOrSearch(
  params: { title: string; artist: string; album?: string; durationSec?: number },
  allowSearchFallback: boolean,
  signal?: AbortSignal,
): Promise<LyricsResultShape | null> {
  const qs = new URLSearchParams({
    track_name: params.title,
    artist_name: params.artist,
  });
  if (params.album) qs.set("album_name", params.album);
  if (params.durationSec && params.durationSec > 0) {
    qs.set("duration", String(Math.round(params.durationSec)));
  }

  const res = await fetch(`${LRCLIB_BASE}/get?${qs.toString()}`, {
    method: "GET",
    mode: "cors",
    credentials: "omit",
    headers: { Accept: "application/json" },
    signal,
  });

  if (res.status === 404) {
    if (!allowSearchFallback) return null;
    const candidates = await searchLyricsCandidates(`${params.title} ${params.artist}`, signal);
    const best = candidates.find((c) => c.syncedLyrics || c.plainLyrics || c.instrumental);
    if (!best) return null;
    return {
      syncedLyrics: best.syncedLyrics,
      plainLyrics: best.plainLyrics,
      instrumental: best.instrumental,
      sourceLabel: `LRCLIB · ${best.artistName} — ${best.trackName}`,
    };
  }

  if (!res.ok) {
    throw new Error(`LRCLIB answered HTTP ${res.status}`);
  }

  const data = (await res.json()) as Record<string, unknown>;
  const syncedLyrics = String(data.syncedLyrics ?? "");
  const plainLyrics = String(data.plainLyrics ?? "");
  const instrumental = Boolean(data.instrumental);

  if (!syncedLyrics && !plainLyrics && !instrumental) return null;
  return {
    syncedLyrics,
    plainLyrics,
    instrumental,
    sourceLabel: "LRCLIB",
  };
}

export async function fetchLyricsForTrack(
  params: {
    videoId?: string;
    country?: string;
    provider?: LyricsProviderPref;
    title: string;
    artist: string;
    album?: string;
    durationSec?: number;
  },
  signal?: AbortSignal,
): Promise<LyricsResultShape | null> {
  const provider = params.provider ?? "auto";
  const country = params.country ?? "US";

  if (provider === "ytm") {
    if (!params.videoId) return null;
    return fetchYtmPlainLyrics(params.videoId, country, signal);
  }

  if (provider === "lrclib") {
    return fetchLrclibExactOrSearch(params, false, signal);
  }

  if (provider === "lrclib_search") {
    const candidates = await searchLyricsCandidates(`${params.title} ${params.artist}`, signal);
    const best = candidates.find((c) => c.syncedLyrics || c.plainLyrics || c.instrumental);
    if (!best) return null;
    return {
      syncedLyrics: best.syncedLyrics,
      plainLyrics: best.plainLyrics,
      instrumental: best.instrumental,
      sourceLabel: `LRCLIB · ${best.artistName} — ${best.trackName}`,
    };
  }

  // auto: try LRCLIB (exact + search), then fall back to YouTube Music plain lyrics
  try {
    const lrc = await fetchLrclibExactOrSearch(params, true, signal);
    if (lrc) return lrc;
  } catch (err) {
    if ((err as Error)?.name === "AbortError") throw err;
  }

  if (params.videoId) {
    return fetchYtmPlainLyrics(params.videoId, country, signal);
  }
  return null;
}

export async function searchLyricsCandidates(query: string, signal?: AbortSignal): Promise<LyricsCandidate[]> {
  const trimmed = query.trim();
  if (!trimmed) return [];
  const res = await fetch(`${LRCLIB_BASE}/search?q=${encodeURIComponent(trimmed)}`, {
    method: "GET",
    mode: "cors",
    credentials: "omit",
    headers: { Accept: "application/json" },
    signal,
  });
  if (!res.ok) throw new Error(`LRCLIB search answered HTTP ${res.status}`);
  const rows = (await res.json()) as Array<Record<string, unknown>>;
  if (!Array.isArray(rows)) return [];
  return rows.map(normaliseLrcCandidate).filter((c): c is LyricsCandidate => Boolean(c));
}

/**
 * Lightweight phonetic transliteration for common non-Latin scripts (Devanagari, Hangul, Hiragana/Katakana)
 * when optional Romanization display is toggled on, without inflating bundle size.
 */
const DEVANAGARI_MAP: Record<string, string> = {
  "अ": "a", "आ": "aa", "इ": "i", "ई": "ee", "उ": "u", "ऊ": "oo", "ए": "e", "ऐ": "ai", "ओ": "o", "औ": "au",
  "ा": "a", "ि": "i", "ी": "ee", "ु": "u", "ू": "oo", "े": "e", "ै": "ai", "ो": "o", "ौ": "au", "ं": "n", "ँ": "n", "ः": "h", "्": "",
  "क": "k", "ख": "kh", "ग": "g", "घ": "gh", "च": "ch", "छ": "chh", "ज": "j", "झ": "jh",
  "ट": "t", "ठ": "th", "ड": "d", "ढ": "dh", "ण": "n", "त": "t", "थ": "th", "द": "d", "ध": "dh", "न": "n",
  "प": "p", "फ": "ph", "ब": "b", "भ": "bh", "म": "m", "य": "y", "र": "r", "ल": "l", "व": "v",
  "श": "sh", "ष": "sh", "स": "s", "ह": "h", "ळ": "l", "ड़": "r", "ढ़": "rh", "।": "",
};

const DEVANAGARI_CONSONANTS = new Set(
  "कखगघचछजझटठडढणतथदधनपफबभमयरलवशषसहळड़ढ़".split(""),
);
const DEVANAGARI_MATRAS = new Set("ािीुूेैोौ्".split(""));

export function romanizeTextIfNonLatin(text: string): string | null {
  if (!/[\u0900-\u097F]/.test(text)) return null;
  let out = "";
  const chars = [...text];
  for (let i = 0; i < chars.length; i += 1) {
    const ch = chars[i];
    const next = chars[i + 1];
    if (ch in DEVANAGARI_MAP) {
      out += DEVANAGARI_MAP[ch];
      if (
        DEVANAGARI_CONSONANTS.has(ch) &&
        (!next || (!DEVANAGARI_MATRAS.has(next) && next !== " "))
      ) {
        out += "a";
      }
    } else {
      out += ch;
    }
  }
  const cleaned = out.replace(/\s+/g, " ").trim();
  return cleaned && cleaned !== text ? cleaned : null;
}

export function buildLyricsLines(
  raw: LyricsResultShape,
  romanize = false,
): { mode: "synced" | "plain" | "empty"; lines: LyricsLine[] } {
  const attachRomanized = (lines: LyricsLine[]) =>
    romanize
      ? lines.map((l) => ({ ...l, romanized: l.romanized ?? romanizeTextIfNonLatin(l.text) }))
      : lines;

  if (raw.syncedLyrics && isSyncedLrc(raw.syncedLyrics)) {
    return {
      mode: "synced" as const,
      lines: attachRomanized(parseLrc(raw.syncedLyrics, true)),
    };
  }
  if (raw.plainLyrics.trim()) {
    const plain = raw.plainLyrics.split(/\r?\n/).map((line) => ({
      startTimeMs: null,
      text: line.trim(),
      words: [],
      translation: null,
    }));
    return {
      mode: "plain" as const,
      lines: attachRomanized(plain),
    };
  }
  return { mode: "empty" as const, lines: [] };
}
