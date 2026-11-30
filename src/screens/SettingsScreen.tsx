import React, { useRef } from "react";
import {
  ArrowLeft,
  ChevronRight,
  Download,
  Globe,
  Keyboard,
  Palette,
  PlayCircle,
  Shield,
  Upload,
} from "lucide-react";
import { useApp } from "../context/AppContext";
import { COUNTRY_OPTIONS } from "../services/api";
import type {
  AccentId,
  LyricsProviderPref,
  LyricsTextSize,
  ThemeMode,
  VisualizerSensitivity,
} from "../types/dhun";
import { triggerLightHaptic } from "../utils/haptics";
import { DHUN_DISPLAY_VERSION, DHUN_VERSION } from "../utils/version";
import { EqualizerPanel } from "../components/EqualizerPanel";

const THEME_OPTIONS: Array<{ id: ThemeMode; label: string }> = [
  { id: "dark", label: "Dark" },
  { id: "black", label: "Black (OLED)" },
  { id: "light", label: "Light" },
  { id: "system", label: "System" },
];

const ACCENT_OPTIONS: Array<{ id: AccentId; label: string; swatch: string }> = [
  { id: "brand", label: "Violet", swatch: "#bb86fc" },
  { id: "azure", label: "Azure", swatch: "#529bff" },
  { id: "jade", label: "Jade", swatch: "#3cd08b" },
  { id: "amber", label: "Amber", swatch: "#f4af37" },
  { id: "rose", label: "Rose", swatch: "#f75f89" },
  { id: "cyan", label: "Cyan", swatch: "#2dd4bf" },
];

const VISUALIZER_SENSITIVITY_OPTIONS: Array<{
  id: VisualizerSensitivity;
  label: string;
  hint: string;
}> = [
  { id: "relaxed", label: "Relaxed", hint: "Gentle ambient flow" },
  { id: "reactive", label: "Reactive", hint: "Punchy spectrum response" },
];

const PROVIDER_OPTIONS: Array<{ id: LyricsProviderPref; label: string }> = [
  { id: "auto", label: "Auto" },
  { id: "ytm", label: "YouTube Music" },
  { id: "lrclib", label: "LRCLIB Exact" },
  { id: "lrclib_search", label: "LRCLIB Search" },
];

const DhunSwitch: React.FC<{
  checked: boolean;
  onChange: (checked: boolean) => void;
  label: string;
}> = ({ checked, onChange, label }) => (
  <button
    type="button"
    role="switch"
    aria-checked={checked}
    aria-label={label}
    onClick={() => onChange(!checked)}
    className={`relative inline-flex items-center shrink-0 w-11 h-6 rounded-full border transition-colors ${
      checked
        ? "bg-[var(--dhun-accent)] border-[var(--dhun-accent)]"
        : "bg-[var(--dhun-chip-bg)] border-[var(--dhun-glass-edge)]"
    }`}
  >
    <span
      aria-hidden="true"
      className={`inline-block w-4 h-4 rounded-full transition-transform ${
        checked
          ? "translate-x-[22px] bg-[var(--dhun-on-accent)]"
          : "translate-x-[3px] bg-[var(--dhun-text-secondary)]"
      }`}
    />
  </button>
);

