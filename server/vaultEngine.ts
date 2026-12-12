import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import type { BeatsRoomKey } from '../src/data/beatsRoomsData.ts';
import {
  ALL_VAULT_PLAYLISTS,
  APPLE_VAULT_CATEGORIES,
  SPOTIFY_VAULT_CATEGORIES,
} from '../src/data/vaultCatalog.ts';
import { YOUTUBE_ROOMS_CATALOG } from '../src/data/youtubeRoomsCatalog.ts';
import type { LiveBeatsSong, LiveVibeTag } from '../src/types/beatsLive.ts';
import type {
  VaultCategoryDefinition,
  VaultCategorySummary,
  VaultHomeResponse,
  VaultPlaylistDefinition,
  VaultPlaylistDetailResponse,
  VaultPlaylistSummary,
  VaultSeedTrack,
  VaultSubVibeKey,
} from '../src/types/beatsVault.ts';
import {
  fetchTrackPreviewUrl,
  findCuratedCatalogYoutubeId,
  isYoutubeVideoOembedValid,
  isYtMatchPlausible,
  resolveLiveSongYouTubeId,
  searchSongsViaYtMusic,
} from './beatsLiveEngine.ts';
import {
  getListenBrainzPublicPayload,
  isValidNonTestLabel,
} from './listenBrainzEngine.ts';
import {
  getCacheBackendInfo,
  REDIS_CACHE_TTL_MS,
  REDIS_CACHE_TTL_SECONDS,
  redisGetJson,
  redisSetJson,
  withSingleFlight,
} from './redisCache.ts';
import { VAULT_SUBVIBE_SEED_BANK } from './vaultSongBank.ts';

const VAULT_REDIS_KEY = 'anibeats:vault:v4';
const VAULT_SINGLE_FLIGHT_KEY = 'anibeats:vault:v4:build';
const VAULT_CACHE_VERSION = 4;
const BANNED_VAULT_REGEX =
  /(\(?\s*genre\s*:|banjar|\bindo\b|pak polisi|happy generation|critical mass|crossroads revolver|the beat selector|lofi hip-hop beats|study academy|exams study|baby lullaby|baby music|baby zen|silent waves|\blatin hits\b|\bacoustic chill\b|\blimelight sound\b|\bpixabay\b|\btesting\b|\btest track\b|\bringtone\b|1 hour|10 hours|full album|karoke|karaoke|\binstrumental cover\b|\bmixtape\b)/i;

export interface EnrichedVaultTrack {
  normKey: string;
  title: string;
  artist: string;
  vibe: LiveVibeTag;
  room: BeatsRoomKey;
  youtubeId?: string;
  youtubeIdAlts?: string[];
  previewUrl?: string;
  coverUrl: string;
  durationSec: number;
}

export interface VaultBankDiskCache {
  version: number;
  updatedAt: string;
  updatedAtMs: number;
  bankBySubVibe: Record<VaultSubVibeKey, EnrichedVaultTrack[]>;
}

let inMemoryVaultBank: VaultBankDiskCache | null = null;
let cachedHomeSnapshot: { updatedAtMs: number; payload: VaultHomeResponse } | null = null;
let vaultSchedulerTimer: ReturnType<typeof setInterval> | null = null;

function getVaultDiskCachePath(): string {
  return path.resolve(process.cwd(), 'data', 'anibeats-vault-v4-cache.json');
}

function normalizeLookupKey(title: string, artist: string): string {
  const clean = (s: string) =>
    s
      .toLowerCase()
      .replace(/\([^)]*\)/g, ' ')
      .replace(/\s+(feat\.?|ft\.?|&|x)\s+.+$/i, '')
      .replace(/[^a-z0-9]/g, '');
  return `${clean(artist)}::${clean(title)}`;
}

function isValidYoutubeId(raw: unknown): raw is string {
  return typeof raw === 'string' && /^[A-Za-z0-9_-]{11}$/.test(raw.trim());
}

