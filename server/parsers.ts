/**
 * Pure InnerTube JSON walkers & entity parsers ported from DHUN's
 * Parsers.kt, HomeFeedParser.kt, BrowseParsers.kt, ArtistCredits.kt,
 * ArtworkUrls.kt, JsonUtils.kt, and OwnClientStreamResolver.kt.
 */

export type JsonRecord = Record<string, unknown>;

export interface ParsedArtistCredit {
  id: string;
  name: string;
  image?: string;
}

export interface ParsedTrack {
  kind: "song";
  id: string;
  title: string;
  subtitle: string;
  artist: string;
  artists: ParsedArtistCredit[];
  album: { id: string; name: string };
  year: string;
  language: string;
  duration: number;
  image: string;
  imageSmall: string;
  stream: string;
  streamQuality: string;
  hasLyrics: boolean;
  explicit: boolean;
  playCount: number;
  url: string;
}

export interface ParsedAlbum {
  kind: "album";
  id: string;
  title: string;
  artist: string;
  artists: ParsedArtistCredit[];
  year: string;
  language: string;
  songCount: number;
  duration: number;
  image: string;
  songs: ParsedTrack[];
  url: string;
}

export interface ParsedArtist {
  kind: "artist";
  id: string;
  title: string;
  image: string;
  imageSmall: string;
  description: string;
  followerCount: number;
  verified: boolean;
  dominantLanguage: string;
  dominantType: string;
  url: string;
}

export interface ParsedPlaylist {
  kind: "playlist";
  id: string;
  title: string;
  description: string;
  owner: string;
  year: string;
  language: string;
  songCount: number;
  duration: number;
  image: string;
  songs: ParsedTrack[];
  url: string;
}

export type ParsedMediaItem = ParsedTrack | ParsedAlbum | ParsedArtist | ParsedPlaylist;

export interface ParsedHomeSection {
  id: string;
  title: string;
  subtitle?: string;
  kind: "songs" | "albums" | "artists" | "playlists";
  items: ParsedMediaItem[];
}

export interface ParsedHomeFeedPage {
  sections: ParsedHomeSection[];
  quickPicks: ParsedTrack[];
  continuationToken: string | null;
}

export interface ParsedSearchResults {
  query: string;
  songs: ParsedTrack[];
  videos: ParsedTrack[];
  albums: ParsedAlbum[];
  artists: ParsedArtist[];
  playlists: ParsedPlaylist[];
  continuationToken: string | null;
}

export interface ParsedArtistPage {
  artist: ParsedArtist;
  monthlyListeners: string | null;
  songs: ParsedTrack[];
  topSongsPlaylistId: string | null;
  albums: ParsedAlbum[];
  singles: ParsedAlbum[];
  featuredPlaylists: ParsedPlaylist[];
  relatedArtists: ParsedArtist[];
}

export interface ParsedRadioQueuePage {
  tracks: ParsedTrack[];
  continuationToken: string | null;
}

export interface ParsedStreamInfo {
  videoId: string;
  audioUrl: string;
  mimeType: string;
  bitrateKbps: number | null;
  codec: string | null;
  contentLengthBytes: number | null;
  userAgent?: string;
}

/* ---------------- ArtworkUrls.kt port ----------------------------------- */

export const LIST_ARTWORK_PX = 544;
export const NOW_PLAYING_ARTWORK_PX = 1024;

const SIZED_PARAM = /w\d+-h\d+/g;
const AVATAR_PARAM = /=s\d+(-c)?/;

export function isProxyArtworkHost(url: string): boolean {
  return url.includes("googleusercontent.com") || url.includes("ggpht.com");
}

export function artworkUrlList(url: string | null | undefined, sizePx = LIST_ARTWORK_PX): string {
  if (!url || !url.trim()) return "";
  let out = url.trim();
  if (out.startsWith("//")) out = `https:${out}`;
  if (!isProxyArtworkHost(out)) return out;
  if (SIZED_PARAM.test(out)) {
    out = out.replace(SIZED_PARAM, `w${sizePx}-h${sizePx}`);
  }
  const avatarMatch = AVATAR_PARAM.exec(out);
  if (avatarMatch) {
    const crop = avatarMatch[1] ?? "";
    out = out.replace(AVATAR_PARAM, `=s${sizePx}${crop}`);
  }
  return out;
}

export function artworkUrlNowPlaying(url: string | null | undefined): string {
  return artworkUrlList(url, NOW_PLAYING_ARTWORK_PX);
}

/* ---------------- JsonUtils.kt helpers ---------------------------------- */

export function asObj(v: unknown): JsonRecord | null {
  return v !== null && typeof v === "object" && !Array.isArray(v) ? (v as JsonRecord) : null;
}

export function asArr(v: unknown): unknown[] | null {
  return Array.isArray(v) ? v : null;
}

export function obj(node: JsonRecord | null | undefined, key: string): JsonRecord | null {
  return node ? asObj(node[key]) : null;
}

export function arr(node: JsonRecord | null | undefined, key: string): unknown[] | null {
  return node ? asArr(node[key]) : null;
}

export function str(node: JsonRecord | null | undefined, key: string): string | null {
  if (!node) return null;
  const v = node[key];
  if (typeof v === "string") return v;
  if (typeof v === "number" || typeof v === "boolean") return String(v);
  return null;
}

export function num(node: JsonRecord | null | undefined, key: string): number | null {
  const s = str(node, key);
  if (s === null) return null;
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}

export function descend(root: unknown, path: string[]): unknown {
  let cur: unknown = root;
  for (const key of path) {
    if (Array.isArray(cur)) {
      const first = asObj(cur[0]);
      cur = first ? first[key] : undefined;
    } else {
      const rec = asObj(cur);
      cur = rec ? rec[key] : undefined;
    }
    if (cur === undefined || cur === null) return null;
  }
  return cur;
}

export function firstRunText(node: JsonRecord | null | undefined, ...path: string[]): string | null {
  const runs = asArr(descend(node, path));
  const first = runs ? asObj(runs[0]) : null;
  return str(first, "text");
}

export function allRunsText(node: JsonRecord | null | undefined, ...path: string[]): string | null {
  const runs = asArr(descend(node, path));
  if (!runs) return null;
  const joined = runs
    .map((r) => str(asObj(r), "text") ?? "")
    .join("")
    .trim();
  return joined.length > 0 ? joined : null;
}

export function collectObjects(node: unknown, key: string, out: JsonRecord[]): void {
  if (Array.isArray(node)) {
    for (const v of node) collectObjects(v, key, out);
    return;
  }
  const rec = asObj(node);
  if (!rec) return;
  const hit = asObj(rec[key]);
  if (hit) out.push(hit);
  for (const v of Object.values(rec)) {
    collectObjects(v, key, out);
  }
}

export function collectStringsMatching(node: unknown, regex: RegExp, out: string[]): void {
  if (Array.isArray(node)) {
    for (const v of node) collectStringsMatching(v, regex, out);
    return;
  }
  const rec = asObj(node);
  if (rec) {
    for (const v of Object.values(rec)) collectStringsMatching(v, regex, out);
    return;
  }
  if (typeof node === "string" && regex.test(node)) {
    out.push(node);
  }
}