export const SettingsScreen: React.FC = () => {
  const {
    library,
    libraryPersistent,
    updateSettings,
    exportLibrary,
    importLibrary,
    eraseLibrary,
    clearHistory,
    clearAllLyricsPreferences,
    clearDownloads,
    openConfirm,
    setShortcutsOpen,
    showToast,
    navigate,
    goBack,
    sleepTimerRemainingSec,
    setSleepTimerMinutes,
  } = useApp();

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const { settings } = library;

  const handleExport = () => {
    const json = exportLibrary();
    const blob = new Blob([json], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "dhun-library.json";
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    showToast("Exported dhun-library.json");
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    try {
      const text = await file.text();
      importLibrary(text);
    } catch (err) {
      showToast((err as Error)?.message ?? "Import failed.", "warn");
    }
  };

  return (
    <div className="max-w-[var(--dhun-space-legal-content-max)]">
      <div className="flex items-center gap-3 mb-6">
        <button
          type="button"
          onClick={() => {
            triggerLightHaptic(8);
            goBack();
          }}
          aria-label="Back"
          className="md:hidden dhun-frosted-chip w-10 h-10 shrink-0 relative z-10 grid place-items-center rounded-full cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
        </button>
        <div>
          <p className="dhun-brand-wordmark text-[11px] font-bold uppercase text-[var(--dhun-accent)] mb-0.5">
            DHUN
          </p>
          <h1 className="text-[28px] leading-9 font-bold text-[var(--dhun-text)] tracking-tight">
            Settings
          </h1>
        </div>
      </div>

      {/* Catalogue Region */}
      <section className="dhun-glass-dialog p-5 rounded-[24px] mb-5">
        <div className="flex items-center gap-2 mb-3">
          <Globe className="w-5 h-5 text-[var(--dhun-accent)]" />
          <h2 className="text-base font-semibold">YouTube Music region</h2>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-4">
          <p className="text-xs text-[var(--dhun-text-secondary)] max-w-md">
            Controls localized Home shelves, Search rankings, and charts returned by InnerTube.
          </p>
          <select
            value={settings.countryCode || "US"}
            onChange={(e) => {
              updateSettings({ countryCode: e.target.value });
              showToast(`YouTube Music region switched to ${e.target.value}`);
            }}
            aria-label="YouTube Music region"
            className="dhun-frosted-chip h-10 px-3.5 rounded-full text-xs font-semibold text-[var(--dhun-text)] bg-[var(--dhun-surface-variant)]"
          >
            {COUNTRY_OPTIONS.map((c) => (
              <option key={c.code} value={c.code} className="bg-[var(--dhun-surface)] text-[var(--dhun-text)]">
                {c.label} ({c.code})
              </option>
            ))}
          </select>
        </div>
      </section>

      {/* Appearance */}
      <section className="dhun-glass-dialog p-5 rounded-[24px] mb-5">
        <div className="flex items-center gap-2 mb-4">
          <Palette className="w-5 h-5 text-[var(--dhun-accent)]" />
          <h2 className="text-base font-semibold">Appearance & Backdrop</h2>
        </div>

        <div className="flex flex-col gap-5">
          <div>
            <span className="text-xs font-semibold text-[var(--dhun-text-secondary)] block mb-2">
              Theme
            </span>
            <div className="inline-flex flex-wrap gap-1 p-1 rounded-xl bg-[color-mix(in_srgb,var(--dhun-text)_6%,transparent)] border border-[var(--dhun-border)]">
              {THEME_OPTIONS.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => updateSettings({ theme: t.id })}
                  aria-pressed={settings.theme === t.id}
                  className={`min-h-8 px-3.5 rounded-lg text-xs font-semibold transition-all ${
                    settings.theme === t.id
                      ? "bg-[var(--dhun-accent)] text-[var(--dhun-on-accent)] shadow-sm"
                      : "text-[var(--dhun-text-secondary)] hover:text-[var(--dhun-text)]"
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>
          </div>

          <div>
            <span className="text-xs font-semibold text-[var(--dhun-text-secondary)] block mb-2.5">
              Accent colour
            </span>
            <div className="flex flex-wrap items-center gap-2.5">
              {ACCENT_OPTIONS.map((a) => {
                const selected = settings.accent === a.id && settings.accentMode === "static";
                return (
                  <button
                    key={a.id}
                    type="button"
                    onClick={() => updateSettings({ accent: a.id, accentMode: "static" })}
                    aria-label={a.label}
                    aria-pressed={selected}
                    title={a.label}
                    className={`w-8 h-8 rounded-full transition-transform grid place-items-center ${
                      selected
                        ? "ring-2 ring-offset-2 ring-offset-[var(--dhun-surface)] ring-[var(--dhun-text)] scale-110"
                        : "opacity-85 hover:opacity-100 hover:scale-105"
                    }`}
                    style={{ backgroundColor: a.swatch }}
                  />
                );
              })}
              <button
                type="button"
                onClick={() => updateSettings({ accentMode: "artwork" })}
                aria-pressed={settings.accentMode === "artwork"}
                className={`min-h-8 px-3.5 rounded-lg text-xs font-semibold border transition-all ${
                  settings.accentMode === "artwork"
                    ? "bg-[var(--dhun-accent)] border-[var(--dhun-accent)] text-[var(--dhun-on-accent)] shadow-sm"
                    : "border-[var(--dhun-border)] text-[var(--dhun-text-secondary)] hover:text-[var(--dhun-text)]"
                }`}
              >
                Dynamic (Artwork)
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-4 pt-1 border-t border-[var(--dhun-border)]">
            <div>
              <div className="text-sm font-medium">Visualizer sensitivity</div>
              <div className="text-xs text-[var(--dhun-text-secondary)]">
                Adjust Now Playing equalizer and canvas animation speed
              </div>
            </div>
            <div
              role="group"
              aria-label="Visualizer sensitivity"
              className="inline-flex gap-1 p-1 rounded-xl bg-[color-mix(in_srgb,var(--dhun-text)_6%,transparent)] border border-[var(--dhun-border)]"
            >
              {VISUALIZER_SENSITIVITY_OPTIONS.map((opt) => {
                const active = (settings.visualizerSensitivity || "reactive") === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    title={opt.hint}
                    aria-pressed={active}
                    onClick={() => {
                      triggerLightHaptic(8);
                      updateSettings({ visualizerSensitivity: opt.id });
                    }}
                    className={`min-h-8 px-3.5 rounded-lg text-xs font-semibold transition-all ${
                      active
                        ? "bg-[var(--dhun-accent)] text-[var(--dhun-on-accent)] shadow-sm"
                        : "text-[var(--dhun-text-secondary)] hover:text-[var(--dhun-text)]"
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
            <div>
              <div className="flex justify-between text-xs text-[var(--dhun-text-secondary)] mb-1">
                <span>Backdrop blur</span>
                <span className="tabular-nums">{settings.backdropBlurPercent}%</span>
              </div>
              <input
                type="range"
                min={25}
                max={150}
                step={5}
                value={settings.backdropBlurPercent}
                onChange={(e) => updateSettings({ backdropBlurPercent: Number(e.target.value) })}
                className="dhun-range w-full"
              />
            </div>

            <div>
              <div className="flex justify-between text-xs text-[var(--dhun-text-secondary)] mb-1">
                <span>Backdrop brightness</span>
                <span className="tabular-nums">{settings.backdropBrightnessPercent}%</span>
              </div>
              <input
                type="range"
                min={35}
                max={110}
                step={5}
                value={settings.backdropBrightnessPercent}
                onChange={(e) => updateSettings({ backdropBrightnessPercent: Number(e.target.value) })}
                className="dhun-range w-full"
              />
            </div>
          </div>
        </div>
      </section>

      {/* Playback & Lyrics */}
      <section className="dhun-glass-dialog p-5 rounded-[24px] mb-5">
        <div className="flex items-center gap-2 mb-4">
          <PlayCircle className="w-5 h-5 text-[var(--dhun-accent)]" />
          <h2 className="text-base font-semibold">Playback & Lyrics</h2>
        </div>

        <div className="flex flex-col divide-y divide-[var(--dhun-border)]">
          <div className="flex items-center justify-between gap-4 py-3">
            <div>
              <div className="text-sm font-medium">Endless radio</div>
              <div className="text-xs text-[var(--dhun-text-secondary)]">
                Automatically queue related YouTube Music tracks via seamless /next radio
              </div>
            </div>
            <DhunSwitch
              checked={settings.endlessRadio}
              onChange={(checked) => updateSettings({ endlessRadio: checked })}
              label="Endless radio"
            />
          </div>

          <div className="flex items-center justify-between gap-4 py-3">
            <div>
              <div className="text-sm font-medium">Synced lyrics</div>
              <div className="text-xs text-[var(--dhun-text-secondary)]">
                Fetch synced or plain lyrics for playing tracks
              </div>
            </div>
            <DhunSwitch
              checked={settings.lyricsEnabled}
              onChange={(checked) => updateSettings({ lyricsEnabled: checked })}
              label="Synced lyrics"
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-4 py-3">
            <div>
              <div className="text-sm font-medium">Lyrics provider</div>
              <div className="text-xs text-[var(--dhun-text-secondary)]">
                Auto tries LRCLIB first and falls back to YouTube Music
              </div>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {PROVIDER_OPTIONS.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => updateSettings({ lyricsProvider: p.id })}
                  className={`px-3 py-1.5 rounded-full text-xs font-semibold transition-all ${
                    settings.lyricsProvider === p.id
                      ? "bg-[var(--dhun-accent)] text-[var(--dhun-on-accent)]"
                      : "dhun-frosted-chip text-[var(--dhun-text)]"
                  }`}
                >
                  {p.label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-center justify-between gap-4 py-3">
            <div>
              <div className="text-sm font-medium">Auto-scroll lyrics</div>
              <div className="text-xs text-[var(--dhun-text-secondary)]">
                Keep the active lyric line centred during playback
              </div>
            </div>
            <DhunSwitch
              checked={settings.lyricsAutoScroll}
              onChange={(checked) => updateSettings({ lyricsAutoScroll: checked })}
              label="Auto-scroll lyrics"
            />
          </div>

          <div className="flex items-center justify-between gap-4 py-3">
            <div>
              <div className="text-sm font-medium">Show transliteration / romanization</div>
              <div className="text-xs text-[var(--dhun-text-secondary)]">
                Add phonetic pronunciation beneath supported non-Latin lines
              </div>
            </div>
            <DhunSwitch
              checked={settings.lyricsRomanizationEnabled}
              onChange={(checked) => updateSettings({ lyricsRomanizationEnabled: checked })}
              label="Show transliteration or romanization"
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-4 py-3">
            <div>
              <div className="text-sm font-medium">Lyrics text size</div>
              <div className="text-xs text-[var(--dhun-text-secondary)]">
                Adjust reader legibility in the full player
              </div>
            </div>
            <div className="flex gap-1.5">
              {(["small", "default", "large"] as LyricsTextSize[]).map((sz) => (
                <button
                  key={sz}
                  type="button"
                  onClick={() => updateSettings({ lyricsTextSize: sz })}
                  className={`px-3 py-1.5 rounded-full text-xs font-semibold capitalize ${
                    settings.lyricsTextSize === sz
                      ? "bg-[var(--dhun-accent)] text-[var(--dhun-on-accent)]"
                      : "dhun-frosted-chip text-[var(--dhun-text)]"
                  }`}
                >
                  {sz}
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-4 py-3">
            <div>
              <div className="text-sm font-medium">Sleep timer</div>
              <div className="text-xs text-[var(--dhun-text-secondary)]">
                {sleepTimerRemainingSec !== null
                  ? `Pausing in ${Math.ceil(sleepTimerRemainingSec / 60)} minutes`
                  : "Automatically pause playback after a set duration"}
              </div>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {[15, 30, 60].map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setSleepTimerMinutes(m)}
                  className="dhun-frosted-chip px-3 py-1.5 rounded-full text-xs font-semibold"
                >
                  {m}m
                </button>
              ))}
              {sleepTimerRemainingSec !== null && (
                <button
                  type="button"
                  onClick={() => setSleepTimerMinutes(null)}
                  className="dhun-frosted-chip px-3 py-1.5 rounded-full text-xs font-semibold text-[var(--dhun-error)]"
                >
                  Off
                </button>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* Equalizer */}
      <section className="dhun-glass-dialog p-5 rounded-[24px] mb-5">
        <EqualizerPanel />
      </section>

      {/* Privacy & Browser Storage */}
      <section className="dhun-glass-dialog p-5 rounded-[24px] mb-5">
        <div className="flex items-center gap-2 mb-4">
          <Shield className="w-5 h-5 text-[var(--dhun-accent)]" />
          <h2 className="text-base font-semibold">Privacy & This Browser</h2>
        </div>

        <div className="flex items-center justify-between gap-4 pb-3 border-b border-[var(--dhun-border)]">
          <div>
            <div className="text-sm font-medium">Record listening history</div>
            <div className="text-xs text-[var(--dhun-text-secondary)]">
              Save played tracks locally in this browser’s History tab
            </div>
          </div>
          <DhunSwitch
            checked={settings.recordHistory}
            onChange={(checked) => updateSettings({ recordHistory: checked })}
            label="Record listening history"
          />
        </div>

        {!libraryPersistent && (
          <p className="text-xs text-[var(--dhun-warning)] mt-3">
            Note: Persistent localStorage could not be confirmed in this browser context.
          </p>
        )}

        <div className="flex flex-wrap gap-2 mt-4">
          <button
            type="button"
            onClick={handleExport}
            className="inline-flex items-center gap-2 h-10 px-4 rounded-full bg-[var(--dhun-accent-container)] text-[var(--dhun-on-accent-container)] text-xs font-semibold"
          >
            <Download className="w-4 h-4" />
            Export library JSON
          </button>

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="dhun-frosted-chip inline-flex items-center gap-2 h-10 px-4 rounded-full text-xs font-semibold"
          >
            <Upload className="w-4 h-4" />
            Import library JSON
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept="application/json,.json"
            onChange={handleImportFile}
            className="hidden"
          />

          <button
            type="button"
            onClick={() => setShortcutsOpen(true)}
            className="dhun-frosted-chip inline-flex items-center gap-2 h-10 px-4 rounded-full text-xs font-semibold"
          >
            <Keyboard className="w-4 h-4" />
            Keyboard shortcuts
          </button>
        </div>

        <div className="flex flex-wrap gap-4 mt-4 pt-3 border-t border-[var(--dhun-border)] text-xs font-semibold">
          <button
            type="button"
            onClick={clearAllLyricsPreferences}
            className="text-[var(--dhun-text-secondary)] hover:text-[var(--dhun-text)] underline"
          >
            Clear saved lyric matches
          </button>
          <button
            type="button"
            onClick={() =>
              openConfirm({
                title: "Clear listening history?",
                body: "Removes all recently played entries.",
                confirmLabel: "Clear history",
                destructive: true,
                onConfirm: clearHistory,
              })
            }
            className="text-[var(--dhun-text-secondary)] hover:text-[var(--dhun-error)] underline"
          >
            Clear history
          </button>
          <button
            type="button"
            onClick={() =>
              openConfirm({
                title: "Clear offline downloads?",
                body: "Deletes all locally cached tracks.",
                confirmLabel: "Clear downloads",
                destructive: true,
                onConfirm: clearDownloads,
              })
            }
            className="text-[var(--dhun-text-secondary)] hover:text-[var(--dhun-error)] underline"
          >
            Clear downloads
          </button>
          <button
            type="button"
            onClick={() =>
              openConfirm({
                title: "Erase local library?",
                body: "Removes all liked songs, playlists, history, and recent searches.",
                confirmLabel: "Erase library",
                destructive: true,
                onConfirm: eraseLibrary,
              })
            }
            className="text-[var(--dhun-error)] underline"
          >
            Erase library
          </button>
        </div>
      </section>

      {/* About & Legal */}
      <section className="dhun-glass-dialog p-5 rounded-[24px]">
        <h2 className="text-base font-semibold mb-2">About DHUN & Legal</h2>
        <p className="text-xs text-[var(--dhun-text-secondary)] mb-1">
          Primary source: YouTube Music (InnerTube) + LRCLIB synced lyrics
        </p>
        <p
          className="text-xs font-mono text-[var(--dhun-text-tertiary)] mb-3"
          data-testid="dhun-version"
        >
          {DHUN_DISPLAY_VERSION} · {DHUN_VERSION}
        </p>

        <div className="flex flex-col divide-y divide-[var(--dhun-border)]">
          {[
            { id: "about", label: "About DHUN" },
            { id: "privacy", label: "Privacy disclosure" },
            { id: "terms", label: "Terms of use" },
            { id: "licences", label: "Open-source licences" },
            { id: "support", label: "Help & feedback" },
          ].map((doc) => (
            <button
              key={doc.id}
              type="button"
              onClick={() => navigate({ name: "about", docId: doc.id })}
              className="flex items-center justify-between py-3 text-sm font-medium text-left hover:text-[var(--dhun-accent)]"
            >
              <span>{doc.label}</span>
              <ChevronRight className="w-4 h-4 text-[var(--dhun-text-tertiary)]" />
            </button>
          ))}
        </div>
      </section>
    </div>
  );
};
