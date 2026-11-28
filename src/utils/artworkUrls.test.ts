import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { artworkUrlList, artworkUrlNowPlaying, upgradeArtworkUrl } from "./artworkUrls.ts";

describe("artworkUrls", () => {
  it("upgrades googleusercontent URLs to 544px for list cards and 1024px for full player", () => {
    const raw = "https://lh3.googleusercontent.com/abc123=w120-h120-l90-rj";
    assert.equal(artworkUrlList(raw), "https://lh3.googleusercontent.com/abc123=w544-h544-l90-rj");
    assert.equal(
      artworkUrlNowPlaying(raw),
      "https://lh3.googleusercontent.com/abc123=w1024-h1024-l90-rj",
    );
  });

  it("upgrades ytimg thumbnails for full player while preserving non-google URLs", () => {
    assert.equal(
      artworkUrlNowPlaying("https://i.ytimg.com/vi/xyz12345678/hqdefault.jpg"),
      "https://i.ytimg.com/vi/xyz12345678/sddefault.jpg",
    );
    assert.equal(
      upgradeArtworkUrl("https://example.com/cover.jpg", 544),
      "https://example.com/cover.jpg",
    );
    assert.equal(artworkUrlList(""), "");
  });
});
