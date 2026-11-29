import React, { useEffect, useRef } from "react";
import type { VisualizerSensitivity } from "../types/dhun";

interface AudioVisualizerCanvasProps {
  analyser: AnalyserNode | null;
  isPlaying: boolean;
  themeKey: string;
  sensitivity?: VisualizerSensitivity;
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
 * Supports Relaxed and Reactive animation sensitivity presets.
 */
export const AudioVisualizerCanvas: React.FC<AudioVisualizerCanvasProps> = ({
  analyser,
  isPlaying,
  themeKey,
  sensitivity = "reactive",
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

    const isRelaxed = sensitivity === "relaxed";
    const binLerp = isRelaxed ? 0.11 : 0.36;
    const fallbackLerp = isRelaxed ? 0.06 : 0.16;
    const energyLerp = isRelaxed ? 0.08 : 0.22;
    const phaseBaseSpeed = isRelaxed ? 0.01 : 0.024;
    const phaseEnergySpeed = isRelaxed ? 0.012 : 0.032;
    const ampScale = isRelaxed ? 0.72 : 1.15;

    let width = 0;
    let height = 0;
    let dpr = 1;

    const syncSize = () => {
      const rect = canvas.getBoundingClientRect();
      dpr = Math.min(window.devicePixelRatio || 1, 1.5);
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
    let lastDrawMs = 0;
    const frameInterval = isRelaxed ? 48 : 38;

    const drawFrame = (now = performance.now()) => {
      if (lastDrawMs !== 0 && now - lastDrawMs < frameInterval) {
        if (!reduceMotion && isPlaying) {
          rafId = window.requestAnimationFrame(drawFrame);
        }
        return;
      }
      if (document.hidden) {
        if (!reduceMotion && isPlaying) {
          rafId = window.requestAnimationFrame(drawFrame);
        }
        return;
      }
      lastDrawMs = now;
      ctx.clearRect(0, 0, width, height);
      const bins = smoothBinsRef.current;
      const barCount = bins.length;

      let bassSum = 0;
      let totalSum = 0;
      let hasAnalyserActivity = false;

      if (analyser && isPlaying) {
        analyser.getByteFrequencyData(freqData);
        analyser.getByteTimeDomainData(timeData);

        let rawSum = 0;
        for (let i = 0; i < barCount; i += 1) {
          const srcIdx = Math.min(freqLen - 1, Math.floor((i / barCount) * (freqLen * 0.65)));
          rawSum += freqData[srcIdx];
        }
        hasAnalyserActivity = rawSum > 8;

        if (hasAnalyserActivity) {
          for (let i = 0; i < barCount; i += 1) {
            const srcIdx = Math.min(freqLen - 1, Math.floor((i / barCount) * (freqLen * 0.65)));
            const target = Math.min(1, (freqData[srcIdx] / 255) * ampScale);
            bins[i] += (target - bins[i]) * binLerp;
            if (i < 10) bassSum += bins[i];
            totalSum += bins[i];
          }
        }
      }

      const hasLiveSignal = Boolean(isPlaying);
      if (isPlaying && !hasAnalyserActivity) {
        const pulsePhase = phase * (isRelaxed ? 0.55 : 0.9);
        for (let i = 0; i < barCount; i += 1) {
          const norm = i / barCount;
          const waveA = Math.sin(norm * Math.PI * 3 + pulsePhase);
          const waveB = Math.cos(norm * Math.PI * 5 - pulsePhase * 1.3);
          const target = Math.max(0.06, Math.min(0.6, (0.18 + waveA * 0.14 + waveB * 0.08) * ampScale));
          bins[i] += (target - bins[i]) * fallbackLerp;
          if (i < 10) bassSum += bins[i];
          totalSum += bins[i];
        }
      } else if (!isPlaying) {
        for (let i = 0; i < barCount; i += 1) {
          bins[i] *= 0.88;
          totalSum += bins[i];
        }
      }

      const targetEnergy = hasLiveSignal ? Math.min(1, bassSum / 7.2) : 0;
      smoothEnergyRef.current += (targetEnergy - smoothEnergyRef.current) * energyLerp;
      const energy = smoothEnergyRef.current;
      const avgLevel = totalSum / barCount;

      const [r, g, b] = accentRgb;

      // 1. Ambient radial energy halo behind the hero artwork synced to bass frequencies
      if (energy > 0.004 || avgLevel > 0.004) {
        const cx = width * (width >= 900 ? 0.36 : 0.5);
        const cy = height * 0.46;
        const radius = Math.max(width, height) * (0.44 + energy * 0.16);
        const halo = ctx.createRadialGradient(cx, cy, radius * 0.04, cx, cy, radius);
        halo.addColorStop(0, `rgba(${r}, ${g}, ${b}, ${(0.08 + energy * 0.14).toFixed(3)})`);
        halo.addColorStop(0.55, `rgba(${r}, ${g}, ${b}, ${(0.03 + energy * 0.06).toFixed(3)})`);
        halo.addColorStop(1, "rgba(0, 0, 0, 0)");
        ctx.fillStyle = halo;
        ctx.fillRect(0, 0, width, height);
      }

      // 2. Silky dual harmonic waveform ribbons drifting gently behind the scrim
      if (!reduceMotion && (hasLiveSignal || avgLevel > 0.008)) {
        phase += phaseBaseSpeed + energy * phaseEnergySpeed;
        const wavePoints = 64;
        const baseLineY = height * 0.78;
        const maxAmp = Math.min(height * 0.08, 56) * (0.22 + energy * 0.85) * ampScale;

        for (let layer = 0; layer < 2; layer += 1) {
          ctx.beginPath();
          const layerAlpha = layer === 0 ? 0.14 + energy * 0.12 : 0.07 + energy * 0.08;
          ctx.strokeStyle = `rgba(${r}, ${g}, ${b}, ${layerAlpha.toFixed(3)})`;
          ctx.lineWidth = layer === 0 ? 1.5 : 1;

          for (let i = 0; i <= wavePoints; i += 1) {
            const t = i / wavePoints;
            const x = t * width;
            const windowEdge = Math.pow(Math.sin(t * Math.PI), 1.35);
            const tdIdx = Math.min(freqLen - 1, Math.floor(t * (freqLen - 1)));
            const tdNorm = hasAnalyserActivity ? (timeData[tdIdx] - 128) / 128 : 0;
            const binNorm = bins[Math.min(barCount - 1, Math.floor(t * (barCount - 1)))];
            const ripple =
              Math.sin(t * Math.PI * (2.5 + layer * 1.1) + phase * (layer === 0 ? 1 : -0.75)) *
              (0.32 + binNorm * 0.68);
            const y = baseLineY + (tdNorm * 0.45 + ripple * 0.65) * maxAmp * windowEdge;
            if (i === 0) ctx.moveTo(x, y);
            else ctx.lineTo(x, y);
          }
          ctx.stroke();
        }
      }

      // 3. Soft continuous horizon spectrum silhouette along the bottom edge
      if (hasLiveSignal || avgLevel > 0.006) {
        const maxBloomH = Math.min(height * 0.11, 84);
        ctx.beginPath();
        ctx.moveTo(0, height);
        for (let i = 0; i < barCount; i += 1) {
          const t = (i + 0.5) / barCount;
          const edgeFade = Math.sin(t * Math.PI);
          const amp = Math.max(0.015, bins[i]) * edgeFade;
          const x = t * width;
          const y = height - amp * maxBloomH;
          ctx.lineTo(x, y);
        }
        ctx.lineTo(width, height);
        ctx.closePath();

        const bloomGrad = ctx.createLinearGradient(0, height - maxBloomH, 0, height);
        bloomGrad.addColorStop(0, `rgba(${r}, ${g}, ${b}, ${(0.1 + energy * 0.12).toFixed(3)})`);
        bloomGrad.addColorStop(1, `rgba(${r}, ${g}, ${b}, 0.01)`);
        ctx.fillStyle = bloomGrad;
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
  }, [analyser, isPlaying, themeKey, sensitivity]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      data-testid="fullplayer-audio-visualizer"
      className="absolute inset-0 w-full h-full pointer-events-none"
    />
  );
};

interface ReactiveSpectrumBarsProps {
  analyser: AnalyserNode | null;
  isPlaying: boolean;
  sensitivity?: VisualizerSensitivity;
  barCount?: number;
  className?: string;
}

/**
 * Compact live spectrum equalizer bars driven directly by the Web Audio AnalyserNode
 * (with smooth rhythm fallback when FFT capture is unavailable), adapting speed to
 * Relaxed vs Reactive sensitivity.
 */
export const ReactiveSpectrumBars: React.FC<ReactiveSpectrumBarsProps> = ({
  analyser,
  isPlaying,
  sensitivity = "reactive",
  barCount = 6,
  className = "",
}) => {
  const barsRef = useRef<Array<HTMLSpanElement | null>>([]);
  const smoothRef = useRef<Float32Array>(new Float32Array(barCount));

  useEffect(() => {
    const reduceMotion =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const isRelaxed = sensitivity === "relaxed";
    const lerp = isRelaxed ? 0.12 : 0.4;
    const phaseStep = isRelaxed ? 0.055 : 0.14;
    const freqLen = analyser ? analyser.frequencyBinCount : 64;
    const freqData = new Uint8Array(freqLen);

    let phase = 0;
    let rafId = 0;
    let lastTickMs = 0;
    const restHeights = [0.34, 0.64, 0.46, 0.8, 0.4, 0.56];

    const tick = (now = performance.now()) => {
      if (lastTickMs !== 0 && now - lastTickMs < 40) {
        if (!reduceMotion && isPlaying) {
          rafId = window.requestAnimationFrame(tick);
        }
        return;
      }
      lastTickMs = now;

      let hasFft = false;
      if (analyser && isPlaying) {
        analyser.getByteFrequencyData(freqData);
        let sum = 0;
        for (let i = 0; i < Math.min(24, freqLen); i += 1) sum += freqData[i];
        hasFft = sum > 10;
      }

      phase += phaseStep;
      let maxDelta = 0;
      for (let i = 0; i < barCount; i += 1) {
        let target = restHeights[i % restHeights.length];
        if (!isPlaying) {
          target = restHeights[i % restHeights.length];
        } else if (hasFft) {
          const idx = Math.min(freqLen - 1, Math.floor((i / barCount) * (freqLen * 0.45)));
          target = Math.max(0.24, Math.min(1, freqData[idx] / 220));
        } else {
          const wave = Math.sin(phase + i * 0.9) * 0.35 + Math.cos(phase * 0.6 - i * 1.1) * 0.2;
          target = Math.max(0.24, Math.min(0.95, 0.56 + wave));
        }
        const next = smoothRef.current[i] + (target - smoothRef.current[i]) * lerp;
        maxDelta = Math.max(maxDelta, Math.abs(target - next));
        smoothRef.current[i] = next;
        const el = barsRef.current[i];
        if (el) {
          el.style.transform = `scaleY(${next.toFixed(3)})`;
        }
      }

      if (!reduceMotion && (isPlaying || maxDelta > 0.02)) {
        rafId = window.requestAnimationFrame(tick);
      } else {
        rafId = 0;
      }
    };

    tick();
    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, [analyser, isPlaying, sensitivity, barCount]);

  return (
    <span
      aria-hidden="true"
      data-testid="reactive-spectrum-bars"
      data-sensitivity={sensitivity}
      className={`inline-flex items-end gap-[2.5px] h-3.5 ${className}`}
    >
      {Array.from({ length: barCount }).map((_, idx) => (
        <span
          key={idx}
          ref={(el) => {
            barsRef.current[idx] = el;
          }}
          className="w-[2.5px] h-full rounded-full bg-[var(--dhun-accent)] origin-bottom transition-opacity duration-200"
          style={{ opacity: isPlaying ? 0.95 : 0.45 }}
        />
      ))}
    </span>
  );
};
