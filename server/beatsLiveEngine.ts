import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import type { BeatsRoomKey } from '../src/data/beatsRoomsData.ts';
import { YOUTUBE_ROOMS_CATALOG } from '../src/data/youtubeRoomsCatalog.ts';
import { buildBeatsSonicQueue } from '../src/utils/beatsQueueBuilder.ts';
import type {
  LiveBeatsSong,
  LiveRoomSongsResponse,
  LiveSearchResponse,
  LiveSourceProvider,
  LiveTrendingPageResponse,
  LiveVibeTag,
} from '../src/types/beatsLive.ts';
import {
  applyListenBrainzMetadataToSongs,
  isValidMbid,
  isValidNonTestLabel,
  resolveUnmatchedSongsMbids,
} from './listenBrainzEngine.ts';
import {
  TRENDING_REDIS_TTL_SECONDS,
  trendingRedisGet,
  trendingRedisSet,
} from './redisCache.ts';

const SIX_HOURS_MS = 6 * 60 * 60 * 1000;
const ONE_HOUR_MS = 60 * 60 * 1000;
const AUDIUS_APP_NAME = 'ANIBEATS';
const AUDIUS_ID_REGEX = /^[a-zA-Z0-9_-]{1,32}$/;

const YTMUSIC_WEB_CLIENT = {
  clientName: 'WEB_REMIX',
  clientVersion: '1.20241127.01.00',
  hl: 'en',
  gl: 'US',
};

const YTMUSIC_HEADERS = {
  'Content-Type': 'application/json',
  'User-Agent':
    'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
  Origin: 'https://music.youtube.com',
  Referer: 'https://music.youtube.com/',
};

const DEFAULT_ROOM_COVER_URL_MAP: Record<BeatsRoomKey, string> = {
  rap: '/assets/aistudio/image_a450befa.png',
  rnb: '/assets/aistudio/image_9b91b926.png',
  'african-music': '/assets/aistudio/image_742341cc.png',
  'classical-piano': '/assets/aistudio/image_7b768cce.png',
  lofi: '/assets/aistudio/image_9b91b926.png',
  'study-music': '/assets/aistudio/image_a450befa.png',
  elsewhere: '/assets/aistudio/image_742341cc.png',
  'on-the-radar': '/assets/aistudio/image_7b768cce.png',
};

interface LiveCacheDiskPayload {
  version: number;
  updatedAt: string;
  updatedAtMs: number;
  sourcesActive: string[];
  trendingSongs: LiveBeatsSong[];
  roomSongs: Record<BeatsRoomKey, LiveBeatsSong[]>;
  freeLibraryPocket: LiveBeatsSong[];
  userSavedSongs: LiveBeatsSong[];
}

interface EndpointCacheEntry<T> {
  expiresAt: number;
  value: T;
}

const endpointCache = new Map<string, EndpointCacheEntry<unknown>>();
let liveCacheState: LiveCacheDiskPayload | null = null;
let refreshInFlight: Promise<LiveCacheDiskPayload> | null = null;
let diskWriteQueue: Promise<void> = Promise.resolve();
let simulateApiOutageForTest = false;

function getLiveCacheFile(): string {
  return path.resolve(process.cwd(), 'data', 'anibeats-live-cache.json');
}

function emptyRoomBuckets(): Record<BeatsRoomKey, LiveBeatsSong[]> {
  return {
    rap: [],
    rnb: [],
    'african-music': [],
    'classical-piano': [],
    lofi: [],
    'study-music': [],
    elsewhere: [],
    'on-the-radar': [],
  };
}

function createEmptyCachePayload(): LiveCacheDiskPayload {
  return {
    version: 1,
    updatedAt: '',
    updatedAtMs: 0,
    sourcesActive: [],
    trendingSongs: [],
    roomSongs: emptyRoomBuckets(),
    freeLibraryPocket: [],
    userSavedSongs: [],
  };
}

function invalidateEndpointCache(): void {
  endpointCache.clear();
}

export function setSimulateOutageForTest(enabled: boolean): void {
  simulateApiOutageForTest = enabled;
}

export function sanitizeHttpOrLocalUrl(raw: unknown): string {
  const s = String(raw ?? '').trim();
  if (!s) return '';
  if (s.startsWith('/api/') || s.startsWith('/assets/')) return s;
  try {
    const parsed = new URL(s);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
  } catch {
    // ignore invalid URL
  }
  return '';
}

function normalizeTextKey(title: string, artist: string): string {
  const clean = (val: string) =>
    val
      .toLowerCase()
      .replace(/\([^)]*(feat|ft\.|with|official|remix|live|version)[^)]*\)/gi, ' ')
      .replace(/\s+(feat\.?|ft\.?)\s+.+$/i, '')
      .replace(/[^a-z0-9]/g, '');
  return `${clean(artist)}::${clean(title)}`;
}

function makeStableSongId(prefix: string, title: string, artist: string, externalId?: string): string {
  if (externalId) {
    return `${prefix}-${externalId.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 32)}`;
  }
  const hash = crypto
    .createHash('sha1')
    .update(`${prefix}:${title.toLowerCase()}:${artist.toLowerCase()}`)
    .digest('hex')
    .slice(0, 12);
  return `${prefix}-${hash}`;
}

