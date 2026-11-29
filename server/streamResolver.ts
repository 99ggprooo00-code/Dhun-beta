import { Readable } from "node:stream";
import type { Request, Response } from "express";
import {
  ALT_CLIENT_ANDROID_VR,
  ALT_CLIENT_IOS,
  ALT_CLIENT_MWEB,
  ALT_CLIENT_TV,
  ALT_CLIENT_TV_DOWNGRADED,
  ALT_CLIENT_TV_SIMPLY,
  ALT_CLIENT_VISIONOS,
  INNERTUBE_USER_AGENT,
  InnerTubeClient,
  InnerTubeError,
  type AltInnertubeClient,
} from "./innertube.ts";
import { parseStreamInfo, type ParsedStreamInfo } from "./parsers.ts";
import { resolveWithBotGuardPoToken } from "./poToken.ts";

interface CachedStream {
  info: ParsedStreamInfo & { userAgent: string };
  expiresAt: number;
}

const STREAM_CACHE_TTL_MS = 25 * 60 * 1000;
const ALLOWED_AUDIO_HOSTS = /(^|\.)googlevideo\.com$|(^|\.)youtube\.com$/i;

export function isAllowedStreamUrl(rawUrl: string): boolean {
  try {
    const u = new URL(rawUrl);
    if (u.protocol !== "https:") return false;
    return ALLOWED_AUDIO_HOSTS.test(u.hostname);
  } catch {
    return false;
  }
}

interface Strategy {
  label: string;
  userAgent: string;
  call: (
    client: InnerTubeClient,
    videoId: string,
    visitorData: string | null,
    sts: string | null,
    country: string,
    signal: AbortSignal,
  ) => Promise<Record<string, unknown>>;
}

function makeAltStrategy(alt: AltInnertubeClient): Strategy {
  return {
    label: alt.label,
    userAgent: alt.userAgent,
    call: (client, videoId, visitorData, sts, country, signal) =>
      client.altPlayerResponse(videoId, alt, visitorData, sts, country, signal),
  };
}

const WAVES: Strategy[][] = [
  [makeAltStrategy(ALT_CLIENT_VISIONOS)],
  [makeAltStrategy(ALT_CLIENT_TV), makeAltStrategy(ALT_CLIENT_TV_DOWNGRADED), makeAltStrategy(ALT_CLIENT_TV_SIMPLY)],
  [makeAltStrategy(ALT_CLIENT_IOS), makeAltStrategy(ALT_CLIENT_ANDROID_VR)],
  [
    makeAltStrategy(ALT_CLIENT_MWEB),
    {
      label: "web_remix",
      userAgent: INNERTUBE_USER_AGENT,
      call: (client, videoId, _vd, _sts, country) => client.playerResponse(videoId, country),
    },
  ],
];

export class OwnClientStreamResolver {
  private readonly cache = new Map<string, CachedStream>();
  private readonly inflight = new Map<string, Promise<ParsedStreamInfo & { userAgent: string }>>();

  constructor(private readonly client: InnerTubeClient) {}

