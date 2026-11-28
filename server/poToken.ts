import { BotGuardClient, getChallenge } from "bgutils-js/botguard";
import { WebPoMinter } from "bgutils-js/webpo";
import { Innertube, UniversalCache } from "youtubei.js";
import { JSDOM } from "jsdom";
import type { ParsedStreamInfo } from "./parsers.ts";

const REQUEST_KEY = "O43z0dpjhgX20SCx4KAo";
const MINTER_TTL_MS = 30 * 60 * 1000;

interface CachedMinterState {
  minter: WebPoMinter;
  innertube: Innertube;
  visitorData: string;
  sessionPoToken: string;
  expiresAt: number;
}

let cachedState: CachedMinterState | null = null;
let initPromise: Promise<CachedMinterState | null> | null = null;

async function ensureMinterState(forceRefresh = false): Promise<CachedMinterState | null> {
  if (!forceRefresh && cachedState && cachedState.expiresAt > Date.now()) {
    return cachedState;
  }
  if (!forceRefresh && initPromise) {
    return initPromise;
  }

  initPromise = (async () => {
    try {
      const dom = new JSDOM("<!doctype html><html><body></body></html>", {
        url: "https://music.youtube.com/",
        pretendToBeVisual: true,
      });
      const g = globalThis as Record<string, unknown>;
      if (!g.window) g.window = dom.window;
      if (!g.document) g.document = dom.window.document;
      if (!g.location) g.location = dom.window.location;

      const challenge = await getChallenge({
        requestKey: REQUEST_KEY,
        fetchFunction: fetch,
      });

      const interpUrl = challenge.interpreterUrl?.privateDoNotAccessOrElseTrustedResourceUrlWrappedValue;
      let interpJs = challenge.interpreterJavascript?.privateDoNotAccessOrElseSafeScriptWrappedValue;
      if (!interpJs && interpUrl) {
        const normalizedUrl = interpUrl.startsWith("//") ? `https:${interpUrl}` : interpUrl;
        const jsRes = await fetch(normalizedUrl, { signal: AbortSignal.timeout(10_000) });
        interpJs = await jsRes.text();
      }
      if (!interpJs || !challenge.globalName || !challenge.program) {
        return null;
      }

      new Function(interpJs)();

      const client = await BotGuardClient.create({
        globalName: challenge.globalName,
        globalObject: globalThis,
        program: challenge.program,
      });
      const webPoSignalOutput: Parameters<typeof WebPoMinter.create>[1] = [];
      const botguardResponse = await client.snapshot({ webPoSignalOutput });

      const itRes = await fetch("https://jnn-pa.googleapis.com/$rpc/google.internal.waa.v1.Waa/GenerateIT", {
        method: "POST",
        headers: {
          "Content-Type": "application/json+protobuf",
          "x-goog-api-key": "AIzaSyDyT5W0Jh49F30Pqqtyfdf7pDLFKLJoAnw",
          "x-user-agent": "grpc-web-javascript/0.1",
        },
        body: JSON.stringify([REQUEST_KEY, botguardResponse]),
        signal: AbortSignal.timeout(10_000),
      });
      if (!itRes.ok) return null;

      const itJson = (await itRes.json()) as [string?, number?, number?, string?];
      const [integrityToken, estimatedTtlSecs, mintRefreshThreshold, websafeFallbackToken] = itJson;
      if (!integrityToken || !webPoSignalOutput[0]) return null;

      const minter = await WebPoMinter.create(
        { integrityToken, estimatedTtlSecs, mintRefreshThreshold, websafeFallbackToken },
        webPoSignalOutput,
      );

      const baseIt = await Innertube.create({
        cache: new UniversalCache(false),
        generate_session_locally: true,
      });
      const visitorData = baseIt.session.context.client.visitorData || "";
      const sessionPoToken = visitorData ? await minter.mintAsWebsafeString(visitorData) : "";
      const innertube = await Innertube.create({
        cache: new UniversalCache(false),
        po_token: sessionPoToken || undefined,
        visitor_data: visitorData || undefined,
        generate_session_locally: true,
      });

      const state: CachedMinterState = {
        minter,
        innertube,
        visitorData,
        sessionPoToken,
        expiresAt: Date.now() + Math.min(MINTER_TTL_MS, Math.max(60, estimatedTtlSecs ?? 1800) * 1000),
      };
      cachedState = state;
      return state;
    } catch {
      return null;
    } finally {
      initPromise = null;
    }
  })();

  return initPromise;
}

export async function resolveWithBotGuardPoToken(
  videoId: string,
  quality: "low" | "medium" | "high" = "high",
  forceRefresh = false,
): Promise<(ParsedStreamInfo & { userAgent: string }) | null> {
  const state = await ensureMinterState(forceRefresh);
  if (!state) return null;

  const contentPo = await state.minter.mintAsWebsafeString(videoId).catch(() => "");
  const audioQuality = quality === "low" ? "AUDIO_QUALITY_LOW" : "AUDIO_QUALITY_MEDIUM";

  for (const clientName of ["WEB", "MWEB"] as const) {
    try {
      const info = await state.innertube.getBasicInfo(videoId, { client: clientName });
      if (info.playability_status?.status !== "OK") continue;
      const fmt =
        info.chooseFormat({ type: "audio", quality: quality === "low" ? "worst" : "best" }) ??
        info.streaming_data?.adaptive_formats?.find((f) => f.has_audio);
      if (!fmt) continue;

      let url = await fmt.decipher(state.innertube.session.player);
      if (!url) continue;
      if (contentPo) {
        const parsed = new URL(url);
        if (!parsed.searchParams.has("pot")) parsed.searchParams.set("pot", contentPo);
        url = parsed.toString();
      }
      return {
        videoId,
        audioUrl: url,
        mimeType: fmt.mime_type || "audio/mp4",
        bitrateBps: fmt.bitrate ?? 128_000,
        audioQuality: fmt.audio_quality ?? audioQuality,
        contentLengthBytes: fmt.content_length ?? null,
        durationSeconds: info.basic_info?.duration ?? null,
        expiresInSeconds: 1800,
        userAgent:
          "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36",
      };
    } catch {
      // try next client
    }
  }
  return null;
}
