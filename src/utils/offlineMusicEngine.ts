import { useEffect, useState } from 'react';
import type { BeatsRoomKey } from '../data/beatsRoomsData';
import type { LiveBeatsSong } from '../types/beatsLive';
import type { PodcastEpisodeItem } from '../types/beatsPodcasts';
import type { AudiobookChapter, AudiobookSummary } from '../types/audiobooks';
import type { JamendoTrack } from '../types/jamendo';
import { searchAudiusInBrowser, searchJamendoInBrowser } from './browserMusicApi';
import { resolvePodcastPlayInBrowser } from './browserPodcastsApi';

export const OFFLINE_EXPIRY_DAYS = 30;
export const OFFLINE_EXPIRY_MS = OFFLINE_EXPIRY_DAYS * 24 * 60 * 60 * 1000;
const CHUNK_SIZE_BYTES = 256 * 1024; // 256KB encrypted chunks
const DB_NAME = 'anibeats-offline-vault';
const DB_VERSION = 1;
const STORE_KEYS = 'keys';
const STORE_CHUNKS = 'chunks';
const STORE_TRACKS = 'tracks';
const COVERS_CACHE = 'anibeats-offline-covers-v1';
const META_CACHE = 'anibeats-offline-meta-v1';
const HQ_WIFI_PREF_KEY = 'anibeats:offline-hq-wifi:v1';

export type OfflineTrackKind = 'song' | 'jamendo' | 'podcast' | 'audiobook';
export type OfflineCcSource = 'audius' | 'jamendo' | 'podcast-rss' | 'librivox-pd';

export interface OfflineTrackRecord {
  id: string;
  lookupKeys: string[];
  kind: OfflineTrackKind;
  title: string;
  artist: string;
  coverUrl: string;
  mimeType: string;
  durationSec?: number;
  room?: BeatsRoomKey;
  licenseLabel: string;
  ccSource: OfflineCcSource;
  bitrateKbps: 128 | 256;
  byteSize: number;
  chunkCount: number;
  streamUrl128: string;
  streamUrl256?: string;
  downloadedAt: number;
  lastPlayedAt: number;
  expiresAt: number;
  liveSong?: LiveBeatsSong;
  jamendoTrack?: JamendoTrack;
  podcastEpisode?: PodcastEpisodeItem;
  audiobookChapter?: AudiobookChapter;
  audiobookTitle?: string;
}

export interface OfflineDownloadQueueItem {
  id: string;
  targetKey: string;
  kind: OfflineTrackKind;
  title: string;
  artist: string;
  coverUrl: string;
  status: 'queued' | 'resolving' | 'downloading' | 'encrypting';
  progressPct: number;
  bitrateKbps: 128 | 256;
  isUpgrade?: boolean;
}

export interface OfflineUnavailableNotice {
  targetKey: string;
  title: string;
  artist: string;
  message: string;
  similarCcTrack?: LiveBeatsSong | null;
  checkedAt: number;
}

export interface OfflineVaultSnapshot {
  initialized: boolean;
  tracks: OfflineTrackRecord[];
  queue: OfflineDownloadQueueItem[];
  unavailableByKey: Record<string, OfflineUnavailableNotice>;
  totalBytes: number;
  highQualityWifi: boolean;
}

interface EncryptedChunkRow {
  key: string;
  trackId: string;
  index: number;
  encrypted: boolean;
  iv: ArrayBuffer;
  data: ArrayBuffer;
  byteLength: number;
}

interface ResolveCcApiResponse {
  eligible: boolean;
  matchKind: 'exact' | 'unavailable';
  ccSource?: 'audius' | 'jamendo';
  ccTrackId?: string;
  ccTitle?: string;
  ccArtist?: string;
  licenseLabel?: string;
  streamUrl128?: string;
  streamUrl256?: string;
  coverUrl?: string;
  durationSec?: number;
  message?: string;
  similarCcTrack?: LiveBeatsSong | null;
}

function normalizeLookupText(value: string): string {
  return String(value ?? '')
    .toLowerCase()
    .replace(/\([^)]*\)|\[[^\]]*\]/g, ' ')
    .replace(/\b(feat\.?|ft\.?|official|audio|video|lyrics?|remaster(?:ed)?)\b/gi, ' ')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

export function buildSongLookupKey(title: string, artist: string): string {
  return `ta:${normalizeLookupText(title)}|${normalizeLookupText(artist)}`;
}

export function getLiveSongOfflineTargetKey(song: Pick<LiveBeatsSong, 'id' | 'title' | 'artist'>): string {
  if (song.id) return `song:${song.id}`;
  return buildSongLookupKey(song.title, song.artist);
}

export function getJamendoOfflineTargetKey(track: Pick<JamendoTrack, 'id' | 'title' | 'artistName'>): string {
  if (track.id) return `jamendo:${track.id}`;
  return buildSongLookupKey(track.title, track.artistName);
}

export function getPodcastOfflineTargetKey(episode: Pick<PodcastEpisodeItem, 'id'>): string {
  return `podcast:${episode.id}`;
}

export function getAudiobookOfflineTargetKey(chapter: Pick<AudiobookChapter, 'bookId' | 'id'>): string {
  return `audiobook:${chapter.bookId}:${chapter.id}`;
}

export function formatOfflineStorageUsed(totalBytes: number): string {
  if (!totalBytes || totalBytes <= 0) return '0 MB';
  const mb = totalBytes / (1024 * 1024);
  if (mb >= 1024) {
    return `${(mb / 1024).toFixed(2)} GB`;
  }
  if (mb >= 10) {
    return `${Math.round(mb)} MB`;
  }
  return `${Math.max(0.1, mb).toFixed(1)} MB`;
}

export function getDaysUntilExpiry(expiresAt: number): number {
  const diff = Math.max(0, expiresAt - Date.now());
  return Math.max(1, Math.ceil(diff / (24 * 60 * 60 * 1000)));
}

