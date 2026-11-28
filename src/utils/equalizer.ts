import type { EqualizerPreset, EqualizerState } from "../types/dhun";

export interface EqualizerBandSpec {
  index: number;
  freqHz: number;
  label: string;
}

export const EQUALIZER_BANDS: readonly EqualizerBandSpec[] = [
  { index: 0, freqHz: 60, label: "60" },
  { index: 1, freqHz: 170, label: "170" },
  { index: 2, freqHz: 310, label: "310" },
  { index: 3, freqHz: 600, label: "600" },
  { index: 4, freqHz: 1000, label: "1k" },
  { index: 5, freqHz: 3000, label: "3k" },
  { index: 6, freqHz: 6000, label: "6k" },
  { index: 7, freqHz: 12000, label: "12k" },
  { index: 8, freqHz: 14000, label: "14k" },
  { index: 9, freqHz: 16000, label: "16k" },
];

export const EQUALIZER_MIN_DB = -20;
export const EQUALIZER_MAX_DB = 20;
export const EQUALIZER_CUSTOM_ID = "custom";

export const EQUALIZER_PRESETS: readonly EqualizerPreset[] = [
  { id: "flat", displayName: "Flat", preampDb: 12, gainsDb: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0] },
  { id: "classical", displayName: "Classical", preampDb: 12, gainsDb: [0, 0, 0, 0, 0, 0, -7.2, -7.2, -7.2, -9.6] },
  { id: "club", displayName: "Club", preampDb: 6, gainsDb: [0, 0, 8.0, 5.6, 5.6, 5.6, 3.2, 0, 0, 0] },
  { id: "dance", displayName: "Dance", preampDb: 5, gainsDb: [9.6, 7.2, 2.4, 0, 0, -5.6, -7.2, -7.2, 0, 0] },
  { id: "fullbass", displayName: "Full bass", preampDb: 5, gainsDb: [-8.0, 9.6, 9.6, 5.6, 1.6, -4.0, -8.0, -10.4, -11.2, -11.2] },
  { id: "fullbasstreble", displayName: "Full bass and treble", preampDb: 4, gainsDb: [7.2, 5.6, 0, -7.2, -4.8, 1.6, 8.0, 11.2, 12.0, 12.0] },
  { id: "fulltreble", displayName: "Full treble", preampDb: 3, gainsDb: [-9.6, -9.6, -9.6, -4.0, 2.4, 11.2, 16.0, 16.0, 16.0, 16.8] },
  { id: "headphones", displayName: "Headphones", preampDb: 4, gainsDb: [4.8, 11.2, 5.6, -3.2, -2.4, 1.6, 4.8, 9.6, 12.8, 14.4] },
  { id: "largehall", displayName: "Large Hall", preampDb: 5, gainsDb: [10.4, 10.4, 5.6, 5.6, 0, -4.8, -4.8, -4.8, 0, 0] },
  { id: "live", displayName: "Live", preampDb: 7, gainsDb: [-4.8, 0, 4.0, 5.6, 5.6, 5.6, 4.0, 2.4, 2.4, 2.4] },
  { id: "party", displayName: "Party", preampDb: 6, gainsDb: [7.2, 7.2, 0, 0, 0, 0, 0, 0, 7.2, 7.2] },
  { id: "pop", displayName: "Pop", preampDb: 6, gainsDb: [-1.6, 4.8, 7.2, 8.0, 5.6, 0, -2.4, -2.4, -1.6, -1.6] },
  { id: "reggae", displayName: "Reggae", preampDb: 8, gainsDb: [0, 0, 0, -5.6, 0, 6.4, 6.4, 0, 0, 0] },
  { id: "rock", displayName: "Rock", preampDb: 5, gainsDb: [8.0, 4.8, -5.6, -8.0, -3.2, 4.0, 8.8, 11.2, 11.2, 11.2] },
  { id: "ska", displayName: "Ska", preampDb: 6, gainsDb: [-2.4, -4.8, -4.0, 0, 4.0, 5.6, 8.8, 9.6, 11.2, 9.6] },
  { id: "soft", displayName: "Soft", preampDb: 5, gainsDb: [4.8, 1.6, 0, -2.4, 0, 4.0, 8.0, 9.6, 11.2, 12.0] },
  { id: "softrock", displayName: "Soft rock", preampDb: 7, gainsDb: [4.0, 4.0, 2.4, 0, -4.0, -5.6, -3.2, 0, 2.4, 8.8] },
  { id: "techno", displayName: "Techno", preampDb: 5, gainsDb: [8.0, 5.6, 0, -5.6, -4.8, 0, 8.0, 9.6, 9.6, 8.8] },
];

