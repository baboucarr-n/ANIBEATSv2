import type {
  LiveBeatsSong,
  LivePaginatedSongsResponse,
  LiveSearchResponse,
  LiveTrendingPageResponse,
  NewReleasesPageResponse,
} from '../types/beatsLive';
import type {
  VaultCategorySummary,
  VaultPlaylistDetailResponse,
} from '../types/beatsVault';
import { fetchApiJsonIfAvailable, resolvePlayInBrowser } from './browserMusicApi';

export type AudioQualityMode = 'auto' | 'data-saver' | 'high';

export type CachedUnifiedSourceKey =
  | 'youtube-audio'
  | 'audius'
  | 'soundcloud'
  | 'jamendo'
  | 'preview';

export interface CachedUnifiedPlayResponse {
  url: string;
  lightUrl: string;
  highUrl?: string;
  bitrateKbps?: number;
  qualityTier?: 'light' | 'high';
  source: CachedUnifiedSourceKey;
  sourceLabel: string;
  isPreview: boolean;
  title: string;
  artist: string;
  videoId?: string;
  artworkUrl?: string;
  durationSec?: number;
  cached?: boolean;
}

const CACHE_PREFIX = 'anibeats:cache:v1:';
const QUALITY_STORAGE_KEY = 'anibeats:audio-quality:v1';
const PLAYED_SONGS_STORAGE_KEY = 'anibeats:played-songs:v1';
const MAX_PLAYED_SONGS_CACHE = 50;
const DAY_MS = 24 * 60 * 60 * 1000;

interface StoredEnvelope<T> {
  savedAt: number;
  expiresAt: number;
  data: T;
}

interface StoredPlayedSongEntry {
  songKey: string;
  savedAt: number;
  expiresAt: number;
  data: CachedUnifiedPlayResponse;
}

const memoryCache = new Map<string, StoredEnvelope<unknown>>();
const sessionPlayCache = new Map<string, CachedUnifiedPlayResponse>();
const inFlightPlayMap = new Map<string, Promise<CachedUnifiedPlayResponse | null>>();
const warmedRangeUrls = new Set<string>();

function readEnvelope<T>(key: string): T | null {
  const fullKey = `${CACHE_PREFIX}${key}`;
  const now = Date.now();
  const mem = memoryCache.get(fullKey) as StoredEnvelope<T> | undefined;
  if (mem) {
    if (mem.expiresAt > now) {
      return mem.data;
    }
    memoryCache.delete(fullKey);
  }
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(fullKey);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as StoredEnvelope<T>;
    if (!parsed || typeof parsed.expiresAt !== 'number' || parsed.expiresAt <= now) {
      window.localStorage.removeItem(fullKey);
      return null;
    }
    memoryCache.set(fullKey, parsed);
    return parsed.data;
  } catch {
    return null;
  }
}

function evictOldestCacheEntries(count = 6): void {
  if (typeof window === 'undefined') return;
  try {
    const entries: Array<{ key: string; savedAt: number }> = [];
    for (let i = 0; i < window.localStorage.length; i++) {
      const k = window.localStorage.key(i);
      if (!k || !k.startsWith(CACHE_PREFIX)) continue;
      let savedAt = 0;
      try {
        const parsed = JSON.parse(window.localStorage.getItem(k) || '{}') as {
          savedAt?: number;
        };
        savedAt = typeof parsed.savedAt === 'number' ? parsed.savedAt : 0;
      } catch {
        savedAt = 0;
      }
      entries.push({ key: k, savedAt });
    }
    entries.sort((a, b) => a.savedAt - b.savedAt);
    for (const item of entries.slice(0, count)) {
      window.localStorage.removeItem(item.key);
    }
  } catch {
    // ignore storage eviction error
  }
}