export function isLikelyWifiOrUnmetered(): boolean {
  if (typeof navigator === 'undefined') return true;
  if (!navigator.onLine) return false;
  const nav = navigator as Navigator & {
    connection?: {
      type?: string;
      effectiveType?: string;
      saveData?: boolean;
      downlink?: number;
    };
  };
  const conn = nav.connection;
  if (!conn) return true;
  if (conn.saveData) return false;
  if (conn.type === 'wifi' || conn.type === 'ethernet') return true;
  if (conn.type === 'cellular') return false;
  return (conn.effectiveType === '4g' || !conn.effectiveType) && (conn.downlink ?? 5) >= 3;
}

export function getHighQualityDownloadsEnabled(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.localStorage.getItem(HQ_WIFI_PREF_KEY) === '1';
  } catch {
    return false;
  }
}

export function setHighQualityDownloadsEnabled(enabled: boolean): void {
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(HQ_WIFI_PREF_KEY, enabled ? '1' : '0');
    } catch {
      // ignore storage failure
    }
  }
  offlineMusicManager.setHighQualityWifi(enabled);
}

// ── IndexedDB & Non-Extractable AES-GCM Crypto ───────────────────────────────
let dbPromise: Promise<IDBDatabase> | null = null;

function openOfflineDb(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    if (typeof window === 'undefined' || !('indexedDB' in window)) {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const request = window.indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_KEYS)) {
        db.createObjectStore(STORE_KEYS);
      }
      if (!db.objectStoreNames.contains(STORE_TRACKS)) {
        db.createObjectStore(STORE_TRACKS, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORE_CHUNKS)) {
        const chunkStore = db.createObjectStore(STORE_CHUNKS, { keyPath: 'key' });
        chunkStore.createIndex('byTrackId', 'trackId', { unique: false });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('IndexedDB open failed'));
  });
  return dbPromise;
}

function idbReq<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('IndexedDB request failed'));
  });
}

function txComplete(tx: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error('IndexedDB transaction failed'));
    tx.onabort = () => reject(tx.error ?? new Error('IndexedDB transaction aborted'));
  });
}

let cachedCryptoKey: CryptoKey | null = null;
let cachedXorSeed: Uint8Array | null = null;

async function getVaultCipher(): Promise<
  | { mode: 'aes-gcm'; key: CryptoKey }
  | { mode: 'xor'; seed: Uint8Array }
> {
  const db = await openOfflineDb();
  if (typeof crypto !== 'undefined' && crypto.subtle) {
    if (cachedCryptoKey) {
      return { mode: 'aes-gcm', key: cachedCryptoKey };
    }
    const readTx = db.transaction(STORE_KEYS, 'readonly');
    const existing = await idbReq<CryptoKey | undefined>(readTx.objectStore(STORE_KEYS).get('master'));
    if (existing) {
      cachedCryptoKey = existing;
      return { mode: 'aes-gcm', key: existing };
    }
    const generated = await crypto.subtle.generateKey(
      { name: 'AES-GCM', length: 256 },
      false, // non-extractable inside ANIBEATS origin
      ['encrypt', 'decrypt']
    );
    const writeTx = db.transaction(STORE_KEYS, 'readwrite');
    writeTx.objectStore(STORE_KEYS).put(generated, 'master');
    await txComplete(writeTx);
    cachedCryptoKey = generated;
    return { mode: 'aes-gcm', key: generated };
  }

  if (cachedXorSeed) return { mode: 'xor', seed: cachedXorSeed };
  const readTx = db.transaction(STORE_KEYS, 'readonly');
  const existingSeed = await idbReq<Uint8Array | undefined>(
    readTx.objectStore(STORE_KEYS).get('xorSeed')
  );
  if (existingSeed && existingSeed.length > 0) {
    cachedXorSeed = existingSeed;
    return { mode: 'xor', seed: existingSeed };
  }
  const seed = new Uint8Array(64);
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    crypto.getRandomValues(seed);
  } else {
    for (let i = 0; i < seed.length; i++) seed[i] = Math.floor(Math.random() * 256);
  }
  const writeTx = db.transaction(STORE_KEYS, 'readwrite');
  writeTx.objectStore(STORE_KEYS).put(seed, 'xorSeed');
  await txComplete(writeTx);
  cachedXorSeed = seed;
  return { mode: 'xor', seed };
}

async function encryptSlice(
  slice: Uint8Array,
  cipher: { mode: 'aes-gcm'; key: CryptoKey } | { mode: 'xor'; seed: Uint8Array }
): Promise<{ encrypted: boolean; iv: ArrayBuffer; data: ArrayBuffer }> {
  if (cipher.mode === 'aes-gcm') {
    const iv = new Uint8Array(12);
    crypto.getRandomValues(iv);
    const plainBuffer = slice.slice().buffer;
    const encryptedBuf = await crypto.subtle.encrypt(
      { name: 'AES-GCM', iv },
      cipher.key,
      plainBuffer
    );
    return {
      encrypted: true,
      iv: iv.buffer,
      data: encryptedBuf,
    };
  }
  const out = new Uint8Array(slice.length);
  for (let i = 0; i < slice.length; i++) {
    out[i] = slice[i] ^ cipher.seed[i % cipher.seed.length];
  }
  return {
    encrypted: false,
    iv: new ArrayBuffer(0),
    data: out.buffer,
  };
}

async function decryptChunk(
  chunk: EncryptedChunkRow,
  cipher: { mode: 'aes-gcm'; key: CryptoKey } | { mode: 'xor'; seed: Uint8Array }
): Promise<Uint8Array> {
  if (chunk.encrypted && cipher.mode === 'aes-gcm') {
    const decrypted = await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: new Uint8Array(chunk.iv) },
      cipher.key,
      chunk.data
    );
    return new Uint8Array(decrypted);
  }
  const raw = new Uint8Array(chunk.data);
  if (cipher.mode === 'xor') {
    const out = new Uint8Array(raw.length);
    for (let i = 0; i < raw.length; i++) {
      out[i] = raw[i] ^ cipher.seed[i % cipher.seed.length];
    }
    return out;
  }
  return raw;
}