function stripGenreMetadata(val: string): string {
  return String(val ?? '')
    .replace(/\(\s*Genre\s*:[^)]*\)/gi, ' ')
    .replace(/\[\s*Genre\s*:[^\]]*\]/gi, ' ')
    .replace(/\bGenre\s*:\s*[^|\-–—]+/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function upscaleCoverUrl(rawUrl: string, youtubeId?: string): string {
  if (youtubeId && /^[A-Za-z0-9_-]{11}$/.test(youtubeId.trim())) {
    return `https://i.ytimg.com/vi/${encodeURIComponent(youtubeId.trim())}/hqdefault.jpg`;
  }
  const url = sanitizeHttpOrLocalUrl(rawUrl);
  if (url) {
    // iTunes artworks: 100x100bb -> 600x600bb
    if (url.includes('mzstatic.com') && /\d+x\d+bb/.test(url)) {
      return url.replace(/\d+x\d+bb/g, '600x600bb');
    }
    // YouTube Music thumbnails: =w120-h120 -> =w544-h544
    if (url.includes('googleusercontent.com') && /=w\d+-h\d+/.test(url)) {
      return url.replace(/=w\d+-h\d+[^"'\s]*/g, '=w544-h544-l90-rj');
    }
    // Deezer / Spotify / i.ytimg already large or cover_big (500x500)
    if (url.includes('e-cdns-images.dzcdn.net') || url.includes('cdn-images.dzcdn.net')) {
      return url.replace(/\/(56x56|120x120|250x250)-/, '/500x500-');
    }
    if (!url.includes('default_cover') && !url.includes('placeholder')) {
      return url;
    }
  }
  return '';
}

const BANNED_JUNK_REGEX =
  /(\(\s*Genre\s*:|\bGenre\s*:|\bBanjar\b|\bIndo\b|\bPak Polisi\b|\bHappy Generation\b|\bCritical Mass\b|\bCrossroads Revolver\b|\bBeat Selector\b|\bMixtape\b|202\d\s+Naija|\bDJ\b.*\b(Mix|Party|Latest)\b|\bBaby Lullaby\b|\bBaby Music\b|\bBaby Zen\b|\bStudy Academy\b|\bExams Study\b|\bSilent Waves\b|\bVol\.\s*\d+\b|\(\s*[^)]*\bCover\b[^)]*\)|\bKaraoke\b|\b1\s*hour\b|\b10\s*hours\b|\bType Beat\b|\bFree Beat\b|\bBeatz\b|\bGTAVI\b|\bOriginal Score\b|\bSped Up\b|\bSlowed\b|\bMashup\b|\b(testing|test track|pixabay|demo\.mp3|lorem ipsum|untitled track|ringtone|8d audio test|check mic|top 100 songs|album mix 202\d|latest .* mix 202\d|afrobeat mix 202\d|afro house mix 202\d)\b)/i;

function isCutOffText(val: string): boolean {
  const s = val.trim();
  if (s.length < 2) return true;
  if (/(\.\.\.|…)$/.test(s) && s.length < 10) return true;
  if (/^[0-9\W_]+$/.test(s)) return true;
  return false;
}

export function classifyRoomForSong(
  title: string,
  artist: string,
  genreHint = '',
  countryHint = ''
): BeatsRoomKey {
  const hay = `${title} ${artist} ${genreHint} ${countryHint}`.toLowerCase();

  if (
    /\b(afrobeats|afro-beats|afropop|amapiano|afro|nigeria|ghana|lagos|burna boy|wizkid|davido|rema|asake|tems|ayra starr|ckay|omah lay|tyla|black sherif|fireboy|kizz daniel|fela kuti|youssou|angelique)\b/.test(
      hay
    )
  ) {
    return 'african-music';
  }
  if (
    /\b(lofi|lo-fi|chillhop|vinyl haze|rainy|lofi beats|nujabes|j dilla|kudasaibeats)\b/.test(hay)
  ) {
    return 'lofi';
  }
  if (
    /\b(study|focus|concentration|pomodoro|ambient focus|deep focus|meditation|reading)\b/.test(hay)
  ) {
    return 'study-music';
  }
  if (
    /\b(classical|piano|orchestra|symphony|sonata|chopin|debussy|ludovico|einaudi|yiruma|max richter|nils frahm|olafur|beethoven|mozart|cello|violin)\b/.test(
      hay
    )
  ) {
    return 'classical-piano';
  }
  if (
    /\b(r&b|rnb|neo-soul|neo soul|slow jam|sza|summer walker|brent faiyaz|victoria monet|kehlani|frank ocean|daniel caesar|jhene aiko|giveon|snoh aalegra|coco jones|tinashe|usher|chris brown|alicia keys|the weeknd|bryson tiller|h\.e\.r\.|mariah the scientist)\b/.test(
      hay
    )
  ) {
    return 'rnb';
  }
  if (
    /\b(hip-hop|hip hop|rap|trap|drill|grime|boom bap|kendrick|drake|j\. cole|travis scott|future|metro boomin|21 savage|gunna|playboi carti|kanye|tyler, the creator|doechii|glorilla|central cee|dave|little simz|mf doom)\b/.test(
      hay
    )
  ) {
    return 'rap';
  }
  if (/\b(indie|emerging|underground|rising|bedroom|debut)\b/.test(hay)) {
    return 'on-the-radar';
  }
  // If unsure, place in ELSEWHERE per curation rule
  return 'elsewhere';
}

export function classifyVibeForSong(
  room: BeatsRoomKey,
  title: string,
  genreHint = ''
): LiveVibeTag {
  const text = `${title} ${genreHint}`.toLowerCase();
  if (room === 'rap' || /\b(hype|bass|bounce|party|club|energy|drill|trap)\b/.test(text)) {
    return 'Hype';
  }
  if (
    /\b(night|midnight|late|dark|drive|moon|after hours|snooze|insomnia)\b/.test(text)
  ) {
    return 'Night Drive';
  }
  if (room === 'african-music' || /\b(sun|gold|golden|summer|horizon|warm)\b/.test(text)) {
    return 'Golden Hour';
  }
  if (room === 'lofi' || room === 'study-music' || room === 'classical-piano') {
    return 'Chill';
  }
  if (room === 'rnb') return 'Soul';
  return 'Golden Hour';
}

/**
 * Curation Gate:
 * - Real title & real artist (no Testing, Pixabay, empty, cut-off)
 * - Valid cover_url (300x300+ verified/upscaled)
 * - Must have AT LEAST ONE of: audio_url OR preview_url OR youtube_id
 */
export function passesCurationGate(candidate: Partial<LiveBeatsSong>): candidate is LiveBeatsSong {
  const title = String(candidate.title ?? '').trim();
  const artist = String(candidate.artist ?? '').trim();
  const cover = sanitizeHttpOrLocalUrl(candidate.cover_url);
  const audioUrl = sanitizeHttpOrLocalUrl(candidate.audio_url);
  const previewUrl = sanitizeHttpOrLocalUrl(candidate.preview_url);
  const ytId = candidate.youtube_id && /^[A-Za-z0-9_-]{11}$/.test(candidate.youtube_id)
    ? candidate.youtube_id
    : '';

  if (isCutOffText(title) || isCutOffText(artist)) return false;
  if (!isValidNonTestLabel(title) || !isValidNonTestLabel(artist)) return false;
  if (BANNED_JUNK_REGEX.test(title) || BANNED_JUNK_REGEX.test(artist)) return false;
  if (artist.toLowerCase() === 'unknown' || artist.toLowerCase() === 'unknown artist') return false;
  if (!cover) return false;
  if (!audioUrl && !previewUrl && !ytId) return false;

  return true;
}

function buildSpotifySearchUrl(title: string, artist: string): string {
  return `https://open.spotify.com/search/${encodeURIComponent(`${artist} ${title}`.trim())}`;
}

export function formatUpdatedAgoLabel(updatedAtMs: number): string {
  if (!updatedAtMs) return 'Live cache';
  const diffMin = Math.max(0, Math.floor((Date.now() - updatedAtMs) / 60_000));
  if (diffMin < 2) return 'Updated just now';
  if (diffMin < 60) return `Updated ${diffMin}m ago`;
  const hrs = Math.floor(diffMin / 60);
  return `Updated ${hrs}h ago`;
}

// ── External API Connectors (Run inside 6h Worker & Search Fallback, NEVER from frontend) ──

function extractRunsText(node: unknown): string {
  if (!node || typeof node !== 'object') return '';
  const runs = (node as { runs?: Array<{ text?: string }> }).runs;
  if (Array.isArray(runs)) {
    return runs.map((r) => String(r?.text ?? '')).join('').trim();
  }
  const simple = (node as { simpleText?: unknown }).simpleText;
  return typeof simple === 'string' ? simple.trim() : '';
}

/**
 * YouTube Music InnerTube Search (sigma67/ytmusicapi & justshivv/Opentune architecture)
 */
export async function searchSongsViaYtMusic(
  query: string,
  limit = 20,
  roomOverride?: BeatsRoomKey
): Promise<LiveBeatsSong[]> {
  if (simulateApiOutageForTest) return [];
  const q = query.trim().slice(0, 100);
  if (!q) return [];

  try {
    const res = await fetch('https://music.youtube.com/youtubei/v1/search', {
      method: 'POST',
      headers: YTMUSIC_HEADERS,
      body: JSON.stringify({
        context: { client: YTMUSIC_WEB_CLIENT },
        query: q,
        params: 'EgWKAQIIAWoKEAMQBBAJEAoQBQ%3D%3D',
      }),
      signal: AbortSignal.timeout(4500),
    });
    if (!res.ok) return [];
    const json = (await res.json()) as Record<string, unknown>;
    const tabs = (
      json?.contents as { tabbedSearchResultsRenderer?: { tabs?: Array<Record<string, unknown>> } }
    )?.tabbedSearchResultsRenderer?.tabs;
    const sections = (
      tabs?.[0]?.tabRenderer as {
        content?: { sectionListRenderer?: { contents?: Array<Record<string, unknown>> } };
      }
    )?.content?.sectionListRenderer?.contents;

    if (!Array.isArray(sections)) return [];
    const out: LiveBeatsSong[] = [];
    const seen = new Set<string>();

    for (const sec of sections) {
      const shelfItems = (sec.musicShelfRenderer as { contents?: Array<Record<string, unknown>> })
        ?.contents;
      if (!Array.isArray(shelfItems)) continue;

      for (const itemWrap of shelfItems) {
        if (out.length >= limit) break;
        const item = itemWrap.musicResponsiveListItemRenderer as Record<string, unknown> | undefined;
        if (!item) continue;

        const cols = item.flexColumns as Array<Record<string, unknown>> | undefined;
        const rawTitle = extractRunsText(
          (cols?.[0]?.musicResponsiveListItemFlexColumnRenderer as { text?: unknown })?.text
        );
        if (BANNED_JUNK_REGEX.test(rawTitle)) continue;
        const title = stripGenreMetadata(rawTitle);
        const col1Runs =
          (
            cols?.[1]?.musicResponsiveListItemFlexColumnRenderer as {
              text?: { runs?: Array<{ text?: string }> };
            }
          )?.text?.runs ?? [];

        const rawArtist =
          col1Runs
            .map((r) => String(r?.text ?? '').trim())
            .filter(
              (txt) =>
                txt &&
                txt !== '•' &&
                !/^\d+:\d+$/.test(txt) &&
                !/\b(plays|views|song|single|ep)\b/i.test(txt)
            )[0] || '';
        if (BANNED_JUNK_REGEX.test(rawArtist)) continue;
        const artist = stripGenreMetadata(rawArtist);

        const itemStr = JSON.stringify(item);
        const vidMatch = /"videoId"\s*:\s*"([A-Za-z0-9_-]{11})"/.exec(itemStr);
        const ytId = vidMatch?.[1] ?? '';

        const thumbs = (
          item.thumbnail as {
            musicThumbnailRenderer?: { thumbnail?: { thumbnails?: Array<{ url?: string }> } };
          }
        )?.musicThumbnailRenderer?.thumbnail?.thumbnails;
        const rawThumb = thumbs?.[thumbs.length - 1]?.url || '';
        const coverUrl = upscaleCoverUrl(rawThumb, ytId);

        const durationText = col1Runs
          .map((r) => String(r?.text ?? '').trim())
          .find((txt) => /^\d+:\d{2}(:\d{2})?$/.test(txt));
        let durationSec: number | undefined;
        if (durationText) {
          const parts = durationText.split(':').map((p) => Number(p));
          if (parts.length === 2 && parts.every(Number.isFinite)) {
            durationSec = parts[0] * 60 + parts[1];
          } else if (parts.length === 3 && parts.every(Number.isFinite)) {
            durationSec = parts[0] * 3600 + parts[1] * 60 + parts[2];
          }
        }

        const isAtv = itemStr.includes('MUSIC_VIDEO_TYPE_ATV');
        const room = roomOverride ?? classifyRoomForSong(title, artist, q);
        const song: LiveBeatsSong = {
          id: makeStableSongId('ytm', title, artist, ytId),
          title,
          artist,
          cover_url: coverUrl,
          room,
          vibe: classifyVibeForSong(room, title, q),
          youtube_id: ytId,
          spotify_url: buildSpotifySearchUrl(title, artist),
          credit: `Music by ${artist} · via YouTube Music`,
          sourceProvider: 'ytmusic',
          rankScore: (isAtv ? 90 : 75) - out.length,
          durationSec,
          inDb: false,
        };

        const key = normalizeTextKey(song.title, song.artist);
        if (!seen.has(key) && passesCurationGate(song)) {
          seen.add(key);
          out.push(song);
        }
      }
    }
    return out.sort((a, b) => (b.rankScore ?? 0) - (a.rankScore ?? 0));
  } catch {
    return [];
  }
}

async function fetchYtMusicTrendingSongs(): Promise<{ songs: LiveBeatsSong[]; ok: boolean }> {
  if (simulateApiOutageForTest) return { songs: [], ok: false };
  try {
    const browseRes = await fetch('https://music.youtube.com/youtubei/v1/browse', {
      method: 'POST',
      headers: YTMUSIC_HEADERS,
      body: JSON.stringify({
        context: { client: YTMUSIC_WEB_CLIENT },
        browseId: 'FEmusic_charts',
      }),
      signal: AbortSignal.timeout(7000),
    });
    if (!browseRes.ok) return { songs: [], ok: false };
    const chartsJson = await browseRes.json();
    const chartsStr = JSON.stringify(chartsJson);
    const plIds = Array.from(
      new Set([...chartsStr.matchAll(/"browseId":"(VLPL[^"]+)"/g)].map((m) => m[1]))
    ).slice(0, 2);

    const songs: LiveBeatsSong[] = [];
    const seen = new Set<string>();

    for (const plBrowseId of plIds) {
      const pRes = await fetch('https://music.youtube.com/youtubei/v1/browse', {
        method: 'POST',
        headers: YTMUSIC_HEADERS,
        body: JSON.stringify({
          context: { client: YTMUSIC_WEB_CLIENT },
          browseId: plBrowseId,
        }),
        signal: AbortSignal.timeout(7000),
      });
      if (!pRes.ok) continue;
      const pJson = (await pRes.json()) as Record<string, unknown>;
      const pStr = JSON.stringify(pJson);
      // Extract playlist items cleanly via musicResponsiveListItemRenderer occurrences
      const renderers =
        pStr.match(/\{"musicResponsiveListItemRenderer":\{[\s\S]*?\}\}(?=,\{"musicResponsiveListItemRenderer"|\])/g) ??
        [];

      for (const chunk of renderers.slice(0, 40)) {
        try {
          const parsed = JSON.parse(chunk) as {
            musicResponsiveListItemRenderer?: Record<string, unknown>;
          };
          const item = parsed.musicResponsiveListItemRenderer;
          if (!item) continue;
          const cols = item.flexColumns as Array<Record<string, unknown>> | undefined;
          const rawTitle = extractRunsText(
            (cols?.[0]?.musicResponsiveListItemFlexColumnRenderer as { text?: unknown })?.text
          );
          if (BANNED_JUNK_REGEX.test(rawTitle)) continue;
          const title = stripGenreMetadata(rawTitle);
          const col1Runs =
            (
              cols?.[1]?.musicResponsiveListItemFlexColumnRenderer as {
                text?: { runs?: Array<{ text?: string }> };
              }
            )?.text?.runs ?? [];
          const rawArtist =
            col1Runs
              .map((r) => String(r?.text ?? '').trim())
              .filter((txt) => txt && txt !== '•' && !/^\d+:\d+$/.test(txt))[0] || '';
          if (BANNED_JUNK_REGEX.test(rawArtist)) continue;
          const artist = stripGenreMetadata(rawArtist);
          const vidMatch = /"videoId"\s*:\s*"([A-Za-z0-9_-]{11})"/.exec(chunk);
          const ytId = vidMatch?.[1] ?? '';
          const thumbs = (
            item.thumbnail as {
              musicThumbnailRenderer?: { thumbnail?: { thumbnails?: Array<{ url?: string }> } };
            }
          )?.musicThumbnailRenderer?.thumbnail?.thumbnails;
          const coverUrl = upscaleCoverUrl(thumbs?.[thumbs.length - 1]?.url || '', ytId);
          const room = classifyRoomForSong(title, artist);
          const candidate: LiveBeatsSong = {
            id: makeStableSongId('ytm', title, artist, ytId),
            title,
            artist,
            cover_url: coverUrl,
            room,
            vibe: classifyVibeForSong(room, title),
            youtube_id: ytId,
            spotify_url: buildSpotifySearchUrl(title, artist),
            credit: `Music by ${artist} · via YouTube Music Charts`,
            sourceProvider: 'ytmusic',
            rankScore: 95 - songs.length,
            inDb: true,
          };
          const key = normalizeTextKey(candidate.title, candidate.artist);
          if (!seen.has(key) && passesCurationGate(candidate)) {
            seen.add(key);
            songs.push(candidate);
          }
        } catch {
          // fallback below if chunk regex hits nested object
        }
      }
    }

    // Room-focused fallback if renderer regex matched fewer
    if (songs.length < 12) {
      const topicQueries: Array<{ q: string; room?: BeatsRoomKey }> = [
        { q: 'Top Billboard Hot 100 songs' },
        { q: 'Burna Boy Last Last City Boys', room: 'african-music' },
        { q: 'SZA Snooze Kill Bill Saturn', room: 'rnb' },
        { q: 'Kendrick Lamar Not Like Us Future Like That', room: 'rap' },
      ];
      const batches = await Promise.allSettled(
        topicQueries.map((entry) => searchSongsViaYtMusic(entry.q, 10, entry.room))
      );
      for (const b of batches) {
        if (b.status === 'fulfilled') {
          for (const s of b.value) {
            const key = normalizeTextKey(s.title, s.artist);
            if (!seen.has(key)) {
              seen.add(key);
              songs.push({ ...s, inDb: true });
            }
          }
        }
      }
    }

    return { songs, ok: songs.length > 0 };
  } catch {
    return { songs: [], ok: false };
  }
}

async function fetchDeezerTrendingSongs(): Promise<{ songs: LiveBeatsSong[]; ok: boolean }> {
  if (simulateApiOutageForTest) return { songs: [], ok: false };
  try {
    const res = await fetch('https://api.deezer.com/chart/0/tracks?limit=50', {
      headers: { Accept: 'application/json' },
      signal: AbortSignal.timeout(6500),
    });
    if (!res.ok) return { songs: [], ok: false };
    const json = (await res.json()) as {
      data?: Array<{
        id?: number;
        title?: string;
        title_short?: string;
        duration?: number;
        preview?: string;
        artist?: { name?: string };
        album?: { cover_xl?: string; cover_big?: string; cover_medium?: string; title?: string };
      }>;
    };
    const rows = Array.isArray(json.data) ? json.data : [];
    const songs: LiveBeatsSong[] = [];
    rows.forEach((item, idx) => {
      const rawTitle = String(item.title_short || item.title || '').trim();
      const rawArtist = String(item.artist?.name || '').trim();
      if (BANNED_JUNK_REGEX.test(rawTitle) || BANNED_JUNK_REGEX.test(rawArtist)) return;
      const title = stripGenreMetadata(rawTitle);
      const artist = stripGenreMetadata(rawArtist);
      const rawCover =
        item.album?.cover_xl || item.album?.cover_big || item.album?.cover_medium || '';
      const coverUrl = upscaleCoverUrl(rawCover);
      const previewUrl = sanitizeHttpOrLocalUrl(item.preview);
      const room = classifyRoomForSong(title, artist, item.album?.title || '');

      const candidate: LiveBeatsSong = {
        id: makeStableSongId('dz', title, artist, String(item.id || '')),
        title,
        artist,
        cover_url: coverUrl,
        room,
        vibe: classifyVibeForSong(room, title),
        preview_url: previewUrl || undefined,
        spotify_url: buildSpotifySearchUrl(title, artist),
        credit: `Music by ${artist} · Preview via Deezer`,
        sourceProvider: 'deezer',
        rankScore: 100 - idx,
        durationSec: Number(item.duration || 0) || undefined,
        inDb: true,
      };
      if (passesCurationGate(candidate)) {
        songs.push(candidate);
      }
    });
    return { songs, ok: songs.length > 0 };
  } catch {
    return { songs: [], ok: false };
  }
}

async function fetchItunesTrendingAndGenres(): Promise<{ songs: LiveBeatsSong[]; ok: boolean }> {
  if (simulateApiOutageForTest) return { songs: [], ok: false };
  try {
    // Only use clean official US Top Songs RSS (generic iTunes keyword searches pull DJ mixtapes & SEO spam)
    const urls = [
      { url: 'https://itunes.apple.com/us/rss/topsongs/limit=40/json', kind: 'rss', room: undefined as BeatsRoomKey | undefined },
    ];

    const settled = await Promise.allSettled(
      urls.map(async (entry) => {
        const res = await fetch(entry.url, {
          headers: { Accept: 'application/json' },
          signal: AbortSignal.timeout(6500),
        });
        if (!res.ok) return [] as LiveBeatsSong[];
        const json = (await res.json()) as Record<string, unknown>;
        const batch: LiveBeatsSong[] = [];

        if (entry.kind === 'rss') {
          const entries = (json?.feed as { entry?: Array<Record<string, unknown>> })?.entry ?? [];
          entries.forEach((it, idx) => {
            const rawTitle = String((it['im:name'] as { label?: string })?.label ?? '').trim();
            const rawArtist = String((it['im:artist'] as { label?: string })?.label ?? '').trim();
            if (BANNED_JUNK_REGEX.test(rawTitle) || BANNED_JUNK_REGEX.test(rawArtist)) return;
            const title = stripGenreMetadata(rawTitle);
            const artist = stripGenreMetadata(rawArtist);
            const imgs = it['im:image'] as Array<{ label?: string }> | undefined;
            const coverUrl = upscaleCoverUrl(imgs?.[imgs.length - 1]?.label || '');
            const links = it.link as Array<{ attributes?: { href?: string; type?: string } }> | undefined;
            const previewLink =
              links?.find((l) => l.attributes?.type?.includes('audio'))?.attributes?.href || '';
            const genreLabel = String(
              (it.category as { attributes?: { label?: string } })?.attributes?.label ?? ''
            );
            const room = classifyRoomForSong(title, artist, genreLabel);
            const song: LiveBeatsSong = {
              id: makeStableSongId('it', title, artist),
              title,
              artist,
              cover_url: coverUrl,
              room,
              vibe: classifyVibeForSong(room, title, genreLabel),
              preview_url: sanitizeHttpOrLocalUrl(previewLink) || undefined,
              spotify_url: buildSpotifySearchUrl(title, artist),
              credit: `Music by ${artist} · Preview via iTunes`,
              sourceProvider: 'itunes',
              rankScore: 94 - idx,
              inDb: true,
            };
            if (passesCurationGate(song)) batch.push(song);
          });
        } else {
          const results = (json.results as Array<Record<string, unknown>>) ?? [];
          results.forEach((it, idx) => {
            const title = String(it.trackName ?? '').trim();
            const artist = String(it.artistName ?? '').trim();
            const coverUrl = upscaleCoverUrl(
              String(it.artworkUrl100 ?? it.artworkUrl60 ?? '')
            );
            const previewUrl = sanitizeHttpOrLocalUrl(it.previewUrl);
            const genre = String(it.primaryGenreName ?? '');
            const country = String(it.country ?? '');
            const room = entry.room ?? classifyRoomForSong(title, artist, genre, country);
            const song: LiveBeatsSong = {
              id: makeStableSongId('it', title, artist, String(it.trackId ?? '')),
              title,
              artist,
              cover_url: coverUrl,
              room,
              vibe: classifyVibeForSong(room, title, genre),
              preview_url: previewUrl || undefined,
              spotify_url: buildSpotifySearchUrl(title, artist),
              credit: `Music by ${artist} · Preview via iTunes`,
              sourceProvider: 'itunes',
              rankScore: 84 - idx,
              durationSec: Math.round(Number(it.trackTimeMillis ?? 0) / 1000) || undefined,
              inDb: true,
            };
            if (passesCurationGate(song)) batch.push(song);
          });
        }
        return batch;
      })
    );

    const songs: LiveBeatsSong[] = [];
    let anyOk = false;
    for (const s of settled) {
      if (s.status === 'fulfilled' && s.value.length > 0) {
        anyOk = true;
        songs.push(...s.value);
      }
    }
    return { songs, ok: anyOk };
  } catch {
    return { songs: [], ok: false };
  }
}

async function fetchLastFmTrendingSongs(): Promise<{ songs: LiveBeatsSong[]; ok: boolean }> {
  if (simulateApiOutageForTest) return { songs: [], ok: false };
  const apiKey = process.env.LASTFM_API_KEY?.trim();
  if (!apiKey) {
    return { songs: [], ok: false };
  }
  try {
    const params = new URLSearchParams({
      method: 'chart.gettoptracks',
      api_key: apiKey,
      format: 'json',
      limit: '35',
    });
    const res = await fetch(`https://ws.audioscrobbler.com/2.0/?${params.toString()}`, {
      signal: AbortSignal.timeout(6000),
    });
    if (!res.ok) return { songs: [], ok: false };
    const json = (await res.json()) as {
      tracks?: {
        track?: Array<{
          name?: string;
          artist?: { name?: string };
          image?: Array<{ '#text'?: string; size?: string }>;
        }>;
      };
    };
    const items = json.tracks?.track ?? [];
    const songs: LiveBeatsSong[] = [];

    for (let i = 0; i < Math.min(20, items.length); i++) {
      const trk = items[i];
      const title = String(trk.name ?? '').trim();
      const artist = String(trk.artist?.name ?? '').trim();
      if (!title || !artist) continue;
      // Last.fm chart API lacks direct audio_url -> enrich via ytmusicapi so curation gate passes
      const ytMatches = await searchSongsViaYtMusic(`${artist} ${title}`, 1);
      const bestYt = ytMatches[0];
      if (!bestYt) continue;

      const room = classifyRoomForSong(title, artist);
      const lfmImg = trk.image?.[trk.image.length - 1]?.['#text'] || '';
      const cover = upscaleCoverUrl(
        lfmImg && !lfmImg.includes('2a96cbd8b46e442fc41c2b86b821562f') ? lfmImg : bestYt.cover_url,
        bestYt.youtube_id
      );

      const candidate: LiveBeatsSong = {
        id: makeStableSongId('lfm', title, artist),
        title,
        artist,
        cover_url: cover,
        room,
        vibe: classifyVibeForSong(room, title),
        youtube_id: bestYt.youtube_id,
        spotify_url: buildSpotifySearchUrl(title, artist),
        credit: `Music by ${artist} · Chart via Last.fm`,
        sourceProvider: 'lastfm',
        rankScore: 96 - i,
        inDb: true,
      };
      if (passesCurationGate(candidate)) {
        songs.push(candidate);
      }
    }
    return { songs, ok: songs.length > 0 };
  } catch {
    return { songs: [], ok: false };
  }
}

async function fetchAudiusTrendingSongs(): Promise<{ songs: LiveBeatsSong[]; ok: boolean }> {
  if (simulateApiOutageForTest) return { songs: [], ok: false };
  try {
    let host = 'https://api.audius.co';
    try {
      const hRes = await fetch('https://api.audius.co', { signal: AbortSignal.timeout(4000) });
      if (hRes.ok) {
        const hJson = (await hRes.json()) as { data?: string[] };
        const cand = hJson.data?.find((u) => typeof u === 'string' && u.startsWith('https://'));
        if (cand) host = cand.replace(/\/+$/, '');
      }
    } catch {
      // default host
    }

    const res = await fetch(
      `${host}/v1/tracks/trending?app_name=${AUDIUS_APP_NAME}&time=week&limit=40`,
      { headers: { Accept: 'application/json' }, signal: AbortSignal.timeout(6500) }
    );
    if (!res.ok) return { songs: [], ok: false };
    const json = (await res.json()) as { data?: Array<Record<string, unknown>> };
    const items = Array.isArray(json.data) ? json.data : [];

    const songs: LiveBeatsSong[] = [];
    items.forEach((it, idx) => {
      if (it.is_streamable === false) return;
      const rawId = String(it.id ?? '').trim();
      if (!AUDIUS_ID_REGEX.test(rawId)) return;
      const title = String(it.title ?? '').trim();
      const userObj = (it.user ?? {}) as { name?: unknown; handle?: unknown };
      const artist = String(userObj.name ?? userObj.handle ?? '').trim();
      const artwork = (it.artwork ?? {}) as Record<string, unknown>;
      const coverUrl = upscaleCoverUrl(
        String(artwork['480x480'] ?? artwork['1000x1000'] ?? '')
      );
      const genre = String(it.genre ?? '');
      const mood = String(it.mood ?? '');
      const room = classifyRoomForSong(title, artist, `${genre} ${mood}`);
      const streamPath = `/api/audius/stream/${encodeURIComponent(rawId)}`;
      const downloadAllowed = it.is_downloadable === true;

      const song: LiveBeatsSong = {
        id: `audius:${rawId}`,
        title,
        artist,
        cover_url: coverUrl,
        room,
        vibe: classifyVibeForSong(room, title, `${genre} ${mood}`),
        audio_url: streamPath,
        credit: `Music by ${artist} · via Audius`,
        sourceProvider: 'audius',
        rankScore: 88 - idx * 0.5,
        durationSec: Math.max(0, Math.floor(Number(it.duration ?? 0) || 0)) || undefined,
        isFreeLibraryPocket: true,
        downloadAllowed,
        downloadUrl: downloadAllowed ? `${streamPath}?download=1` : streamPath,
        inDb: true,
      };
      if (passesCurationGate(song)) {
        songs.push(song);
      }
    });
    return { songs, ok: songs.length > 0 };
  } catch {
    return { songs: [], ok: false };
  }
}

async function fetchJamendoTrendingPocket(): Promise<{ songs: LiveBeatsSong[]; ok: boolean }> {
  if (simulateApiOutageForTest) return { songs: [], ok: false };
  const clientId = process.env.JAMENDO_CLIENT_ID?.trim();
  if (!clientId) return { songs: [], ok: false };

  try {
    const params = new URLSearchParams({
      client_id: clientId,
      format: 'json',
      limit: '24',
      order: 'popularity_week',
      audioformat: 'mp32',
      imagesize: '500',
      include: 'licenses+musicinfo',
    });
    const res = await fetch(`https://api.jamendo.com/v3.0/tracks/?${params.toString()}`, {
      signal: AbortSignal.timeout(6500),
    });
    if (!res.ok) return { songs: [], ok: false };
    const json = (await res.json()) as { results?: Array<Record<string, unknown>> };
    const rows = Array.isArray(json.results) ? json.results : [];
    const songs: LiveBeatsSong[] = [];

    rows.forEach((it, idx) => {
      const id = String(it.id ?? '').trim();
      const title = String(it.name ?? '').trim();
      const artist = String(it.artist_name ?? '').trim();
      const audioUrl = sanitizeHttpOrLocalUrl(it.audio);
      const coverUrl = upscaleCoverUrl(String(it.album_image ?? it.image ?? ''));
      const downloadAllowed = it.audiodownload_allowed !== false;
      const downloadUrl = sanitizeHttpOrLocalUrl(it.audiodownload) || audioUrl;
      const tags = ((it.musicinfo as { tags?: { genres?: string[] } })?.tags?.genres ?? []).join(' ');
      const room = classifyRoomForSong(title, artist, tags);

      const song: LiveBeatsSong = {
        id,
        title,
        artist,
        cover_url: coverUrl,
        room,
        vibe: classifyVibeForSong(room, title, tags),
        audio_url: audioUrl,
        credit: `Music by ${artist} · via Jamendo`,
        sourceProvider: 'jamendo',
        rankScore: 86 - idx * 0.5,
        durationSec: Number(it.duration ?? 0) || undefined,
        isFreeLibraryPocket: true,
        downloadAllowed,
        downloadUrl,
        inDb: true,
      };
      if (passesCurationGate(song)) {
        songs.push(song);
      }
    });
    return { songs, ok: songs.length > 0 };
  } catch {
    return { songs: [], ok: false };
  }
}

const ytOembedValidityCache = new Map<string, boolean>();
const previewUrlLookupCache = new Map<string, string | null>();

function isValidYoutubeIdFormat(raw: unknown): raw is string {
  return typeof raw === 'string' && /^[A-Za-z0-9_-]{11}$/.test(raw.trim());
}

export async function isYoutubeVideoOembedValid(videoId: string): Promise<boolean> {
  if (!isValidYoutubeIdFormat(videoId)) return false;
  if (ytOembedValidityCache.has(videoId)) {
    return ytOembedValidityCache.get(videoId) === true;
  }
  try {
    const res = await fetch(
      `https://www.youtube.com/oembed?url=${encodeURIComponent(`https://www.youtube.com/watch?v=${videoId}`)}&format=json`,
      { signal: AbortSignal.timeout(3500) }
    );
    const ok = res.ok;
    ytOembedValidityCache.set(videoId, ok);
    return ok;
  } catch {
    return false;
  }
}

export async function fetchTrackPreviewUrl(
  title: string,
  artist: string
): Promise<string | undefined> {
  if (simulateApiOutageForTest) return undefined;
  const cleanTitle = stripGenreMetadata(title);
  const cleanArtist = stripGenreMetadata(artist);
  if (!cleanTitle || !cleanArtist) return undefined;

  const cacheKey = normalizeTextKey(cleanTitle, cleanArtist);
  if (previewUrlLookupCache.has(cacheKey)) {
    return previewUrlLookupCache.get(cacheKey) || undefined;
  }

  const term = `${cleanTitle} ${cleanArtist}`.slice(0, 120);

  try {
    const itRes = await fetch(
      `https://itunes.apple.com/search?term=${encodeURIComponent(term)}&entity=song&limit=4`,
      { headers: { Accept: 'application/json' }, signal: AbortSignal.timeout(2500) }
    );
    if (itRes.ok) {
      const itJson = (await itRes.json()) as {
        results?: Array<{ trackName?: string; artistName?: string; previewUrl?: string }>;
      };
      for (const item of itJson.results ?? []) {
        const preview = sanitizeHttpOrLocalUrl(item.previewUrl);
        if (!preview) continue;
        if (
          isYtMatchPlausible(
            cleanTitle,
            cleanArtist,
            String(item.trackName ?? ''),
            String(item.artistName ?? '')
          )
        ) {
          previewUrlLookupCache.set(cacheKey, preview);
          return preview;
        }
      }
    }
  } catch {
    // fallback to Deezer preview lookup
  }

  try {
    const dzRes = await fetch(
      `https://api.deezer.com/search?q=${encodeURIComponent(term)}&limit=4`,
      { headers: { Accept: 'application/json' }, signal: AbortSignal.timeout(2500) }
    );
    if (dzRes.ok) {
      const dzJson = (await dzRes.json()) as {
        data?: Array<{ title?: string; preview?: string; artist?: { name?: string } }>;
      };
      for (const item of dzJson.data ?? []) {
        const preview = sanitizeHttpOrLocalUrl(item.preview);
        if (!preview) continue;
        if (
          isYtMatchPlausible(
            cleanTitle,
            cleanArtist,
            String(item.title ?? ''),
            String(item.artist?.name ?? '')
          )
        ) {
          previewUrlLookupCache.set(cacheKey, preview);
          return preview;
        }
      }
    }
  } catch {
    // no preview available
  }

  previewUrlLookupCache.set(cacheKey, null);
  return undefined;
}

export function isYtMatchPlausible(
  expectedTitle: string,
  expectedArtist: string,
  candidateTitle: string,
  candidateArtist: string
): boolean {
  const cleanStr = (v: string) =>
    v
      .toLowerCase()
      .replace(/\([^)]*(feat|ft\.|with|official|remix|live|version)[^)]*\)/gi, ' ')
      .replace(/\s+(feat\.?|ft\.?)\s+.+$/i, '')
      .replace(/[^a-z0-9\s]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();

  const t1 = cleanStr(expectedTitle);
  const t2 = cleanStr(candidateTitle);
  const a1 = cleanStr(expectedArtist);
  const a2 = cleanStr(candidateArtist);
  if (!t1 || !t2 || !a1 || !a2) return false;

  const titleOk =
    t1 === t2 ||
    (t1.length >= 3 && t2.length >= 3 && (t1.includes(t2) || t2.includes(t1)));
  if (!titleOk) return false;

  const a1Tokens = a1.split(' ').filter((w) => w.length >= 2);
  const a2Tokens = a2.split(' ').filter((w) => w.length >= 2);
  return (
    a1 === a2 ||
    a1.includes(a2) ||
    a2.includes(a1) ||
    a1Tokens.some((w) => a2Tokens.includes(w))
  );
}

/**
 * Merges duplicates across Deezer/iTunes/YouTube/Audius/Last.fm, keeping highest resolution cover
 * and combining playable sources (audio_url, youtube_id, preview_url) per song.
 * Never reuses the same youtube_id across 2 distinct songs.
 */
function mergeAndRankLiveSongs(batches: LiveBeatsSong[][]): LiveBeatsSong[] {
  const byKey = new Map<string, LiveBeatsSong>();

  for (const list of batches) {
    for (const song of list) {
      if (!passesCurationGate(song)) continue;
      const key = normalizeTextKey(song.title, song.artist);
      const validYt =
        !song.isFreeLibraryPocket && isValidYoutubeIdFormat(song.youtube_id)
          ? song.youtube_id.trim()
          : undefined;
      const existing = byKey.get(key);
      if (!existing) {
        byKey.set(key, {
          ...song,
          youtube_id: validYt,
          inDb: true,
        });
      } else {
        byKey.set(key, {
          ...existing,
          cover_url: existing.cover_url || song.cover_url,
          audio_url: existing.audio_url || song.audio_url,
          preview_url: existing.preview_url || song.preview_url,
          youtube_id: existing.youtube_id || validYt,
          spotify_url: existing.spotify_url || song.spotify_url,
          credit: existing.credit || song.credit,
          rankScore: Math.max(existing.rankScore, song.rankScore) + 4,
          isFreeLibraryPocket: existing.isFreeLibraryPocket || song.isFreeLibraryPocket,
          downloadAllowed: existing.downloadAllowed || song.downloadAllowed,
          downloadUrl: existing.downloadUrl || song.downloadUrl,
          inDb: true,
        });
      }
    }
  }

  const ranked = Array.from(byKey.values()).sort((a, b) => b.rankScore - a.rankScore);
  const claimedYtIds = new Set<string>();
  const claimedMbids = new Set<string>();
  const deduped: LiveBeatsSong[] = [];

  for (const song of ranked) {
    let nextSong = song;
    if (nextSong.youtube_id) {
      if (claimedYtIds.has(nextSong.youtube_id)) {
        nextSong = { ...nextSong, youtube_id: undefined };
      } else {
        claimedYtIds.add(nextSong.youtube_id);
      }
    }
    if (isValidMbid(nextSong.mbid)) {
      if (claimedMbids.has(nextSong.mbid)) {
        // 1 song = 1 MBID, never duplicate
        continue;
      }
      claimedMbids.add(nextSong.mbid);
    }
    deduped.push(nextSong);
  }
  return deduped;
}

const catalogYtLookupMap = new Map<string, string>();

export function getCatalogLookupMap(): Map<string, string> {
  if (catalogYtLookupMap.size > 0) return catalogYtLookupMap;
  for (const list of Object.values(YOUTUBE_ROOMS_CATALOG)) {
    for (const item of list) {
      const yt = (item as { youtubeVideoId?: string; youtube_id?: string }).youtubeVideoId || (item as { youtubeVideoId?: string; youtube_id?: string }).youtube_id;
      if (isValidYoutubeIdFormat(yt)) {
        const k = normalizeTextKey(item.title, item.artist);
        catalogYtLookupMap.set(k, yt.trim());
      }
    }
  }
  for (const song of buildCuratedFallbackLiveSongs()) {
    if (isValidYoutubeIdFormat(song.youtube_id)) {
      const k = normalizeTextKey(song.title, song.artist);
      if (!catalogYtLookupMap.has(k)) {
        catalogYtLookupMap.set(k, song.youtube_id.trim());
      }
    }
  }
  return catalogYtLookupMap;
}

export function findCuratedCatalogYoutubeId(title: string, artist: string): string | undefined {
  if (!title || !artist) return undefined;
  const map = getCatalogLookupMap();
  const exact = map.get(normalizeTextKey(title, artist));
  if (exact) return exact;
  const normT = title.toLowerCase().replace(/[^a-z0-9]/g, '');
  const normA = artist.toLowerCase().replace(/[^a-z0-9]/g, '');
  if (!normT || !normA) return undefined;
  for (const [k, yt] of map.entries()) {
    const [cA, cT] = k.split('::');
    if (cT && cA && (cT === normT || cT.includes(normT) || normT.includes(cT))) {
      if (cA === normA || cA.includes(normA) || normA.includes(cA)) {
        return yt;
      }
    }
  }
  return undefined;
}

/**
 * Enriches trending and room tracks that lack youtube_id by querying the curated 800-track
 * catalog and ytmusicapi with "title + artist".
 * Uses REAL verified results; never invents or reuses a youtube_id across 2 distinct songs.
 */
export async function enrichAllLiveSongsWithYouTube(songs: LiveBeatsSong[]): Promise<void> {
  if (simulateApiOutageForTest) return;

  const claimedYtIds = new Set<string>();
  for (const s of songs) {
    if (isValidYoutubeIdFormat(s.youtube_id)) {
      if (claimedYtIds.has(s.youtube_id)) {
        s.youtube_id = undefined;
      } else {
        claimedYtIds.add(s.youtube_id);
      }
    } else {
      s.youtube_id = undefined;
    }
  }

  // Phase 1: Fast in-memory catalog resolution (0 latency, 800+ tracks)
  for (const song of songs) {
    if (song.isFreeLibraryPocket) continue;
    if (!song.youtube_id) {
      const catYt = findCuratedCatalogYoutubeId(song.title, song.artist);
      if (catYt && !claimedYtIds.has(catYt)) {
        claimedYtIds.add(catYt);
        song.youtube_id = catYt;
        song.credit = `Music by ${song.artist} · Curated ANIBEATS + YouTube`;
      }
    }
    if (song.youtube_id) {
      song.cover_url = `https://i.ytimg.com/vi/${encodeURIComponent(song.youtube_id)}/hqdefault.jpg`;
    }
  }

  // Phase 2: Live ytmusicapi search for remaining songs (including cleaned title fallback)
  const targets = songs.filter((s) => !s.isFreeLibraryPocket && !s.youtube_id);

  const concurrency = 6;
  for (let i = 0; i < targets.length; i += concurrency) {
    const slice = targets.slice(i, i + concurrency);
    await Promise.allSettled(
      slice.map(async (song) => {
        const cleanedTitle = song.title
          .replace(/\([^)]*\)/g, ' ')
          .replace(/\[[^\]]*\]/g, ' ')
          .replace(/\s+/g, ' ')
          .trim();

        const primaryHits = await searchSongsViaYtMusic(`${song.title} ${song.artist}`, 4, song.room);
        const fallbackHits =
          cleanedTitle && cleanedTitle.toLowerCase() !== song.title.toLowerCase()
            ? await searchSongsViaYtMusic(`${cleanedTitle} ${song.artist}`, 4, song.room)
            : [];
        const combinedHits = [...primaryHits, ...fallbackHits].sort(
          (a, b) => (b.rankScore ?? 0) - (a.rankScore ?? 0)
        );

        const validMatches: string[] = [];
        let ytDur: number | undefined;

        for (const h of combinedHits) {
          if (!isValidYoutubeIdFormat(h.youtube_id)) continue;
          if (!isYtMatchPlausible(song.title, song.artist, h.title, h.artist)) continue;
          if (validMatches.includes(h.youtube_id)) continue;
          if (validMatches.length === 0 && claimedYtIds.has(h.youtube_id)) continue;
          const ok = await isYoutubeVideoOembedValid(h.youtube_id);
          if (!ok) continue;
          validMatches.push(h.youtube_id);
          if (!ytDur && h.durationSec && h.durationSec > 30) {
            ytDur = h.durationSec;
          }
          if (validMatches.length >= 3) break;
        }

        if (validMatches.length === 0) {
          song.youtube_id = undefined;
          return;
        }
        claimedYtIds.add(validMatches[0]);
        song.youtube_id = validMatches[0];
        song.youtube_id_alts = validMatches.slice(1);
        song.cover_url = `https://i.ytimg.com/vi/${encodeURIComponent(validMatches[0])}/hqdefault.jpg`;
        if (ytDur && (!song.durationSec || song.durationSec <= 35)) {
          song.durationSec = ytDur;
        }
        song.credit = `Music by ${song.artist} · ${song.sourceProvider.toUpperCase()} + YouTube Music`;
      })
    );
  }

  // Phase 3: Populate missing Source 3 (preview_url) backup for tracks that lack one
  const needPreview = songs.filter((s) => !s.isFreeLibraryPocket && !s.preview_url && s.youtube_id);
  const previewConcurrency = 10;
  for (let i = 0; i < needPreview.length; i += previewConcurrency) {
    const slice = needPreview.slice(i, i + previewConcurrency);
    await Promise.allSettled(
      slice.map(async (song) => {
        const preview = await fetchTrackPreviewUrl(song.title, song.artist);
        if (preview) {
          song.preview_url = preview;
        }
      })
    );
  }
}

