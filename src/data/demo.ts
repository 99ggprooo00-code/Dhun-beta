import type {
  Album,
  Artist,
  ArtistPageData,
  HomeSection,
  Playlist,
  SearchKind,
  Song,
} from "../types/dhun";

const ARTISTS = [
  { id: "demo-ar-1", name: "Naya Koirala" },
  { id: "demo-ar-2", name: "The Koshi Sessions" },
  { id: "demo-ar-3", name: "Bhanu & the Lowlands" },
  { id: "demo-ar-4", name: "Sundari Ensemble" },
];

const ALBUMS = [
  { id: "demo-al-1", title: "Dharan Nights", artist: "Naya Koirala", year: "2024", language: "Nepali" },
  { id: "demo-al-2", title: "Terai Field Recordings", artist: "The Koshi Sessions", year: "2023", language: "Nepali" },
  { id: "demo-al-3", title: "Lowland Echoes", artist: "Bhanu & the Lowlands", year: "2025", language: "Nepali" },
  { id: "demo-al-4", title: "Sundari", artist: "Sundari Ensemble", year: "2022", language: "Nepali" },
];

const TRACKS: Array<[string, string, number, number]> = [
  ["demo-tr-1", "Monsoon Over Dharan", 1, 227],
  ["demo-tr-2", "Bijeuli", 1, 194],
  ["demo-tr-3", "Pahad Ko Bato", 1, 251],
  ["demo-tr-4", "Salt and Kerosene", 1, 183],
  ["demo-tr-5", "Rooftop in Bhanu Chowk", 1, 210],
  ["demo-tr-6", "Koshi At Dawn", 2, 306],
  ["demo-tr-7", "Ferry Bells", 2, 168],
  ["demo-tr-8", "Bamboo Wireless", 2, 242],
  ["demo-tr-9", "Seven Bridges", 2, 219],
  ["demo-tr-10", "The Long Switchback", 2, 236],
  ["demo-tr-11", "Lowland Echo", 3, 274],
  ["demo-tr-12", "Tea Stall Radio", 3, 201],
  ["demo-tr-13", "Night Bus to Biratnagar", 3, 288],
  ["demo-tr-14", "Cardamom", 3, 176],
  ["demo-tr-15", "Sisnu", 3, 189],
  ["demo-tr-16", "Sundari Overture", 4, 331],
  ["demo-tr-17", "Raga for a Rainy Street", 4, 295],
  ["demo-tr-18", "Bansuri Interlude", 4, 142],
  ["demo-tr-19", "Closing Procession", 4, 263],
  ["demo-tr-20", "Evening Tanpura", 4, 224],
];

function demoSong([id, title, albumIndex, duration]: [string, string, number, number]): Song {
  const album = ALBUMS[albumIndex - 1];
  const artist = ARTISTS.find((entry) => entry.name === album.artist) ?? ARTISTS[0];
  return {
    kind: "song",
    id,
    title,
    subtitle: "",
    artist: album.artist,
    artists: [{ id: artist.id, name: artist.name, image: "" }],
    album: { id: album.id, name: album.title },
    year: album.year,
    language: album.language,
    duration,
    image: "",
    imageSmall: "",
    stream: "",
    streamQuality: "",
    hasLyrics: false,
    explicit: false,
    playCount: 0,
    url: "",
    demo: true,
  };
}

export const DEMO_SONGS: readonly Song[] = TRACKS.map(demoSong);

function buildDemoAlbum(entry: (typeof ALBUMS)[number]): Album {
  const songs = DEMO_SONGS.filter((song) => song.album.id === entry.id);
  const artist = ARTISTS.find((a) => a.name === entry.artist);
  return {
    kind: "album",
    id: entry.id,
    title: entry.title,
    artist: entry.artist,
    artists: [{ id: artist?.id ?? "", name: entry.artist }],
    year: entry.year,
    language: entry.language,
    songCount: songs.length,
    duration: songs.reduce((total, song) => total + song.duration, 0),
    image: "",
    songs: [...songs],
    url: "",
    demo: true,
  };
}

