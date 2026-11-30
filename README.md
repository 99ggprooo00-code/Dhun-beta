# DHUN (धुन)

**A free, open-source, cross-platform, multi-source music client.** YouTube / YouTube Music is the first implementation priority. Native Android and Windows builds currently use YouTube Music through unofficial access. Spotify is planned, not implemented, and deferred pending technical, account/Premium, policy, legal, playback, privacy and cost review.

A separate experimental browser client uses JioSaavn through community-run wrappers. It has a different feature set from the native apps; live catalogue and audible playback remain unverified. See the [browser guide](docs/web-player/USER-GUIDE.md).

## DHUN beta v1.00.001 — the web client in this repository

[![DHUN beta v1.00.001](https://img.shields.io/badge/release-DHUN%20beta%20v1.00.001-bb86fc)](https://github.com/99ggprooo00-code/Dhun-beta/releases/tag/v1.00.001-beta.1)

The React + TypeScript player in `src/` is **DHUN beta v1.00.001**
(`1.0.0-beta.1`, tag [`v1.00.001-beta.1`](https://github.com/99ggprooo00-code/Dhun-beta/releases/tag/v1.00.001-beta.1)).
It is a dark-first glass UI client with YouTube Music search and browse,
synced lyrics, a 10-band equalizer, an endless radio queue and a local-first
library, served by DHUN's own InnerTube proxy.

Run it from source:

```sh
npm ci
npm run dev        # http://localhost:3000
```

Run it from the release bundle: download
`dhun-web-v1.00.001-beta.1.tar.gz` from the
[release page](https://github.com/99ggprooo00-code/Dhun-beta/releases/tag/v1.00.001-beta.1),
then `npm ci --omit=dev && npm start`. Node 22 or newer; the operator guide
is [docs/releases/RELEASING-THE-WEB-CLIENT.md](docs/releases/RELEASING-THE-WEB-CLIENT.md).

This client needs a Node process for `/api/ytm/*`; it cannot be hosted as
static files alone. The build is the whole app, not a demo: the version is
shown under **Settings → About DHUN & Legal**. Read the
[release notes](docs/releases/v1.00.001-beta.1.md) before installing.

[Download DHUN beta v1.00.001](https://github.com/99ggprooo00-code/Dhun-beta/releases/tag/v1.00.001-beta.1) · [Install guide](docs/INSTALL.md) · [Release notes](docs/releases/v1.00.001-beta.1.md)

> **Experimental prerelease:** DHUN beta is not stable, store-ready or fully accepted on user hardware. YouTube changes can interrupt playback. The Android APK uses a public test key; the Windows MSI is unsigned. Back up data before uninstalling.

## Download and install

Everything is published by **this repository**. No download, note or support link
points at another project.

| Platform | File | Notes |
|---|---|---|
| Android 7.0+ (API 24) | `dhun-beta.apk` | Universal APK, 91 MB. Use this unless you know you need a split. |
| Android, 64-bit ARM | `dhun-beta-arm64-v8a.apk` | Optional split of the same build. |
| Android, 32-bit ARM | `dhun-beta-armeabi-v7a.apk` | Optional split of the same build. |
| Windows | `dhun-beta.msi` | Per-user installer, 126 MB, unsigned. Install VLC separately for desktop audio. |
| Web client (self-hosted) | `dhun-web-v1.00.001-beta.1.tar.gz` | Node 22 server + built client. See [how to run it](#dhun-beta-v100001--the-web-client-in-this-repository). |

On Android, open the APK and allow your browser or file manager to install apps when prompted. On Windows, run the MSI. To update, install the new beta over the old one—do not uninstall or clear app data. Android uninstall removes app-private library data and downloads.

Each installer has a `.sha256` sidecar and a `.provenance.txt` record naming the
source commit and workflow run. GitHub also records a SHA-256 digest for every
asset, so you can verify a download either way — see
[Verifying a download](docs/INSTALL.md#verifying-a-download).

## What you can do

- Search and browse YouTube Music tracks, artists, albums and playlists in the native apps.
- Keep a local library with liked songs, playlists, listening history and downloads.
- Play and queue music, shuffle or repeat, and view lyrics when available.
- Use Android background playback and media controls, or the Windows desktop app's tray and media controls.

## Platforms and limits

Current native downloads are for Android and Windows. The browser client is a separate JioSaavn experiment—not a YouTube or Spotify web version—and does not provide offline audio, an equalizer or lyrics. Native and browser features are not interchangeable.

DHUN is not affiliated with or endorsed by YouTube, Google, JioSaavn or Spotify. The GPL covers DHUN code, not third-party music, artwork or lyrics. Permission and policy questions for native downloads/extraction remain unresolved; see the [YouTube policy notes](docs/research/03-youtube-youtube-music.md). YouTube access and playback depend on upstream services and may stop working. CI and emulator tests do not establish reliable playback on every device.

DHUN has no DHUN-hosted account or cloud library. Library data is stored locally, but searches and playback send requests to providers, which receive your IP address. Read the [privacy description (draft)](legal/privacy.md) before use. The [terms (draft)](legal/terms.md) are not yet in force or legal advice.

## Help and project information

- [Report a bug or request a feature](https://github.com/99ggprooo00-code/Dhun-beta/issues/new/choose) · [Security reporting](SECURITY.md)
- [Changelog](CHANGELOG.md) · [Release policy](docs/releases/RELEASE-POLICY.md) · [Product direction](docs/PRD.md)
- [GPL-3.0 license](LICENSE) · [Third-party notices](THIRD_PARTY.md) · [Open-source license details](legal/open-source-licenses.md)

## Website

This README is the repository quick start. There is no separate hosted marketing
site for this repository: the `website/` tree its publishing runbook describes is
not part of this checkout, and the previous link pointed at another project's
GitHub Pages. The app itself is what ships here.
