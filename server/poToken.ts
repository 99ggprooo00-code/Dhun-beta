import { BotGuardClient, getChallenge } from "bgutils-js/botguard";
import { buildURL, getHeaders } from "bgutils-js/utils";
import { WebPoMinter } from "bgutils-js/webpo";
import { Innertube, Platform, Types, UniversalCache } from "youtubei.js";
import { JSDOM } from "jsdom";
import type { ParsedStreamInfo } from "./parsers.ts";

const REQUEST_KEY = "O43z0dpjhgX20SCx4KAo";
const MINTER_TTL_MS = 30 * 60 * 1000;

let evalInstalled = false;
function ensurePlatformEval(): void {
  if (evalInstalled) return;
  evalInstalled = true;
  Platform.shim.eval = (
    data: Types.BuildScriptResult,
    env: Record<string, Types.VMPrimative>,
  ): Types.EvalResult => {
    const fn = new Function(
      "__env",
      `${data.output}
      const out = {};
      if (__env.n !== undefined && typeof exportedVars?.nFunction === "function") {
        out.n = exportedVars.nFunction(__env.n);
      }
      if (__env.sig !== undefined && typeof exportedVars?.sigFunction === "function") {
        out.sig = exportedVars.sigFunction(__env.sig);
      }
      return out;`,
    );
    return fn(env) as Types.EvalResult;
  };
}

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

  ensurePlatformEval();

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

      const itRes = await fetch(buildURL("GenerateIT"), {
        method: "POST",
        headers: getHeaders(),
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

      const ytCookie = process.env.DHUN_YT_COOKIE?.trim() || undefined;
      const baseIt = await Innertube.create({
        cache: new UniversalCache(false),
        cookie: ytCookie,
        generate_session_locally: false,
      }).catch(() =>
        Innertube.create({
          cache: new UniversalCache(false),
          cookie: ytCookie,
          generate_session_locally: true,
        }),
      );
      const visitorData = baseIt.session.context.client.visitorData || "";
      const sessionPoToken = visitorData ? await minter.mintAsWebsafeString(visitorData) : "";
      const innertube = await Innertube.create({
        cache: new UniversalCache(false),
        cookie: ytCookie,
        po_token: sessionPoToken || undefined,
        visitor_data: visitorData || undefined,
        generate_session_locally: false,
      }).catch(() =>
        Innertube.create({
          cache: new UniversalCache(false),
          cookie: ytCookie,
          po_token: sessionPoToken || undefined,
          visitor_data: visitorData || undefined,
          generate_session_locally: true,
        }),
      );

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

  for (const clientName of ["YTMUSIC", "IOS", "ANDROID_VR", "MWEB", "WEB"] as const) {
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
      const mimeRaw = fmt.mime_type || "audio/mp4";
      const codecPart = mimeRaw.includes("codecs=")
        ? mimeRaw.split("codecs=")[1].replace(/"/g, "").trim()
        : null;
      const bitrateBps = fmt.bitrate ?? 128_000;
      return {
        videoId,
        audioUrl: url,
        mimeType: mimeRaw.split(";")[0].trim() || "audio/mp4",
        bitrateKbps: bitrateBps > 0 ? Math.round(bitrateBps / 1000) : null,
        codec: codecPart,
        contentLengthBytes: fmt.content_length ?? null,
        userAgent:
          clientName === "IOS"
            ? "com.google.ios.youtube/20.10.4 (iPhone16,2; U; CPU iOS 18_3_2 like Mac OS X;)"
            : clientName === "ANDROID_VR"
              ? "com.google.android.apps.youtube.vr.oculus/1.62.27 (Linux; U; Android 12L; eureka-user Build/SQ3A.220605.009.A1) gzip"
              : "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36",
      };
    } catch {
      // try next client
    }
  }
  return null;
}
