import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  artworkUrlList,
  artworkUrlNowPlaying,
  parseAlbumPage,
  parseHomeFeedPage,
  parseRadioQueuePage,
  parseSearchResults,
  parseStreamInfo,
  resolveArtistCredits,
} from "./parsers.ts";
import { isAllowedStreamUrl } from "./streamResolver.ts";
import { isAllowedFallbackAudioUrl } from "./fallbackAudio.ts";

describe("ArtworkUrls port", () => {
  it("rewrites googleusercontent size and crop params safely", () => {
    assert.equal(
      artworkUrlList("//lh3.googleusercontent.com/abc=w60-h60-l90-rj"),
      "https://lh3.googleusercontent.com/abc=w544-h544-l90-rj",
    );
    assert.equal(
      artworkUrlNowPlaying("https://yt3.ggpht.com/xyz=s176-c-k-c0x00ffffff"),
      "https://yt3.ggpht.com/xyz=s1024-c-k-c0x00ffffff",
    );
  });

  it("leaves non-proxy hosts untouched", () => {
    assert.equal(
      artworkUrlNowPlaying("https://i.ytimg.com/vi/dQw4w9WgXcQ/hqdefault.jpg"),
      "https://i.ytimg.com/vi/dQw4w9WgXcQ/hqdefault.jpg",
    );
  });
});

describe("resolveArtistCredits", () => {
  it("splits multi-artist credits only when every displayed artist has a UC link", () => {
    const resolved = resolveArtistCredits(
      "Arijit Singh & Pritam",
      [
        { id: "UC_arijit", name: "Arijit Singh" },
        { id: "UC_pritam", name: "Pritam" },
      ],
      "UC_arijit",
    );
    assert.equal(resolved.length, 2);
    assert.deepEqual(resolved[1], { id: "UC_pritam", name: "Pritam" });
  });

  it("falls back to single full string when a co-artist is unlinked", () => {
    const resolved = resolveArtistCredits(
      "A, B & C",
      [
        { id: "UC_a", name: "A" },
        { id: "UC_b", name: "B" },
      ],
      "UC_a",
    );
    assert.equal(resolved.length, 1);
    assert.equal(resolved[0].name, "A, B & C");
    assert.equal(resolved[0].id, "UC_a");
  });
});

describe("parseSearchResults", () => {
  it("parses songs, albums, and continuation token", () => {
    const mockRoot = {
      contents: {
        tabbedSearchResultsRenderer: {
          tabs: [
            {
              tabRenderer: {
                content: {
                  sectionListRenderer: {
                    contents: [
                      {
                        musicShelfRenderer: {
                          contents: [
                            {
                              musicResponsiveListItemRenderer: {
                                playlistItemData: { videoId: "vid12345678" },
                                flexColumns: [
                                  {
                                    musicResponsiveListItemFlexColumnRenderer: {
                                      text: { runs: [{ text: "Kesariya" }] },
                                    },
                                  },
                                  {
                                    musicResponsiveListItemFlexColumnRenderer: {
                                      text: {
                                        runs: [
                                          {
                                            text: "Pritam",
                                            navigationEndpoint: { browseEndpoint: { browseId: "UCpritam123" } },
                                          },
                                          { text: " • " },
                                          {
                                            text: "Brahmastra",
                                            navigationEndpoint: { browseEndpoint: { browseId: "MPREbrahma" } },
                                          },
                                          { text: " • 4:28" },
                                        ],
                                      },
                                    },
                                  },
                                ],
                                thumbnail: {
                                  musicThumbnailRenderer: {
                                    thumbnail: {
                                      thumbnails: [
                                        { url: "https://lh3.googleusercontent.com/t=w60-h60" },
                                        { url: "https://lh3.googleusercontent.com/t=w120-h120" },
                                      ],
                                    },
                                  },
                                },
                              },
                            },
                          ],
                          continuations: [{ nextContinuationData: { continuation: "CONT_TOKEN_1" } }],
                        },
                      },
                    ],
                  },
                },
              },
            },
          ],
        },
      },
    };
    const res = parseSearchResults("kesariya", mockRoot, "songs");
    assert.equal(res.songs.length, 1);
    assert.equal(res.songs[0].id, "vid12345678");
    assert.equal(res.songs[0].duration, 268);
    assert.equal(res.songs[0].image, "https://lh3.googleusercontent.com/t=w1024-h1024");
    assert.equal(res.songs[0].imageSmall, "https://lh3.googleusercontent.com/t=w544-h544");
    assert.equal(res.continuationToken, "CONT_TOKEN_1");
  });
});

