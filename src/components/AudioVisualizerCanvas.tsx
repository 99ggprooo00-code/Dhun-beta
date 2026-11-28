import React, { useEffect, useRef } from "react";

interface AudioVisualizerCanvasProps {
  analyser: AnalyserNode | null;
  isPlaying: boolean;
  themeKey: string;
}

function parseColorRgb(raw: string): [number, number, number] {
  const s = raw.trim();
  if (s.startsWith("#")) {
    const hex = s.slice(1);
    const full =
      hex.length === 3
        ? hex
            .split("")
            .map((c) => c + c)
            .join("")
        : hex.slice(0, 6);
    const n = Number.parseInt(full, 16);
    if (Number.isFinite(n)) {
      return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
    }
  }
  const m = /rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/i.exec(s);
  if (m) {
    return [Number(m[1]), Number(m[2]), Number(m[3])];
  }
  return [187, 134, 252];
}

/**
 * Web Audio API Canvas Visualizer rendered in FullPlayer's background layer.
 * Reads real-time frequency bins & time-domain waveform from the shared AnalyserNode
 * and paints a subtle glassmorphism-matched halo + harmonic ribbons + edge spectrum.
 */
export const AudioVisualizerCanvas: React.FC<AudioVisualizerCanvasProps> = ({
  analyser,
  isPlaying,
  themeKey,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const smoothBinsRef = useRef<Float32Array>(new Float32Array(56));
  const smoothEnergyRef = useRef<number>(0);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const reduceMotion =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    let width = 0;
    let height = 0;
    let dpr = 1;

    const syncSize = () => {
      const rect = canvas.getBoundingClientRect();
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = Math.max(1, Math.floor(rect.width));
      height = Math.max(1, Math.floor(rect.height));
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    syncSize();

    const ro = new ResizeObserver(syncSize);
    ro.observe(canvas);

    const freqLen = analyser ? analyser.frequencyBinCount : 128;
    const freqData = new Uint8Array(freqLen);
    const timeData = new Uint8Array(freqLen);

    let accentRgb: [number, number, number] = [187, 134, 252];
    const refreshAccent = () => {
      const computed = getComputedStyle(document.documentElement)
        .getPropertyValue("--dhun-accent")
        .trim();
      accentRgb = parseColorRgb(computed);
    };
    refreshAccent();

    let rafId = 0;
    let phase = 0;

    const drawFrame = () => {
      ctx.clearRect(0, 0, width, height);
      const bins = smoothBinsRef.current;
      const barCount = bins.length;

      let bassSum = 0;
      let totalSum = 0;
      const hasLiveSignal = Boolean(analyser && isPlaying);

      if (hasLiveSignal && analyser) {
        analyser.getByteFrequencyData(freqData);
        analyser.getByteTimeDomainData(timeData);

        for (let i = 0; i < barCount; i += 1) {
          // Focus musically active bins (lower ~65% of spectrum)
          const srcIdx = Math.min(freqLen - 1, Math.floor((i / barCount) * (freqLen * 0.65)));
          const target = freqData[srcIdx] / 255;
          bins[i] += (target - bins[i]) * 0.28;
          if (i < 10) bassSum += bins[i];
          totalSum += bins[i];
        }
      } else {
        for (let i = 0; i < barCount; i += 1) {
          bins[i] *= 0.88;
          totalSum += bins[i];
        }
      }

      const targetEnergy = hasLiveSignal ? Math.min(1, bassSum / 7.2) : 0;
      smoothEnergyRef.current += (targetEnergy - smoothEnergyRef.current) * 0.14;
      const energy = smoothEnergyRef.current;
      const avgLevel = totalSum / barCount;

      const [r, g, b] = accentRgb;

      // 1. Subtle ambient radial energy halo synced to sub-bass/bass frequencies
      if (energy > 0.005 || avgLevel > 0.005) {
        const cx = width * 0.5;
        const cy = height * 0.44;
        const radius = Math.max(width, height) * (0.42 + energy * 0.18);
        const halo = ctx.createRadialGradient(cx, cy, radius * 0.05, cx, cy, radius);
        halo.addColorStop(0, `rgba(${r}, ${g}, ${b}, ${(0.12 + energy * 0.18).toFixed(3)})`);
        halo.addColorStop(0.55, `rgba(${r}, ${g}, ${b}, ${(0.05 + energy * 0.08).toFixed(3)})`);
        halo.addColorStop(1, "rgba(0, 0, 0, 0)");
        ctx.fillStyle = halo;
        ctx.fillRect(0, 0, width, height);
      }

      // 2. Smooth harmonic waveform ribbon across the mid-lower backdrop
      if (!reduceMotion && (hasLiveSignal || avgLevel > 0.01)) {
        phase += 0.025 + energy * 0.03;
        const wavePoints = 48;
        const baseLineY = height * 0.72;
        const maxAmp = Math.min(height * 0.11, 78) * (0.25 + energy * 0.95);

        for (let layer = 0; layer < 2; layer += 1) {
          ctx.beginPath();
          const layerAlpha = layer === 0 ? 0.22 + energy * 0.16 : 0.13 + energy * 0.1;
          ctx.strokeStyle = `rgba(${r}, ${g}, ${b}, ${layerAlpha.toFixed(3)})`;
          ctx.lineWidth = layer === 0 ? 2 : 1.25;

          for (let i = 0; i <= wavePoints; i += 1) {
            const t = i / wavePoints;
            const x = t * width;
            const windowEdge = Math.sin(t * Math.PI);
            const tdIdx = Math.min(freqLen - 1, Math.floor(t * (freqLen - 1)));
            const tdNorm = hasLiveSignal ? (timeData[tdIdx] - 128) / 128 : 0;
            const binNorm = bins[Math.min(barCount - 1, Math.floor(t * (barCount - 1)))];
            const ripple =
              Math.sin(t * Math.PI * (3 + layer) + phase * (layer === 0 ? 1 : -0.8)) *
              (0.35 + binNorm * 0.65);
            const y = baseLineY + (tdNorm * 0.55 + ripple * 0.65) * maxAmp * windowEdge;
            if (i === 0) ctx.moveTo(x, y);
            else ctx.lineTo(x, y);
          }
          ctx.stroke();
        }
      }

      // 3. Soft glassmorphic bottom frequency spectrum bars
      const slotW = width / barCount;
      const barW = Math.max(2, Math.min(8, slotW * 0.46));
      const maxBarH = Math.min(height * 0.18, 130);

      for (let i = 0; i < barCount; i += 1) {
        const edgeFade = Math.sin(((i + 0.5) / barCount) * Math.PI);
        const amp = Math.max(0.02, bins[i]) * edgeFade;
        const barH = Math.max(2, amp * maxBarH);
        const x = i * slotW + (slotW - barW) * 0.5;
        const y = height - barH - 6;

        const alpha = (0.1 + bins[i] * 0.34) * (0.45 + 0.55 * edgeFade);
        const grad = ctx.createLinearGradient(x, y, x, height);
        grad.addColorStop(0, `rgba(${r}, ${g}, ${b}, ${alpha.toFixed(3)})`);
        grad.addColorStop(1, `rgba(${r}, ${g}, ${b}, 0.02)`);

        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.roundRect(x, y, barW, barH, barW / 2);
        ctx.fill();
      }

      if (!reduceMotion && (isPlaying || avgLevel > 0.008 || energy > 0.008)) {
        rafId = window.requestAnimationFrame(drawFrame);
      } else {
        rafId = 0;
      }
    };

    drawFrame();

    return () => {
      ro.disconnect();
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, [analyser, isPlaying, themeKey]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      data-testid="fullplayer-audio-visualizer"
      className="absolute inset-0 w-full h-full pointer-events-none"
    />
  );
};
