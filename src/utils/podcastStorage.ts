import type {
  PodcastCategoryKey,
  PodcastCategoryResponse,
  PodcastClipItem,
  PodcastContinueItem,
  PodcastEpisodeItem,
  PodcastEpisodesResponse,
  PodcastHomePayload,
  PodcastSearchResponse,
  PodcastShowSummary,
  PodcastUserSyncPayload,
} from '../types/beatsPodcasts';
import {
  getPodcastOfflineTargetKey,
  offlineMusicManager,
  resolveOfflinePodcastBlobUrl,
} from './offlineMusicEngine';

export type PodcastPlaybackRate = 1 | 1.5 | 2;
export const PODCAST_PLAYBACK_RATES: PodcastPlaybackRate[] = [1, 1.5, 2];

const CACHE_TTL_MS = 24 * 60 * 60 * 1000;
const OFFLINE_CACHE_NAME = 'anibeats-podcast-offline-v1';

const KEY_HOME_CACHE = 'anibeats:podcasts:home:v2';
const KEY_SEARCH_MAP = 'anibeats:podcasts:search-map:v2';
const KEY_CATEGORY_MAP = 'anibeats:podcasts:category-map:v2';
const KEY_EPISODES_MAP = 'anibeats:podcasts:episodes-map:v2';
const KEY_FOLLOWED = 'anibeats:podcasts:followed:v1';
const KEY_CONTINUE = 'anibeats:podcasts:continue:v1';
const KEY_QUEUE = 'anibeats:podcasts:queue:v1';
const KEY_SPEED = 'anibeats:podcasts:speed:v1';
const KEY_AUTO_DOWNLOAD = 'anibeats:podcasts:auto-download:v1';
const KEY_OFFLINE_INDEX = 'anibeats:podcasts:offline-ids:v1';

export interface ResolvedPodcastPlayUrl {
  ok: true;
  episodeId: string;
  podcastId: string;
  audioUrl: string;
  lightStreamUrl: string;
  highStreamUrl: string;
  source: 'podcastindex' | 'rss' | 'itunes';
  sourceLabel: 'Playing via RSS';
  durationSec: number;
  contentType?: string;
  cached: boolean;
}

const resolvedPlayMemoryCache = new Map<
  string,
  { expiresAt: number; payload: ResolvedPodcastPlayUrl }
>();
const resolvedPlayInFlight = new Map<string, Promise<ResolvedPodcastPlayUrl | null>>();

