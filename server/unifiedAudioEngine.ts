import crypto from 'node:crypto';
import { execFile, spawn } from 'node:child_process';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { Readable } from 'node:stream';
import type { ReadableStream as NodeWebReadableStream } from 'node:stream/web';
import { promisify } from 'node:util';
import type { Request, Response } from 'express';
import type { BeatsRoomKey } from '../src/data/beatsRoomsData.ts';
import {
  fetchTrackPreviewUrl,
  replaceDeadTrackInLiveCache,
  resolveLiveSongYouTubeId,
} from './beatsLiveEngine.ts';
import {
  REDIS_CACHE_TTL_SECONDS,
  redisGetJson,
  redisSetJson,
  withSingleFlight,
} from './redisCache.ts';
import { replaceDeadVaultTrack } from './vaultEngine.ts';

const execFileAsync = promisify(execFile);

export type UnifiedAudioSourceKey =
  | 'youtube-audio'
  | 'audius'
  | 'soundcloud'
  | 'jamendo'
  | 'preview';

export type AudioQualityPreference = 'auto' | 'data-saver' | 'high';
export type StreamQualityParam = 'light' | '96' | '128' | '256' | 'high';

export interface UnifiedPlayRequest {
  title: string;
  artist: string;
  room?: BeatsRoomKey | string;
  vibe?: string;
  youtubeId?: string;
  songId?: string;
  playlistId?: string;
  excludeSources?: UnifiedAudioSourceKey[];
  quality?: AudioQualityPreference;
  preload?: boolean;
}

export interface UnifiedPlayResolution {
  url: string;
  lightUrl: string;
  highUrl?: string;
  bitrateKbps: number;
  qualityTier: 'light' | 'high';
  source: UnifiedAudioSourceKey;
  sourceLabel: string;
  isPreview: boolean;
  title: string;
  artist: string;
  videoId?: string;
  artworkUrl?: string;
  durationSec?: number;
  cached: boolean;
}

interface CachedPlayRecord {
  source: UnifiedAudioSourceKey;
  sourceLabel: string;
  isPreview: boolean;
  title: string;
  artist: string;
  videoId?: string;
  audiusId?: string;
  soundcloudId?: string;
  jamendoId?: string;
  jamendoAudioUrl?: string;
  previewUrl?: string;
  artworkUrl?: string;
  durationSec?: number;
}

const AUDIUS_APP_NAME = 'ANIBEATS';
const YOUTUBE_ID_REGEX = /^[A-Za-z0-9_-]{11}$/;
const AUDIUS_ID_REGEX = /^[A-Za-z0-9_-]{1,32}$/;
const NUMERIC_ID_REGEX = /^\d{1,16}$/;
const PLAY_CACHE_VERSION = 'v3';

// Module-level short caches for upstream stream lookups
const youtubeDirectUrlCache = new Map<
  string,
  { url: string; mimeType: string; bitrateKbps: number; expiresAt: number }
>();
const soundcloudMediaCache = new Map<
  string,
  { kind: 'progressive' | 'hls'; url: string; expiresAt: number }
>();
const soundcloudRemuxBufferCache = new Map<
  string,
  { buffer: Buffer; mimeType: string; expiresAt: number }
>();
const lightMp3BufferCache = new Map<
  string,
  { buffer: Buffer; mimeType: string; expiresAt: number }
>();
const jamendoUrlCache = new Map<string, { url: string; expiresAt: number }>();
const previewTokenCache = new Map<string, { url: string; expiresAt: number }>();
let audiusHostsCache: { hosts: string[]; expiresAt: number } | null = null;

let cachedScClientId: { id: string; expiresAt: number } | null = null;
let youtubeBotBlockedUntil = 0;

function setLightBufferCacheEntry(key: string, buffer: Buffer, mimeType = 'audio/mpeg'): void {
  if (buffer.length < 2048 || buffer.length > 12 * 1024 * 1024) return;
  if (lightMp3BufferCache.size >= 45) {
    const oldestKey = lightMp3BufferCache.keys().next().value;
    if (oldestKey) lightMp3BufferCache.delete(oldestKey);
  }
  lightMp3BufferCache.set(key, {
    buffer,
    mimeType,
    expiresAt: Date.now() + 2 * 60 * 60 * 1000,
  });
}

function getLightBufferCacheEntry(
  key: string
): { buffer: Buffer; mimeType: string } | null {
  const existing = lightMp3BufferCache.get(key);
  if (!existing) return null;
  if (existing.expiresAt <= Date.now()) {
    lightMp3BufferCache.delete(key);
    return null;
  }
  return { buffer: existing.buffer, mimeType: existing.mimeType };
}

export function isValidPublicHttpsUrl(rawUrl: string, allowedDomainSuffixes?: string[]): boolean {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:') return false;
    if (parsed.username || parsed.password) return false;
    const host = parsed.hostname.toLowerCase();
    if (
      !host ||
      host === 'localhost' ||
      host.endsWith('.local') ||
      host.endsWith('.internal') ||
      /^\d{1,3}(\.\d{1,3}){3}$/.test(host) ||
      host.includes(':')
    ) {
      return false;
    }
    if (allowedDomainSuffixes && allowedDomainSuffixes.length > 0) {
      return allowedDomainSuffixes.some(
        (suffix) => host === suffix || host.endsWith(`.${suffix}`)
      );
    }
    return true;
  } catch {
    return false;
  }
}

function normalizeTokenText(val: string): string {
  return String(val ?? '')
    .toLowerCase()
    .replace(/\([^)]*\)/g, ' ')
    .replace(/\[[^\]]*\]/g, ' ')
    .replace(/\b(feat|ft|with|prod|remix|edit|flip|official|audio|video)\b/gi, ' ')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function tokenizeWords(val: string): string[] {
  return normalizeTokenText(val)
    .split(' ')
    .map((w) => w.trim())
    .filter((w) => w.length >= 2);
}

const JUNK_VERSION_REGEX =
  /\b(karaoke|8d audio|type beat|free beat|instrumental cover|ringtone|slowed \+ reverb|sped up)\b/i;

function scoreCandidateMatch(
  targetTitle: string,
  targetArtist: string,
  candTitle: string,
  candArtist: string,
  durationSec: number
): number {
  if (!candTitle || durationSec < 45 || durationSec > 4800) return -1;
  if (JUNK_VERSION_REGEX.test(candTitle) && !JUNK_VERSION_REGEX.test(targetTitle)) {
    return -1;
  }

  const normTargetTitle = normalizeTokenText(targetTitle);
  const normTargetArtist = normalizeTokenText(targetArtist);
  const normCandTitle = normalizeTokenText(candTitle);
  const normCandArtist = normalizeTokenText(candArtist);
  const combinedHay = `${normCandTitle} ${normCandArtist}`.trim();

  const titleTokens = tokenizeWords(targetTitle);
  const artistTokens = tokenizeWords(targetArtist);

  let titleMatches = 0;
  for (const tok of titleTokens) {
    if (combinedHay.includes(tok)) titleMatches += 1;
  }
  let artistMatches = 0;
  for (const tok of artistTokens) {
    if (combinedHay.includes(tok)) artistMatches += 1;
  }

  const titleCoverage = titleTokens.length > 0 ? titleMatches / titleTokens.length : 0;
  const artistCoverage = artistTokens.length > 0 ? artistMatches / artistTokens.length : 0;

  // Reject unrelated songs that don't match title well
  if (titleCoverage < 0.6) return -1;
  // For single-word or short titles (e.g. "Paparazzi", "Gratitude", "Snooze"), require artist overlap too
  if (titleTokens.length <= 2 && artistTokens.length > 0 && artistCoverage === 0) {
    return -1;
  }
  // For multi-word titles, still prefer artist overlap heavily, allow >=1.0 titleCoverage only if distinctive (3+ words)
  if (artistTokens.length > 0 && artistCoverage === 0 && titleTokens.length < 3) {
    return -1;
  }

  let score = titleCoverage * 60 + artistCoverage * 50;
  if (normCandTitle === normTargetTitle) score += 25;
  if (normCandArtist === normTargetArtist) score += 25;
  if (durationSec >= 90 && durationSec <= 380) score += 15;
  if (/\b(remix|bootleg|flip|edit|mashup)\b/i.test(candTitle) && !/\bremix\b/i.test(targetTitle)) {
    score -= 10;
  }
  return score;
}

async function probeAudioRangeOk(url: string, headers?: Record<string, string>): Promise<boolean> {
  try {
    const res = await fetch(url, {
      headers: {
        Range: 'bytes=0-1023',
        ...(headers || {}),
      },
      redirect: 'follow',
      signal: AbortSignal.timeout(1600),
    });
    if (res.status !== 200 && res.status !== 206) return false;
    const ct = (res.headers.get('content-type') || '').toLowerCase();
    if (ct.includes('text/html') || ct.includes('application/json') || ct.includes('text/plain')) {
      return false;
    }
    const buf = await res.arrayBuffer();
    return buf.byteLength >= 64;
  } catch {
    return false;
  }
}