export async function resolveLiveSongYouTubeId(
  title: string,
  artist: string,
  room?: BeatsRoomKey,
  excludeIds: string[] = []
): Promise<{
  youtube_id?: string;
  youtube_id_alts?: string[];
  preview_url?: string;
  title: string;
  artist: string;
}> {
  const excluded = new Set(excludeIds.map((id) => id.trim()).filter(isValidYoutubeIdFormat));

  // Query ytmusicapi + Source 3 preview in parallel so alternate sources are ready immediately
  const [hits, previewUrl] = await Promise.all([
    searchSongsViaYtMusic(`${title} ${artist}`, 6, room),
    fetchTrackPreviewUrl(title, artist),
  ]);

  const validCandidates: string[] = [];
  for (const h of hits) {
    if (!isValidYoutubeIdFormat(h.youtube_id)) continue;
    if (excluded.has(h.youtube_id)) continue;
    if (!isYtMatchPlausible(title, artist, h.title, h.artist)) continue;
    const ok = await isYoutubeVideoOembedValid(h.youtube_id);
    if (ok && !validCandidates.includes(h.youtube_id)) {
      validCandidates.push(h.youtube_id);
      if (validCandidates.length >= 3) break;
    }
  }

  const cat = findCuratedCatalogYoutubeId(title, artist);
  if (cat && isValidYoutubeIdFormat(cat) && !excluded.has(cat) && !validCandidates.includes(cat)) {
    const ok = await isYoutubeVideoOembedValid(cat);
    if (ok) {
      validCandidates.push(cat);
    }
  }

  return {
    youtube_id: validCandidates[0],
    youtube_id_alts: validCandidates.slice(1),
    preview_url: previewUrl,
    title,
    artist,
  };
}

