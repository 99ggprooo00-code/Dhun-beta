## DHUN beta

**Experimental prerelease — not stable or store-ready.** This repository is
independent: these installers are built and published here, not by another
project.

A newer beta replaces this one. Install it over the previous build; do not
uninstall to update.

## Downloads

- Android 7.0+ (API 24): [universal APK](https://github.com/99ggprooo00-code/Dhun-beta/releases/download/beta/dhun-beta.apk) is recommended for most devices.
- Optional Android splits: [64-bit ARM](https://github.com/99ggprooo00-code/Dhun-beta/releases/download/beta/dhun-beta-arm64-v8a.apk) · [32-bit ARM](https://github.com/99ggprooo00-code/Dhun-beta/releases/download/beta/dhun-beta-armeabi-v7a.apk).
- Windows: [per-user MSI](https://github.com/99ggprooo00-code/Dhun-beta/releases/download/beta/dhun-beta.msi). Install VLC separately for desktop audio.

The Android splits are alternatives from the same build. The Windows MSI is
unsigned, so SmartScreen may warn. Each installer has a `.sha256` sidecar and a
`.provenance.txt` record naming the source commit and workflow run.

## Install and update

On Android, open the APK and allow your browser or file manager to install apps
if prompted. On Windows, run the MSI. Install a newer beta over the existing one;
do not uninstall or clear data to update. Uninstalling Android removes
app-private library data and downloads. Read the full
[installation guide](https://github.com/99ggprooo00-code/Dhun-beta/blob/main/docs/INSTALL.md)
before changing or removing an install.

## Scope and limits

DHUN is a free, open-source client. YouTube / YouTube Music is the first source
implementation, accessed in an unofficial way; Spotify is planned, not
implemented. Provider changes can interrupt playback, and CI is not a substitute
for device acceptance. DHUN is not affiliated with or endorsed by YouTube,
Google, JioSaavn or Spotify.

Read the [quick-start README](https://github.com/99ggprooo00-code/Dhun-beta/blob/main/README.md),
[privacy description (draft)](https://github.com/99ggprooo00-code/Dhun-beta/blob/main/legal/privacy.md),
[terms (draft)](https://github.com/99ggprooo00-code/Dhun-beta/blob/main/legal/terms.md),
and [third-party notices](https://github.com/99ggprooo00-code/Dhun-beta/blob/main/THIRD_PARTY.md).
[Report a bug](https://github.com/99ggprooo00-code/Dhun-beta/issues/new/choose).
