import type { BeatsRoomKey } from '../data/beatsRoomsData';
import { YOUTUBE_ROOMS_CATALOG } from '../data/youtubeRoomsCatalog';
import { VAULT_TRACK_BANK, searchLocalVaultSongs } from '../data/vaultData';
import { buildBeatsSonicQueue } from './beatsQueueBuilder';
import type {
  LiveBeatsSong,
  LivePaginatedSongsResponse,
  LiveSearchResponse,
  LiveTrendingPageResponse,
  LiveVibeTag,
  NewReleasesPageResponse,
} from '../types/beatsLive';
import type { JamendoSearchResponse, JamendoTrack } from '../types/jamendo';
import type {
  AudioQualityMode,
  CachedUnifiedPlayResponse,
  CachedUnifiedSourceKey,
} from './beatsClientCache';

const AUDIUS_DISCOVERY_BASE = 'https://discoveryprovider.audius.co/v1';
const AUDIUS_APP_NAME = 'ANIBEATS';
const PIPED_SEARCH_HOSTS = [
  'https://api.piped.private.coffee',
  'https://pipedapi.kavin.rocks',
  'https://pipedapi.adminforge.de',
  'https://pipedapi.leptons.xyz',
  'https://piped-api.privacy.com.de',
  'https://pipedapi.r4fo.com',
];
const INVIDIOUS_SEARCH_HOSTS = [
  'https://inv.nadeko.net',
  'https://invidious.nerdvpn.de',
  'https://invidious.privacyredirect.com',
  'https://iv.datura.network',
];
const YT_VID_CACHE_PREFIX = 'anibeats:ytvid:v1:';
const YT_VID_CACHE_TTL_MS = 24 * 60 * 60 * 1000;
const YT_VIDEO_ID_RE = /^[a-zA-Z0-9_-]{11}$/;

function combineAbortAndTimeout(
  timeoutMs: number,
  externalSignal?: AbortSignal
): { signal: AbortSignal; cleanup: () => void } {
  const controller = new AbortController();
  const timer = globalThis.setTimeout(() => controller.abort(), timeoutMs);
  const onExternalAbort = () => controller.abort();
  if (externalSignal) {
    if (externalSignal.aborted) {
      controller.abort();
    } else {
      externalSignal.addEventListener('abort', onExternalAbort, { once: true });
    }
  }
  return {
    signal: controller.signal,
    cleanup: () => {
      globalThis.clearTimeout(timer);
      if (externalSignal) {
        externalSignal.removeEventListener('abort', onExternalAbort);
      }
    },
  };
}

let backendApiAvailability: 'unknown' | 'available' | 'unavailable' = 'unknown';

export function isBackendApiUnavailable(): boolean {
  return backendApiAvailability === 'unavailable';
}

export function resetBackendApiAvailabilityForTest(): void {
  backendApiAvailability = 'unknown';
}

/**
 * Probes an `/api/*` endpoint safely.
 * On Vercel static hosting (`vite build`), `/api/*` either returns 404 or `200 OK` HTML (`index.html`).
 * Detecting non-JSON once avoids slow/broken `/api/*` calls on subsequent interactions.
 */
export async function fetchApiJsonIfAvailable<T>(
  url: string,
  init?: RequestInit & { timeoutMs?: number }
): Promise<T | null> {
  if (backendApiAvailability === 'unavailable') return null;

  try {
    const { timeoutMs = 4000, ...reqInit } = init ?? {};
    const signal = reqInit.signal ?? AbortSignal.timeout(timeoutMs);
    const res = await fetch(url, { ...reqInit, signal });
    const contentType = (res.headers.get('content-type') || '').toLowerCase();

    if (!contentType.includes('application/json')) {
      if (res.status === 404 || contentType.includes('text/html')) {
        backendApiAvailability = 'unavailable';
      }
      return null;
    }

    if (!res.ok) return null;
    backendApiAvailability = 'available';
    return (await res.json()) as T;
  } catch {
    return null;
  }
}

/* ============================================================================
 * Optional Browser Upstash Redis Cache (VITE_UPSTASH_REDIS_REST_URL)
 * Zero-dependency: silently skipped if unconfigured or unreachable.
 * ========================================================================== */

function getBrowserRedisConfig(): { url: string; token?: string } | null {
  const env = (import.meta as { env?: Record<string, string | undefined> }).env;
  const rawUrl = env?.VITE_UPSTASH_REDIS_REST_URL?.trim();
  if (!rawUrl || !rawUrl.startsWith('http')) return null;
  const rawToken = env?.VITE_UPSTASH_REDIS_REST_TOKEN?.trim();
  return {
    url: rawUrl.replace(/\/+$/, ''),
    token: rawToken || undefined,
  };
}

export async function optionalBrowserRedisGetJson<T>(key: string): Promise<T | null> {
  const cfg = getBrowserRedisConfig();
  if (!cfg) return null;
  try {
    const headers: Record<string, string> = {};
    if (cfg.token) headers.Authorization = `Bearer ${cfg.token}`;
    const res = await fetch(`${cfg.url}/get/${encodeURIComponent(key)}`, {
      headers,
      signal: AbortSignal.timeout(800),
    });
    if (!res.ok) return null;
    const json = (await res.json()) as { result?: string | null };
    if (!json?.result) return null;
    return JSON.parse(json.result) as T;
  } catch {
    return null;
  }
}

