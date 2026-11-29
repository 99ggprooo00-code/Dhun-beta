import type { HomeSection, LibraryData, MediaItem, Song } from "../types/dhun";

export interface ListeningProfile {
  topArtists: string[];
  topArtistSet: Set<string>;
  seedTrack: Song | null;
  seedQuery: string;
  heardIds: Set<string>;
}

/**
 * Analyzes recently played history & liked songs to extract artist affinity,
 * heard track IDs, and a fresh InnerTube recommendation seed.
 */
export function buildListeningProfile(library: LibraryData): ListeningProfile {
  const artistScores = new Map<string, { displayName: string; score: number }>();
  const heardIds = new Set<string>();

  let seedTrack: Song | null = null;

  // Weight recent plays by recency (newest = highest weight)
  library.history.forEach((entry, idx) => {
    heardIds.add(entry.id);
    const song = library.snapshots[entry.id];
    if (!song || song.demo) return;
    if (!seedTrack) seedTrack = song;

    const recencyWeight = Math.max(1, 14 - idx * 0.6);
    const names = song.artists.length > 0
      ? song.artists.map((a) => a.name).filter(Boolean)
      : song.artist
        ? [song.artist]
        : [];
    for (const rawName of names) {
      const key = rawName.trim().toLowerCase();
      if (!key || key === "unknown artist") continue;
      const prev = artistScores.get(key);
      artistScores.set(key, {
        displayName: prev?.displayName ?? rawName.trim(),
        score: (prev?.score ?? 0) + recencyWeight,
      });
    }
  });

  // Add affinity from liked songs
  library.likes.forEach((id) => {
    const song = library.snapshots[id];
    if (!song || song.demo) return;
    if (!seedTrack) seedTrack = song;
    const names = song.artists.length > 0
      ? song.artists.map((a) => a.name).filter(Boolean)
      : song.artist
        ? [song.artist]
        : [];
    for (const rawName of names) {
      const key = rawName.trim().toLowerCase();
      if (!key || key === "unknown artist") continue;
      const prev = artistScores.get(key);
      artistScores.set(key, {
        displayName: prev?.displayName ?? rawName.trim(),
        score: (prev?.score ?? 0) + 4,
      });
    }
  });

  const sortedArtists = [...artistScores.entries()]
    .sort((a, b) => b[1].score - a[1].score)
    .map(([, v]) => v.displayName);

  const topArtists = sortedArtists.slice(0, 4);
  const topArtistSet = new Set(topArtists.map((a) => a.toLowerCase()));
  const seedQuery = topArtists[0] ? `${topArtists[0]} songs` : "";

  return {
    topArtists,
    topArtistSet,
    seedTrack,
    seedQuery,
    heardIds,
  };
}

/**
 * Scores and selects personalized "Recommended for you" songs from catalog sections,
 * quick picks, and optional radio/search candidate tracks based on recent play metadata.
 */
export function selectRecommendedForYou(
  profile: ListeningProfile,
  catalogCandidates: readonly MediaItem[],
  relatedSeedTracks: readonly Song[] = [],
  limit = 12,
): Song[] {
  const candidateMap = new Map<string, { song: Song; score: number }>();

  const consider = (item: MediaItem, baseBonus: number) => {
    if (item.kind !== "song" || !item.id || item.demo) return;
    let score = baseBonus;

    const artistLow = (item.artist || "").toLowerCase();
    const artistNames = item.artists.map((a) => a.name.toLowerCase());
    const matchesTopArtist =
      profile.topArtists.some((a) => artistLow.includes(a.toLowerCase())) ||
      artistNames.some((n) => profile.topArtistSet.has(n));

    if (matchesTopArtist) score += 18;
    // Slightly prioritize fresh discoveries not at the very top of recent history
    if (!profile.heardIds.has(item.id)) score += 6;
    if (profile.seedTrack && item.album.name && item.album.name === profile.seedTrack.album.name) {
      score += 5;
    }

    const existing = candidateMap.get(item.id);
    if (!existing || score > existing.score) {
      candidateMap.set(item.id, { song: item, score });
    }
  };

  relatedSeedTracks.forEach((song, idx) => consider(song, 14 - Math.min(8, idx * 0.4)));
  catalogCandidates.forEach((item) => consider(item, 4));

  return [...candidateMap.values()]
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map((entry) => entry.song);
}

/**
 * Flattens song items across Home sections and quick picks for recommendation scoring.
 */
export function collectCatalogSongs(sections: readonly HomeSection[], quickPicks: readonly Song[]): Song[] {
  const out: Song[] = [...quickPicks];
  for (const sec of sections) {
    for (const item of sec.items) {
      if (item.kind === "song") out.push(item);
    }
  }
  return out;
}
