/**
 * Triggers a light tactile pulse on supported mobile devices using the Web Vibration API.
 * Safe no-op on desktop browsers, iOS Safari, or when reduced motion is preferred.
 */
export function triggerLightHaptic(durationMs = 10): void {
  try {
    if (typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches) {
      return;
    }
    if (typeof navigator !== "undefined" && typeof navigator.vibrate === "function") {
      navigator.vibrate(durationMs);
    }
  } catch {
    // Ignore unsupported or blocked vibration calls
  }
}
