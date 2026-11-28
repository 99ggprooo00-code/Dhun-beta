/**
 * Frontend counterpart of ArtworkUrls.kt — size-tiered artwork URLs for list cards (544px)
 * and FullPlayer sharp hero stage (1024px), supporting lh3.googleusercontent.com & ytimg.com.
 */

export const ARTWORK_LIST_PX = 544;
export const ARTWORK_NOW_PLAYING_PX = 1024;

function clampPx(targetPx: number): number {
  if (!Number.isFinite(targetPx)) return ARTWORK_LIST_PX;
  return Math.max(64, Math.min(2048, Math.round(targetPx)));
}

export function upgradeArtworkUrl(rawUrl: string | undefined | null, targetPx = ARTWORK_LIST_PX): string {
  const trimmed = (rawUrl ?? "").trim();
  if (!trimmed) return "";

  const px = clampPx(targetPx);

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return trimmed;
  }

  const host = parsed.hostname.toLowerCase();
  if (
    host.endsWith(".googleusercontent.com") ||
    host === "googleusercontent.com" ||
    host.endsWith(".ggpht.com")
  ) {
    // Strip existing trailing =w...-h... or =s... sizing directive and replace cleanly
    const cleanPath = parsed.pathname.replace(/=(?:w\d+-h\d+|s\d+)[^/]*$/, "");
    parsed.pathname = `${cleanPath}=w${px}-h${px}-l90-rj`;
    return parsed.toString();
  }

  if (host === "i.ytimg.com" || host === "i9.ytimg.com") {
    if (px >= 900 && /\/(?:mqdefault|hqdefault|sddefault)\.jpg$/i.test(parsed.pathname)) {
      return trimmed.replace(/\/(?:mqdefault|hqdefault|sddefault)\.jpg$/i, "/sddefault.jpg");
    }
    return trimmed;
  }

  return trimmed;
}

export function artworkUrlList(rawUrl: string | undefined | null): string {
  return upgradeArtworkUrl(rawUrl, ARTWORK_LIST_PX);
}

export function artworkUrlNowPlaying(rawUrl: string | undefined | null): string {
  return upgradeArtworkUrl(rawUrl, ARTWORK_NOW_PLAYING_PX);
}