// ── SOURCE 1: YOUTUBE AUDIO EXTRACTION (SERVER-SIDE) ─────────────────────────
async function extractDirectYouTubeAudioStream(
  videoId: string,
  tier: 'light' | '96' | 'high' = 'light'
): Promise<{ url: string; mimeType: string; bitrateKbps: number } | null> {
  if (!YOUTUBE_ID_REGEX.test(videoId)) return null;

  const cacheKey = `${videoId}:${tier}`;
  const cached = youtubeDirectUrlCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    return { url: cached.url, mimeType: cached.mimeType, bitrateKbps: cached.bitrateKbps };
  }

  if (Date.now() < youtubeBotBlockedUntil) {
    return null;
  }

  const clients = [
    {
      clientName: 'ANDROID_VR',
      clientVersion: '1.60.19',
      ua: 'com.google.android.apps.youtube.vr.oculus/1.60.19 (Linux; U; Android 12L; eureka-user Build/SQ3A.220605.009.A1) gzip',
      extra: { androidSdkVersion: 32, deviceMake: 'Oculus', deviceModel: 'Quest 3', osName: 'Android', osVersion: '12L' },
    },
    {
      clientName: 'WEB_REMIX',
      clientVersion: '1.20241127.01.00',
      ua: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
      extra: {},
    },
  ];

  let sawBotBlock = false;
  for (const c of clients) {
    try {
      const res = await fetch('https://www.youtube.com/youtubei/v1/player?prettyPrint=false', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'User-Agent': c.ua,
        },
        body: JSON.stringify({
          context: {
            client: {
              clientName: c.clientName,
              clientVersion: c.clientVersion,
              hl: 'en',
              gl: 'US',
              ...c.extra,
            },
          },
          videoId,
          contentCheckOk: true,
          racyCheckOk: true,
        }),
        signal: AbortSignal.timeout(2400),
      });
      if (!res.ok) continue;
      const json = (await res.json()) as {
        playabilityStatus?: { status?: string; reason?: string };
        streamingData?: {
          adaptiveFormats?: Array<{ mimeType?: string; url?: string; bitrate?: number }>;
          formats?: Array<{ mimeType?: string; url?: string; bitrate?: number }>;
        };
      };
      if (json.playabilityStatus?.status === 'LOGIN_REQUIRED') {
        sawBotBlock = true;
        continue;
      }
      const formats = [
        ...(json.streamingData?.adaptiveFormats || []),
        ...(json.streamingData?.formats || []),
      ].filter(
        (f) =>
          typeof f.url === 'string' &&
          String(f.mimeType || '').startsWith('audio/') &&
          isValidPublicHttpsUrl(f.url, ['googlevideo.com'])
      );

      formats.sort((a, b) => {
        const aMp4 = String(a.mimeType || '').includes('audio/mp4') ? 1 : 0;
        const bMp4 = String(b.mimeType || '').includes('audio/mp4') ? 1 : 0;
        if (tier === '96') {
          // Strict Data Saver: smallest reliable bitrate first (prefer <=96kbps)
          const aSmall = (a.bitrate || 999999) <= 105000 ? 1 : 0;
          const bSmall = (b.bitrate || 999999) <= 105000 ? 1 : 0;
          if (aSmall !== bSmall) return bSmall - aSmall;
          if (aMp4 !== bMp4) return bMp4 - aMp4;
          return (a.bitrate || 999999) - (b.bitrate || 999999);
        }
        if (aMp4 !== bMp4) return bMp4 - aMp4;
        if (tier === 'light') {
          // Pick light 48-135kbps streams first for fast start on slow networks
          return (a.bitrate || 999999) - (b.bitrate || 999999);
        }
        return (b.bitrate || 0) - (a.bitrate || 0);
      });

      for (const fmt of formats.slice(0, 2)) {
        if (!fmt.url) continue;
        const ok = await probeAudioRangeOk(fmt.url);
        if (ok) {
          const mimeType = String(fmt.mimeType || 'audio/mp4').split(';')[0];
          const bitrateKbps = Math.max(
            48,
            Math.round((fmt.bitrate || (tier === 'high' ? 256000 : 96000)) / 1000)
          );
          youtubeDirectUrlCache.set(cacheKey, {
            url: fmt.url,
            mimeType,
            bitrateKbps,
            expiresAt: Date.now() + 90 * 60 * 1000,
          });
          return { url: fmt.url, mimeType, bitrateKbps };
        }
      }
    } catch {
      // try next client
    }
  }

  if (sawBotBlock) {
    youtubeBotBlockedUntil = Date.now() + 5 * 60 * 1000;
  }
  return null;
}

async function trySourceYouTubeAudio(
  req: UnifiedPlayRequest
): Promise<CachedPlayRecord | null> {
  if (Date.now() < youtubeBotBlockedUntil) return null;

  let videoId =
    req.youtubeId && YOUTUBE_ID_REGEX.test(req.youtubeId.trim())
      ? req.youtubeId.trim()
      : '';

  if (!videoId) {
    try {
      const resolved = await resolveLiveSongYouTubeId(
        req.title,
        req.artist,
        (req.room as BeatsRoomKey) || 'rap'
      );
      if (resolved?.youtube_id && YOUTUBE_ID_REGEX.test(resolved.youtube_id)) {
        videoId = resolved.youtube_id;
      }
    } catch {
      // ignore
    }
  }
  if (!videoId) return null;

  const extracted = await extractDirectYouTubeAudioStream(videoId);
  if (!extracted) return null;

  return {
    source: 'youtube-audio',
    sourceLabel: 'Playing via YouTube Audio',
    isPreview: false,
    title: req.title,
    artist: req.artist,
    videoId,
    artworkUrl: `https://i.ytimg.com/vi/${encodeURIComponent(videoId)}/hqdefault.jpg`,
  };
}

// ── SOURCE 2: AUDIUS FULL STREAM ─────────────────────────────────────────────
async function getAudiusHostsFast(): Promise<string[]> {
  if (audiusHostsCache && audiusHostsCache.expiresAt > Date.now()) {
    return audiusHostsCache.hosts;
  }
  try {
    const res = await fetch('https://api.audius.co', {
      headers: { Accept: 'application/json' },
      signal: AbortSignal.timeout(2200),
    });
    if (res.ok) {
      const json = (await res.json()) as { data?: unknown };
      if (Array.isArray(json.data)) {
        const list = json.data
          .map((h) => String(h ?? '').trim().replace(/\/+$/, ''))
          .filter((h) => isValidPublicHttpsUrl(h));
        if (list.length > 0) {
          const hosts = Array.from(new Set([...list.slice(0, 3), 'https://api.audius.co']));
          audiusHostsCache = { hosts, expiresAt: Date.now() + 30 * 60 * 1000 };
          return hosts;
        }
      }
    }
  } catch {
    // fallback
  }
  return ['https://api.audius.co'];
}

async function trySourceAudius(req: UnifiedPlayRequest): Promise<CachedPlayRecord | null> {
  const queries = [`${req.title} ${req.artist}`.trim()];
  if (req.title.trim().length >= 5) {
    queries.push(req.title.trim());
  }

  const candidates: Array<{
    id: string;
    title: string;
    artist: string;
    duration: number;
    artworkUrl?: string;
    score: number;
  }> = [];
  const seen = new Set<string>();

  for (const q of queries) {
    try {
      const res = await fetch(
        `https://api.audius.co/v1/tracks/search?query=${encodeURIComponent(q)}&app_name=${AUDIUS_APP_NAME}&limit=6`,
        {
          headers: { Accept: 'application/json' },
          signal: AbortSignal.timeout(3000),
        }
      );
      if (!res.ok) continue;
      const json = (await res.json()) as { data?: Array<Record<string, unknown>> };
      for (const item of json.data || []) {
        if (item.is_streamable === false) continue;
        const id = String(item.id ?? '').trim();
        if (!AUDIUS_ID_REGEX.test(id) || seen.has(id)) continue;
        seen.add(id);

        const candTitle = String(item.title ?? '').trim();
        const userObj = (item.user ?? {}) as { name?: unknown; handle?: unknown };
        const candArtist = String(userObj.name ?? userObj.handle ?? '').trim();
        const duration = Math.floor(Number(item.duration ?? 0) || 0);
        const score = scoreCandidateMatch(req.title, req.artist, candTitle, candArtist, duration);
        if (score < 0) continue;

        const art = (item.artwork ?? {}) as Record<string, unknown>;
        const artworkRaw = String(art['480x480'] || art['150x150'] || '').trim();
        candidates.push({
          id,
          title: candTitle,
          artist: candArtist,
          duration,
          artworkUrl: isValidPublicHttpsUrl(artworkRaw) ? artworkRaw : undefined,
          score,
        });
      }
      if (candidates.length > 0) break;
    } catch {
      // try next query
    }
  }

  candidates.sort((a, b) => b.score - a.score);
  const topCandidates = candidates.slice(0, 2);
  if (topCandidates.length === 0) return null;

  const probes = await Promise.all(
    topCandidates.map(async (cand) => ({
      cand,
      ok: await probeAudioRangeOk(
        `https://api.audius.co/v1/tracks/${encodeURIComponent(cand.id)}/stream?app_name=${AUDIUS_APP_NAME}`
      ),
    }))
  );
  const winner = probes.find((p) => p.ok)?.cand;
  if (winner) {
    return {
      source: 'audius',
      sourceLabel: 'Playing via Audius',
      isPreview: false,
      title: req.title,
      artist: req.artist,
      audiusId: winner.id,
      artworkUrl: winner.artworkUrl,
      durationSec: winner.duration,
    };
  }
  return null;
}

