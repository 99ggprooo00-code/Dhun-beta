import type { ResolvedTheme } from "../types/dhun";

export function formatDuration(seconds: number | null | undefined): string {
  const n = Math.floor(Number(seconds) || 0);
  if (n <= 0) return "0:00";
  const hours = Math.floor(n / 3600);
  const mins = Math.floor((n % 3600) / 60);
  const secs = n % 60;
  if (hours > 0) {
    return `${hours}:${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
  }
  return `${mins}:${String(secs).padStart(2, "0")}`;
}

export function formatMs(ms: number | null | undefined): string {
  return formatDuration(Math.max(0, Math.floor((ms ?? 0) / 1000)));
}

export function formatCount(count: number | null | undefined): string {
  const n = Number(count) || 0;
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1).replace(/\.0$/, "")}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1).replace(/\.0$/, "")}K`;
  return String(n);
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return "0 B";
  const units = ["B", "KB", "MB", "GB"];
  let value = bytes;
  let index = 0;
  while (value >= 1024 && index < units.length - 1) {
    value /= 1024;
    index += 1;
  }
  return `${value >= 10 || index === 0 ? Math.round(value) : value.toFixed(1)} ${units[index]}`;
}

export function pluralise(count: number, singular: string, plural = `${singular}s`): string {
  return `${count} ${count === 1 ? singular : plural}`;
}

export function metaLine(parts: Array<string | number | null | undefined | false>): string {
  return parts
    .filter((part): part is string | number => part !== null && part !== undefined && part !== false && String(part).trim() !== "")
    .join(" · ");
}

export function greetingFor(hour = new Date().getHours()): string {
  if (hour < 5) return "Still up?";
  if (hour < 12) return "Good morning";
  if (hour < 17) return "Good afternoon";
  if (hour < 21) return "Good evening";
  return "Good night";
}

export function dayBucketLabel(timestampMs: number, nowMs = Date.now()): string {
  if (!timestampMs) return "Earlier";
  const date = new Date(timestampMs);
  const now = new Date(nowMs);
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const startOfTarget = new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
  const diffDays = Math.round((startOfToday - startOfTarget) / 86_400_000);
  if (diffDays <= 0) return "Today";
  if (diffDays === 1) return "Yesterday";
  if (diffDays < 7) {
    return date.toLocaleDateString(undefined, { weekday: "long" });
  }
  return date.toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });
}

export function relativeTimeLabel(timestampMs: number, nowMs = Date.now()): string {
  if (!timestampMs) return "";
  const diffSec = Math.max(0, Math.floor((nowMs - timestampMs) / 1000));
  if (diffSec < 60) return "Just now";
  const mins = Math.floor(diffSec / 60);
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days}d ago`;
  return new Date(timestampMs).toLocaleDateString(undefined, { month: "short", day: "numeric" });
}

export interface DynamicAccentTokens {
  accent: string;
  onAccent: string;
  container: string;
  onContainer: string;
}

function hashSeed(seed: string): number {
  let hash = 0;
  for (let i = 0; i < seed.length; i += 1) {
    hash = (hash * 31 + seed.charCodeAt(i)) | 0;
  }
  return hash;
}

function hslToRgb(h: number, s: number, l: number): [number, number, number] {
  const c = (1 - Math.abs(2 * l - 1)) * s;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = l - c / 2;
  let r1 = 0, g1 = 0, b1 = 0;
  if (h < 60) { r1 = c; g1 = x; }
  else if (h < 120) { r1 = x; g1 = c; }
  else if (h < 180) { g1 = c; b1 = x; }
  else if (h < 240) { g1 = x; b1 = c; }
  else if (h < 300) { r1 = x; b1 = c; }
  else { r1 = c; b1 = x; }
  return [
    Math.round((r1 + m) * 255),
    Math.round((g1 + m) * 255),
    Math.round((b1 + m) * 255),
  ];
}

function toHex([r, g, b]: [number, number, number]): string {
  return `#${[r, g, b].map((v) => Math.max(0, Math.min(255, v)).toString(16).padStart(2, "0")).join("")}`;
}

function luminance([r, g, b]: [number, number, number]): number {
  return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
}

/**
 * Mirrors ArtworkColors.kt: extracts a contrast-safe accent from artwork pixels
 * (or falls back to a deterministic hue-bounded seed around DHUN's 265deg violet).
 */
