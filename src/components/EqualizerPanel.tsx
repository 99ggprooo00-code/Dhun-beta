import React from "react";
import { RotateCcw, Sliders } from "lucide-react";
import { useApp } from "../context/AppContext";
import { EQUALIZER_BANDS, EQUALIZER_MAX_DB, EQUALIZER_MIN_DB, EQUALIZER_PRESETS } from "../utils/equalizer";

export const EqualizerPanel: React.FC = () => {
  const {
    equalizer,
    eqCorsNote,
    setEqualizerEnabled,
    setEqualizerPreset,
    setEqualizerBand,
    setEqualizerPreamp,
  } = useApp();

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <Sliders className="w-5 h-5 text-[var(--dhun-accent)]" />
          <div>
            <h3 className="text-base font-semibold text-[var(--dhun-text)]">10-band Equalizer</h3>
            <p className="text-xs text-[var(--dhun-text-secondary)]">
              VLC 10-band frequencies (60 Hz – 16 kHz, -20 dB to +20 dB)
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setEqualizerPreset("flat")}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border border-[var(--dhun-border-strong)] text-xs font-semibold hover:bg-[var(--dhun-overlay-hover)]"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Reset
          </button>
          <button
            type="button"
            role="switch"
            aria-checked={equalizer.enabled}
            onClick={() => setEqualizerEnabled(!equalizer.enabled)}
            className={`px-4 py-1.5 rounded-full text-xs font-semibold transition-colors ${
              equalizer.enabled
                ? "bg-[var(--dhun-accent)] text-[var(--dhun-on-accent)]"
                : "bg-[var(--dhun-surface-variant)] text-[var(--dhun-text-secondary)]"
            }`}
          >
            {equalizer.enabled ? "Enabled" : "Off"}
          </button>
        </div>
      </div>

      {eqCorsNote && (
        <div className="p-3 rounded-[var(--dhun-shape-medium)] border border-[var(--dhun-warning)] bg-[var(--dhun-surface-variant)] text-xs text-[var(--dhun-text-secondary)]">
          {eqCorsNote}
        </div>
      )}

      {/* Presets strip */}
      <div className="flex flex-wrap gap-1.5">
        {EQUALIZER_PRESETS.map((preset) => {
          const active = equalizer.presetId === preset.id;
          return (
            <button
              key={preset.id}
              type="button"
              onClick={() => setEqualizerPreset(preset.id)}
              className={`px-3 py-1.5 rounded-full text-xs font-semibold border transition-colors ${
                active
                  ? "bg-[var(--dhun-accent)] border-[var(--dhun-accent)] text-[var(--dhun-on-accent)]"
                  : "bg-[var(--dhun-glass)] border-[var(--dhun-border)] text-[var(--dhun-text-secondary)] hover:text-[var(--dhun-text)]"
              }`}
            >
              {preset.displayName}
            </button>
          );
        })}
        {equalizer.presetId === "custom" && (
          <span className="px-3 py-1.5 rounded-full text-xs font-semibold border border-[var(--dhun-accent)] bg-[var(--dhun-accent-container)] text-[var(--dhun-on-accent-container)]">
            Custom
          </span>
        )}
      </div>

      {/* Preamp slider */}
      <div className="flex items-center gap-3 p-3 rounded-[var(--dhun-shape-medium)] bg-[var(--dhun-surface-variant)]">
        <span className="text-xs font-semibold text-[var(--dhun-text-secondary)] w-16 shrink-0">
          Preamp
        </span>
        <input
          type="range"
          min={EQUALIZER_MIN_DB}
          max={EQUALIZER_MAX_DB}
          step={0.5}
          value={equalizer.preampDb}
          onChange={(e) => setEqualizerPreamp(Number(e.target.value))}
          aria-label="Equalizer preamp"
          className="dhun-range flex-1"
        />
        <span className="text-xs tabular-nums font-medium w-14 text-right text-[var(--dhun-text)]">
          {equalizer.preampDb > 0 ? "+" : ""}
          {equalizer.preampDb.toFixed(1)} dB
        </span>
      </div>

      {/* 10 vertical/compact band sliders */}
      <div className="grid grid-cols-5 sm:grid-cols-10 gap-2 pt-1">
        {EQUALIZER_BANDS.map((band) => {
          const gain = equalizer.gainsDb[band.index] ?? 0;
          return (
            <div
              key={band.index}
              className="flex flex-col items-center gap-2 p-2 rounded-[var(--dhun-shape-medium)] bg-[var(--dhun-surface-variant)]"
            >
              <span className="text-[11px] tabular-nums font-semibold text-[var(--dhun-text)]">
                {gain > 0 ? "+" : ""}
                {gain.toFixed(1)}
              </span>
              <input
                type="range"
                min={EQUALIZER_MIN_DB}
                max={EQUALIZER_MAX_DB}
                step={0.5}
                value={gain}
                onChange={(e) => setEqualizerBand(band.index, Number(e.target.value))}
                aria-label={`${band.freqHz} Hz band gain`}
                className="dhun-range h-24 w-6 cursor-pointer"
                style={{ writingMode: "vertical-lr", direction: "rtl" }}
              />
              <span className="text-[11px] text-[var(--dhun-text-secondary)] font-medium">
                {band.label}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
};