export function hasExplicitBadge(item: JsonRecord): boolean {
  const badgesArr = arr(item, "badges");
  if (!badgesArr) return false;
  const badges: JsonRecord[] = [];
  collectObjects(badgesArr, "musicInlineBadgeRenderer", badges);
  collectObjects(badgesArr, "metadataBadgeRenderer", badges);
  return badges.some((badge) => {
    const iconType = str(obj(badge, "icon"), "iconType") ?? "";
    if (iconType.toUpperCase().includes("EXPLICIT")) return true;
    const label = descend(badge, ["accessibilityData", "accessibilityData", "label"]);
    return typeof label === "string" && label.toLowerCase() === "explicit";
  });
}

/* ---------------- ArtistCredits.kt port --------------------------------- */

const CREDIT_SEPARATORS = /(?:,|;|\/|&|\+|\bfeaturing\b|\bfeat\.?|\bft\.?|\bwith\b|\bvs\.?|\bx\b)/i;
const DURATION_REGEX = /(\d{1,3}):(\d{2})/;

function trimPunctuation(value: string): string {
  return value.replace(/^[ ,;/.\-\u2013\u2014]+|[ ,;/.\-\u2013\u2014]+$/g, "");
}

export function collectBrowseRuns(node: unknown, out: Array<{ text: string; browseId: string }>): void {
  if (Array.isArray(node)) {
    for (const v of node) collectBrowseRuns(v, out);
    return;
  }
  const rec = asObj(node);
  if (!rec) return;
  const text = str(rec, "text");
  const browseId = descend(rec, ["navigationEndpoint", "browseEndpoint", "browseId"]);
  if (text && typeof browseId === "string" && browseId) {
    out.push({ text, browseId });
  }
  for (const v of Object.values(rec)) {
    collectBrowseRuns(v, out);
  }
}

export function browseIdsOf(node: unknown): { artistId: string | null; albumId: string | null } {
  const runs: Array<{ text: string; browseId: string }> = [];
  collectBrowseRuns(node, runs);
  const artistId = runs.find((r) => r.browseId.startsWith("UC"))?.browseId ?? null;
  const albumId = runs.find((r) => r.browseId.startsWith("MPRE"))?.browseId ?? null;
  return { artistId, albumId };
}

export function linkedArtistCredits(node: unknown): ParsedArtistCredit[] {
  const runs: Array<{ text: string; browseId: string }> = [];
  collectBrowseRuns(node, runs);
  const seen = new Set<string>();
  const out: ParsedArtistCredit[] = [];
  for (const r of runs) {
    if (!r.browseId.startsWith("UC") || !r.text.trim() || seen.has(r.browseId)) continue;
    seen.add(r.browseId);
    out.push({ id: r.browseId, name: r.text.trim() });
  }
  return out;
}

export function splitArtistNames(displayName: string): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const part of displayName.split(CREDIT_SEPARATORS)) {
    const clean = trimPunctuation(part.trim());
    if (clean && !seen.has(clean)) {
      seen.add(clean);
      out.push(clean);
    }
  }
  return out;
}

export function resolveArtistCredits(
  displayName: string,
  linked: ParsedArtistCredit[],
  fallbackId: string | null,
): ParsedArtistCredit[] {
  if (!displayName.trim()) return [];
  if (linked.length > 1) {
    const names = splitArtistNames(displayName);
    const linkedNames = linked.map((c) => c.name.trim());
    const covered =
      names.length > 0 &&
      names.every((n) => linkedNames.some((l) => l.toLowerCase() === n.toLowerCase())) &&
      linkedNames.every((l) => names.some((n) => n.toLowerCase() === l.toLowerCase()));
    if (covered) return linked;
  }
  const singleId = fallbackId ?? linked[0]?.id ?? "";
  return [{ id: singleId, name: displayName.trim() }];
}

/* ---------------- Shared item helpers ----------------------------------- */

function flexColumn(item: JsonRecord, index: number): JsonRecord | null {
  const cols = arr(item, "flexColumns");
  return cols ? asObj(cols[index]) : null;
}

function columnText(item: JsonRecord, index: number): string | null {
  const col = flexColumn(item, index);
  return allRunsText(col, "musicResponsiveListItemFlexColumnRenderer", "text", "runs");
}

function searchVideoId(item: JsonRecord): string | null {
  return (
    str(obj(item, "playlistItemData"), "videoId") ??
    (typeof descend(item, ["navigationEndpoint", "watchEndpoint", "videoId"]) === "string"
      ? (descend(item, ["navigationEndpoint", "watchEndpoint", "videoId"]) as string)
      : null) ??
    (typeof descend(item, ["navigationEndpoint", "watchPlaylistEndpoint", "videoId"]) === "string"
      ? (descend(item, ["navigationEndpoint", "watchPlaylistEndpoint", "videoId"]) as string)
      : null)
  );
}

function searchBrowseId(item: JsonRecord): string | null {
  const val = descend(item, ["navigationEndpoint", "browseEndpoint", "browseId"]);
  return typeof val === "string" ? val : null;
}

function trailingDuration(item: JsonRecord): number {
  const cols = arr(item, "flexColumns");
  if (!cols) return 0;
  for (let i = cols.length - 1; i >= 0; i -= 1) {
    const col = asObj(cols[i]);
    if (!col) continue;
    const text = allRunsText(col, "musicResponsiveListItemFlexColumnRenderer", "text", "runs");
    if (!text) continue;
    const m = DURATION_REGEX.exec(text);
    if (m) return Number(m[1]) * 60 + Number(m[2]);
  }
  return 0;
}

function rawThumbnailUrl(item: JsonRecord): string {
  const paths = [
    ["thumbnail", "musicThumbnailRenderer", "thumbnail", "thumbnails"],
    ["thumbnailRenderer", "musicThumbnailRenderer", "thumbnail", "thumbnails"],
    ["thumbnail", "croppedSquareThumbnailRenderer", "thumbnail", "thumbnails"],
    ["foregroundThumbnail", "musicThumbnailRenderer", "thumbnail", "thumbnails"],
    ["thumbnail", "thumbnails"],
  ];
  for (const path of paths) {
    const thumbs = asArr(descend(item, path));
    if (thumbs && thumbs.length > 0) {
      const biggest = asObj(thumbs[thumbs.length - 1]);
      const url = str(biggest, "url");
      if (url) return url;
    }
  }
  return "";
}

function firstThumbnailsUrl(root: unknown): string {
  const queue: unknown[] = [root];
  while (queue.length > 0) {
    const current = queue.shift();
    if (Array.isArray(current)) {
      for (const v of current) queue.push(v);
      continue;
    }
    const rec = asObj(current);
    if (!rec) continue;
    const thumbs = asArr(rec.thumbnails);
    if (thumbs && thumbs.length > 0) {
      const url = str(asObj(thumbs[thumbs.length - 1]), "url");
      if (url) return url;
    }
    for (const v of Object.values(rec)) queue.push(v);
  }
  return "";
}

function headerThumbnailUrl(header: JsonRecord | null): string {
  if (!header) return "";
  const direct = rawThumbnailUrl(header);
  const resolved = direct || firstThumbnailsUrl(header);
  return resolved ? artworkUrlList(resolved) : "";
}

function splitParts(subtitle: string | null): string[] {
  if (!subtitle) return [];
  return subtitle
    .split("•")
    .map((s) => s.trim())
    .filter(Boolean);
}

