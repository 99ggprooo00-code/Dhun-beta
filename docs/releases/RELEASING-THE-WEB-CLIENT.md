# Releasing the DHUN web client

This is the short operator guide for the release this repository ships.
Policy lives in [`RELEASE-POLICY.md` §5a](RELEASE-POLICY.md#5a-web-client-release-channel-2026-11-30).

## Current release

| Item | Value |
|---|---|
| Package version | `1.0.0-beta.1` (`package.json`) |
| Tag | `v1.00.001-beta.1` |
| Release title | `DHUN beta v1.00.001` |
| Notes | [`v1.00.001-beta.1.md`](v1.00.001-beta.1.md) |
| Assets | Web: `dhun-web-v1.00.001-beta.1.tar.gz` + `.sha256` + `.provenance.txt`. Native (added by `beta-release.yml`): `dhun-beta.apk`, `dhun-beta-arm64-v8a.apk`, `dhun-beta-armeabi-v7a.apk`, `dhun-beta.msi`, each with a `.sha256` and `.provenance.txt`. |
| Workflow | [`.github/workflows/web-release.yml`](../../.github/workflows/web-release.yml) |
| Gate | `python3 -m unittest scripts.test_web_release_identity` |

## What the release is

A self-hostable bundle of the browser client: the built Vite app, the
InnerTube server it calls under `/api/ytm/*`, a production entry point
(`server.js`) and the lockfile. It is not a static site and not a hosted demo;
GitHub Pages cannot run the proxy.

## Rehearse it locally

```sh
npm ci
npx tsc --noEmit                 # type-check
npm test                         # server parsers + client utilities
python3 -m unittest scripts.test_web_release_identity
python3 scripts/build_release.py --out out
```

Then verify the artifact the way a downloader does — clean directory, no
`NODE_ENV`, production dependencies only:

```sh
mkdir /tmp/dhun-release && cd /tmp/dhun-release
tar -xzf /path/to/out/dhun-web-v1.00.001-beta.1.tar.gz
cd v1.00.001-beta.1
npm ci --omit=dev
DHUN_PORT=3500 npm start
curl -s http://127.0.0.1:3500/api/ytm/health      # {"ok":true,...}
curl -s -o /dev/null -w '%{http_code}\n' http://127.0.0.1:3500/   # 200
```

`web-release.yml` runs exactly this after building, so a bundle that only works
from a source checkout fails the release job instead of shipping.

## Cut a new web beta

1. Bump `version` in `package.json` (SemVer, e.g. `1.0.0-beta.2`).
2. Bump `RELEASE_VERSION` / `RELEASE_TAG` in `scripts/build_release.py`.
3. Add `docs/releases/<new tag>.md`.
4. Update the asset names and tag in `web-release.yml` and the README badge.
5. Run `python3 -m unittest scripts.test_web_release_identity` — it fails until
   all of the above agree.
6. Merge the release PR. The `publish` job creates the tag; it refuses to
   overwrite an existing one, so a published beta is immutable and a fix is a
   new version.

## Publishing the native installers (this repository)

The Android and Windows apps are built by `beta-release.yml` and published by
**this** repository. Nothing is downloaded from, or linked to, another project.

1. Actions → **DHUN beta** → Run workflow, on `main`, with
   `build_only: false` and `publish_native_release: true`.
2. `apk` and `msi` build and verify; `publish_native` refuses a superseded
   commit, then attaches the four installers plus checksums/provenance to
   `v1.00.001-beta.1` (creating the release if the web release has not), and
   finally creates or updates the rolling `beta` release with the same bytes.
3. The install-over check is required on `main` whenever an earlier beta exists;
   on the first publication here there is no baseline, so it reports SKIPPED
   rather than failing the release that would have created one.

Two constraints worth knowing:

- **One identity per tag.** `publish_native` will only add installers to
  `v1.00.001-beta.1` when that release already targets the same commit. To
  build native apps again, get those installers onto the same release page
  (uploaded from this workflow), not a new tag.
- **Labels.** A manual publish dispatch resolves to the `beta` channel, so the
  APK carries a `1.00.<run>-beta.<attempt>` version. The fixed `1.00.002`
  public identity is not published by this repository.

## Native apps are not built by the web workflow

`beta-release.yml` (Android APK + Windows MSI, titled "DHUN beta") and the
fixed `v1.00.002` prerelease belong to the native apps in `app-android/` and
`app-desktop/`. They are **not** built by the web release.

On 2026-11-30 the native workflow stopped triggering on pushes to `main`. That
was deliberate: a web-release merge also touches `README.md`, which was in that
workflow's push paths, so the merge would have deleted and recreated the
untouched native `beta` release from a commit whose APK/MSI gates never ran.
Native publication is now an explicit `workflow_dispatch` with
`build_only: false`. PRs still build and check Android/Windows.

## Known limits of this release

- **Not verified:** audible playback or catalogue coverage. The sandbox that
  prepared this release has no access to YouTube, so `home`/`search` returned
  `502 fetch failed` there while `/api/ytm/health`, the built client and the
  input-validation paths all passed. Playback depends on YouTube, and CI/host
  checks are not device acceptance.
- The Android APK and Windows MSI published elsewhere still use a public test
  key and an unsigned installer; this release does not change that.