export async function optionalBrowserRedisSetJson(
  key: string,
  value: unknown,
  ttlSeconds = 86400
): Promise<void> {
  const cfg = getBrowserRedisConfig();
  if (!cfg || !cfg.token) return;
  try {
    await fetch(`${cfg.url}/set/${encodeURIComponent(key)}?EX=${ttlSeconds}`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${cfg.token}`,
        'Content-Type': 'text/plain',
      },
      body: JSON.stringify(value),
      signal: AbortSignal.timeout(800),
    });
  } catch {
    // completely optional
  }
}

/* ============================================================================
 * Helpers & Normalizers
 * ========================================================================== */

function cleanText(val: unknown): string {
  return String(val ?? '')
    .replace(/\(\s*Genre\s*:[^)]*\)/gi, ' ')
    .replace(/\[\s*Genre\s*:[^\]]*\]/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function normalizePairKey(title: string, artist: string): string {
  const norm = (s: string) =>
    s
      .toLowerCase()
      .replace(/\([^)]*\)/g, ' ')
      .replace(/\s+(feat\.?|ft\.?|featuring|&|x)\s+.+$/i, '')
      .replace(/[^a-z0-9]/g, '');
  return `${norm(artist)}::${norm(title)}`;
}

function simpleHash(str: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(16).padStart(8, '0');
}

function classifyRoomFromText(title: string, artist: string, genre = ''): BeatsRoomKey {
  const text = `${title} ${artist} ${genre}`.toLowerCase();
  if (
    /(afrobeat|amapiano|asake|wizkid|burna|davido|rema|tyla|tems|ayra|omah|fireboy|kizz|naira|buju|bnxn|ckay|kabza|maphorisa|wande|olamide|seyi|shoday)/i.test(
      text
    )
  ) {
    return 'african-music';
  }
  if (/(lofi|lo-fi|chillhop|study beats|jinsang|nujabes|idealism|kupla|eevee)/i.test(text)) {
    return 'lofi';
  }
  if (/(piano|nocturne|classical|debussy|chopin|einaudi|yiruma|satie|bach|beethoven|mozart)/i.test(text)) {
    return 'classical-piano';
  }
  if (/(study|ambient|focus|meditation|binaural|max richter|brian eno|nils frahm)/i.test(text)) {
    return 'study-music';
  }
  if (/(hip[\s-]?hop|rap|trap|drill|kendrick|drake|travis scott|future|gunna|21 savage|j\.? cole|nas|eminem|central cee|doechii)/i.test(text)) {
    return 'rap';
  }
  if (/(r&b|rnb|soul|neo[\s-]?soul|sza|giveon|brent faiyaz|daniel caesar|summer walker|weeknd|usher|h\.e\.r\.|kehlani|leon thomas|frank ocean)/i.test(text)) {
    return 'rnb';
  }
  return 'elsewhere';
}

function defaultVibeForRoom(room: BeatsRoomKey): LiveVibeTag {
  switch (room) {
    case 'rap':
      return 'Hype';
    case 'rnb':
      return 'Soul';
    case 'african-music':
      return 'Golden Hour';
    case 'classical-piano':
    case 'lofi':
    case 'study-music':
      return 'Chill';
    default:
      return 'Night Drive';
  }
}

function isValidYoutubeVideoIdFormat(id?: string | null): id is string {
  return Boolean(id && YT_VIDEO_ID_RE.test(id.trim()));
}

const sharedSongsByPairKey = new Map<string, Partial<LiveBeatsSong>>();
const ytResolvedCache = new Map<
  string,
  { exp: number; videoId: string; alts: string[]; durationSec?: number }
>();

export function indexSongsInSharedCache(songs: Array<Partial<LiveBeatsSong>>): void {
  for (const s of songs) {
    if (!s?.title || !s?.artist) continue;
    const key = normalizePairKey(s.title, s.artist);
    if (!key || key === '::') continue;
    const prev = sharedSongsByPairKey.get(key) ?? {};
    sharedSongsByPairKey.set(key, {
      ...prev,
      youtube_id: isValidYoutubeVideoIdFormat(prev.youtube_id)
        ? prev.youtube_id
        : isValidYoutubeVideoIdFormat(s.youtube_id)
          ? s.youtube_id.trim()
          : prev.youtube_id,
      youtube_id_alts:
        prev.youtube_id_alts?.length ? prev.youtube_id_alts : s.youtube_id_alts,
      audio_url: prev.audio_url || s.audio_url,
      preview_url:
        prev.preview_url && prev.preview_url.includes('itunes.apple.com')
          ? prev.preview_url
          : s.preview_url && s.preview_url.includes('itunes.apple.com')
            ? s.preview_url
            : prev.preview_url || s.preview_url,
      cover_url:
        prev.cover_url && !prev.cover_url.includes('i.ytimg.com')
          ? prev.cover_url
          : s.cover_url || prev.cover_url,
      durationSec: prev.durationSec || s.durationSec,
    });
  }
}

export function findSharedCachedSong(
  title: string,
  artist: string
): Partial<LiveBeatsSong> | undefined {
  const key = normalizePairKey(title, artist);
  return key ? sharedSongsByPairKey.get(key) : undefined;
}

function findYoutubeIdFromLocalCatalog(title: string, artist: string): string | undefined {
  const targetKey = normalizePairKey(title, artist);
  const shared = sharedSongsByPairKey.get(targetKey);
  if (shared?.youtube_id && isValidYoutubeVideoIdFormat(shared.youtube_id)) {
    return shared.youtube_id.trim();
  }
  for (const roomList of Object.values(YOUTUBE_ROOMS_CATALOG)) {
    for (const catItem of roomList) {
      if (catItem.youtubeVideoId && normalizePairKey(catItem.title, catItem.artist) === targetKey) {
        return catItem.youtubeVideoId;
      }
    }
  }
  for (const list of Object.values(VAULT_TRACK_BANK)) {
    for (const item of list) {
      if (item.y && normalizePairKey(item.t, item.a) === targetKey) {
        return item.y;
      }
    }
  }
  return undefined;
}

export function getSongPlaybackBadge(
  song: Pick<LiveBeatsSong, 'title' | 'artist' | 'audio_url' | 'youtube_id' | 'isFreeLibraryPocket'>,
  failedYtSet?: Set<string>
): 'FULL' | 'PREVIEW' {
  if (song.audio_url?.trim() || song.isFreeLibraryPocket) return 'FULL';
  const yt =
    (isValidYoutubeVideoIdFormat(song.youtube_id) ? song.youtube_id.trim() : undefined) ||
    findYoutubeIdFromLocalCatalog(song.title, song.artist);
  if (yt && isValidYoutubeVideoIdFormat(yt) && !failedYtSet?.has(yt)) {
    return 'FULL';
  }
  return 'PREVIEW';
}

/* ============================================================================
 * CORS-Safe Public No-Key Browser Sources
 * 1. iTunes Search API (fetch, CORS *)
 * 2. Deezer API (JSONP <script>)
 * 3. Audius Discovery API (fetch, CORS *)
 * 4. Piped YouTube Music Search (fetch, CORS *)
 * ========================================================================== */

function readYtVidFromStorage(pairKey: string): { videoId: string; alts: string[]; durationSec?: number } | null {
  const now = Date.now();
  const mem = ytResolvedCache.get(pairKey);
  if (mem && mem.exp > now) {
    return { videoId: mem.videoId, alts: mem.alts, durationSec: mem.durationSec };
  }
  if (typeof window === 'undefined') return null;
  const fullKey = `${YT_VID_CACHE_PREFIX}${pairKey}`;
  for (const store of [window.sessionStorage, window.localStorage]) {
    try {
      const raw = store?.getItem(fullKey);
      if (!raw) continue;
      const parsed = JSON.parse(raw) as { exp: number; videoId: string; alts?: string[]; durationSec?: number };
      if (parsed && parsed.exp > now && isValidYoutubeVideoIdFormat(parsed.videoId)) {
        const entry = {
          exp: parsed.exp,
          videoId: parsed.videoId,
          alts: Array.isArray(parsed.alts) ? parsed.alts : [],
          durationSec: parsed.durationSec,
        };
        ytResolvedCache.set(pairKey, entry);
        return { videoId: entry.videoId, alts: entry.alts, durationSec: entry.durationSec };
      }
      store.removeItem(fullKey);
    } catch {
      // ignore storage errors
    }
  }
  return null;
}

function writeYtVidToStorage(
  pairKey: string,
  videoId: string,
  alts: string[],
  durationSec?: number
): void {
  const entry = {
    exp: Date.now() + YT_VID_CACHE_TTL_MS,
    videoId,
    alts,
    durationSec,
  };
  ytResolvedCache.set(pairKey, entry);
  if (typeof window === 'undefined') return;
  const serialized = JSON.stringify(entry);
  const fullKey = `${YT_VID_CACHE_PREFIX}${pairKey}`;
  try {
    window.sessionStorage.setItem(fullKey, serialized);
  } catch {
    // ignore
  }
  try {
    window.localStorage.setItem(fullKey, serialized);
  } catch {
    // ignore
  }
}

interface PipedSearchItem {
  url?: string;
  type?: string;
  title?: string;
  uploaderName?: string;
  duration?: number;
  thumbnail?: string;
}

function extractYoutubeIdFromPipedUrl(rawUrl?: string): string | undefined {
  if (!rawUrl) return undefined;
  const match = rawUrl.match(/(?:v=|\/)([a-zA-Z0-9_-]{11})(?:[&?#]|$)/);
  return match ? match[1] : undefined;
}

function cleanPipedUploaderArtist(rawUploader?: string): string {
  return cleanText(rawUploader)
    .replace(/\s*-\s*Topic$/i, '')
    .replace(/VEVO$/i, '')
    .replace(/\s+Official$/i, '')
    .trim();
}

function scorePipedCandidate(
  item: PipedSearchItem,
  targetTitle: string,
  targetArtist: string
): number {
  const title = cleanText(item.title).toLowerCase();
  const uploader = cleanPipedUploaderArtist(item.uploaderName).toLowerCase();
  const dur = typeof item.duration === 'number' ? item.duration : 0;
  if (!title || dur > 900 || (dur > 0 && dur < 45)) return -50;

  const normT = targetTitle.toLowerCase().replace(/\([^)]*\)/g, '').replace(/[^a-z0-9\s]/g, ' ').trim();
  const normA = targetArtist
    .toLowerCase()
    .split(/[,&]|feat\.?|ft\.?/i)[0]
    .replace(/[^a-z0-9\s]/g, ' ')
    .trim();

  let score = 0;
  const titleTokens = normT.split(/\s+/).filter((w) => w.length >= 2);
  const artistTokens = normA.split(/\s+/).filter((w) => w.length >= 2);
  const combined = `${title} ${uploader}`;

  if (normT && title.includes(normT)) score += 40;
  for (const tok of titleTokens) {
    if (title.includes(tok)) score += 12;
  }
  if (normA && (uploader.includes(normA) || title.includes(normA))) {
    score += 35;
  } else {
    for (const tok of artistTokens) {
      if (combined.includes(tok)) score += 14;
    }
  }
  if (/\b(cover|karaoke|instrumental|slowed|reverb|8d|nightcore|tutorial|reaction)\b/i.test(title) &&
      !/\b(cover|karaoke|instrumental|slowed|reverb|nightcore)\b/i.test(targetTitle)) {
    score -= 35;
  }
  if (/\b(official audio|audio|music_songs)\b/i.test(title) || String(item.uploaderName || '').endsWith('- Topic')) {
    score += 8;
  }
  return score;
}

async function fetchPipedSearchRaw(
  query: string,
  filter: 'music_songs' | 'videos',
  signal?: AbortSignal,
  timeoutMs = 2100
): Promise<PipedSearchItem[]> {
  if (signal?.aborted) return [];
  const attempts = PIPED_SEARCH_HOSTS.map(async (host) => {
    const { signal: reqSignal, cleanup } = combineAbortAndTimeout(timeoutMs, signal);
    try {
      const res = await fetch(
        `${host}/search?q=${encodeURIComponent(query)}&filter=${filter}`,
        { signal: reqSignal }
      );
      if (!res.ok) throw new Error('piped_non_ok');
      const json = (await res.json()) as { items?: PipedSearchItem[] };
      if (Array.isArray(json.items) && json.items.length > 0) {
        return json.items;
      }
      throw new Error('piped_empty');
    } finally {
      cleanup();
    }
  });
  try {
    return await Promise.any(attempts);
  } catch {
    return [];
  }
}

interface InvidiousSearchItem {
  videoId?: string;
  title?: string;
  author?: string;
  lengthSeconds?: number;
}

async function fetchInvidiousSearchAsPiped(
  query: string,
  signal?: AbortSignal,
  timeoutMs = 2300
): Promise<PipedSearchItem[]> {
  if (signal?.aborted) return [];
  const attempts = INVIDIOUS_SEARCH_HOSTS.map(async (host) => {
    const { signal: reqSignal, cleanup } = combineAbortAndTimeout(timeoutMs, signal);
    try {
      const res = await fetch(
        `${host}/api/v1/search?q=${encodeURIComponent(query)}&type=video`,
        { signal: reqSignal }
      );
      if (!res.ok) throw new Error('invidious_non_ok');
      const items = (await res.json()) as InvidiousSearchItem[];
      if (!Array.isArray(items) || items.length === 0) {
        throw new Error('invidious_empty');
      }
      return items
        .filter((it) => isValidYoutubeVideoIdFormat(it.videoId))
        .slice(0, 12)
        .map<PipedSearchItem>((it) => ({
          url: `/watch?v=${it.videoId}`,
          type: 'stream',
          title: it.title,
          uploaderName: it.author,
          duration: it.lengthSeconds,
          thumbnail: `https://i.ytimg.com/vi/${it.videoId}/hqdefault.jpg`,
        }));
    } finally {
      cleanup();
    }
  });
  try {
    return await Promise.any(attempts);
  } catch {
    return [];
  }
}

