import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { LyricsLine } from "../types/dhun";
import { computeWordSweepTokens, interpolatePlaybackMs } from "./lyricsSync";

describe("lyricsSync", () => {
  it("computes smooth progressive fill across explicit word timestamps", () => {
    const line: LyricsLine = {
      startTimeMs: 10_000,
      endTimeMs: 12_000,
      text: "Hello dark world",
      translation: null,
      words: [
        { startIndex: 0, endIndex: 5, startTimeMs: 10_000, endTimeMs: 10_500 },
        { startIndex: 6, endIndex: 10, startTimeMs: 10_500, endTimeMs: 11_000 },
        { startIndex: 11, endIndex: 16, startTimeMs: 11_000, endTimeMs: 12_000 },
      ],
    };

    const tokens = computeWordSweepTokens(line, 13_000, 10_750);
    const wordsOnly = tokens.filter((t) => !t.isWhitespace);
    assert.equal(wordsOnly.length, 3);
    assert.equal(wordsOnly[0].progress, 1);
    assert.equal(wordsOnly[1].progress, 0.5);
    assert.equal(wordsOnly[2].progress, 0);
  });

  it("interpolates word-by-word karaoke sweep for standard line-synced LRC", () => {
    const line: LyricsLine = {
      startTimeMs: 20_000,
      text: "Shine bright tonight",
      translation: null,
      words: [],
    };

    const early = computeWordSweepTokens(line, 23_000, 20_000).filter((t) => !t.isWhitespace);
    assert.equal(early.length, 3);
    assert.ok(early.every((t) => t.progress === 0));
    assert.ok(early.every((t) => t.startTimeMs !== null));

    const mid = computeWordSweepTokens(line, 23_000, 21_400).filter((t) => !t.isWhitespace);
    assert.equal(mid[0].progress, 1);
    assert.ok(mid[1].progress > 0 && mid[1].progress <= 1);
    assert.ok(mid[2].progress < 1);

    const end = computeWordSweepTokens(line, 23_000, 23_000).filter((t) => !t.isWhitespace);
    assert.ok(end.every((t) => t.progress === 1));
  });

  it("caps long instrumental gaps so short lines finish cleanly instead of dragging", () => {
    const line: LyricsLine = {
      startTimeMs: 30_000,
      text: "Hey you",
      translation: null,
      words: [],
    };
    // Next line is 25 seconds later (instrumental break)
    const tokens = computeWordSweepTokens(line, 55_000, 38_000).filter((t) => !t.isWhitespace);
    assert.equal(tokens[0].progress, 1);
    assert.equal(tokens[1].progress, 1);
  });

  it("clamps smooth playback interpolation while playing and freezes when paused", () => {
    assert.equal(interpolatePlaybackMs(12.5, 1000, 1180, true), 12_680);
    assert.equal(interpolatePlaybackMs(12.5, 1000, 5000, true), 12_950);
    assert.equal(interpolatePlaybackMs(12.5, 1000, 1180, false), 12_500);
  });
});