function buildDemoArtist(entry: (typeof ARTISTS)[number]): ArtistPageData {
  const songs = DEMO_SONGS.filter((song) => song.artist === entry.name);
  const albums = ALBUMS.filter((album) => album.artist === entry.name).map(buildDemoAlbum);
  const artist: Artist = {
    kind: "artist",
    id: entry.id,
    title: entry.name,
    image: "",
    imageSmall: "",
    description: "An invented artist from DHUN's bundled sample catalogue.",
    followerCount: 0,
    verified: false,
    dominantLanguage: "Nepali",
    dominantType: "artist",
    url: "",
    demo: true,
  };
  return { artist, songs: [...songs], albums };
}

export const DEMO_ALBUMS: readonly Album[] = ALBUMS.map(buildDemoAlbum);
export const DEMO_ARTISTS: readonly ArtistPageData[] = ARTISTS.map(buildDemoArtist);

export const DEMO_PLAYLISTS: readonly Playlist[] = [
  {
    kind: "playlist",
    id: "demo-pl-1",
    title: "Dharan after dark",
    description: "An invented playlist in DHUN's sample catalogue.",
    owner: "DHUN",
    year: "2025",
    language: "Nepali",
    songCount: 5,
    duration: DEMO_SONGS.slice(0, 5).reduce((total, song) => total + song.duration, 0),
    image: "",
    songs: DEMO_SONGS.slice(0, 5),
    url: "",
    demo: true,
  },
  {
    kind: "playlist",
    id: "demo-pl-2",
    title: "Koshi river road",
    description: "An invented playlist in DHUN's sample catalogue.",
    owner: "DHUN",
    year: "2025",
    language: "Nepali",
    songCount: 5,
    duration: DEMO_SONGS.slice(5, 10).reduce((total, song) => total + song.duration, 0),
    image: "",
    songs: DEMO_SONGS.slice(5, 10),
    url: "",
    demo: true,
  },
];

export function searchDemo(kind: SearchKind, query: string) {
  const needle = query.toLowerCase().trim();
  const matches = (value: string | undefined) => !needle || String(value ?? "").toLowerCase().includes(needle);
  if (kind === "albums") return DEMO_ALBUMS.filter((a) => matches(a.title) || matches(a.artist));
  if (kind === "artists") return DEMO_ARTISTS.map((e) => e.artist).filter((a) => matches(a.title));
  if (kind === "playlists") return DEMO_PLAYLISTS.filter((p) => matches(p.title));
  if (kind === "videos") return DEMO_SONGS.filter((s) => matches(s.title) || matches(s.artist));
  return DEMO_SONGS.filter((s) => matches(s.title) || matches(s.artist) || matches(s.album.name));
}

export function demoAlbumById(id: string): Album | null {
  return DEMO_ALBUMS.find((a) => a.id === id) ?? null;
}

export function demoArtistById(id: string): ArtistPageData | null {
  return DEMO_ARTISTS.find((a) => a.artist.id === id) ?? null;
}

export function demoPlaylistById(id: string): Playlist | null {
  return DEMO_PLAYLISTS.find((p) => p.id === id) ?? null;
}

export function demoHome(): HomeSection[] {
  return [
    { id: "trending", title: "Trending now", kind: "songs", items: DEMO_SONGS.slice(0, 8) },
    { id: "albums", title: "New albums", kind: "albums", items: [...DEMO_ALBUMS] },
    { id: "artists", title: "Artists to know", kind: "artists", items: DEMO_ARTISTS.map((e) => e.artist) },
    { id: "playlists", title: "Playlists", kind: "playlists", items: [...DEMO_PLAYLISTS] },
  ];
}

export const DEMO_NOTICE =
  "Sample catalogue — live YouTube Music requests could not be reached. These rows are bundled examples and carry no audio.";