function cleanTrackLabel(raw: string): string {
  return raw
    .replace(/\([^)]*genre\s*:[^)]*\)/gi, ' ')
    .replace(/\[[^\]]*genre\s*:[^\]]*\]/gi, ' ')
    .replace(/["“”]?\s*genre\s*:.*$/i, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function isCleanVaultCandidate(title: string, artist: string): boolean {
  if (!title || !artist) return false;
  if (!isValidNonTestLabel(title) || !isValidNonTestLabel(artist)) return false;
  if (BANNED_VAULT_REGEX.test(title) || BANNED_VAULT_REGEX.test(artist)) return false;
  if (title.endsWith('...') || artist.endsWith('...')) return false;
  if (artist.toLowerCase() === 'unknown' || artist.toLowerCase() === 'various artists') return false;
  return true;
}

function makeVaultSongId(playlistId: string, normKey: string): string {
  const hash = crypto
    .createHash('sha1')
    .update(`${playlistId}:${normKey}`)
    .digest('hex')
    .slice(0, 10);
  return `vault-${playlistId}-${hash}`;
}

async function fetchDeezerTracksForBucket(url: string, room: BeatsRoomKey, vibe: LiveVibeTag): Promise<Array<VaultSeedTrack & { previewUrl?: string; coverUrl?: string; durationSec?: number }>> {
  try {
    const res = await fetch(url, {
      headers: { Accept: 'application/json' },
      signal: AbortSignal.timeout(5000),
    });
    if (!res.ok) return [];
    const json = (await res.json()) as {
      data?: Array<{
        title?: string;
        title_short?: string;
        duration?: number;
        preview?: string;
        artist?: { name?: string };
        album?: { cover_xl?: string; cover_big?: string; cover_medium?: string };
      }>;
    };
    const rows = Array.isArray(json.data) ? json.data : [];
    const out: Array<VaultSeedTrack & { previewUrl?: string; coverUrl?: string; durationSec?: number }> = [];
    for (const item of rows) {
      const rawTitle = String(item.title_short || item.title || '');
      const rawArtist = String(item.artist?.name || '');
      if (BANNED_VAULT_REGEX.test(rawTitle) || BANNED_VAULT_REGEX.test(rawArtist)) continue;
      const title = cleanTrackLabel(rawTitle);
      const artist = cleanTrackLabel(rawArtist);
      if (!isCleanVaultCandidate(title, artist)) continue;
      const previewUrl =
        typeof item.preview === 'string' && item.preview.startsWith('http')
          ? item.preview
          : undefined;
      const coverUrl =
        item.album?.cover_xl || item.album?.cover_big || item.album?.cover_medium || undefined;
      const durationSec =
        typeof item.duration === 'number' && item.duration > 30 && item.duration < 900
          ? Math.round(item.duration)
          : undefined;
      out.push({ title, artist, room, vibe, previewUrl, coverUrl, durationSec });
    }
    return out;
  } catch {
    return [];
  }
}

async function fetchItunesTopTracks(): Promise<Array<VaultSeedTrack & { previewUrl?: string; coverUrl?: string; durationSec?: number }>> {
  try {
    const res = await fetch('https://itunes.apple.com/us/rss/topsongs/limit=40/json', {
      headers: { Accept: 'application/json' },
      signal: AbortSignal.timeout(5000),
    });
    if (!res.ok) return [];
    const json = (await res.json()) as {
      feed?: {
        entry?: Array<{
          'im:name'?: { label?: string };
          'im:artist'?: { label?: string };
          'im:image'?: Array<{ label?: string }>;
          link?: Array<{ attributes?: { type?: string; href?: string } }>;
        }>;
      };
    };
    const entries = Array.isArray(json.feed?.entry) ? json.feed.entry : [];
    const out: Array<VaultSeedTrack & { previewUrl?: string; coverUrl?: string; durationSec?: number }> = [];
    for (const entry of entries) {
      const title = cleanTrackLabel(String(entry['im:name']?.label || ''));
      const artist = cleanTrackLabel(String(entry['im:artist']?.label || ''));
      if (!isCleanVaultCandidate(title, artist)) continue;
      const imgs = Array.isArray(entry['im:image']) ? entry['im:image'] : [];
      const rawImg = imgs[imgs.length - 1]?.label;
      const coverUrl = rawImg ? rawImg.replace(/\/\d+x\d+bb\./, '/600x600bb.') : undefined;
      out.push({
        title,
        artist,
        room: 'elsewhere',
        vibe: 'Hype',
        coverUrl,
      });
    }
    return out;
  } catch {
    return [];
  }
}

interface RawCandidateItem {
  subVibe: VaultSubVibeKey;
  normKey: string;
  title: string;
  artist: string;
  vibe: LiveVibeTag;
  room: BeatsRoomKey;
  previewUrl?: string;
  coverUrl?: string;
  durationSec?: number;
  livePriority: boolean;
}

async function gatherLiveAndSeedSubVibeItems(): Promise<Record<VaultSubVibeKey, RawCandidateItem[]>> {
  const buckets = {} as Record<VaultSubVibeKey, RawCandidateItem[]>;
  const allKeys = Object.keys(VAULT_SUBVIBE_SEED_BANK) as VaultSubVibeKey[];
  for (const k of allKeys) {
    buckets[k] = [];
  }

  // Fetch only clean verified chart feeds (Deezer top global chart + iTunes RSS + ListenBrainz charts).
  // Never use Deezer keyword/genre search which returns indie upload spam with "(Genre: ...)" metadata.
  const [dzGlobal, itunesTop, lbPayload] = await Promise.all([
    fetchDeezerTracksForBucket('https://api.deezer.com/chart/0/tracks?limit=35', 'elsewhere', 'Hype'),
    fetchItunesTopTracks(),
    getListenBrainzPublicPayload().catch(() => null),
  ]);

  const seenPerBucket = new Map<VaultSubVibeKey, Set<string>>();
  for (const k of allKeys) seenPerBucket.set(k, new Set<string>());

  const pushToBucket = (
    subVibe: VaultSubVibeKey,
    item: VaultSeedTrack & { previewUrl?: string; coverUrl?: string; durationSec?: number },
    livePriority: boolean
  ) => {
    if (BANNED_VAULT_REGEX.test(item.title) || BANNED_VAULT_REGEX.test(item.artist)) return;
    const title = cleanTrackLabel(item.title);
    const artist = cleanTrackLabel(item.artist);
    if (!isCleanVaultCandidate(title, artist)) return;
    const normKey = normalizeLookupKey(title, artist);
    if (!normKey || normKey.startsWith('::') || normKey.endsWith('::')) return;
    const set = seenPerBucket.get(subVibe);
    if (!set || set.has(normKey)) return;
    set.add(normKey);
    buckets[subVibe].push({
      subVibe,
      normKey,
      title,
      artist,
      vibe: item.vibe || 'Golden Hour',
      room: item.room || 'rnb',
      previewUrl: item.previewUrl,
      coverUrl: item.coverUrl,
      durationSec: item.durationSec,
      livePriority,
    });
  };

  // Curated verified VAULT seed bank ALWAYS leads every vibe & sub-vibe (real RapCaviar, real R&B, real Afrobeats, etc.)
  for (const subVibe of allKeys) {
    for (const seed of VAULT_SUBVIBE_SEED_BANK[subVibe]) {
      pushToBucket(subVibe, seed, false);
    }
  }

  // Append clean global chart songs into Top Hits / Global / New Hits after flagship seed songs
  for (const t of [...dzGlobal, ...itunesTop]) {
    pushToBucket('hits-today', t, true);
    pushToBucket('hits-global', t, true);
  }
  for (const t of itunesTop.slice(0, 20)) {
    pushToBucket('hits-new', t, true);
  }
  if (lbPayload && Array.isArray(lbPayload.topRecordingsThisWeek)) {
    for (const rec of lbPayload.topRecordingsThisWeek.slice(0, 20)) {
      pushToBucket(
        'hits-global',
        { title: rec.title, artist: rec.artist, room: 'elsewhere', vibe: 'Hype' },
        true
      );
    }
  }

  // Supplement from curated YOUTUBE_ROOMS_CATALOG (extra depth for rap/rnb/afrobeats/lofi/piano/study)
  const roomToSubVibes: Partial<Record<BeatsRoomKey, VaultSubVibeKey[]>> = {
    rnb: ['rnb-modern', 'rnb-2026', 'rnb-soul', 'rnb-slow'],
    rap: ['rap-trap', 'rap-2026', 'rap-caviar'],
    'african-music': ['afrobeats-alts', 'amapiano'],
    'classical-piano': ['focus-piano', 'study-instrumental'],
    lofi: ['lofi', 'study-beats'],
    'study-music': ['focus-ambient', 'study-beats'],
  };
  for (const [roomKey, subTargets] of Object.entries(roomToSubVibes) as Array<
    [BeatsRoomKey, VaultSubVibeKey[]]
  >) {
    const items = YOUTUBE_ROOMS_CATALOG[roomKey] ?? [];
    for (let i = 0; i < Math.min(items.length, 45); i++) {
      const cat = items[i];
      const targetSub = subTargets[i % subTargets.length];
      pushToBucket(
        targetSub,
        {
          title: cat.title,
          artist: cat.artist,
          room: roomKey,
          vibe: (cat.vibe as LiveVibeTag) || 'Chill',
        },
        false
      );
    }
  }

  return buckets;
}

async function resolveUniqueVaultTrack(
  cand: RawCandidateItem,
  existingPrev?: EnrichedVaultTrack
): Promise<EnrichedVaultTrack | null> {
  const cleanedTitle = cand.title
    .replace(/\([^)]*\)/g, ' ')
    .replace(/\[[^\]]*\]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  // Reuse cached YT resolution if oEmbed is still good and clean
  if (
    existingPrev &&
    isValidYoutubeId(existingPrev.youtubeId) &&
    isCleanVaultCandidate(existingPrev.title, existingPrev.artist)
  ) {
    const stillOk = await isYoutubeVideoOembedValid(existingPrev.youtubeId);
    if (stillOk) {
      const resolvedPreview =
        existingPrev.previewUrl ||
        cand.previewUrl ||
        (await fetchTrackPreviewUrl(existingPrev.title, existingPrev.artist));
      return {
        normKey: existingPrev.normKey,
        title: cleanTrackLabel(existingPrev.title),
        artist: cleanTrackLabel(existingPrev.artist),
        vibe: existingPrev.vibe,
        room: existingPrev.room,
        youtubeId: existingPrev.youtubeId,
        youtubeIdAlts: existingPrev.youtubeIdAlts ?? [],
        previewUrl: resolvedPreview,
        coverUrl: `https://i.ytimg.com/vi/${existingPrev.youtubeId}/hqdefault.jpg`,
        durationSec: existingPrev.durationSec,
      };
    }
  }

  const [hitsPrimary, hitsFallback, fetchedPreview] = await Promise.all([
    searchSongsViaYtMusic(`${cand.title} ${cand.artist}`, 5, cand.room),
    cleanedTitle && cleanedTitle.toLowerCase() !== cand.title.toLowerCase()
      ? searchSongsViaYtMusic(`${cleanedTitle} ${cand.artist}`, 5, cand.room)
      : Promise.resolve([]),
    cand.previewUrl
      ? Promise.resolve(cand.previewUrl)
      : fetchTrackPreviewUrl(cand.title, cand.artist),
  ]);

  // Prefer official ATV audio hits from ytmusicapi
  const combinedHits = [...hitsPrimary, ...hitsFallback].sort(
    (a, b) => (b.rankScore ?? 0) - (a.rankScore ?? 0)
  );

  const validYtIds: string[] = [];
  let ytDurationSec: number | undefined;

  for (const hit of combinedHits) {
    if (!isValidYoutubeId(hit.youtube_id)) continue;
    if (!isYtMatchPlausible(cand.title, cand.artist, hit.title, hit.artist)) continue;
    const ok = await isYoutubeVideoOembedValid(hit.youtube_id);
    if (!ok) continue;
    if (!validYtIds.includes(hit.youtube_id)) {
      validYtIds.push(hit.youtube_id);
      if (!ytDurationSec && hit.durationSec && hit.durationSec > 30) {
        ytDurationSec = hit.durationSec;
      }
      if (validYtIds.length >= 3) break;
    }
  }

  // Fallback to curated catalog ID only if ytmusicapi returned no embeddable match
  if (validYtIds.length === 0) {
    const catYt = findCuratedCatalogYoutubeId(cand.title, cand.artist);
    if (catYt && isValidYoutubeId(catYt)) {
      const ok = await isYoutubeVideoOembedValid(catYt);
      if (ok) {
        validYtIds.push(catYt);
      }
    }
  }

  // STRICT FULL-SONG RULE: Never keep tracks without a verified YouTube video ID
  const primaryYt = validYtIds[0];
  if (!primaryYt) {
    return null;
  }

  return {
    normKey: cand.normKey,
    title: cleanTrackLabel(cand.title),
    artist: cleanTrackLabel(cand.artist),
    vibe: cand.vibe,
    room: cand.room,
    youtubeId: primaryYt,
    youtubeIdAlts: validYtIds.slice(1),
    previewUrl: fetchedPreview,
    coverUrl: `https://i.ytimg.com/vi/${primaryYt}/hqdefault.jpg`,
    durationSec: ytDurationSec || cand.durationSec || 205,
  };
}