async function putTrackAndEncryptedChunks(
  record: OfflineTrackRecord,
  rawBytes: Uint8Array,
  onEncryptProgress?: (pct: number) => void
): Promise<void> {
  const db = await openOfflineDb();
  const cipher = await getVaultCipher();
  const totalChunks = Math.max(1, Math.ceil(rawBytes.length / CHUNK_SIZE_BYTES));

  const encryptedRows: EncryptedChunkRow[] = [];
  for (let i = 0; i < totalChunks; i++) {
    const start = i * CHUNK_SIZE_BYTES;
    const end = Math.min(rawBytes.length, start + CHUNK_SIZE_BYTES);
    const slice = rawBytes.subarray(start, end);
    const enc = await encryptSlice(slice, cipher);
    encryptedRows.push({
      key: `${record.id}:${i}`,
      trackId: record.id,
      index: i,
      encrypted: enc.encrypted,
      iv: enc.iv,
      data: enc.data,
      byteLength: slice.length,
    });
    if (onEncryptProgress && (i % 4 === 0 || i === totalChunks - 1)) {
      onEncryptProgress(Math.round(((i + 1) / totalChunks) * 100));
    }
  }

  // Delete any old chunks for same track ID (e.g., upgrading 128k -> 256k)
  const delTx = db.transaction(STORE_CHUNKS, 'readwrite');
  const chunkIndex = delTx.objectStore(STORE_CHUNKS).index('byTrackId');
  const existingKeys = await idbReq<IDBValidKey[]>(chunkIndex.getAllKeys(record.id));
  for (const key of existingKeys) {
    delTx.objectStore(STORE_CHUNKS).delete(key);
  }
  await txComplete(delTx);

  const finalRecord: OfflineTrackRecord = {
    ...record,
    chunkCount: encryptedRows.length,
    byteSize: rawBytes.byteLength,
  };

  const writeTx = db.transaction([STORE_TRACKS, STORE_CHUNKS], 'readwrite');
  writeTx.objectStore(STORE_TRACKS).put(finalRecord);
  const chunkStore = writeTx.objectStore(STORE_CHUNKS);
  for (const row of encryptedRows) {
    chunkStore.put(row);
  }
  await txComplete(writeTx);

  await cacheTrackCoverOffline(finalRecord.coverUrl);
}

async function readAllTracksFromDb(): Promise<OfflineTrackRecord[]> {
  try {
    const db = await openOfflineDb();
    const tx = db.transaction(STORE_TRACKS, 'readonly');
    const items = await idbReq<OfflineTrackRecord[]>(tx.objectStore(STORE_TRACKS).getAll());
    return Array.isArray(items) ? items : [];
  } catch {
    return [];
  }
}

async function deleteTrackFromDb(trackId: string, coverUrl?: string): Promise<void> {
  try {
    const db = await openOfflineDb();
    const tx = db.transaction([STORE_TRACKS, STORE_CHUNKS], 'readwrite');
    tx.objectStore(STORE_TRACKS).delete(trackId);
    const chunkStore = tx.objectStore(STORE_CHUNKS);
    const idx = chunkStore.index('byTrackId');
    const keys = await idbReq<IDBValidKey[]>(idx.getAllKeys(trackId));
    for (const k of keys) {
      chunkStore.delete(k);
    }
    await txComplete(tx);
  } catch {
    // ignore cleanup error
  }
  if (coverUrl && typeof window !== 'undefined' && 'caches' in window) {
    try {
      const remaining = await readAllTracksFromDb();
      const stillReferenced = remaining.some((item) => item.coverUrl === coverUrl);
      if (!stillReferenced) {
        const cache = await window.caches.open(COVERS_CACHE);
        await cache.delete(coverUrl);
        navigator.serviceWorker?.controller?.postMessage({ type: 'DELETE_COVER', url: coverUrl });
      }
    } catch {
      // ignore cover cleanup
    }
  }
}

async function cacheTrackCoverOffline(coverUrl: string): Promise<void> {
  if (!coverUrl || typeof window === 'undefined') return;
  try {
    navigator.serviceWorker?.controller?.postMessage({ type: 'CACHE_COVER', url: coverUrl });
    if ('caches' in window) {
      const cache = await window.caches.open(COVERS_CACHE);
      const existing = await cache.match(coverUrl);
      if (!existing) {
        const res = await fetch(coverUrl, { mode: 'cors' }).catch(() => null);
        if (res && res.ok) {
          await cache.put(coverUrl, res);
        } else {
          const opaque = await fetch(coverUrl, { mode: 'no-cors' }).catch(() => null);
          if (opaque) await cache.put(coverUrl, opaque);
        }
      }
    }
  } catch {
    // non-fatal
  }
}

async function syncMetaCacheManifest(tracks: OfflineTrackRecord[]): Promise<void> {
  if (typeof window === 'undefined' || !('caches' in window)) return;
  try {
    const cache = await window.caches.open(META_CACHE);
    const summary = tracks.map((t) => ({
      id: t.id,
      title: t.title,
      artist: t.artist,
      expiresAt: t.expiresAt,
      bitrateKbps: t.bitrateKbps,
    }));
    await cache.put(
      'https://anibeats.offline/meta/index.json',
      new Response(JSON.stringify({ updatedAt: Date.now(), count: summary.length, summary }), {
        headers: { 'Content-Type': 'application/json' },
      })
    );
  } catch {
    // ignore
  }
}

async function fetchStreamWithProgress(
  url: string,
  onProgress: (pct: number) => void
): Promise<{ bytes: Uint8Array; mimeType: string }> {
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`Stream fetch failed (${response.status})`);
  }
  const contentType = response.headers.get('content-type') || 'audio/mpeg';
  if (contentType.toLowerCase().includes('text/html') || contentType.toLowerCase().includes('application/json')) {
    throw new Error('Unexpected non-audio stream response');
  }

  const totalHeader = Number(response.headers.get('content-length') || 0);
  const expectedBytes = Number.isFinite(totalHeader) && totalHeader > 0 ? totalHeader : 4.2 * 1024 * 1024;

  if (!response.body) {
    const buf = new Uint8Array(await response.arrayBuffer());
    onProgress(100);
    return { bytes: buf, mimeType: contentType };
  }

  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let loaded = 0;
  let lastReported = -1;

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    if (value && value.byteLength > 0) {
      chunks.push(value);
      loaded += value.byteLength;
      const pct = totalHeader > 0
        ? Math.min(99, Math.round((loaded / expectedBytes) * 100))
        : Math.min(94, Math.round((loaded / (loaded + 1.2 * 1024 * 1024)) * 100));
      if (pct !== lastReported) {
        lastReported = pct;
        onProgress(pct);
      }
    }
  }

  const combined = new Uint8Array(loaded);
  let offset = 0;
  for (const part of chunks) {
    combined.set(part, offset);
    offset += part.byteLength;
  }

  if (combined.byteLength < 12 * 1024) {
    throw new Error('Downloaded audio file too small');
  }
  onProgress(100);
  return { bytes: combined, mimeType: contentType.split(';')[0].trim() || 'audio/mpeg' };
}