function writeEnvelope<T>(key: string, data: T, ttlMs = DAY_MS): void {
  const fullKey = `${CACHE_PREFIX}${key}`;
  const now = Date.now();
  const env: StoredEnvelope<T> = {
    savedAt: now,
    expiresAt: now + ttlMs,
    data,
  };
  memoryCache.set(fullKey, env);
  if (typeof window === 'undefined') return;
  const serialized = JSON.stringify(env);
  try {
    window.localStorage.setItem(fullKey, serialized);
  } catch {
    evictOldestCacheEntries(8);
    try {
      window.localStorage.setItem(fullKey, serialized);
    } catch {
      // keep in memoryCache even if localStorage is full
    }
  }
}

export interface CachedVaultHomeData {
  spotifyCategories: VaultCategorySummary[];
  appleCategories: VaultCategorySummary[];
}

export function getCachedVaultHome(): CachedVaultHomeData | null {
  return readEnvelope<CachedVaultHomeData>('vault-home');
}

export function setCachedVaultHome(data: CachedVaultHomeData): void {
  if (!data.spotifyCategories.length && !data.appleCategories.length) return;
  writeEnvelope('vault-home', data, DAY_MS);
}

export function getCachedVaultPlaylist(
  playlistId: string
): VaultPlaylistDetailResponse | null {
  if (!playlistId) return null;
  return readEnvelope<VaultPlaylistDetailResponse>(`vault-pl:${playlistId}`);
}

export function setCachedVaultPlaylist(
  playlistId: string,
  data: VaultPlaylistDetailResponse
): void {
  if (!playlistId || !Array.isArray(data.tracks) || data.tracks.length === 0) return;
  writeEnvelope(`vault-pl:${playlistId}`, data, DAY_MS);
}

export function getCachedLiveTrending(page = 1): LiveTrendingPageResponse | null {
  return readEnvelope<LiveTrendingPageResponse>(`live-trending:${page}`);
}

export function setCachedLiveTrending(
  page: number,
  data: LiveTrendingPageResponse
): void {
  if (!Array.isArray(data.songs) || data.songs.length === 0) return;
  writeEnvelope(`live-trending:${page}`, data, DAY_MS);
}

export function getCachedLiveRoom(
  roomKey: string,
  page = 1
): LivePaginatedSongsResponse | null {
  if (!roomKey) return null;
  return readEnvelope<LivePaginatedSongsResponse>(`live-room:${roomKey}:${page}`);
}

export function setCachedLiveRoom(
  roomKey: string,
  page: number,
  data: LivePaginatedSongsResponse
): void {
  if (!roomKey || !Array.isArray(data.songs) || data.songs.length === 0) return;
  writeEnvelope(`live-room:${roomKey}:${page}`, data, DAY_MS);
}

export function getCachedGlobalSearch(
  query: string,
  page = 1
): LiveSearchResponse | null {
  const norm = query.trim().toLowerCase().replace(/\s+/g, ' ');
  if (!norm) return null;
  return readEnvelope<LiveSearchResponse>(`gsearch:${norm}:${page}`);
}

export function setCachedGlobalSearch(
  query: string,
  page: number,
  data: LiveSearchResponse
): void {
  const norm = query.trim().toLowerCase().replace(/\s+/g, ' ');
  if (!norm || !Array.isArray(data.songs) || data.songs.length === 0) return;
  writeEnvelope(`gsearch:${norm}:${page}`, data, DAY_MS);
}

export function getCachedNewReleases(page = 1): NewReleasesPageResponse | null {
  const todayKey = new Date().toISOString().slice(0, 10);
  return readEnvelope<NewReleasesPageResponse>(`new-rel:${todayKey}:${page}`);
}

export function setCachedNewReleases(
  page: number,
  data: NewReleasesPageResponse
): void {
  if (!Array.isArray(data.songs) || data.songs.length === 0) return;
  const dateKey = data.dateKey || new Date().toISOString().slice(0, 10);
  writeEnvelope(`new-rel:${dateKey}:${page}`, data, DAY_MS);
}