async function searchYoutubeViaAllOrigins(
  query: string,
  signal?: AbortSignal,
  timeoutMs = 3200
): Promise<string[]> {
  if (signal?.aborted) return [];
  const ytSearchUrl = `https://www.youtube.com/results?search_query=${encodeURIComponent(query)}`;
  const proxies = [
    `https://api.allorigins.win/raw?url=${encodeURIComponent(ytSearchUrl)}`,
    `https://corsproxy.io/?url=${encodeURIComponent(ytSearchUrl)}`,
  ];
  const attempts = proxies.map(async (proxyUrl) => {
    const { signal: reqSignal, cleanup } = combineAbortAndTimeout(timeoutMs, signal);
    try {
      const res = await fetch(proxyUrl, { signal: reqSignal });
      if (!res.ok) throw new Error('yt_proxy_non_ok');
      const html = await res.text();
      const ids: string[] = [];
      const seen = new Set<string>();
      const re = /"videoId":"([a-zA-Z0-9_-]{11})"/g;
      let match: RegExpExecArray | null;
      while ((match = re.exec(html)) !== null) {
        const vid = match[1];
        if (isValidYoutubeVideoIdFormat(vid) && !seen.has(vid)) {
          seen.add(vid);
          ids.push(vid);
          if (ids.length >= 6) break;
        }
      }
      if (ids.length === 0) throw new Error('yt_proxy_empty');
      return ids;
    } finally {
      cleanup();
    }
  });
  try {
    return await Promise.any(attempts);
  } catch {
    return [];
  }
}

export async function searchPipedYoutubeInBrowser(
  query: string,
  signal?: AbortSignal,
  timeoutMs = 2100
): Promise<LiveBeatsSong[]> {
  const cleanQ = query.trim();
  if (!cleanQ) return [];
  let items = await fetchPipedSearchRaw(cleanQ, 'music_songs', signal, timeoutMs);
  if (items.length === 0 && !signal?.aborted) {
    items = await fetchInvidiousSearchAsPiped(cleanQ, signal, timeoutMs);
  }
  const out: LiveBeatsSong[] = [];
  items.forEach((item, idx) => {
    const vid = extractYoutubeIdFromPipedUrl(item.url);
    const title = cleanText(item.title);
    const artist = cleanPipedUploaderArtist(item.uploaderName) || cleanQ;
    if (!vid || !isValidYoutubeVideoIdFormat(vid) || !title) return;
    const room = classifyRoomFromText(title, artist);
    out.push({
      id: `ytmusic-${vid}`,
      title,
      artist,
      cover_url: item.thumbnail || `https://i.ytimg.com/vi/${vid}/hqdefault.jpg`,
      room,
      vibe: defaultVibeForRoom(room),
      youtube_id: vid,
      sourceProvider: 'ytmusic',
      rankScore: 95 - idx * 0.6,
      durationSec: typeof item.duration === 'number' && item.duration > 0 ? Math.round(item.duration) : 195,
    });
  });
  indexSongsInSharedCache(out);
  return out;
}

export async function resolveYoutubeIdInBrowser(
  title: string,
  artist: string,
  signal?: AbortSignal,
  excludeIds?: string[]
): Promise<{ videoId: string; alts: string[]; durationSec?: number } | null> {
  const cleanTitle = cleanText(title);
  const cleanArtist = cleanText(artist);
  if (!cleanTitle) return null;

  const excluded = new Set((excludeIds ?? []).map((s) => s.trim()).filter(Boolean));
  const pairKey = normalizePairKey(cleanTitle, cleanArtist);

  // 1) Local curated catalog / shared session pool
  const localYt = findYoutubeIdFromLocalCatalog(cleanTitle, cleanArtist);
  if (localYt && !excluded.has(localYt)) {
    return { videoId: localYt, alts: [] };
  }

  // 2) Cached Piped/Invidious/YT lookup
  const cached = readYtVidFromStorage(pairKey);
  if (cached) {
    const candidates = [cached.videoId, ...cached.alts].filter(
      (id) => isValidYoutubeVideoIdFormat(id) && !excluded.has(id)
    );
    if (candidates.length > 0) {
      return {
        videoId: candidates[0],
        alts: candidates.slice(1),
        durationSec: cached.durationSec,
      };
    }
  }

  // 3) Pure browser concurrent YouTube Music lookup: Piped + Invidious + AllOrigins YouTube HTML
  const searchQuery = `${cleanArtist} ${cleanTitle}`.trim();
  const [pipedRes, invidiousRes] = await Promise.allSettled([
    fetchPipedSearchRaw(searchQuery, 'music_songs', signal, 2200),
    fetchInvidiousSearchAsPiped(`${searchQuery} official audio`, signal, 2400),
  ]);
  let items: PipedSearchItem[] = [
    ...(pipedRes.status === 'fulfilled' ? pipedRes.value : []),
    ...(invidiousRes.status === 'fulfilled' ? invidiousRes.value : []),
  ];

  if (items.length === 0 && !signal?.aborted) {
    items = await fetchPipedSearchRaw(`${searchQuery} official audio`, 'videos', signal, 2200);
  }

  const scored = items
    .map((item) => ({
      item,
      vid: extractYoutubeIdFromPipedUrl(item.url),
      score: scorePipedCandidate(item, cleanTitle, cleanArtist),
    }))
    .filter(
      (x): x is { item: PipedSearchItem; vid: string; score: number } =>
        Boolean(x.vid && isValidYoutubeVideoIdFormat(x.vid) && !excluded.has(x.vid) && x.score >= 10)
    )
    .sort((a, b) => b.score - a.score);

  if (scored.length > 0) {
    const uniqueIds: string[] = [];
    const seen = new Set<string>();
    for (const s of scored) {
      if (!seen.has(s.vid)) {
        seen.add(s.vid);
        uniqueIds.push(s.vid);
      }
    }
    const primary = uniqueIds[0];
    const alts = uniqueIds.slice(1, 5);
    const durRaw = scored[0]?.item.duration;
    const durationSec = typeof durRaw === 'number' && durRaw > 0 ? Math.round(durRaw) : undefined;

    writeYtVidToStorage(pairKey, primary, alts, durationSec);
    indexSongsInSharedCache([
      {
        title: cleanTitle,
        artist: cleanArtist,
        youtube_id: primary,
        youtube_id_alts: alts,
        durationSec,
      },
    ]);
    return { videoId: primary, alts, durationSec };
  }

  // 4) Last-resort CORS proxy search on YouTube results HTML
  if (!signal?.aborted) {
    const ytHtmlIds = await searchYoutubeViaAllOrigins(`${searchQuery} official audio`, signal, 3200);
    const usable = ytHtmlIds.filter((id) => !excluded.has(id));
    if (usable.length > 0) {
      const primary = usable[0];
      const alts = usable.slice(1, 5);
      writeYtVidToStorage(pairKey, primary, alts);
      indexSongsInSharedCache([
        {
          title: cleanTitle,
          artist: cleanArtist,
          youtube_id: primary,
          youtube_id_alts: alts,
        },
      ]);
      return { videoId: primary, alts };
    }
  }

  return null;
}

