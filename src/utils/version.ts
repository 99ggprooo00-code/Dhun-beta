/**
 * DHUN release identity.
 *
 * The web app is the only DHUN surface that is still pre-1.0 in its version
 * string, so it carries the beta channel in the version itself:
 * `1.0.0-beta.1` is "DHUN beta v1.00.001" for the browser client.
 *
 * This value must equal `version` in the root `package.json`;
 * `src/utils/version.test.ts` fails if the two drift apart, so a release bump
 * is always one reviewed change instead of two that can disagree.
 */

/** Pre-release channel suffix kept in the package version. */
export const DHUN_RELEASE_CHANNEL = "beta" as const;

/** Version as published on the package and in the About screen. */
export const DHUN_VERSION = "1.0.0-beta.1";

/** What a listener should understand by that version number. */
export const DHUN_DISPLAY_VERSION = "DHUN beta v1.00.001";
