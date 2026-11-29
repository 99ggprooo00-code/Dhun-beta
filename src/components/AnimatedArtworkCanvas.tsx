import React, { useEffect, useMemo, useRef, useState } from "react";

interface AnimatedArtworkCanvasProps {
  artworkUrl: string;
  trackKey: string;
  isPlaying: boolean;
  blurPercent: number;
  brightnessPercent: number;
  resolvedTheme: "dark" | "black" | "light";
}

type RgbTuple = [number, number, number];

function seededPalette(seedInput: string): [RgbTuple, RgbTuple, RgbTuple] {
  let hash = 2166136261;
  for (let i = 0; i < seedInput.length; i += 1) {
    hash ^= seedInput.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  const h1 = Math.abs(hash) % 360;
  const h2 = (h1 + 48) % 360;
  const h3 = (h1 + 205) % 360;

  const hslToRgb = (h: number, s: number, l: number): RgbTuple => {
    const c = (1 - Math.abs(2 * l - 1)) * s;
    const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
    const m = l - c / 2;
    let r = 0;
    let g = 0;
    let b = 0;
    if (h < 60) {
      r = c;
      g = x;
    } else if (h < 120) {
      r = x;
      g = c;
    } else if (h < 180) {
      g = c;
      b = x;
    } else if (h < 240) {
      g = x;
      b = c;
    } else if (h < 300) {
      r = x;
      b = c;
    } else {
      r = c;
      b = x;
    }
    return [
      Math.round((r + m) * 255),
      Math.round((g + m) * 255),
      Math.round((b + m) * 255),
    ];
  };

  return [
    hslToRgb(h1, 0.72, 0.48),
    hslToRgb(h2, 0.68, 0.42),
    hslToRgb(h3, 0.62, 0.38),
  ];
}

function sampleDominantColors(
  img: HTMLImageElement,
  fallback: [RgbTuple, RgbTuple, RgbTuple],
): [RgbTuple, RgbTuple, RgbTuple] {
  try {
    const canvas = document.createElement("canvas");
    canvas.width = 16;
    canvas.height = 16;
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    if (!ctx) return fallback;
    ctx.drawImage(img, 0, 0, 16, 16);
    const data = ctx.getImageData(0, 0, 16, 16).data;

    const pickRegion = (x0: number, y0: number, x1: number, y1: number): RgbTuple => {
      let r = 0;
      let g = 0;
      let b = 0;
      let weightSum = 0;
      for (let y = y0; y < y1; y += 1) {
        for (let x = x0; x < x1; x += 1) {
          const i = (y * 16 + x) * 4;
          const pr = data[i];
          const pg = data[i + 1];
          const pb = data[i + 2];
          const max = Math.max(pr, pg, pb);
          const min = Math.min(pr, pg, pb);
          const sat = max === 0 ? 0 : (max - min) / max;
          const luma = (pr * 0.299 + pg * 0.587 + pb * 0.114) / 255;
          const w = 0.25 + sat * 1.6 + (luma > 0.12 && luma < 0.88 ? 0.5 : 0);
          r += pr * w;
          g += pg * w;
          b += pb * w;
          weightSum += w;
        }
      }
      if (weightSum <= 0) return fallback[0];
      return [
        Math.round(r / weightSum),
        Math.round(g / weightSum),
        Math.round(b / weightSum),
      ];
    };

    return [
      pickRegion(0, 0, 10, 10),
      pickRegion(6, 2, 16, 12),
      pickRegion(2, 6, 14, 16),
    ];
  } catch {
    return fallback;
  }
}

/**
 * Apple Music-style fluid animated canvas backdrop:
 * - Renders blurred, slowly drifting cover artwork + harmonic color-mesh orbs inside
 *   a compact low-resolution HTML5 <canvas> (CSS-upscaled smoothly) so software/mobile
 *   compositors stay fast without giant DOM CSS blur layers.
 * - Pauses cleanly when playback pauses and respects prefers-reduced-motion.
 */
export const AnimatedArtworkCanvas: React.FC<AnimatedArtworkCanvasProps> = ({
  artworkUrl,
  trackKey,
  isPlaying,
  blurPercent,
  brightnessPercent,
  resolvedTheme,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const loadedImgRef = useRef<HTMLImageElement | null>(null);
  const [imageVersion, setImageVersion] = useState(0);
  const fallbackPalette = useMemo(
    () => seededPalette(trackKey || artworkUrl),
    [trackKey, artworkUrl],
  );
  const [palette, setPalette] = useState<[RgbTuple, RgbTuple, RgbTuple]>(fallbackPalette);

  useEffect(() => {
    setPalette(fallbackPalette);
    loadedImgRef.current = null;
    if (!artworkUrl) {
      setImageVersion((v) => v + 1);
      return;
    }

    let cancelled = false;
    // Load plain image right away so canvas renders blurred artwork without waiting for CORS failure fallback
    const plainImg = new Image();
    plainImg.referrerPolicy = "no-referrer";
    plainImg.onload = () => {
      if (cancelled) return;
      if (!loadedImgRef.current) {
        loadedImgRef.current = plainImg;
        setImageVersion((v) => v + 1);
      }
    };
    plainImg.src = artworkUrl;

    // Sample true dominant pixel colors via CORS in parallel if host allows ACAO
    const corsImg = new Image();
    corsImg.crossOrigin = "anonymous";
    corsImg.referrerPolicy = "no-referrer";
    corsImg.onload = () => {
      if (cancelled) return;
      loadedImgRef.current = corsImg;
      setPalette(sampleDominantColors(corsImg, fallbackPalette));
      setImageVersion((v) => v + 1);
    };
    corsImg.src = artworkUrl;

    return () => {
      cancelled = true;
    };
  }, [artworkUrl, fallbackPalette]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const reduceMotion =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    const blurPx = Math.max(8, Math.min(26, Math.round(8 + (blurPercent / 100) * 18)));
    const bright = Math.max(0.58, Math.min(1.18, (brightnessPercent / 100) * 1.25));

    let w = 240;
    let h = 150;
    let rafId = 0;
    let t = 0;
    let lastPerf = performance.now();
    let lastDrawMs = 0;

    const draw = (now: number) => {
      if (!document.hidden && (lastDrawMs === 0 || now - lastDrawMs >= 45)) {
        const dt = Math.min(0.08, (now - lastPerf) / 1000);
        lastPerf = now;
        lastDrawMs = now;
        if (isPlaying && !reduceMotion) {
          t += dt * 0.35;
        }

        ctx.clearRect(0, 0, w, h);

        // 1. Paint blurred, smoothly drifting cover artwork onto the compact canvas
        const img = loadedImgRef.current;
        if (img && img.complete && img.naturalWidth > 0) {
          ctx.save();
          if ("filter" in ctx) {
            ctx.filter = `blur(${blurPx}px) saturate(160%) brightness(${bright.toFixed(2)})`;
          }
          const coverSize = Math.max(w, h) * 1.42;
          const dx = Math.sin(t * 0.7) * w * 0.06;
          const dy = Math.cos(t * 0.55) * h * 0.06;
          ctx.translate(w / 2 + dx, h / 2 + dy);
          ctx.rotate(Math.sin(t * 0.4) * 0.07);
          ctx.globalAlpha = resolvedTheme === "light" ? 0.82 : 0.94;
          ctx.drawImage(img, -coverSize / 2, -coverSize / 2, coverSize, coverSize);
          ctx.restore();
        }

        // 2. Layer subtle harmonic color-mesh orbs for Apple Music fluid luminosity
        const isLight = resolvedTheme === "light";
        const baseAlpha = img
          ? isLight
            ? 0.22
            : 0.34
          : isLight
            ? 0.36
            : resolvedTheme === "black"
              ? 0.58
              : 0.68;

        const orbConfigs = [
          {
            rgb: palette[0],
            cx: w * (0.28 + Math.sin(t * 0.9) * 0.16),
            cy: h * (0.3 + Math.cos(t * 0.7) * 0.16),
            r: Math.max(w, h) * 0.62,
          },
          {
            rgb: palette[1],
            cx: w * (0.74 + Math.cos(t * 0.8 + 1.4) * 0.17),
            cy: h * (0.36 + Math.sin(t * 0.65 + 0.8) * 0.18),
            r: Math.max(w, h) * 0.58,
          },
          {
            rgb: palette[2],
            cx: w * (0.5 + Math.sin(t * 0.6 + 2.6) * 0.2),
            cy: h * (0.74 + Math.cos(t * 0.75 + 2.1) * 0.14),
            r: Math.max(w, h) * 0.64,
          },
        ];

        ctx.globalCompositeOperation = isLight ? "source-over" : "screen";
        for (const orb of orbConfigs) {
          const grad = ctx.createRadialGradient(orb.cx, orb.cy, 0, orb.cx, orb.cy, orb.r);
          grad.addColorStop(
            0,
            `rgba(${orb.rgb[0]}, ${orb.rgb[1]}, ${orb.rgb[2]}, ${baseAlpha.toFixed(2)})`,
          );
          grad.addColorStop(
            0.55,
            `rgba(${orb.rgb[0]}, ${orb.rgb[1]}, ${orb.rgb[2]}, ${(baseAlpha * 0.42).toFixed(2)})`,
          );
          grad.addColorStop(1, "rgba(0, 0, 0, 0)");
          ctx.fillStyle = grad;
          ctx.fillRect(0, 0, w, h);
        }
        ctx.globalCompositeOperation = "source-over";
      }

      if (isPlaying && !reduceMotion) {
        rafId = window.requestAnimationFrame(draw);
      } else {
        rafId = 0;
      }
    };

    const syncSize = () => {
      const rect = canvas.getBoundingClientRect();
      const aspect = rect.width > 0 && rect.height > 0 ? rect.width / rect.height : 16 / 10;
      const nextW = aspect >= 1 ? 260 : Math.max(140, Math.round(220 * aspect));
      const nextH = Math.max(140, Math.round(nextW / Math.max(0.4, aspect)));
      if (canvas.width !== nextW || canvas.height !== nextH) {
        w = nextW;
        h = nextH;
        canvas.width = w;
        canvas.height = h;
        lastDrawMs = 0;
        if (!rafId) {
          rafId = window.requestAnimationFrame(draw);
        }
      }
    };

    syncSize();
    const ro = new ResizeObserver(syncSize);
    ro.observe(canvas);
    if (!rafId) {
      rafId = window.requestAnimationFrame(draw);
    }

    return () => {
      ro.disconnect();
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, [palette, isPlaying, resolvedTheme, blurPercent, brightnessPercent, imageVersion]);

  return (
    <div
      aria-hidden="true"
      data-testid="fullplayer-animated-canvas"
      data-playing={isPlaying ? "true" : "false"}
      className="dhun-animated-canvas absolute inset-0 overflow-hidden pointer-events-none"
    >
      <canvas
        ref={canvasRef}
        className="w-full h-full block scale-[1.16] transition-opacity duration-500"
      />
    </div>
  );
};