async function readVaultDiskCache(): Promise<VaultBankDiskCache | null> {
  try {
    const raw = await fs.readFile(getVaultDiskCachePath(), 'utf-8');
    const parsed = JSON.parse(raw) as Partial<VaultBankDiskCache>;
    if (
      parsed &&
      parsed.version === VAULT_CACHE_VERSION &&
      parsed.bankBySubVibe &&
      typeof parsed.updatedAtMs === 'number'
    ) {
      return parsed as VaultBankDiskCache;
    }
  } catch {
    // missing or stale
  }
  return null;
}

async function persistVaultDiskAndRedis(payload: VaultBankDiskCache): Promise<void> {
  inMemoryVaultBank = payload;
  cachedHomeSnapshot = null;
  try {
    const file = getVaultDiskCachePath();
    await fs.mkdir(path.dirname(file), { recursive: true });
    await fs.writeFile(file, JSON.stringify(payload), 'utf-8');
  } catch {
    // non-fatal
  }
  await redisSetJson(VAULT_REDIS_KEY, payload, REDIS_CACHE_TTL_SECONDS).catch(() => {});
}

export async function rebuildAndCacheVault(forceRefresh = false): Promise<VaultBankDiskCache> {
  return withSingleFlight(VAULT_SINGLE_FLIGHT_KEY, async () => {
    const existingDisk = inMemoryVaultBank || (await readVaultDiskCache());
    if (
      !forceRefresh &&
      existingDisk &&
      existingDisk.version === VAULT_CACHE_VERSION &&
      Date.now() - existingDisk.updatedAtMs < REDIS_CACHE_TTL_MS
    ) {
      inMemoryVaultBank = existingDisk;
      return existingDisk;
    }

    const prevTrackByKey = new Map<string, EnrichedVaultTrack>();
    if (existingDisk?.bankBySubVibe) {
      for (const list of Object.values(existingDisk.bankBySubVibe)) {
        for (const t of list) {
          if (t?.normKey) prevTrackByKey.set(t.normKey, t);
        }
      }
    }

    const rawBuckets = await gatherLiveAndSeedSubVibeItems();

    // Deduplicate resolution across all 44 sub-vibe buckets so each song hits ytmusicapi at most once
    const uniqueCandidates = new Map<string, RawCandidateItem>();
    for (const list of Object.values(rawBuckets)) {
      for (const item of list) {
        if (!uniqueCandidates.has(item.normKey)) {
          uniqueCandidates.set(item.normKey, item);
        } else {
          const cur = uniqueCandidates.get(item.normKey)!;
          if (!cur.coverUrl && item.coverUrl) {
            cur.coverUrl = item.coverUrl;
          }
        }
      }
    }

    const resolvedMap = new Map<string, EnrichedVaultTrack>();
    const allCandList = Array.from(uniqueCandidates.values());
    const concurrency = 8;

    for (let i = 0; i < allCandList.length; i += concurrency) {
      const slice = allCandList.slice(i, i + concurrency);
      const settled = await Promise.all(
        slice.map((cand) => resolveUniqueVaultTrack(cand, prevTrackByKey.get(cand.normKey)))
      );
      for (let j = 0; j < slice.length; j++) {
        const res = settled[j];
        if (res && isValidYoutubeId(res.youtubeId) && isCleanVaultCandidate(res.title, res.artist)) {
          resolvedMap.set(slice[j].normKey, res);
        }
      }
    }

    const bankBySubVibe = {} as Record<VaultSubVibeKey, EnrichedVaultTrack[]>;
    for (const [subKey, items] of Object.entries(rawBuckets) as Array<
      [VaultSubVibeKey, RawCandidateItem[]]
    >) {
      const enrichedList: EnrichedVaultTrack[] = [];
      for (const item of items) {
        const resolved = resolvedMap.get(item.normKey);
        if (!resolved || !isValidYoutubeId(resolved.youtubeId)) continue;
        enrichedList.push({
          ...resolved,
          vibe: item.vibe || resolved.vibe,
          room: item.room || resolved.room,
        });
      }
      bankBySubVibe[subKey] = enrichedList;
    }

    const nowMs = Date.now();
    const built: VaultBankDiskCache = {
      version: VAULT_CACHE_VERSION,
      updatedAt: new Date(nowMs).toISOString(),
      updatedAtMs: nowMs,
      bankBySubVibe,
    };

    await persistVaultDiskAndRedis(built);
    return built;
  });
}