async function loadDiskCache(): Promise<LiveCacheDiskPayload> {
  if (liveCacheState) return liveCacheState;
  try {
    const raw = await fs.readFile(getLiveCacheFile(), 'utf-8');
    const parsed = JSON.parse(raw) as Partial<LiveCacheDiskPayload>;
    const base = createEmptyCachePayload();
    liveCacheState = {
      ...base,
      ...parsed,
      trendingSongs: Array.isArray(parsed.trendingSongs) ? parsed.trendingSongs : [],
      roomSongs: parsed.roomSongs
        ? { ...emptyRoomBuckets(), ...parsed.roomSongs }
        : emptyRoomBuckets(),
      freeLibraryPocket: Array.isArray(parsed.freeLibraryPocket) ? parsed.freeLibraryPocket : [],
      userSavedSongs: Array.isArray(parsed.userSavedSongs) ? parsed.userSavedSongs : [],
      sourcesActive: Array.isArray(parsed.sourcesActive) ? parsed.sourcesActive : [],
    };
    return liveCacheState;
  } catch {
    // fresh disk payload
  }
  liveCacheState = createEmptyCachePayload();
  return liveCacheState;
}

async function persistDiskCache(next: LiveCacheDiskPayload): Promise<void> {
  liveCacheState = next;
  invalidateEndpointCache();
  diskWriteQueue = diskWriteQueue
    .then(async () => {
      const file = getLiveCacheFile();
      await fs.mkdir(path.dirname(file), { recursive: true });
      await fs.writeFile(file, JSON.stringify(next, null, 2), 'utf-8');
    })
    .catch(() => {});
  await diskWriteQueue;
}

