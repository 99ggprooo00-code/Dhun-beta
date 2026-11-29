/**
 * Browser-side YouTube IFrame Player controller used ONLY as a full-track fallback
 * when the backend host IP is rate-limited / bot-blocked by YouTube InnerTube.
 * Runs directly on the user's browser connection so full-length YouTube Music
 * tracks play cleanly instead of falling back to 30-second previews.
 */

interface YTPlayerInstance {
  loadVideoById: (videoId: string) => void;
  cueVideoById: (videoId: string) => void;
  playVideo: () => void;
  pauseVideo: () => void;
  stopVideo: () => void;
  seekTo: (seconds: number, allowSeekAhead: boolean) => void;
  setVolume: (volume: number) => void;
  mute: () => void;
  unMute: () => void;
  getCurrentTime: () => number;
  getDuration: () => number;
  getPlayerState: () => number;
  destroy: () => void;
}

interface YTGlobal {
  Player: new (
    element: HTMLElement | string,
    options: {
      height?: string | number;
      width?: string | number;
      videoId?: string;
      playerVars?: Record<string, string | number>;
      events?: {
        onReady?: (ev: { target: YTPlayerInstance }) => void;
        onStateChange?: (ev: { data: number; target: YTPlayerInstance }) => void;
        onError?: (ev: { data: number }) => void;
      };
    },
  ) => YTPlayerInstance;
  PlayerState?: {
    UNSTARTED: number;
    ENDED: number;
    PLAYING: number;
    PAUSED: number;
    BUFFERING: number;
    CUED: number;
  };
}

declare global {
  interface Window {
    YT?: YTGlobal;
    onYouTubeIframeAPIReady?: () => void;
  }
}

export interface YtIframeCallbacks {
  onPlaying: () => void;
  onPaused: () => void;
  onBuffering: () => void;
  onEnded: () => void;
  onProgress: (currentTime: number, duration: number) => void;
  onRuntimeError: (code: number) => void;
}

let apiLoadPromise: Promise<YTGlobal> | null = null;

function loadYouTubeIframeApi(signal?: AbortSignal): Promise<YTGlobal> {
  if (typeof window === "undefined") {
    return Promise.reject(new Error("YouTube IFrame API unavailable outside browser"));
  }
  if (window.YT?.Player) {
    return Promise.resolve(window.YT);
  }
  if (!apiLoadPromise) {
    apiLoadPromise = new Promise<YTGlobal>((resolve, reject) => {
      const timeout = window.setTimeout(() => {
        apiLoadPromise = null;
        reject(new Error("Timed out loading YouTube IFrame API"));
      }, 6500);

      const prevReady = window.onYouTubeIframeAPIReady;
      window.onYouTubeIframeAPIReady = () => {
        window.clearTimeout(timeout);
        if (typeof prevReady === "function") prevReady();
        if (window.YT?.Player) {
          resolve(window.YT);
        } else {
          apiLoadPromise = null;
          reject(new Error("YouTube IFrame API ready callback missing Player"));
        }
      };

      const existing = document.querySelector('script[src*="youtube.com/iframe_api"]');
      if (!existing) {
        const script = document.createElement("script");
        script.src = "https://www.youtube.com/iframe_api";
        script.async = true;
        script.onerror = () => {
          window.clearTimeout(timeout);
          apiLoadPromise = null;
          reject(new Error("Could not load YouTube IFrame API"));
        };
        document.head.appendChild(script);
      }
    });
  }

  if (!signal) return apiLoadPromise;
  return new Promise<YTGlobal>((resolve, reject) => {
    if (signal.aborted) {
      reject(new Error("aborted"));
      return;
    }
    const onAbort = () => reject(new Error("aborted"));
    signal.addEventListener("abort", onAbort, { once: true });
    apiLoadPromise!
      .then((yt) => {
        signal.removeEventListener("abort", onAbort);
        resolve(yt);
      })
      .catch((err) => {
        signal.removeEventListener("abort", onAbort);
        reject(err);
      });
  });
}