async function ensureVaultBankReady(): Promise<VaultBankDiskCache> {
  if (
    inMemoryVaultBank &&
    inMemoryVaultBank.version === VAULT_CACHE_VERSION &&
    Date.now() - inMemoryVaultBank.updatedAtMs < REDIS_CACHE_TTL_MS
  ) {
    return inMemoryVaultBank;
  }

  const fromRedis = await redisGetJson<VaultBankDiskCache>(VAULT_REDIS_KEY).catch(() => null);
  if (
    fromRedis &&
    fromRedis.version === VAULT_CACHE_VERSION &&
    fromRedis.bankBySubVibe &&
    Date.now() - fromRedis.updatedAtMs < REDIS_CACHE_TTL_MS
  ) {
    inMemoryVaultBank = fromRedis;
    return fromRedis;
  }

  const fromDisk = await readVaultDiskCache();
  if (fromDisk && fromDisk.version === VAULT_CACHE_VERSION) {
    inMemoryVaultBank = fromDisk;
    if (Date.now() - fromDisk.updatedAtMs >= REDIS_CACHE_TTL_MS) {
      void rebuildAndCacheVault(true).catch(() => {});
    }
    return fromDisk;
  }

  return rebuildAndCacheVault(true);
}

function buildRotatedPool(
  list: EnrichedVaultTrack[],
  offset: number
): EnrichedVaultTrack[] {
  if (list.length <= 1) return list;
  const shift = ((offset % list.length) + list.length) % list.length;
  return [...list.slice(shift), ...list.slice(0, shift)];
}