// ── SOURCE 3: SOUNDCLOUD FULL STREAM (PROGRESSIVE MP3 OR UNENCRYPTED HLS) ───
async function getSoundCloudClientId(forceRefresh = false): Promise<string> {
  if (!forceRefresh && cachedScClientId && cachedScClientId.expiresAt > Date.now()) {
    return cachedScClientId.id;
  }
  try {
    const home = await fetch('https://soundcloud.com', {
      headers: { 'User-Agent': 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36' },
      signal: AbortSignal.timeout(5000),
    });
    if (!home.ok) return '';
    const html = await home.text();
    const scripts = [...html.matchAll(/https:\/\/a-v2\.sndcdn\.com\/assets\/[^"]+\.js/g)].map(
      (m) => m[0]
    );
    for (const scriptUrl of scripts.slice(-5).reverse()) {
      if (!isValidPublicHttpsUrl(scriptUrl, ['sndcdn.com'])) continue;
      const sr = await fetch(scriptUrl, { signal: AbortSignal.timeout(5000) });
      if (!sr.ok) continue;
      const js = await sr.text();
      const m = js.match(/client_id\s*:\s*"([a-zA-Z0-9]{20,40})"/);
      if (m?.[1]) {
        cachedScClientId = { id: m[1], expiresAt: Date.now() + 30 * 60 * 1000 };
        return m[1];
      }
    }
  } catch {
    // ignore
  }
  return '';
}

interface ScTranscoding {
  url?: string;
  snipped?: boolean;
  format?: { protocol?: string; mime_type?: string };
}

interface ScTrackRaw {
  id?: number | string;
  title?: string;
  duration?: number;
  policy?: string;
  artwork_url?: string;
  user?: { username?: string };
  media?: { transcodings?: ScTranscoding[] };
}

async function resolveSoundCloudStreamMeta(
  trackId: string
): Promise<{ kind: 'progressive' | 'hls'; url: string } | null> {
  if (!NUMERIC_ID_REGEX.test(trackId)) return null;
  const cached = soundcloudMediaCache.get(trackId);
  if (cached && cached.expiresAt > Date.now()) {
    return { kind: cached.kind, url: cached.url };
  }

  let clientId = await getSoundCloudClientId(false);
  if (!clientId) return null;

  let res = await fetch(
    `https://api-v2.soundcloud.com/tracks/${encodeURIComponent(trackId)}?client_id=${encodeURIComponent(clientId)}`,
    { signal: AbortSignal.timeout(6000) }
  );
  if (res.status === 401 || res.status === 403) {
    clientId = await getSoundCloudClientId(true);
    if (!clientId) return null;
    res = await fetch(
      `https://api-v2.soundcloud.com/tracks/${encodeURIComponent(trackId)}?client_id=${encodeURIComponent(clientId)}`,
      { signal: AbortSignal.timeout(6000) }
    );
  }
  if (!res.ok) return null;

  const track = (await res.json()) as ScTrackRaw;
  const transcodings = (track.media?.transcodings || []).filter(
    (t) =>
      !t.snipped &&
      (t.format?.protocol === 'progressive' || t.format?.protocol === 'hls') &&
      typeof t.url === 'string' &&
      isValidPublicHttpsUrl(t.url, ['soundcloud.com'])
  );

  // Prefer progressive MP3 first, then AAC/MP4 HLS, then other unencrypted HLS
  transcodings.sort((a, b) => {
    const rank = (t: ScTranscoding) => {
      if (t.format?.protocol === 'progressive') return 3;
      if (String(t.format?.mime_type || '').includes('mp4')) return 2;
      return 1;
    };
    return rank(b) - rank(a);
  });

  for (const tr of transcodings) {
    try {
      const trRes = await fetch(`${tr.url}?client_id=${encodeURIComponent(clientId)}`, {
        signal: AbortSignal.timeout(5000),
      });
      if (!trRes.ok) continue;
      const trJson = (await trRes.json()) as { url?: string };
      const mediaUrl = String(trJson.url || '').trim();
      if (!isValidPublicHttpsUrl(mediaUrl, ['sndcdn.com', 'soundcloud.cloud', 'soundcloud.com'])) {
        continue;
      }
      const kind: 'progressive' | 'hls' =
        tr.format?.protocol === 'progressive' ? 'progressive' : 'hls';
      soundcloudMediaCache.set(trackId, {
        kind,
        url: mediaUrl,
        expiresAt: Date.now() + 20 * 60 * 1000,
      });
      return { kind, url: mediaUrl };
    } catch {
      // try next transcoding
    }
  }
  return null;
}

async function trySourceSoundCloud(req: UnifiedPlayRequest): Promise<CachedPlayRecord | null> {
  let clientId = await getSoundCloudClientId(false);
  if (!clientId) return null;

  const q = `${req.title} ${req.artist}`.trim();
  const doSearch = async (cid: string) =>
    fetch(
      `https://api-v2.soundcloud.com/search/tracks?q=${encodeURIComponent(q)}&client_id=${encodeURIComponent(cid)}&limit=10`,
      { signal: AbortSignal.timeout(7000) }
    );

  let res = await doSearch(clientId);
  if (res.status === 401 || res.status === 403) {
    clientId = await getSoundCloudClientId(true);
    if (!clientId) return null;
    res = await doSearch(clientId);
  }
  if (!res.ok) return null;

  const json = (await res.json()) as { collection?: ScTrackRaw[] };
  const scored: Array<{
    id: string;
    durationSec: number;
    artworkUrl?: string;
    score: number;
    kind: 'progressive' | 'hls';
    transcodingUrl: string;
  }> = [];

  for (const item of json.collection || []) {
    const id = String(item.id ?? '').trim();
    if (!NUMERIC_ID_REGEX.test(id)) continue;
    if (item.policy === 'SNIP' || item.policy === 'BLOCK') continue;
    const durationSec = Math.round((Number(item.duration ?? 0) || 0) / 1000);
    const title = String(item.title ?? '').trim();
    const artist = String(item.user?.username ?? '').trim();
    const score = scoreCandidateMatch(req.title, req.artist, title, artist, durationSec);
    if (score < 0) continue;

    const validTranscoding = (item.media?.transcodings || []).filter(
      (t) =>
        !t.snipped &&
        (t.format?.protocol === 'progressive' || t.format?.protocol === 'hls') &&
        typeof t.url === 'string' &&
        isValidPublicHttpsUrl(t.url, ['soundcloud.com'])
    );
    if (validTranscoding.length === 0) continue;

    const bestTr =
      validTranscoding.find((t) => t.format?.protocol === 'progressive') ||
      validTranscoding.find((t) => String(t.format?.mime_type || '').includes('mp4')) ||
      validTranscoding[0];

    const art = String(item.artwork_url || '').replace('-large.', '-t500x500.');
    scored.push({
      id,
      durationSec,
      artworkUrl: isValidPublicHttpsUrl(art) ? art : undefined,
      score,
      kind: bestTr.format?.protocol === 'progressive' ? 'progressive' : 'hls',
      transcodingUrl: bestTr.url!,
    });
  }

  scored.sort((a, b) => b.score - a.score);
  for (const cand of scored.slice(0, 3)) {
    try {
      const trRes = await fetch(
        `${cand.transcodingUrl}?client_id=${encodeURIComponent(clientId)}`,
        { signal: AbortSignal.timeout(5000) }
      );
      if (!trRes.ok) continue;
      const trJson = (await trRes.json()) as { url?: string };
      const mediaUrl = String(trJson.url || '').trim();
      if (!isValidPublicHttpsUrl(mediaUrl, ['sndcdn.com', 'soundcloud.cloud', 'soundcloud.com'])) {
        continue;
      }
      soundcloudMediaCache.set(cand.id, {
        kind: cand.kind,
        url: mediaUrl,
        expiresAt: Date.now() + 20 * 60 * 1000,
      });
      return {
        source: 'soundcloud',
        sourceLabel: 'Playing via SoundCloud',
        isPreview: false,
        title: req.title,
        artist: req.artist,
        soundcloudId: cand.id,
        artworkUrl: cand.artworkUrl,
        durationSec: cand.durationSec,
      };
    } catch {
      // try next candidate
    }
  }
  return null;
}

// ── SOURCE 4: JAMENDO FULL MP3 ───────────────────────────────────────────────
async function trySourceJamendo(req: UnifiedPlayRequest): Promise<CachedPlayRecord | null> {
  const clientId = process.env.JAMENDO_CLIENT_ID?.trim();
  if (!clientId) return null;

  const isInstrumentalRoom =
    req.room === 'lofi' ||
    req.room === 'study-music' ||
    req.room === 'classical-piano';

  const searchModes: Array<{ params: URLSearchParams; allowVibeFallback: boolean }> = [
    {
      params: new URLSearchParams({
        client_id: clientId,
        format: 'json',
        audioformat: 'mp32',
        imagesize: '300',
        limit: '8',
        namesearch: req.title,
      }),
      allowVibeFallback: false,
    },
    {
      params: new URLSearchParams({
        client_id: clientId,
        format: 'json',
        audioformat: 'mp32',
        imagesize: '300',
        limit: '8',
        search: `${req.title} ${req.artist}`.trim(),
      }),
      allowVibeFallback: false,
    },
  ];

  if (isInstrumentalRoom) {
    const tag =
      req.room === 'classical-piano'
        ? 'piano'
        : req.room === 'study-music'
          ? 'chillout'
          : 'lofi';
    searchModes.push({
      params: new URLSearchParams({
        client_id: clientId,
        format: 'json',
        audioformat: 'mp32',
        imagesize: '300',
        limit: '15',
        order: 'popularity_week',
        tags: tag,
      }),
      allowVibeFallback: true,
    });
  }

  for (const mode of searchModes) {
    try {
      const res = await fetch(`https://api.jamendo.com/v3.0/tracks/?${mode.params.toString()}`, {
        headers: { Accept: 'application/json' },
        signal: AbortSignal.timeout(7000),
      });
      if (!res.ok) continue;
      const json = (await res.json()) as { results?: Array<Record<string, unknown>> };
      const results = Array.isArray(json.results) ? json.results : [];

      const pickedList: Array<{
        id: string;
        audioUrl: string;
        artworkUrl?: string;
        durationSec: number;
        score: number;
      }> = [];

      for (const item of results) {
        const id = String(item.id ?? '').trim();
        const audioUrl = String(item.audio ?? '').trim();
        const dur = Math.floor(Number(item.duration ?? 0) || 0);
        if (!NUMERIC_ID_REGEX.test(id) || !isValidPublicHttpsUrl(audioUrl, ['jamendo.com'])) {
          continue;
        }
        if (dur < 45) continue;

        if (!mode.allowVibeFallback) {
          const score = scoreCandidateMatch(
            req.title,
            req.artist,
            String(item.name ?? ''),
            String(item.artist_name ?? ''),
            dur
          );
          if (score < 0) continue;
          const img = String(item.image || item.album_image || '').trim();
          pickedList.push({
            id,
            audioUrl,
            artworkUrl: isValidPublicHttpsUrl(img) ? img : undefined,
            durationSec: dur,
            score,
          });
        } else {
          // Deterministic selection per song title inside instrumental fallback pool
          const img = String(item.image || item.album_image || '').trim();
          pickedList.push({
            id,
            audioUrl,
            artworkUrl: isValidPublicHttpsUrl(img) ? img : undefined,
            durationSec: dur,
            score: 50,
          });
        }
      }

      if (pickedList.length === 0) continue;
      let chosenCandidates = pickedList;
      if (mode.allowVibeFallback) {
        const hashIdx =
          crypto
            .createHash('sha1')
            .update(`${req.title}:${req.artist}`)
            .digest()[0] % pickedList.length;
        chosenCandidates = [pickedList[hashIdx], ...pickedList.filter((_, i) => i !== hashIdx)];
      } else {
        chosenCandidates.sort((a, b) => b.score - a.score);
      }

      for (const cand of chosenCandidates.slice(0, 2)) {
        const ok = await probeAudioRangeOk(cand.audioUrl);
        if (ok) {
          jamendoUrlCache.set(cand.id, {
            url: cand.audioUrl,
            expiresAt: Date.now() + 2 * 60 * 60 * 1000,
          });
          return {
            source: 'jamendo',
            sourceLabel: 'Playing via Jamendo',
            isPreview: false,
            title: req.title,
            artist: req.artist,
            jamendoId: cand.id,
            jamendoAudioUrl: cand.audioUrl,
            artworkUrl: cand.artworkUrl,
            durationSec: cand.durationSec,
          };
        }
      }
    } catch {
      // try next Jamendo query
    }
  }
  return null;
}

// ── SOURCE 5: ITUNES / DEEZER 30s PREVIEW (LAST RESORT ONLY) ─────────────────
async function trySourcePreview(req: UnifiedPlayRequest): Promise<CachedPlayRecord | null> {
  try {
    const previewUrl = await fetchTrackPreviewUrl(req.title, req.artist);
    if (!previewUrl) return null;
    if (!isValidPublicHttpsUrl(previewUrl, ['mzstatic.com', 'dzcdn.net', 'scdn.co'])) {
      return null;
    }
    const ok = await probeAudioRangeOk(previewUrl);
    if (!ok) return null;

    // Auto-replace preview-only catalog songs in background with full-song tracks
    const playlistId =
      req.playlistId ||
      (req.songId?.startsWith('vault-')
        ? req.songId.slice('vault-'.length).replace(/-[a-f0-9]{10}$/i, '')
        : undefined);
    if (playlistId) {
      void replaceDeadVaultTrack({
        songId: req.songId,
        title: req.title,
        artist: req.artist,
        playlistId,
      }).catch(() => {});
    } else if (req.room) {
      void replaceDeadTrackInLiveCache({
        songId: req.songId,
        title: req.title,
        artist: req.artist,
        room: req.room as BeatsRoomKey,
      }).catch(() => {});
    }

    const token = crypto.createHash('sha1').update(previewUrl).digest('hex').slice(0, 16);
    previewTokenCache.set(token, {
      url: previewUrl,
      expiresAt: Date.now() + 60 * 60 * 1000,
    });

    return {
      source: 'preview',
      sourceLabel: 'Preview - 30s',
      isPreview: true,
      title: req.title,
      artist: req.artist,
      previewUrl,
      durationSec: 30,
    };
  } catch {
    return null;
  }
}

function toJamendoBitrateUrl(rawUrl: string, quality: 'light' | 'high'): string {
  try {
    const parsed = new URL(rawUrl);
    if (quality === 'light') {
      parsed.searchParams.set('format', 'mp31'); // 96kbps light MP3
    } else {
      parsed.searchParams.set('format', 'mp32'); // High quality VBR MP3
    }
    return parsed.toString();
  } catch {
    return rawUrl;
  }
}

async function resolveAudiusStreamUpstreamUrl(id: string): Promise<string | null> {
  const hosts = await getAudiusHostsFast();
  for (const host of hosts) {
    const candidate = `${host}/v1/tracks/${encodeURIComponent(id)}/stream?app_name=${AUDIUS_APP_NAME}`;
    const ok = await probeAudioRangeOk(candidate);
    if (ok) return candidate;
  }
  return null;
}

async function warmLightMp3Buffer(
  cacheKey: string,
  upstreamUrl: string,
  allowedSuffixes: string[]
): Promise<Buffer | null> {
  const cached = getLightBufferCacheEntry(cacheKey);
  if (cached) return cached.buffer;

  return withSingleFlight(`light-warm:${cacheKey}`, async () => {
    const again = getLightBufferCacheEntry(cacheKey);
    if (again) return again.buffer;
    if (!isValidPublicHttpsUrl(upstreamUrl, allowedSuffixes)) return null;

    const tmpOut = path.join(
      os.tmpdir(),
      `anibeats-96k-${crypto.createHash('sha1').update(cacheKey).digest('hex').slice(0, 12)}.mp3`
    );
    try {
      await execFileAsync(
        '/usr/bin/ffmpeg',
        [
          '-y',
          '-loglevel',
          'error',
          '-i',
          upstreamUrl,
          '-vn',
          '-b:a',
          '96k',
          '-ac',
          '2',
          '-ar',
          '44100',
          '-f',
          'mp3',
          tmpOut,
        ],
        { timeout: 22000 }
      );
      const buf = await fs.readFile(tmpOut);
      if (buf.length < 2048) return null;
      setLightBufferCacheEntry(cacheKey, buf, 'audio/mpeg');
      return buf;
    } catch {
      return null;
    } finally {
      await fs.unlink(tmpOut).catch(() => {});
    }
  });
}

function triggerBackgroundWarmup(rec: CachedPlayRecord): void {
  if (rec.source === 'audius' && rec.audiusId) {
    const cacheKey = `audius:${rec.audiusId}:96`;
    if (getLightBufferCacheEntry(cacheKey)) return;
    void resolveAudiusStreamUpstreamUrl(rec.audiusId).then((url) => {
      if (url) void warmLightMp3Buffer(cacheKey, url, []).catch(() => {});
    });
  } else if (rec.source === 'soundcloud' && rec.soundcloudId) {
    const scId = rec.soundcloudId;
    const cacheKey = `soundcloud:${scId}:96`;
    if (getLightBufferCacheEntry(cacheKey)) return;
    void resolveSoundCloudStreamMeta(scId).then((meta) => {
      if (meta?.kind === 'progressive') {
        void warmLightMp3Buffer(
          cacheKey,
          meta.url,
          ['sndcdn.com', 'soundcloud.cloud', 'soundcloud.com']
        ).catch(() => {});
      }
    });
  } else if (rec.source === 'youtube-audio' && rec.videoId) {
    void extractDirectYouTubeAudioStream(rec.videoId, 'light').catch(() => {});
  }
}

function recordToResolution(
  rec: CachedPlayRecord,
  cached: boolean,
  quality: AudioQualityPreference = 'auto'
): UnifiedPlayResolution {
  let lightUrl = '';
  let highUrl: string | undefined;
  let lightBitrate = 96;

  if (rec.source === 'youtube-audio' && rec.videoId) {
    const enc = encodeURIComponent(rec.videoId);
    lightUrl = `/api/play/stream?source=youtube-audio&v=${enc}&q=${quality === 'data-saver' ? '96' : 'light'}`;
    highUrl = `/api/play/stream?source=youtube-audio&v=${enc}&q=high`;
    lightBitrate = 96;
  } else if (rec.source === 'audius' && rec.audiusId) {
    const enc = encodeURIComponent(rec.audiusId);
    lightUrl = `/api/play/stream?source=audius&id=${enc}&q=${quality === 'data-saver' ? '96' : 'light'}`;
    highUrl = `/api/play/stream?source=audius&id=${enc}&q=high`;
    lightBitrate = quality === 'data-saver' ? 96 : 128;
  } else if (rec.source === 'soundcloud' && rec.soundcloudId) {
    const enc = encodeURIComponent(rec.soundcloudId);
    lightUrl = `/api/play/stream?source=soundcloud&id=${enc}&q=${quality === 'data-saver' ? '96' : 'light'}`;
    highUrl = `/api/play/stream?source=soundcloud&id=${enc}&q=high`;
    lightBitrate = quality === 'data-saver' ? 96 : 128;
  } else if (rec.source === 'jamendo' && rec.jamendoId) {
    const enc = encodeURIComponent(rec.jamendoId);
    const qUrl = rec.jamendoAudioUrl ? `&u=${encodeURIComponent(rec.jamendoAudioUrl)}` : '';
    lightUrl = `/api/play/stream?source=jamendo&id=${enc}&q=96${qUrl}`;
    highUrl = `/api/play/stream?source=jamendo&id=${enc}&q=high${qUrl}`;
    lightBitrate = 96;
  } else if (rec.source === 'preview' && rec.previewUrl) {
    lightUrl = `/api/play/stream?source=preview&u=${encodeURIComponent(rec.previewUrl)}`;
    lightBitrate = 96;
  }

  const preferHigh = quality === 'high' && Boolean(highUrl);
  const url = preferHigh && highUrl ? highUrl : lightUrl;
  const bitrateKbps = preferHigh ? 256 : lightBitrate;
  const qualityTier: 'light' | 'high' = preferHigh ? 'high' : 'light';

  return {
    url,
    lightUrl,
    highUrl,
    bitrateKbps,
    qualityTier,
    source: rec.source,
    sourceLabel: rec.sourceLabel,
    isPreview: rec.isPreview,
    title: rec.title,
    artist: rec.artist,
    videoId: rec.videoId,
    artworkUrl: rec.artworkUrl,
    durationSec: rec.durationSec,
    cached,
  };
}

async function resolveWithParallelHedge(
  req: UnifiedPlayRequest,
  excluded: Set<UnifiedAudioSourceKey>
): Promise<CachedPlayRecord | null> {
  const canYt = !excluded.has('youtube-audio') && Date.now() >= youtubeBotBlockedUntil;
  const canAudius = !excluded.has('audius');
  const canJamendo = !excluded.has('jamendo') && Boolean(process.env.JAMENDO_CLIENT_ID?.trim());

  // Launch fast MP3 backup sources in parallel with YouTube Audio so slow YT never blocks >1.3s
  const ytPromise = canYt ? trySourceYouTubeAudio(req).catch(() => null) : Promise.resolve(null);
  const audiusPromise = canAudius ? trySourceAudius(req).catch(() => null) : Promise.resolve(null);
  const jamendoPromise = canJamendo ? trySourceJamendo(req).catch(() => null) : Promise.resolve(null);

  if (canYt) {
    // Give YouTube Audio a short 1300ms priority window first
    const ytFast = await Promise.race<CachedPlayRecord | null | '__timeout__'>([
      ytPromise,
      new Promise<'__timeout__'>((resolve) => setTimeout(() => resolve('__timeout__'), 1300)),
    ]);
    if (ytFast && ytFast !== '__timeout__') {
      return ytFast;
    }
  }

  // Either YT was blocked/returned null OR exceeded 1.3s: pick first resolving full stream across YT, Audius, Jamendo
  const candidates = [
    ...(canYt ? [ytPromise] : []),
    ...(canAudius ? [audiusPromise] : []),
    ...(canJamendo ? [jamendoPromise] : []),
  ];

  if (candidates.length > 0) {
    const firstValid = await new Promise<CachedPlayRecord | null>((resolve) => {
      let remaining = candidates.length;
      let done = false;
      for (const p of candidates) {
        void p.then((val) => {
          remaining -= 1;
          if (!done && val) {
            done = true;
            resolve(val);
            return;
          }
          if (!done && remaining <= 0) {
            done = true;
            resolve(null);
          }
        });
      }
    });
    if (firstValid) return firstValid;
  }

  // Sequential fallbacks: SoundCloud, then 30s preview last resort
  if (!excluded.has('soundcloud')) {
    const sc = await trySourceSoundCloud(req).catch(() => null);
    if (sc) return sc;
  }
  if (!excluded.has('preview')) {
    const prev = await trySourcePreview(req).catch(() => null);
    if (prev) return prev;
  }
  return null;
}

export async function resolveUnifiedPlayableAudio(
  rawReq: UnifiedPlayRequest
): Promise<UnifiedPlayResolution | null> {
  const title = String(rawReq.title ?? '').trim().slice(0, 120);
  const artist = String(rawReq.artist ?? '').trim().slice(0, 120);
  if (!title) return null;

  const quality: AudioQualityPreference =
    rawReq.quality === 'data-saver' || rawReq.quality === 'high' ? rawReq.quality : 'auto';
  const excluded = new Set<UnifiedAudioSourceKey>(rawReq.excludeSources || []);
  const normKey = `${normalizeTokenText(artist)}::${normalizeTokenText(title)}`;
  const isInstrumentalRoom =
    rawReq.room === 'lofi' ||
    rawReq.room === 'study-music' ||
    rawReq.room === 'classical-piano';
  const cacheKey = `anibeats:play:${PLAY_CACHE_VERSION}:${isInstrumentalRoom ? `${rawReq.room}:` : ''}${normKey}`;

  if (excluded.size === 0) {
    const cachedRec = await redisGetJson<CachedPlayRecord>(cacheKey);
    if (cachedRec && cachedRec.source && !cachedRec.isPreview) {
      if (rawReq.preload) {
        triggerBackgroundWarmup(cachedRec);
      }
      return recordToResolution(cachedRec, true, quality);
    }
  }

  const singleFlightKey = `${cacheKey}:skip=${Array.from(excluded).sort().join(',')}`;
  return withSingleFlight(singleFlightKey, async () => {
    const req: UnifiedPlayRequest = { ...rawReq, title, artist };
    const resolved = await resolveWithParallelHedge(req, excluded);
    if (!resolved) return null;

    if (excluded.size === 0) {
      // Cache full tracks for 24h in Redis; do not lock preview-only tracks for 24h
      const ttl = resolved.isPreview ? 15 * 60 : REDIS_CACHE_TTL_SECONDS;
      void redisSetJson(cacheKey, resolved, ttl).catch(() => {});
    }
    if (rawReq.preload) {
      triggerBackgroundWarmup(resolved);
    }
    return recordToResolution(resolved, false, quality);
  });
}

// ── LEGAL OFFLINE CC RESOLVER (AUDIUS + JAMENDO ONLY — NEVER YOUTUBE) ────────
export interface OfflineCcTrackSuggestion {
  id: string;
  title: string;
  artist: string;
  cover_url: string;
  room: string;
  vibe: string;
  audio_url: string;
  downloadUrl: string;
  downloadAllowed: true;
  sourceProvider: 'audius' | 'jamendo';
  licenseLabel: string;
  durationSec: number;
  rankScore: number;
}

export interface OfflineCcResolutionResult {
  eligible: boolean;
  matchKind: 'exact-cc' | 'unavailable';
  ccSource?: 'audius' | 'jamendo';
  source?: 'audius' | 'jamendo';
  sourceLabel?: string;
  licenseLabel?: string;
  streamUrl128?: string;
  streamUrl256?: string;
  title: string;
  artist: string;
  ccTitle?: string;
  ccArtist?: string;
  coverUrl?: string;
  artworkUrl?: string;
  durationSec?: number;
  message?: string;
  similarCcTrack?: OfflineCcTrackSuggestion;
  cached?: boolean;
}

const OFFLINE_ROOM_CC_QUERIES: Record<string, string> = {
  rap: 'hip hop rap',
  rnb: 'rnb soul',
  african: 'afrobeats african',
  'african-music': 'afrobeats african',
  lofi: 'lofi chillhop',
  'study-music': 'ambient study',
  'classical-piano': 'piano classical',
  pop: 'pop dance',
  rock: 'rock indie',
};

async function findVerifiedCcAudiusMatch(opts: {
  title: string;
  artist: string;
  songId?: string;
}): Promise<{
  id: string;
  title: string;
  artist: string;
  artworkUrl?: string;
  durationSec: number;
  licenseLabel: string;
} | null> {
  const normTargetTitle = normalizeTokenText(opts.title);
  const normTargetArtist = normalizeTokenText(opts.artist);
  if (!normTargetTitle) return null;

  // Direct Audius track ID match
  if (opts.songId && AUDIUS_ID_REGEX.test(opts.songId.replace(/^audius:/i, ''))) {
    const cleanId = opts.songId.replace(/^audius:/i, '');
    try {
      const res = await fetch(
        `https://api.audius.co/v1/tracks/${encodeURIComponent(cleanId)}?app_name=${AUDIUS_APP_NAME}`,
        { headers: { Accept: 'application/json' }, signal: AbortSignal.timeout(3000) }
      );
      if (res.ok) {
        const json = (await res.json()) as { data?: Record<string, unknown> };
        const item = json.data;
        if (item && item.is_streamable !== false) {
          const userObj = (item.user ?? {}) as { name?: unknown; handle?: unknown };
          const candArtist = String(userObj.name ?? userObj.handle ?? '').trim();
          const candTitle = String(item.title ?? opts.title).trim();
          const ok = await probeAudioRangeOk(
            `https://api.audius.co/v1/tracks/${encodeURIComponent(cleanId)}/stream?app_name=${AUDIUS_APP_NAME}`
          );
          if (ok) {
            const art = (item.artwork ?? {}) as Record<string, unknown>;
            const artworkRaw = String(art['480x480'] || art['150x150'] || '').trim();
            return {
              id: cleanId,
              title: candTitle,
              artist: candArtist || opts.artist,
              artworkUrl: isValidPublicHttpsUrl(artworkRaw) ? artworkRaw : undefined,
              durationSec: Math.floor(Number(item.duration ?? 180) || 180),
              licenseLabel: 'Audius CC · Full Offline',
            };
          }
        }
      }
    } catch {
      // fall through
    }
  }

  try {
    const q = `${opts.title} ${opts.artist}`.trim();
    const res = await fetch(
      `https://api.audius.co/v1/tracks/search?query=${encodeURIComponent(q)}&app_name=${AUDIUS_APP_NAME}&limit=8`,
      { headers: { Accept: 'application/json' }, signal: AbortSignal.timeout(3200) }
    );
    if (!res.ok) return null;
    const json = (await res.json()) as { data?: Array<Record<string, unknown>> };
    for (const item of json.data || []) {
      if (item.is_streamable === false) continue;
      const id = String(item.id ?? '').trim();
      if (!AUDIUS_ID_REGEX.test(id)) continue;

      const candTitle = String(item.title ?? '').trim();
      const userObj = (item.user ?? {}) as {
        name?: unknown;
        handle?: unknown;
        is_verified?: unknown;
      };
      const candArtist = String(userObj.name ?? userObj.handle ?? '').trim();
      const candHandle = String(userObj.handle ?? '').trim();
      const normCandTitle = normalizeTokenText(candTitle);
      const normCandArtist = normalizeTokenText(candArtist);
      const normCandHandle = normalizeTokenText(candHandle);
      const dur = Math.floor(Number(item.duration ?? 0) || 0);
      if (dur < 45 || dur > 4800) continue;

      // Strict title match & artist ownership check (blocks third-party bootlegs/reuploads)
      if (!normCandTitle || (!normCandTitle.includes(normTargetTitle) && !normTargetTitle.includes(normCandTitle))) {
        continue;
      }
      if (/\b(remix|bootleg|flip|edit|mashup|cover|type beat|karaoke)\b/i.test(candTitle) && !/\bremix|cover\b/i.test(opts.title)) {
        continue;
      }
      if (normTargetArtist) {
        const artistMatchesOwner =
          normCandArtist === normTargetArtist ||
          normCandHandle === normTargetArtist ||
          normCandArtist.includes(normTargetArtist) ||
          normTargetArtist.includes(normCandArtist);
        if (!artistMatchesOwner) continue;
      }

      const licenseStr = String(item.license ?? '').trim();
      const isExplicitCcOrDirectArtist =
        Boolean(userObj.is_verified) ||
        /creative commons|cc|public domain/i.test(licenseStr) ||
        (normTargetArtist.length > 0 && normCandArtist === normTargetArtist);
      if (!isExplicitCcOrDirectArtist) continue;

      const ok = await probeAudioRangeOk(
        `https://api.audius.co/v1/tracks/${encodeURIComponent(id)}/stream?app_name=${AUDIUS_APP_NAME}`
      );
      if (!ok) continue;

      const art = (item.artwork ?? {}) as Record<string, unknown>;
      const artworkRaw = String(art['480x480'] || art['150x150'] || '').trim();
      return {
        id,
        title: candTitle,
        artist: candArtist || opts.artist,
        artworkUrl: isValidPublicHttpsUrl(artworkRaw) ? artworkRaw : undefined,
        durationSec: dur,
        licenseLabel: licenseStr ? `Audius · ${licenseStr}` : 'Audius CC · Full Offline',
      };
    }
  } catch {
    // ignore
  }
  return null;
}

async function findSimilarCcFallbackTrack(
  room: string | undefined,
  excludeTitle: string
): Promise<OfflineCcTrackSuggestion | undefined> {
  const normExclude = normalizeTokenText(excludeTitle);
  const query = OFFLINE_ROOM_CC_QUERIES[String(room || '').trim()] || 'afrobeats soul';

  // 1. Try Audius CC / artist-permitted tracks first (works without any API key)
  try {
    const res = await fetch(
      `https://api.audius.co/v1/tracks/search?query=${encodeURIComponent(query)}&app_name=${AUDIUS_APP_NAME}&limit=12`,
      {
        headers: { Accept: 'application/json' },
        signal: AbortSignal.timeout(3500),
      }
    );
    if (res.ok) {
      const json = (await res.json()) as { data?: Array<Record<string, unknown>> };
      for (const item of json.data || []) {
        if (item.is_streamable === false) continue;
        const id = String(item.id ?? '').trim();
        if (!AUDIUS_ID_REGEX.test(id)) continue;
        const candTitle = String(item.title ?? '').trim();
        const userObj = (item.user ?? {}) as { name?: unknown; handle?: unknown };
        const candArtist = String(userObj.name ?? userObj.handle ?? 'Independent Artist').trim();
        const dur = Math.floor(Number(item.duration ?? 180) || 180);
        if (!candTitle || dur < 60 || dur > 900) continue;
        if (normExclude && normalizeTokenText(candTitle) === normExclude) continue;

        const stream128 = `/api/play/stream?source=audius&id=${encodeURIComponent(id)}&q=128`;
        const stream256 = `/api/play/stream?source=audius&id=${encodeURIComponent(id)}&q=high`;
        const ok = await probeAudioRangeOk(
          `https://api.audius.co/v1/tracks/${encodeURIComponent(id)}/stream?app_name=${AUDIUS_APP_NAME}`
        );
        if (!ok) continue;

        const art = (item.artwork ?? {}) as Record<string, unknown>;
        const rawArt = String(art['480x480'] || art['150x150'] || '').trim();
        return {
          id: `audius:${id}`,
          title: candTitle,
          artist: candArtist,
          cover_url: isValidPublicHttpsUrl(rawArt) ? rawArt : '',
          room: room || 'rap',
          vibe: 'CC · Offline Ready',
          audio_url: stream128,
          downloadUrl: stream256,
          downloadAllowed: true,
          sourceProvider: 'audius',
          licenseLabel: 'Audius · Artist Permitted Offline',
          durationSec: dur,
          rankScore: 85,
        };
      }
    }
  } catch {
    // try Jamendo CC fallback
  }

  // 2. Jamendo Creative Commons fallback if client id is configured
  const jamClientId = process.env.JAMENDO_CLIENT_ID?.trim();
  if (jamClientId) {
    try {
      const params = new URLSearchParams({
        client_id: jamClientId,
        format: 'json',
        audioformat: 'mp32',
        imagesize: '300',
        limit: '10',
        order: 'popularity_week',
        search: query,
      });
      const res = await fetch(`https://api.jamendo.com/v3.0/tracks/?${params.toString()}`, {
        headers: { Accept: 'application/json' },
        signal: AbortSignal.timeout(4000),
      });
      if (res.ok) {
        const json = (await res.json()) as { results?: Array<Record<string, unknown>> };
        for (const item of json.results || []) {
          const id = String(item.id ?? '').trim();
          const audioUrl = String(item.audio ?? '').trim();
          const dur = Math.floor(Number(item.duration ?? 0) || 0);
          if (!NUMERIC_ID_REGEX.test(id) || !isValidPublicHttpsUrl(audioUrl, ['jamendo.com'])) {
            continue;
          }
          if (dur < 60) continue;
          const ok = await probeAudioRangeOk(audioUrl);
          if (!ok) continue;
          const img = String(item.image || item.album_image || '').trim();
          return {
            id: `jamendo:${id}`,
            title: String(item.name ?? 'Creative Commons Track').trim(),
            artist: String(item.artist_name ?? 'Jamendo Artist').trim(),
            cover_url: isValidPublicHttpsUrl(img) ? img : '',
            room: room || 'rap',
            vibe: 'CC · Offline Ready',
            audio_url: `/api/play/stream?source=jamendo&id=${encodeURIComponent(id)}&q=128&u=${encodeURIComponent(audioUrl)}`,
            downloadUrl: `/api/play/stream?source=jamendo&id=${encodeURIComponent(id)}&q=high&u=${encodeURIComponent(audioUrl)}`,
            downloadAllowed: true,
            sourceProvider: 'jamendo',
            licenseLabel: 'Jamendo · Creative Commons',
            durationSec: dur,
            rankScore: 80,
          };
        }
      }
    } catch {
      // ignore
    }
  }

  return undefined;
}

export async function resolveOfflineCcCandidate(opts: {
  title: string;
  artist: string;
  room?: string;
  songId?: string;
}): Promise<OfflineCcResolutionResult> {
  const title = String(opts.title ?? '').trim().slice(0, 120);
  const artist = String(opts.artist ?? '').trim().slice(0, 120);
  const room = String(opts.room ?? '').trim().slice(0, 40) || undefined;
  if (!title) {
    return {
      eligible: false,
      matchKind: 'unavailable',
      title: '',
      artist: '',
      message: 'Offline not available for this song — try CC version',
    };
  }

  const cacheKey = `anibeats:offline:cc:v2:${room || 'any'}:${normalizeTokenText(artist)}::${normalizeTokenText(title)}`;
  const cached = await redisGetJson<OfflineCcResolutionResult>(cacheKey);
  if (cached) {
    return { ...cached, cached: true };
  }

  return withSingleFlight(`offline-cc:${cacheKey}`, async () => {
    const req: UnifiedPlayRequest = { title, artist, room, songId: opts.songId };

    // Strictly verify Creative Commons / artist-owned Audius or Jamendo track (NEVER YouTube, SoundCloud, or bootlegs)
    const [audiusMatch, jamendoRec] = await Promise.all([
      findVerifiedCcAudiusMatch({ title, artist, songId: opts.songId }).catch(() => null),
      trySourceJamendo(req).catch(() => null),
    ]);

    if (audiusMatch) {
      const enc = encodeURIComponent(audiusMatch.id);
      const streamUrl128 = `/api/play/stream?source=audius&id=${enc}&q=128`;
      const streamUrl256 = `/api/play/stream?source=audius&id=${enc}&q=high`;
      const result: OfflineCcResolutionResult = {
        eligible: true,
        matchKind: 'exact-cc',
        ccSource: 'audius',
        source: 'audius',
        sourceLabel: 'Audius · Artist Permitted Offline',
        licenseLabel: audiusMatch.licenseLabel,
        streamUrl128,
        streamUrl256,
        title,
        artist,
        ccTitle: audiusMatch.title,
        ccArtist: audiusMatch.artist,
        coverUrl: audiusMatch.artworkUrl,
        artworkUrl: audiusMatch.artworkUrl,
        durationSec: audiusMatch.durationSec,
        cached: false,
      };
      void redisSetJson(cacheKey, result, REDIS_CACHE_TTL_SECONDS).catch(() => {});
      return result;
    }

    if (jamendoRec && jamendoRec.jamendoId) {
      const enc = encodeURIComponent(jamendoRec.jamendoId);
      const qUrl = jamendoRec.jamendoAudioUrl
        ? `&u=${encodeURIComponent(jamendoRec.jamendoAudioUrl)}`
        : '';
      const streamUrl128 = `/api/play/stream?source=jamendo&id=${enc}&q=128${qUrl}`;
      const streamUrl256 = `/api/play/stream?source=jamendo&id=${enc}&q=high${qUrl}`;
      const result: OfflineCcResolutionResult = {
        eligible: true,
        matchKind: 'exact-cc',
        ccSource: 'jamendo',
        source: 'jamendo',
        sourceLabel: 'Jamendo · Creative Commons',
        licenseLabel: 'Creative Commons (Full Offline)',
        streamUrl128,
        streamUrl256,
        title,
        artist,
        ccTitle: jamendoRec.title,
        ccArtist: jamendoRec.artist,
        coverUrl: jamendoRec.artworkUrl,
        artworkUrl: jamendoRec.artworkUrl,
        durationSec: jamendoRec.durationSec,
        cached: false,
      };
      void redisSetJson(cacheKey, result, REDIS_CACHE_TTL_SECONDS).catch(() => {});
      return result;
    }

    const similarCcTrack = await findSimilarCcFallbackTrack(room, title);
    const unavailableResult: OfflineCcResolutionResult = {
      eligible: false,
      matchKind: 'unavailable',
      title,
      artist,
      message: 'Offline not available for this song — try CC version',
      similarCcTrack,
      cached: false,
    };
    void redisSetJson(cacheKey, unavailableResult, 6 * 60 * 60).catch(() => {});
    return unavailableResult;
  });
}

// ── STREAM PROXY & RANGE SERVING ─────────────────────────────────────────────
function sendBufferWithRange(
  req: Request,
  res: Response,
  buffer: Buffer,
  mimeType: string
): void {
  const total = buffer.length;
  const rangeHeader = typeof req.headers.range === 'string' ? req.headers.range.trim() : '';
  res.setHeader('Accept-Ranges', 'bytes');
  res.setHeader('Content-Type', mimeType);
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Cache-Control', 'public, max-age=1800');

  if (rangeHeader) {
    const m = rangeHeader.match(/^bytes=(\d*)-(\d*)$/);
    if (!m) {
      res.status(416).setHeader('Content-Range', `bytes */${total}`).end();
      return;
    }
    const start = m[1] ? Number(m[1]) : 0;
    const end = m[2] ? Math.min(total - 1, Number(m[2])) : total - 1;
    if (!Number.isFinite(start) || !Number.isFinite(end) || start > end || start >= total) {
      res.status(416).setHeader('Content-Range', `bytes */${total}`).end();
      return;
    }
    const slice = buffer.subarray(start, end + 1);
    res.status(206);
    res.setHeader('Content-Range', `bytes ${start}-${end}/${total}`);
    res.setHeader('Content-Length', String(slice.length));
    res.end(slice);
    return;
  }

  res.status(200);
  res.setHeader('Content-Length', String(total));
  res.end(buffer);
}

async function getSoundCloudRemuxedM4a(trackId: string, hlsUrl: string): Promise<Buffer> {
  const existing = soundcloudRemuxBufferCache.get(trackId);
  if (existing && existing.expiresAt > Date.now()) {
    return existing.buffer;
  }

  return withSingleFlight(`sc-remux:${trackId}`, async () => {
    const cachedAgain = soundcloudRemuxBufferCache.get(trackId);
    if (cachedAgain && cachedAgain.expiresAt > Date.now()) {
      return cachedAgain.buffer;
    }
    if (!isValidPublicHttpsUrl(hlsUrl, ['sndcdn.com', 'soundcloud.cloud', 'soundcloud.com'])) {
      throw new Error('Blocked unsafe SoundCloud HLS host.');
    }

    const tmpFile = path.join(
      os.tmpdir(),
      `anibeats-sc-${trackId}-${crypto.randomBytes(4).toString('hex')}.m4a`
    );
    try {
      await execFileAsync(
        '/usr/bin/ffmpeg',
        [
          '-y',
          '-loglevel',
          'error',
          '-i',
          hlsUrl,
          '-vn',
          '-c:a',
          'copy',
          '-movflags',
          '+faststart',
          '-f',
          'mp4',
          tmpFile,
        ],
        { timeout: 20000 }
      );
      const buffer = await fs.readFile(tmpFile);
      if (buffer.length < 2048) {
        throw new Error('Empty remuxed SoundCloud stream');
      }
      if (soundcloudRemuxBufferCache.size >= 25) {
        const oldestKey = soundcloudRemuxBufferCache.keys().next().value;
        if (oldestKey) soundcloudRemuxBufferCache.delete(oldestKey);
      }
      soundcloudRemuxBufferCache.set(trackId, {
        buffer,
        mimeType: 'audio/mp4',
        expiresAt: Date.now() + 30 * 60 * 1000,
      });
      return buffer;
    } finally {
      await fs.unlink(tmpFile).catch(() => {});
    }
  });
}

async function proxyHttpsAudioWithRange(
  req: Request,
  res: Response,
  upstreamUrl: string,
  allowedSuffixes: string[],
  fallbackContentType = 'audio/mpeg'
): Promise<boolean> {
  if (!isValidPublicHttpsUrl(upstreamUrl, allowedSuffixes)) {
    return false;
  }

  const rangeHeader =
    typeof req.headers.range === 'string' && /^bytes=\d*-\d*$/.test(req.headers.range.trim())
      ? req.headers.range.trim()
      : undefined;

  const upstream = await fetch(upstreamUrl, {
    headers: rangeHeader ? { Range: rangeHeader } : undefined,
    redirect: 'follow',
    signal: AbortSignal.timeout(15000),
  });

  if (!upstream.ok || !upstream.body) return false;
  if (upstream.url && !isValidPublicHttpsUrl(upstream.url, allowedSuffixes)) return false;

  const rawCt = (upstream.headers.get('content-type') || fallbackContentType).toLowerCase();
  if (rawCt.includes('text/html') || rawCt.includes('application/json')) return false;

  const safeCt =
    rawCt.startsWith('audio/') || rawCt === 'application/octet-stream'
      ? rawCt.split(';')[0]
      : fallbackContentType;

  res.status(upstream.status === 206 ? 206 : 200);
  res.setHeader('Content-Type', safeCt);
  res.setHeader('Accept-Ranges', 'bytes');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Cache-Control', 'public, max-age=300');

  const contentLength = upstream.headers.get('content-length');
  if (contentLength && /^\d+$/.test(contentLength)) {
    res.setHeader('Content-Length', contentLength);
  }
  const contentRange = upstream.headers.get('content-range');
  if (contentRange && /^bytes\s+\d+-\d+\/(\d+|\*)$/.test(contentRange)) {
    res.setHeader('Content-Range', contentRange);
  }

  const nodeStream = Readable.fromWeb(upstream.body as unknown as NodeWebReadableStream);
  res.on('close', () => {
    if (!nodeStream.destroyed) nodeStream.destroy();
  });
  nodeStream.on('error', () => {
    if (!res.headersSent) res.status(502).end();
    else res.end();
  });
  nodeStream.pipe(res);
  return true;
}

async function streamLive96kFfmpeg(
  res: Response,
  cacheKey: string,
  upstreamUrl: string,
  allowedSuffixes: string[]
): Promise<boolean> {
  if (!isValidPublicHttpsUrl(upstreamUrl, allowedSuffixes)) return false;

  return new Promise<boolean>((resolve) => {
    const proc = spawn('/usr/bin/ffmpeg', [
      '-loglevel',
      'error',
      '-i',
      upstreamUrl,
      '-vn',
      '-b:a',
      '96k',
      '-ac',
      '2',
      '-ar',
      '44100',
      '-f',
      'mp3',
      'pipe:1',
    ]);

    let headersWritten = false;
    let settled = false;
    const chunks: Buffer[] = [];
    let totalBytes = 0;

    const killProc = () => {
      try {
        if (!proc.killed) proc.kill('SIGKILL');
      } catch {
        // ignore
      }
    };

    const firstByteTimer = setTimeout(() => {
      if (!headersWritten && !settled) {
        settled = true;
        killProc();
        resolve(false);
      }
    }, 6500);

    res.on('close', () => {
      clearTimeout(firstByteTimer);
      killProc();
    });

    proc.stdout.on('data', (chunk: Buffer) => {
      if (!headersWritten) {
        clearTimeout(firstByteTimer);
        headersWritten = true;
        res.status(200);
        res.setHeader('Content-Type', 'audio/mpeg');
        res.setHeader('X-Content-Type-Options', 'nosniff');
        res.setHeader('Cache-Control', 'public, max-age=300');
      }
      if (totalBytes < 10 * 1024 * 1024) {
        chunks.push(chunk);
        totalBytes += chunk.length;
      }
      res.write(chunk);
    });

    proc.stdout.on('end', () => {
      clearTimeout(firstByteTimer);
      if (headersWritten) {
        res.end();
        if (chunks.length > 0 && totalBytes >= 2048) {
          setLightBufferCacheEntry(cacheKey, Buffer.concat(chunks), 'audio/mpeg');
        }
        if (!settled) {
          settled = true;
          resolve(true);
        }
      } else if (!settled) {
        settled = true;
        resolve(false);
      }
    });

    proc.on('error', () => {
      clearTimeout(firstByteTimer);
      if (headersWritten && !res.writableEnded) res.end();
      if (!settled) {
        settled = true;
        resolve(headersWritten);
      }
    });
  });
}

export async function handlePlayStreamRequest(req: Request, res: Response): Promise<void> {
  const source = String(req.query.source ?? '').trim();
  const qRaw = String(req.query.q ?? 'light').trim().toLowerCase();
  const isHighRequested = qRaw === 'high' || qRaw === '256';
  const isStrict96Requested = qRaw === '96';
  const isLightRequested = !isHighRequested;

  try {
    if (source === 'youtube-audio') {
      const videoId = String(req.query.v ?? '').trim();
      if (!YOUTUBE_ID_REGEX.test(videoId)) {
        res.status(400).json({ error: 'Invalid YouTube video ID.' });
        return;
      }
      const extracted = await extractDirectYouTubeAudioStream(
        videoId,
        isHighRequested ? 'high' : isStrict96Requested ? '96' : 'light'
      );
      if (!extracted) {
        res.status(404).json({ error: 'YouTube audio stream unavailable.' });
        return;
      }
      const ok = await proxyHttpsAudioWithRange(
        req,
        res,
        extracted.url,
        ['googlevideo.com'],
        extracted.mimeType
      );
      if (!ok && !res.headersSent) {
        res.status(502).json({ error: 'Upstream YouTube audio stream failed.' });
      }
      return;
    }

    if (source === 'soundcloud') {
      const id = String(req.query.id ?? '').trim();
      if (!NUMERIC_ID_REGEX.test(id)) {
        res.status(400).json({ error: 'Invalid SoundCloud track ID.' });
        return;
      }
      const lightKey = `soundcloud:${id}:96`;
      if (isLightRequested) {
        const cached96 = getLightBufferCacheEntry(lightKey);
        if (cached96) {
          sendBufferWithRange(req, res, cached96.buffer, cached96.mimeType);
          return;
        }
      }

      const meta = await resolveSoundCloudStreamMeta(id);
      if (!meta) {
        res.status(404).json({ error: 'SoundCloud stream unavailable.' });
        return;
      }
      if (meta.kind === 'progressive') {
        const rangeHeader = typeof req.headers.range === 'string' ? req.headers.range.trim() : '';
        const isInitialOpenRequest = !rangeHeader || /^bytes=0-\s*$/.test(rangeHeader);
        if (isStrict96Requested && isInitialOpenRequest) {
          const piped = await streamLive96kFfmpeg(
            res,
            lightKey,
            meta.url,
            ['sndcdn.com', 'soundcloud.cloud', 'soundcloud.com']
          );
          if (piped) return;
        }
        if (isLightRequested) {
          void warmLightMp3Buffer(
            lightKey,
            meta.url,
            ['sndcdn.com', 'soundcloud.cloud', 'soundcloud.com']
          ).catch(() => {});
        }
        const ok = await proxyHttpsAudioWithRange(
          req,
          res,
          meta.url,
          ['sndcdn.com', 'soundcloud.cloud', 'soundcloud.com'],
          'audio/mpeg'
        );
        if (!ok && !res.headersSent) {
          res.status(502).json({ error: 'SoundCloud stream failed.' });
        }
        return;
      }
      const m4aBuffer = await getSoundCloudRemuxedM4a(id, meta.url);
      sendBufferWithRange(req, res, m4aBuffer, 'audio/mp4');
      return;
    }

    if (source === 'jamendo') {
      const id = String(req.query.id ?? '').trim();
      if (!NUMERIC_ID_REGEX.test(id)) {
        res.status(400).json({ error: 'Invalid Jamendo track ID.' });
        return;
      }
      const baseRawUrl = String(req.query.u ?? '').trim() || jamendoUrlCache.get(id)?.url || '';
      if (!isValidPublicHttpsUrl(baseRawUrl, ['jamendo.com'])) {
        res.status(400).json({ error: 'Invalid Jamendo media URL.' });
        return;
      }
      const finalUrl = toJamendoBitrateUrl(baseRawUrl, isHighRequested ? 'high' : 'light');
      const ok = await proxyHttpsAudioWithRange(req, res, finalUrl, ['jamendo.com'], 'audio/mpeg');
      if (!ok && !res.headersSent) {
        res.status(502).json({ error: 'Jamendo stream failed.' });
      }
      return;
    }

    if (source === 'preview') {
      const rawUrl = String(req.query.u ?? '').trim();
      if (!isValidPublicHttpsUrl(rawUrl, ['mzstatic.com', 'dzcdn.net', 'scdn.co'])) {
        res.status(400).json({ error: 'Invalid preview media URL.' });
        return;
      }
      const ok = await proxyHttpsAudioWithRange(
        req,
        res,
        rawUrl,
        ['mzstatic.com', 'dzcdn.net', 'scdn.co'],
        'audio/mp4'
      );
      if (!ok && !res.headersSent) {
        res.status(502).json({ error: 'Preview stream failed.' });
      }
      return;
    }

    if (source === 'audius') {
      const id = String(req.query.id ?? '').trim();
      if (!AUDIUS_ID_REGEX.test(id)) {
        res.status(400).json({ error: 'Invalid Audius track ID.' });
        return;
      }
      const lightKey = `audius:${id}:96`;
      if (isLightRequested) {
        const cached96 = getLightBufferCacheEntry(lightKey);
        if (cached96) {
          sendBufferWithRange(req, res, cached96.buffer, cached96.mimeType);
          return;
        }
      }

      const hosts = await getAudiusHostsFast();
      const rangeHeader = typeof req.headers.range === 'string' ? req.headers.range.trim() : '';
      const isInitialOpenRequest = !rangeHeader || /^bytes=0-\s*$/.test(rangeHeader);

      for (const host of hosts) {
        const streamUrl = `${host}/v1/tracks/${encodeURIComponent(id)}/stream?app_name=${AUDIUS_APP_NAME}`;
        // Always warm 96kbps cache in background for future seeks/plays when light requested (skip on explicit q=128 offline download)
        if (isLightRequested && !isStrict96Requested && qRaw !== '128') {
          void warmLightMp3Buffer(lightKey, streamUrl, []).catch(() => {});
        }
        // In strict 96kbps Data Saver mode on initial open request, pipe real 96k MP3 live and cache buffer
        if (isStrict96Requested && isInitialOpenRequest) {
          const piped = await streamLive96kFfmpeg(res, lightKey, streamUrl, []).catch(() => false);
          if (piped) return;
        }
        const ok = await proxyHttpsAudioWithRange(
          req,
          res,
          streamUrl,
          [],
          'audio/mpeg'
        ).catch(() => false);
        if (ok) return;
      }
      if (!res.headersSent) {
        res.status(404).json({ error: 'Audius stream unavailable.' });
      }
      return;
    }

    res.status(400).json({ error: 'Unsupported audio stream source.' });
  } catch {
    if (!res.headersSent) {
      res.status(502).json({ error: 'Audio stream proxy failed.' });
    }
  }
}