export function getSavedAudioQuality(): AudioQualityMode {
  if (typeof window === 'undefined') return 'auto';
  try {
    const raw = window.localStorage.getItem(QUALITY_STORAGE_KEY);
    if (raw === 'data-saver' || raw === 'high' || raw === 'auto') {
      return raw;
    }
  } catch {
    // ignore storage errors
  }
  return 'auto';
}

export function saveAudioQuality(mode: AudioQualityMode): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(QUALITY_STORAGE_KEY, mode);
  } catch {
    // ignore storage errors
  }
}

export function buildPlaySongCacheKey(
  title: string,
  artist: string,
  room?: string
): string {
  const cleanTitle = title.trim().toLowerCase().replace(/\s+/g, ' ');
  const cleanArtist = artist.trim().toLowerCase().replace(/\s+/g, ' ');
  const isInstrumental =
    room === 'lofi' || room === 'study-music' || room === 'classical-piano';
  return `${isInstrumental ? `${room}:` : ''}${cleanArtist}::${cleanTitle}`;
}

function readPlayedSongsList(): StoredPlayedSongEntry[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(PLAYED_SONGS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const now = Date.now();
    return parsed.filter(
      (item): item is StoredPlayedSongEntry =>
        Boolean(item) &&
        typeof item.songKey === 'string' &&
        typeof item.expiresAt === 'number' &&
        item.expiresAt > now &&
        Boolean(item.data?.url)
    );
  } catch {
    return [];
  }
}

function writePlayedSongLru(
  songKey: string,
  payload: CachedUnifiedPlayResponse,
  ttlMs: number
): void {
  if (typeof window === 'undefined') return;
  const now = Date.now();
  const existing = readPlayedSongsList().filter((e) => e.songKey !== songKey);
  const next: StoredPlayedSongEntry[] = [
    {
      songKey,
      savedAt: now,
      expiresAt: now + ttlMs,
      data: payload,
    },
    ...existing,
  ].slice(0, MAX_PLAYED_SONGS_CACHE);

  try {
    window.localStorage.setItem(PLAYED_SONGS_STORAGE_KEY, JSON.stringify(next));
  } catch {
    evictOldestCacheEntries(8);
    try {
      window.localStorage.setItem(
        PLAYED_SONGS_STORAGE_KEY,
        JSON.stringify(next.slice(0, MAX_PLAYED_SONGS_CACHE))
      );
    } catch {
      // keep sessionPlayCache in memory even if storage quota exceeded
    }
  }
}

export function getCachedPlayResolution(
  songKey: string
): CachedUnifiedPlayResponse | null {
  if (!songKey) return null;
  const mem = sessionPlayCache.get(songKey);
  if (mem) return mem;

  const list = readPlayedSongsList();
  const hit = list.find((item) => item.songKey === songKey);
  if (hit && hit.data?.url) {
    sessionPlayCache.set(songKey, hit.data);
    return hit.data;
  }

  const legacy = readEnvelope<CachedUnifiedPlayResponse>(`play:${songKey}`);
  if (legacy && legacy.url) {
    sessionPlayCache.set(songKey, legacy);
    return legacy;
  }
  return null;
}

export function setCachedPlayResolution(
  songKey: string,
  payload: CachedUnifiedPlayResponse
): void {
  if (!songKey || !payload.url) return;
  const isExpiringPreview =
    payload.url.includes('dzcdn.net') && payload.url.includes('hdnea=');
  sessionPlayCache.set(songKey, payload);
  // Store last 50 played songs in localStorage for 24h (preview-only for 15m, expiring Deezer tokens 3m)
  const ttl = isExpiringPreview ? 3 * 60 * 1000 : payload.isPreview ? 15 * 60 * 1000 : DAY_MS;
  writePlayedSongLru(songKey, payload, ttl);
}