function buildTrack(opts: {
  id: string;
  title: string;
  artistName: string;
  artistId: string | null;
  artists: ParsedArtistCredit[];
  albumName?: string | null;
  albumId?: string | null;
  duration?: number;
  rawThumb?: string | null;
  explicit?: boolean;
}): ParsedTrack {
  const raw = opts.rawThumb ?? "";
  const imageSmall = artworkUrlList(raw);
  const image = artworkUrlNowPlaying(raw) || imageSmall;
  const albumName = opts.albumName ?? "";
  return {
    kind: "song",
    id: opts.id,
    title: opts.title,
    subtitle: [opts.artistName, albumName].filter(Boolean).join(" • "),
    artist: opts.artistName || "Unknown artist",
    artists: opts.artists.length > 0 ? opts.artists : [{ id: opts.artistId ?? "", name: opts.artistName || "Unknown artist" }],
    album: { id: opts.albumId ?? "", name: albumName },
    year: "",
    language: "",
    duration: opts.duration ?? 0,
    image,
    imageSmall,
    stream: "",
    streamQuality: "high",
    hasLyrics: true,
    explicit: Boolean(opts.explicit),
    playCount: 0,
    url: `https://music.youtube.com/watch?v=${opts.id}`,
  };
}

function isYearToken(s: string | undefined): boolean {
  return Boolean(s && /^\d{4}$/.test(s));
}

/* ---------------- Search & Suggestions ---------------------------------- */

export function parseContinuationToken(root: JsonRecord): string | null {
  const continuations: JsonRecord[] = [];
  collectObjects(root, "nextContinuationData", continuations);
  for (const c of continuations) {
    const token = str(c, "continuation");
    if (token && token.trim()) return token;
  }
  return null;
}

export function parseSearchResults(
  query: string,
  root: JsonRecord,
  requestedKind: "songs" | "videos" | "albums" | "artists" | "playlists" | "all" = "songs",
): ParsedSearchResults {
  const items: JsonRecord[] = [];
  collectObjects(root, "musicResponsiveListItemRenderer", items);

  const songs: ParsedTrack[] = [];
  const videos: ParsedTrack[] = [];
  const artists: ParsedArtist[] = [];
  const albums: ParsedAlbum[] = [];
  const playlists: ParsedPlaylist[] = [];

  for (const item of items) {
    const title = columnText(item, 0);
    if (!title) continue;
    const subtitle = columnText(item, 1);
    const parts = splitParts(subtitle);
    const videoId = searchVideoId(item);
    const browseId = searchBrowseId(item);
    const thumbRaw = rawThumbnailUrl(item);
    const thumbList = artworkUrlList(thumbRaw);

    if (videoId) {
      const col1 = flexColumn(item, 1);
      const col2 = flexColumn(item, 2);
      const idsArtist = browseIdsOf(col1);
      const idsAlbum = browseIdsOf(col2);
      const artistName = parts[0] || "Unknown artist";
      const track = buildTrack({
        id: videoId,
        title,
        artistName,
        artistId: idsArtist.artistId,
        artists: resolveArtistCredits(artistName, linkedArtistCredits(col1), idsArtist.artistId),
        albumName: parts[1] ?? "",
        albumId: idsAlbum.albumId ?? idsArtist.albumId,
        duration: trailingDuration(item),
        rawThumb: thumbRaw,
        explicit: hasExplicitBadge(item),
      });
      if (requestedKind === "videos") {
        videos.push(track);
      } else {
        songs.push(track);
      }
    } else if (browseId && browseId.startsWith("MPRE")) {
      const col1 = flexColumn(item, 1);
      const idsArtist = browseIdsOf(col1);
      const maybeYear = parts[parts.length - 1];
      const artistName = parts.find((p) => !/^(album|ep|single)$/i.test(p) && !isYearToken(p)) ?? parts[0] ?? "";
      albums.push({
        kind: "album",
        id: browseId,
        title,
        artist: artistName,
        artists: resolveArtistCredits(artistName, linkedArtistCredits(col1), idsArtist.artistId),
        year: isYearToken(maybeYear) ? maybeYear : "",
        language: "",
        songCount: 0,
        duration: 0,
        image: thumbList,
        songs: [],
        url: `https://music.youtube.com/browse/${browseId}`,
      });
    } else if (browseId && (browseId.startsWith("VL") || browseId.startsWith("PL"))) {
      playlists.push({
        kind: "playlist",
        id: browseId,
        title,
        description: subtitle ?? "",
        owner: parts[0] ?? "YouTube Music",
        year: "",
        language: "",
        songCount: 0,
        duration: 0,
        image: thumbList,
        songs: [],
        url: `https://music.youtube.com/playlist?list=${browseId.replace(/^VL/, "")}`,
      });
    } else if (browseId && browseId.startsWith("UC")) {
      artists.push({
        kind: "artist",
        id: browseId,
        title,
        image: thumbList,
        imageSmall: thumbList,
        description: "",
        followerCount: 0,
        verified: false,
        dominantLanguage: parts.find((p) => !/^artist$/i.test(p)) ?? parts[0] ?? "Artist",
        dominantType: "Artist",
        url: `https://music.youtube.com/channel/${browseId}`,
      });
    }
  }

  return {
    query,
    songs,
    videos,
    albums,
    artists,
    playlists,
    continuationToken: parseContinuationToken(root),
  };
}

export function parseSuggestions(root: JsonRecord): string[] {
  const suggestions: JsonRecord[] = [];
  collectObjects(root, "searchSuggestionRenderer", suggestions);
  const out: string[] = [];
  const seen = new Set<string>();
  for (const s of suggestions) {
    const text = allRunsText(s, "suggestion", "runs");
    if (text && !seen.has(text)) {
      seen.add(text);
      out.push(text);
    }
  }
  return out;
}

/* ---------------- Home Feed Parser -------------------------------------- */