function isLikelyHtmlAudioUrl(raw: string): boolean {
  const lower = raw.trim().toLowerCase();
  return !lower || /\.(html?|php|aspx?|jsp)(\?|#|$)/i.test(lower);
}

export async function resolvePodcastPlayUrl(
  episode: PodcastEpisodeItem,
  forceRefresh = false
): Promise<ResolvedPodcastPlayUrl | null> {
  if (!episode?.id) return null;
  const cacheKey = `${episode.podcastId || 'pod'}|${episode.id}`;
  if (!forceRefresh) {
    const cached = resolvedPlayMemoryCache.get(cacheKey);
    if (
      cached &&
      cached.expiresAt > Date.now() &&
      cached.payload.audioUrl &&
      !isLikelyHtmlAudioUrl(cached.payload.audioUrl)
    ) {
      return cached.payload;
    }
    const existingFlight = resolvedPlayInFlight.get(cacheKey);
    if (existingFlight) return existingFlight;
  }

  const params = new URLSearchParams({
    episodeId: episode.id,
    podcastId: episode.podcastId || 'pod-rss',
  });
  if (episode.feedUrl) params.set('feedUrl', episode.feedUrl);
  if (episode.audioUrl) params.set('audioUrl', episode.audioUrl);
  if (episode.title) params.set('episodeTitle', episode.title);
  if (episode.podcastTitle) params.set('podcastTitle', episode.podcastTitle);
  if (episode.podcastId?.startsWith('pi-')) {
    const piId = episode.podcastId.slice(3);
    if (/^\d+$/.test(piId)) params.set('podcastIndexId', piId);
  }
  if (forceRefresh) params.set('refresh', '1');

  const request = (async () => {
    try {
      const controller = new AbortController();
      const timer = window.setTimeout(() => controller.abort(), 14000);
      try {
        const res = await fetch(`/api/podcasts/play?${params.toString()}`, {
          signal: controller.signal,
        });
        if (!res.ok) return null;
        const data = (await res.json()) as Partial<ResolvedPodcastPlayUrl>;
        if (
          !data?.ok ||
          !data.audioUrl ||
          !data.lightStreamUrl ||
          !data.highStreamUrl ||
          isLikelyHtmlAudioUrl(data.audioUrl)
        ) {
          return null;
        }
        const normalized: ResolvedPodcastPlayUrl = {
          ok: true,
          episodeId: data.episodeId || episode.id,
          podcastId: data.podcastId || episode.podcastId,
          audioUrl: data.audioUrl,
          lightStreamUrl: data.lightStreamUrl,
          highStreamUrl: data.highStreamUrl,
          source: data.source || 'rss',
          sourceLabel: 'Playing via RSS',
          durationSec: data.durationSec || episode.durationSec || 0,
          contentType: data.contentType,
          cached: Boolean(data.cached),
        };
        resolvedPlayMemoryCache.set(cacheKey, {
          expiresAt: Date.now() + CACHE_TTL_MS,
          payload: normalized,
        });
        return normalized;
      } finally {
        window.clearTimeout(timer);
      }
    } catch {
      return null;
    } finally {
      resolvedPlayInFlight.delete(cacheKey);
    }
  })();

  if (!forceRefresh) {
    resolvedPlayInFlight.set(cacheKey, request);
  }
  return request;
}

interface CachedEntry<T> {
  cachedAt: number;
  data: T;
}

function safeReadJson<T>(key: string): T | null {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return null;
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

function safeWriteJson(key: string, value: unknown): void {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore storage quota issues cleanly
  }
}

function readBoundedCacheEntry<T>(
  mapKey: string,
  itemKey: string
): T | null {
  const map = safeReadJson<Record<string, CachedEntry<T>>>(mapKey);
  if (!map || !map[itemKey]) return null;
  const entry = map[itemKey];
  if (!entry || Date.now() - entry.cachedAt > CACHE_TTL_MS) {
    return null;
  }
  return entry.data;
}

function writeBoundedCacheEntry<T>(
  mapKey: string,
  itemKey: string,
  data: T,
  maxItems = 25
): void {
  const existing = safeReadJson<Record<string, CachedEntry<T>>>(mapKey) ?? {};
  const next: Record<string, CachedEntry<T>> = {
    ...existing,
    [itemKey]: { cachedAt: Date.now(), data },
  };
  const keys = Object.keys(next);
  if (keys.length > maxItems) {
    const sorted = keys.sort((a, b) => next[b].cachedAt - next[a].cachedAt);
    const trimmed: Record<string, CachedEntry<T>> = {};
    for (const k of sorted.slice(0, maxItems)) {
      trimmed[k] = next[k];
    }
    safeWriteJson(mapKey, trimmed);
    return;
  }
  safeWriteJson(mapKey, next);
}

// ── 24h Catalog Caches ───────────────────────────────────────────────────────
export function getCachedPodcastHome(): PodcastHomePayload | null {
  const entry = safeReadJson<CachedEntry<PodcastHomePayload>>(KEY_HOME_CACHE);
  if (!entry || Date.now() - entry.cachedAt > CACHE_TTL_MS) return null;
  return entry.data;
}

export function setCachedPodcastHome(payload: PodcastHomePayload): void {
  safeWriteJson(KEY_HOME_CACHE, { cachedAt: Date.now(), data: payload });
}

export function getCachedPodcastSearch(
  query: string,
  page: number
): PodcastSearchResponse | null {
  const key = `${query.trim().toLowerCase()}|p${page}`;
  return readBoundedCacheEntry<PodcastSearchResponse>(KEY_SEARCH_MAP, key);
}

export function setCachedPodcastSearch(
  query: string,
  page: number,
  payload: PodcastSearchResponse
): void {
  const key = `${query.trim().toLowerCase()}|p${page}`;
  writeBoundedCacheEntry(KEY_SEARCH_MAP, key, payload, 24);
}

export function getCachedPodcastCategory(
  categoryKey: PodcastCategoryKey,
  page: number
): PodcastCategoryResponse | null {
  return readBoundedCacheEntry<PodcastCategoryResponse>(
    KEY_CATEGORY_MAP,
    `${categoryKey}|p${page}`
  );
}

export function setCachedPodcastCategory(
  categoryKey: PodcastCategoryKey,
  page: number,
  payload: PodcastCategoryResponse
): void {
  writeBoundedCacheEntry(
    KEY_CATEGORY_MAP,
    `${categoryKey}|p${page}`,
    payload,
    20
  );
}

export function getCachedPodcastEpisodes(
  podcastId: string,
  page: number
): PodcastEpisodesResponse | null {
  return readBoundedCacheEntry<PodcastEpisodesResponse>(
    KEY_EPISODES_MAP,
    `${podcastId}|p${page}`
  );
}

export function setCachedPodcastEpisodes(
  podcastId: string,
  page: number,
  payload: PodcastEpisodesResponse
): void {
  writeBoundedCacheEntry(
    KEY_EPISODES_MAP,
    `${podcastId}|p${page}`,
    payload,
    25
  );
}

// ── Playback Speed ───────────────────────────────────────────────────────────
export function getStoredPodcastSpeed(): PodcastPlaybackRate {
  const raw = safeReadJson<number>(KEY_SPEED);
  if (raw === 1 || raw === 1.5 || raw === 2) return raw;
  return 1;
}

export function setStoredPodcastSpeed(rate: PodcastPlaybackRate): void {
  safeWriteJson(KEY_SPEED, rate);
}

export function getPodcastAutoDownloadEnabled(): boolean {
  return Boolean(safeReadJson<boolean>(KEY_AUTO_DOWNLOAD));
}

export function setPodcastAutoDownloadEnabled(enabled: boolean): void {
  safeWriteJson(KEY_AUTO_DOWNLOAD, Boolean(enabled));
}

// ── Followed Shows ("My Podcasts") ───────────────────────────────────────────
export function getLocalFollowedPodcasts(): PodcastShowSummary[] {
  const list = safeReadJson<PodcastShowSummary[]>(KEY_FOLLOWED);
  return Array.isArray(list) ? list : [];
}

export function setLocalFollowedPodcasts(list: PodcastShowSummary[]): void {
  safeWriteJson(KEY_FOLLOWED, list.slice(0, 120));
}

export function isPodcastFollowed(
  list: PodcastShowSummary[],
  podcast: Pick<PodcastShowSummary, 'id' | 'feedUrl'>
): boolean {
  return list.some(
    (item) => item.id === podcast.id || (Boolean(podcast.feedUrl) && item.feedUrl === podcast.feedUrl)
  );
}

// ── Continue Listening (12:34 timestamp resume) ──────────────────────────────
export function getLocalContinueListening(): PodcastContinueItem[] {
  const list = safeReadJson<PodcastContinueItem[]>(KEY_CONTINUE);
  return Array.isArray(list) ? list : [];
}

export function setLocalContinueListening(list: PodcastContinueItem[]): void {
  safeWriteJson(KEY_CONTINUE, list.slice(0, 40));
}

export function saveLocalEpisodeProgress(
  episode: PodcastEpisodeItem,
  positionSec: number,
  durationSec: number
): PodcastContinueItem[] {
  const cleanPos = Math.max(0, Math.floor(positionSec));
  const cleanDur = Math.max(episode.durationSec || 0, Math.floor(durationSec));
  const existing = getLocalContinueListening().filter(
    (item) => item.episode.id !== episode.id && item.episode.audioUrl !== episode.audioUrl
  );

  const isCompleted = cleanDur > 60 && cleanPos >= cleanDur * 0.97;
  const next = isCompleted
    ? existing
    : [
        {
          episode: { ...episode, durationSec: cleanDur },
          positionSec: cleanPos,
          durationSec: cleanDur,
          updatedAt: new Date().toISOString(),
        },
        ...existing,
      ].slice(0, 40);

  setLocalContinueListening(next);
  return next;
}

export function removeLocalEpisodeProgress(episodeId: string): PodcastContinueItem[] {
  const next = getLocalContinueListening().filter(
    (item) => item.episode.id !== episodeId
  );
  setLocalContinueListening(next);
  return next;
}

export function getEpisodeResumeSeconds(
  continueList: PodcastContinueItem[],
  episode: Pick<PodcastEpisodeItem, 'id' | 'audioUrl'>
): number {
  const match = continueList.find(
    (item) => item.episode.id === episode.id || item.episode.audioUrl === episode.audioUrl
  );
  return match && match.positionSec >= 5 ? match.positionSec : 0;
}

// ── Up Next Queue ────────────────────────────────────────────────────────────
export function getLocalPodcastQueue(): PodcastEpisodeItem[] {
  const list = safeReadJson<PodcastEpisodeItem[]>(KEY_QUEUE);
  return Array.isArray(list) ? list : [];
}

export function setLocalPodcastQueue(items: PodcastEpisodeItem[]): void {
  safeWriteJson(KEY_QUEUE, items.slice(0, 80));
}

// ── Offline Encrypted Vault Downloads (ONLY when RSS allows downloadAllowed) ─
function makeOfflineCacheRequestKey(episodeId: string): string {
  return `https://anibeats.offline/podcast/${encodeURIComponent(episodeId)}`;
}

export function getOfflineEpisodeIds(): string[] {
  const vaultIds = offlineMusicManager
    .getSnapshot()
    .tracks.filter((t) => t.kind === 'podcast' && t.podcastEpisode)
    .map((t) => t.podcastEpisode!.id);
  const legacyIds = safeReadJson<string[]>(KEY_OFFLINE_INDEX);
  const merged = new Set<string>(vaultIds);
  if (Array.isArray(legacyIds)) {
    for (const id of legacyIds) merged.add(id);
  }
  return Array.from(merged);
}

export function isEpisodeOffline(episodeId: string): boolean {
  if (offlineMusicManager.isTargetDownloaded(`podcast:${episodeId}`, [episodeId])) {
    return true;
  }
  const legacyIds = safeReadJson<string[]>(KEY_OFFLINE_INDEX);
  return Array.isArray(legacyIds) && legacyIds.includes(episodeId);
}

export async function downloadEpisodeForOffline(
  episode: PodcastEpisodeItem
): Promise<boolean> {
  if (!episode.downloadAllowed) return false;
  await offlineMusicManager.downloadPodcastEpisode(episode, 2);
  const ids = new Set(getOfflineEpisodeIds());
  ids.add(episode.id);
  safeWriteJson(KEY_OFFLINE_INDEX, Array.from(ids));
  return true;
}

export async function removeOfflineEpisode(episodeId: string): Promise<void> {
  await offlineMusicManager.removeOfflineTrack(getPodcastOfflineTargetKey({ id: episodeId }));
  if (typeof window !== 'undefined' && 'caches' in window) {
    try {
      const cache = await window.caches.open(OFFLINE_CACHE_NAME);
      await cache.delete(makeOfflineCacheRequestKey(episodeId));
    } catch {
      // ignore
    }
  }
  const legacyIds = safeReadJson<string[]>(KEY_OFFLINE_INDEX);
  if (Array.isArray(legacyIds)) {
    safeWriteJson(
      KEY_OFFLINE_INDEX,
      legacyIds.filter((id) => id !== episodeId)
    );
  }
}

export async function resolveOfflineEpisodeObjectUrl(
  episodeId: string
): Promise<string | null> {
  const vaultUrl = await resolveOfflinePodcastBlobUrl(episodeId);
  if (vaultUrl) return vaultUrl;

  if (typeof window === 'undefined' || !('caches' in window)) return null;
  try {
    const cache = await window.caches.open(OFFLINE_CACHE_NAME);
    const cachedRes = await cache.match(makeOfflineCacheRequestKey(episodeId));
    if (!cachedRes) return null;
    const blob = await cachedRes.blob();
    if (!blob || blob.size < 1024) return null;
    return URL.createObjectURL(blob);
  } catch {
    return null;
  }
}

// ── Cross-Device DB Sync API Clients ─────────────────────────────────────────
export function mergePodcastUserSyncPayload(
  localFollowed: PodcastShowSummary[],
  localContinue: PodcastContinueItem[],
  remote: PodcastUserSyncPayload
): {
  followedPodcasts: PodcastShowSummary[];
  continueListening: PodcastContinueItem[];
} {
  const followedMap = new Map<string, PodcastShowSummary>();
  for (const item of [...remote.followedPodcasts, ...localFollowed]) {
    const key = item.feedUrl || item.id;
    if (!followedMap.has(key)) followedMap.set(key, item);
  }

  const continueMap = new Map<string, PodcastContinueItem>();
  for (const item of [...remote.continueListening, ...localContinue]) {
    const key = item.episode.id || item.episode.audioUrl;
    const prev = continueMap.get(key);
    if (!prev || item.updatedAt > prev.updatedAt) {
      continueMap.set(key, item);
    }
  }

  const mergedFollowed = Array.from(followedMap.values()).slice(0, 120);
  const mergedContinue = Array.from(continueMap.values())
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
    .slice(0, 40);

  setLocalFollowedPodcasts(mergedFollowed);
  setLocalContinueListening(mergedContinue);
  return {
    followedPodcasts: mergedFollowed,
    continueListening: mergedContinue,
  };
}

export async function fetchPodcastUserSync(
  username: string
): Promise<PodcastUserSyncPayload | null> {
  try {
    const res = await fetch(
      `/api/podcasts/sync?username=${encodeURIComponent(username || 'Baboucarr')}`
    );
    if (!res.ok) return null;
    return (await res.json()) as PodcastUserSyncPayload;
  } catch {
    return null;
  }
}

export async function syncPodcastFollowRemote(
  username: string,
  podcast: PodcastShowSummary,
  follow: boolean
): Promise<PodcastUserSyncPayload | null> {
  try {
    const res = await fetch('/api/podcasts/follow', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username, podcast, follow }),
    });
    if (!res.ok) return null;
    return (await res.json()) as PodcastUserSyncPayload;
  } catch {
    return null;
  }
}