export function adjustStreamUrlForQuality(
  resolved: CachedUnifiedPlayResponse,
  mode: AudioQualityMode
): { streamUrl: string; bitrateKbps: number; isHigh: boolean } {
  if (mode === 'high' && resolved.highUrl) {
    return {
      streamUrl: resolved.highUrl,
      bitrateKbps: 256,
      isHigh: true,
    };
  }
  let light = resolved.lightUrl || resolved.url;
  let bitrate =
    resolved.qualityTier === 'high'
      ? 128
      : resolved.bitrateKbps && resolved.bitrateKbps <= 128
        ? resolved.bitrateKbps
        : 96;

  if (mode === 'data-saver' && light.startsWith('/api/play/stream')) {
    if (light.includes('q=light')) {
      light = light.replace('q=light', 'q=96');
    } else if (!light.includes('q=')) {
      light = `${light}&q=96`;
    }
    bitrate = 96;
  }
  return {
    streamUrl: light,
    bitrateKbps: bitrate,
    isHigh: false,
  };
}

export function resolveUnifiedPlayWithSessionCache(params: {
  title: string;
  artist: string;
  room?: string;
  vibe?: string;
  youtubeId?: string;
  audioUrl?: string;
  previewUrl?: string;
  songId?: string;
  playlistId?: string;
  quality: AudioQualityMode;
  preload?: boolean;
  excludeSources?: CachedUnifiedSourceKey[];
}): Promise<CachedUnifiedPlayResponse | null> {
  const songKey = buildPlaySongCacheKey(params.title, params.artist, params.room);
  const hasExcludes = Boolean(params.excludeSources && params.excludeSources.length > 0);

  if (!hasExcludes) {
    const existing = getCachedPlayResolution(songKey);
    if (existing) {
      if (!params.preload) {
        // Refresh position in last-50 localStorage LRU when actively played
        setCachedPlayResolution(songKey, existing);
      }
      return Promise.resolve(existing);
    }
  }

  const flightKey = hasExcludes
    ? `${songKey}:ex=${params.excludeSources!.slice().sort().join(',')}`
    : songKey;

  const activePromise = inFlightPlayMap.get(flightKey);
  if (activePromise) {
    return activePromise;
  }

  const query = new URLSearchParams();
  query.set('title', params.title);
  query.set('artist', params.artist);
  if (params.room) query.set('room', params.room);
  if (params.vibe) query.set('vibe', params.vibe);
  if (params.youtubeId) query.set('youtubeId', params.youtubeId);
  if (params.songId) query.set('songId', params.songId);
  if (params.playlistId) query.set('playlistId', params.playlistId);
  query.set('quality', params.quality);
  if (params.preload) query.set('preload', '1');
  if (params.excludeSources?.length) {
    query.set('exclude', params.excludeSources.join(','));
  }

  const excluded = new Set(params.excludeSources ?? []);

  const promise = (async (): Promise<CachedUnifiedPlayResponse | null> => {
    const apiData = await fetchApiJsonIfAvailable<CachedUnifiedPlayResponse>(
      `/api/play?${query.toString()}`,
      { timeoutMs: 4500 }
    );
    if (apiData?.url) {
      if (!hasExcludes) {
        setCachedPlayResolution(songKey, apiData);
      }
      return apiData;
    }

    // Static Vercel fallback (zero backend):
    // 1) If track has a verified YouTube ID & no direct full MP3 audioUrl & YouTube hasn't failed,
    //    let startUnifiedAudioStream trigger onFallback() -> full-length YouTube audio first!
    // 2) For Search tracks (no youtubeId), Free Library/Audius tracks, or after YT failure,
    //    resolve full Audius stream or iTunes/Deezer preview directly in browser.
    const hasFullDirectAudio = Boolean(params.audioUrl?.trim());
    const canTryYoutubeFull = Boolean(
      params.youtubeId &&
        !hasFullDirectAudio &&
        !excluded.has('youtube-audio') &&
        !params.preload
    );
    if (canTryYoutubeFull) {
      return null;
    }

    const browserData = await resolvePlayInBrowser({
      title: params.title,
      artist: params.artist,
      room: params.room,
      youtubeId: params.youtubeId,
      audioUrl: params.audioUrl,
      previewUrl: params.previewUrl,
      quality: params.quality,
      excludeSources: params.excludeSources,
    });
    if (browserData?.url && !hasExcludes) {
      setCachedPlayResolution(songKey, browserData);
    }
    return browserData;
  })()
    .catch(() => null)
    .finally(() => {
      inFlightPlayMap.delete(flightKey);
    });

  inFlightPlayMap.set(flightKey, promise);
  return promise;
}