// ── Manager Class ────────────────────────────────────────────────────────────
interface InternalJob {
  id: string;
  targetKey: string;
  kind: OfflineTrackKind;
  title: string;
  artist: string;
  coverUrl: string;
  status: OfflineDownloadQueueItem['status'];
  progressPct: number;
  bitrateKbps: 128 | 256;
  priority: number;
  isUpgrade?: boolean;
  liveSong?: LiveBeatsSong;
  jamendoTrack?: JamendoTrack;
  podcastEpisode?: PodcastEpisodeItem;
  audiobookBook?: AudiobookSummary;
  audiobookChapter?: AudiobookChapter;
  upgradeTrackId?: string;
}

class OfflineMusicManager {
  private initialized = false;
  private initPromise: Promise<void> | null = null;
  private tracks: OfflineTrackRecord[] = [];
  private jobs: InternalJob[] = [];
  private unavailableByKey: Record<string, OfflineUnavailableNotice> = {};
  private highQualityWifi = getHighQualityDownloadsEnabled();
  private runningWorkers = 0;
  private listeners = new Set<() => void>();
  private snapshot: OfflineVaultSnapshot = {
    initialized: false,
    tracks: [],
    queue: [],
    unavailableByKey: {},
    totalBytes: 0,
    highQualityWifi: this.highQualityWifi,
  };

  private emit(): void {
    const totalBytes = this.tracks.reduce((acc, item) => acc + (item.byteSize || 0), 0);
    this.snapshot = {
      initialized: this.initialized,
      tracks: [...this.tracks].sort((a, b) => b.downloadedAt - a.downloadedAt),
      queue: this.jobs.map((j) => ({
        id: j.id,
        targetKey: j.targetKey,
        kind: j.kind,
        title: j.title,
        artist: j.artist,
        coverUrl: j.coverUrl,
        status: j.status,
        progressPct: j.progressPct,
        bitrateKbps: j.bitrateKbps,
        isUpgrade: j.isUpgrade,
      })),
      unavailableByKey: { ...this.unavailableByKey },
      totalBytes,
      highQualityWifi: this.highQualityWifi,
    };
    for (const fn of this.listeners) {
      try {
        fn();
      } catch {
        // ignore listener failure
      }
    }
  }

  subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    void this.ensureInitialized();
    return () => {
      this.listeners.delete(listener);
    };
  }

  getSnapshot(): OfflineVaultSnapshot {
    return this.snapshot;
  }

  setHighQualityWifi(enabled: boolean): void {
    this.highQualityWifi = enabled;
    this.emit();
    if (enabled) {
      void this.maybeUpgradeTracksTo256OnWifi();
    }
  }

  async ensureInitialized(): Promise<void> {
    if (this.initialized) return;
    if (this.initPromise) return this.initPromise;
    this.initPromise = (async () => {
      await this.pruneExpiredAndReload();
      this.initialized = true;
      this.emit();
      if (this.highQualityWifi && isLikelyWifiOrUnmetered()) {
        void this.maybeUpgradeTracksTo256OnWifi();
      }
    })();
    return this.initPromise;
  }

  async pruneExpiredAndReload(): Promise<void> {
    const all = await readAllTracksFromDb();
    const now = Date.now();
    const valid: OfflineTrackRecord[] = [];
    for (const item of all) {
      if (!item.expiresAt || now > item.expiresAt) {
        await deleteTrackFromDb(item.id, item.coverUrl);
      } else {
        valid.push(item);
      }
    }
    this.tracks = valid;
    await syncMetaCacheManifest(valid);
    this.emit();
  }

  findMatchingTrack(keys: string[]): OfflineTrackRecord | null {
    const now = Date.now();
    for (const track of this.tracks) {
      if (track.expiresAt && now > track.expiresAt) continue;
      if (keys.includes(track.id)) return track;
      if (track.lookupKeys?.some((k) => keys.includes(k))) return track;
    }
    return null;
  }

  isTargetDownloaded(targetKey: string, extraKeys: string[] = []): boolean {
    return Boolean(this.findMatchingTrack([targetKey, ...extraKeys]));
  }

  getQueueItemForTarget(targetKey: string, extraKeys: string[] = []): OfflineDownloadQueueItem | null {
    const allKeys = new Set([targetKey, ...extraKeys]);
    const job = this.jobs.find((j) => allKeys.has(j.targetKey));
    if (!job) return null;
    return {
      id: job.id,
      targetKey: job.targetKey,
      kind: job.kind,
      title: job.title,
      artist: job.artist,
      coverUrl: job.coverUrl,
      status: job.status,
      progressPct: job.progressPct,
      bitrateKbps: job.bitrateKbps,
      isUpgrade: job.isUpgrade,
    };
  }

  getUnavailableNotice(targetKey: string): OfflineUnavailableNotice | null {
    return this.unavailableByKey[targetKey] ?? null;
  }

  clearUnavailableNotice(targetKey: string): void {
    if (this.unavailableByKey[targetKey]) {
      delete this.unavailableByKey[targetKey];
      this.emit();
    }
  }

  async downloadLiveSong(song: LiveBeatsSong, priority = 2): Promise<void> {
    await this.ensureInitialized();
    const targetKey = getLiveSongOfflineTargetKey(song);
    const taKey = buildSongLookupKey(song.title, song.artist);
    if (this.isTargetDownloaded(targetKey, [taKey])) return;
    if (this.jobs.some((j) => j.targetKey === targetKey || j.targetKey === taKey)) return;

    delete this.unavailableByKey[targetKey];
    this.jobs.push({
      id: `${targetKey}:${Date.now()}`,
      targetKey,
      kind: 'song',
      title: song.title,
      artist: song.artist,
      coverUrl: song.cover_url || '/icon.svg',
      status: 'queued',
      progressPct: 0,
      bitrateKbps: 128,
      priority,
      liveSong: song,
    });
    this.emit();
    this.pumpQueue();
  }

  async downloadJamendoTrack(track: JamendoTrack, priority = 2): Promise<void> {
    await this.ensureInitialized();
    if (!track.downloadAllowed) return;
    const targetKey = getJamendoOfflineTargetKey(track);
    const taKey = buildSongLookupKey(track.title, track.artistName);
    if (this.isTargetDownloaded(targetKey, [taKey])) return;
    if (this.jobs.some((j) => j.targetKey === targetKey)) return;

    delete this.unavailableByKey[targetKey];
    this.jobs.push({
      id: `${targetKey}:${Date.now()}`,
      targetKey,
      kind: 'jamendo',
      title: track.title,
      artist: track.artistName,
      coverUrl: track.imageUrl || '/icon.svg',
      status: 'queued',
      progressPct: 0,
      bitrateKbps: 128,
      priority,
      jamendoTrack: track,
    });
    this.emit();
    this.pumpQueue();
  }

  async downloadPodcastEpisode(episode: PodcastEpisodeItem, priority = 2): Promise<void> {
    await this.ensureInitialized();
    const targetKey = getPodcastOfflineTargetKey(episode);
    if (!episode.downloadAllowed) {
      this.unavailableByKey[targetKey] = {
        targetKey,
        title: episode.title,
        artist: episode.podcastTitle,
        message: 'RSS feed disabled offline downloads for this episode.',
        checkedAt: Date.now(),
      };
      this.emit();
      return;
    }
    if (this.isTargetDownloaded(targetKey)) return;
    if (this.jobs.some((j) => j.targetKey === targetKey)) return;

    delete this.unavailableByKey[targetKey];
    this.jobs.push({
      id: `${targetKey}:${Date.now()}`,
      targetKey,
      kind: 'podcast',
      title: episode.title,
      artist: episode.podcastTitle,
      coverUrl: episode.artworkUrl || episode.podcastArtworkUrl || '/icon.svg',
      status: 'queued',
      progressPct: 0,
      bitrateKbps: 128,
      priority,
      podcastEpisode: episode,
    });
    this.emit();
    this.pumpQueue();
  }

  async downloadAudiobookChapter(
    book: AudiobookSummary,
    chapter: AudiobookChapter,
    priority = 2
  ): Promise<void> {
    await this.ensureInitialized();
    // Legal safeguard: only public-domain LibriVox audiobooks may be downloaded offline
    if (!book.isPublicDomain || !book.downloadAllowed) return;
    const targetKey = getAudiobookOfflineTargetKey(chapter);
    if (this.tracks.some((t) => t.id === targetKey)) return;
    if (this.jobs.some((j) => j.targetKey === targetKey)) return;

    delete this.unavailableByKey[targetKey];
    this.jobs.push({
      id: `${targetKey}:${Date.now()}`,
      targetKey,
      kind: 'audiobook',
      title: `${book.title} · ${chapter.title}`,
      artist: book.author,
      coverUrl: book.coverUrl || '/icon.svg',
      status: 'queued',
      progressPct: 0,
      bitrateKbps: 128,
      priority,
      audiobookBook: book,
      audiobookChapter: chapter,
    });
    this.emit();
    this.pumpQueue();
  }

  async downloadAudiobookChapters(book: AudiobookSummary, chapters: AudiobookChapter[]): Promise<void> {
    if (!book.isPublicDomain || !book.downloadAllowed) return;
    for (let i = 0; i < chapters.length; i += 1) {
      await this.downloadAudiobookChapter(book, chapters[i], i < 2 ? 1 : 5);
    }
  }

  async downloadPlaylist(songs: LiveBeatsSong[]): Promise<void> {
    await this.ensureInitialized();
    if (!songs.length) return;
    // First 3 songs get highest priority (1) so they finish immediately, rest queue sequentially (priority 5)
    for (let i = 0; i < songs.length; i++) {
      const song = songs[i];
      const priority = i < 3 ? 1 : 5;
      await this.downloadLiveSong(song, priority);
    }
  }

  async maybeUpgradeTracksTo256OnWifi(): Promise<void> {
    await this.ensureInitialized();
    if (!this.highQualityWifi || !isLikelyWifiOrUnmetered()) return;

    for (const track of this.tracks) {
      if (track.bitrateKbps === 128 && track.streamUrl256 && !this.jobs.some((j) => j.upgradeTrackId === track.id)) {
        this.jobs.push({
          id: `upgrade:${track.id}`,
          targetKey: track.id,
          kind: track.kind,
          title: track.title,
          artist: track.artist,
          coverUrl: track.coverUrl,
          status: 'queued',
          progressPct: 0,
          bitrateKbps: 256,
          priority: 10,
          isUpgrade: true,
          upgradeTrackId: track.id,
          liveSong: track.liveSong,
          jamendoTrack: track.jamendoTrack,
        });
      }
    }
    this.emit();
    this.pumpQueue();
  }

  async removeOfflineTrack(trackId: string): Promise<void> {
    await this.ensureInitialized();
    const existing = this.tracks.find((t) => t.id === trackId || t.lookupKeys.includes(trackId));
    const resolvedId = existing?.id || trackId;
    await deleteTrackFromDb(resolvedId, existing?.coverUrl);
    this.tracks = this.tracks.filter((t) => t.id !== resolvedId);
    await syncMetaCacheManifest(this.tracks);
    this.emit();
  }

  async clearAllOfflineTracks(): Promise<void> {
    await this.ensureInitialized();
    const copy = [...this.tracks];
    for (const t of copy) {
      await deleteTrackFromDb(t.id, t.coverUrl);
    }
    this.tracks = [];
    await syncMetaCacheManifest([]);
    this.emit();
  }

  private pumpQueue(): void {
    const maxConcurrency = 2;
    while (this.runningWorkers < maxConcurrency) {
      const next = this.jobs
        .filter((j) => j.status === 'queued')
        .sort((a, b) => a.priority - b.priority)[0];
      if (!next) break;
      this.runningWorkers += 1;
      void this.runJob(next).finally(() => {
        this.runningWorkers = Math.max(0, this.runningWorkers - 1);
        this.pumpQueue();
      });
    }
  }

  private removeJob(jobId: string): void {
    this.jobs = this.jobs.filter((j) => j.id !== jobId);
    this.emit();
  }

  private async runJob(job: InternalJob): Promise<void> {
    try {
      if (job.isUpgrade && job.upgradeTrackId) {
        await this.runBitrateUpgradeJob(job);
        return;
      }

      if (job.kind === 'song' && job.liveSong) {
        await this.runLiveSongJob(job, job.liveSong);
        return;
      }

      if (job.kind === 'jamendo' && job.jamendoTrack) {
        await this.runJamendoJob(job, job.jamendoTrack);
        return;
      }

      if (job.kind === 'podcast' && job.podcastEpisode) {
        await this.runPodcastJob(job, job.podcastEpisode);
        return;
      }

      if (job.kind === 'audiobook' && job.audiobookBook && job.audiobookChapter) {
        await this.runAudiobookJob(job, job.audiobookBook, job.audiobookChapter);
      }
    } catch {
      if (!this.unavailableByKey[job.targetKey] && !job.isUpgrade) {
        this.unavailableByKey[job.targetKey] = {
          targetKey: job.targetKey,
          title: job.title,
          artist: job.artist,
          message: 'Download interrupted — check connection and retry.',
          checkedAt: Date.now(),
        };
      }
    } finally {
      this.removeJob(job.id);
    }
  }

  private async runBitrateUpgradeJob(job: InternalJob): Promise<void> {
    const existing = this.tracks.find((t) => t.id === job.upgradeTrackId);
    if (!existing || !existing.streamUrl256 || !isLikelyWifiOrUnmetered()) return;

    job.status = 'downloading';
    this.emit();
    const { bytes, mimeType } = await fetchStreamWithProgress(existing.streamUrl256, (pct) => {
      job.progressPct = Math.min(92, pct);
      this.emit();
    });
    job.status = 'encrypting';
    this.emit();

    const upgraded: OfflineTrackRecord = {
      ...existing,
      bitrateKbps: 256,
      mimeType: mimeType || existing.mimeType,
      byteSize: bytes.byteLength,
    };
    await putTrackAndEncryptedChunks(upgraded, bytes, (encPct) => {
      job.progressPct = 92 + Math.round(encPct * 0.08);
      this.emit();
    });
    this.tracks = [upgraded, ...this.tracks.filter((t) => t.id !== upgraded.id)];
    await syncMetaCacheManifest(this.tracks);
    this.emit();
  }

  private async runLiveSongJob(job: InternalJob, song: LiveBeatsSong): Promise<void> {
    job.status = 'resolving';
    job.progressPct = 4;
    this.emit();

    let streamUrl128 = '';
    let streamUrl256: string | undefined;
    let ccSource: OfflineCcSource = 'audius';
    let licenseLabel = 'Creative Commons / Artist Permitted';
    let ccTitle = song.title;
    let ccArtist = song.artist;
    let ccCover = song.cover_url;
    let durationSec = song.durationSec;

    if (song.sourceProvider === 'audius' && song.id) {
      const rawId = encodeURIComponent(song.id.replace(/^audius:/i, ''));
      const direct =
        song.audio_url?.startsWith('http')
          ? song.audio_url
          : `https://discoveryprovider.audius.co/v1/tracks/${rawId}/stream?app_name=ANIBEATS`;
      streamUrl128 = direct;
      streamUrl256 = direct;
      ccSource = 'audius';
      licenseLabel = 'Audius Artist-Permitted Stream';
    } else if (song.sourceProvider === 'jamendo' && song.audio_url && !song.audio_url.startsWith('/api/')) {
      streamUrl128 = song.audio_url;
      streamUrl256 = song.audio_url;
      ccSource = 'jamendo';
      licenseLabel = 'Creative Commons (Jamendo)';
    } else if (song.audio_url?.startsWith('http')) {
      streamUrl128 = song.audio_url;
      streamUrl256 = song.audio_url;
      ccSource = 'audius';
      licenseLabel = 'Creative Commons / Artist Permitted';
    } else {
      const queryText = `${song.artist || ''} ${song.title}`.trim();
      const [audiusHits, jamendoRes] = await Promise.all([
        searchAudiusInBrowser(queryText, 5, 2500),
        searchJamendoInBrowser(queryText, 5, 2500),
      ]);
      const targetTitle = song.title.toLowerCase().replace(/[^a-z0-9]/g, '');
      const audiusExact = audiusHits.find((h) => {
        const ht = h.title.toLowerCase().replace(/[^a-z0-9]/g, '');
        return Boolean(h.audio_url) && (ht.includes(targetTitle) || targetTitle.includes(ht));
      });
      const jamExact = jamendoRes.rawTracks.find((t) => {
        const jt = t.title.toLowerCase().replace(/[^a-z0-9]/g, '');
        return Boolean(t.audioUrl) && (jt.includes(targetTitle) || targetTitle.includes(jt));
      });

      if (audiusExact?.audio_url) {
        streamUrl128 = audiusExact.audio_url;
        streamUrl256 = audiusExact.audio_url;
        ccSource = 'audius';
        licenseLabel = 'Audius Artist-Permitted Stream';
        ccTitle = audiusExact.title;
        ccArtist = audiusExact.artist;
        ccCover = audiusExact.cover_url || song.cover_url;
        durationSec = audiusExact.durationSec || song.durationSec;
      } else if (jamExact?.audioUrl) {
        streamUrl128 = jamExact.audioUrl;
        streamUrl256 = jamExact.audioUrl;
        ccSource = 'jamendo';
        licenseLabel = 'Creative Commons (Jamendo)';
        ccTitle = jamExact.title;
        ccArtist = jamExact.artistName;
        ccCover = jamExact.imageUrl || song.cover_url;
        durationSec = jamExact.durationSec || song.durationSec;
      } else {
        const similar: LiveBeatsSong | null = audiusHits[0]?.audio_url
          ? {
              ...audiusHits[0],
              sourceProvider: 'audius',
            }
          : null;
        this.unavailableByKey[job.targetKey] = {
          targetKey: job.targetKey,
          title: song.title,
          artist: song.artist,
          message: 'Offline not available for this song — try CC version',
          similarCcTrack: similar,
          checkedAt: Date.now(),
        };
        this.emit();
        return;
      }
    }

    const use256Direct = this.highQualityWifi && isLikelyWifiOrUnmetered() && Boolean(streamUrl256);
    const chosenUrl = use256Direct && streamUrl256 ? streamUrl256 : streamUrl128;
    const chosenBitrate: 128 | 256 = use256Direct ? 256 : 128;
    job.bitrateKbps = chosenBitrate;
    job.status = 'downloading';
    this.emit();

    const { bytes, mimeType } = await fetchStreamWithProgress(chosenUrl, (pct) => {
      job.progressPct = Math.max(5, Math.min(92, pct));
      this.emit();
    });

    job.status = 'encrypting';
    this.emit();

    const now = Date.now();
    const lookupKeys = Array.from(
      new Set([
        job.targetKey,
        song.id,
        buildSongLookupKey(song.title, song.artist),
        buildSongLookupKey(ccTitle, ccArtist),
      ].filter(Boolean))
    );

    const record: OfflineTrackRecord = {
      id: job.targetKey,
      lookupKeys,
      kind: 'song',
      title: song.title,
      artist: song.artist,
      coverUrl: ccCover || song.cover_url || '/icon.svg',
      mimeType,
      durationSec,
      room: song.room,
      licenseLabel,
      ccSource,
      bitrateKbps: chosenBitrate,
      byteSize: bytes.byteLength,
      chunkCount: 0,
      streamUrl128,
      streamUrl256,
      downloadedAt: now,
      lastPlayedAt: now,
      expiresAt: now + OFFLINE_EXPIRY_MS,
      liveSong: {
        ...song,
        title: song.title,
        artist: song.artist,
        cover_url: ccCover || song.cover_url,
      },
    };

    await putTrackAndEncryptedChunks(record, bytes, (encPct) => {
      job.progressPct = 92 + Math.round(encPct * 0.08);
      this.emit();
    });

    this.tracks = [record, ...this.tracks.filter((t) => t.id !== record.id)];
    await syncMetaCacheManifest(this.tracks);
    this.emit();
  }

  private async runJamendoJob(job: InternalJob, track: JamendoTrack): Promise<void> {
    job.status = 'resolving';
    job.progressPct = 4;
    this.emit();

    const source = track.source === 'audius' ? 'audius' : 'jamendo';
    const rawId = track.sourceTrackId || track.id.replace(/^(audius|jamendo):/i, '');
    const directAudio =
      track.audioUrl?.startsWith('http')
        ? track.audioUrl
        : source === 'audius'
          ? `https://discoveryprovider.audius.co/v1/tracks/${encodeURIComponent(rawId)}/stream?app_name=ANIBEATS`
          : `https://prod-1.storage.jamendo.com/download/track/${encodeURIComponent(rawId)}/mp32/`;

    const streamUrl128 = directAudio;
    const streamUrl256 = directAudio;

    const use256Direct = this.highQualityWifi && isLikelyWifiOrUnmetered();
    const chosenUrl = use256Direct ? streamUrl256 : streamUrl128;
    const chosenBitrate: 128 | 256 = use256Direct ? 256 : 128;
    job.bitrateKbps = chosenBitrate;
    job.status = 'downloading';
    this.emit();

    const { bytes, mimeType } = await fetchStreamWithProgress(chosenUrl, (pct) => {
      job.progressPct = Math.max(5, Math.min(92, pct));
      this.emit();
    });

    job.status = 'encrypting';
    this.emit();

    const now = Date.now();
    const record: OfflineTrackRecord = {
      id: job.targetKey,
      lookupKeys: [job.targetKey, track.id, buildSongLookupKey(track.title, track.artistName)],
      kind: 'jamendo',
      title: track.title,
      artist: track.artistName,
      coverUrl: track.imageUrl || '/icon.svg',
      mimeType,
      durationSec: track.durationSec,
      licenseLabel: track.licenseLabel || 'Creative Commons',
      ccSource: source,
      bitrateKbps: chosenBitrate,
      byteSize: bytes.byteLength,
      chunkCount: 0,
      streamUrl128,
      streamUrl256,
      downloadedAt: now,
      lastPlayedAt: now,
      expiresAt: now + OFFLINE_EXPIRY_MS,
      jamendoTrack: track,
    };

    await putTrackAndEncryptedChunks(record, bytes, (encPct) => {
      job.progressPct = 92 + Math.round(encPct * 0.08);
      this.emit();
    });

    this.tracks = [record, ...this.tracks.filter((t) => t.id !== record.id)];
    await syncMetaCacheManifest(this.tracks);
    this.emit();
  }

  private async runPodcastJob(job: InternalJob, episode: PodcastEpisodeItem): Promise<void> {
    job.status = 'resolving';
    job.progressPct = 4;
    this.emit();

    let proxyUrl = episode.audioUrl;
    try {
      const resolved = await resolvePodcastPlayInBrowser(episode, false);
      if (resolved?.audioUrl) {
        proxyUrl = resolved.audioUrl;
      }
    } catch {
      // fall back cleanly to episode.audioUrl
    }

    job.status = 'downloading';
    this.emit();

    const { bytes, mimeType } = await fetchStreamWithProgress(proxyUrl, (pct) => {
      job.progressPct = Math.max(5, Math.min(92, pct));
      this.emit();
    });

    job.status = 'encrypting';
    this.emit();

    const now = Date.now();
    const record: OfflineTrackRecord = {
      id: job.targetKey,
      lookupKeys: [job.targetKey, episode.id, episode.audioUrl],
      kind: 'podcast',
      title: episode.title,
      artist: episode.podcastTitle,
      coverUrl: episode.artworkUrl || episode.podcastArtworkUrl || '/icon.svg',
      mimeType,
      durationSec: episode.durationSec,
      licenseLabel: 'RSS Podcast Offline Cache',
      ccSource: 'podcast-rss',
      bitrateKbps: 128,
      byteSize: bytes.byteLength,
      chunkCount: 0,
      streamUrl128: proxyUrl,
      downloadedAt: now,
      lastPlayedAt: now,
      expiresAt: now + OFFLINE_EXPIRY_MS,
      podcastEpisode: episode,
    };

    await putTrackAndEncryptedChunks(record, bytes, (encPct) => {
      job.progressPct = 92 + Math.round(encPct * 0.08);
      this.emit();
    });

    this.tracks = [record, ...this.tracks.filter((t) => t.id !== record.id)];
    await syncMetaCacheManifest(this.tracks);
    this.emit();
  }

  private async runAudiobookJob(
    job: InternalJob,
    book: AudiobookSummary,
    chapter: AudiobookChapter
  ): Promise<void> {
    job.status = 'downloading';
    job.progressPct = 5;
    this.emit();

    // Always prefer light 64kbps on cellular/slow Gambia connections, 128kbps on unmetered Wi-Fi if HQ enabled
    const useHigh = this.highQualityWifi && isLikelyWifiOrUnmetered() && Boolean(chapter.audioUrlHigh);
    const rawArchiveUrl = useHigh ? chapter.audioUrlHigh : chapter.audioUrlLight || chapter.audioUrlHigh;
    const proxyUrl = rawArchiveUrl;

    const { bytes, mimeType } = await fetchStreamWithProgress(proxyUrl, (pct) => {
      job.progressPct = Math.max(5, Math.min(92, pct));
      this.emit();
    });

    job.status = 'encrypting';
    this.emit();

    const now = Date.now();
    const record: OfflineTrackRecord = {
      id: job.targetKey,
      lookupKeys: [job.targetKey, chapter.id, chapter.audioUrlLight, chapter.audioUrlHigh].filter(Boolean),
      kind: 'audiobook',
      title: `${book.title} · ${chapter.title}`,
      artist: book.author,
      coverUrl: book.coverUrl || '/icon.svg',
      mimeType,
      durationSec: chapter.durationSec,
      licenseLabel: 'LibriVox Public Domain · 30-Day In-App Cache',
      ccSource: 'librivox-pd',
      bitrateKbps: 128,
      byteSize: bytes.byteLength,
      chunkCount: 0,
      streamUrl128: proxyUrl,
      downloadedAt: now,
      lastPlayedAt: now,
      expiresAt: now + OFFLINE_EXPIRY_MS,
      audiobookChapter: chapter,
      audiobookTitle: book.title,
    };

    await putTrackAndEncryptedChunks(record, bytes, (encPct) => {
      job.progressPct = 92 + Math.round(encPct * 0.08);
      this.emit();
    });

    this.tracks = [record, ...this.tracks.filter((t) => t.id !== record.id)];
    await syncMetaCacheManifest(this.tracks);
    this.emit();
  }
}

