import crypto from 'node:crypto';
import type { BeatsRoomKey } from '../src/data/beatsRoomsData.ts';
import type {
  LiveBeatsSong,
  LiveSearchResponse,
  NewReleasesPageResponse,
} from '../src/types/beatsLive.ts';
import {
  classifyRoomForSong,
  classifyVibeForSong,
  formatUpdatedAgoLabel,
  sanitizeHttpOrLocalUrl,
  searchSongsViaYtMusic,
} from './beatsLiveEngine.ts';
import {
  REDIS_CACHE_TTL_SECONDS,
  redisGetJson,
  redisSetJson,
  withSingleFlight,
} from './redisCache.ts';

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

const SEARCH_JUNK_REGEX =
  /(\(\s*Genre\s*:|\bGenre\s*:|\bKaraoke\b|\b1\s*hour\b|\b10\s*hours\b|\bType Beat\b|\bFree Beat\b|\bRingtone\b|\b8d audio test\b|\btesting\b|\btest track\b|\blorem ipsum\b|\bpixabay\b|\bBanjar\b|\bPak Polisi\b)/i;

const SEARCH_POOL_MEMORY_TTL_MS = 24 * 60 * 60 * 1000;
const NEW_RELEASES_MEMORY_TTL_MS = 24 * 60 * 60 * 1000;
const MAX_SEARCH_POOL_MEMORY = 500;

interface CachedSearchPool {
  query: string;
  normalizedQuery: string;
  songs: LiveBeatsSong[];
  sourcesUsed: string[];
  expansionStage: number;
  hasExternalMore: boolean;
  savedAtMs: number;
}

interface CachedNewReleasesPool {
  dateKey: string;
  updatedAt: string;
  updatedAtMs: number;
  songs: LiveBeatsSong[];
  sourcesActive: string[];
}

const searchPoolMemoryCache = new Map<
  string,
  { expiresAt: number; pool: CachedSearchPool }
>();

let newReleasesMemoryCache: {
  expiresAt: number;
  pool: CachedNewReleasesPool;
} | null = null;

function cleanTrackLabel(raw: unknown): string {
  return String(raw ?? '')
    .replace(/\(\s*Genre\s*:[^)]*\)/gi, ' ')
    .replace(/\[\s*Genre\s*:[^\]]*\]/gi, ' ')
    .replace(/\bGenre\s*:\s*[^|\-–—]+/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function normalizeDedupKey(title: string, artist: string): string {
  const norm = (s: string) =>
    s
      .toLowerCase()
      .replace(/\([^)]*(feat|ft\.|with|official|remix|live|version|explicit|audio|video)[^)]*\)/gi, ' ')
      .replace(/\[[^\]]*(official|audio|video|explicit|lyric)[^\]]*\]/gi, ' ')
      .replace(/\s+(feat\.?|ft\.?)\s+.+$/i, '')
      .replace(/[^a-z0-9]/g, '');
  const a = norm(artist);
  const t = norm(title);
  if (!t) return '';
  return `${a}::${t}`;
}

function makeCatalogSongId(
  prefix: string,
  title: string,
  artist: string,
  externalId?: string
): string {
  if (externalId) {
    const safeExt = externalId.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 28);
    if (safeExt) return `${prefix}-${safeExt}`;
  }
  const hash = crypto
    .createHash('sha1')
    .update(`${prefix}:${title.toLowerCase()}:${artist.toLowerCase()}`)
    .digest('hex')
    .slice(0, 12);
  return `${prefix}-${hash}`;
}