function parseHomeSections(root: JsonRecord): ParsedHomeSection[] {
  const shelves: JsonRecord[] = [];
  collectObjects(root, "musicCarouselShelfRenderer", shelves);
  collectObjects(root, "musicImmersiveCarouselShelfRenderer", shelves);
  collectObjects(root, "musicShelfRenderer", shelves);
  collectObjects(root, "musicPlaylistShelfRenderer", shelves);

  const sections: ParsedHomeSection[] = [];

  shelves.forEach((shelf, shelfIdx) => {
    const h = obj(shelf, "header");
    const header =
      obj(h, "musicCarouselShelfBasicHeaderRenderer") ??
      obj(h, "musicImmersiveCarouselShelfBasicHeaderRenderer") ??
      obj(h, "musicShelfBasicHeaderRenderer") ??
      obj(h, "musicPlaylistShelfBasicHeaderRenderer") ??
      obj(h, "musicResponsiveHeaderRenderer");

    const title =
      firstRunText(header, "title", "runs") ??
      allRunsText(header, "title", "runs") ??
      firstRunText(shelf, "title", "runs") ??
      allRunsText(shelf, "title", "runs") ??
      "";
    const strapline =
      firstRunText(header, "strapline", "runs") ??
      allRunsText(header, "strapline", "runs") ??
      firstRunText(shelf, "strapline", "runs") ??
      allRunsText(shelf, "strapline", "runs") ??
      undefined;

    const contents = arr(shelf, "contents");
    if (!contents) return;
    const items: ParsedMediaItem[] = [];

    for (const el of contents) {
      const itemObj = asObj(el);
      if (!itemObj) continue;
      const responsive = obj(itemObj, "musicResponsiveListItemRenderer");
      const twoRow = obj(itemObj, "musicTwoRowItemRenderer");

      if (responsive) {
        const trackTitle = columnText(responsive, 0);
        if (!trackTitle) continue;
        const subtitle = columnText(responsive, 1);
        const parts = splitParts(subtitle);
        const videoId = searchVideoId(responsive);
        const browseId = searchBrowseId(responsive);
        const thumbRaw = rawThumbnailUrl(responsive);
        const thumbList = artworkUrlList(thumbRaw);

        if (videoId) {
          const col1 = flexColumn(responsive, 1);
          const col2 = flexColumn(responsive, 2);
          const idsArtist = browseIdsOf(col1);
          const idsAlbum = browseIdsOf(col2);
          const artistName = parts[0] || "Unknown artist";
          items.push(
            buildTrack({
              id: videoId,
              title: trackTitle,
              artistName,
              artistId: idsArtist.artistId,
              artists: resolveArtistCredits(artistName, linkedArtistCredits(col1), idsArtist.artistId),
              albumName: parts[1] ?? "",
              albumId: idsAlbum.albumId ?? idsArtist.albumId,
              duration: trailingDuration(responsive),
              rawThumb: thumbRaw,
              explicit: hasExplicitBadge(responsive),
            }),
          );
        } else if (browseId && browseId.startsWith("MPRE")) {
          const maybeYear = parts[parts.length - 1];
          const artistName = parts[0] ?? "";
          items.push({
            kind: "album",
            id: browseId,
            title: trackTitle,
            artist: artistName,
            artists: artistName ? [{ id: "", name: artistName }] : [],
            year: isYearToken(maybeYear) ? maybeYear : "",
            language: "",
            songCount: 0,
            duration: 0,
            image: thumbList,
            songs: [],
            url: `https://music.youtube.com/browse/${browseId}`,
          });
        } else if (browseId && (browseId.startsWith("VL") || browseId.startsWith("PL"))) {
          items.push({
            kind: "playlist",
            id: browseId,
            title: trackTitle,
            description: subtitle ?? "",
            owner: parts[0] ?? "YouTube Music",
            year: "",
            language: "",
            songCount: 0,
            duration: 0,
            image: thumbList,
            songs: [],
            url: `https://music.youtube.com/playlist?list=${browseId.replace(/^VL/, "")}`,
          });
        } else if (browseId && browseId.startsWith("UC")) {
          items.push({
            kind: "artist",
            id: browseId,
            title: trackTitle,
            image: thumbList,
            imageSmall: thumbList,
            description: "",
            followerCount: 0,
            verified: false,
            dominantLanguage: parts[0] ?? "Artist",
            dominantType: "Artist",
            url: `https://music.youtube.com/channel/${browseId}`,
          });
        }
      } else if (twoRow) {
        const itemTitle = firstRunText(twoRow, "title", "runs") ?? allRunsText(twoRow, "title", "runs");
        if (!itemTitle) continue;
        const subtitle = allRunsText(twoRow, "subtitle", "runs");
        const parts = splitParts(subtitle);
        const videoId =
          (typeof descend(twoRow, ["navigationEndpoint", "watchEndpoint", "videoId"]) === "string"
            ? (descend(twoRow, ["navigationEndpoint", "watchEndpoint", "videoId"]) as string)
            : null) ??
          (typeof descend(twoRow, ["onTap", "watchEndpoint", "videoId"]) === "string"
            ? (descend(twoRow, ["onTap", "watchEndpoint", "videoId"]) as string)
            : null);
        const browseId =
          (typeof descend(twoRow, ["navigationEndpoint", "browseEndpoint", "browseId"]) === "string"
            ? (descend(twoRow, ["navigationEndpoint", "browseEndpoint", "browseId"]) as string)
            : null) ??
          (typeof descend(twoRow, ["onTap", "browseEndpoint", "browseId"]) === "string"
            ? (descend(twoRow, ["onTap", "browseEndpoint", "browseId"]) as string)
            : null);
        const thumbRaw = rawThumbnailUrl(twoRow) || firstThumbnailsUrl(twoRow);
        const thumbList = artworkUrlList(thumbRaw);

        if (videoId) {
          const subNode = obj(twoRow, "subtitle");
          const ids = browseIdsOf(subNode);
          const artistName = parts[0] || "Unknown artist";
          items.push(
            buildTrack({
              id: videoId,
              title: itemTitle,
              artistName,
              artistId: ids.artistId,
              artists: resolveArtistCredits(artistName, linkedArtistCredits(subNode), ids.artistId),
              albumName: parts[1] ?? "",
              albumId: ids.albumId,
              rawThumb: thumbRaw,
              explicit: hasExplicitBadge(twoRow),
            }),
          );
        } else if (browseId && browseId.startsWith("MPRE")) {
          const maybeYear = parts[parts.length - 1];
          const artistName = parts.find((p) => !/^(album|ep|single)$/i.test(p) && !isYearToken(p)) ?? parts[0] ?? "";
          items.push({
            kind: "album",
            id: browseId,
            title: itemTitle,
            artist: artistName,
            artists: artistName ? [{ id: "", name: artistName }] : [],
            year: isYearToken(maybeYear) ? maybeYear : "",
            language: "",
            songCount: 0,
            duration: 0,
            image: thumbList,
            songs: [],
            url: `https://music.youtube.com/browse/${browseId}`,
          });
        } else if (browseId && browseId.startsWith("UC")) {
          items.push({
            kind: "artist",
            id: browseId,
            title: itemTitle,
            image: thumbList,
            imageSmall: thumbList,
            description: "",
            followerCount: 0,
            verified: false,
            dominantLanguage: parts[0] ?? "Artist",
            dominantType: "Artist",
            url: `https://music.youtube.com/channel/${browseId}`,
          });
        } else if (browseId) {
          items.push({
            kind: "playlist",
            id: browseId,
            title: itemTitle,
            description: subtitle ?? "",
            owner: parts[0] ?? "YouTube Music",
            year: "",
            language: "",
            songCount: 0,
            duration: 0,
            image: thumbList,
            songs: [],
            url: `https://music.youtube.com/browse/${browseId}`,
          });
        }
      }
    }

    if (items.length > 0) {
      const hasSongs = items.some((i) => i.kind === "song");
      const hasAlbums = items.every((i) => i.kind === "album");
      const hasArtists = items.every((i) => i.kind === "artist");
      const kind = hasSongs ? "songs" : hasAlbums ? "albums" : hasArtists ? "artists" : "playlists";
      sections.push({
        id: `shelf_${shelfIdx}_${(title || "rec").toLowerCase().replace(/[^a-z0-9]+/g, "_")}`,
        title: title.trim() || "Recommended",
        subtitle: strapline,
        kind,
        items,
      });
    }
  });

  return sections;
}

function homeListContinuation(list: JsonRecord): string | null {
  for (const entry of arr(list, "continuations") ?? []) {
    const token = str(obj(asObj(entry), "nextContinuationData"), "continuation");
    if (token && token.trim()) return token;
  }
  for (const entry of arr(list, "contents") ?? []) {
    const item = obj(asObj(entry), "continuationItemRenderer");
    if (!item) continue;
    const token =
      str(obj(obj(item, "continuationEndpoint"), "continuationCommand"), "token") ??
      str(obj(obj(obj(obj(item, "button"), "buttonRenderer"), "command"), "continuationCommand"), "token");
    if (token && token.trim()) return token;
  }
  return null;
}