function buildCuratedFallbackLiveSongs(): LiveBeatsSong[] {
  const queue = buildBeatsSonicQueue();
  const out: LiveBeatsSong[] = [];
  const seen = new Set<string>();

  for (const t of queue) {
    const yt = t.youtubeVideoId;
    const mp3 = sanitizeHttpOrLocalUrl(t.mp3Url);
    const preview = sanitizeHttpOrLocalUrl(t.previewUrl);
    if (!mp3 && !preview && !yt) continue;
    const rk = (t.roomKey as BeatsRoomKey) || 'elsewhere';
    const cover = yt
      ? `https://i.ytimg.com/vi/${encodeURIComponent(yt)}/hqdefault.jpg`
      : t.artworkUrl || DEFAULT_ROOM_COVER_URL_MAP[rk];
    const cleanTitle = stripGenreMetadata(t.title);
    const cleanArtist = stripGenreMetadata(t.artist);
    const candidate: LiveBeatsSong = {
      id: t.id,
      title: cleanTitle,
      artist: cleanArtist,
      cover_url: cover,
      room: rk,
      vibe: classifyVibeForSong(rk, cleanTitle, t.collection),
      audio_url: mp3 || undefined,
      preview_url: !yt && !mp3 ? preview || undefined : undefined,
      youtube_id: yt || undefined,
      credit: `Music by ${cleanArtist} · Curated ANIBEATS`,
      sourceProvider: 'curated',
      rankScore: 40,
      durationSec: t.durationMs ? Math.round(t.durationMs / 1000) : undefined,
      inDb: true,
    };
    const k = normalizeTextKey(candidate.title, candidate.artist);
    if (!seen.has(k) && (candidate.youtube_id || candidate.audio_url) && passesCurationGate(candidate)) {
      seen.add(k);
      out.push(candidate);
    }
  }
  return out;
}