function assembleTracksForPlaylist(
  pl: VaultPlaylistDefinition,
  bank: VaultBankDiskCache
): LiveBeatsSong[] {
  const target = pl.targetTrackCount;
  const seenKeys = new Set<string>();
  const picked: EnrichedVaultTrack[] = [];

  const anchorSet = (pl.anchorArtists ?? []).map((a) => a.toLowerCase());

  const matchesPianoIfNeeded = (track: EnrichedVaultTrack): boolean => {
    if (!pl.requirePianoTitle) return true;
    return /\bpiano\b/i.test(track.title);
  };

  const addCandidates = (cands: EnrichedVaultTrack[], strictPiano: boolean) => {
    for (const c of cands) {
      if (picked.length >= target) break;
      if (!c.youtubeId) continue; // Only put guaranteed full-track YouTube playable tracks first
      if (seenKeys.has(c.normKey)) continue;
      if (strictPiano && !matchesPianoIfNeeded(c)) continue;
      seenKeys.add(c.normKey);
      picked.push(c);
    }
  };

  // Gather candidates across declared sub-vibes, prioritizing anchorArtists & playlist order offset
  const subPools: EnrichedVaultTrack[] = [];
  for (let sIdx = 0; sIdx < pl.subVibes.length; sIdx++) {
    const bucket = bank.bankBySubVibe[pl.subVibes[sIdx]] ?? [];
    const rotated = buildRotatedPool(bucket, (pl.order - 1) * 3 + sIdx * 2);
    subPools.push(...rotated);
  }

  // Boost anchor artists to top of the playlist
  if (anchorSet.length > 0) {
    const anchored = subPools.filter((t) =>
      anchorSet.some((a) => t.artist.toLowerCase().includes(a))
    );
    const others = subPools.filter(
      (t) => !anchorSet.some((a) => t.artist.toLowerCase().includes(a))
    );
    addCandidates([...anchored, ...others], true);
  } else {
    addCandidates(subPools, true);
  }

  // Fallback 1: same-room tracks from entire bank (strictly matching Piano if required)
  if (picked.length < target) {
    const allBankTracks: EnrichedVaultTrack[] = [];
    for (const list of Object.values(bank.bankBySubVibe)) {
      allBankTracks.push(...list);
    }
    const sameRoom = buildRotatedPool(
      allBankTracks.filter((t) => t.room === pl.defaultRoom),
      pl.order * 5
    );
    addCandidates(sameRoom, true);
  }

  // Fallback 2: relax piano title constraint only if needed to reach 15, or pull broad tracks for 40
  if (picked.length < target) {
    if (pl.requirePianoTitle) {
      addCandidates(subPools, false);
    }
    if (picked.length < target) {
      const relatedPool: EnrichedVaultTrack[] = [];
      for (const list of Object.values(bank.bankBySubVibe)) {
        relatedPool.push(...list);
      }
      addCandidates(buildRotatedPool(relatedPool, pl.order * 7), false);
    }
  }

  return picked.map((t, idx) => ({
    id: makeVaultSongId(pl.id, t.normKey),
    title: t.title,
    artist: t.artist,
    cover_url: t.coverUrl,
    room: pl.defaultRoom || t.room,
    vibe: t.vibe || pl.defaultVibe,
    youtube_id: t.youtubeId,
    youtube_id_alts: t.youtubeIdAlts,
    preview_url: t.previewUrl || undefined,
    credit: `Originally curated by ${pl.curator}`,
    sourceProvider: 'ytmusic',
    rankScore: 100 - idx,
    durationSec: t.durationSec,
    inDb: true,
  }));
}