export class YtIframeController {
  private player: YTPlayerInstance | null = null;
  private hostEl: HTMLDivElement | null = null;
  private pollTimer: number | null = null;
  private activeLoadToken = 0;
  private callbacks: YtIframeCallbacks;
  private activeMode = false;

  private pendingLoadResolve:
    | ((result: { ok: true; autoplayBlocked: boolean } | { ok: false; reason: string }) => void)
    | null = null;
  private pendingLoadTimer: number | null = null;
  private pendingVideoId: string | null = null;

  constructor(callbacks: YtIframeCallbacks) {
    this.callbacks = callbacks;
  }

  private ensureHostElement(): HTMLDivElement {
    if (this.hostEl && document.body.contains(this.hostEl)) {
      return this.hostEl;
    }
    const wrap = document.createElement("div");
    wrap.setAttribute("aria-hidden", "true");
    wrap.style.position = "fixed";
    wrap.style.left = "-9999px";
    wrap.style.top = "-9999px";
    wrap.style.width = "240px";
    wrap.style.height = "240px";
    wrap.style.opacity = "0";
    wrap.style.pointerEvents = "none";
    const inner = document.createElement("div");
    wrap.appendChild(inner);
    document.body.appendChild(wrap);
    this.hostEl = wrap;
    return wrap;
  }

  private startProgressPoll(): void {
    this.stopProgressPoll();
    this.pollTimer = window.setInterval(() => {
      if (!this.activeMode || !this.player) return;
      try {
        const cur = this.player.getCurrentTime?.() ?? 0;
        const dur = this.player.getDuration?.() ?? 0;
        this.callbacks.onProgress(
          Number.isFinite(cur) ? cur : 0,
          Number.isFinite(dur) && dur > 0 ? dur : 0,
        );
      } catch {
        // ignore transient iframe read error
      }
    }, 300);
  }

  private stopProgressPoll(): void {
    if (this.pollTimer !== null) {
      window.clearInterval(this.pollTimer);
      this.pollTimer = null;
    }
  }

  private finishPendingLoad(
    result: { ok: true; autoplayBlocked: boolean } | { ok: false; reason: string },
  ): void {
    if (this.pendingLoadTimer !== null) {
      window.clearTimeout(this.pendingLoadTimer);
      this.pendingLoadTimer = null;
    }
    const resolve = this.pendingLoadResolve;
    this.pendingLoadResolve = null;
    if (resolve) resolve(result);
  }