const LIVE_CACHE_VERSION = 4;

function buildCatalogRoomSongs(room: BeatsRoomKey, limit = 30): LiveBeatsSong[] {
  const list = YOUTUBE_ROOMS_CATALOG[room] ?? [];
  return list.slice(0, limit).map((item, idx) => {
    const cleanTitle = stripGenreMetadata(item.title);
    const cleanArtist = stripGenreMetadata(item.artist);
    return {
      id: item.id,
      title: cleanTitle,
      artist: cleanArtist,
      cover_url: `https://i.ytimg.com/vi/${encodeURIComponent(item.youtubeVideoId)}/hqdefault.jpg`,
      room,
      vibe: item.vibe,
      youtube_id: item.youtubeVideoId,
      credit: `Music by ${cleanArtist} · via YouTube Music`,
      sourceProvider: 'ytmusic' as const,
      rankScore: 60 - idx * 0.5,
      inDb: true,
    };
  });
}

function buildRoomCoversByRoom(cache: LiveCacheDiskPayload): Partial<Record<BeatsRoomKey, string[]>> {
  const rooms = Object.keys(DEFAULT_ROOM_COVER_URL_MAP) as BeatsRoomKey[];
  const out: Partial<Record<BeatsRoomKey, string[]>> = {};

  for (const room of rooms) {
    const urls: string[] = [];
    const seen = new Set<string>();
    const pushUrl = (u?: string) => {
      const cleaned = sanitizeHttpOrLocalUrl(u);
      if (!cleaned || seen.has(cleaned)) return;
      seen.add(cleaned);
      urls.push(cleaned);
    };

    for (const s of cache.roomSongs[room] ?? []) {
      if (!s.youtube_id && !s.audio_url) continue;
      const ytCover = s.youtube_id
        ? `https://i.ytimg.com/vi/${encodeURIComponent(s.youtube_id)}/hqdefault.jpg`
        : s.cover_url;
      pushUrl(ytCover);
      if (urls.length >= 4) break;
    }

    if (urls.length < 4) {
      for (const s of YOUTUBE_ROOMS_CATALOG[room] ?? []) {
        pushUrl(`https://i.ytimg.com/vi/${encodeURIComponent(s.youtubeVideoId)}/hqdefault.jpg`);
        if (urls.length >= 4) break;
      }
    }

    while (urls.length > 0 && urls.length < 4) {
      urls.push(urls[0]);
    }
    out[room] = urls.slice(0, 4);
  }
  return out;
}

export async function runLiveTrendingRefresh(force = false): Promise<LiveCacheDiskPayload> {
  const current = await loadDiskCache();
  const isFresh =
    current.version === LIVE_CACHE_VERSION &&
    current.updatedAtMs > 0 &&
    current.trendingSongs.length > 0 &&
    Date.now() - current.updatedAtMs < SIX_HOURS_MS;

  if (!force && isFresh) {
    return current;
  }

  if (refreshInFlight) {
    return refreshInFlight;
  }

  refreshInFlight = (async () => {
    try {
      const [deezerRes, itunesRes, audiusRes, ytRes, lastfmRes, jamendoRes] =
        await Promise.allSettled([
          fetchDeezerTrendingSongs(),
          fetchItunesTrendingAndGenres(),
          fetchAudiusTrendingSongs(),
          fetchYtMusicTrendingSongs(),
          fetchLastFmTrendingSongs(),
          fetchJamendoTrendingPocket(),
        ]);

      const deezer =
        deezerRes.status === 'fulfilled' ? deezerRes.value : { songs: [], ok: false };
      const itunes =
        itunesRes.status === 'fulfilled' ? itunesRes.value : { songs: [], ok: false };
      const audius =
        audiusRes.status === 'fulfilled' ? audiusRes.value : { songs: [], ok: false };
      const yt = ytRes.status === 'fulfilled' ? ytRes.value : { songs: [], ok: false };
      const lastfm =
        lastfmRes.status === 'fulfilled' ? lastfmRes.value : { songs: [], ok: false };
      const jamendo =
        jamendoRes.status === 'fulfilled' ? jamendoRes.value : { songs: [], ok: false };

      const sourcesActive: string[] = [];
      if (deezer.ok) sourcesActive.push('Deezer Chart');
      if (itunes.ok) sourcesActive.push('iTunes');
      if (audius.ok) sourcesActive.push('Audius Trending');
      if (yt.ok) sourcesActive.push('YouTube Music');
      if (lastfm.ok) sourcesActive.push('Last.fm');
      if (jamendo.ok) sourcesActive.push('Jamendo');

      const merged = mergeAndRankLiveSongs([
        deezer.songs,
        yt.songs,
        itunes.songs,
        lastfm.songs,
        audius.songs,
        jamendo.songs,
      ]);

      // If all upstream APIs failed (or outage simulated), preserve previous disk cache!
      if (merged.length === 0) {
        if (current.trendingSongs.length > 0) {
          return current;
        }
        const curatedFallback = buildCuratedFallbackLiveSongs();
        const buckets = emptyRoomBuckets();
        for (const s of curatedFallback) {
          if (buckets[s.room].length < 20) buckets[s.room].push(s);
        }
        const fallbackPayload: LiveCacheDiskPayload = {
          ...current,
          updatedAt: new Date().toISOString(),
          updatedAtMs: Date.now(),
          sourcesActive: ['Cached Catalog'],
          trendingSongs: curatedFallback.slice(0, 80),
          roomSongs: buckets,
        };
        await persistDiskCache(fallbackPayload);
        return fallbackPayload;
      }

      // Enrich top trending + all room songs with YouTube Music videoIds so ANIBEATS Play works full-song
      await enrichAllLiveSongsWithYouTube(merged);

      // Attach ListenBrainz weekly listens, similar artists & verified MusicBrainz IDs (1 song = 1 MBID)
      const lbAnnotated = await applyListenBrainzMetadataToSongs(merged);
      await resolveUnmatchedSongsMbids(lbAnnotated.slice(0, 40), 12);
      const finalAnnotated = await applyListenBrainzMetadataToSongs(lbAnnotated);

      // STRICT FULL-SONG FILTER: Drop preview-only or Spotify-only tracks from Trending & Rooms
      // Keep preview_url intact on full-song tracks as Source 3 emergency backup
      const fullPlayableNonPocket = finalAnnotated
        .filter((s) => !s.isFreeLibraryPocket && Boolean(s.youtube_id || s.audio_url) && passesCurationGate(s))
        .map((s) => ({
          ...s,
          title: stripGenreMetadata(s.title),
          artist: stripGenreMetadata(s.artist),
          cover_url: s.youtube_id
            ? `https://i.ytimg.com/vi/${encodeURIComponent(s.youtube_id)}/hqdefault.jpg`
            : s.cover_url,
          preview_url: sanitizeHttpOrLocalUrl(s.preview_url) || undefined,
        }));

      const curatedPool = buildCuratedFallbackLiveSongs();
      const seenTrendKeys = new Set(
        fullPlayableNonPocket.map((s) => normalizeTextKey(s.title, s.artist))
      );
      const trendingSongs: LiveBeatsSong[] = [...fullPlayableNonPocket.slice(0, 80)];
      if (trendingSongs.length < 40) {
        for (const c of curatedPool) {
          if (trendingSongs.length >= 60) break;
          const k = normalizeTextKey(c.title, c.artist);
          if (!seenTrendKeys.has(k)) {
            seenTrendKeys.add(k);
            trendingSongs.push(c);
          }
        }
      }

      // Build per-room live lists strictly from full-song playable tracks (supplemented from YOUTUBE_ROOMS_CATALOG)
      const roomSongs = emptyRoomBuckets();
      const africanFlagship = (
        await applyListenBrainzMetadataToSongs(buildCatalogRoomSongs('african-music', 6))
      ).map((s, idx) => ({ ...s, rankScore: 130 - idx }));
      await enrichAllLiveSongsWithYouTube(africanFlagship);
      roomSongs['african-music'].push(...africanFlagship);
      const africanKeys = new Set(
        africanFlagship.map((s) => normalizeTextKey(s.title, s.artist))
      );

      for (const s of fullPlayableNonPocket) {
        if (s.room === 'african-music' && africanKeys.has(normalizeTextKey(s.title, s.artist))) {
          continue;
        }
        if (roomSongs[s.room].length < 40) {
          roomSongs[s.room].push(s);
        }
      }
      for (const roomKey of Object.keys(roomSongs) as BeatsRoomKey[]) {
        if (roomSongs[roomKey].length < 24) {
          const existingKeys = new Set(
            roomSongs[roomKey].map((s) => normalizeTextKey(s.title, s.artist))
          );
          const catalogExtras = [
            ...curatedPool.filter((c) => c.room === roomKey),
            ...buildCatalogRoomSongs(roomKey, 30),
          ];
          for (const extra of catalogExtras) {
            if (roomSongs[roomKey].length >= 30) break;
            const k = normalizeTextKey(extra.title, extra.artist);
            if (!existingKeys.has(k)) {
              existingKeys.add(k);
              roomSongs[roomKey].push({
                ...extra,
                preview_url: sanitizeHttpOrLocalUrl(extra.preview_url) || undefined,
              });
            }
          }
        }
      }

      // Make sure Free Library pocket stays MP3-only (no YouTube button)
      const freeLibraryPocket = finalAnnotated
        .filter((s) => s.isFreeLibraryPocket && Boolean(s.audio_url))
        .slice(0, 60);

      const nextPayload: LiveCacheDiskPayload = {
        version: LIVE_CACHE_VERSION,
        updatedAt: new Date().toISOString(),
        updatedAtMs: Date.now(),
        sourcesActive,
        trendingSongs,
        roomSongs,
        freeLibraryPocket,
        userSavedSongs: current.userSavedSongs ?? [],
      };

      await persistDiskCache(nextPayload);
      return nextPayload;
    } finally {
      refreshInFlight = null;
    }
  })();

  return refreshInFlight;
}

export function startLiveTrendingScheduler(): void {
  // Warm in background shortly after server start (only fetches if missing or >6h stale)
  setTimeout(() => {
    void runLiveTrendingRefresh(false).catch(() => {});
  }, 500);

  // Refresh every 6 hours, NOT per user
  setInterval(() => {
    void runLiveTrendingRefresh(true).catch(() => {});
  }, SIX_HOURS_MS);
}

function buildInstantBootFallbackPayload(current: LiveCacheDiskPayload): LiveCacheDiskPayload {
  const curated = buildCuratedFallbackLiveSongs();
  const buckets = emptyRoomBuckets();
  for (const roomKey of Object.keys(buckets) as BeatsRoomKey[]) {
    buckets[roomKey] = buildCatalogRoomSongs(roomKey, 30);
    for (const c of curated) {
      if (c.room === roomKey && buckets[roomKey].length < 36) {
        buckets[roomKey].push(c);
      }
    }
  }
  return {
    ...current,
    version: LIVE_CACHE_VERSION,
    updatedAt: current.updatedAt || new Date().toISOString(),
    updatedAtMs: current.updatedAtMs || Date.now(),
    sourcesActive: current.sourcesActive.length > 0 ? current.sourcesActive : ['YouTube Music', 'Curated Catalog'],
    trendingSongs: curated.slice(0, 60),
    roomSongs: buckets,
  };
}

