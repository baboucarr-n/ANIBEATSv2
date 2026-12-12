import crypto from 'node:crypto';
import type { BeatsRoomKey } from '../src/data/beatsRoomsData.ts';
import { YOUTUBE_ROOMS_CATALOG } from '../src/data/youtubeRoomsCatalog.ts';
import type { LiveBeatsSong } from '../src/types/beatsLive.ts';
import {
  DEFAULT_VIBE_LEARNED_WEIGHTS,
  DEFAULT_VIBE_RULES,
  DEFAULT_VIBE_SLIDERS,
  VIBE_BACKGROUND_PRESET_IDS,
  VIBE_STYLE_KEYS,
  VIBE_STYLE_LABELS,
  type SavedVibePreset,
  type SharedVibeSnapshot,
  type VibeBackgroundPresetId,
  type VibeLabRules,
  type VibeLabUserProfile,
  type VibeLearnedWeights,
  type VibeMixResponse,
  type VibeMixSong,
  type VibeSliders,
  type VibeStyleBucketKey,
} from '../src/types/vibeLab.ts';
import {
  classifyRoomForSong,
  classifyVibeForSong,
  sanitizeHttpOrLocalUrl,
  searchSongsViaYtMusic,
} from './beatsLiveEngine.ts';
import {
  REDIS_CACHE_TTL_SECONDS,
  redisGetJson,
  redisSetJson,
  withSingleFlight,
} from './redisCache.ts';