  async loadAndPlay(
    videoId: string,
    volume01: number,
    muted: boolean,
    signal?: AbortSignal,
  ): Promise<{ ok: true; autoplayBlocked: boolean } | { ok: false; reason: string }> {
    const token = ++this.activeLoadToken;
    this.finishPendingLoad({ ok: false, reason: "superseded" });

    let yt: YTGlobal;
    try {
      yt = await loadYouTubeIframeApi(signal);
    } catch (err) {
      return { ok: false, reason: (err as Error)?.message || "YouTube IFrame API failed" };
    }
    if (token !== this.activeLoadToken || signal?.aborted) {
      return { ok: false, reason: "aborted" };
    }

    this.activeMode = true;
    this.pendingVideoId = videoId;

    return new Promise((resolve) => {
      this.pendingLoadResolve = resolve;

      const scheduleFallbackFinish = (ms: number, asBlocked: boolean) => {
        if (this.pendingLoadTimer !== null) window.clearTimeout(this.pendingLoadTimer);
        this.pendingLoadTimer = window.setTimeout(() => {
          if (token !== this.activeLoadToken) return;
          if (asBlocked) {
            this.finishPendingLoad({ ok: true, autoplayBlocked: true });
          } else {
            this.stop();
            this.finishPendingLoad({ ok: false, reason: "YouTube browser player timed out" });
          }
        }, ms);
      };

      const onAbort = () => {
        if (token === this.activeLoadToken) {
          this.stop();
          this.finishPendingLoad({ ok: false, reason: "aborted" });
        }
      };
      signal?.addEventListener("abort", onAbort, { once: true });

      const applyVol = (p: YTPlayerInstance) => {
        try {
          p.setVolume(Math.round(Math.min(1, Math.max(0, volume01)) * 100));
          if (muted) p.mute();
          else p.unMute();
        } catch {
          // ignore
        }
      };

      if (this.player) {
        applyVol(this.player);
        try {
          this.player.loadVideoById(videoId);
          this.player.playVideo();
          scheduleFallbackFinish(4200, true);
        } catch {
          this.stop();
          this.finishPendingLoad({ ok: false, reason: "YouTube player load error" });
        }
        return;
      }

      const wrap = this.ensureHostElement();
      const target = (wrap.firstElementChild as HTMLElement) || wrap;
      scheduleFallbackFinish(6500, false);

      this.player = new yt.Player(target, {
        width: "240",
        height: "240",
        videoId,
        playerVars: {
          autoplay: 1,
          controls: 0,
          disablekb: 1,
          fs: 0,
          iv_load_policy: 3,
          modestbranding: 1,
          playsinline: 1,
          rel: 0,
          origin: window.location.origin,
        },
        events: {
          onReady: ({ target: p }) => {
            if (token !== this.activeLoadToken) return;
            applyVol(p);
            try {
              p.playVideo();
            } catch {
              // ignore
            }
            scheduleFallbackFinish(3800, true);
          },
          onStateChange: ({ data, target: p }) => {
            if (!this.activeMode) return;
            if (data === 1) {
              // PLAYING
              this.finishPendingLoad({ ok: true, autoplayBlocked: false });
              this.startProgressPoll();
              this.callbacks.onPlaying();
              try {
                const dur = p.getDuration?.() ?? 0;
                const cur = p.getCurrentTime?.() ?? 0;
                this.callbacks.onProgress(cur, dur);
              } catch {
                // ignore
              }
            } else if (data === 2) {
              // PAUSED
              this.stopProgressPoll();
              this.callbacks.onPaused();
            } else if (data === 3) {
              // BUFFERING
              this.callbacks.onBuffering();
              if (this.pendingLoadResolve) {
                scheduleFallbackFinish(5500, true);
              }
            } else if (data === 0) {
              // ENDED
              this.stopProgressPoll();
              this.callbacks.onEnded();
            } else if (data === 5 && this.pendingLoadResolve) {
              // CUED
              try {
                p.playVideo();
              } catch {
                // ignore
              }
              scheduleFallbackFinish(2500, true);
            }
          },
          onError: ({ data }) => {
            if (this.pendingLoadResolve && this.pendingVideoId === videoId) {
              this.stop();
              this.finishPendingLoad({
                ok: false,
                reason: `YouTube embed unavailable (code ${data})`,
              });
              return;
            }
            if (this.activeMode) {
              this.stop();
              this.callbacks.onRuntimeError(data);
            }
          },
        },
      });
    });
  }

  play(): void {
    try {
      this.player?.playVideo();
    } catch {
      // ignore
    }
  }

  pause(): void {
    this.stopProgressPoll();
    try {
      this.player?.pauseVideo();
    } catch {
      // ignore
    }
  }

  seekTo(seconds: number): void {
    try {
      this.player?.seekTo(Math.max(0, seconds), true);
    } catch {
      // ignore
    }
  }

  setVolume(volume01: number, muted: boolean): void {
    if (!this.player) return;
    try {
      this.player.setVolume(Math.round(Math.min(1, Math.max(0, volume01)) * 100));
      if (muted) this.player.mute();
      else this.player.unMute();
    } catch {
      // ignore
    }
  }

  stop(): void {
    this.activeMode = false;
    this.pendingVideoId = null;
    this.stopProgressPoll();
    if (this.pendingLoadTimer !== null) {
      window.clearTimeout(this.pendingLoadTimer);
      this.pendingLoadTimer = null;
    }
    try {
      this.player?.stopVideo();
    } catch {
      // ignore
    }
  }

  destroy(): void {
    this.stop();
    try {
      this.player?.destroy();
    } catch {
      // ignore
    }
    this.player = null;
    if (this.hostEl && this.hostEl.parentNode) {
      this.hostEl.parentNode.removeChild(this.hostEl);
    }
    this.hostEl = null;
  }
}