const TRENDING_REDIS_ROOM_ALIAS: Record<BeatsRoomKey, string> = {
  rap: 'rap',
  rnb: 'rnb',
  'african-music': 'african',
  'classical-piano': 'classical',
  lofi: 'lofi',
  'study-music': 'study',
  elsewhere: 'elsewhere',
  'on-the-radar': 'on-the-radar',
};

export function getTrendingRedisKey(
  scope: 'all' | BeatsRoomKey,
  page = 1,
  limit = 20
): string {
  const baseName = scope === 'all' ? 'all' : TRENDING_REDIS_ROOM_ALIAS[scope] ?? scope;
  const parts = [`trending:${baseName}`];
  if (page > 1) parts.push(`p${page}`);
  if (limit !== 20) parts.push(`l${limit}`);
  return parts.join(':');
}

export async function getLiveTrendingPage(opts: {
  page: number;
  limit: number;
}): Promise<LiveTrendingPageResponse> {
  const page = Math.max(1, Math.floor(opts.page || 1));
  const limit = Math.min(40, Math.max(1, Math.floor(opts.limit || 20)));
  const cacheKey = `trending:${page}:${limit}`;
  const redisKey = getTrendingRedisKey('all', page, limit);

  // 1. Check Redis FIRST (if cached HIT, return instantly; if Redis fails/times out, ignore cleanly)
  const redisCached = await trendingRedisGet<LiveTrendingPageResponse>(redisKey);
  if (redisCached && Array.isArray(redisCached.songs) && redisCached.songs.length > 0) {
    endpointCache.set(cacheKey, { expiresAt: Date.now() + ONE_HOUR_MS, value: redisCached });
    return redisCached;
  }

  // 2. Cache MISS: Check in-memory / local cache or fetch Trending from sources, then save to Redis (TTL 86400)
  const cached = endpointCache.get(cacheKey) as EndpointCacheEntry<LiveTrendingPageResponse> | undefined;
  if (cached && cached.expiresAt > Date.now()) {
    await trendingRedisSet(redisKey, cached.value, TRENDING_REDIS_TTL_SECONDS);
    return cached.value;
  }

  let cache = await loadDiskCache();
  if (cache.trendingSongs.length === 0 || cache.version !== LIVE_CACHE_VERSION) {
    // Never block the user waiting on upstream charts — serve curated/catalog snapshot immediately and refresh in background
    void runLiveTrendingRefresh(cache.version !== LIVE_CACHE_VERSION).catch(() => {});
    if (cache.trendingSongs.length === 0) {
      cache = buildInstantBootFallbackPayload(cache);
    }
  } else if (Date.now() - (cache.updatedAtMs || 0) > SIX_HOURS_MS) {
    void runLiveTrendingRefresh(true).catch(() => {});
  }

  const rawAllSongs =
    cache.trendingSongs.length > 0 ? cache.trendingSongs : buildCuratedFallbackLiveSongs();
  const annotated = await applyListenBrainzMetadataToSongs(rawAllSongs);

  // Instant fallback check + enforce full-song playable filter
  const allSongs: LiveBeatsSong[] = [];
  for (const s of annotated) {
    if (!s.isFreeLibraryPocket && !s.youtube_id) {
      const match = findCuratedCatalogYoutubeId(s.title, s.artist);
      if (match) s.youtube_id = match;
    }
    if (!s.isFreeLibraryPocket && !s.youtube_id && !s.audio_url) {
      continue;
    }
    allSongs.push({
      ...s,
      preview_url: sanitizeHttpOrLocalUrl(s.preview_url) || undefined,
    });
  }

  const total = allSongs.length;
  const totalPages = Math.max(1, Math.ceil(total / limit));
  const clampedPage = Math.min(page, totalPages);
  const offset = (clampedPage - 1) * limit;

  const response: LiveTrendingPageResponse = {
    songs: allSongs.slice(offset, offset + limit),
    page: clampedPage,
    limit,
    total,
    totalPages,
    updatedAt: cache.updatedAt || new Date().toISOString(),
    updatedAgoLabel: formatUpdatedAgoLabel(cache.updatedAtMs),
    sourcesActive: cache.sourcesActive,
    staleFromCache: simulateApiOutageForTest || cache.sourcesActive.length === 0,
    roomCoversByRoom: buildRoomCoversByRoom(cache),
  };

  endpointCache.set(cacheKey, { expiresAt: Date.now() + ONE_HOUR_MS, value: response });
  if (response.songs.length > 0) {
    await trendingRedisSet(redisKey, response, TRENDING_REDIS_TTL_SECONDS);
  }
  return response;
}

export async function getLiveRoomSongsPage(opts: {
  room: BeatsRoomKey;
  page: number;
  limit: number;
}): Promise<LiveRoomSongsResponse> {
  const page = Math.max(1, Math.floor(opts.page || 1));
  const limit = Math.min(40, Math.max(1, Math.floor(opts.limit || 20)));
  const cacheKey = `room:${opts.room}:${page}:${limit}`;
  const redisKey = getTrendingRedisKey(opts.room, page, limit);

  // 1. Check Redis FIRST (e.g. trending:rap, trending:rnb, trending:african, trending:lofi)
  const redisCached = await trendingRedisGet<LiveRoomSongsResponse>(redisKey);
  if (redisCached && Array.isArray(redisCached.songs) && redisCached.songs.length > 0) {
    endpointCache.set(cacheKey, { expiresAt: Date.now() + ONE_HOUR_MS, value: redisCached });
    return redisCached;
  }

  // 2. Cache MISS: Serve / fetch Trending for this room normally, then save to Redis (TTL 86400)
  const cached = endpointCache.get(cacheKey) as EndpointCacheEntry<LiveRoomSongsResponse> | undefined;
  if (cached && cached.expiresAt > Date.now()) {
    await trendingRedisSet(redisKey, cached.value, TRENDING_REDIS_TTL_SECONDS);
    return cached.value;
  }

  let cache = await loadDiskCache();
  if (cache.trendingSongs.length === 0 || cache.version !== LIVE_CACHE_VERSION) {
    void runLiveTrendingRefresh(cache.version !== LIVE_CACHE_VERSION).catch(() => {});
    if (cache.trendingSongs.length === 0) {
      cache = buildInstantBootFallbackPayload(cache);
    }
  } else if (Date.now() - (cache.updatedAtMs || 0) > SIX_HOURS_MS) {
    void runLiveTrendingRefresh(true).catch(() => {});
  }

  const liveList = cache.roomSongs[opts.room] ?? [];
  const savedForRoom = (cache.userSavedSongs ?? []).filter((s) => s.room === opts.room);
  const combinedRaw = await applyListenBrainzMetadataToSongs(
    mergeAndRankLiveSongs([liveList, savedForRoom])
  );

  // Instant fallback check + enforce full-song playable filter (keep preview_url as Source 3 backup)
  const combined: LiveBeatsSong[] = [];
  for (const s of combinedRaw) {
    if (!s.isFreeLibraryPocket && !s.youtube_id) {
      const match = findCuratedCatalogYoutubeId(s.title, s.artist);
      if (match) s.youtube_id = match;
    }
    if (!s.isFreeLibraryPocket && !s.youtube_id && !s.audio_url) {
      continue;
    }
    combined.push({
      ...s,
      preview_url: sanitizeHttpOrLocalUrl(s.preview_url) || undefined,
    });
  }

  const total = combined.length;
  const totalPages = Math.max(1, Math.ceil(total / limit));
  const clampedPage = Math.min(page, totalPages);
  const offset = (clampedPage - 1) * limit;

  const response: LiveRoomSongsResponse = {
    room: opts.room,
    songs: combined.slice(offset, offset + limit),
    page: clampedPage,
    limit,
    total,
    totalPages,
    updatedAt: cache.updatedAt || new Date().toISOString(),
  };

  endpointCache.set(cacheKey, { expiresAt: Date.now() + ONE_HOUR_MS, value: response });
  if (response.songs.length > 0) {
    await trendingRedisSet(redisKey, response, TRENDING_REDIS_TTL_SECONDS);
  }
  return response;
}

export async function getLiveFreeLibraryPocketSongs(): Promise<{
  songs: LiveBeatsSong[];
  updatedAt: string;
}> {
  const cacheKey = 'free-library-pocket';
  const cached = endpointCache.get(cacheKey) as
    | EndpointCacheEntry<{ songs: LiveBeatsSong[]; updatedAt: string }>
    | undefined;
  if (cached && cached.expiresAt > Date.now()) {
    return cached.value;
  }

  let cache = await loadDiskCache();
  if (cache.freeLibraryPocket.length === 0) {
    cache = await runLiveTrendingRefresh(false);
  }

  const pocket = (cache.freeLibraryPocket ?? []).filter(
    (s) => Boolean(s.audio_url) && !s.youtube_id
  );
  const payload = {
    songs: pocket,
    updatedAt: cache.updatedAt || new Date().toISOString(),
  };
  endpointCache.set(cacheKey, { expiresAt: Date.now() + ONE_HOUR_MS, value: payload });
  return payload;
}

/**
 * Builds the searchable DB across live trending, saved user songs, curated shelves, and 8 YouTube catalogs.
 */
async function buildSearchableDbIndex(): Promise<LiveBeatsSong[]> {
  const cache = await loadDiskCache();
  const batches: LiveBeatsSong[][] = [
    cache.trendingSongs ?? [],
    cache.userSavedSongs ?? [],
    ...Object.values(cache.roomSongs ?? {}),
    buildCuratedFallbackLiveSongs(),
  ];

  // Include 8 YouTube room catalogs so server-side DB search covers 800+ room songs instantly
  const ytCatalogBatch: LiveBeatsSong[] = [];
  for (const [roomKey, list] of Object.entries(YOUTUBE_ROOMS_CATALOG)) {
    const rk = roomKey as BeatsRoomKey;
    for (const song of list) {
      ytCatalogBatch.push({
        id: song.id,
        title: song.title,
        artist: song.artist,
        cover_url: `https://i.ytimg.com/vi/${encodeURIComponent(song.youtubeVideoId)}/hqdefault.jpg`,
        room: rk,
        vibe: song.vibe,
        youtube_id: song.youtubeVideoId,
        spotify_url: buildSpotifySearchUrl(song.title, song.artist),
        credit: `Music by ${song.artist} · via YouTube Music`,
        sourceProvider: 'ytmusic',
        rankScore: 30,
        inDb: true,
      });
    }
  }
  batches.push(ytCatalogBatch);

  return mergeAndRankLiveSongs(batches);
}

function scoreSearchMatch(song: LiveBeatsSong, qLower: string): number {
  const title = song.title.toLowerCase();
  const artist = song.artist.toLowerCase();
  const room = song.room.toLowerCase();

  if (artist === qLower || title === qLower) return 140;
  if (artist.startsWith(qLower) || title.startsWith(qLower)) return 110;
  if (title.includes(qLower) || artist.includes(qLower)) return 85;
  if (room.includes(qLower)) return 65;

  const tokens = qLower.split(/\s+/).filter((t) => t.length >= 2);
  if (tokens.length === 0) return 0;
  const hay = `${title} ${artist} ${room}`;
  const matched = tokens.filter((t) => hay.includes(t)).length;
  if (matched === tokens.length) return 60;
  if (matched > 0) return 25 + matched * 8;
  return 0;
}

