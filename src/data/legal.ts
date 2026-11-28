export interface LegalDoc {
  id: string;
  title: string;
  summary: string;
  sections: Array<{
    heading: string;
    paragraphs: string[];
    bullets?: string[];
  }>;
}

export const LEGAL_DOCUMENTS: LegalDoc[] = [
  {
    id: "about",
    title: "About DHUN",
    summary: "Free, open-source YouTube Music client rewritten for the web.",
    sections: [
      {
        heading: "What DHUN is",
        paragraphs: [
          "DHUN (धुन) is a free, open-source, cross-platform music client licensed under the GNU General Public License v3.0. This web edition brings DHUN's glassmorphic design language, local library model, synced lyrics reader with TTML/karaoke support, 10-band equalizer, and seamless radio queue to your browser.",
          "There is no DHUN user account, no cloud tracking, and no analytics or advertising.",
        ],
      },
      {
        heading: "Where catalogue and lyrics come from",
        paragraphs: [
          "Home shelves, Quick Picks, Search (Songs, Videos, Artists, Albums, Playlists), Artist channels, Albums, Playlists, Radio Next queues, and audio streams are resolved directly through YouTube Music's InnerTube endpoints via the bundled DHUN server.",
          "Synced, karaoke, and plain lyrics are fetched on demand from LRCLIB (lrclib.net) with automatic fallback to YouTube Music song lyrics, plus interactive match picking and local TTML editing.",
        ],
      },
      {
        heading: "Independence & rights",
        paragraphs: [
          "DHUN is an independent open-source client and is not affiliated with, endorsed by, authorised by, or connected to YouTube, Google, LRCLIB, or Spotify. Software licences apply only to DHUN's source code and do not grant rights to music, artwork, lyrics, streams, or trademarks.",
        ],
      },
    ],
  },
  {
    id: "privacy",
    title: "Privacy",
    summary: "Local browser storage only; zero telemetry or user accounts.",
    sections: [
      {
        heading: "1. Local browser data",
        paragraphs: [
          "Your liked tracks, custom playlists, listening history, recent searches, track metadata snapshots, equalizer bands, backdrop tuning, lyrics matches/offsets, and optional offline downloads stay inside your browser's localStorage and IndexedDB.",
          "Nothing is uploaded to any third-party user account or analytics server.",
        ],
      },
      {
        heading: "2. Catalogue & lyrics requests",
        paragraphs: [
          "When you browse Home, search, load an artist/album/playlist, or stream a track, DHUN's same-origin server fetches metadata and proxies range-seekable audio streams from YouTube Music / Google Video CDNs according to your selected country region.",
          "Synced lyrics requests query LRCLIB (lrclib.net) directly or fetch YouTube Music lyrics through the same-origin endpoint.",
        ],
      },
      {
        heading: "3. Controls & deletion",
        paragraphs: [
          "Settings provides Listening History toggle, Lyrics toggle, region selection, JSON library export/import, clear history, clear lyric preferences, clear offline downloads, and Erase Library.",
        ],
      },
    ],
  },
  {
    id: "terms",
    title: "Terms of use",
    summary: "GNU GPL v3.0 software provided as-is without warranty or content rights.",
    sections: [
      {
        heading: "1. Software licence & warranty",
        paragraphs: [
          "DHUN software is licensed under the GNU General Public License v3.0 and provided as-is, without warranty of any kind. Stream availability depends on upstream YouTube Music and network conditions.",
        ],
      },
      {
        heading: "2. Content & provider restrictions",
        paragraphs: [
          "Audio streams, artwork, metadata, and lyrics belong to their respective rights holders. You are responsible for respecting applicable copyright laws, platform terms, and regional restrictions when using this client.",
        ],
      },
    ],
  },
  {
    id: "licences",
    title: "Open-source licences",
    summary: "GNU GPL v3.0 software, Lucide icons (ISC), React, Tailwind CSS, and community APIs.",
    sections: [
      {
        heading: "Software & dependencies",
        paragraphs: ["DHUN is licensed under GNU GPL v3.0."],
        bullets: [
          "React & React DOM — MIT License",
          "Lucide React Icons — ISC License",
          "Tailwind CSS, Express & Vite — MIT License",
          "LRCLIB Synced Lyrics API (lrclib.net) — Community LRC database",
        ],
      },
    ],
  },
  {
    id: "support",
    title: "Help & feedback",
    summary: "Troubleshooting playback, EQ/offline support, and keyboard shortcuts.",
    sections: [
      {
        heading: "Common notes",
        bullets: [
          "Audio streams route through DHUN's same-origin Range proxy (/api/ytm/stream/:videoId), enabling 10-band Web Audio Equalizer filtering and offline IndexedDB downloads without CORS rejections.",
          "Keyboard shortcuts: Space (Play/Pause), Left/Right or J/L (Seek +/- 10s), Up/Down (Volume), N/P (Next/Previous), S (Shuffle), R (Repeat), M (Mute), F (Full player), / (Search).",
        ],
        paragraphs: [
          "Inspect issues and source code at github.com/99ggprooo00-code/DHUN. Avoid sharing personal paths, raw backups, or tokens when filing public issues.",
        ],
      },
    ],
  },
];

export function legalDocById(id: string | undefined): LegalDoc {
  return LEGAL_DOCUMENTS.find((doc) => doc.id === id) ?? LEGAL_DOCUMENTS[0];
}