function pickDistinctFourCovers(urls: string[]): string[] {
  const unique: string[] = [];
  for (const url of urls) {
    if (!url || unique.includes(url)) continue;
    unique.push(url);
    if (unique.length >= 4) break;
  }
  while (unique.length > 0 && unique.length < 4) {
    unique.push(unique[unique.length % unique.length] || unique[0]);
  }
  return unique;
}

function toPlaylistSummary(
  pl: VaultPlaylistDefinition,
  bank: VaultBankDiskCache
): VaultPlaylistSummary {
  const tracks = assembleTracksForPlaylist(pl, bank);
  const trackCount = tracks.length;
  const coverImages = pickDistinctFourCovers(tracks.map((t) => t.cover_url));
  return {
    id: pl.id,
    categoryId: pl.categoryId,
    categoryName: pl.categoryName,
    platform: pl.platform,
    order: pl.order,
    name: pl.name,
    vibeTag: pl.vibeTag,
    curator: pl.curator,
    gradientCss: pl.gradientCss,
    coverImages,
    trackCount,
    trackCountLabel: `${trackCount} tracks`,
    exampleArtists: pl.exampleArtists,
  };
}

function toCategorySummary(
  cat: VaultCategoryDefinition,
  bank: VaultBankDiskCache
): VaultCategorySummary {
  const playlists = cat.playlists.map((pl) => toPlaylistSummary(pl, bank));
  const coverImages = pickDistinctFourCovers(
    playlists.flatMap((pl) => pl.coverImages)
  );
  return {
    id: cat.id,
    platform: cat.platform,
    order: cat.order,
    name: cat.name,
    vibeTag: cat.vibeTag,
    gradientCss: cat.gradientCss,
    coverImages,
    playlistCountLabel: cat.playlistCountLabel,
    playlists,
  };
}