function extractQuickPicks(sections: ParsedHomeSection[]): ParsedTrack[] {
  const qpSection = sections.find((s) => s.title.toLowerCase().includes("quick picks"));
  if (qpSection) {
    const tracks = qpSection.items.filter((i): i is ParsedTrack => i.kind === "song");
    if (tracks.length > 0) return tracks.slice(0, 12);
  }
  const allTracks: ParsedTrack[] = [];
  const seen = new Set<string>();
  for (const s of sections) {
    for (const item of s.items) {
      if (item.kind === "song" && !seen.has(item.id)) {
        seen.add(item.id);
        allTracks.push(item);
      }
    }
  }
  return allTracks.slice(0, 12);
}

function finalizeHomePage(sections: ParsedHomeSection[], continuationToken: string | null): ParsedHomeFeedPage {
  return {
    sections,
    quickPicks: extractQuickPicks(sections),
    continuationToken,
  };
}

export function parseHomeFeedPage(root: JsonRecord): ParsedHomeFeedPage {
  const continuationContents = obj(root, "continuationContents");
  const sectionListCont = obj(continuationContents, "sectionListContinuation");
  if (sectionListCont) {
    return finalizeHomePage(parseHomeSections(sectionListCont), homeListContinuation(sectionListCont));
  }

  for (const [contKey, rendererKey] of [
    ["musicShelfContinuation", "musicShelfRenderer"],
    ["musicPlaylistShelfContinuation", "musicPlaylistShelfRenderer"],
    ["musicCarouselShelfContinuation", "musicCarouselShelfRenderer"],
    ["musicImmersiveCarouselShelfContinuation", "musicImmersiveCarouselShelfRenderer"],
  ] as const) {
    const contShelf = obj(continuationContents, contKey);
    if (contShelf) {
      return finalizeHomePage(
        parseHomeSections({ [rendererKey]: contShelf }),
        homeListContinuation(contShelf),
      );
    }
  }

  const contents = obj(root, "contents");
  for (const [contKey, rendererKey] of [
    ["musicShelfContinuation", "musicShelfRenderer"],
    ["musicPlaylistShelfContinuation", "musicPlaylistShelfRenderer"],
    ["musicCarouselShelfContinuation", "musicCarouselShelfRenderer"],
    ["musicImmersiveCarouselShelfContinuation", "musicImmersiveCarouselShelfRenderer"],
    ["musicShelfRenderer", "musicShelfRenderer"],
    ["musicPlaylistShelfRenderer", "musicPlaylistShelfRenderer"],
    ["musicCarouselShelfRenderer", "musicCarouselShelfRenderer"],
    ["musicImmersiveCarouselShelfRenderer", "musicImmersiveCarouselShelfRenderer"],
  ] as const) {
    const shelf = obj(contents, contKey);
    if (shelf) {
      return finalizeHomePage(parseHomeSections({ [rendererKey]: shelf }), homeListContinuation(shelf));
    }
  }

  if (contents && arr(contents, "contents")) {
    const sections = parseHomeSections({ musicShelfRenderer: contents });
    const cont = homeListContinuation(contents);
    if (sections.length > 0 || cont) return finalizeHomePage(sections, cont);
  }

  const rootContentsArr = arr(root, "contents");
  if (rootContentsArr) {
    const sections = parseHomeSections({ musicShelfRenderer: { contents: rootContentsArr } });
    const cont = homeListContinuation({ contents: rootContentsArr });
    if (sections.length > 0 || cont) return finalizeHomePage(sections, cont);
  }

  const contentsSectionList = obj(contents, "sectionListRenderer");
  if (contentsSectionList) {
    return finalizeHomePage(parseHomeSections(contentsSectionList), homeListContinuation(contentsSectionList));
  }

  const browse =
    obj(contents, "singleColumnBrowseResultsRenderer") ?? obj(contents, "twoColumnBrowseResultsRenderer");
  if (browse) {
    const tabs = (arr(browse, "tabs") ?? []).map((t) => obj(asObj(t), "tabRenderer")).filter(Boolean) as JsonRecord[];
    const selected = tabs.find((t) => str(t, "selected") === "true") ?? tabs[0];
    const tabSectionList = obj(obj(selected, "content"), "sectionListRenderer");
    if (tabSectionList) {
      return finalizeHomePage(parseHomeSections(tabSectionList), homeListContinuation(tabSectionList));
    }
    const directSection = obj(browse, "sectionListRenderer");
    if (directSection) {
      return finalizeHomePage(parseHomeSections(directSection), homeListContinuation(directSection));
    }
    const browseArr = arr(browse, "contents");
    if (browseArr) {
      const synth = { contents: browseArr };
      return finalizeHomePage(parseHomeSections(synth), homeListContinuation(synth));
    }
    const nested = obj(browse, "contents");
    const nestedSection = obj(nested, "sectionListRenderer");
    if (nestedSection) {
      return finalizeHomePage(parseHomeSections(nestedSection), homeListContinuation(nestedSection));
    }
  }

  const rootSectionList = obj(root, "sectionListRenderer");
  if (rootSectionList) {
    return finalizeHomePage(parseHomeSections(rootSectionList), homeListContinuation(rootSectionList));
  }

  // Fallback for onResponseReceivedActions / Endpoints / Commands
  const actions: JsonRecord[] = [];
  for (const key of ["onResponseReceivedActions", "onResponseReceivedEndpoints", "onResponseReceivedCommands"]) {
    for (const entry of arr(root, key) ?? []) {
      const rec = asObj(entry);
      if (!rec) continue;
      const cmd = obj(rec, "appendContinuationItemsAction") ?? obj(rec, "reloadContinuationItemsCommand");
      if (cmd && arr(cmd, "continuationItems")) actions.push(cmd);
    }
  }
  if (actions.length > 0) {
    const mergedSections: ParsedHomeSection[] = [];
    let lastCont: string | null = null;
    for (const cmd of actions) {
      const items = arr(cmd, "continuationItems") ?? [];
      const synth = { contents: items };
      const secs = parseHomeSections(synth);
      if (secs.length > 0) {
        mergedSections.push(...secs);
        lastCont = homeListContinuation(synth) ?? lastCont;
      }
    }
    if (mergedSections.length > 0 || lastCont) {
      return finalizeHomePage(mergedSections, lastCont);
    }
  }

  return finalizeHomePage([], null);
}

/* ---------------- Browse Pages (Artist / Album / Playlist) -------------- */

function browseSectionContents(root: JsonRecord): JsonRecord[] {
  for (const path of [
    ["contents", "singleColumnBrowseResultsRenderer", "tabs"],
    ["contents", "twoColumnBrowseResultsRenderer", "tabs"],
  ]) {
    const tabs = asArr(descend(root, path));
    if (!tabs) continue;
    for (const tab of tabs) {
      const renderer = obj(asObj(tab), "tabRenderer");
      const contents = asArr(descend(renderer, ["content", "sectionListRenderer", "contents"]));
      if (contents && contents.length > 0) {
        return contents.map(asObj).filter(Boolean) as JsonRecord[];
      }
    }
  }
  const secondary = asArr(
    descend(root, ["contents", "twoColumnBrowseResultsRenderer", "secondaryContents", "sectionListRenderer", "contents"]),
  );
  if (secondary && secondary.length > 0) {
    return secondary.map(asObj).filter(Boolean) as JsonRecord[];
  }
  const wrapped: JsonRecord[] = [];
  for (const key of ["musicShelfRenderer", "musicCarouselShelfRenderer", "musicPlaylistShelfRenderer"]) {
    const found: JsonRecord[] = [];
    collectObjects(root, key, found);
    for (const f of found) wrapped.push({ [key]: f });
  }
  return wrapped;
}