const VIBE_POOL_CACHE_PREFIX = 'anibeats:vibe:pool:v1:';
const POOL_MEMORY_TTL_MS = 24 * 60 * 60 * 1000;
const AUDIUS_DISCOVERY_HOSTS = [
  'https://discoveryprovider.audius.co',
  'https://discoveryprovider2.audius.co',
];
const JUNK_TRACK_REGEX =
  /(\(\s*Genre\s*:|\bGenre\s*:|\bKaraoke\b|\b1\s*hour\b|\b10\s*hours\b|\bType Beat\b|\bFree Beat\b|\bRingtone\b|\b8d audio test\b|\blorem ipsum\b|\bpixabay\b)/i;

interface StyleBucketDefinition {
  key: VibeStyleBucketKey;
  room: BeatsRoomKey;
  ytQueries: string[];
  itunesQueries: string[];
  audiusQuery: string;
  jamendoTag: string;
  fallbackRooms: BeatsRoomKey[];
  /** Ideal slider signature for scoring each song */
  signature: VibeSliders;
}

const STYLE_BUCKETS: Record<VibeStyleBucketKey, StyleBucketDefinition> = {
  'fast-energy': {
    key: 'fast-energy',
    room: 'elsewhere',
    ytQueries: ['upbeat dance electronic hits 2025', 'high energy workout pop club anthems'],
    itunesQueries: ['dance workout hits', 'upbeat pop electronic'],
    audiusQuery: 'electronic house dance upbeat',
    jamendoTag: 'electronic',
    fallbackRooms: ['elsewhere', 'on-the-radar', 'african-music'],
    signature: { energy: 92, chill: 18, hype: 68, focus: 22, mood: 74 },
  },
  'hype-rap': {
    key: 'hype-rap',
    room: 'rap',
    ytQueries: ['hype hip hop rap bangers 2025', 'trap rap gym workout hits Drake Future Travis Scott'],
    itunesQueries: ['hip hop trap hits', 'rap bangers'],
    audiusQuery: 'hip hop trap rap',
    jamendoTag: 'hiphop',
    fallbackRooms: ['rap', 'on-the-radar'],
    signature: { energy: 86, chill: 14, hype: 96, focus: 18, mood: 58 },
  },
  'chill-lofi-soul': {
    key: 'chill-lofi-soul',
    room: 'lofi',
    ytQueries: ['chill lofi soul r&b late night vibes', 'smooth mellow neo soul Frank Ocean SZA'],
    itunesQueries: ['chill neo soul r&b', 'lofi chill beats'],
    audiusQuery: 'lofi chill soul',
    jamendoTag: 'chillout',
    fallbackRooms: ['lofi', 'rnb'],
    signature: { energy: 26, chill: 94, hype: 14, focus: 64, mood: 54 },
  },
  'focus-instrumental': {
    key: 'focus-instrumental',
    room: 'study-music',
    ytQueries: ['deep focus instrumental piano lofi study beats', 'modern classical ambient piano study'],
    itunesQueries: ['classical piano instrumental focus', 'study lofi instrumental'],
    audiusQuery: 'instrumental ambient piano study',
    jamendoTag: 'instrumental',
    fallbackRooms: ['study-music', 'classical-piano', 'lofi'],
    signature: { energy: 18, chill: 82, hype: 8, focus: 96, mood: 52 },
  },
  'sad-soul': {
    key: 'sad-soul',
    room: 'rnb',
    ytQueries: ['emotional slow soul r&b heartbreak ballads', 'late night melancholic r&b Giveon Daniel Caesar Brent Faiyaz'],
    itunesQueries: ['sad soul r&b ballads', 'slow emotional r&b'],
    audiusQuery: 'soul ballad mellow rnb',
    jamendoTag: 'soul',
    fallbackRooms: ['rnb', 'classical-piano'],
    signature: { energy: 22, chill: 72, hype: 10, focus: 40, mood: 10 },
  },
  'happy-afro-pop': {
    key: 'happy-afro-pop',
    room: 'african-music',
    ytQueries: ['afrobeats feel good hits Wizkid Burna Boy Asake Tems 2025', 'happy summer pop dancehall feel good anthems'],
    itunesQueries: ['afrobeats hits', 'feel good pop summer'],
    audiusQuery: 'afrobeats pop groove',
    jamendoTag: 'pop',
    fallbackRooms: ['african-music', 'elsewhere'],
    signature: { energy: 76, chill: 38, hype: 60, focus: 18, mood: 94 },
  },
};

interface CachedStylePool {
  key: VibeStyleBucketKey;
  songs: LiveBeatsSong[];
  sources: string[];
  updatedAtMs: number;
}

const poolMemoryCache = new Map<VibeStyleBucketKey, { expiresAt: number; pool: CachedStylePool }>();
let warmupStarted = false;

export function clampSliderValue(val: unknown, fallback = 50): number {
  const n = Number(val);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(0, Math.min(100, Math.round(n)));
}

export function clampVibeSliders(raw: Partial<VibeSliders> | Record<string, unknown> | null | undefined): VibeSliders {
  const src = raw && typeof raw === 'object' ? raw : {};
  return {
    energy: clampSliderValue((src as Record<string, unknown>).energy, DEFAULT_VIBE_SLIDERS.energy),
    chill: clampSliderValue((src as Record<string, unknown>).chill, DEFAULT_VIBE_SLIDERS.chill),
    hype: clampSliderValue((src as Record<string, unknown>).hype, DEFAULT_VIBE_SLIDERS.hype),
    focus: clampSliderValue((src as Record<string, unknown>).focus, DEFAULT_VIBE_SLIDERS.focus),
    mood: clampSliderValue((src as Record<string, unknown>).mood, DEFAULT_VIBE_SLIDERS.mood),
  };
}

export function sanitizeBackgroundPreset(raw: unknown): VibeBackgroundPresetId {
  const s = String(raw ?? '').trim().toLowerCase() as VibeBackgroundPresetId;
  if ((VIBE_BACKGROUND_PRESET_IDS as readonly string[]).includes(s)) {
    return s;
  }
  return 'night-city';
}

export function sanitizeStyleBucketKey(raw: unknown): VibeStyleBucketKey | null {
  const s = String(raw ?? '').trim().toLowerCase() as VibeStyleBucketKey;
  if ((VIBE_STYLE_KEYS as readonly string[]).includes(s)) {
    return s;
  }
  return null;
}

export function sanitizeLearnedWeights(raw: unknown): VibeLearnedWeights {
  const out: VibeLearnedWeights = { ...DEFAULT_VIBE_LEARNED_WEIGHTS };
  if (!raw || typeof raw !== 'object') return out;
  for (const key of VIBE_STYLE_KEYS) {
    const val = Number((raw as Record<string, unknown>)[key]);
    if (Number.isFinite(val)) {
      out[key] = Math.max(0.35, Math.min(1.85, Number(val.toFixed(3))));
    }
  }
  return out;
}

export function applyLearningSignal(
  current: VibeLearnedWeights,
  style: VibeStyleBucketKey,
  signal: 'skip' | 'boost'
): VibeLearnedWeights {
  const next = sanitizeLearnedWeights(current);
  const delta = signal === 'boost' ? 0.14 : -0.14;
  next[style] = Math.max(0.35, Math.min(1.85, Number((next[style] + delta).toFixed(3))));
  return next;
}

export function sanitizeVibeRules(raw: unknown): VibeLabRules {
  const src = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const hourRaw = Number(src.nightStartHour);
  const nightStartHour = Number.isFinite(hourRaw)
    ? Math.max(0, Math.min(23, Math.round(hourRaw)))
    : DEFAULT_VIBE_RULES.nightStartHour;
  return {
    nightAutoSwitchEnabled:
      typeof src.nightAutoSwitchEnabled === 'boolean'
        ? src.nightAutoSwitchEnabled
        : DEFAULT_VIBE_RULES.nightAutoSwitchEnabled,
    nightStartHour,
    nightVibeName:
      String(src.nightVibeName ?? DEFAULT_VIBE_RULES.nightVibeName)
        .trim()
        .slice(0, 48) || DEFAULT_VIBE_RULES.nightVibeName,
    nightVibeId:
      typeof src.nightVibeId === 'string' && src.nightVibeId.trim()
        ? src.nightVibeId.trim().slice(0, 48)
        : undefined,
    studyModeAutoSwitchEnabled:
      typeof src.studyModeAutoSwitchEnabled === 'boolean'
        ? src.studyModeAutoSwitchEnabled
        : DEFAULT_VIBE_RULES.studyModeAutoSwitchEnabled,
  };
}

export function sanitizeSavedVibes(raw: unknown): SavedVibePreset[] {
  if (!Array.isArray(raw)) return [];
  const out: SavedVibePreset[] = [];
  const seenIds = new Set<string>();
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const rec = item as Record<string, unknown>;
    const id = String(rec.id ?? '').trim().replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 40);
    const name = String(rec.name ?? '').trim().slice(0, 48);
    if (!id || !name || seenIds.has(id)) continue;
    seenIds.add(id);

    const rawCovers = Array.isArray(rec.coverUrls) ? rec.coverUrls : [];
    const coverUrls = rawCovers
      .map((u) => sanitizeHttpOrLocalUrl(u))
      .filter(Boolean)
      .slice(0, 4);

    const nowIso = new Date().toISOString();
    out.push({
      id,
      name,
      sliders: clampVibeSliders(rec.sliders as Partial<VibeSliders>),
      background: sanitizeBackgroundPreset(rec.background),
      coverUrls,
      createdAt: typeof rec.createdAt === 'string' && rec.createdAt ? rec.createdAt.slice(0, 40) : nowIso,
      updatedAt: typeof rec.updatedAt === 'string' && rec.updatedAt ? rec.updatedAt.slice(0, 40) : nowIso,
    });
    if (out.length >= 10) break;
  }
  return out;
}