  async resolve(
    videoId: string,
    quality: "low" | "medium" | "high" = "high",
    country = "US",
    forceRefresh = false,
  ): Promise<ParsedStreamInfo & { userAgent: string }> {
    const cacheKey = `${videoId}:${quality}`;
    const existing = this.cache.get(cacheKey);
    if (!forceRefresh && existing && existing.expiresAt > Date.now()) {
      return existing.info;
    }

    const pending = this.inflight.get(cacheKey);
    if (!forceRefresh && pending) return pending;

    const promise = (async () => {
      const [visitorData, sts] = await Promise.all([
        this.client.visitorDataOrNull(forceRefresh),
        this.client.signatureTimestampOrNull(videoId, forceRefresh),
      ]);

      const reasons: string[] = [];
      for (const wave of WAVES) {
        const ac = new AbortController();
        const attempts = wave.map(async (strategy) => {
          const root = await strategy.call(this.client, videoId, visitorData, sts, country, ac.signal);
          const info = parseStreamInfo(videoId, root as Record<string, unknown>, quality);
          if (!isAllowedStreamUrl(info.audioUrl)) {
            throw new InnerTubeError("PARSE", `${strategy.label}: disallowed audio host`);
          }
          ac.abort();
          return { ...info, userAgent: strategy.userAgent };
        });

        try {
          const winner = await Promise.any(attempts);
          this.cache.set(cacheKey, { info: winner, expiresAt: Date.now() + STREAM_CACHE_TTL_MS });
          return winner;
        } catch (aggErr) {
          const errs = aggErr instanceof AggregateError ? aggErr.errors : [aggErr];
          for (const e of errs) {
            const msg = e instanceof Error ? e.message : String(e);
            reasons.push(msg);
            if (e instanceof InnerTubeError && e.code === "RATE_LIMITED") {
              throw e;
            }
          }
        }
      }

      // Wave 4: BotGuard WebPO PoToken-assisted extraction via youtubei.js
      const poWinner = await resolveWithBotGuardPoToken(videoId, quality, forceRefresh).catch(() => null);
      if (poWinner && isAllowedStreamUrl(poWinner.audioUrl)) {
        this.cache.set(cacheKey, { info: poWinner, expiresAt: Date.now() + STREAM_CACHE_TTL_MS });
        return poWinner;
      }

      if (reasons.some((r) => /LOGIN_REQUIRED|not a bot/i.test(r))) {
        throw new Error(
          "YouTube Music blocked stream extraction on this server IP (bot verification). Lyrics, queue, and radio remain active.",
        );
      }
      throw new Error(`Could not resolve audio stream: ${reasons[0] || "unavailable"}`);
    })();

    this.inflight.set(cacheKey, promise);
    try {
      return await promise;
    } finally {
      this.inflight.delete(cacheKey);
    }
  }

  invalidate(videoId: string): void {
    for (const key of this.cache.keys()) {
      if (key.startsWith(`${videoId}:`)) this.cache.delete(key);
    }
  }
}

export async function proxyStreamRequest(
  req: Request,
  res: Response,
  resolver: OwnClientStreamResolver,
  videoId: string,
  quality: "low" | "medium" | "high",
  country: string,
): Promise<void> {
  const forceRetry = req.query.retry === "1" || req.headers["x-dhun-retry"] === "1";
  let info = await resolver.resolve(videoId, quality, country, forceRetry);

  const rangeHeader = typeof req.headers.range === "string" && /^bytes=\d*-\d*$/i.test(req.headers.range.trim())
    ? req.headers.range.trim()
    : undefined;

  const fetchUpstream = async (target: typeof info) => {
    if (!isAllowedStreamUrl(target.audioUrl)) {
      throw new Error("Blocked non-GoogleVideo stream URL");
    }
    const headers: Record<string, string> = {
      "User-Agent": target.userAgent,
      Accept: "*/*",
    };
    if (rangeHeader) headers.Range = rangeHeader;
    return fetch(target.audioUrl, {
      headers,
      signal: AbortSignal.timeout(25_000),
    });
  };

  let upstream = await fetchUpstream(info);
  if ((upstream.status === 403 || upstream.status === 410) && !forceRetry) {
    resolver.invalidate(videoId);
    info = await resolver.resolve(videoId, quality, country, true);
    upstream = await fetchUpstream(info);
  }

  if (!upstream.ok && upstream.status !== 206) {
    res.status(upstream.status === 416 ? 416 : 502).json({
      error: `Upstream audio returned HTTP ${upstream.status}`,
    });
    return;
  }

  res.status(upstream.status);
  const contentType = upstream.headers.get("content-type") ?? info.mimeType ?? "audio/mp4";
  res.setHeader("Content-Type", contentType);
  res.setHeader("Accept-Ranges", upstream.headers.get("accept-ranges") ?? "bytes");
  const contentLength = upstream.headers.get("content-length");
  if (contentLength) res.setHeader("Content-Length", contentLength);
  const contentRange = upstream.headers.get("content-range");
  if (contentRange) res.setHeader("Content-Range", contentRange);
  res.setHeader("X-Dhun-Stream-Source", "ytm");
  res.setHeader("Cache-Control", "no-store");

  if (!upstream.body) {
    res.end();
    return;
  }

  const nodeStream = Readable.fromWeb(upstream.body as Parameters<typeof Readable.fromWeb>[0]);
  req.on("close", () => {
    nodeStream.destroy();
  });
  nodeStream.on("error", () => {
    if (!res.headersSent) res.status(502).end();
    else res.end();
  });
  nodeStream.pipe(res);
}
