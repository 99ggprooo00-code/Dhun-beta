# Installing DHUN

DHUN beta v1.00.001 is an **experimental prerelease** published by this
repository. Nothing here redirects to another project's release page.

- Native installers: [Android APK and Windows MSI](https://github.com/99ggprooo00-code/Dhun-beta/releases/tag/v1.00.001-beta.1)
- Web client: a self-hosted Node 22 bundle, described below.

> **Product/build distinction.** DHUN's [multi-source direction](PRD.md#1-product-definition-and-source-of-truth)
> prioritises YouTube / YouTube Music; these native packages implement that
> source only. Spotify is planned, not available. Native downloads and
> extraction have unresolved [permissions/policy risks](research/03-youtube-youtube-music.md);
> installation does not establish approval.

## Fixed prerelease: v1.00.001-beta.1

DHUN 1.00.001 is a **public build for testing**, not a stable, store-signed, or
hardware-accepted release. Use it only if you are comfortable with experimental
software and possible playback breakage. The release is built from this
repository; DHUN is not affiliated with YouTube or Google.

## Which file to download

| Platform | File | Notes |
|---|---|---|
| Android (most devices) | `dhun-beta.apk` | Universal APK. Use this unless you know you need a split. |
| Android, 64-bit ARM | `dhun-beta-arm64-v8a.apk` | Optional split. Same app version. |
| Android, 32-bit ARM | `dhun-beta-armeabi-v7a.apk` | Optional split. Same app version. |
| Windows (desktop) | `dhun-beta.msi` | Per-user installer, built on a hosted x64 Windows runner. Unsigned. Windows versions and the MSI architecture have not been verified on user hardware. |
| Web client | `dhun-web-v1.00.001-beta.1.tar.gz` | Self-hosted Node 22 server + built client. |

Each published binary has a `.sha256` sidecar and a `.provenance.txt` record.
Open the [DHUN beta v1.00.001 release page](https://github.com/99ggprooo00-code/Dhun-beta/releases/tag/v1.00.001-beta.1)
to download the files.

## Android

1. Download `dhun-beta.apk`.
2. Open it. Allow your browser or file manager to install unknown apps when
   Android prompts; this is a one-time permission per app.
3. Install over an existing DHUN install to update. Do not uninstall first —
   uninstalling removes the app-private library and downloads.

The APK is signed with the repository's public throwaway **test key**. It is not
a Google Play signing key, and this build is not Play-upload-ready.

## Windows

1. Download `dhun-beta.msi`.
2. Run it. SmartScreen may warn because the MSI is not Authenticode-signed.
3. Install VLC separately: desktop audio uses libVLC, which is not bundled.

The MSI installs per user, upgrades in place, and preserves
`%LOCALAPPDATA%\DHUN\userdata`. Quit DHUN from the tray before updating. The MSI
ProductVersion is an installer-upgrade counter, separate from the DHUN version.

## Web client

The web client is not a static site. Its client calls `/api/ytm/*` on its own
origin and that proxy is a Node process, so a static host gives you a UI that
cannot reach YouTube Music.

```sh
tar -xzf dhun-web-v1.00.001-beta.1.tar.gz
cd v1.00.001-beta.1
npm ci --omit=dev
npm start            # http://localhost:3000
```

Requires Node 22 or newer. `DHUN_PORT` changes the port. You do not set
`NODE_ENV`; the bundle's `server.js` does it.

## Verifying a download

A checksum proves the file you downloaded is byte-identical to the file the
release page published. It does **not** prove who built the file. Do not install
a file whose checksum does not match.

Linux or macOS (run in the folder that contains both files):

```sh
sha256sum -c dhun-beta.apk.sha256
sha256sum -c dhun-beta.msi.sha256
```

Windows PowerShell:

```powershell
$expected = (Get-Content .\dhun-beta.msi.sha256 -Raw).Split()[0].ToLowerInvariant()
$actual = (Get-FileHash .\dhun-beta.msi -Algorithm SHA256).Hash.ToLowerInvariant()
if ($actual -eq $expected) { "OK" } else { "MISMATCH" }
```

Android signer (needs Android build-tools `apksigner`):

```sh
apksigner verify --print-certs dhun-beta.apk
```

Expected for the current test key: certificate SHA-256
`d8e57ec69f40956d34adff137872db9fec3b817e149e2d0c33af5924142468c3`. Because the
key is public, a match is **not** evidence of origin.

## Update and data warnings

- Install a newer build over the previous one. Do not uninstall to update.
- Android keeps application ID `dev.dhun.android` and its signing identity;
  Windows keeps its MSI UpgradeCode. That is what makes in-place upgrades safe.
- Android uninstall removes app-private library data and downloads.
- If you move between build channels with different version identities, check
  the version before uninstalling anything.
