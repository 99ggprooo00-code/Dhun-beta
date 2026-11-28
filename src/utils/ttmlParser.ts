import type { LyricsLine, LyricsWord } from "../types/dhun";
import { splitInlineTranslation } from "./lrcParser";

export const TTML_MAX_INPUT_CHARS = 256_000;

function decodeXmlEntities(input: string): string {
  return input
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&#x([0-9a-fA-F]+);/g, (_, hex) => String.fromCodePoint(parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_, dec) => String.fromCodePoint(parseInt(dec, 10)));
}

export function parseTtmlTimeMs(raw: string | undefined | null): number | null {
  const s = (raw ?? "").trim();
  if (!s) return null;

  if (s.endsWith("ms")) {
    const val = Number(s.slice(0, -2));
    return Number.isFinite(val) && val >= 0 ? Math.round(val) : null;
  }
  if (s.endsWith("s")) {
    const val = Number(s.slice(0, -1));
    return Number.isFinite(val) && val >= 0 ? Math.round(val * 1000) : null;
  }

  const parts = s.split(":");
  if (parts.length === 1) {
    const sec = Number(parts[0]);
    return Number.isFinite(sec) && sec >= 0 ? Math.round(sec * 1000) : null;
  }
  if (parts.length === 2) {
    const mins = Number(parts[0]);
    const secs = Number(parts[1]);
    if (!Number.isFinite(mins) || !Number.isFinite(secs) || mins < 0 || secs < 0) return null;
    return Math.round(mins * 60_000 + secs * 1000);
  }
  if (parts.length === 3) {
    const hours = Number(parts[0]);
    const mins = Number(parts[1]);
    const secs = Number(parts[2]);
    if (
      !Number.isFinite(hours) ||
      !Number.isFinite(mins) ||
      !Number.isFinite(secs) ||
      hours < 0 ||
      mins < 0 ||
      secs < 0
    ) {
      return null;
    }
    return Math.round(hours * 3_600_000 + mins * 60_000 + secs * 1000);
  }
  return null;
}

function formatLrcTag(ms: number): string {
  const clamped = Math.max(0, Math.round(ms));
  const totalCs = Math.floor(clamped / 10);
  const cs = totalCs % 100;
  const totalSec = Math.floor(totalCs / 100);
  const sec = totalSec % 60;
  const min = Math.floor(totalSec / 60);
  return `${String(min).padStart(2, "0")}:${String(sec).padStart(2, "0")}.${String(cs).padStart(2, "0")}`;
}

function readAttr(attrs: string, name: string): string | undefined {
  const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const re = new RegExp(`(?:^|\\s)${escaped}\\s*=\\s*(?:"([^"]*)"|'([^']*)')`, "i");
  const m = re.exec(attrs);
  return m ? decodeXmlEntities(m[1] ?? m[2] ?? "") : undefined;
}

export interface ParsedTtmlResult {
  lines: LyricsLine[];
  syncedLrc: string;
  plainLyrics: string;
}