function pageHeader(root: JsonRecord): JsonRecord | null {
  const header = obj(root, "header");
  let rootHeader =
    obj(header, "musicImmersiveHeaderRenderer") ??
    obj(header, "musicVisualHeaderRenderer") ??
    obj(header, "musicResponsiveHeaderRenderer") ??
    obj(header, "musicDetailHeaderRenderer") ??
    obj(header, "musicPlaylistHeaderRenderer");

  if (!rootHeader) {
    const editable = obj(header, "musicEditablePlaylistDetailHeaderRenderer");
    if (editable) {
      for (const v of Object.values(editable)) {
        const inner = obj(asObj(v), "musicResponsiveHeaderRenderer");
        if (inner) {
          rootHeader = inner;
          break;
        }
      }
    }
  }
  if (rootHeader) {
    return obj(rootHeader, "musicResponsiveHeaderRenderer") ?? rootHeader;
  }
  for (const section of browseSectionContents(root)) {
    const mr = obj(section, "musicResponsiveHeaderRenderer");
    if (mr) return mr;
    const md = obj(section, "musicDetailHeaderRenderer");
    if (md) return obj(md, "musicResponsiveHeaderRenderer") ?? md;
    const mi = obj(section, "musicImmersiveHeaderRenderer");
    if (mi) return mi;
    const mv = obj(section, "musicVisualHeaderRenderer");
    if (mv) return mv;
    const mp = obj(section, "musicPlaylistHeaderRenderer");
    if (mp) return mp;
  }
  return null;
}

function parseBrowseSongRow(
  item: JsonRecord,
  fallbackArtist: string | null = null,
  fallbackThumbnail: string | null = null,
): ParsedTrack | null {
  const videoId = searchVideoId(item);
  if (!videoId) return null;
  const title = columnText(item, 0);
  if (!title) return null;
  const subtitle = columnText(item, 1);
  const parts = splitParts(subtitle);
  const col1 = flexColumn(item, 1);
  const col2 = flexColumn(item, 2);
  const idsCol1 = browseIdsOf(col1);
  const idsCol2 = browseIdsOf(col2);
  const artistName = (parts[0] && parts[0].trim()) || fallbackArtist || "Unknown artist";
  const artistId = idsCol1.artistId ?? idsCol2.artistId;
  const rowThumbRaw = rawThumbnailUrl(item);
  return buildTrack({
    id: videoId,
    title,
    artistName,
    artistId,
    artists: resolveArtistCredits(artistName, linkedArtistCredits(col1), artistId),
    albumName: parts[1] ?? "",
    albumId: idsCol2.albumId ?? idsCol1.albumId,
    duration: trailingDuration(item),
    rawThumb: rowThumbRaw || fallbackThumbnail || "",
    explicit: hasExplicitBadge(item),
  });
}

function parseCarouselCard(twoRow: JsonRecord): ParsedMediaItem | null {
  const title = firstRunText(twoRow, "title", "runs") ?? allRunsText(twoRow, "title", "runs");
  if (!title) return null;
  const subtitle = allRunsText(twoRow, "subtitle", "runs");
  const parts = splitParts(subtitle);
  const browseId =
    (typeof descend(twoRow, ["navigationEndpoint", "browseEndpoint", "browseId"]) === "string"
      ? (descend(twoRow, ["navigationEndpoint", "browseEndpoint", "browseId"]) as string)
      : null) ??
    (typeof descend(twoRow, ["onTap", "browseEndpoint", "browseId"]) === "string"
      ? (descend(twoRow, ["onTap", "browseEndpoint", "browseId"]) as string)
      : null);
  if (!browseId) return null;
  const thumb = artworkUrlList(rawThumbnailUrl(twoRow) || firstThumbnailsUrl(twoRow));

  if (browseId.startsWith("MPRE")) {
    const maybeYear = parts[parts.length - 1];
    const artistName = parts.find((p) => !/^(album|ep|single)$/i.test(p) && !isYearToken(p)) ?? parts[0] ?? "";
    return {
      kind: "album",
      id: browseId,
      title,
      artist: artistName,
      artists: artistName ? [{ id: "", name: artistName }] : [],
      year: isYearToken(maybeYear) ? maybeYear : "",
      language: "",
      songCount: 0,
      duration: 0,
      image: thumb,
      songs: [],
      url: `https://music.youtube.com/browse/${browseId}`,
    };
  }
  if (browseId.startsWith("VL") || browseId.startsWith("PL")) {
    return {
      kind: "playlist",
      id: browseId,
      title,
      description: subtitle ?? "",
      owner: parts[0] ?? "YouTube Music",
      year: "",
      language: "",
      songCount: 0,
      duration: 0,
      image: thumb,
      songs: [],
      url: `https://music.youtube.com/playlist?list=${browseId.replace(/^VL/, "")}`,
    };
  }
  if (browseId.startsWith("UC")) {
    return {
      kind: "artist",
      id: browseId,
      title,
      image: thumb,
      imageSmall: thumb,
      description: "",
      followerCount: 0,
      verified: false,
      dominantLanguage: parts[0] ?? "Artist",
      dominantType: "Artist",
      url: `https://music.youtube.com/channel/${browseId}`,
    };
  }
  return null;
}