export const DEFAULT_EQUALIZER_STATE: EqualizerState = {
  enabled: false,
  presetId: "flat",
  preampDb: 12,
  gainsDb: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
};

export function clampDb(db: number): number {
  if (!Number.isFinite(db)) return 0;
  return Math.max(EQUALIZER_MIN_DB, Math.min(EQUALIZER_MAX_DB, Math.round(db * 10) / 10));
}

export function findMatchingPreset(gainsDb: number[], preampDb: number): EqualizerPreset | null {
  const epsilon = 0.05;
  return (
    EQUALIZER_PRESETS.find(
      (preset) =>
        Math.abs(preset.preampDb - preampDb) <= epsilon &&
        preset.gainsDb.every((g, idx) => Math.abs(g - (gainsDb[idx] ?? 0)) <= epsilon),
    ) ?? null
  );
}

/**
 * Safe Web Audio 10-band equalizer + shared AnalyserNode engine.
 * Shares a single MediaElementAudioSourceNode for both EQ filtering and
 * real-time canvas audio visualization without breaking playback if Web Audio is unavailable.
 */
export class WebAudioEqualizer {
  private ctx: AudioContext | null = null;
  private source: MediaElementAudioSourceNode | null = null;
  private preampNode: GainNode | null = null;
  private filters: BiquadFilterNode[] = [];
  private analyserNode: AnalyserNode | null = null;
  private attachedEl: HTMLAudioElement | null = null;
  private failed = false;

  getAnalyser(): AnalyserNode | null {
    return this.analyserNode;
  }

  getContext(): AudioContext | null {
    return this.ctx;
  }

  attachAndApply(
    audioEl: HTMLAudioElement | null,
    state: EqualizerState,
    requireAnalyser = false,
  ): boolean {
    if (!audioEl) return false;
    if (!state.enabled && !requireAnalyser && !this.ctx) return true;
    if (this.failed) return false;

    try {
      if (!this.ctx) {
        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        if (!AudioCtx) {
          this.failed = true;
          return false;
        }
        this.ctx = new AudioCtx();
      }
      if (this.ctx.state === "suspended") {
        void this.ctx.resume().catch(() => {});
      }

      if (!this.source && this.attachedEl !== audioEl) {
        this.source = this.ctx.createMediaElementSource(audioEl);
        this.attachedEl = audioEl;
        this.preampNode = this.ctx.createGain();
        this.filters = EQUALIZER_BANDS.map((band) => {
          const filter = this.ctx!.createBiquadFilter();
          filter.type =
            band.index === 0 ? "lowshelf" : band.index === EQUALIZER_BANDS.length - 1 ? "highshelf" : "peaking";
          filter.frequency.value = band.freqHz;
          filter.Q.value = 1.25;
          filter.gain.value = 0;
          return filter;
        });

        this.analyserNode = this.ctx.createAnalyser();
        this.analyserNode.fftSize = 256;
        this.analyserNode.smoothingTimeConstant = 0.82;
        this.analyserNode.minDecibels = -88;
        this.analyserNode.maxDecibels = -18;

        let cursor: AudioNode = this.source;
        cursor.connect(this.preampNode);
        cursor = this.preampNode;
        for (const filter of this.filters) {
          cursor.connect(filter);
          cursor = filter;
        }
        cursor.connect(this.analyserNode);
        this.analyserNode.connect(this.ctx.destination);
      }

      if (this.preampNode) {
        // VLC flat preamp defaults to +12dB as unity baseline so we offset relative to 12dB gently
        const effectivePreamp = state.enabled ? (state.preampDb - 12) * 0.5 : 0;
        const linear = Math.pow(10, Math.max(-20, Math.min(12, effectivePreamp)) / 20);
        this.preampNode.gain.setTargetAtTime(linear, this.ctx.currentTime, 0.02);
      }

      this.filters.forEach((filter, idx) => {
        const gain = state.enabled ? clampDb(state.gainsDb[idx] ?? 0) : 0;
        filter.gain.setTargetAtTime(gain, this.ctx!.currentTime, 0.02);
      });

      return true;
    } catch {
      this.failed = true;
      return false;
    }
  }
}