describe("parseHomeFeedPage & parseAlbumPage & parseRadioQueuePage", () => {
  it("extracts Quick picks and continuation from Home sectionListRenderer", () => {
    const res = parseHomeFeedPage({
      contents: {
        singleColumnBrowseResultsRenderer: {
          tabs: [
            {
              tabRenderer: {
                selected: "true",
                content: {
                  sectionListRenderer: {
                    contents: [
                      {
                        musicCarouselShelfRenderer: {
                          header: {
                            musicCarouselShelfBasicHeaderRenderer: {
                              title: { runs: [{ text: "Quick picks" }] },
                            },
                          },
                          contents: [
                            {
                              musicResponsiveListItemRenderer: {
                                playlistItemData: { videoId: "qpVideo0001" },
                                flexColumns: [
                                  { musicResponsiveListItemFlexColumnRenderer: { text: { runs: [{ text: "Song One" }] } } },
                                  { musicResponsiveListItemFlexColumnRenderer: { text: { runs: [{ text: "Artist One" }] } } },
                                ],
                              },
                            },
                          ],
                        },
                      },
                    ],
                    continuations: [{ nextContinuationData: { continuation: "HOME_CONT_2" } }],
                  },
                },
              },
            },
          ],
        },
      },
    });
    assert.equal(res.sections.length, 1);
    assert.equal(res.quickPicks.length, 1);
    assert.equal(res.continuationToken, "HOME_CONT_2");
  });

  it("inherits album header cover when rows have no thumbnails", () => {
    const album = parseAlbumPage(
      {
        header: {
          musicResponsiveHeaderRenderer: {
            title: { runs: [{ text: "Rockstar" }] },
            subtitle: {
              runs: [
                { text: "A. R. Rahman", navigationEndpoint: { browseEndpoint: { browseId: "UCarr001" } } },
                { text: " • 2011" },
              ],
            },
            thumbnail: {
              musicThumbnailRenderer: {
                thumbnail: { thumbnails: [{ url: "https://lh3.googleusercontent.com/alb=w226-h226" }] },
              },
            },
          },
        },
        contents: {
          twoColumnBrowseResultsRenderer: {
            secondaryContents: {
              sectionListRenderer: {
                contents: [
                  {
                    musicShelfRenderer: {
                      contents: [
                        {
                          musicResponsiveListItemRenderer: {
                            playlistItemData: { videoId: "kunFaya001" },
                            flexColumns: [
                              { musicResponsiveListItemFlexColumnRenderer: { text: { runs: [{ text: "Kun Faya Kun" }] } } },
                              { musicResponsiveListItemFlexColumnRenderer: { text: { runs: [{ text: "7:53" }] } } },
                            ],
                          },
                        },
                      ],
                    },
                  },
                ],
              },
            },
          },
        },
      },
      "MPREb_rockstar",
    );
    assert.equal(album.songs.length, 1);
    assert.equal(album.songs[0].imageSmall, "https://lh3.googleusercontent.com/alb=w544-h544");
    assert.equal(album.year, "2011");
  });

  it("reads nextRadioContinuationData for radio queue", () => {
    const page = parseRadioQueuePage({
      contents: {
        singleColumnMusicWatchNextResultsRenderer: {
          tabbedRenderer: {
            watchNextTabbedResultsRenderer: {
              tabs: [
                {
                  tabRenderer: {
                    content: {
                      musicQueueRenderer: {
                        content: {
                          playlistPanelRenderer: {
                            contents: [
                              {
                                playlistPanelVideoRenderer: {
                                  videoId: "radioTrack1",
                                  title: { runs: [{ text: "Radio Song" }] },
                                  longBylineText: { runs: [{ text: "Singer • Album" }] },
                                  lengthText: { runs: [{ text: "3:45" }] },
                                },
                              },
                            ],
                            continuations: [{ nextRadioContinuationData: { continuation: "RAD_CONT_9" } }],
                          },
                        },
                      },
                    },
                  },
                },
              ],
            },
          },
        },
      },
    });
    assert.equal(page.tracks.length, 1);
    assert.equal(page.continuationToken, "RAD_CONT_9");
  });
});

describe("parseStreamInfo & SSRF host check", () => {
  it("picks highest quality audio-only adaptive format and rejects non-googlevideo URLs", () => {
    const info = parseStreamInfo(
      "vid001",
      {
        streamingData: {
          adaptiveFormats: [
            { mimeType: 'audio/mp4; codecs="mp4a.40.2"', bitrate: 128000, url: "https://rr1.googlevideo.com/videoplayback?a=1" },
            { mimeType: 'audio/webm; codecs="opus"', bitrate: 160000, url: "https://rr2.googlevideo.com/videoplayback?a=2", contentLength: "54321" },
          ],
        },
      },
      "high",
    );
    assert.equal(info.bitrateKbps, 160);
    assert.equal(info.mimeType, "audio/webm");
    assert.equal(info.codec, "opus");
    assert.equal(isAllowedStreamUrl(info.audioUrl), true);
    assert.equal(isAllowedStreamUrl("http://127.0.0.1:8080/secret"), false);
    assert.equal(isAllowedStreamUrl("https://evil.example.com/audio.mp3"), false);
  });

  it("enforces HTTPS and allowlist for fallback audio hosts", () => {
    assert.equal(
      isAllowedFallbackAudioUrl("https://audio-ssl.itunes.apple.com/itunes-assets/AudioPreview115/v4/12/34/56/track.m4a"),
      true,
    );
    assert.equal(
      isAllowedFallbackAudioUrl("https://cdnt-preview.dzcdn.net/api/1/1/a/b/c/track.mp3"),
      true,
    );
    assert.equal(
      isAllowedFallbackAudioUrl("https://discoveryprovider.audius.co/v1/tracks/abc/stream?app_name=DHUN"),
      true,
    );
    assert.equal(isAllowedFallbackAudioUrl("http://audio-ssl.itunes.apple.com/track.m4a"), false);
    assert.equal(isAllowedFallbackAudioUrl("https://user:pass@audio-ssl.itunes.apple.com/track.m4a"), false);
    assert.equal(isAllowedFallbackAudioUrl("https://localhost/audio.mp3"), false);
    assert.equal(isAllowedFallbackAudioUrl("https://127.0.0.1/audio.mp3"), false);
    assert.equal(isAllowedFallbackAudioUrl("https://169.254.169.254/latest/meta-data/"), false);
    assert.equal(isAllowedFallbackAudioUrl("https://evil.example.com/audio.mp3"), false);
  });
});
