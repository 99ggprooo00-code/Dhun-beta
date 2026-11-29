import React, { useEffect, useState } from "react";
import { useApp } from "../context/AppContext";
import { artworkUrlList } from "../utils/artworkUrls";

/**
 * App-wide NowPlayingBackdrop matching NowPlayingBackdrop.kt / NowPlayingBackdropPolicy:
 * - Renders blurred low-res (544px) artwork behind Home, Search, Library, Browse, Settings, About.
 * - Single vertical tonal veil whose opacity smoothly adapts to backdropBrightnessPercent.
 * - Subtle living breath while playing (pauses automatically when paused / reduced motion).
 * - Sets data-dhun-backdrop="active" so the default body::before gradient yields cleanly.
 */
export const NowPlayingBackdrop: React.FC = () => {
  const { currentTrack, playbackStatus, library, resolvedTheme } = useApp();
  const [loadedUrl, setLoadedUrl] = useState<string>("");

  const rawUrl = currentTrack?.imageSmall || currentTrack?.image || "";
  const coverUrl = rawUrl ? artworkUrlList(rawUrl) : "";
  const isPlaying = playbackStatus === "playing";

  useEffect(() => {
    if (!coverUrl) {
      setLoadedUrl("");
      return;
    }
    let cancelled = false;
    const img = new Image();
    img.referrerPolicy = "no-referrer";
    img.onload = () => {
      if (!cancelled) setLoadedUrl(coverUrl);
    };
    img.onerror = () => {
      if (!cancelled) setLoadedUrl("");
    };
    img.src = coverUrl;
    return () => {
      cancelled = true;
    };
  }, [coverUrl]);

  const active = Boolean(coverUrl && loadedUrl === coverUrl);

  useEffect(() => {
    if (active) {
      document.documentElement.dataset.dhunBackdrop = "active";
    } else {
      delete document.documentElement.dataset.dhunBackdrop;
    }
    return () => {
      delete document.documentElement.dataset.dhunBackdrop;
    };
  }, [active]);

  if (!coverUrl) return null;

  const blurPx = Math.round((library.settings.backdropBlurPercent / 100) * 56);
  const brightDelta = ((55 - library.settings.backdropBrightnessPercent) / 100) * 0.3;
  const isLight = resolvedTheme === "light";

  const clampAlpha = (base: number) => Math.max(0.28, Math.min(0.92, base + brightDelta)).toFixed(2);
  const veilBase = resolvedTheme === "black" ? "0, 0, 0" : isLight ? "246, 244, 241" : "22, 22, 26";

  const s0 = clampAlpha(isLight ? 0.72 : 0.74);
  const s1 = clampAlpha(isLight ? 0.51 : 0.52);
  const s2 = clampAlpha(isLight ? 0.54 : 0.56);
  const s3 = clampAlpha(isLight ? 0.64 : 0.66);

  return (
    <div
      aria-hidden="true"
      data-playing={isPlaying ? "true" : "false"}
      className={`fixed inset-0 -z-10 pointer-events-none overflow-hidden transition-opacity duration-500 ${
        active ? "opacity-100" : "opacity-0"
      }`}
    >
      <img
        src={coverUrl}
        alt=""
        referrerPolicy="no-referrer"
        className="dhun-canvas-drift-a w-full h-full object-cover scale-125 transition-all duration-700"
        style={{
          filter: `blur(${blurPx}px) saturate(145%)`,
          transformOrigin: "center",
        }}
      />
      <div
        className="absolute inset-0"
        style={{
          background: `linear-gradient(180deg, rgba(${veilBase}, ${s0}) 0%, rgba(${veilBase}, ${s1}) 36%, rgba(${veilBase}, ${s2}) 68%, rgba(${veilBase}, ${s3}) 100%)`,
        }}
      />
    </div>
  );
};