function upscaleArtwork(rawUrl: string, ytId?: string): string {
  const safe = sanitizeHttpOrLocalUrl(rawUrl);
  if (safe) {
    if (safe.includes('mzstatic.com') && /\d+x\d+bb/.test(safe)) {
      return safe.replace(/\d+x\d+bb/g, '300x300bb');
    }
    if (safe.includes('googleusercontent.com') && /=w\d+-h\d+/.test(safe)) {
      return safe.replace(/=w\d+-h\d+[^"'\s]*/g, '=w360-h360-l90-rj');
    }
    if (safe.includes('dzcdn.net/images/cover/')) {
      return safe.replace(/\/(56x56|120x120)-/g, '/250x250-');
    }
    if (!safe.includes('default_cover') && !safe.includes('placeholder')) {
      return safe;
    }
  }
  if (ytId && /^[A-Za-z0-9_-]{11}$/.test(ytId)) {
    return `https://i.ytimg.com/vi/${encodeURIComponent(ytId)}/mqdefault.jpg`;
  }
  return '';
}

function isCleanSearchCandidate(title: string, artist: string): boolean {
  if (!title || !artist) return false;
  if (title.length < 1 || artist.length < 1) return false;
  if (SEARCH_JUNK_REGEX.test(title) || SEARCH_JUNK_REGEX.test(artist)) return false;
  const lowerArtist = artist.toLowerCase();
  if (lowerArtist === 'unknown' || lowerArtist === 'unknown artist') return false;
  return true;
}

function extractRunsText(node: unknown): string {
  if (!node || typeof node !== 'object') return '';
  const runs = (node as { runs?: Array<{ text?: string }> }).runs;
  if (Array.isArray(runs)) {
    return runs.map((r) => String(r?.text ?? '')).join('').trim();
  }
  const simple = (node as { simpleText?: unknown }).simpleText;
  return typeof simple === 'string' ? simple.trim() : '';
}

function parseDurationText(durationText?: string): number | undefined {
  if (!durationText) return undefined;
  const parts = durationText
    .trim()
    .split(':')
    .map((p) => Number(p));
  if (parts.length === 2 && parts.every(Number.isFinite)) {
    return parts[0] * 60 + parts[1];
  }
  if (parts.length === 3 && parts.every(Number.isFinite)) {
    return parts[0] * 3600 + parts[1] * 60 + parts[2];
  }
  return undefined;
}

async function fetchYtMusicGlobalSearch(
  query: string,
  limit = 30,
  paramsFilter = 'EgWKAQIIAWoKEAMQBBAJEAoQBQ%3D%3D',
  timeoutMs = 2400
): Promise<LiveBeatsSong[]> {
  const q = query.trim().slice(0, 120);
  if (!q) return [];
  try {
    const res = await fetch('https://music.youtube.com/youtubei/v1/search', {
      method: 'POST',
      headers: YTMUSIC_HEADERS,
      body: JSON.stringify({
        context: { client: YTMUSIC_WEB_CLIENT },
        query: q,
        ...(paramsFilter ? { params: paramsFilter } : {}),
      }),
      signal: AbortSignal.timeout(timeoutMs),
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
        const title = cleanTrackLabel(
          extractRunsText(
            (cols?.[0]?.musicResponsiveListItemFlexColumnRenderer as { text?: unknown })?.text
          )
        );
        const col1Runs =
          (
            cols?.[1]?.musicResponsiveListItemFlexColumnRenderer as {
              text?: { runs?: Array<{ text?: string }> };
            }
          )?.text?.runs ?? [];

        const artistCandidates = col1Runs
          .map((r) => String(r?.text ?? '').trim())
          .filter(
            (txt) =>
              txt &&
              txt !== '•' &&
              !/^\d+:\d+(:\d+)?$/.test(txt) &&
              !/^(song|single|ep|video|album)$/i.test(txt) &&
              !/\b(plays|views)\b/i.test(txt)
          );
        const artist = cleanTrackLabel(artistCandidates[0] || '');
        if (!isCleanSearchCandidate(title, artist)) continue;

        const itemStr = JSON.stringify(item);
        const vidMatch = /"videoId"\s*:\s*"([A-Za-z0-9_-]{11})"/.exec(itemStr);
        const ytId = vidMatch?.[1] ?? '';
        if (!ytId) continue;

        const thumbs = (
          item.thumbnail as {
            musicThumbnailRenderer?: { thumbnail?: { thumbnails?: Array<{ url?: string }> } };
          }
        )?.musicThumbnailRenderer?.thumbnail?.thumbnails;
        const rawThumb = thumbs?.[thumbs.length - 1]?.url || '';
        const coverUrl = upscaleArtwork(rawThumb, ytId);
        if (!coverUrl) continue;

        const durationText = col1Runs
          .map((r) => String(r?.text ?? '').trim())
          .find((txt) => /^\d+:\d{2}(:\d{2})?$/.test(txt));
        const durationSec = parseDurationText(durationText);

        const room = classifyRoomForSong(title, artist, q);
        const dedup = normalizeDedupKey(title, artist);
        if (!dedup || seen.has(dedup)) continue;
        seen.add(dedup);

        out.push({
          id: makeCatalogSongId('ytm', title, artist, ytId),
          title,
          artist,
          cover_url: coverUrl,
          room,
          vibe: classifyVibeForSong(room, title, q),
          youtube_id: ytId,
          credit: `Music by ${artist} · via YouTube Music`,
          sourceProvider: 'ytmusic',
          rankScore: 100 - out.length,
          durationSec,
          inDb: false,
        });
      }
    }

    return out;
  } catch {
    return [];
  }
}

async function fetchItunesGlobalSearch(
  query: string,
  limit = 30,
  offset = 0,
  timeoutMs = 2200
): Promise<LiveBeatsSong[]> {
  const q = query.trim().slice(0, 120);
  if (!q) return [];
  try {
    const url = new URL('https://itunes.apple.com/search');
    url.searchParams.set('term', q);
    url.searchParams.set('entity', 'song');
    url.searchParams.set('limit', String(Math.min(50, limit)));
    if (offset > 0) url.searchParams.set('offset', String(offset));
    url.searchParams.set('explicit', 'Yes');

    const res = await fetch(url.toString(), {
      headers: { Accept: 'application/json' },
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!res.ok) return [];
    const json = (await res.json()) as { results?: Array<Record<string, unknown>> };
    const results = Array.isArray(json.results) ? json.results : [];
    const out: LiveBeatsSong[] = [];
    const seen = new Set<string>();

    results.forEach((it, idx) => {
      const title = cleanTrackLabel(it.trackName);
      const artist = cleanTrackLabel(it.artistName);
      if (!isCleanSearchCandidate(title, artist)) return;
      const coverUrl = upscaleArtwork(String(it.artworkUrl100 ?? it.artworkUrl60 ?? ''));
      if (!coverUrl) return;
      const previewUrl = sanitizeHttpOrLocalUrl(it.previewUrl);
      const dedup = normalizeDedupKey(title, artist);
      if (!dedup || seen.has(dedup)) return;
      seen.add(dedup);

      const genre = String(it.primaryGenreName ?? '');
      const country = String(it.country ?? '');
      const room = classifyRoomForSong(title, artist, genre, country);
      const durationMs = Number(it.trackTimeMillis ?? 0);
      const releaseDate = typeof it.releaseDate === 'string' ? it.releaseDate : undefined;

      out.push({
        id: makeCatalogSongId('it', title, artist, String(it.trackId ?? '')),
        title,
        artist,
        cover_url: coverUrl,
        room,
        vibe: classifyVibeForSong(room, title, genre),
        preview_url: previewUrl || undefined,
        credit: `Music by ${artist}`,
        sourceProvider: 'itunes',
        rankScore: 88 - idx,
        durationSec: durationMs > 0 ? Math.round(durationMs / 1000) : undefined,
        releaseDate,
        inDb: false,
      });
    });

    return out;
  } catch {
    return [];
  }
}

async function fetchDeezerGlobalSearch(
  query: string,
  limit = 30,
  index = 0,
  timeoutMs = 2200
): Promise<LiveBeatsSong[]> {
  const q = query.trim().slice(0, 120);
  if (!q) return [];
  try {
    const url = new URL('https://api.deezer.com/search');
    url.searchParams.set('q', q);
    url.searchParams.set('limit', String(Math.min(50, limit)));
    if (index > 0) url.searchParams.set('index', String(index));

    const res = await fetch(url.toString(), {
      headers: { Accept: 'application/json' },
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!res.ok) return [];
    const json = (await res.json()) as {
      data?: Array<{
        id?: number;
        title?: string;
        title_short?: string;
        duration?: number;
        preview?: string;
        rank?: number;
        artist?: { name?: string };
        album?: {
          cover_medium?: string;
          cover_big?: string;
          cover_xl?: string;
          title?: string;
        };
      }>;
    };
    const rows = Array.isArray(json.data) ? json.data : [];
    const out: LiveBeatsSong[] = [];
    const seen = new Set<string>();

    rows.forEach((item, idx) => {
      const title = cleanTrackLabel(item.title_short || item.title);
      const artist = cleanTrackLabel(item.artist?.name);
      if (!isCleanSearchCandidate(title, artist)) return;
      const coverUrl = upscaleArtwork(
        item.album?.cover_big || item.album?.cover_medium || item.album?.cover_xl || ''
      );
      if (!coverUrl) return;
      const dedup = normalizeDedupKey(title, artist);
      if (!dedup || seen.has(dedup)) return;
      seen.add(dedup);

      const previewUrl = sanitizeHttpOrLocalUrl(item.preview);
      const room = classifyRoomForSong(title, artist, item.album?.title || '');

      out.push({
        id: makeCatalogSongId('dz', title, artist, String(item.id ?? '')),
        title,
        artist,
        cover_url: coverUrl,
        room,
        vibe: classifyVibeForSong(room, title),
        preview_url: previewUrl || undefined,
        credit: `Music by ${artist}`,
        sourceProvider: 'deezer',
        rankScore: 86 - idx,
        durationSec: Number(item.duration || 0) || undefined,
        inDb: false,
      });
    });

    return out;
  } catch {
    return [];
  }
}

function mergeCatalogBatches(batches: LiveBeatsSong[][]): LiveBeatsSong[] {
  const byKey = new Map<string, LiveBeatsSong>();

  for (const list of batches) {
    for (const song of list) {
      const key = normalizeDedupKey(song.title, song.artist);
      if (!key) continue;
      const existing = byKey.get(key);
      if (!existing) {
        byKey.set(key, { ...song });
        continue;
      }

      // Merge best attributes: keep youtube_id, clean cover, duration, preview backup, releaseDate
      const mergedYtId = existing.youtube_id || song.youtube_id;
      const mergedAudio = existing.audio_url || song.audio_url;
      const mergedPreview = existing.preview_url || song.preview_url;
      const mergedDuration = existing.durationSec || song.durationSec;
      const mergedReleaseDate =
        existing.releaseDate && song.releaseDate
          ? existing.releaseDate > song.releaseDate
            ? existing.releaseDate
            : song.releaseDate
          : existing.releaseDate || song.releaseDate;

      // Prefer square iTunes/Deezer/googleusercontent album art over 16:9 ytimg when available
      const isExistingYtImg = existing.cover_url.includes('i.ytimg.com');
      const isNextYtImg = song.cover_url.includes('i.ytimg.com');
      const mergedCover =
        isExistingYtImg && !isNextYtImg && song.cover_url
          ? song.cover_url
          : existing.cover_url || song.cover_url;

      const preferYtId = existing.youtube_id ? existing.id : song.youtube_id ? song.id : existing.id;

      byKey.set(key, {
        ...existing,
        id: preferYtId,
        cover_url: mergedCover,
        youtube_id: mergedYtId,
        audio_url: mergedAudio,
        preview_url: mergedPreview,
        durationSec: mergedDuration,
        releaseDate: mergedReleaseDate,
        rankScore: Math.max(existing.rankScore, song.rankScore) + 6,
      });
    }
  }

  return Array.from(byKey.values());
}

function scoreCatalogMatch(
  song: LiveBeatsSong,
  rawQueryLower: string,
  cleanSubjectLower: string,
  wantsNewest: boolean
): number {
  const title = song.title.toLowerCase();
  const artist = song.artist.toLowerCase();
  const hay = `${title} ${artist}`;

  let score = 0;

  if (title === cleanSubjectLower || artist === cleanSubjectLower) score += 260;
  else if (`${title} ${artist}` === cleanSubjectLower || `${artist} ${title}` === cleanSubjectLower)
    score += 250;
  else if (title.startsWith(cleanSubjectLower) || artist.startsWith(cleanSubjectLower))
    score += 180;
  else if (title.includes(cleanSubjectLower) || artist.includes(cleanSubjectLower)) score += 135;

  const tokens = cleanSubjectLower
    .split(/\s+/)
    .map((t) => t.replace(/[^a-z0-9]/g, ''))
    .filter((t) => t.length >= 2);

  if (tokens.length > 0) {
    const matchedCount = tokens.filter((t) => hay.includes(t)).length;
    if (matchedCount === tokens.length) score += 110;
    else if (matchedCount > 0) score += matchedCount * 28;
  }

  if (rawQueryLower !== cleanSubjectLower && hay.includes(rawQueryLower)) {
    score += 40;
  }

  // Boost playable metadata completeness
  if (song.youtube_id) score += 26;
  if (song.durationSec && song.durationSec >= 90 && song.durationSec <= 600) score += 8;
  if (song.preview_url) score += 4;

  // When query says "new <artist>" (e.g. "new SZA"), strongly boost newest release dates!
  if (wantsNewest && song.releaseDate) {
    const ts = Date.parse(song.releaseDate);
    if (Number.isFinite(ts)) {
      const ageDays = Math.max(0, (Date.now() - ts) / 86_400_000);
      if (ageDays <= 30) score += 160;
      else if (ageDays <= 180) score += 120;
      else if (ageDays <= 365) score += 80;
      else if (ageDays <= 730) score += 45;
      else score += Math.max(0, Math.round(30 - Math.min(30, ageDays / 120)));
    }
  }

  score += Math.min(40, Math.max(0, song.rankScore * 0.35));
  return score;
}

async function runParallelGlobalSearchFetch(
  query: string,
  stage: number
): Promise<{ songs: LiveBeatsSong[]; sourcesUsed: string[]; hasExternalMore: boolean }> {
  const cleanQ = query.trim().slice(0, 120);
  const newPrefixMatch = /^new\s+(.+)$/i.exec(cleanQ);
  const wantsNewest = Boolean(newPrefixMatch);
  const subjectQuery = (newPrefixMatch?.[1] || cleanQ).trim();
  const sourcesUsed = new Set<string>();

  if (stage === 0) {
    // Stage 0: Fast parallel hit across YouTube Music + iTunes + Deezer (<1.5-2.4s)
    const ytSongQueries = [
      fetchYtMusicGlobalSearch(subjectQuery, 35, 'EgWKAQIIAWoKEAMQBBAJEAoQBQ%3D%3D', 2400),
    ];
    if (wantsNewest) {
      ytSongQueries.push(
        fetchYtMusicGlobalSearch(`${subjectQuery} new song 2025 2026`, 20, 'EgWKAQIIAWoKEAMQBBAJEAoQBQ%3D%3D', 2400)
      );
    } else if (subjectQuery.split(/\s+/).length >= 2) {
      // Also run un-filtered YTMusic search so exact song+artist hits (e.g. "Janice STFU Drake", "Jogodo Wizkid Asake") always surface
      ytSongQueries.push(fetchYtMusicGlobalSearch(subjectQuery, 15, '', 2400));
    }

    const [ytResultsList, itunesList, deezerList] = await Promise.all([
      Promise.allSettled(ytSongQueries),
      fetchItunesGlobalSearch(subjectQuery, 35, 0, 2200),
      fetchDeezerGlobalSearch(subjectQuery, 35, 0, 2200),
    ]);

    const ytAll: LiveBeatsSong[] = [];
    for (const r of ytResultsList) {
      if (r.status === 'fulfilled' && r.value.length > 0) {
        ytAll.push(...r.value);
      }
    }
    if (ytAll.length > 0) sourcesUsed.add('ytmusic');
    if (itunesList.length > 0) sourcesUsed.add('itunes');
    if (deezerList.length > 0) sourcesUsed.add('deezer');

    const merged = mergeCatalogBatches([ytAll, itunesList, deezerList]);
    const cleanQLower = cleanQ.toLowerCase();
    const subjectLower = subjectQuery.toLowerCase();
    merged.sort(
      (a, b) =>
        scoreCatalogMatch(b, cleanQLower, subjectLower, wantsNewest) -
        scoreCatalogMatch(a, cleanQLower, subjectLower, wantsNewest)
    );

    return {
      songs: merged,
      sourcesUsed: Array.from(sourcesUsed),
      hasExternalMore: merged.length >= 12 || itunesList.length >= 20 || deezerList.length >= 20,
    };
  }

  // Stage >= 1 ("Load More" unlimited pagination): deepen offsets + variant queries
  const offset = stage * 35;
  const ytVariant =
    stage === 1
      ? `${subjectQuery} official audio`
      : stage === 2
        ? `${subjectQuery} songs`
        : `${subjectQuery} remix live`;

  const [ytMore, itMore, dzMore] = await Promise.allSettled([
    fetchYtMusicGlobalSearch(ytVariant, 30, stage % 2 === 1 ? '' : 'EgWKAQIIAWoKEAMQBBAJEAoQBQ%3D%3D', 2400),
    fetchItunesGlobalSearch(subjectQuery, 35, offset, 2200),
    fetchDeezerGlobalSearch(subjectQuery, 35, offset, 2200),
  ]);

  const batches: LiveBeatsSong[][] = [];
  if (ytMore.status === 'fulfilled' && ytMore.value.length > 0) {
    sourcesUsed.add('ytmusic');
    batches.push(ytMore.value);
  }
  if (itMore.status === 'fulfilled' && itMore.value.length > 0) {
    sourcesUsed.add('itunes');
    batches.push(itMore.value);
  }
  if (dzMore.status === 'fulfilled' && dzMore.value.length > 0) {
    sourcesUsed.add('deezer');
    batches.push(dzMore.value);
  }

  const merged = mergeCatalogBatches(batches);
  const cleanQLower = cleanQ.toLowerCase();
  const subjectLower = subjectQuery.toLowerCase();
  merged.sort(
    (a, b) =>
      scoreCatalogMatch(b, cleanQLower, subjectLower, wantsNewest) -
      scoreCatalogMatch(a, cleanQLower, subjectLower, wantsNewest)
  );

  return {
    songs: merged,
    sourcesUsed: Array.from(sourcesUsed),
    hasExternalMore:
      (itMore.status === 'fulfilled' && itMore.value.length >= 15) ||
      (dzMore.status === 'fulfilled' && dzMore.value.length >= 15) ||
      (ytMore.status === 'fulfilled' && ytMore.value.length >= 10),
  };
}

export async function searchGlobalCatalog(opts: {
  query: string;
  page?: number;
  limit?: number;
  room?: BeatsRoomKey | 'all';
}): Promise<LiveSearchResponse> {
  const startedAt = Date.now();
  const query = String(opts.query ?? '').trim().slice(0, 120);
  const roomFilter = opts.room && opts.room !== 'all' ? opts.room : 'all';
  const page = Math.max(1, Math.floor(opts.page || 1));
  const limit = Math.min(40, Math.max(1, Math.floor(opts.limit || 20)));

  if (!query) {
    const trending = await getNewReleasesCatalog({ page, limit });
    const filtered =
      roomFilter === 'all'
        ? trending.songs
        : trending.songs.filter((s) => s.room === roomFilter);
    return {
      query: '',
      room: roomFilter,
      songs: filtered,
      page: trending.page,
      limit: trending.limit,
      total: trending.total,
      totalPages: trending.totalPages,
      hasMore: trending.hasMore,
      fromLiveYtMusic: true,
      sourcesUsed: trending.sourcesActive,
      elapsedMs: Date.now() - startedAt,
    };
  }

  const normQuery = query.toLowerCase().replace(/\s+/g, ' ');
  const redisPoolKey = `anibeats:global-search:v1:${crypto
    .createHash('sha1')
    .update(normQuery)
    .digest('hex')}`;

  const neededCount = page * limit;

  let pool: CachedSearchPool | null = null;
  const memHit = searchPoolMemoryCache.get(redisPoolKey);
  if (memHit && memHit.expiresAt > Date.now()) {
    pool = memHit.pool;
  } else {
    const redisHit = await redisGetJson<CachedSearchPool>(redisPoolKey);
    if (redisHit && Array.isArray(redisHit.songs) && redisHit.songs.length > 0) {
      pool = redisHit;
      searchPoolMemoryCache.set(redisPoolKey, {
        expiresAt: Date.now() + SEARCH_POOL_MEMORY_TTL_MS,
        pool,
      });
    }
  }

  if (!pool) {
    pool = await withSingleFlight(`search:${redisPoolKey}:s0`, async () => {
      const fresh = await runParallelGlobalSearchFetch(query, 0);
      const nextPool: CachedSearchPool = {
        query,
        normalizedQuery: normQuery,
        songs: fresh.songs,
        sourcesUsed: fresh.sourcesUsed,
        expansionStage: 0,
        hasExternalMore: fresh.hasExternalMore,
        savedAtMs: Date.now(),
      };
      if (nextPool.songs.length > 0) {
        if (searchPoolMemoryCache.size >= MAX_SEARCH_POOL_MEMORY) {
          const oldest = searchPoolMemoryCache.keys().next().value;
          if (oldest) searchPoolMemoryCache.delete(oldest);
        }
        searchPoolMemoryCache.set(redisPoolKey, {
          expiresAt: Date.now() + SEARCH_POOL_MEMORY_TTL_MS,
          pool: nextPool,
        });
        void redisSetJson(redisPoolKey, nextPool, REDIS_CACHE_TTL_SECONDS).catch(() => {});
      }
      return nextPool;
    });
  }

  // Deepen pool automatically when user clicks "Load More" past cached boundary
  if (
    pool.songs.length < neededCount &&
    pool.hasExternalMore &&
    pool.expansionStage < 6
  ) {
    const nextStage = pool.expansionStage + 1;
    pool = await withSingleFlight(`search:${redisPoolKey}:s${nextStage}`, async () => {
      const currentPool = pool!;
      const extra = await runParallelGlobalSearchFetch(query, nextStage);
      const existingKeys = new Set(
        currentPool.songs.map((s) => normalizeDedupKey(s.title, s.artist))
      );
      const appended: LiveBeatsSong[] = [...currentPool.songs];
      for (const s of extra.songs) {
        const k = normalizeDedupKey(s.title, s.artist);
        if (!k || existingKeys.has(k)) continue;
        existingKeys.add(k);
        appended.push(s);
      }
      const nextPool: CachedSearchPool = {
        ...currentPool,
        songs: appended,
        sourcesUsed: Array.from(new Set([...currentPool.sourcesUsed, ...extra.sourcesUsed])),
        expansionStage: nextStage,
        hasExternalMore: extra.hasExternalMore && nextStage < 6,
        savedAtMs: Date.now(),
      };
      searchPoolMemoryCache.set(redisPoolKey, {
        expiresAt: Date.now() + SEARCH_POOL_MEMORY_TTL_MS,
        pool: nextPool,
      });
      void redisSetJson(redisPoolKey, nextPool, REDIS_CACHE_TTL_SECONDS).catch(() => {});
      return nextPool;
    });
  }

  const roomFiltered =
    roomFilter === 'all'
      ? pool.songs
      : pool.songs.filter((s) => s.room === roomFilter);

  const offset = (page - 1) * limit;
  const pageSongs = roomFiltered.slice(offset, offset + limit);
  const total = roomFiltered.length;
  const totalPages = Math.max(1, Math.ceil(total / limit));
  const hasMore = offset + pageSongs.length < total || (pool.hasExternalMore && pageSongs.length > 0);

  return {
    query,
    room: roomFilter,
    songs: pageSongs,
    page,
    limit,
    total,
    totalPages,
    hasMore,
    fromLiveYtMusic: pool.sourcesUsed.includes('ytmusic'),
    sourcesUsed: pool.sourcesUsed,
    elapsedMs: Date.now() - startedAt,
  };
}

// ── Daily "NEW THIS WEEK — HUGE LIST" (100+ Newest Songs, Refreshed Every Day) ──

async function fetchItunesRssFeed(
  url: string,
  mode: 'rss-v1' | 'rss-v2'
): Promise<LiveBeatsSong[]> {
  try {
    const res = await fetch(url, {
      headers: { Accept: 'application/json' },
      signal: AbortSignal.timeout(3500),
    });
    if (!res.ok) return [];
    const json = (await res.json()) as Record<string, unknown>;
    const out: LiveBeatsSong[] = [];

    if (mode === 'rss-v2') {
      const results = (json?.feed as { results?: Array<Record<string, unknown>> })?.results ?? [];
      results.forEach((it, idx) => {
        const title = cleanTrackLabel(it.name);
        const artist = cleanTrackLabel(it.artistName);
        if (!isCleanSearchCandidate(title, artist)) return;
        const coverUrl = upscaleArtwork(String(it.artworkUrl100 ?? ''));
        if (!coverUrl) return;
        const genres = Array.isArray(it.genres)
          ? (it.genres as Array<{ name?: string }>).map((g) => g.name || '').join(' ')
          : '';
        const room = classifyRoomForSong(title, artist, genres);
        out.push({
          id: makeCatalogSongId('it2', title, artist, String(it.id ?? '')),
          title,
          artist,
          cover_url: coverUrl,
          room,
          vibe: classifyVibeForSong(room, title, genres),
          credit: `Music by ${artist} · New Releases`,
          sourceProvider: 'itunes',
          rankScore: 100 - idx,
          releaseDate: typeof it.releaseDate === 'string' ? it.releaseDate : undefined,
          inDb: false,
        });
      });
    } else {
      const entries = (json?.feed as { entry?: Array<Record<string, unknown>> })?.entry ?? [];
      entries.forEach((it, idx) => {
        const title = cleanTrackLabel((it['im:name'] as { label?: string })?.label);
        const artist = cleanTrackLabel((it['im:artist'] as { label?: string })?.label);
        if (!isCleanSearchCandidate(title, artist)) return;
        const imgs = it['im:image'] as Array<{ label?: string }> | undefined;
        const coverUrl = upscaleArtwork(imgs?.[imgs.length - 1]?.label || '');
        if (!coverUrl) return;
        const links = it.link as Array<{ attributes?: { href?: string; type?: string } }> | undefined;
        const previewUrl = sanitizeHttpOrLocalUrl(
          links?.find((l) => l.attributes?.type?.includes('audio'))?.attributes?.href
        );
        const genreLabel = String(
          (it.category as { attributes?: { label?: string } })?.attributes?.label ?? ''
        );
        const releaseDate = String(
          (it['im:releaseDate'] as { label?: string })?.label ?? ''
        ) || undefined;
        const room = classifyRoomForSong(title, artist, genreLabel);
        out.push({
          id: makeCatalogSongId('it1', title, artist),
          title,
          artist,
          cover_url: coverUrl,
          room,
          vibe: classifyVibeForSong(room, title, genreLabel),
          preview_url: previewUrl || undefined,
          credit: `Music by ${artist} · Top Songs`,
          sourceProvider: 'itunes',
          rankScore: 95 - idx,
          releaseDate,
          inDb: false,
        });
      });
    }
    return out;
  } catch {
    return [];
  }
}

async function fetchDeezerNewChartsBatch(url: string): Promise<LiveBeatsSong[]> {
  try {
    const res = await fetch(url, {
      headers: { Accept: 'application/json' },
      signal: AbortSignal.timeout(3500),
    });
    if (!res.ok) return [];
    const json = (await res.json()) as {
      data?: Array<{
        id?: number;
        title?: string;
        title_short?: string;
        duration?: number;
        preview?: string;
        artist?: { name?: string };
        album?: { cover_big?: string; cover_medium?: string; title?: string };
      }>;
    };
    const rows = Array.isArray(json.data) ? json.data : [];
    const out: LiveBeatsSong[] = [];
    rows.forEach((item, idx) => {
      const title = cleanTrackLabel(item.title_short || item.title);
      const artist = cleanTrackLabel(item.artist?.name);
      if (!isCleanSearchCandidate(title, artist)) return;
      const coverUrl = upscaleArtwork(
        item.album?.cover_big || item.album?.cover_medium || ''
      );
      if (!coverUrl) return;
      const room = classifyRoomForSong(title, artist, item.album?.title || '');
      out.push({
        id: makeCatalogSongId('dz', title, artist, String(item.id ?? '')),
        title,
        artist,
        cover_url: coverUrl,
        room,
        vibe: classifyVibeForSong(room, title),
        preview_url: sanitizeHttpOrLocalUrl(item.preview) || undefined,
        credit: `Music by ${artist} · Deezer New & Charts`,
        sourceProvider: 'deezer',
        rankScore: 98 - idx,
        durationSec: Number(item.duration || 0) || undefined,
        inDb: false,
      });
    });
    return out;
  } catch {
    return [];
  }
}

async function buildDailyNewReleasesPool(dateKey: string): Promise<CachedNewReleasesPool> {
  const [
    itUsV2,
    itGbV2,
    itNgV2,
    itUsRss,
    itNgRss,
    itZaRss,
    dzGlobal,
    dzRap,
    dzRnb,
    dzAfro,
    ytNewMusic,
    ytHotHits,
    ytAfroNew,
    ytRnbNew,
  ] = await Promise.allSettled([
    fetchItunesRssFeed(
      'https://rss.marketingtools.apple.com/api/v2/us/music/most-played/50/songs.json',
      'rss-v2'
    ),
    fetchItunesRssFeed(
      'https://rss.marketingtools.apple.com/api/v2/gb/music/most-played/35/songs.json',
      'rss-v2'
    ),
    fetchItunesRssFeed(
      'https://rss.marketingtools.apple.com/api/v2/ng/music/most-played/35/songs.json',
      'rss-v2'
    ),
    fetchItunesRssFeed('https://itunes.apple.com/us/rss/topsongs/limit=50/json', 'rss-v1'),
    fetchItunesRssFeed('https://itunes.apple.com/ng/rss/topsongs/limit=40/json', 'rss-v1'),
    fetchItunesRssFeed('https://itunes.apple.com/za/rss/topsongs/limit=30/json', 'rss-v1'),
    fetchDeezerNewChartsBatch('https://api.deezer.com/chart/0/tracks?limit=100'),
    fetchDeezerNewChartsBatch('https://api.deezer.com/chart/116/tracks?limit=35'),
    fetchDeezerNewChartsBatch('https://api.deezer.com/chart/165/tracks?limit=35'),
    fetchDeezerNewChartsBatch('https://api.deezer.com/chart/2/tracks?limit=35'),
    searchSongsViaYtMusic('New Music Friday official songs', 25),
    fetchYtMusicGlobalSearch('New Releases Music 2025 2026', 25, 'EgWKAQIIAWoKEAMQBBAJEAoQBQ%3D%3D', 3200),
    fetchYtMusicGlobalSearch('New Afrobeats Songs 2025 2026', 20, 'EgWKAQIIAWoKEAMQBBAJEAoQBQ%3D%3D', 3200),
    fetchYtMusicGlobalSearch('New R&B Rap Songs 2025 2026', 20, 'EgWKAQIIAWoKEAMQBBAJEAoQBQ%3D%3D', 3200),
  ]);

  const sourcesActive = new Set<string>();
  const itunesBatches: LiveBeatsSong[][] = [];
  for (const res of [itUsV2, itGbV2, itNgV2, itUsRss, itNgRss, itZaRss]) {
    if (res.status === 'fulfilled' && res.value.length > 0) {
      sourcesActive.add('itunes');
      itunesBatches.push(res.value);
    }
  }

  const deezerBatches: LiveBeatsSong[][] = [];
  for (const res of [dzGlobal, dzRap, dzRnb, dzAfro]) {
    if (res.status === 'fulfilled' && res.value.length > 0) {
      sourcesActive.add('deezer');
      deezerBatches.push(res.value);
    }
  }

  const ytBatches: LiveBeatsSong[][] = [];
  for (const res of [ytNewMusic, ytHotHits, ytAfroNew, ytRnbNew]) {
    if (res.status === 'fulfilled' && res.value.length > 0) {
      sourcesActive.add('ytmusic');
      ytBatches.push(res.value);
    }
  }

  const merged = mergeCatalogBatches([...ytBatches, ...itunesBatches, ...deezerBatches]);

  // Order by rankScore + freshness boost while keeping diverse new releases up top
  merged.sort((a, b) => {
    const tsA = a.releaseDate ? Date.parse(a.releaseDate) : 0;
    const tsB = b.releaseDate ? Date.parse(b.releaseDate) : 0;
    const ageBonusA = tsA && Date.now() - tsA < 30 * 86_400_000 ? 15 : 0;
    const ageBonusB = tsB && Date.now() - tsB < 30 * 86_400_000 ? 15 : 0;
    return b.rankScore + ageBonusB - (a.rankScore + ageBonusA);
  });

  const nowMs = Date.now();
  return {
    dateKey,
    updatedAt: new Date(nowMs).toISOString(),
    updatedAtMs: nowMs,
    songs: merged.slice(0, 160),
    sourcesActive: Array.from(sourcesActive),
  };
}

function triggerBackgroundNewReleasesRefresh(
  dateKey: string,
  dailyRedisKey: string,
  latestRedisKey: string
): void {
  void withSingleFlight(`new-releases:${dateKey}`, async () => {
    const fresh = await buildDailyNewReleasesPool(dateKey);
    if (fresh.songs.length > 0) {
      newReleasesMemoryCache = {
        expiresAt: Date.now() + NEW_RELEASES_MEMORY_TTL_MS,
        pool: fresh,
      };
      await Promise.allSettled([
        redisSetJson(dailyRedisKey, fresh, REDIS_CACHE_TTL_SECONDS),
        redisSetJson(latestRedisKey, fresh, REDIS_CACHE_TTL_SECONDS * 3),
      ]);
    }
    return fresh;
  }).catch(() => {});
}

export function startNewReleasesDailyScheduler(): void {
  // Warm daily NEW THIS WEEK 1.2s after boot and refresh every 12h in background
  setTimeout(() => {
    void getNewReleasesCatalog({ page: 1, limit: 20 }).catch(() => {});
  }, 1200);

  setInterval(() => {
    const dateKey = new Date().toISOString().slice(0, 10);
    triggerBackgroundNewReleasesRefresh(
      dateKey,
      `anibeats:new-releases:v1:${dateKey}`,
      'anibeats:new-releases:v1:latest'
    );
  }, 12 * 60 * 60 * 1000);
}

export async function getNewReleasesCatalog(opts: {
  page?: number;
  limit?: number;
}): Promise<NewReleasesPageResponse> {
  const page = Math.max(1, Math.floor(opts.page || 1));
  const limit = Math.min(40, Math.max(1, Math.floor(opts.limit || 20)));
  const dateKey = new Date().toISOString().slice(0, 10);
  const dailyRedisKey = `anibeats:new-releases:v1:${dateKey}`;
  const latestRedisKey = 'anibeats:new-releases:v1:latest';

  let pool: CachedNewReleasesPool | null = null;
  if (
    newReleasesMemoryCache &&
    newReleasesMemoryCache.expiresAt > Date.now() &&
    newReleasesMemoryCache.pool.songs.length > 0
  ) {
    pool = newReleasesMemoryCache.pool;
    // If day rolled over, return yesterday's memory pool immediately & refresh today in background
    if (pool.dateKey !== dateKey) {
      triggerBackgroundNewReleasesRefresh(dateKey, dailyRedisKey, latestRedisKey);
    }
  }

  if (!pool) {
    const redisDaily = await redisGetJson<CachedNewReleasesPool>(dailyRedisKey);
    if (redisDaily && Array.isArray(redisDaily.songs) && redisDaily.songs.length > 0) {
      pool = redisDaily;
      newReleasesMemoryCache = {
        expiresAt: Date.now() + NEW_RELEASES_MEMORY_TTL_MS,
        pool,
      };
    }
  }

  if (!pool) {
    // Stale-while-revalidate: serve latest cached pool immediately while rebuilding today's feed in background
    const staleLatest = await redisGetJson<CachedNewReleasesPool>(latestRedisKey);
    if (staleLatest && Array.isArray(staleLatest.songs) && staleLatest.songs.length >= 20) {
      pool = staleLatest;
      newReleasesMemoryCache = {
        expiresAt: Date.now() + 5 * 60 * 1000,
        pool,
      };
      triggerBackgroundNewReleasesRefresh(dateKey, dailyRedisKey, latestRedisKey);
    } else {
      pool = await withSingleFlight(`new-releases:${dateKey}`, async () => {
        const fresh = await buildDailyNewReleasesPool(dateKey);
        if (fresh.songs.length > 0) {
          newReleasesMemoryCache = {
            expiresAt: Date.now() + NEW_RELEASES_MEMORY_TTL_MS,
            pool: fresh,
          };
          await Promise.allSettled([
            redisSetJson(dailyRedisKey, fresh, REDIS_CACHE_TTL_SECONDS),
            redisSetJson(latestRedisKey, fresh, REDIS_CACHE_TTL_SECONDS * 3),
          ]);
        }
        return fresh;
      });
    }
  }

  const total = pool.songs.length;
  const totalPages = Math.max(1, Math.ceil(total / limit));
  const clampedPage = Math.min(page, totalPages);
  const offset = (clampedPage - 1) * limit;
  const pageSongs = pool.songs.slice(offset, offset + limit);

  return {
    songs: pageSongs,
    page: clampedPage,
    limit,
    total,
    totalPages,
    hasMore: offset + pageSongs.length < total,
    updatedAt: pool.updatedAt,
    updatedAgoLabel: formatUpdatedAgoLabel(pool.updatedAtMs),
    dateKey: pool.dateKey,
    sourcesActive: pool.sourcesActive,
  };
}