export function sanitizeVibeLabProfile(
  username: string,
  raw: unknown,
  existing?: VibeLabUserProfile
): VibeLabUserProfile {
  const src = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const safeUser = username.trim().slice(0, 48) || 'guest';
  const activeName =
    String(src.activeName ?? existing?.activeName ?? 'My Vibe')
      .trim()
      .slice(0, 48) || 'My Vibe';
  return {
    username: safeUser,
    activeName,
    activeSliders: clampVibeSliders((src.activeSliders as Partial<VibeSliders>) ?? existing?.activeSliders),
    activeBackground: sanitizeBackgroundPreset(src.activeBackground ?? existing?.activeBackground),
    savedVibes:
      src.savedVibes !== undefined
        ? sanitizeSavedVibes(src.savedVibes)
        : existing?.savedVibes ?? [],
    rules: src.rules !== undefined ? sanitizeVibeRules(src.rules) : existing?.rules ?? { ...DEFAULT_VIBE_RULES },
    learnedWeights:
      src.learnedWeights !== undefined
        ? sanitizeLearnedWeights(src.learnedWeights)
        : existing?.learnedWeights ?? { ...DEFAULT_VIBE_LEARNED_WEIGHTS },
    skipCount: Math.max(0, Math.min(100000, Math.round(Number(src.skipCount ?? existing?.skipCount ?? 0) || 0))),
    boostCount: Math.max(0, Math.min(100000, Math.round(Number(src.boostCount ?? existing?.boostCount ?? 0) || 0))),
    updatedAt: new Date().toISOString(),
  };
}

export function isValidShareCode(code: unknown): code is string {
  return typeof code === 'string' && /^[a-zA-Z0-9_-]{4,24}$/.test(code);
}

export function createShareCode(): string {
  return crypto.randomBytes(5).toString('base64url').slice(0, 7);
}

export function sanitizeSharedVibeSnapshot(input: {
  code: string;
  name: unknown;
  sliders: unknown;
  background: unknown;
  coverUrls: unknown;
  createdBy: unknown;
}): SharedVibeSnapshot {
  const covers = Array.isArray(input.coverUrls)
    ? input.coverUrls
        .map((u) => sanitizeHttpOrLocalUrl(u))
        .filter(Boolean)
        .slice(0, 4)
    : [];
  return {
    code: input.code,
    name: String(input.name ?? 'Shared Vibe').trim().slice(0, 48) || 'Shared Vibe',
    sliders: clampVibeSliders(input.sliders as Partial<VibeSliders>),
    background: sanitizeBackgroundPreset(input.background),
    coverUrls: covers,
    createdBy: String(input.createdBy ?? 'Listener').trim().slice(0, 40) || 'Listener',
    createdAt: new Date().toISOString(),
  };
}

function normalizeDedupKey(title: string, artist: string): string {
  const clean = (s: string) =>
    s
      .toLowerCase()
      .replace(/\([^)]*(feat|ft\.|with|official|remix|live|version|explicit|audio|video)[^)]*\)/gi, ' ')
      .replace(/\[[^\]]*(official|audio|video|explicit|lyric)[^\]]*\]/gi, ' ')
      .replace(/\s+(feat\.?|ft\.?)\s+.+$/i, '')
      .replace(/[^a-z0-9]/g, '');
  const t = clean(title);
  const a = clean(artist);
  if (!t) return '';
  return `${a}::${t}`;
}

function makeVibeSongId(prefix: string, title: string, artist: string, ext?: string): string {
  if (ext) {
    const safe = ext.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 28);
    if (safe) return `${prefix}-${safe}`;
  }
  const h = crypto
    .createHash('sha1')
    .update(`${prefix}:${title.toLowerCase()}:${artist.toLowerCase()}`)
    .digest('hex')
    .slice(0, 12);
  return `${prefix}-${h}`;
}

function cleanTrackText(raw: unknown): string {
  return String(raw ?? '')
    .replace(/\(\s*Genre\s*:[^)]*\)/gi, ' ')
    .replace(/\[\s*Genre\s*:[^\]]*\]/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function isGoodVibeTrack(title: string, artist: string): boolean {
  if (!title || !artist) return false;
  if (title.length < 2 || artist.length < 2) return false;
  if (JUNK_TRACK_REGEX.test(title) || JUNK_TRACK_REGEX.test(artist)) return false;
  if (artist.toLowerCase() === 'unknown' || artist.toLowerCase() === 'unknown artist') return false;
  return true;
}

