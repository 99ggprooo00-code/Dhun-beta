import type { LyricsLine, LyricsWord } from "../types/dhun";

const TIMESTAMP_REGEX = /\[(\d{1,3}):(\d{2})(?:[.:](\d{1,3}))?\]/g;
const WORD_TIMING_REGEX = /<(\d{1,3}):(\d{2})(?:[.:](\d{1,3}))?>/g;
const METADATA_REGEX = /^\[(?:ti|ar|al|by|offset|length|re|ve):.*\]$/i;
const INLINE_TRANSLATION_REGEX = /\s+\/{1,2}\s+/;

function parseMatchMs(minutesStr: string, secondsStr: string, fractionStr?: string): number | null {
  const minutes = Number(minutesStr);
  const seconds = Number(secondsStr);
  if (!Number.isFinite(minutes) || !Number.isFinite(seconds) || seconds > 59) return null;
  const fraction = Number((fractionStr ?? "").padEnd(3, "0").slice(0, 3)) || 0;
  return minutes * 60_000 + seconds * 1_000 + fraction;
}

export function splitInlineTranslation(text: string): { primary: string; translation: string | null } {
  if (text.length > 4000) return { primary: text, translation: null };
  const match = INLINE_TRANSLATION_REGEX.exec(text);
  if (!match || match.index === undefined) return { primary: text, translation: null };
  const primary = text.slice(0, match.index).trim();
  const secondary = text.slice(match.index + match[0].length).trim();
  if (!primary || !secondary || primary === secondary) {
    return { primary: text, translation: null };
  }
  return { primary, translation: secondary };
}

function parseWords(body: string, lineStart: number): { text: string; words: LyricsWord[] } {
  const markers = [...body.matchAll(WORD_TIMING_REGEX)];
  if (markers.length === 0) {
    return { text: body.trim(), words: [] };
  }
  const clean = body.replace(WORD_TIMING_REGEX, "");
  const trimStart = clean.length - clean.trimStart().length;
  const text = clean.trim();
  const positions: Array<{ offset: number; start: number }> = [];
  let removed = 0;

  for (const marker of markers) {
    const start = parseMatchMs(marker[1], marker[2], marker[3]);
    if (start === null) return { text, words: [] };
    const idx = marker.index ?? 0;
    const offset = Math.max(0, Math.min(text.length, idx - removed - trimStart));
    positions.push({ offset, start });
    removed += marker[0].length;
  }

  const invalidOrder =
    positions.some((p) => p.start < lineStart) ||
    positions.some((p, i) => i > 0 && p.start < positions[i - 1].start);
  if (invalidOrder) return { text, words: [] };

  const words: LyricsWord[] = [];
  for (let i = 0; i < positions.length; i += 1) {
    const { offset, start } = positions[i];
    const next = positions[i + 1];
    const end = next ? next.offset : text.length;
    if (end > offset) {
      words.push({
        startIndex: offset,
        endIndex: end,
        startTimeMs: start,
        endTimeMs: next ? next.start : null,
      });
    }
  }
  return { text, words };
}

export function parseLrc(lrcText: string, allowUnsyncedFallback = true): LyricsLine[] {
  const lines: LyricsLine[] = [];
  for (const raw of lrcText.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || METADATA_REGEX.test(line)) continue;

    const stamps = [...line.matchAll(TIMESTAMP_REGEX)];
    if (stamps.length === 0) {
      if (allowUnsyncedFallback) {
        const cleaned = line.replace(WORD_TIMING_REGEX, "").trim();
        const { primary, translation } = splitInlineTranslation(cleaned);
        if (primary) {
          lines.push({ startTimeMs: null, text: primary, words: [], translation });
        }
      }
      continue;
    }

    const times = stamps
      .map((m) => parseMatchMs(m[1], m[2], m[3]))
      .filter((t): t is number => t !== null);
    if (times.length === 0) continue;

    const lastStamp = stamps[stamps.length - 1];
    const body = line.slice((lastStamp.index ?? 0) + lastStamp[0].length);
    const firstTime = times[0];
    const { text: rawText, words } = parseWords(body, firstTime);
    const { primary, translation } = splitInlineTranslation(rawText);

    for (const start of times) {
      const shift = start - firstTime;
      lines.push({
        startTimeMs: start,
        text: primary,
        words: words.map((w) => ({
          ...w,
          startTimeMs: w.startTimeMs + shift,
          endTimeMs: w.endTimeMs !== null ? w.endTimeMs + shift : null,
        })),
        translation,
      });
    }
  }

  return lines.sort((a, b) => (a.startTimeMs ?? Number.MAX_SAFE_INTEGER) - (b.startTimeMs ?? Number.MAX_SAFE_INTEGER));
}

export function isSyncedLrc(lrcText: string): boolean {
  const matches = [...lrcText.matchAll(TIMESTAMP_REGEX)];
  return matches.some((m) => parseMatchMs(m[1], m[2], m[3]) !== null);
}

export function activeLineIndexAt(lines: LyricsLine[], positionMs: number, offsetMs = 0): number {
  const adjusted = positionMs + offsetMs;
  let active = -1;
  for (let i = 0; i < lines.length; i += 1) {
    const start = lines[i].startTimeMs;
    if (start !== null && start <= adjusted) {
      active = i;
    }
  }
  return active;
}