export async function getVaultHomePayload(): Promise<VaultHomeResponse> {
  const bank = await ensureVaultBankReady();
  const info = getCacheBackendInfo();

  if (cachedHomeSnapshot && cachedHomeSnapshot.updatedAtMs === bank.updatedAtMs) {
    return {
      ...cachedHomeSnapshot.payload,
      cacheBackend: info.backend,
    };
  }

  const payload: VaultHomeResponse = {
    updatedAt: bank.updatedAt,
    cacheBackend: info.backend,
    ttlSeconds: info.ttlSeconds,
    spotifyCategories: SPOTIFY_VAULT_CATEGORIES.map((c) => toCategorySummary(c, bank)),
    appleCategories: APPLE_VAULT_CATEGORIES.map((c) => toCategorySummary(c, bank)),
  };

  cachedHomeSnapshot = {
    updatedAtMs: bank.updatedAtMs,
    payload,
  };
  return payload;
}

export async function getVaultPlaylistDetail(
  playlistId: string
): Promise<VaultPlaylistDetailResponse | null> {
  const def = ALL_VAULT_PLAYLISTS.find((p) => p.id === playlistId);
  if (!def) return null;
  const bank = await ensureVaultBankReady();
  const detailRedisKey = `anibeats:vault:v${VAULT_CACHE_VERSION}:pl:${playlistId}:${bank.updatedAtMs}`;
  const cachedDetail = await redisGetJson<VaultPlaylistDetailResponse>(detailRedisKey);
  if (cachedDetail && Array.isArray(cachedDetail.tracks) && cachedDetail.tracks.length > 0) {
    return cachedDetail;
  }

  const tracks = assembleTracksForPlaylist(def, bank);
  const coverImages = pickDistinctFourCovers(tracks.map((t) => t.cover_url));
  const summary: VaultPlaylistSummary = {
    id: def.id,
    categoryId: def.categoryId,
    categoryName: def.categoryName,
    platform: def.platform,
    order: def.order,
    name: def.name,
    vibeTag: def.vibeTag,
    curator: def.curator,
    gradientCss: def.gradientCss,
    coverImages,
    trackCount: tracks.length,
    trackCountLabel: `${tracks.length} tracks`,
    exampleArtists: def.exampleArtists,
  };
  const detail: VaultPlaylistDetailResponse = {
    updatedAt: bank.updatedAt,
    playlist: summary,
    tracks,
  };
  void redisSetJson(detailRedisKey, detail, REDIS_CACHE_TTL_SECONDS).catch(() => {});
  return detail;
}

export function startVaultScheduler(): void {
  if (vaultSchedulerTimer) return;
  void ensureVaultBankReady().catch(() => {});
  vaultSchedulerTimer = setInterval(() => {
    void rebuildAndCacheVault(true).catch(() => {});
  }, REDIS_CACHE_TTL_MS);
}

/**
 * Replaces a dead/unplayable track in the cached Vault bank with either a verified
 * alternate YouTube ID or by pruning the dead track so assembleTracksForPlaylist fills
 * its slot with a verified same-vibe track.
 */