export function extractSeedAccent(seed: string, theme: ResolvedTheme): DynamicAccentTokens {
  const hash = hashSeed(seed || "dhun");
  const offset = (((hash % 71) + 71) % 71) - 40; // -40..+30 deg around violet (avoids alarm red)
  const hue = (((265 + offset) % 360) + 360) % 360;
  const isLight = theme === "light";
  const accentRgb = isLight ? hslToRgb(hue, 0.56, 0.36) : hslToRgb(hue, 0.72, 0.74);
  const containerRgb = isLight ? hslToRgb(hue, 0.65, 0.9) : hslToRgb(hue, 0.42, 0.25);
  const onContainerRgb = isLight ? hslToRgb(hue, 0.75, 0.16) : hslToRgb(hue, 0.7, 0.9);
  return {
    accent: toHex(accentRgb),
    onAccent: luminance(accentRgb) > 0.52 ? "#000000" : "#ffffff",
    container: toHex(containerRgb),
    onContainer: toHex(onContainerRgb),
  };
}

export async function extractImageAccent(
  imageUrl: string,
  seed: string,
  theme: ResolvedTheme,
): Promise<DynamicAccentTokens> {
  if (!imageUrl) return extractSeedAccent(seed, theme);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.crossOrigin = "anonymous";
      el.referrerPolicy = "no-referrer";
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error("image load failed"));
      el.src = imageUrl;
    });
    const canvas = document.createElement("canvas");
    const size = 24;
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext("2d");
    if (!ctx) return extractSeedAccent(seed, theme);
    ctx.drawImage(img, 0, 0, size, size);
    const data = ctx.getImageData(0, 0, size, size).data;

    let rSum = 0;
    let gSum = 0;
    let bSum = 0;
    let count = 0;
    let bestSat = -1;
    let best: [number, number, number] = [187, 134, 252];

    for (let i = 0; i < data.length; i += 4) {
      const a = data[i + 3];
      if (a < 128) continue;
      const r = data[i];
      const g = data[i + 1];
      const b = data[i + 2];
      const mx = Math.max(r, g, b);
      const mn = Math.min(r, g, b);
      const sat = mx === 0 ? 0 : (mx - mn) / mx;
      const val = mx / 255;
      if (sat < 0.22 || val < 0.18 || (val > 0.97 && sat < 0.45)) continue;
      rSum += r;
      gSum += g;
      bSum += b;
      count += 1;
      if (sat > bestSat) {
        bestSat = sat;
        best = [r, g, b];
      }
    }
    if (count === 0) return extractSeedAccent(seed, theme);
    const avg: [number, number, number] = [
      Math.round((rSum / count) * 0.45 + best[0] * 0.55),
      Math.round((gSum / count) * 0.45 + best[1] * 0.55),
      Math.round((bSum / count) * 0.45 + best[2] * 0.55),
    ];

    // Blend 22% toward brand violet (#BB86FC or #6750A4) & clamp contrast
    const isLight = theme === "light";
    const brand: [number, number, number] = isLight ? [103, 80, 164] : [187, 134, 252];
    const mixed: [number, number, number] = [
      Math.round(avg[0] * 0.78 + brand[0] * 0.22),
      Math.round(avg[1] * 0.78 + brand[1] * 0.22),
      Math.round(avg[2] * 0.78 + brand[2] * 0.22),
    ];
    let lum = luminance(mixed);
    let tamed = mixed;
    if (isLight && lum > 0.42) {
      const k = Math.min(0.65, (lum - 0.42) * 1.15);
      tamed = [
        Math.round(mixed[0] * (1 - k)),
        Math.round(mixed[1] * (1 - k)),
        Math.round(mixed[2] * (1 - k)),
      ];
    } else if (!isLight && lum < 0.48) {
      const k = Math.min(0.65, (0.48 - lum) * 1.15);
      tamed = [
        Math.round(mixed[0] + (255 - mixed[0]) * k),
        Math.round(mixed[1] + (255 - mixed[1]) * k),
        Math.round(mixed[2] + (255 - mixed[2]) * k),
      ];
    }
    lum = luminance(tamed);
    const container: [number, number, number] = isLight
      ? [
          Math.round(255 * 0.78 + tamed[0] * 0.22),
          Math.round(255 * 0.78 + tamed[1] * 0.22),
          Math.round(255 * 0.78 + tamed[2] * 0.22),
        ]
      : [
          Math.round(tamed[0] * 0.34),
          Math.round(tamed[1] * 0.34),
          Math.round(tamed[2] * 0.34),
        ];

    return {
      accent: toHex(tamed),
      onAccent: lum > 0.52 ? "#000000" : "#ffffff",
      container: toHex(container),
      onContainer: isLight ? "#1a1714" : "#f5ecff",
    };
  } catch {
    return extractSeedAccent(seed, theme);
  }
}