export async function searchBeatsLiveAndDb(opts: {
  query: string;
  room?: BeatsRoomKey | 'all';
  page: number;
  limit: number;
}): Promise<LiveSearchResponse> {
  const startedAt = Date.now();
  const q = String(opts.query ?? '').trim().slice(0, 100);
  const qLower = q.toLowerCase();
  const roomFilter = opts.room && opts.room !== 'all' ? opts.room : 'all';
  const page = Math.max(1, Math.floor(opts.page || 1));
  const limit = Math.min(40, Math.max(1, Math.floor(opts.limit || 20)));

  const dbSongs = await buildSearchableDbIndex();
  const roomFiltered =
    roomFilter === 'all' ? dbSongs : dbSongs.filter((s) => s.room === roomFilter);

  if (!qLower) {
    const total = roomFiltered.length;
    const totalPages = Math.max(1, Math.ceil(total / limit));
    const clampedPage = Math.min(page, totalPages);
    const offset = (clampedPage - 1) * limit;
    return {
      query: q,
      room: roomFilter,
      songs: roomFiltered.slice(offset, offset + limit),
      page: clampedPage,
      limit,
      total,
      totalPages,
      fromLiveYtMusic: false,
      elapsedMs: Date.now() - startedAt,
    };
  }

  const scoredDb = roomFiltered
    .map((song) => ({ song, score: scoreSearchMatch(song, qLower) }))
    .filter((entry) => entry.score > 0)
    .sort((a, b) => b.score - a.score || b.song.rankScore - a.song.rankScore)
    .map((entry) => entry.song);

  let combined = scoredDb;
  let fromLiveYtMusic = false;

  // If fewer than 8 DB matches on page 1, query server-side ytmusicapi live (<800ms)
  if (page === 1 && q.length >= 2 && scoredDb.length < 8) {
    const liveYt = await searchSongsViaYtMusic(
      q,
      20,
      roomFilter === 'all' ? undefined : roomFilter
    );
    if (liveYt.length > 0) {
      fromLiveYtMusic = true;
      const existingKeys = new Set(scoredDb.map((s) => normalizeTextKey(s.title, s.artist)));
      const novelLive = liveYt.filter((s) => {
        if (!passesCurationGate(s)) return false;
        const k = normalizeTextKey(s.title, s.artist);
        if (existingKeys.has(k)) return false;
        existingKeys.add(k);
        return true;
      });
      combined = [...scoredDb, ...novelLive];
    }
  }

  const dedupedCombined = await applyListenBrainzMetadataToSongs(combined);
  const total = dedupedCombined.length;
  const totalPages = Math.max(1, Math.ceil(total / limit));
  const clampedPage = Math.min(page, totalPages);
  const offset = (clampedPage - 1) * limit;

  return {
    query: q,
    room: roomFilter,
    songs: dedupedCombined.slice(offset, offset + limit),
    page: clampedPage,
    limit,
    total,
    totalPages,
    fromLiveYtMusic,
    elapsedMs: Date.now() - startedAt,
  };
}

/**
 * Persists a search/live track into OUR persistent DB (when user POPs it) — links/metadata only!
 */
export async function upsertSongIntoLiveDb(rawSong: Partial<LiveBeatsSong>): Promise<LiveBeatsSong | null> {
  const title = stripGenreMetadata(String(rawSong.title ?? '').trim()).slice(0, 140);
  const artist = stripGenreMetadata(String(rawSong.artist ?? '').trim()).slice(0, 120);
  const yt = rawSong.youtube_id && /^[A-Za-z0-9_-]{11}$/.test(rawSong.youtube_id.trim())
    ? rawSong.youtube_id.trim()
    : undefined;
  const room: BeatsRoomKey =
    rawSong.room && rawSong.room in DEFAULT_ROOM_COVER_URL_MAP
      ? rawSong.room
      : classifyRoomForSong(title, artist);
  const coverUrl = upscaleCoverUrl(String(rawSong.cover_url ?? ''), yt) || DEFAULT_ROOM_COVER_URL_MAP[room];

  const candidate: LiveBeatsSong = {
    id: String(rawSong.id ?? '').trim().slice(0, 120) || makeStableSongId('saved', title, artist, yt),
    title,
    artist,
    cover_url: coverUrl,
    room,
    vibe: rawSong.vibe ?? classifyVibeForSong(room, title),
    audio_url: sanitizeHttpOrLocalUrl(rawSong.audio_url) || undefined,
    preview_url: sanitizeHttpOrLocalUrl(rawSong.preview_url) || undefined,
    youtube_id: yt,
    spotify_url: sanitizeHttpOrLocalUrl(rawSong.spotify_url) || buildSpotifySearchUrl(title, artist),
    credit: rawSong.credit || `Music by ${artist} · Added via ANIBEATS Live Search`,
    sourceProvider: rawSong.sourceProvider ?? 'ytmusic',
    rankScore: Math.max(50, Number(rawSong.rankScore ?? 65)),
    durationSec: rawSong.durationSec,
    isFreeLibraryPocket: false,
    inDb: true,
  };

  if (!passesCurationGate(candidate)) {
    return null;
  }

  const cache = await loadDiskCache();
  const key = normalizeTextKey(candidate.title, candidate.artist);
  const existing = (cache.userSavedSongs ?? []).filter(
    (s) => normalizeTextKey(s.title, s.artist) !== key
  );
  const nextSaved = [candidate, ...existing].slice(0, 300);

  await persistDiskCache({
    ...cache,
    userSavedSongs: nextSaved,
  });

  return candidate;
}

/**
 * Replaces a dead/unplayable track in trending or room cache with either a fresh verified
 * alternate YouTube ID or a verified same-vibe/same-room replacement track.
 */
export async function replaceDeadTrackInLiveCache(opts: {
  songId?: string;
  title: string;
  artist: string;
  room?: BeatsRoomKey;
  failedYoutubeIds?: string[];
}): Promise<{ action: 're-resolved' | 'replaced' | 'none'; song?: LiveBeatsSong }> {
  const cleanTitle = stripGenreMetadata(opts.title);
  const cleanArtist = stripGenreMetadata(opts.artist);
  if (!cleanTitle || !cleanArtist) return { action: 'none' };

  const cache = await loadDiskCache();
  const targetKey = normalizeTextKey(cleanTitle, cleanArtist);
  const excluded = new Set<string>(
    (opts.failedYoutubeIds ?? []).map((id) => id.trim()).filter(isValidYoutubeIdFormat)
  );

  let targetRoom: BeatsRoomKey = opts.room && opts.room in cache.roomSongs ? opts.room : classifyRoomForSong(cleanTitle, cleanArtist);
  let targetVibe: LiveVibeTag = classifyVibeForSong(targetRoom, cleanTitle);

  const isTargetSong = (s: LiveBeatsSong): boolean => {
    if (opts.songId && s.id === opts.songId) return true;
    return normalizeTextKey(s.title, s.artist) === targetKey;
  };

  for (const s of [...cache.trendingSongs, ...(cache.roomSongs[targetRoom] ?? [])]) {
    if (isTargetSong(s)) {
      if (isValidYoutubeIdFormat(s.youtube_id)) excluded.add(s.youtube_id);
      targetRoom = s.room;
      targetVibe = s.vibe;
      break;
    }
  }

  // Step 1: Attempt fresh YouTube resolution excluding failed IDs
  const resolved = await resolveLiveSongYouTubeId(
    cleanTitle,
    cleanArtist,
    targetRoom,
    Array.from(excluded)
  );

  if (resolved.youtube_id && !excluded.has(resolved.youtube_id)) {
    let updatedSample: LiveBeatsSong | undefined;
    const patchList = (list: LiveBeatsSong[]): LiveBeatsSong[] =>
      list.map((item) => {
        if (!isTargetSong(item)) return item;
        const patched: LiveBeatsSong = {
          ...item,
          youtube_id: resolved.youtube_id,
          youtube_id_alts: resolved.youtube_id_alts,
          preview_url: resolved.preview_url || item.preview_url,
          cover_url: `https://i.ytimg.com/vi/${encodeURIComponent(resolved.youtube_id!)}/hqdefault.jpg`,
        };
        updatedSample = patched;
        return patched;
      });

    const nextTrending = patchList(cache.trendingSongs);
    const nextRoomSongs = { ...cache.roomSongs };
    for (const rk of Object.keys(nextRoomSongs) as BeatsRoomKey[]) {
      nextRoomSongs[rk] = patchList(nextRoomSongs[rk] ?? []);
    }

    if (updatedSample) {
      await persistDiskCache({
        ...cache,
        trendingSongs: nextTrending,
        roomSongs: nextRoomSongs,
      });
      return { action: 're-resolved', song: updatedSample };
    }
  }

  // Step 2: Replace dead track in cache with a verified working same-vibe/same-room track
  const existingKeys = new Set<string>([
    ...cache.trendingSongs.map((s) => normalizeTextKey(s.title, s.artist)),
    ...(cache.roomSongs[targetRoom] ?? []).map((s) => normalizeTextKey(s.title, s.artist)),
  ]);

  const poolCandidates = [
    ...buildCatalogRoomSongs(targetRoom, 60),
    ...buildCuratedFallbackLiveSongs().filter((s) => s.room === targetRoom),
  ].sort((a, b) => {
    const aMatch = a.vibe === targetVibe ? 1 : 0;
    const bMatch = b.vibe === targetVibe ? 1 : 0;
    return bMatch - aMatch;
  });

  let replacement: LiveBeatsSong | undefined;
  for (const cand of poolCandidates) {
    if (!cand.youtube_id || excluded.has(cand.youtube_id)) continue;
    const candKey = normalizeTextKey(cand.title, cand.artist);
    if (candKey === targetKey || existingKeys.has(candKey)) continue;
    const ok = await isYoutubeVideoOembedValid(cand.youtube_id);
    if (ok) {
      const previewUrl = await fetchTrackPreviewUrl(cand.title, cand.artist);
      replacement = {
        ...cand,
        vibe: targetVibe,
        preview_url: previewUrl || cand.preview_url,
        cover_url: `https://i.ytimg.com/vi/${encodeURIComponent(cand.youtube_id)}/hqdefault.jpg`,
      };
      break;
    }
  }

  if (!replacement) {
    return { action: 'none' };
  }

  const swapList = (list: LiveBeatsSong[]): LiveBeatsSong[] => {
    let swapped = false;
    return list.map((item) => {
      if (!swapped && isTargetSong(item)) {
        swapped = true;
        return { ...replacement!, room: item.room };
      }
      return item;
    });
  };

  const nextTrending = swapList(cache.trendingSongs);
  const nextRoomSongs = { ...cache.roomSongs };
  for (const rk of Object.keys(nextRoomSongs) as BeatsRoomKey[]) {
    nextRoomSongs[rk] = swapList(nextRoomSongs[rk] ?? []);
  }

  await persistDiskCache({
    ...cache,
    trendingSongs: nextTrending,
    roomSongs: nextRoomSongs,
  });

  return { action: 'replaced', song: replacement };
}

