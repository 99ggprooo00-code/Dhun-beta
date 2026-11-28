import express from "express";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createServer as createViteServer } from "vite";
import {
  innerTubeClient,
  normalizeCountry,
  type SearchFilterKey,
} from "./server/innertube.ts";
import { OwnClientStreamResolver, proxyStreamRequest } from "./server/streamResolver.ts";
import { proxyFallbackAudioRequest, resolveFallbackAudio } from "./server/fallbackAudio.ts";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.DHUN_PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === "production";

const VIDEO_ID_RE = /^[A-Za-z0-9_-]{6,20}$/;
const BROWSE_ID_RE = /^[A-Za-z0-9_-]{2,80}$/;

function parseQuality(raw: unknown): "low" | "medium" | "high" {
  return raw === "low" || raw === "medium" ? raw : "high";
}

function parseSearchKind(raw: unknown): SearchFilterKey {
  if (
    raw === "songs" ||
    raw === "videos" ||
    raw === "albums" ||
    raw === "artists" ||
    raw === "playlists" ||
    raw === "all"
  ) {
    return raw;
  }
  return "songs";
}

async function startServer() {
  const app = express();
  app.disable("x-powered-by");

  const streamResolver = new OwnClientStreamResolver(innerTubeClient);

  app.get("/api/ytm/health", (_req, res) => {
    res.setHeader("Cache-Control", "no-store");
    res.json({ ok: true, service: "dhun-innertube" });
  });

  app.get("/api/ytm/home", async (req, res) => {
    try {
      const country = normalizeCountry(typeof req.query.country === "string" ? req.query.country : undefined);
      const continuation =
        typeof req.query.continuation === "string" && req.query.continuation.length <= 512
          ? req.query.continuation
          : undefined;
      const page = await innerTubeClient.homeFeedPage(country, continuation);
      res.setHeader("Cache-Control", "no-store");
      res.json(page);
    } catch (err) {
      res.status(502).json({ error: (err as Error)?.message ?? "Failed to load Home feed" });
    }
  });

  app.get("/api/ytm/search", async (req, res) => {
    try {
      const country = normalizeCountry(typeof req.query.country === "string" ? req.query.country : undefined);
      const kind = parseSearchKind(req.query.kind);
      const continuation =
        typeof req.query.continuation === "string" && req.query.continuation.length <= 512
          ? req.query.continuation
          : undefined;
      if (continuation) {
        const result = await innerTubeClient.searchContinuation(continuation, kind, country);
        res.setHeader("Cache-Control", "no-store");
        res.json(result);
        return;
      }
      const q = typeof req.query.q === "string" ? req.query.q.trim().slice(0, 200) : "";
      if (!q) {
        res.status(400).json({ error: "Missing search query 'q'" });
        return;
      }
      const result = await innerTubeClient.search(q, kind, country);
      res.setHeader("Cache-Control", "no-store");
      res.json(result);
    } catch (err) {
      res.status(502).json({ error: (err as Error)?.message ?? "Search failed" });
    }
  });

  app.get("/api/ytm/suggestions", async (req, res) => {
    try {
      const country = normalizeCountry(typeof req.query.country === "string" ? req.query.country : undefined);
      const q = typeof req.query.q === "string" ? req.query.q.trim().slice(0, 140) : "";
      if (!q) {
        res.json({ suggestions: [] });
        return;
      }
      const suggestions = await innerTubeClient.suggestions(q, country);
      res.setHeader("Cache-Control", "no-store");
      res.json({ suggestions });
    } catch {
      res.json({ suggestions: [] });
    }
  });

  app.get("/api/ytm/album/:id", async (req, res) => {
    const id = req.params.id;
    if (!BROWSE_ID_RE.test(id)) {
      res.status(400).json({ error: "Invalid album browseId" });
      return;
    }
    try {
      const country = normalizeCountry(typeof req.query.country === "string" ? req.query.country : undefined);
      const album = await innerTubeClient.albumPage(id, country);
      res.setHeader("Cache-Control", "no-store");
      res.json(album);
    } catch (err) {
      res.status(502).json({ error: (err as Error)?.message ?? "Album fetch failed" });
    }
  });

  app.get("/api/ytm/artist/:id", async (req, res) => {
    const id = req.params.id;
    if (!BROWSE_ID_RE.test(id)) {
      res.status(400).json({ error: "Invalid artist browseId" });
      return;
    }
    try {
      const country = normalizeCountry(typeof req.query.country === "string" ? req.query.country : undefined);
      const artistPage = await innerTubeClient.artistPage(id, country);
      res.setHeader("Cache-Control", "no-store");
      res.json(artistPage);
    } catch (err) {
      res.status(502).json({ error: (err as Error)?.message ?? "Artist fetch failed" });
    }
  });

  app.get("/api/ytm/playlist/:id", async (req, res) => {
    const id = req.params.id;
    if (!BROWSE_ID_RE.test(id)) {
      res.status(400).json({ error: "Invalid playlist browseId" });
      return;
    }
    try {
      const country = normalizeCountry(typeof req.query.country === "string" ? req.query.country : undefined);
      const playlist = await innerTubeClient.playlistPage(id, country);
      res.setHeader("Cache-Control", "no-store");
      res.json(playlist);
    } catch (err) {
      res.status(502).json({ error: (err as Error)?.message ?? "Playlist fetch failed" });
    }
  });

  app.get("/api/ytm/next", async (req, res) => {
    try {
      const country = normalizeCountry(typeof req.query.country === "string" ? req.query.country : undefined);
      const continuation =
        typeof req.query.continuation === "string" && req.query.continuation.length <= 512
          ? req.query.continuation
          : undefined;
      if (continuation) {
        const page = await innerTubeClient.radioQueueContinuation(continuation, country);
        res.setHeader("Cache-Control", "no-store");
        res.json(page);
        return;
      }
      const videoId = typeof req.query.videoId === "string" ? req.query.videoId : "";
      if (!VIDEO_ID_RE.test(videoId)) {
        res.status(400).json({ error: "Invalid videoId" });
        return;
      }
      const page = await innerTubeClient.radioQueuePage(videoId, country);
      res.setHeader("Cache-Control", "no-store");
      res.json(page);
    } catch (err) {
      res.status(502).json({ error: (err as Error)?.message ?? "Radio queue fetch failed" });
    }
  });

  app.get("/api/ytm/lyrics/:videoId", async (req, res) => {
    const videoId = req.params.videoId;
    if (!VIDEO_ID_RE.test(videoId)) {
      res.status(400).json({ error: "Invalid videoId" });
      return;
    }
    try {
      const country = normalizeCountry(typeof req.query.country === "string" ? req.query.country : undefined);
      const lyrics = await innerTubeClient.getLyrics(videoId, country);
      res.setHeader("Cache-Control", "no-store");
      res.json({ plainLyrics: lyrics?.plainLyrics ?? null });
    } catch {
      res.setHeader("Cache-Control", "no-store");
      res.json({ plainLyrics: null });
    }
  });

  app.get("/api/ytm/stream/:videoId", async (req, res) => {
    const videoId = req.params.videoId;
    if (!VIDEO_ID_RE.test(videoId)) {
      res.status(400).json({ error: "Invalid videoId" });
      return;
    }
    try {
      const quality = parseQuality(req.query.quality);
      const country = normalizeCountry(typeof req.query.country === "string" ? req.query.country : undefined);
      await proxyStreamRequest(req, res, streamResolver, videoId, quality, country);
    } catch (err) {
      if (!res.headersSent) {
        res.status(502).json({ error: (err as Error)?.message ?? "Stream resolution failed" });
      }
    }
  });

  app.get("/api/ytm/stream-resolve/:videoId", async (req, res) => {
    const videoId = req.params.videoId;
    if (!VIDEO_ID_RE.test(videoId)) {
      res.status(400).json({ error: "Invalid videoId" });
      return;
    }
    const quality = parseQuality(req.query.quality);
    const country = normalizeCountry(typeof req.query.country === "string" ? req.query.country : undefined);
    const forceRetry = req.query.retry === "1";
    const title = typeof req.query.title === "string" ? req.query.title.trim().slice(0, 160) : "";
    const artist = typeof req.query.artist === "string" ? req.query.artist.trim().slice(0, 160) : "";

    res.setHeader("Cache-Control", "no-store");
    try {
      await streamResolver.resolve(videoId, quality, country, forceRetry);
      const qs = new URLSearchParams({ quality, country });
      if (forceRetry) qs.set("retry", "1");
      res.json({
        ok: true,
        source: "ytm",
        isPreview: false,
        streamUrl: `/api/ytm/stream/${encodeURIComponent(videoId)}?${qs.toString()}`,
      });
      return;
    } catch (firstErr) {
      // Automatic retry once with cache refresh unless already forced
      if (!forceRetry) {
        try {
          await streamResolver.resolve(videoId, quality, country, true);
          const qs = new URLSearchParams({ quality, country, retry: "1" });
          res.json({
            ok: true,
            source: "ytm-retry",
            isPreview: false,
            streamUrl: `/api/ytm/stream/${encodeURIComponent(videoId)}?${qs.toString()}`,
          });
          return;
        } catch {
          // continue to fallback source
        }
      }

      if (title) {
        const fb = await resolveFallbackAudio(videoId, title, artist).catch(() => null);
        if (fb) {
          const qs = new URLSearchParams({ videoId, title, artist });
          res.json({
            ok: true,
            source: fb.sourceLabel,
            isPreview: fb.isPreview,
            streamUrl: `/api/ytm/stream-fallback?${qs.toString()}`,
            primaryError: (firstErr as Error)?.message ?? "Primary stream unavailable",
          });
          return;
        }
      }

      res.json({
        ok: false,
        source: "none",
        isPreview: false,
        streamUrl: null,
        error: (firstErr as Error)?.message ?? "No playable stream resolved",
      });
    }
  });

  app.get("/api/ytm/stream-fallback", async (req, res) => {
    const videoId = typeof req.query.videoId === "string" ? req.query.videoId.trim() : "";
    const title = typeof req.query.title === "string" ? req.query.title.trim().slice(0, 160) : "";
    const artist = typeof req.query.artist === "string" ? req.query.artist.trim().slice(0, 160) : "";
    if (!VIDEO_ID_RE.test(videoId) || !title) {
      res.status(400).json({ error: "Invalid videoId or missing title" });
      return;
    }
    try {
      await proxyFallbackAudioRequest(req, res, videoId, title, artist);
    } catch (err) {
      if (!res.headersSent) {
        res.status(502).json({ error: (err as Error)?.message ?? "Fallback audio stream failed" });
      }
    }
  });

  if (IS_PROD) {
    const distDir = path.resolve(__dirname, "dist");
    app.use(express.static(distDir));
    app.get("/{*path}", (_req, res) => {
      res.sendFile(path.join(distDir, "index.html"));
    });
  } else {
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false },
      appType: "spa",
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`DHUN InnerTube + Web Server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error("Failed to start DHUN server:", err);
  process.exit(1);
});