export function warmAudioStreamRangeOnce(streamUrl: string): void {
  if (!streamUrl || warmedRangeUrls.has(streamUrl)) return;
  if (!streamUrl.startsWith('/api/')) return;
  warmedRangeUrls.add(streamUrl);
  // Warm initial bytes so browser HTTP cache + server buffer are ready immediately
  void fetch(streamUrl, {
    headers: { Range: 'bytes=0-32767' },
  }).catch(() => {});
}

export function extractVaultPlaylistId(songId?: string): string | undefined {
  if (!songId || !songId.startsWith('vault-')) return undefined;
  const trimmed = songId.slice('vault-'.length);
  const match = trimmed.match(/^(.+)-[a-f0-9]{10}$/i);
  return match ? match[1] : undefined;
}

export function isLikelyGoodNetwork(): boolean {
  if (typeof navigator === 'undefined') return true;
  const nav = navigator as Navigator & {
    connection?: { saveData?: boolean; effectiveType?: string; downlink?: number };
  };
  const conn = nav.connection;
  if (!conn) return true;
  if (conn.saveData) return false;
  if (conn.effectiveType === '2g' || conn.effectiveType === 'slow-2g') return false;
  if (typeof conn.downlink === 'number' && conn.downlink > 0 && conn.downlink < 0.7) {
    return false;
  }
  return true;
}

/**
 * Downsizes cover URLs to lightweight 48px-friendly thumbnails on slow connections
 * while preserving image aspect cleanly.
 */
export function toThumbnailCoverUrl(rawUrl?: string, targetPx = 48): string {
  const url = (rawUrl || '').trim();
  if (!url) return '';

  // YouTube thumbnails: mqdefault (320x180, ~8KB, 16:9 without black bars)
  if (url.includes('i.ytimg.com/vi/') || url.includes('img.youtube.com/vi/')) {
    return url.replace(
      /\/(maxresdefault|sddefault|hqdefault|hq720)\.(jpg|webp)(\?.*)?$/i,
      '/mqdefault.$2$3'
    );
  }

  // Audius artwork: 150x150 for thumbnails
  if (url.includes('/480x480.') || url.includes('/1000x1000.')) {
    return url.replace(/\/(480x480|1000x1000)\./g, '/150x150.');
  }

  // iTunes / Apple Music mzstatic.com
  if (url.includes('mzstatic.com/')) {
    const dim = targetPx <= 96 ? '100x100bb' : '200x200bb';
    return url.replace(/\/\d{3,4}x\d{3,4}(bb)?\./gi, `/${dim}.`);
  }

  // Deezer CDN
  if (url.includes('dzcdn.net/images/cover/')) {
    const dim = targetPx <= 64 ? '56x56' : '250x250';
    return url.replace(/\/\d{3,4}x\d{3,4}-/g, `/${dim}-`);
  }

  // Spotify CDN
  if (url.includes('i.scdn.co/image/')) {
    const code = targetPx <= 80 ? 'ab67616d00004851' : 'ab67616d00001e02';
    return url.replace(/ab67616d0000b273/g, code);
  }

  return url;
}

export function preloadLiveSongThumbnail(
  song: { cover_url?: string },
  targetPx = 48
): void {
  if (typeof Image === 'undefined') return;
  const thumb = toThumbnailCoverUrl(song.cover_url, targetPx);
  if (!thumb) return;
  const img = new Image();
  img.referrerPolicy = 'no-referrer';
  img.decoding = 'async';
  img.src = thumb;
}
