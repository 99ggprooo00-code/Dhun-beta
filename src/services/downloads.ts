import type { DownloadItem, Song } from "../types/dhun";
import { createSnapshot } from "./library";

const DB_NAME = "dhun.offline.v1";
const DB_VERSION = 1;
const META_STORE = "downloads";
const BLOB_STORE = "audioBlobs";

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === "undefined") {
      reject(new Error("IndexedDB is unavailable in this browser."));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(META_STORE)) {
        db.createObjectStore(META_STORE, { keyPath: "songId" });
      }
      if (!db.objectStoreNames.contains(BLOB_STORE)) {
        db.createObjectStore(BLOB_STORE, { keyPath: "songId" });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error("Failed to open offline storage."));
  });
}

export async function listDownloads(): Promise<DownloadItem[]> {
  try {
    const db = await openDb();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(META_STORE, "readonly");
      const req = tx.objectStore(META_STORE).getAll();
      req.onsuccess = () => {
        const items = (req.result as DownloadItem[]) ?? [];
        resolve(items.sort((a, b) => b.downloadedAt - a.downloadedAt));
      };
      req.onerror = () => reject(req.error);
    });
  } catch {
    return [];
  }
}

export async function getOfflineAudioObjectUrl(songId: string): Promise<string | null> {
  try {
    const db = await openDb();
    const record = await new Promise<{ songId: string; blob: Blob } | undefined>((resolve, reject) => {
      const tx = db.transaction(BLOB_STORE, "readonly");
      const req = tx.objectStore(BLOB_STORE).get(songId);
      req.onsuccess = () => resolve(req.result as { songId: string; blob: Blob } | undefined);
      req.onerror = () => reject(req.error);
    });
    if (!record?.blob) return null;
    return URL.createObjectURL(record.blob);
  } catch {
    return null;
  }
}

export async function downloadTrackOffline(song: Song, streamUrl: string): Promise<DownloadItem> {
  if (!streamUrl || song.demo) {
    throw new Error("No playable stream URL is available for offline saving.");
  }
  const response = await fetch(streamUrl, {
    method: "GET",
    mode: "cors",
    credentials: "omit",
  });
  if (!response.ok) {
    throw new Error(`Audio CDN responded with HTTP ${response.status}`);
  }
  const blob = await response.blob();
  const bytes = blob.size;
  const item: DownloadItem = {
    songId: song.id,
    song: createSnapshot(song) ?? song,
    status: "completed",
    bytes,
    downloadedAt: Date.now(),
  };
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction([META_STORE, BLOB_STORE], "readwrite");
    tx.objectStore(META_STORE).put(item);
    tx.objectStore(BLOB_STORE).put({ songId: song.id, blob });
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error("Failed to save offline audio."));
  });
  return item;
}

export async function removeDownload(songId: string): Promise<void> {
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction([META_STORE, BLOB_STORE], "readwrite");
    tx.objectStore(META_STORE).delete(songId);
    tx.objectStore(BLOB_STORE).delete(songId);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function clearAllDownloads(): Promise<void> {
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction([META_STORE, BLOB_STORE], "readwrite");
    tx.objectStore(META_STORE).clear();
    tx.objectStore(BLOB_STORE).clear();
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}
