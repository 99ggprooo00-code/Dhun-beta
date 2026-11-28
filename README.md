# DHUN (धुन) — React Web Client

A dark-first, artwork-led music player built with **React**, **TypeScript**, **Vite**, and **Tailwind CSS**, rewritten from the original Android/Kotlin Multiplatform project (`99ggprooo00-code/DHUN`).

## Features

- **Live Catalogue Discovery & Offline Sample Fallback**: Queries JioSaavn API wrapper endpoints with automatic 3-host failover, mood filters (`For you`, `Focus`, `Chill`, `Workout`, `Party`), album/artist/playlist browsing, and an explicit non-playable sample catalogue fallback when offline.
- **Full & Mini Audio Player**: Persistent playback queue, drag-free track reordering, Fisher-Yates shuffle, repeat (`off` / `all` / `one`), endless radio auto-queueing, sleep timer, MediaSession OS controls, and keyboard shortcuts (`?` to view).
- **Synced & Karaoke Lyrics**: LRCLIB synced lyrics reader with tap-line-to-seek, timing offset (`±0.25s`), auto-scroll lock/resume, font sizing, and an interactive LRCLIB match picker.
- **10-Band Equalizer**: VLC 10-band curve (60 Hz – 16 kHz, -20 dB to +20 dB) with 18 stock presets and preamp control via Web Audio `BiquadFilterNode`.
- **Local-First Library & Offline Downloads**: Liked Songs collection, custom playlist CRUD & reordering, day-grouped listening history, IndexedDB offline track caching, JSON library export/import, and Dark / Black OLED / Light / System themes with 6 accent ramps plus dynamic artwork accenting.

## Development

```bash
npm install
npm run dev      # Starts Vite dev server on http://localhost:3000
npm run lint     # Runs TypeScript type checking (tsc --noEmit)
npm run build    # Builds production bundle into dist/
```