export async function searchItunesInBrowser(
  query: string,
  limit = 20,
  timeoutMs = 1800,
  externalSignal?: AbortSignal
): Promise<LiveBeatsSong[]> {
  const cleanQ = query.trim();
  if (!cleanQ) return [];
  const { signal, cleanup } = combineAbortAndTimeout(timeoutMs, externalSignal);
  try {
    const url = `https://itunes.apple.com/search?term=${encodeURIComponent(
      cleanQ
    )}&media=music&entity=song&limit=${Math.min(50, Math.max(1, limit))}`;
    const res = await fetch(url, { signal });
    if (!res.ok) return [];
    const data = (await res.json()) as {
      results?: Array<{
        trackId?: number;
        trackName?: string;
        artistName?: string;
        artworkUrl100?: string;
        artworkUrl60?: string;
        previewUrl?: string;
        trackTimeMillis?: number;
        primaryGenreName?: string;
        releaseDate?: string;
      }>;
    };
    const list = Array.isArray(data.results) ? data.results : [];
    const out: LiveBeatsSong[] = [];
    list.forEach((item, idx) => {
      const title = cleanText(item.trackName);
      const artist = cleanText(item.artistName);
      if (!title || !artist) return;
      const rawArt = String(item.artworkUrl100 || item.artworkUrl60 || '').trim();
      const cover = rawArt.replace(/\/\d+x\d+(bb)?\./i, '/300x300bb.');
      const preview =
        typeof item.previewUrl === 'string' && item.previewUrl.startsWith('http')
          ? item.previewUrl
          : undefined;
      if (!cover && !preview) return;
      const room = classifyRoomFromText(title, artist, item.primaryGenreName || '');
      const ytId = findYoutubeIdFromLocalCatalog(title, artist);
      out.push({
        id: `itunes-${item.trackId ?? simpleHash(`${artist}:${title}`)}`,
        title,
        artist,
        cover_url: cover,
        room,
        vibe: defaultVibeForRoom(room),
        preview_url: preview,
        youtube_id: ytId,
        sourceProvider: 'itunes',
        rankScore: 94 - idx * 0.6,
        durationSec:
          typeof item.trackTimeMillis === 'number' && item.trackTimeMillis > 0
            ? Math.round(item.trackTimeMillis / 1000)
            : 195,
        releaseDate: item.releaseDate,
      });
    });
    indexSongsInSharedCache(out);
    return out;
  } catch {
    return [];
  } finally {
    cleanup();
  }
}

export async function fetchItunesTopChartInBrowser(
  limit = 40,
  timeoutMs = 2000
): Promise<LiveBeatsSong[]> {
  try {
    const res = await fetch(
      `https://itunes.apple.com/us/rss/topsongs/limit=${Math.min(50, limit)}/json`,
      { signal: AbortSignal.timeout(timeoutMs) }
    );
    if (!res.ok) return [];
    const json = (await res.json()) as {
      feed?: {
        entry?: Array<{
          id?: { attributes?: { 'im:id'?: string } };
          'im:name'?: { label?: string };
          'im:artist'?: { label?: string };
          'im:image'?: Array<{ label?: string }>;
          category?: { attributes?: { label?: string } };
          link?: Array<{ attributes?: { type?: string; href?: string } }>;
        }>;
      };
    };
    const entries = Array.isArray(json.feed?.entry) ? json.feed.entry : [];
    const out: LiveBeatsSong[] = [];
    entries.forEach((entry, idx) => {
      const title = cleanText(entry['im:name']?.label);
      const artist = cleanText(entry['im:artist']?.label);
      if (!title || !artist) return;
      const imgs = Array.isArray(entry['im:image']) ? entry['im:image'] : [];
      const rawImg = imgs[imgs.length - 1]?.label || imgs[0]?.label || '';
      const cover = rawImg.replace(/\/\d+x\d+(bb)?\./i, '/300x300bb.');
      const audioLink = (entry.link || []).find((l) =>
        l.attributes?.type?.includes('audio')
      )?.attributes?.href;
      const genre = entry.category?.attributes?.label || '';
      const room = classifyRoomFromText(title, artist, genre);
      const ytId = findYoutubeIdFromLocalCatalog(title, artist);
      out.push({
        id: `itunes-top-${entry.id?.attributes?.['im:id'] || simpleHash(`${artist}:${title}`)}`,
        title,
        artist,
        cover_url: cover,
        room,
        vibe: defaultVibeForRoom(room),
        preview_url: audioLink && audioLink.startsWith('http') ? audioLink : undefined,
        youtube_id: ytId,
        sourceProvider: 'itunes',
        rankScore: 98 - idx * 0.5,
        durationSec: 195,
      });
    });
    return out;
  } catch {
    return [];
  }
}

let jsonpSeq = 0;

function fetchDeezerJsonp<T>(url: string, timeoutMs = 1800): Promise<T | null> {
  if (typeof document === 'undefined' || typeof window === 'undefined') {
    return Promise.resolve(null);
  }
  return new Promise((resolve) => {
    const cbName = `__anibeatsDzCb_${Date.now()}_${++jsonpSeq}`;
    const win = window as unknown as Record<string, unknown>;
    let settled = false;
    const script = document.createElement('script');

    const cleanup = () => {
      try {
        delete win[cbName];
      } catch {
        win[cbName] = undefined;
      }
      if (script.parentNode) {
        script.parentNode.removeChild(script);
      }
    };

    const timer = window.setTimeout(() => {
      if (settled) return;
      settled = true;
      cleanup();
      resolve(null);
    }, timeoutMs);

    win[cbName] = (payload: T) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      cleanup();
      resolve(payload);
    };

    script.onerror = () => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      cleanup();
      resolve(null);
    };

    const sep = url.includes('?') ? '&' : '?';
    script.src = `${url}${sep}output=jsonp&callback=${encodeURIComponent(cbName)}`;
    script.async = true;
    (document.head || document.body || document.documentElement).appendChild(script);
  });
}

interface DeezerTrackItem {
  id?: number | string;
  title?: string;
  title_short?: string;
  duration?: number;
  preview?: string;
  artist?: { name?: string };
  album?: { cover_big?: string; cover_medium?: string; cover_xl?: string };
}

function mapDeezerItems(items: DeezerTrackItem[]): LiveBeatsSong[] {
  const out: LiveBeatsSong[] = [];
  items.forEach((item, idx) => {
    const title = cleanText(item.title_short || item.title);
    const artist = cleanText(item.artist?.name);
    if (!title || !artist) return;
    const cover =
      item.album?.cover_big || item.album?.cover_medium || item.album?.cover_xl || '';
    const preview =
      typeof item.preview === 'string' && item.preview.startsWith('http')
        ? item.preview
        : undefined;
    if (!cover && !preview) return;
    const room = classifyRoomFromText(title, artist);
    const ytId = findYoutubeIdFromLocalCatalog(title, artist);
    out.push({
      id: `deezer-${item.id ?? simpleHash(`${artist}:${title}`)}`,
      title,
      artist,
      cover_url: cover,
      room,
      vibe: defaultVibeForRoom(room),
      preview_url: preview,
      youtube_id: ytId,
      sourceProvider: 'deezer',
      rankScore: 93 - idx * 0.6,
      durationSec:
        typeof item.duration === 'number' && item.duration > 0 ? Math.round(item.duration) : 195,
    });
  });
  return out;
}

export async function searchDeezerInBrowser(
  query: string,
  limit = 20,
  timeoutMs = 1800
): Promise<LiveBeatsSong[]> {
  const cleanQ = query.trim();
  if (!cleanQ) return [];
  const data = await fetchDeezerJsonp<{ data?: DeezerTrackItem[] }>(
    `https://api.deezer.com/search?q=${encodeURIComponent(cleanQ)}&limit=${Math.min(40, limit)}`,
    timeoutMs
  );
  return Array.isArray(data?.data) ? mapDeezerItems(data.data) : [];
}