export async function syncPodcastProgressRemote(
  username: string,
  episode: PodcastEpisodeItem,
  positionSec: number,
  durationSec: number
): Promise<void> {
  try {
    await fetch('/api/podcasts/progress', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username, episode, positionSec, durationSec }),
    });
  } catch {
    // ignore network blip cleanly; local progress already persisted
  }
}

export async function createPodcastClipRemote(params: {
  username: string;
  episode: PodcastEpisodeItem;
  startSec: number;
  endSec?: number;
}): Promise<PodcastClipItem | null> {
  try {
    const res = await fetch('/api/podcasts/clips', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        username: params.username,
        episode: params.episode,
        startSec: Math.max(0, Math.floor(params.startSec)),
        endSec: Math.floor(params.endSec ?? params.startSec + 30),
      }),
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { clip?: PodcastClipItem };
    return data.clip ?? null;
  } catch {
    return null;
  }
}

export async function fetchPodcastClipById(
  clipId: string
): Promise<PodcastClipItem | null> {
  try {
    const res = await fetch(`/api/podcasts/clips/${encodeURIComponent(clipId)}`);
    if (!res.ok) return null;
    const data = (await res.json()) as { clip?: PodcastClipItem };
    return data.clip ?? null;
  } catch {
    return null;
  }
}

export function formatPodcastTimestamp(totalSec: number): string {
  const clean = Math.max(0, Math.floor(totalSec));
  const hrs = Math.floor(clean / 3600);
  const mins = Math.floor((clean % 3600) / 60);
  const secs = clean % 60;
  if (hrs > 0) {
    return `${hrs}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${mins}:${String(secs).padStart(2, '0')}`;
}