export async function replaceDeadVaultTrack(opts: {
  songId?: string;
  title: string;
  artist: string;
  playlistId?: string;
  failedYoutubeIds?: string[];
}): Promise<{ action: 're-resolved' | 'replaced' | 'none'; song?: LiveBeatsSong }> {
  const cleanTitle = cleanTrackLabel(opts.title);
  const cleanArtist = cleanTrackLabel(opts.artist);
  if (!cleanTitle || !cleanArtist) return { action: 'none' };

  const bank = await ensureVaultBankReady();
  const targetKey = normalizeLookupKey(cleanTitle, cleanArtist);
  const excluded = new Set<string>(
    (opts.failedYoutubeIds ?? []).map((id) => id.trim()).filter(isValidYoutubeId)
  );

  let matchedTrack: EnrichedVaultTrack | undefined;
  for (const list of Object.values(bank.bankBySubVibe)) {
    for (const item of list) {
      if (
        item.normKey === targetKey ||
        (opts.songId && opts.playlistId && makeVaultSongId(opts.playlistId, item.normKey) === opts.songId)
      ) {
        if (isValidYoutubeId(item.youtubeId)) excluded.add(item.youtubeId);
        matchedTrack = item;
        break;
      }
    }
    if (matchedTrack) break;
  }

  const resolved = await resolveLiveSongYouTubeId(
    cleanTitle,
    cleanArtist,
    matchedTrack?.room,
    Array.from(excluded)
  );

  if (resolved.youtube_id && !excluded.has(resolved.youtube_id)) {
    let foundAny = false;
    const nextBuckets = { ...bank.bankBySubVibe };
    for (const subKey of Object.keys(nextBuckets) as VaultSubVibeKey[]) {
      nextBuckets[subKey] = (nextBuckets[subKey] ?? []).map((item) => {
        if (item.normKey !== targetKey && !(matchedTrack && item.normKey === matchedTrack.normKey)) {
          return item;
        }
        foundAny = true;
        return {
          ...item,
          youtubeId: resolved.youtube_id,
          youtubeIdAlts: resolved.youtube_id_alts ?? [],
          previewUrl: resolved.preview_url || item.previewUrl,
          coverUrl: `https://i.ytimg.com/vi/${resolved.youtube_id}/hqdefault.jpg`,
        };
      });
    }

    if (foundAny && matchedTrack) {
      await persistVaultDiskAndRedis({ ...bank, bankBySubVibe: nextBuckets });
      return {
        action: 're-resolved',
        song: {
          id: opts.songId || makeVaultSongId(opts.playlistId || 'vault', matchedTrack.normKey),
          title: matchedTrack.title,
          artist: matchedTrack.artist,
          cover_url: `https://i.ytimg.com/vi/${resolved.youtube_id}/hqdefault.jpg`,
          room: matchedTrack.room,
          vibe: matchedTrack.vibe,
          youtube_id: resolved.youtube_id,
          youtube_id_alts: resolved.youtube_id_alts,
          preview_url: resolved.preview_url || matchedTrack.previewUrl,
          credit: 'Originally curated by ANIBEATS',
          sourceProvider: 'ytmusic',
          rankScore: 95,
          durationSec: matchedTrack.durationSec,
          inDb: true,
        },
      };
    }
  }

  // Otherwise prune the unplayable entry from vault bank buckets so the next healthy same-vibe track fills the slot
  let removedAny = false;
  const prunedBuckets = { ...bank.bankBySubVibe };
  for (const subKey of Object.keys(prunedBuckets) as VaultSubVibeKey[]) {
    const orig = prunedBuckets[subKey] ?? [];
    const filtered = orig.filter(
      (item) => item.normKey !== targetKey && !(matchedTrack && item.normKey === matchedTrack.normKey)
    );
    if (filtered.length !== orig.length) {
      removedAny = true;
      prunedBuckets[subKey] = filtered;
    }
  }

  if (!removedAny) {
    return { action: 'none' };
  }

  const nextBank: VaultBankDiskCache = { ...bank, bankBySubVibe: prunedBuckets };
  await persistVaultDiskAndRedis(nextBank);

  let replacementSong: LiveBeatsSong | undefined;
  if (opts.playlistId) {
    const def = ALL_VAULT_PLAYLISTS.find((p) => p.id === opts.playlistId);
    if (def) {
      const assembled = assembleTracksForPlaylist(def, nextBank);
      replacementSong = assembled[assembled.length - 1] ?? assembled[0];
    }
  }

  return {
    action: 'replaced',
    song: replacementSong,
  };
}