export function parseArtistPage(root: JsonRecord, browseId: string): ParsedArtistPage {
  const header = pageHeader(root);
  const name = firstRunText(header, "title", "runs") ?? "Artist";
  const thumb = headerThumbnailUrl(header);
  const secondSubtitle = allRunsText(header, "secondSubtitle", "runs");
  const monthlyListeners =
    secondSubtitle && secondSubtitle.toLowerCase().includes("monthly listeners") ? secondSubtitle : null;

  const descriptions: JsonRecord[] = [];
  collectObjects(root, "musicDescriptionShelfRenderer", descriptions);
  const about = descriptions.map((d) => allRunsText(d, "description", "runs")).find(Boolean) ?? "";

  const topSongs: ParsedTrack[] = [];
  let topSongsPlaylistId: string | null = null;
  const albums: ParsedAlbum[] = [];
  const singles: ParsedAlbum[] = [];
  const featuredPlaylists: ParsedPlaylist[] = [];
  const relatedArtists: ParsedArtist[] = [];

  for (const section of browseSectionContents(root)) {
    const shelf = obj(section, "musicShelfRenderer");
    if (shelf) {
      const songs = (arr(shelf, "contents") ?? [])
        .map((c) => obj(asObj(c), "musicResponsiveListItemRenderer"))
        .filter((x): x is JsonRecord => Boolean(x))
        .map((r) => parseBrowseSongRow(r, name))
        .filter((t): t is ParsedTrack => Boolean(t));
      if (songs.length > 0) {
        topSongs.push(...songs);
        if (!topSongsPlaylistId) {
          const bid = descend(shelf, ["bottomEndpoint", "browseEndpoint", "browseId"]);
          if (typeof bid === "string") topSongsPlaylistId = bid;
        }
      }
      continue;
    }

    const carousel = obj(section, "musicCarouselShelfRenderer");
    if (!carousel) continue;
    const h = obj(carousel, "header");
    const cHeader =
      obj(h, "musicCarouselShelfBasicHeaderRenderer") ?? obj(h, "musicImmersiveCarouselShelfBasicHeaderRenderer");
    const cTitle = (firstRunText(cHeader, "title", "runs") ?? allRunsText(cHeader, "title", "runs") ?? "").toLowerCase();

    const cards = (arr(carousel, "contents") ?? [])
      .map((c) => obj(asObj(c), "musicTwoRowItemRenderer"))
      .filter((x): x is JsonRecord => Boolean(x))
      .map((r) => parseCarouselCard(r))
      .filter((m): m is ParsedMediaItem => Boolean(m));

    if (cTitle.includes("single") || cTitle.includes("ep")) {
      singles.push(...cards.filter((c): c is ParsedAlbum => c.kind === "album"));
    } else if (cTitle.includes("album")) {
      albums.push(...cards.filter((c): c is ParsedAlbum => c.kind === "album"));
    } else if (cTitle.includes("fans") || cTitle.includes("similar")) {
      relatedArtists.push(...cards.filter((c): c is ParsedArtist => c.kind === "artist"));
    } else if (cTitle.includes("featured") || cTitle.includes("playlist")) {
      featuredPlaylists.push(...cards.filter((c): c is ParsedPlaylist => c.kind === "playlist"));
    } else {
      albums.push(...cards.filter((c): c is ParsedAlbum => c.kind === "album"));
      relatedArtists.push(...cards.filter((c): c is ParsedArtist => c.kind === "artist"));
      featuredPlaylists.push(...cards.filter((c): c is ParsedPlaylist => c.kind === "playlist"));
    }
  }

  const dedupe = <T extends { id: string }>(list: T[]): T[] => {
    const seen = new Set<string>();
    return list.filter((item) => {
      if (seen.has(item.id)) return false;
      seen.add(item.id);
      return true;
    });
  };

  return {
    artist: {
      kind: "artist",
      id: browseId,
      title: name,
      image: artworkUrlNowPlaying(thumb) || thumb,
      imageSmall: thumb,
      description: about,
      followerCount: 0,
      verified: false,
      dominantLanguage: monthlyListeners ?? "Artist",
      dominantType: "Artist",
      url: `https://music.youtube.com/channel/${browseId}`,
    },
    monthlyListeners,
    songs: dedupe(topSongs),
    topSongsPlaylistId,
    albums: dedupe(albums),
    singles: dedupe(singles),
    featuredPlaylists: dedupe(featuredPlaylists),
    relatedArtists: dedupe(relatedArtists),
  };
}

export function parseAlbumPage(root: JsonRecord, browseId: string): ParsedAlbum {
  const header = pageHeader(root);
  const title = firstRunText(header, "title", "runs") ?? "Album";
  const coverUrl = headerThumbnailUrl(header);

  const subtitleRuns: Array<{ text: string; browseId: string }> = [];
  collectBrowseRuns(obj(header, "subtitle"), subtitleRuns);
  const artistRun = subtitleRuns.find((r) => r.browseId.startsWith("UC"));
  const subtitleText = allRunsText(header, "subtitle", "runs");
  const subtitleParts = splitParts(subtitleText);
  const artistName = artistRun?.text ?? subtitleParts[0] ?? "Unknown artist";
  const year = [...subtitleParts].reverse().find((p) => isYearToken(p)) ?? "";

  const tracksRaw: ParsedTrack[] = [];
  for (const section of browseSectionContents(root)) {
    const shelf = obj(section, "musicShelfRenderer");
    if (!shelf) continue;
    for (const c of arr(shelf, "contents") ?? []) {
      const row = obj(asObj(c), "musicResponsiveListItemRenderer");
      if (!row) continue;
      const track = parseBrowseSongRow(row, artistName, coverUrl);
      if (track) {
        if (!track.album.id) track.album = { id: browseId, name: title };
        tracksRaw.push(track);
      }
    }
  }
  if (tracksRaw.length === 0) {
    const allRows: JsonRecord[] = [];
    collectObjects(root, "musicResponsiveListItemRenderer", allRows);
    for (const row of allRows) {
      const track = parseBrowseSongRow(row, artistName, coverUrl);
      if (track) {
        if (!track.album.id) track.album = { id: browseId, name: title };
        tracksRaw.push(track);
      }
    }
  }

  const seen = new Set<string>();
  const songs = tracksRaw.filter((t) => {
    if (seen.has(t.id)) return false;
    seen.add(t.id);
    return true;
  });

  const totalDuration = songs.reduce((acc, s) => acc + (s.duration || 0), 0);

  return {
    kind: "album",
    id: browseId,
    title,
    artist: artistName,
    artists: [{ id: artistRun?.browseId ?? "", name: artistName }],
    year,
    language: "",
    songCount: songs.length,
    duration: totalDuration,
    image: artworkUrlNowPlaying(coverUrl) || coverUrl,
    songs,
    url: `https://music.youtube.com/browse/${browseId}`,
  };
}

export function parsePlaylistPage(root: JsonRecord, browseId: string): ParsedPlaylist {
  const header = pageHeader(root);
  const title = firstRunText(header, "title", "runs") ?? "Playlist";
  const coverUrl = headerThumbnailUrl(header);
  const subtitleText = allRunsText(header, "subtitle", "runs");
  const parts = splitParts(subtitleText);
  const author = parts[0] ?? "YouTube Music";

  const descriptions: JsonRecord[] = [];
  collectObjects(root, "musicDescriptionShelfRenderer", descriptions);
  const description =
    allRunsText(obj(header, "description"), "description", "runs") ??
    allRunsText(obj(header, "description"), "runs") ??
    descriptions.map((d) => allRunsText(d, "description", "runs")).find(Boolean) ??
    "";

  const shelfRows: JsonRecord[] = [];
  collectObjects(root, "musicPlaylistShelfRenderer", shelfRows);
  const tracksRaw: ParsedTrack[] = [];
  for (const shelf of shelfRows) {
    for (const c of arr(shelf, "contents") ?? []) {
      const row = obj(asObj(c), "musicResponsiveListItemRenderer");
      if (!row) continue;
      const track = parseBrowseSongRow(row, author, coverUrl);
      if (track) tracksRaw.push(track);
    }
  }
  if (tracksRaw.length === 0) {
    for (const section of browseSectionContents(root)) {
      const shelf = obj(section, "musicShelfRenderer");
      if (!shelf) continue;
      for (const c of arr(shelf, "contents") ?? []) {
        const row = obj(asObj(c), "musicResponsiveListItemRenderer");
        if (!row) continue;
        const track = parseBrowseSongRow(row, author, coverUrl);
        if (track) tracksRaw.push(track);
      }
    }
  }

  const seen = new Set<string>();
  const songs = tracksRaw.filter((t) => {
    if (seen.has(t.id)) return false;
    seen.add(t.id);
    return true;
  });

  return {
    kind: "playlist",
    id: browseId,
    title,
    description,
    owner: author,
    year: "",
    language: "",
    songCount: songs.length,
    duration: songs.reduce((acc, s) => acc + (s.duration || 0), 0),
    image: artworkUrlNowPlaying(coverUrl) || coverUrl,
    songs,
    url: `https://music.youtube.com/playlist?list=${browseId.replace(/^VL/, "")}`,
  };
}

