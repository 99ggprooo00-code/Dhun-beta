import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import { DHUN_DISPLAY_VERSION, DHUN_RELEASE_CHANNEL, DHUN_VERSION } from "./version.ts";

const pkg = JSON.parse(readFileSync(new URL("../../package.json", import.meta.url), "utf8")) as {
  version: string;
};

describe("release identity", () => {
  it("keeps the published version and the package version identical", () => {
    assert.equal(pkg.version, DHUN_VERSION);
  });

  it("uses SemVer with a beta pre-release suffix", () => {
    assert.match(DHUN_VERSION, /^\d+\.\d+\.\d+-beta\.\d+$/);
    assert.ok(DHUN_VERSION.includes(`-${DHUN_RELEASE_CHANNEL}.`));
  });

  it("renders the padded release name the project uses in public notes", () => {
    // The project's padded scheme is `<major>.<2-digit minor>.<3-digit patch>`
    // (v1.00.001, v1.00.002). Beta builds number the patch by beta ordinal, so
    // 1.0.0-beta.1 is the first DHUN beta: 1.00.001.
    const [core, telegram] = DHUN_VERSION.split("-");
    const [major, minor, patch] = core.split(".");
    const betaOrdinal = telegram?.startsWith(`${DHUN_RELEASE_CHANNEL}.`) ? telegram.split(".")[1] : patch;
    const padded = [major, minor.padStart(2, "0"), betaOrdinal.padStart(3, "0")];
    assert.equal(DHUN_DISPLAY_VERSION, `DHUN beta v${padded.join(".")}`);
  });
});
