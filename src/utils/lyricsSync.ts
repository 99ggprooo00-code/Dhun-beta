import type { LyricsLine } from "../types/dhun";

export interface WordSweepToken {
  text: string;
  startIndex: number;
  endIndex: number;
  startTimeMs: number | null;
  endTimeMs: number | null;
  isWhitespace: boolean;
  /** Progress from 0 (unsung) to 1 (fully sung) */
  progress: number;
}

const DEFAULT_TAIL_WORD_MS = 420;
const MIN_LINE_VOCAL_MS = 1100;

/**
 * Computes smooth word-by-word karaoke sweep tokens for a lyric line.
 *
 * - When explicit word/syllable timestamps (`line.words`) are present (TTML / enhanced LRC),
 *   interpolates exact `[0, 1]` progress inside each word's `[startTimeMs, endTimeMs]` window.
 * - When only line-level timing exists (standard LRCLIB LRC), estimates a natural vocal cadence
 *   across the words in the line (weighted by character length) bounded cleanly before `nextLineStartTimeMs`
 *   so instrumental interludes never drag out short lines.
 */
export function computeWordSweepTokens(
  line: LyricsLine,
  nextLineStartTimeMs: number | null,
  adjustedPositionMs: number,
): WordSweepToken[] {
  const text = line.text;
  if (!text) return [];

  // Unsynced line: return whole text as single unlit token
  if (line.startTimeMs === null) {
    return [
      {
        text,
        startIndex: 0,
        endIndex: text.length,
        startTimeMs: null,
        endTimeMs: null,
        isWhitespace: false,
        progress: 0,
      },
    ];
  }

  // Case 1: Explicit word-level timing (TTML / enhanced LRC)
  if (line.words.length > 0) {
    const tokens: WordSweepToken[] = [];
    let cursor = 0;

    for (let i = 0; i < line.words.length; i += 1) {
      const w = line.words[i];
      if (w.startIndex > cursor) {
        const gapText = text.slice(cursor, w.startIndex);
        tokens.push({
          text: gapText,
          startIndex: cursor,
          endIndex: w.startIndex,
          startTimeMs: null,
          endTimeMs: null,
          isWhitespace: /^\s+$/.test(gapText),
          progress: adjustedPositionMs >= w.startTimeMs ? 1 : 0,
        });
      }

      const nextWordStart = line.words[i + 1]?.startTimeMs ?? null;
      const inferredEnd =
        w.endTimeMs !== null && w.endTimeMs > w.startTimeMs
          ? w.endTimeMs
          : nextWordStart !== null && nextWordStart > w.startTimeMs
            ? nextWordStart
            : nextLineStartTimeMs !== null && nextLineStartTimeMs > w.startTimeMs
              ? Math.min(w.startTimeMs + 1600, nextLineStartTimeMs)
              : w.startTimeMs + DEFAULT_TAIL_WORD_MS;

      const span = Math.max(80, inferredEnd - w.startTimeMs);
      const rawProgress = (adjustedPositionMs - w.startTimeMs) / span;
      const progress = Math.max(0, Math.min(1, rawProgress));

      const sliceText = text.slice(w.startIndex, w.endIndex);
      tokens.push({
        text: sliceText,
        startIndex: w.startIndex,
        endIndex: w.endIndex,
        startTimeMs: w.startTimeMs,
        endTimeMs: inferredEnd,
        isWhitespace: /^\s+$/.test(sliceText),
        progress,
      });
      cursor = w.endIndex;
    }

    if (cursor < text.length) {
      const tailText = text.slice(cursor);
      const lastEnd = tokens[tokens.length - 1]?.endTimeMs ?? line.startTimeMs;
      tokens.push({
        text: tailText,
        startIndex: cursor,
        endIndex: text.length,
        startTimeMs: null,
        endTimeMs: null,
        isWhitespace: /^\s+$/.test(tailText),
        progress: adjustedPositionMs >= lastEnd ? 1 : 0,
      });
    }

    return tokens;
  }

  // Case 2: Line-level synced LRC -> interpolate smooth word-by-word karaoke sweep
  const rawMatches = [...text.matchAll(/\S+|\s+/g)];
  if (rawMatches.length === 0) return [];

  const wordTokens = rawMatches.filter((m) => !/^\s+$/.test(m[0]));
  const totalChars = wordTokens.reduce((sum, m) => sum + Math.max(2, m[0].replace(/[^\p{L}\p{N}]/gu, "").length || m[0].length), 0);

  const explicitSpan =
    line.endTimeMs && line.endTimeMs > line.startTimeMs ? line.endTimeMs - line.startTimeMs : null;

  let vocalDurationMs: number;
  if (explicitSpan !== null) {
    vocalDurationMs = explicitSpan;
  } else {
    const naturalEstimate = Math.max(MIN_LINE_VOCAL_MS, Math.min(5800, totalChars * 195 + wordTokens.length * 65));
    if (nextLineStartTimeMs !== null && nextLineStartTimeMs > line.startTimeMs) {
      const gapToNext = nextLineStartTimeMs - line.startTimeMs;
      // Leave a slight breath before the next line kicks in, and cap long instrumental breaks
      vocalDurationMs = Math.min(Math.max(400, gapToNext * 0.92), Math.max(naturalEstimate, Math.min(gapToNext * 0.92, 6500)));
    } else {
      vocalDurationMs = naturalEstimate;
    }
  }

  const lineStart = line.startTimeMs;
  let elapsedWeight = 0;
  const totalWeight = wordTokens.reduce(
    (sum, m) => sum + Math.max(2, m[0].replace(/[^\p{L}\p{N}]/gu, "").length || m[0].length) + 0.8,
    0,
  );

  return rawMatches.map((m) => {
    const tokenText = m[0];
    const startIndex = m.index ?? 0;
    const endIndex = startIndex + tokenText.length;
    const isWhitespace = /^\s+$/.test(tokenText);

    if (isWhitespace || totalWeight <= 0) {
      const approxTime = lineStart + (elapsedWeight / Math.max(1, totalWeight)) * vocalDurationMs;
      return {
        text: tokenText,
        startIndex,
        endIndex,
        startTimeMs: null,
        endTimeMs: null,
        isWhitespace,
        progress: adjustedPositionMs >= approxTime ? 1 : 0,
      };
    }

    const weight =
      Math.max(2, tokenText.replace(/[^\p{L}\p{N}]/gu, "").length || tokenText.length) + 0.8;
    const wordStart = lineStart + (elapsedWeight / totalWeight) * vocalDurationMs;
    elapsedWeight += weight;
    const wordEnd = lineStart + (elapsedWeight / totalWeight) * vocalDurationMs;
    const span = Math.max(90, wordEnd - wordStart);
    const progress = Math.max(0, Math.min(1, (adjustedPositionMs - wordStart) / span));

    return {
      text: tokenText,
      startIndex,
      endIndex,
      startTimeMs: Math.round(wordStart),
      endTimeMs: Math.round(wordEnd),
      isWhitespace: false,
      progress,
    };
  });
}

/**
 * Smoothly interpolates audio playback time in milliseconds between discrete `timeupdate` / YT iframe polls.
 * Clamped to +450ms max ahead of last reported anchor so stalls or pauses never drift noticeably.
 */
export function interpolatePlaybackMs(
  anchorTimeSec: number,
  anchorPerfMs: number,
  nowPerfMs: number,
  isPlaying: boolean,
): number {
  const baseMs = Math.max(0, anchorTimeSec * 1000);
  if (!isPlaying) return baseMs;
  const delta = Math.max(0, Math.min(450, nowPerfMs - anchorPerfMs));
  return baseMs + delta;
}