export async function fetchDeezerChartInBrowser(
  limit = 40,
  timeoutMs = 1900
): Promise<LiveBeatsSong[]> {
  const data = await fetchDeezerJsonp<{ data?: DeezerTrackItem[] }>(
    `https://api.deezer.com/chart/0/tracks?limit=${Math.min(50, limit)}`,
    timeoutMs
  );
  return Array.isArray(data?.data) ? mapDeezerItems(data.data) : [];
}

interface AudiusTrackItem {
  id?: string;
  title?: string;
  duration?: number;
  genre?: string;
  mood?: string;
  user?: { name?: string };
  artwork?: { '480x480'?: string; '150x150'?: string; '1000x1000'?: string };
  is_streamable?: boolean;
}

function mapAudiusItems(items: AudiusTrackItem[]): LiveBeatsSong[] {
  const out: LiveBeatsSong[] = [];
  items.forEach((item, idx) => {
    const id = String(item.id ?? '').trim();
    const title = cleanText(item.title);
    const artist = cleanText(item.user?.name);
    if (!id || !title || !artist || item.is_streamable === false) return;
    const cover =
      item.artwork?.['480x480'] || item.artwork?.['150x150'] || item.artwork?.['1000x1000'] || '';
    const streamUrl = `${AUDIUS_DISCOVERY_BASE}/tracks/${encodeURIComponent(
      id
    )}/stream?app_name=${AUDIUS_APP_NAME}`;
    const room = classifyRoomFromText(title, artist, `${item.genre || ''} ${item.mood || ''}`);
    out.push({
      id: `audius:${id}`,
      title,
      artist,
      cover_url: cover,
      room,
      vibe: defaultVibeForRoom(room),
      audio_url: streamUrl,
      credit: `Music by ${artist} · Audius`,
      sourceProvider: 'audius',
      rankScore: 88 - idx * 0.5,
      durationSec:
        typeof item.duration === 'number' && item.duration > 0 ? Math.round(item.duration) : 185,
      isFreeLibraryPocket: true,
      downloadAllowed: true,
      downloadUrl: streamUrl,
    });
  });
  return out;
}

export async function searchAudiusInBrowser(
  query: string,
  limit = 12,
  timeoutMs = 1700,
  externalSignal?: AbortSignal
): Promise<LiveBeatsSong[]> {
  const cleanQ = query.trim();
  if (!cleanQ) return [];
  const { signal, cleanup } = combineAbortAndTimeout(timeoutMs, externalSignal);
  try {
    const res = await fetch(
      `${AUDIUS_DISCOVERY_BASE}/tracks/search?query=${encodeURIComponent(
        cleanQ
      )}&limit=${Math.min(24, limit)}&app_name=${AUDIUS_APP_NAME}`,
      { signal }
    );
    if (!res.ok) return [];
    const json = (await res.json()) as { data?: AudiusTrackItem[] };
    const out = Array.isArray(json.data) ? mapAudiusItems(json.data) : [];
    indexSongsInSharedCache(out);
    return out;
  } catch {
    return [];
  } finally {
    cleanup();
  }
}

