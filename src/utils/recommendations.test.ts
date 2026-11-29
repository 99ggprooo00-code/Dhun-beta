import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { LibraryData, Song } from "../types/dhun";
import { emptyLibrary } from "../services/library";
import { buildListeningProfile, selectRecommendedForYou } from "./recommendations";

function makeSong(id: string, title: string, artist: string, albumName = "Album"): Song {
  return {
    kind: "song",
    id,
    title,
    subtitle: artist,
    artist,
    artists: [{ id: `art-${artist}`, name: artist }],
    album: { id: `alb-${albumName}`, name: albumName },
    year: "2024",
    language: "en",
    duration: 210,
    image: "",
    imageSmall: "",
    stream: "",
    streamQuality: "",
    hasLyrics: true,
    explicit: false,
    playCount: 0,
    url: "",
  };
}

describe("recommendations", () => {
  it("extracts artist affinity and seed track from recent play history", () => {
    const base: LibraryData = emptyLibrary();
    const s1 = makeSong("s1", "Midnight", "Arijit Singh", "Echoes");
    const s2 = makeSong("s2", "Tum Hi Ho", "Arijit Singh", "Aashiqui 2");
    const s3 = makeSong("s3", "Yellow", "Coldplay", "Parachutes");

    const lib: LibraryData = {
      ...base,
      history: [
        { id: "s1", at: 3000 },
        { id: "s2", at: 2000 },
        { id: "s3", at: 1000 },
      ],
      snapshots: { s1, s2, s3 },
    };

    const profile = buildListeningProfile(lib);
    assert.equal(profile.topArtists[0], "Arijit Singh");
    assert.equal(profile.seedTrack?.id, "s1");
    assert.ok(profile.heardIds.has("s2"));
  });

  it("ranks fresh songs by top artists and radio matches above unrelated tracks", () => {
    const base: LibraryData = emptyLibrary();
    const historySong = makeSong("h1", "Dhun", "Rockheads");
    const lib: LibraryData = {
      ...base,
      history: [{ id: "h1", at: 5000 }],
      snapshots: { h1: historySong },
    };

    const profile = buildListeningProfile(lib);
    const catalog = [
      makeSong("c1", "Random Pop", "Other Artist"),
      makeSong("c2", "Ranga", "Rockheads"),
      makeSong("h1", "Dhun", "Rockheads"),
    ];
    const radio = [makeSong("r1", "Aawara", "Prateek Kuhad")];

    const recs = selectRecommendedForYou(profile, catalog, radio, 5);
    assert.equal(recs[0].id, "c2");
    assert.ok(recs.some((s) => s.id === "r1"));
  });
});