export function parseTtmlToLyrics(ttmlInput: string): ParsedTtmlResult {
  const trimmed = ttmlInput.trim();
  if (!trimmed) {
    throw new Error("Paste TTML content before previewing.");
  }
  if (trimmed.length > TTML_MAX_INPUT_CHARS) {
    throw new Error(`TTML input exceeds ${TTML_MAX_INPUT_CHARS.toLocaleString()} character limit.`);
  }
  if (!/<p[\s>]/i.test(trimmed)) {
    throw new Error("No timed <p> lyric lines found in TTML document.");
  }

  const lines: LyricsLine[] = [];
  const pRegex = /<p\b([^>]*)>([\s\S]*?)<\/p>/gi;
  let match: RegExpExecArray | null;

  while ((match = pRegex.exec(trimmed)) !== null) {
    const attrs = match[1] ?? "";
    const inner = match[2] ?? "";

    const beginMs = parseTtmlTimeMs(readAttr(attrs, "begin"));
    const endAttrMs = parseTtmlTimeMs(readAttr(attrs, "end"));
    const durMs = parseTtmlTimeMs(readAttr(attrs, "dur"));
    const endMs = endAttrMs ?? (beginMs !== null && durMs !== null ? beginMs + durMs : null);
    const roleAttr = readAttr(attrs, "ttm:role")?.toLowerCase();
    const agentAttr = readAttr(attrs, "ttm:agent")?.trim() || undefined;
    const isBackground = roleAttr === "x-bg";

    // Parse word-level <span> tags inside <p> if present
    const spanRegex = /<span\b([^>]*)>([\s\S]*?)<\/span>/gi;
    const words: LyricsWord[] = [];
    let builtText = "";
    let lastIdx = 0;
    let spanMatch: RegExpExecArray | null;

    const appendSegment = (rawSegment: string, collapseSpaces = true) => {
      const textPart = collapseSpaces ? rawSegment.replace(/\s+/g, " ") : rawSegment;
      if (!textPart) return;
      if (!builtText) {
        builtText += textPart.trimStart();
      } else if (builtText.endsWith(" ") && textPart.startsWith(" ")) {
        builtText += textPart.slice(1);
      } else {
        builtText += textPart;
      }
    };

    while ((spanMatch = spanRegex.exec(inner)) !== null) {
      const gapRaw = inner.slice(lastIdx, spanMatch.index).replace(/<br\s*\/?>/gi, " ").replace(/<[^>]+>/g, " ");
      const gapDecoded = decodeXmlEntities(gapRaw);
      appendSegment(gapDecoded, true);

      const spanAttrs = spanMatch[1] ?? "";
      const spanBody = decodeXmlEntities((spanMatch[2] ?? "").replace(/<[^>]+>/g, "")).replace(/\s+/g, " ");
      const wStart = parseTtmlTimeMs(readAttr(spanAttrs, "begin"));
      const wEndAttr = parseTtmlTimeMs(readAttr(spanAttrs, "end"));
      const wDur = parseTtmlTimeMs(readAttr(spanAttrs, "dur"));
      const wEnd = wEndAttr ?? (wStart !== null && wDur !== null ? wStart + wDur : null);
      const spanRole = readAttr(spanAttrs, "ttm:role")?.toLowerCase();

      if (spanRole === "x-translation") {
        lastIdx = spanMatch.index + spanMatch[0].length;
        continue;
      }

      const bodyTrimmed = !builtText ? spanBody.trimStart() : spanBody;
      const startIndex = builtText.length;
      builtText += bodyTrimmed;
      const endIndex = builtText.length;

      if (wStart !== null && endIndex > startIndex) {
        words.push({
          startIndex,
          endIndex,
          startTimeMs: wStart,
          endTimeMs: wEnd,
        });
      }
      lastIdx = spanMatch.index + spanMatch[0].length;
    }

    const tail = decodeXmlEntities(inner.slice(lastIdx).replace(/<br\s*\/?>/gi, " ").replace(/<[^>]+>/g, ""));
    appendSegment(tail, true);

    const cleanText = builtText.trim();
    if (!cleanText) continue;

    // Extract inline x-translation span if any
    let explicitTranslation: string | null = null;
    const trMatch = /<span\b[^>]*ttm:role\s*=\s*["']x-translation["'][^>]*>([\s\S]*?)<\/span>/i.exec(inner);
    if (trMatch) {
      explicitTranslation = decodeXmlEntities(trMatch[1].replace(/<[^>]+>/g, "")).trim() || null;
    }

    const { primary, translation: inlineTranslation } = splitInlineTranslation(cleanText);
    const adjustedWords = words
      .map((w) => ({
        ...w,
        startIndex: Math.max(0, w.startIndex),
        endIndex: Math.min(primary.length, w.endIndex),
      }))
      .filter((w) => w.endIndex > w.startIndex);

    lines.push({
      startTimeMs: beginMs,
      endTimeMs: endMs,
      text: primary,
      words: adjustedWords,
      translation: explicitTranslation ?? inlineTranslation,
      isBackground,
      agent: agentAttr,
    });
  }

  if (lines.length === 0) {
    throw new Error("Could not extract any non-empty lyric lines from TTML.");
  }

  lines.sort(
    (a, b) => (a.startTimeMs ?? Number.MAX_SAFE_INTEGER) - (b.startTimeMs ?? Number.MAX_SAFE_INTEGER),
  );

  const lrcLines = lines.map((line) => {
    const tag = line.startTimeMs !== null ? `[${formatLrcTag(line.startTimeMs)}]` : "";
    if (line.words.length > 0 && line.startTimeMs !== null) {
      let body = "";
      let cursor = 0;
      for (const word of line.words) {
        if (word.startIndex > cursor) {
          body += line.text.slice(cursor, word.startIndex);
        }
        body += `<${formatLrcTag(word.startTimeMs)}>${line.text.slice(word.startIndex, word.endIndex)}`;
        cursor = word.endIndex;
      }
      if (cursor < line.text.length) body += line.text.slice(cursor);
      if (line.translation) body += ` // ${line.translation}`;
      return `${tag}${body}`;
    }
    const suffix = line.translation ? ` // ${line.translation}` : "";
    return `${tag}${line.text}${suffix}`;
  });

  const plainLyrics = lines.map((l) => l.text).join("\n");
  return {
    lines,
    syncedLrc: lrcLines.join("\n"),
    plainLyrics,
  };
}
