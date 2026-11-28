import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { TTML_MAX_INPUT_CHARS, parseTtmlTimeMs, parseTtmlToLyrics } from "./ttmlParser.ts";

describe("ttmlParser", () => {
  it("parses TTML timestamps across units and clock notation", () => {
    assert.equal(parseTtmlTimeMs("01:02.500"), 62_500);
    assert.equal(parseTtmlTimeMs("00:00:12.25"), 12_250);
    assert.equal(parseTtmlTimeMs("4.5s"), 4_500);
    assert.equal(parseTtmlTimeMs("900ms"), 900);
    assert.equal(parseTtmlTimeMs(""), null);
  });

  it("parses word-timed spans, translations, and backing vocals", () => {
    const xml = `
      <tt xmlns="http://www.w3.org/ns/ttml" xmlns:ttm="http://www.w3.org/ns/ttml#metadata">
        <body><div>
          <p begin="00:10.000" end="00:13.500" ttm:agent="v1">
            <span begin="00:10.000" end="00:11.000">Hello</span>
            <span begin="00:11.200" end="00:13.000">world</span>
            <span ttm:role="x-translation">Namaste sansar</span>
          </p>
          <p begin="00:14.000" end="00:16.000" ttm:role="x-bg">Echo line</p>
        </div></body>
      </tt>
    `;
    const result = parseTtmlToLyrics(xml);
    assert.equal(result.lines.length, 2);
    assert.equal(result.lines[0].startTimeMs, 10_000);
    assert.equal(result.lines[0].endTimeMs, 13_500);
    assert.equal(result.lines[0].text, "Hello world");
    assert.equal(result.lines[0].translation, "Namaste sansar");
    assert.equal(result.lines[0].words.length, 2);
    assert.equal(result.lines[0].words[1].startTimeMs, 11_200);
    assert.equal(result.lines[1].isBackground, true);
    assert.ok(result.syncedLrc.includes("[00:10.00]"));
  });

  it("rejects oversized or empty TTML payloads", () => {
    assert.throws(() => parseTtmlToLyrics(""), /Paste TTML/);
    assert.throws(() => parseTtmlToLyrics("a".repeat(TTML_MAX_INPUT_CHARS + 1)), /exceeds/);
  });
});