function upscaleCover(rawUrl: string, ytId?: string): string {
  const safe = sanitizeHttpOrLocalUrl(rawUrl);
  if (safe) {
    if (safe.includes('mzstatic.com') && /\d+x\d+bb/.test(safe)) {
      return safe.replace(/\d+x\d+bb/g, '300x300bb');
    }
    if (safe.includes('googleusercontent.com') && /=w\d+-h\d+/.test(safe)) {
      return safe.replace(/=w\d+-h\d+[^"'\s]*/g, '=w360-h360-l90-rj');
    }
    return safe;
  }
  if (ytId && /^[A-Za-z0-9_-]{11}$/.test(ytId)) {
    return `https://i.ytimg.com/vi/${encodeURIComponent(ytId)}/mqdefault.jpg`;
  }
  return '';
}

async function fetchItunesVibeTracks(
  query: string,
  room: BeatsRoomKey,
  limit = 22,
  timeoutMs = 2400
): Promise<LiveBeatsSong[]> {
  try {
    const url = new URL('https://itunes.apple.com/search');
    url.searchParams.set('term', query);
    url.searchParams.set('entity', 'song');
    url.searchParams.set('limit', String(Math.min(40, limit)));
    url.searchParams.set('explicit', 'Yes');

    const res = await fetch(url.toString(), {
      headers: { Accept: 'application/json' },
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!res.ok) return [];
    const json = (await res.json()) as { results?: Array<Record<string, unknown>> };
    const rows = Array.isArray(json.results) ? json.results : [];
    const out: LiveBeatsSong[] = [];
    const seen = new Set<string>();

    rows.forEach((it, idx) => {
      const title = cleanTrackText(it.trackName);
      const artist = cleanTrackText(it.artistName);
      if (!isGoodVibeTrack(title, artist)) return;
      const coverUrl = upscaleCover(String(it.artworkUrl100 ?? it.artworkUrl60 ?? ''));
      if (!coverUrl) return;
      const dedup = normalizeDedupKey(title, artist);
      if (!dedup || seen.has(dedup)) return;
      seen.add(dedup);

      const previewUrl = sanitizeHttpOrLocalUrl(it.previewUrl);
      const durationMs = Number(it.trackTimeMillis ?? 0);
      out.push({
        id: makeVibeSongId('vit', title, artist, String(it.trackId ?? '')),
        title,
        artist,
        cover_url: coverUrl,
        room: classifyRoomForSong(title, artist, String(it.primaryGenreName ?? '')) || room,
        vibe: classifyVibeForSong(room, title, String(it.primaryGenreName ?? '')),
        preview_url: previewUrl || undefined,
        credit: `Music by ${artist}`,
        sourceProvider: 'itunes',
        rankScore: 86 - idx,
        durationSec: durationMs > 0 ? Math.round(durationMs / 1000) : undefined,
        inDb: false,
      });
    });

    return out;
  } catch {
    return [];
  }
}

async function fetchAudiusVibeTracks(
  query: string,
  room: BeatsRoomKey,
  limit = 14,
  timeoutMs = 2400
): Promise<LiveBeatsSong[]> {
  for (const host of AUDIUS_DISCOVERY_HOSTS) {
    try {
      const url = new URL(`${host}/v1/tracks/search`);
      url.searchParams.set('query', query);
      url.searchParams.set('app_name', 'ANIBEATS');
      url.searchParams.set('limit', String(limit));

      const res = await fetch(url.toString(), {
        headers: { Accept: 'application/json' },
        signal: AbortSignal.timeout(timeoutMs),
      });
      if (!res.ok) continue;
      const json = (await res.json()) as {
        data?: Array<{
          id?: string;
          title?: string;
          duration?: number;
          genre?: string;
          is_streamable?: boolean;
          user?: { name?: string };
          artwork?: { '480x480'?: string; '150x150'?: string };
        }>;
      };
      const rows = Array.isArray(json.data) ? json.data : [];
      const out: LiveBeatsSong[] = [];
      const seen = new Set<string>();

      rows.forEach((item, idx) => {
        if (item.is_streamable === false) return;
        const trackId = String(item.id ?? '').trim();
        if (!trackId || !/^[a-zA-Z0-9_-]{1,32}$/.test(trackId)) return;
        const title = cleanTrackText(item.title);
        const artist = cleanTrackText(item.user?.name);
        if (!isGoodVibeTrack(title, artist)) return;
        const coverUrl = upscaleCover(item.artwork?.['480x480'] || item.artwork?.['150x150'] || '');
        if (!coverUrl) return;
        const dedup = normalizeDedupKey(title, artist);
        if (!dedup || seen.has(dedup)) return;
        seen.add(dedup);

        const streamUrl = `/api/beats/audius-stream/${encodeURIComponent(trackId)}`;
        out.push({
          id: makeVibeSongId('vaud', title, artist, trackId),
          title,
          artist,
          cover_url: coverUrl,
          room,
          vibe: classifyVibeForSong(room, title, item.genre || ''),
          audio_url: streamUrl,
          preview_url: streamUrl,
          downloadAllowed: true,
          downloadUrl: streamUrl,
          isFreeLibraryPocket: true,
          credit: `Music by ${artist} · via Audius`,
          sourceProvider: 'audius',
          rankScore: 84 - idx,
          durationSec: Number(item.duration || 0) || undefined,
          inDb: false,
        });
      });

      if (out.length > 0) return out;
    } catch {
      // try next discovery host
    }
  }
  return [];
}

async function fetchJamendoVibeTracks(
  tag: string,
  room: BeatsRoomKey,
  limit = 12,
  timeoutMs = 2200
): Promise<LiveBeatsSong[]> {
  const clientId = process.env.JAMENDO_CLIENT_ID?.trim();
  if (!clientId) return [];
  try {
    const url = new URL('https://api.jamendo.com/v3.0/tracks/');
    url.searchParams.set('client_id', clientId);
    url.searchParams.set('format', 'json');
    url.searchParams.set('limit', String(limit));
    url.searchParams.set('fuzzytags', tag);
    url.searchParams.set('order', 'popularity_week');
    url.searchParams.set('audioformat', 'mp32');

    const res = await fetch(url.toString(), {
      headers: { Accept: 'application/json' },
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!res.ok) return [];
    const json = (await res.json()) as {
      results?: Array<{
        id?: string;
        name?: string;
        artist_name?: string;
        duration?: number;
        image?: string;
        album_image?: string;
        audio?: string;
        audiodownload?: string;
        audiodownload_allowed?: boolean;
      }>;
    };
    const rows = Array.isArray(json.results) ? json.results : [];
    const out: LiveBeatsSong[] = [];
    const seen = new Set<string>();

    rows.forEach((item, idx) => {
      const title = cleanTrackText(item.name);
      const artist = cleanTrackText(item.artist_name);
      if (!isGoodVibeTrack(title, artist)) return;
      const coverUrl = upscaleCover(item.album_image || item.image || '');
      const audioUrl = sanitizeHttpOrLocalUrl(item.audio);
      if (!coverUrl || !audioUrl) return;
      const dedup = normalizeDedupKey(title, artist);
      if (!dedup || seen.has(dedup)) return;
      seen.add(dedup);

      out.push({
        id: makeVibeSongId('vjam', title, artist, String(item.id ?? '')),
        title,
        artist,
        cover_url: coverUrl,
        room,
        vibe: classifyVibeForSong(room, title, tag),
        audio_url: audioUrl,
        preview_url: audioUrl,
        downloadAllowed: item.audiodownload_allowed !== false,
        downloadUrl: sanitizeHttpOrLocalUrl(item.audiodownload) || audioUrl,
        isFreeLibraryPocket: true,
        credit: `Music by ${artist} · via Jamendo CC`,
        sourceProvider: 'jamendo',
        rankScore: 82 - idx,
        durationSec: Number(item.duration || 0) || undefined,
        inDb: false,
      });
    });

    return out;
  } catch {
    return [];
  }
}

function buildCuratedFallbackForBucket(def: StyleBucketDefinition): LiveBeatsSong[] {
  const out: LiveBeatsSong[] = [];
  const seen = new Set<string>();
  for (const roomKey of def.fallbackRooms) {
    const items = YOUTUBE_ROOMS_CATALOG[roomKey] ?? [];
    for (const item of items) {
      const title = cleanTrackText(item.title);
      const artist = cleanTrackText(item.artist);
      if (!isGoodVibeTrack(title, artist)) continue;
      const dedup = normalizeDedupKey(title, artist);
      if (!dedup || seen.has(dedup)) continue;
      seen.add(dedup);

      const ytId = item.youtubeVideoId;
      const coverUrl = upscaleCover(
        ytId ? `https://i.ytimg.com/vi/${encodeURIComponent(ytId)}/mqdefault.jpg` : '',
        ytId
      );
      if (!coverUrl) continue;

      out.push({
        id: makeVibeSongId('vcur', title, artist, ytId),
        title,
        artist,
        cover_url: coverUrl,
        room: roomKey,
        vibe: classifyVibeForSong(roomKey, title),
        youtube_id: ytId,
        credit: `Music by ${artist}`,
        sourceProvider: 'curated',
        rankScore: 76,
        inDb: true,
      });
    }
  }
  return out;
}

async function fetchFreshStylePool(bucketKey: VibeStyleBucketKey): Promise<CachedStylePool> {
  const def = STYLE_BUCKETS[bucketKey];
  const tasks: Promise<LiveBeatsSong[]>[] = [
    ...def.ytQueries.map((q) => searchSongsViaYtMusic(q, 24, def.room).catch(() => [])),
    ...def.itunesQueries.map((q) => fetchItunesVibeTracks(q, def.room, 20, 2400)),
    fetchAudiusVibeTracks(def.audiusQuery, def.room, 14, 2400),
    fetchJamendoVibeTracks(def.jamendoTag, def.room, 12, 2200),
  ];

  const settled = await Promise.all(tasks);
  const ytSongs = [...(settled[0] ?? []), ...(settled[1] ?? [])];
  const itunesSongs = [...(settled[2] ?? []), ...(settled[3] ?? [])];
  const audiusSongs = settled[4] ?? [];
  const jamendoSongs = settled[5] ?? [];
  const curatedFallback = buildCuratedFallbackForBucket(def);

  const sources = new Set<string>();
  if (ytSongs.length > 0) sources.add('ytmusic');
  if (itunesSongs.length > 0) sources.add('itunes');
  if (audiusSongs.length > 0) sources.add('audius');
  if (jamendoSongs.length > 0) sources.add('jamendo');
  if (curatedFallback.length > 0) sources.add('curated');

  // Interleave sources so every pool has diverse playable tracks (YouTube Music + iTunes + Audius + Jamendo)
  const merged: LiveBeatsSong[] = [];
  const seenDedup = new Set<string>();
  const seenIds = new Set<string>();

  const pushUnique = (list: LiveBeatsSong[]) => {
    for (const song of list) {
      if (!song.title || !song.artist || !song.cover_url) continue;
      if (JUNK_TRACK_REGEX.test(song.title) || JUNK_TRACK_REGEX.test(song.artist)) continue;
      const dedup = normalizeDedupKey(song.title, song.artist);
      if (!dedup || seenDedup.has(dedup) || seenIds.has(song.id)) continue;
      seenDedup.add(dedup);
      seenIds.add(song.id);
      merged.push(song);
    }
  };

  // Prioritize YouTube Music (direct video ID), Audius/Jamendo (direct full CC stream), iTunes, then curated bank
  pushUnique(ytSongs);
  pushUnique(audiusSongs);
  pushUnique(jamendoSongs);
  pushUnique(itunesSongs);
  pushUnique(curatedFallback);

  const pool: CachedStylePool = {
    key: bucketKey,
    songs: merged.slice(0, 90),
    sources: Array.from(sources),
    updatedAtMs: Date.now(),
  };

  poolMemoryCache.set(bucketKey, {
    expiresAt: Date.now() + POOL_MEMORY_TTL_MS,
    pool,
  });

  if (pool.songs.length >= 15) {
    void redisSetJson(`${VIBE_POOL_CACHE_PREFIX}${bucketKey}`, pool, REDIS_CACHE_TTL_SECONDS).catch(
      () => {}
    );
  }

  return pool;
}

async function getStylePool(
  bucketKey: VibeStyleBucketKey,
  allowFastFallback = false
): Promise<{ pool: CachedStylePool; fromCache: boolean }> {
  const now = Date.now();
  const mem = poolMemoryCache.get(bucketKey);
  if (mem && mem.expiresAt > now && mem.pool.songs.length >= 12) {
    return { pool: mem.pool, fromCache: true };
  }

  const redisHit = await redisGetJson<CachedStylePool>(`${VIBE_POOL_CACHE_PREFIX}${bucketKey}`);
  if (redisHit && Array.isArray(redisHit.songs) && redisHit.songs.length >= 12) {
    poolMemoryCache.set(bucketKey, {
      expiresAt: now + POOL_MEMORY_TTL_MS,
      pool: redisHit,
    });
    return { pool: redisHit, fromCache: true };
  }

  const liveFetch = withSingleFlight(`vibe-pool:${bucketKey}`, () => fetchFreshStylePool(bucketKey));

  if (allowFastFallback) {
    // Give external fetch up to 700ms; if still warming, return instant curated fallback while live fetch caches in background
    const raced = await Promise.race<CachedStylePool | null>([
      liveFetch.catch(() => null),
      new Promise<null>((resolve) => setTimeout(() => resolve(null), 700)),
    ]);
    if (raced && raced.songs.length > 0) {
      return { pool: raced, fromCache: false };
    }
    const fallbackSongs = buildCuratedFallbackForBucket(STYLE_BUCKETS[bucketKey]);
    return {
      pool: {
        key: bucketKey,
        songs: fallbackSongs,
        sources: ['curated'],
        updatedAtMs: now,
      },
      fromCache: false,
    };
  }

  const fresh = await liveFetch;
  return { pool: fresh, fromCache: false };
}

export async function warmVibeLabPoolsInBackground(): Promise<void> {
  if (warmupStarted) return;
  warmupStarted = true;
  // Warm in 2 gentle batches of 3 so boot stays light and Redis fills in ~2 seconds
  const batchA: VibeStyleBucketKey[] = ['hype-rap', 'chill-lofi-soul', 'happy-afro-pop'];
  const batchB: VibeStyleBucketKey[] = ['fast-energy', 'focus-instrumental', 'sad-soul'];
  await Promise.allSettled(batchA.map((k) => getStylePool(k, false)));
  await Promise.allSettled(batchB.map((k) => getStylePool(k, false)));
}

const VIBE_COMBO_CACHE_PREFIX = 'anibeats:vibe:combo:v2:';

interface CachedVibeComboPool {
  comboKey: string;
  dominantStyles: VibeStyleBucketKey[];
  songs: Array<{
    song: LiveBeatsSong;
    style: VibeStyleBucketKey;
  }>;
  sources: string[];
  updatedAtMs: number;
}

const comboMemoryCache = new Map<string, { expiresAt: number; pool: CachedVibeComboPool }>();

function quantizeSliderStep(value: number): number {
  return Math.max(0, Math.min(100, Math.round(value / 10) * 10));
}

function buildVibeComboCacheKey(sliders: VibeSliders): string {
  return `e${quantizeSliderStep(sliders.energy)}-c${quantizeSliderStep(sliders.chill)}-h${quantizeSliderStep(sliders.hype)}-f${quantizeSliderStep(sliders.focus)}-m${quantizeSliderStep(sliders.mood)}`;
}

function buildDynamicComboQuery(sliders: VibeSliders, topStyle: VibeStyleBucketKey): {
  query: string;
  room: BeatsRoomKey;
} {
  const parts: string[] = [];
  if (sliders.hype >= 72) parts.push('hype rap trap bangers');
  else if (sliders.focus >= 72) parts.push('deep focus instrumental study');
  else if (sliders.chill >= 72) parts.push('chill lofi mellow soul');
  else if (sliders.energy >= 72) parts.push('fast tempo upbeat dance');

  if (sliders.mood <= 30) parts.push('sad slow emotional r&b');
  else if (sliders.mood >= 72) parts.push('happy afrobeats feel good pop');

  if (sliders.energy <= 28 && !parts.some((p) => p.includes('slow') || p.includes('chill'))) {
    parts.push('slow mellow late night');
  }
  if (sliders.focus >= 65 && sliders.chill >= 65 && !parts.some((p) => p.includes('piano'))) {
    parts.push('piano lofi beats');
  }

  const fallbackQuery = STYLE_BUCKETS[topStyle].ytQueries[0] || 'trending music hits';
  const query = parts.length > 0 ? parts.slice(0, 2).join(' ') : fallbackQuery;
  return { query, room: STYLE_BUCKETS[topStyle].room };
}

/**
 * Compute sharply responsive normalized demand weights for each of the 6 musical style buckets
 * from the 5 live Vibe sliders (0-100) multiplied by user's learned taste weights.
 */
function computeStyleDemand(
  sliders: VibeSliders,
  learnedWeights: VibeLearnedWeights
): Record<VibeStyleBucketKey, number> {
  const e = sliders.energy / 100;
  const c = sliders.chill / 100;
  const h = sliders.hype / 100;
  const f = sliders.focus / 100;
  const happy = sliders.mood / 100;
  const sad = 1 - happy;

  // Sharp contrast so moving any slider immediately transforms the genre & mood mix
  const raw: Record<VibeStyleBucketKey, number> = {
    'fast-energy': Math.pow(Math.max(0.01, e * 0.85 + happy * 0.12 + h * 0.08 - c * 0.32 - f * 0.2), 2.35),
    'hype-rap': Math.pow(Math.max(0.01, h * 0.88 + e * 0.2 - f * 0.35 - c * 0.25), 2.45),
    'chill-lofi-soul': Math.pow(Math.max(0.01, c * 0.82 + f * 0.16 + (1 - e) * 0.14 - h * 0.32), 2.35),
    'focus-instrumental': Math.pow(Math.max(0.01, f * 0.9 + c * 0.18 - h * 0.4 - e * 0.2), 2.5),
    'sad-soul': Math.pow(Math.max(0.01, sad * 0.86 + c * 0.18 + (1 - e) * 0.1 - h * 0.3 - happy * 0.25), 2.4),
    'happy-afro-pop': Math.pow(Math.max(0.01, happy * 0.86 + e * 0.18 + h * 0.08 - f * 0.28 - sad * 0.25), 2.35),
  };

  let sum = 0;
  const weighted = {} as Record<VibeStyleBucketKey, number>;
  for (const key of VIBE_STYLE_KEYS) {
    const val = Math.max(0.002, raw[key] * (learnedWeights[key] ?? 1));
    weighted[key] = val;
    sum += val;
  }
  for (const key of VIBE_STYLE_KEYS) {
    weighted[key] = weighted[key] / (sum || 1);
  }
  return weighted;
}

function hashToUnitFloat(seed: string, input: string): number {
  const digest = crypto.createHash('sha1').update(`${seed}|${input}`).digest();
  const num = digest.readUInt32BE(0);
  return num / 0xffffffff;
}

function computeSongMatchPct(sliders: VibeSliders, style: VibeStyleBucketKey, jitter: number): number {
  const sig = STYLE_BUCKETS[style].signature;
  const diff =
    Math.abs(sliders.energy - sig.energy) +
    Math.abs(sliders.chill - sig.chill) +
    Math.abs(sliders.hype - sig.hype) +
    Math.abs(sliders.focus - sig.focus) +
    Math.abs(sliders.mood - sig.mood);
  const similarity = Math.max(0, 1 - diff / 420);
  return Math.max(68, Math.min(99, Math.round(72 + similarity * 24 + jitter * 3)));
}

async function buildOrGetVibeComboPool(
  sliders: VibeSliders,
  sortedBuckets: VibeStyleBucketKey[],
  demand: Record<VibeStyleBucketKey, number>
): Promise<{ pool: CachedVibeComboPool; fromCache: boolean }> {
  const comboKey = buildVibeComboCacheKey(sliders);
  const cacheKey = `${VIBE_COMBO_CACHE_PREFIX}${comboKey}`;
  const now = Date.now();

  const memHit = comboMemoryCache.get(comboKey);
  if (memHit && memHit.expiresAt > now && memHit.pool.songs.length >= 40) {
    return { pool: memHit.pool, fromCache: true };
  }

  const redisHit = await redisGetJson<CachedVibeComboPool>(cacheKey);
  if (redisHit && Array.isArray(redisHit.songs) && redisHit.songs.length >= 40) {
    comboMemoryCache.set(comboKey, {
      expiresAt: now + POOL_MEMORY_TTL_MS,
      pool: redisHit,
    });
    return { pool: redisHit, fromCache: true };
  }

  const buildCombo = async (): Promise<CachedVibeComboPool> => {
    const topStyle = sortedBuckets[0];
    const dynamicTarget = buildDynamicComboQuery(sliders, topStyle);

    // Fetch base style pools + targeted slider-combo search in parallel (strict fast timeout for sub-1s UX)
    const [poolResults, comboYt, comboItunes] = await Promise.all([
      Promise.all(
        VIBE_STYLE_KEYS.map(async (key) => ({
          key,
          ...(await getStylePool(key, true)),
        }))
      ),
      Promise.race<LiveBeatsSong[]>([
        searchSongsViaYtMusic(dynamicTarget.query, 24, dynamicTarget.room).catch(() => []),
        new Promise<LiveBeatsSong[]>((resolve) => setTimeout(() => resolve([]), 650)),
      ]),
      Promise.race<LiveBeatsSong[]>([
        fetchItunesVibeTracks(dynamicTarget.query, dynamicTarget.room, 20, 650).catch(() => []),
        new Promise<LiveBeatsSong[]>((resolve) => setTimeout(() => resolve([]), 650)),
      ]),
    ]);

    const sources = new Set<string>();
    const combined: Array<{ song: LiveBeatsSong; style: VibeStyleBucketKey }> = [];
    const seenDedup = new Set<string>();
    const seenIds = new Set<string>();

    const pushCandidate = (song: LiveBeatsSong, style: VibeStyleBucketKey) => {
      if (!song?.id || !song.title || !song.artist || !song.cover_url) return;
      if (JUNK_TRACK_REGEX.test(song.title) || JUNK_TRACK_REGEX.test(song.artist)) return;
      const dedup = normalizeDedupKey(song.title, song.artist);
      if (!dedup || seenDedup.has(dedup) || seenIds.has(song.id)) return;
      seenDedup.add(dedup);
      seenIds.add(song.id);
      combined.push({ song, style });
    };

    if (comboYt.length > 0) sources.add('ytmusic');
    if (comboItunes.length > 0) sources.add('itunes');
    comboYt.forEach((s) => pushCandidate(s, topStyle));
    comboItunes.forEach((s) => pushCandidate(s, topStyle));

    const poolsByStyle = {} as Record<VibeStyleBucketKey, LiveBeatsSong[]>;
    for (const res of poolResults) {
      poolsByStyle[res.key] = res.pool.songs;
      res.pool.sources.forEach((src) => sources.add(src));
    }

    // Pull rich depth from each style proportional to the slider demand (up to 160 unique songs per combo)
    for (const style of sortedBuckets) {
      const weight = demand[style];
      const bucketCap = Math.max(8, Math.round(weight * 150));
      const list = poolsByStyle[style] ?? [];
      for (const song of list.slice(0, bucketCap)) {
        pushCandidate(song, style);
      }
    }

    const comboPool: CachedVibeComboPool = {
      comboKey,
      dominantStyles: sortedBuckets.slice(0, 3),
      songs: combined.slice(0, 180),
      sources: Array.from(sources),
      updatedAtMs: Date.now(),
    };

    if (comboPool.songs.length >= 25) {
      if (comboMemoryCache.size > 150) {
        const oldestKey = comboMemoryCache.keys().next().value;
        if (oldestKey) comboMemoryCache.delete(oldestKey);
      }
      comboMemoryCache.set(comboKey, {
        expiresAt: Date.now() + POOL_MEMORY_TTL_MS,
        pool: comboPool,
      });
      void redisSetJson(cacheKey, comboPool, REDIS_CACHE_TTL_SECONDS).catch(() => {});
    }

    return comboPool;
  };

  const built = await withSingleFlight(`vibe-combo:${comboKey}`, buildCombo);
  return { pool: built, fromCache: false };
}

export async function generateVibeMix(opts: {
  sliders: VibeSliders;
  seed?: string;
  excludeIds?: string[];
  limit?: number;
  learnedWeights?: VibeLearnedWeights;
}): Promise<VibeMixResponse> {
  const startedAt = Date.now();
  const sliders = clampVibeSliders(opts.sliders);
  const learnedWeights = sanitizeLearnedWeights(opts.learnedWeights);
  const limit = Math.max(5, Math.min(30, Number(opts.limit ?? 20) || 20));
  const seed =
    String(opts.seed ?? '')
      .trim()
      .replace(/[^a-zA-Z0-9_-]/g, '')
      .slice(0, 40) || `v${Date.now().toString(36)}-${crypto.randomBytes(3).toString('hex')}`;
  const excludeSet = new Set(
    (opts.excludeIds ?? [])
      .map((id) => String(id).trim())
      .filter(Boolean)
      .slice(0, 200)
  );

  const demand = computeStyleDemand(sliders, learnedWeights);
  const sortedBuckets = [...VIBE_STYLE_KEYS].sort((a, b) => demand[b] - demand[a]);
  const dominantStyles = sortedBuckets.slice(0, 3);

  // Pull the 24h Redis-cached candidate pool tailored to this exact slider vibe combo
  const { pool: comboPool, fromCache } = await buildOrGetVibeComboPool(
    sliders,
    sortedBuckets,
    demand
  );

  interface ScoredCandidate {
    song: LiveBeatsSong;
    style: VibeStyleBucketKey;
    score: number;
    jitter: number;
    matchPct: number;
    excluded: boolean;
  }

  const candidates: ScoredCandidate[] = [];
  const seenDedup = new Set<string>();

  for (const entry of comboPool.songs) {
    const { song, style } = entry;
    const dedup = normalizeDedupKey(song.title, song.artist);
    if (!dedup || seenDedup.has(dedup)) continue;
    seenDedup.add(dedup);

    const bucketWeight = demand[style];
    const jitter = hashToUnitFloat(seed, `${song.id}:${style}`);
    const playableBonus = song.youtube_id || song.audio_url ? 0.06 : 0.01;
    // Strong seed jitter inside each style bucket ensures Fresh 20 ALWAYS deals a brand-new set
    // while quotas enforce the exact slider proportions
    const score = bucketWeight * 0.52 + jitter * 0.42 + playableBonus;
    const matchPct = computeSongMatchPct(sliders, style, jitter);
    candidates.push({
      song,
      style,
      score,
      jitter,
      matchPct,
      excluded: excludeSet.has(song.id),
    });
  }

  // Partition fresh (not in excludeSet) first, excluded only as last resort
  const freshPool = candidates.filter((c) => !c.excluded);
  const recycledPool = candidates.filter((c) => c.excluded).sort((a, b) => b.score - a.score);

  const selected: VibeMixSong[] = [];
  const selectedIds = new Set<string>();
  const artistCounts = new Map<string, number>();

  const tryPick = (cand: ScoredCandidate, maxPerArtist: number): boolean => {
    if (selectedIds.has(cand.song.id)) return false;
    const artistKey = cand.song.artist.toLowerCase().trim();
    const count = artistCounts.get(artistKey) ?? 0;
    if (count >= maxPerArtist) return false;

    selectedIds.add(cand.song.id);
    artistCounts.set(artistKey, count + 1);
    selected.push({
      ...cand.song,
      vibeStyle: cand.style,
      vibeStyleLabel: VIBE_STYLE_LABELS[cand.style],
      vibeMatchPct: cand.matchPct,
    });
    return true;
  };

  // Phase 1: Strictly allocate tracks per style bucket proportional to slider demand (0 allowed for low sliders!)
  // Inside each style bucket, rank primarily by seed jitter so Fresh 20 deals completely fresh matching songs
  for (const style of sortedBuckets) {
    const weight = demand[style];
    if (weight < 0.045) continue;
    const quota = Math.max(1, Math.round(weight * limit));
    const bucketFresh = freshPool
      .filter((c) => c.style === style)
      .sort((a, b) => b.jitter - a.jitter);
    let pickedForStyle = 0;
    for (const cand of bucketFresh) {
      if (selected.length >= limit || pickedForStyle >= quota) break;
      if (tryPick(cand, 2)) {
        pickedForStyle += 1;
      }
    }
  }

  // Phase 2: Fill remaining slots from highest-scoring fresh candidates across active styles
  const remainingFresh = [...freshPool].sort((a, b) => b.score - a.score);
  for (const cand of remainingFresh) {
    if (selected.length >= limit) break;
    tryPick(cand, 2);
  }

  // Phase 3: Relax artist cap if needed, then recycled pool only if entire combo pool was exhausted
  for (const cand of remainingFresh) {
    if (selected.length >= limit) break;
    tryPick(cand, 4);
  }
  for (const cand of recycledPool) {
    if (selected.length >= limit) break;
    tryPick(cand, 3);
  }

  // Interleave final 20 tracks cleanly by seed so top tracks feel dynamic and non-repetitive
  const paced = selected
    .map((song) => ({
      song,
      paceKey:
        (song.vibeStyle === dominantStyles[0] ? 0 : 0.35) +
        hashToUnitFloat(`${seed}:order`, song.id),
    }))
    .sort((a, b) => a.paceKey - b.paceKey)
    .map((item) => item.song);

  const nextSeed = crypto
    .createHash('sha1')
    .update(
      `${seed}:${sliders.energy}:${sliders.chill}:${sliders.hype}:${sliders.focus}:${sliders.mood}:${paced[0]?.id ?? ''}:${Date.now()}`
    )
    .digest('hex')
    .slice(0, 12);

  return {
    songs: paced,
    seed,
    nextSeed,
    dominantStyles,
    sourcesActive: comboPool.sources,
    elapsedMs: Date.now() - startedAt,
    cached: fromCache,
    learnedWeights,
  };
}