export const offlineMusicManager = new OfflineMusicManager();

// ── Decryption & Offline Playback Resolvers ──────────────────────────────────
export async function resolveOfflineAudioBlobUrl(params: {
  id?: string;
  title?: string;
  artist?: string;
}): Promise<{ blobUrl: string; record: OfflineTrackRecord } | null> {
  await offlineMusicManager.ensureInitialized();
  const keys: string[] = [];
  if (params.id) {
    keys.push(params.id, `song:${params.id}`, `jamendo:${params.id}`, `podcast:${params.id}`);
  }
  if (params.title) {
    keys.push(buildSongLookupKey(params.title, params.artist || ''));
  }

  const record = offlineMusicManager.findMatchingTrack(keys);
  if (!record) return null;

  const now = Date.now();
  if (record.expiresAt && now > record.expiresAt) {
    await offlineMusicManager.removeOfflineTrack(record.id);
    return null;
  }

  try {
    const db = await openOfflineDb();
    const cipher = await getVaultCipher();
    const chunkTx = db.transaction(STORE_CHUNKS, 'readonly');
    const idx = chunkTx.objectStore(STORE_CHUNKS).index('byTrackId');
    const chunks = await idbReq<EncryptedChunkRow[]>(idx.getAll(record.id));
    if (!chunks || chunks.length === 0) return null;

    chunks.sort((a, b) => a.index - b.index);
    const decryptedParts: BlobPart[] = [];
    for (const chunk of chunks) {
      const plain = await decryptChunk(chunk, cipher);
      decryptedParts.push(plain.buffer as ArrayBuffer);
    }

    // Refresh 30-day inactivity TTL on every play
    const updatedRecord: OfflineTrackRecord = {
      ...record,
      lastPlayedAt: now,
      expiresAt: now + OFFLINE_EXPIRY_MS,
    };
    const updateTx = db.transaction(STORE_TRACKS, 'readwrite');
    updateTx.objectStore(STORE_TRACKS).put(updatedRecord);
    await txComplete(updateTx);

    const blob = new Blob(decryptedParts, { type: record.mimeType || 'audio/mpeg' });
    return {
      blobUrl: URL.createObjectURL(blob),
      record: updatedRecord,
    };
  } catch {
    return null;
  }
}

export async function resolveOfflinePodcastBlobUrl(episodeId: string): Promise<string | null> {
  const res = await resolveOfflineAudioBlobUrl({ id: episodeId });
  return res?.blobUrl ?? null;
}

// ── React Hooks ──────────────────────────────────────────────────────────────
export function useOnlineStatus(): boolean {
  const [isOnline, setIsOnline] = useState<boolean>(() =>
    typeof navigator === 'undefined' ? true : navigator.onLine
  );

  useEffect(() => {
    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  return isOnline;
}

export function useOfflineMusicState(): OfflineVaultSnapshot {
  const [snapshot, setSnapshot] = useState<OfflineVaultSnapshot>(() =>
    offlineMusicManager.getSnapshot()
  );

  useEffect(() => {
    let active = true;
    const sync = () => {
      if (active) setSnapshot(offlineMusicManager.getSnapshot());
    };
    const unsubscribe = offlineMusicManager.subscribe(sync);
    void offlineMusicManager.ensureInitialized().then(sync);
    return () => {
      active = false;
      unsubscribe();
    };
  }, []);

  return snapshot;
}