export async function fetchAudiusTrendingInBrowser(
  limit = 20,
  genre?: string,
  timeoutMs = 1800
): Promise<LiveBeatsSong[]> {
  try {
    const params = new URLSearchParams({
      limit: String(Math.min(30, limit)),
      app_name: AUDIUS_APP_NAME,
    });
    if (genre) params.set('genre', genre);
    const res = await fetch(`${AUDIUS_DISCOVERY_BASE}/tracks/trending?${params.toString()}`, {
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!res.ok) return [];
    const json = (await res.json()) as { data?: AudiusTrackItem[] };
    return Array.isArray(json.data) ? mapAudiusItems(json.data) : [];
  } catch {
    return [];
  }
}

/* ============================================================================
 * Smart Deduplication & Local Fallbacks
 * ========================================================================== */

function mergeAndDeduplicateSongs(...lists: LiveBeatsSong[][]): LiveBeatsSong[] {
  const map = new Map<string, LiveBeatsSong>();
  for (const list of lists) {
    for (const song of list) {
      if (!song?.title || !song?.artist) continue;
      const key = normalizePairKey(song.title, song.artist);
      const shared = sharedSongsByPairKey.get(key);
      const existing = map.get(key);
      if (!existing) {
        map.set(key, {
          ...song,
          youtube_id: song.youtube_id || shared?.youtube_id,
          youtube_id_alts: song.youtube_id_alts?.length ? song.youtube_id_alts : shared?.youtube_id_alts,
          audio_url: song.audio_url || shared?.audio_url,
          preview_url: song.preview_url || shared?.preview_url,
        });
      } else {
        // Merge best cover, preview_url (prefer stable iTunes preview over expiring Deezer), audio_url, youtube_id
        const betterPreview =
          existing.preview_url && existing.preview_url.includes('itunes.apple.com')
            ? existing.preview_url
            : song.preview_url && song.preview_url.includes('itunes.apple.com')
              ? song.preview_url
              : existing.preview_url || song.preview_url || shared?.preview_url;
        const betterCover =
          existing.cover_url && !existing.cover_url.includes('i.ytimg.com')
            ? existing.cover_url
            : song.cover_url || existing.cover_url;
        map.set(key, {
          ...existing,
          cover_url: betterCover,
          preview_url: betterPreview,
          audio_url: existing.audio_url || song.audio_url || shared?.audio_url,
          youtube_id: existing.youtube_id || song.youtube_id || shared?.youtube_id,
          youtube_id_alts:
            existing.youtube_id_alts?.length
              ? existing.youtube_id_alts
              : song.youtube_id_alts?.length
                ? song.youtube_id_alts
                : shared?.youtube_id_alts,
          isFreeLibraryPocket: Boolean(existing.isFreeLibraryPocket || song.isFreeLibraryPocket),
          rankScore: Math.max(existing.rankScore || 0, song.rankScore || 0),
        });
      }
    }
  }
  const merged = Array.from(map.values());
  indexSongsInSharedCache(merged);
  return merged;
}

function getLocalFallbackSongsForRoom(room: BeatsRoomKey, limit = 30): LiveBeatsSong[] {
  const out: LiveBeatsSong[] = [];
  const seen = new Set<string>();

  for (const track of buildBeatsSonicQueue()) {
    if (track.roomKey !== room) continue;
    const key = normalizePairKey(track.title, track.artist);
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({
      id: `curated-${track.id}`,
      title: track.title,
      artist: track.artist,
      cover_url:
        track.artworkUrl ||
        (track.youtubeVideoId
          ? `https://i.ytimg.com/vi/${track.youtubeVideoId}/hqdefault.jpg`
          : ''),
      room,
      vibe: defaultVibeForRoom(room),
      audio_url: track.mp3Url,
      preview_url: track.previewUrl,
      youtube_id: track.youtubeVideoId,
      spotify_url: track.spotifyUrl,
      sourceProvider: 'curated',
      rankScore: 95,
      durationSec: track.durationMs ? Math.round(track.durationMs / 1000) : 200,
      inDb: true,
    });
  }

  for (const list of Object.values(VAULT_TRACK_BANK)) {
    for (const t of list) {
      if (t.r !== room) continue;
      const key = normalizePairKey(t.t, t.a);
      if (seen.has(key)) continue;
      seen.add(key);
      out.push({
        id: `vault-room-${simpleHash(t.nk)}`,
        title: t.t,
        artist: t.a,
        cover_url: t.c,
        room: t.r,
        vibe: t.v,
        preview_url: t.p,
        youtube_id: t.y,
        youtube_id_alts: t.ya,
        sourceProvider: t.p ? 'itunes' : 'ytmusic',
        rankScore: 86,
        durationSec: t.d,
        inDb: true,
      });
      if (out.length >= limit) return out;
    }
  }

  return out;
}

export function getLocalTrendingFallbackSongs(limit = 40): LiveBeatsSong[] {
  const buckets = [
    ...(VAULT_TRACK_BANK['hits-today'] ?? []),
    ...(VAULT_TRACK_BANK['afrobeats-hits'] ?? []),
    ...(VAULT_TRACK_BANK['rap-caviar'] ?? []),
    ...(VAULT_TRACK_BANK['rnb-2026'] ?? []),
    ...(VAULT_TRACK_BANK['hits-global'] ?? []),
  ];
  const seen = new Set<string>();
  const out: LiveBeatsSong[] = [];
  for (const t of buckets) {
    const key = normalizePairKey(t.t, t.a);
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({
      id: `local-trend-${simpleHash(t.nk)}`,
      title: t.t,
      artist: t.a,
      cover_url: t.c,
      room: t.r,
      vibe: t.v,
      preview_url: t.p,
      youtube_id: t.y,
      youtube_id_alts: t.ya,
      sourceProvider: t.p ? 'itunes' : 'ytmusic',
      rankScore: 90,
      durationSec: t.d,
      inDb: true,
    });
    if (out.length >= limit) break;
  }
  return out;
}

/* ============================================================================
 * Browser-Native Feature Endpoints (used on Vercel or whenever /api/* unavailable)
 * ========================================================================== */

export async function searchJamendoInBrowser(
  query: string,
  limit = 12,
  timeoutMs = 1700,
  externalSignal?: AbortSignal
): Promise<{ songs: LiveBeatsSong[]; rawTracks: JamendoTrack[] }> {
  const cleanQ = query.trim();
  const env = (import.meta as { env?: Record<string, string | undefined> }).env;
  const viteJamendoId = env?.VITE_JAMENDO_CLIENT_ID?.trim();
  if (!cleanQ || !viteJamendoId) {
    return { songs: [], rawTracks: [] };
  }
  const { signal, cleanup } = combineAbortAndTimeout(timeoutMs, externalSignal);
  try {
    const jamUrl = `https://api.jamendo.com/v3.0/tracks/?client_id=${encodeURIComponent(
      viteJamendoId
    )}&format=json&limit=${Math.min(24, limit)}&audioformat=mp32&search=${encodeURIComponent(cleanQ)}`;
    const res = await fetch(jamUrl, { signal });
    if (!res.ok) return { songs: [], rawTracks: [] };
    const json = (await res.json()) as {
      results?: Array<{
        id?: string;
        name?: string;
        artist_id?: string;
        artist_name?: string;
        album_name?: string;
        album_id?: string;
        duration?: number;
        releasedate?: string;
        audio?: string;
        audiodownload?: string;
        audiodownload_allowed?: boolean;
        image?: string;
        shareurl?: string;
        license_ccurl?: string;
      }>;
    };
    const rawTracks: JamendoTrack[] = [];
    const songs: LiveBeatsSong[] = [];
    (json.results ?? []).forEach((r, idx) => {
      const id = String(r.id ?? '').trim();
      const title = cleanText(r.name);
      const artist = cleanText(r.artist_name);
      const audio = String(r.audio ?? '').trim();
      if (!id || !title || !artist || !audio) return;
      const room = classifyRoomFromText(title, artist);
      rawTracks.push({
        id: `jamendo:${id}`,
        source: 'jamendo',
        sourceTrackId: id,
        title,
        artistId: String(r.artist_id ?? ''),
        artistName: artist,
        albumName: String(r.album_name ?? 'Jamendo CC'),
        albumId: String(r.album_id ?? ''),
        durationSec: Number(r.duration) || 180,
        releasedate: String(r.releasedate ?? ''),
        imageUrl: String(r.image ?? ''),
        audioUrl: audio,
        downloadUrl: String(r.audiodownload || audio),
        downloadAllowed: r.audiodownload_allowed !== false,
        shareUrl: String(r.shareurl ?? ''),
        licenseUrl: String(r.license_ccurl ?? ''),
        licenseLabel: 'Jamendo Creative Commons',
        artistCredit: `Music by ${artist}`,
        genres: [],
      });
      songs.push({
        id: `jamendo:${id}`,
        title,
        artist,
        cover_url: String(r.image ?? ''),
        room,
        vibe: defaultVibeForRoom(room),
        audio_url: audio,
        credit: `Music by ${artist} · Jamendo CC`,
        sourceProvider: 'jamendo',
        rankScore: 87 - idx * 0.5,
        durationSec: Number(r.duration) || 180,
        isFreeLibraryPocket: true,
        downloadAllowed: r.audiodownload_allowed !== false,
        downloadUrl: String(r.audiodownload || audio),
      });
    });
    indexSongsInSharedCache(songs);
    return { songs, rawTracks };
  } catch {
    return { songs: [], rawTracks: [] };
  } finally {
    cleanup();
  }
}

export async function searchMusicInBrowser(
  query: string,
  page = 1,
  limit = 20,
  signal?: AbortSignal
): Promise<LiveSearchResponse> {
  const startMs = Date.now();
  const cleanQ = query.trim();
  if (!cleanQ) {
    return {
      query: '',
      room: 'all',
      songs: [],
      page: 1,
      limit,
      total: 0,
      totalPages: 1,
      hasMore: false,
      fromLiveYtMusic: false,
      sourcesUsed: [],
      elapsedMs: 0,
    };
  }

  const [itunesRes, deezerRes, audiusRes, jamendoRes, ytMusicRes] = await Promise.allSettled([
    searchItunesInBrowser(cleanQ, 25, 1850, signal),
    searchDeezerInBrowser(cleanQ, 25, 1850),
    searchAudiusInBrowser(cleanQ, 12, 1700, signal),
    searchJamendoInBrowser(cleanQ, 10, 1700, signal),
    searchPipedYoutubeInBrowser(cleanQ, signal, 1950),
  ]);

  const itunes = itunesRes.status === 'fulfilled' ? itunesRes.value : [];
  const deezer = deezerRes.status === 'fulfilled' ? deezerRes.value : [];
  const audius = audiusRes.status === 'fulfilled' ? audiusRes.value : [];
  const jamendo = jamendoRes.status === 'fulfilled' ? jamendoRes.value.songs : [];
  const ytMusic = ytMusicRes.status === 'fulfilled' ? ytMusicRes.value : [];
  const localVaultMatches = searchLocalVaultSongs(cleanQ, 15);

  const merged = mergeAndDeduplicateSongs(
    audius,
    jamendo,
    ytMusic,
    itunes,
    deezer,
    localVaultMatches
  );
  const qLower = cleanQ.toLowerCase();
  merged.sort((a, b) => {
    const aExact =
      a.artist.toLowerCase() === qLower || a.title.toLowerCase() === qLower ? 25 : 0;
    const bExact =
      b.artist.toLowerCase() === qLower || b.title.toLowerCase() === qLower ? 25 : 0;
    const aStarts =
      a.artist.toLowerCase().startsWith(qLower) || a.title.toLowerCase().startsWith(qLower)
        ? 12
        : 0;
    const bStarts =
      b.artist.toLowerCase().startsWith(qLower) || b.title.toLowerCase().startsWith(qLower)
        ? 12
        : 0;
    return b.rankScore + bExact + bStarts - (a.rankScore + aExact + aStarts);
  });

  const safePage = Math.max(1, page);
  const safeLimit = Math.max(1, limit);
  const startIdx = (safePage - 1) * safeLimit;
  const paged = merged.slice(startIdx, startIdx + safeLimit);
  const totalPages = Math.max(1, Math.ceil(merged.length / safeLimit));

  const sourcesUsed: string[] = [];
  if (audius.length > 0) sourcesUsed.push('Audius');
  if (jamendo.length > 0) sourcesUsed.push('Jamendo');
  if (ytMusic.length > 0) sourcesUsed.push('YouTube Music');
  if (itunes.length > 0) sourcesUsed.push('iTunes');
  if (deezer.length > 0) sourcesUsed.push('Deezer');
  if (localVaultMatches.length > 0) sourcesUsed.push('Catalog');

  return {
    query: cleanQ,
    room: 'all',
    songs: paged,
    page: safePage,
    limit: safeLimit,
    total: merged.length,
    totalPages,
    hasMore: safePage < totalPages,
    fromLiveYtMusic: ytMusic.length > 0,
    sourcesUsed,
    elapsedMs: Date.now() - startMs,
  };
}

export async function getTrendingSongsInBrowser(
  page = 1,
  limit = 20
): Promise<LiveTrendingPageResponse> {
  const redisKey = `trending:global:v1`;
  let allSongs: LiveBeatsSong[] | null = await optionalBrowserRedisGetJson<LiveBeatsSong[]>(
    redisKey
  );

  const sourcesActive: string[] = [];
  if (!allSongs || allSongs.length === 0) {
    const [itunesRes, deezerRes, audiusRes] = await Promise.allSettled([
      fetchItunesTopChartInBrowser(40, 2000),
      fetchDeezerChartInBrowser(40, 2000),
      fetchAudiusTrendingInBrowser(15, undefined, 1800),
    ]);
    const itunes = itunesRes.status === 'fulfilled' ? itunesRes.value : [];
    const deezer = deezerRes.status === 'fulfilled' ? deezerRes.value : [];
    const audius = audiusRes.status === 'fulfilled' ? audiusRes.value : [];
    if (itunes.length > 0) sourcesActive.push('iTunes');
    if (deezer.length > 0) sourcesActive.push('Deezer');
    if (audius.length > 0) sourcesActive.push('Audius');

    const localFallback = getLocalTrendingFallbackSongs(40);
    allSongs = mergeAndDeduplicateSongs(itunes, deezer, audius, localFallback);

    if (itunes.length > 0 || deezer.length > 0) {
      void optionalBrowserRedisSetJson(redisKey, allSongs.slice(0, 60), 86400);
    }
  } else {
    sourcesActive.push('Redis Cache');
  }

  const safePage = Math.max(1, page);
  const safeLimit = Math.max(1, limit);
  const totalPages = Math.max(1, Math.ceil(allSongs.length / safeLimit));
  const clampedPage = Math.min(safePage, totalPages);
  const startIdx = (clampedPage - 1) * safeLimit;

  return {
    songs: allSongs.slice(startIdx, startIdx + safeLimit),
    page: clampedPage,
    limit: safeLimit,
    total: allSongs.length,
    totalPages,
    updatedAt: new Date().toISOString(),
    updatedAgoLabel: 'Updated live',
    sourcesActive,
    staleFromCache: false,
  };
}

const ROOM_BROWSER_QUERIES: Record<BeatsRoomKey, { query: string; audiusGenre?: string }> = {
  rap: { query: 'Kendrick Lamar Drake Travis Scott Rap Hip-Hop', audiusGenre: 'Hip-Hop/Rap' },
  rnb: { query: 'SZA Giveon Brent Faiyaz Daniel Caesar R&B', audiusGenre: 'R&B/Soul' },
  'african-music': { query: 'Asake Wizkid Tyla Burna Boy Rema Afrobeats' },
  'classical-piano': { query: 'Ludovico Einaudi Debussy Yiruma Solo Piano' },
  lofi: { query: 'Lofi beats chillhop instrumental', audiusGenre: 'Electronic' },
  'study-music': { query: 'Instrumental study ambient focus piano' },
  elsewhere: { query: 'Bad Bunny Rosalia Tems Fujii Kaze Global' },
  'on-the-radar': { query: 'Indie soul alternative new wave', audiusGenre: 'Electronic' },
};

export async function getRoomSongsInBrowser(
  room: BeatsRoomKey,
  page = 1,
  limit = 20
): Promise<LivePaginatedSongsResponse> {
  const redisKey = `trending:room:${room}:v1`;
  let allSongs: LiveBeatsSong[] | null = await optionalBrowserRedisGetJson<LiveBeatsSong[]>(
    redisKey
  );

  if (!allSongs || allSongs.length === 0) {
    const cfg = ROOM_BROWSER_QUERIES[room] ?? { query: 'Top Music' };
    const [itunesRes, deezerRes, audiusRes] = await Promise.allSettled([
      searchItunesInBrowser(cfg.query, 24, 1900),
      searchDeezerInBrowser(cfg.query, 24, 1900),
      fetchAudiusTrendingInBrowser(12, cfg.audiusGenre, 1800),
    ]);
    const tagRoom = (list: LiveBeatsSong[]) =>
      list.map((s) => ({ ...s, room, vibe: defaultVibeForRoom(room) }));

    const itunes = itunesRes.status === 'fulfilled' ? tagRoom(itunesRes.value) : [];
    const deezer = deezerRes.status === 'fulfilled' ? tagRoom(deezerRes.value) : [];
    const audius = audiusRes.status === 'fulfilled' ? tagRoom(audiusRes.value) : [];
    const localCurated = getLocalFallbackSongsForRoom(room, 40);

    allSongs = mergeAndDeduplicateSongs(localCurated, itunes, deezer, audius);
    if (itunes.length > 0 || deezer.length > 0) {
      void optionalBrowserRedisSetJson(redisKey, allSongs.slice(0, 60), 86400);
    }
  }

  const safePage = Math.max(1, page);
  const safeLimit = Math.max(1, limit);
  const totalPages = Math.max(1, Math.ceil(allSongs.length / safeLimit));
  const clampedPage = Math.min(safePage, totalPages);
  const startIdx = (clampedPage - 1) * safeLimit;

  return {
    room,
    songs: allSongs.slice(startIdx, startIdx + safeLimit),
    page: clampedPage,
    limit: safeLimit,
    total: allSongs.length,
    totalPages,
    updatedAt: new Date().toISOString(),
    updatedAgoLabel: 'Updated live',
  };
}

export async function getNewReleasesInBrowser(
  page = 1,
  limit = 20
): Promise<NewReleasesPageResponse> {
  const [itunesRes, deezerRes, audiusRes] = await Promise.allSettled([
    fetchItunesTopChartInBrowser(40, 2000),
    fetchDeezerChartInBrowser(40, 2000),
    fetchAudiusTrendingInBrowser(15, undefined, 1800),
  ]);
  const itunes = itunesRes.status === 'fulfilled' ? itunesRes.value : [];
  const deezer = deezerRes.status === 'fulfilled' ? deezerRes.value : [];
  const audius = audiusRes.status === 'fulfilled' ? audiusRes.value : [];
  const newBank = (VAULT_TRACK_BANK['hits-new'] ?? []).map<LiveBeatsSong>((t) => ({
    id: `vault-new-${simpleHash(t.nk)}`,
    title: t.t,
    artist: t.a,
    cover_url: t.c,
    room: t.r,
    vibe: t.v,
    preview_url: t.p,
    youtube_id: t.y,
    sourceProvider: t.p ? 'itunes' : 'ytmusic',
    rankScore: 89,
    durationSec: t.d,
    inDb: true,
  }));

  const merged = mergeAndDeduplicateSongs(itunes, deezer, audius, newBank);
  const safePage = Math.max(1, page);
  const safeLimit = Math.max(1, limit);
  const totalPages = Math.max(1, Math.ceil(merged.length / safeLimit));
  const startIdx = (safePage - 1) * safeLimit;

  return {
    songs: merged.slice(startIdx, startIdx + safeLimit),
    page: safePage,
    limit: safeLimit,
    total: merged.length,
    totalPages,
    hasMore: safePage < totalPages,
    updatedAt: new Date().toISOString(),
    updatedAgoLabel: 'Updated live',
    dateKey: new Date().toISOString().slice(0, 10),
    sourcesActive: ['iTunes', 'Deezer', 'Audius'],
  };
}

export async function getFreeLibraryTracksInBrowser(opts: {
  q?: string;
  tag?: string;
  limit?: number;
  offset?: number;
}): Promise<JamendoSearchResponse> {
  const limit = opts.limit ?? 16;
  const offset = opts.offset ?? 0;
  const q = opts.q?.trim();
  const tagMap: Record<string, string> = {
    hiphop: 'Hip-Hop/Rap',
    rnb: 'R&B/Soul',
    soul: 'R&B/Soul',
    electronic: 'Electronic',
    jazz: 'Jazz',
    rock: 'Rock',
    pop: 'Pop',
    world: 'Afrobeats',
    chillout: 'Chill',
    study: 'Ambient',
    classical: 'Classical',
  };

  const queryTerm = q || (opts.tag && opts.tag !== 'all' ? tagMap[opts.tag] || opts.tag : '');
  const [audiusSongs, jamendoRes] = await Promise.all([
    queryTerm
      ? searchAudiusInBrowser(queryTerm, 24, 2200)
      : fetchAudiusTrendingInBrowser(24, undefined, 2200),
    searchJamendoInBrowser(queryTerm || 'instrumental', 12, 1800),
  ]);

  const audiusTracks: JamendoTrack[] = audiusSongs.map((s) => {
    const rawId = s.id.replace(/^audius:/, '');
    const streamUrl = s.audio_url || '';
    return {
      id: s.id,
      source: 'audius',
      sourceTrackId: rawId,
      title: s.title,
      artistId: '',
      artistName: s.artist,
      albumName: 'Audius Free Library',
      albumId: '',
      durationSec: s.durationSec || 185,
      releasedate: '',
      imageUrl: s.cover_url,
      audioUrl: streamUrl,
      downloadUrl: streamUrl,
      downloadAllowed: true,
      shareUrl: '',
      licenseUrl: '',
      licenseLabel: 'Audius Stream',
      artistCredit: `Music by ${s.artist}`,
      genres: [s.vibe || 'Free Audio'],
    };
  });

  const combined = [...audiusTracks, ...jamendoRes.rawTracks];
  const sliced = combined.slice(offset, offset + limit);

  return {
    tracks: sliced,
    totalReturned: sliced.length,
    offset,
    limit,
    hasMore: offset + limit < combined.length,
    sources: {
      jamendoCount: jamendoRes.rawTracks.length,
      audiusCount: audiusTracks.length,
    },
  };
}

/* ============================================================================
 * Browser Audio Resolution (used when /api/play is unavailable on Vercel)
 * Strict Priority Order:
 *   a) Direct full-length free stream (Audius / Jamendo stream_url) -> FULL
 *   b) YouTube Music full version via ytmusic/Piped videoId -> FULL
 *   c) iTunes / Deezer 30s preview fallback -> PREVIEW - 30S
 * ========================================================================== */

function isExpiringDeezerPreview(url: string): boolean {
  return url.includes('dzcdn.net') && url.includes('hdnea=');
}

export async function resolvePlayInBrowser(params: {
  title: string;
  artist: string;
  room?: string;
  youtubeId?: string;
  audioUrl?: string;
  previewUrl?: string;
  quality: AudioQualityMode;
  excludeSources?: CachedUnifiedSourceKey[];
  excludeYoutubeIds?: string[];
  skipNetworkYtResolve?: boolean;
  signal?: AbortSignal;
}): Promise<CachedUnifiedPlayResponse | null> {
  const excluded = new Set(params.excludeSources ?? []);
  const excludedYtSet = new Set((params.excludeYoutubeIds ?? []).map((id) => id.trim()));
  const bitrateKbps = params.quality === 'data-saver' ? 96 : 128;

  // a1) Direct full Audio URL (Audius / Jamendo / Free Library / direct MP3)
  const directAudio = params.audioUrl?.trim();
  if (
    directAudio &&
    directAudio.startsWith('http') &&
    !excluded.has('audius') &&
    !excluded.has('jamendo')
  ) {
    const isJamendo = directAudio.includes('jamendo.com');
    return {
      url: directAudio,
      lightUrl: directAudio,
      highUrl: directAudio,
      bitrateKbps,
      qualityTier: params.quality === 'high' ? 'high' : 'light',
      source: isJamendo ? 'jamendo' : 'audius',
      sourceLabel: isJamendo ? 'Jamendo Full · FULL' : 'Audius Full · FULL',
      isPreview: false,
      title: params.title,
      artist: params.artist,
      videoId: params.youtubeId,
    };
  }

  // a2) Exact full-length free track match on Audius
  const targetTitle = params.title.toLowerCase().replace(/[^a-z0-9]/g, '');
  const targetArtist = params.artist.toLowerCase().split(/[,&]|feat/i)[0].replace(/[^a-z0-9]/g, '');
  if (!excluded.has('audius') && params.title && params.artist) {
    const audiusHits = await searchAudiusInBrowser(
      `${params.artist} ${params.title}`,
      5,
      1300,
      params.signal
    );
    const exact = audiusHits.find((s) => {
      const st = s.title.toLowerCase().replace(/[^a-z0-9]/g, '');
      const sa = s.artist.toLowerCase().replace(/[^a-z0-9]/g, '');
      return (
        s.audio_url &&
        targetTitle.length >= 3 &&
        (st.includes(targetTitle) || targetTitle.includes(st)) &&
        (!targetArtist || sa.includes(targetArtist) || targetArtist.includes(sa))
      );
    });
    if (exact?.audio_url) {
      return {
        url: exact.audio_url,
        lightUrl: exact.audio_url,
        highUrl: exact.audio_url,
        bitrateKbps,
        qualityTier: params.quality === 'high' ? 'high' : 'light',
        source: 'audius',
        sourceLabel: 'Audius Full · FULL',
        isPreview: false,
        title: params.title,
        artist: params.artist,
        videoId: params.youtubeId,
        artworkUrl: exact.cover_url,
        durationSec: exact.durationSec,
      };
    }
  }

  // a3) Exact full-length Creative Commons track match on Jamendo (via VITE_JAMENDO_CLIENT_ID browser fetch)
  if (!excluded.has('jamendo') && params.title && params.artist && targetTitle.length >= 3) {
    const qText = `${params.artist} ${params.title}`.trim();
    const { rawTracks: jamTracks } = await searchJamendoInBrowser(qText, 5, 1400, params.signal);

    const jamExact = jamTracks.find((t) => {
      const jt = (t.title || '').toLowerCase().replace(/[^a-z0-9]/g, '');
      const ja = (t.artistName || '').toLowerCase().replace(/[^a-z0-9]/g, '');
      return (
        Boolean(t.audioUrl) &&
        (jt.includes(targetTitle) || targetTitle.includes(jt)) &&
        (!targetArtist || ja.includes(targetArtist) || targetArtist.includes(ja))
      );
    });
    if (jamExact?.audioUrl) {
      return {
        url: jamExact.audioUrl,
        lightUrl: jamExact.audioUrl,
        highUrl: jamExact.audioUrl,
        bitrateKbps,
        qualityTier: params.quality === 'high' ? 'high' : 'light',
        source: 'jamendo',
        sourceLabel: 'Jamendo Full · FULL',
        isPreview: false,
        title: params.title,
        artist: params.artist,
        videoId: params.youtubeId,
        artworkUrl: jamExact.imageUrl || undefined,
        durationSec: jamExact.durationSec,
      };
    }
  }

  // b) YouTube Music full version (via attached ID, shared cache/catalog, or live Piped search)
  if (!excluded.has('youtube-audio') && params.title) {
    const suppliedYt = params.youtubeId?.trim();
    const localYt = findYoutubeIdFromLocalCatalog(params.title, params.artist);
    let pickedYt =
      (isValidYoutubeVideoIdFormat(suppliedYt) && !excludedYtSet.has(suppliedYt)
        ? suppliedYt
        : undefined) ||
      (isValidYoutubeVideoIdFormat(localYt) && !excludedYtSet.has(localYt)
        ? localYt
        : undefined);
    let alts: string[] = [];
    let durationSec: number | undefined;

    if (!pickedYt && !params.skipNetworkYtResolve) {
      const resolvedYt = await resolveYoutubeIdInBrowser(
        params.title,
        params.artist,
        params.signal,
        params.excludeYoutubeIds
      );
      if (resolvedYt?.videoId) {
        pickedYt = resolvedYt.videoId;
        alts = resolvedYt.alts;
        durationSec = resolvedYt.durationSec;
      }
    }

    if (pickedYt && isValidYoutubeVideoIdFormat(pickedYt)) {
      return {
        url: `yt://${pickedYt}`,
        lightUrl: `yt://${pickedYt}`,
        bitrateKbps: 128,
        qualityTier: 'high',
        source: 'youtube-audio',
        sourceLabel: 'YouTube Music · FULL',
        isPreview: false,
        title: params.title,
        artist: params.artist,
        videoId: pickedYt,
        youtubeAlts: alts,
        durationSec,
      };
    }
  }

  // c) 30s preview fallback (ONLY if Audius/Jamendo AND YouTube Music fail)
  if (!excluded.has('preview')) {
    const directPreview = params.previewUrl?.trim();
    if (directPreview && directPreview.startsWith('http') && !isExpiringDeezerPreview(directPreview)) {
      return {
        url: directPreview,
        lightUrl: directPreview,
        highUrl: directPreview,
        bitrateKbps,
        qualityTier: 'light',
        source: 'preview',
        sourceLabel: 'PREVIEW - 30S',
        isPreview: true,
        title: params.title,
        artist: params.artist,
        videoId: params.youtubeId,
        durationSec: 30,
      };
    }

    const lookupQ = `${params.artist} ${params.title}`.trim();
    if (lookupQ) {
      const [itRes, dzRes] = await Promise.allSettled([
        searchItunesInBrowser(lookupQ, 5, 1500, params.signal),
        searchDeezerInBrowser(lookupQ, 5, 1500),
      ]);
      const itHits = itRes.status === 'fulfilled' ? itRes.value : [];
      const dzHits = dzRes.status === 'fulfilled' ? dzRes.value : [];
      const bestWithPreview =
        itHits.find((h) => Boolean(h.preview_url)) || dzHits.find((h) => Boolean(h.preview_url));
      if (bestWithPreview?.preview_url) {
        return {
          url: bestWithPreview.preview_url,
          lightUrl: bestWithPreview.preview_url,
          highUrl: bestWithPreview.preview_url,
          bitrateKbps,
          qualityTier: 'light',
          source: 'preview',
          sourceLabel: 'PREVIEW - 30S',
          isPreview: true,
          title: params.title,
          artist: params.artist,
          videoId: params.youtubeId,
          artworkUrl: bestWithPreview.cover_url,
          durationSec: 30,
        };
      }
    }
  }

  return null;
}