/* ---------------- /next Radio Queue & Lyrics ---------------------------- */

export function parseRelatedTracks(root: JsonRecord): ParsedTrack[] {
  const panels: JsonRecord[] = [];
  collectObjects(root, "playlistPanelVideoRenderer", panels);
  const out: ParsedTrack[] = [];

  for (const p of panels) {
    const id = str(p, "videoId");
    const title = firstRunText(p, "title", "runs");
    if (!id || !title) continue;
    const bylineNode = descend(p, ["longBylineText", "runs"]);
    const bylineText = allRunsText(p, "longBylineText", "runs");
    const parts = splitParts(bylineText);
    const lenText = firstRunText(p, "lengthText", "runs");
    const lenMatch = lenText ? DURATION_REGEX.exec(lenText) : null;
    const duration = lenMatch ? Number(lenMatch[1]) * 60 + Number(lenMatch[2]) : 0;
    const ids = browseIdsOf(bylineNode);
    const artistName = parts[0] || "Unknown artist";
    const thumbs = asArr(descend(p, ["thumbnail", "thumbnails"]));
    const rawThumb = thumbs && thumbs.length > 0 ? str(asObj(thumbs[thumbs.length - 1]), "url") ?? "" : "";

    out.push(
      buildTrack({
        id,
        title,
        artistName,
        artistId: ids.artistId,
        artists: resolveArtistCredits(artistName, linkedArtistCredits(bylineNode), ids.artistId),
        albumName: parts[1] ?? "",
        albumId: ids.albumId,
        duration,
        rawThumb,
        explicit: hasExplicitBadge(p),
      }),
    );
  }
  return out;
}

export function parseRadioContinuationToken(root: JsonRecord): string | null {
  const panels: JsonRecord[] = [];
  collectObjects(root, "playlistPanelRenderer", panels);
  for (const panel of panels) {
    for (const c of arr(panel, "continuations") ?? []) {
      const token = str(obj(asObj(c), "nextRadioContinuationData"), "continuation");
      if (token && token.trim()) return token;
    }
  }
  const tokens: JsonRecord[] = [];
  collectObjects(root, "nextRadioContinuationData", tokens);
  for (const t of tokens) {
    const token = str(t, "continuation");
    if (token && token.trim()) return token;
  }
  return null;
}

export function parseRadioQueuePage(root: JsonRecord): ParsedRadioQueuePage {
  return {
    tracks: parseRelatedTracks(root),
    continuationToken: parseRadioContinuationToken(root),
  };
}

export function parseLyricsBrowseId(root: JsonRecord): string | null {
  const found: string[] = [];
  collectStringsMatching(root, /^MPLYt_/, found);
  return found[0] ?? null;
}

export function parseLyricsBrowse(root: JsonRecord): { plainLyrics: string } | null {
  const shelves: JsonRecord[] = [];
  collectObjects(root, "musicDescriptionShelfRenderer", shelves);
  const text = shelves.map((s) => allRunsText(s, "description", "runs")).find(Boolean);
  return text ? { plainLyrics: text } : null;
}

/* ---------------- Player / Stream Extraction ---------------------------- */

export function hasAnyFormat(root: JsonRecord): boolean {
  const streaming = obj(root, "streamingData");
  if (!streaming) return false;
  return (arr(streaming, "adaptiveFormats")?.length ?? 0) > 0 || (arr(streaming, "formats")?.length ?? 0) > 0;
}

export function checkPlayability(root: JsonRecord): { ok: true; root: JsonRecord } | { ok: false; status: string; reason: string } {
  const playability = obj(root, "playabilityStatus");
  const status = str(playability, "status") ?? "UNKNOWN";
  const screen = obj(obj(playability, "errorScreen"), "playerErrorMessageRenderer");
  const reasons = [
    str(playability, "reason"),
    str(obj(screen, "reason"), "simpleText") ?? allRunsText(screen, "reason", "runs"),
    str(obj(screen, "subreason"), "simpleText") ?? allRunsText(screen, "subreason", "runs"),
  ].filter((x): x is string => Boolean(x && x.trim()));
  const reason = [...new Set(reasons)].join("; ") || status;

  if (status === "OK") return { ok: true, root };
  if (status === "LIVE_STREAM_OFFLINE" && hasAnyFormat(root)) return { ok: true, root };
  return { ok: false, status, reason };
}

export function parseStreamInfo(
  videoId: string,
  root: JsonRecord,
  quality: "low" | "medium" | "high" = "high",
): ParsedStreamInfo {
  const streaming = obj(root, "streamingData");
  const adaptive = (arr(streaming, "adaptiveFormats") ?? []).map(asObj).filter(Boolean) as JsonRecord[];
  const progressive = (arr(streaming, "formats") ?? []).map(asObj).filter(Boolean) as JsonRecord[];

  const urlOf = (f: JsonRecord): string => {
    const u = str(f, "url");
    return u && u.length > 0 ? u : "";
  };
  const mimeOf = (f: JsonRecord): string => str(f, "mimeType") ?? "";
  const bitrateOf = (f: JsonRecord): number => num(f, "bitrate") ?? 0;

  const audio = adaptive.filter((f) => mimeOf(f).startsWith("audio") && urlOf(f));
  const muxed = progressive.filter((f) => {
    if (!urlOf(f)) return false;
    const m = mimeOf(f);
    return m.includes("mp4a") || m.includes("opus");
  });

  const pick = (formats: JsonRecord[]): JsonRecord | null => {
    if (formats.length === 0) return null;
    const target = quality === "low" ? 64_000 : quality === "medium" ? 128_000 : Number.MAX_SAFE_INTEGER;
    const under = formats.filter((f) => bitrateOf(f) <= target);
    if (under.length > 0) {
      return under.reduce((best, cur) => (bitrateOf(cur) > bitrateOf(best) ? cur : best), under[0]);
    }
    return formats.reduce((lowest, cur) => (bitrateOf(cur) < bitrateOf(lowest) ? cur : lowest), formats[0]);
  };

  const best = pick(audio) ?? pick(muxed);
  if (!best) {
    if (adaptive.length === 0 && progressive.length === 0) {
      throw new Error("No formats in player response (streamingData empty)");
    }
    const anyDirect = adaptive.some((f) => urlOf(f)) || progressive.some((f) => urlOf(f));
    if (!anyDirect) {
      throw new Error(`All ${adaptive.length + progressive.length} formats lack direct URLs`);
    }
    throw new Error("No audio-capable format with a direct URL");
  }

  const mimeRaw = mimeOf(best);
  const codecPart = mimeRaw.includes("codecs=") ? mimeRaw.split("codecs=")[1].replace(/"/g, "").trim() : "";
  const bitrateBps = bitrateOf(best);
  const contentLen = num(best, "contentLength");

  return {
    videoId,
    audioUrl: urlOf(best),
    mimeType: mimeRaw.split(";")[0].trim() || "audio/mp4",
    bitrateKbps: bitrateBps > 0 ? Math.round(bitrateBps / 1000) : null,
    codec: codecPart || null,
    contentLengthBytes: contentLen && contentLen > 0 ? contentLen : null,
  };
}
