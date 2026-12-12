import fs from 'node:fs/promises';
import path from 'node:path';
import {
  ELSEWHERE_ARTISTS,
  MODERN_RNB_ARTISTS,
  ON_THE_RADAR_EMERGING_VOICES,
} from '../src/data/beatsRoomsData.ts';
import type { LiveBeatsSong } from '../src/types/beatsLive.ts';
import {
  REDIS_CACHE_TTL_MS,
  REDIS_CACHE_TTL_SECONDS,
  getCacheBackendInfo,
  redisGetJson,
  redisSetJson,
  withSingleFlight,
} from './redisCache.ts';

const LB_USER_AGENT = 'ANIBEATS/1.0 (https://anibeats.app)';
const LB_SIMILAR_ALGO =
  'session_based_days_7500_session_300_contribution_5_threshold_10_limit_100_filter_True_skip_30';
const UUID_MBID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const REDIS_KEY_BUNDLE = 'anibeats:lb:bundle:v1';
const REDIS_KEY_TOP_ARTISTS = 'anibeats:lb:top_artists:this_week';
const REDIS_KEY_TOP_RECORDINGS = 'anibeats:lb:top_recordings:this_week';
const REDIS_KEY_SIMILAR_PRD = 'anibeats:lb:similar_artists:prd';
const REDIS_KEY_MBID_DICT = 'anibeats:lb:mbid_dict:v1';

export interface SimilarArtistSummary {
  artistMbid: string;
  name: string;
  score: number;
}

export interface ListenBrainzArtistStat {
  artistMbid: string;
  name: string;
  listensThisWeek: number;
  rank: number;
  similarArtists: SimilarArtistSummary[];
}

export interface ListenBrainzRecordingStat {
  recordingMbid: string;
  title: string;
  artist: string;
  artistMbids: string[];
  listensThisWeek: number;
  releaseMbid?: string;
  caaReleaseMbid?: string;
  caaId?: number;
  rank: number;
}

export interface PrdArtistInsight {
  id: string;
  name: string;
  artistMbid?: string;
  listensThisWeek: number;
  similarArtists: string[];
}

export interface ListenBrainzNightlySnapshot {
  version: number;
  updatedAt: string;
  updatedAtMs: number;
  topArtistsThisWeek: ListenBrainzArtistStat[];
  topRecordingsThisWeek: ListenBrainzRecordingStat[];
  prdArtistsByKey: Record<string, PrdArtistInsight>;
  similarArtistsByName: Record<string, string[]>;
  weeklyListensByArtist: Record<string, number>;
  recordingStatsByKey: Record<
    string,
    { recordingMbid: string; listensThisWeek: number; artistMbid?: string }
  >;
}

interface MbidDictionaryDisk {
  version: number;
  artists: Record<string, { mbid: string; name: string }>;
  recordings: Record<string, { mbid: string; title: string; artist: string; artistMbid?: string }>;
}

let mbidDictCache: MbidDictionaryDisk | null = null;
let mbQueue: Promise<unknown> = Promise.resolve();
let lastMbCallMs = 0;

function getMbidDictFile(): string {
  return path.resolve(process.cwd(), 'data', 'anibeats-mbid-cache.json');
}

export function normalizeLbKey(val: string): string {
  return String(val ?? '')
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\([^)]*(feat|ft\.|with|official|remix|live|version)[^)]*\)/gi, ' ')
    .replace(/\s+(feat\.?|ft\.?|&|,|x)\s+.+$/i, '')
    .replace(/[^a-z0-9]/g, '');
}

export function normalizeRecordingKey(title: string, artist: string): string {
  const cleanTitle = String(title ?? '')
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\([^)]*(feat|ft\.|with|official|remix|live|version)[^)]*\)/gi, ' ')
    .replace(/\s+(feat\.?|ft\.?)\s+.+$/i, '')
    .replace(/[^a-z0-9]/g, '');
  return `${normalizeLbKey(artist)}::${cleanTitle}`;
}

export function isValidMbid(raw: unknown): raw is string {
  return typeof raw === 'string' && UUID_MBID_REGEX.test(raw.trim());
}

/**
 * Blocks placeholder / test tracks and artists such as "Testing", "Test Track", "[test]", etc.
 */
export function isValidNonTestLabel(raw: unknown): boolean {
  const s = String(raw ?? '').trim();
  if (!s) return false;
  const lower = s.toLowerCase();
  if (
    lower === 'testing' ||
    lower === 'test' ||
    lower === 'test track' ||
    lower === 'test song' ||
    lower === 'test artist' ||
    lower === 'untitled test' ||
    lower === 'dummy' ||
    lower === 'placeholder' ||
    lower === 'sample track' ||
    lower === '[unknown]' ||
    lower === 'unknown'
  ) {
    return false;
  }
  if (/^[\[(]?\s*testing\s*[\])]?$/i.test(s)) return false;
  if (/^[\[(]\s*test\s*[\])]$/i.test(s)) return false;
  if (/\btesting\b/i.test(s) && s.length <= 24 && /^(test|testing|my testing|demo testing)/i.test(s)) {
    return false;
  }
  return true;
}

async function loadMbidDict(): Promise<MbidDictionaryDisk> {
  if (mbidDictCache) return mbidDictCache;
  const fromRedis = await redisGetJson<MbidDictionaryDisk>(REDIS_KEY_MBID_DICT);
  if (fromRedis && fromRedis.artists && fromRedis.recordings) {
    mbidDictCache = fromRedis;
    return fromRedis;
  }
  try {
    const raw = await fs.readFile(getMbidDictFile(), 'utf-8');
    const parsed = JSON.parse(raw) as Partial<MbidDictionaryDisk>;
    mbidDictCache = {
      version: 1,
      artists: parsed.artists ?? {},
      recordings: parsed.recordings ?? {},
    };
  } catch {
    mbidDictCache = { version: 1, artists: {}, recordings: {} };
  }
  return mbidDictCache;
}

async function persistMbidDict(dict: MbidDictionaryDisk): Promise<void> {
  mbidDictCache = dict;
  await redisSetJson(REDIS_KEY_MBID_DICT, dict, REDIS_CACHE_TTL_SECONDS);
  try {
    const file = getMbidDictFile();
    await fs.mkdir(path.dirname(file), { recursive: true });
    await fs.writeFile(file, JSON.stringify(dict, null, 2), 'utf-8');
  } catch {
    // ignore disk write issues
  }
}

/**
 * Serialized, rate-limited MusicBrainz lookup (~1 req per 1.2s) with 503/429 retry.
 */
async function queryMusicBrainzJson<T>(url: string): Promise<T | null> {
  const run = mbQueue.then(async () => {
    const waitMs = Math.max(0, 1200 - (Date.now() - lastMbCallMs));
    if (waitMs > 0) {
      await new Promise((r) => setTimeout(r, waitMs));
    }

    for (let attempt = 0; attempt < 3; attempt++) {
      lastMbCallMs = Date.now();
      try {
        const res = await fetch(url, {
          headers: {
            'User-Agent': LB_USER_AGENT,
            Accept: 'application/json',
          },
          signal: AbortSignal.timeout(7000),
        });
        if (res.ok) {
          return (await res.json()) as T;
        }
        if (res.status === 503 || res.status === 429) {
          await new Promise((r) => setTimeout(r, 1500 * (attempt + 1)));
          continue;
        }
        return null;
      } catch {
        await new Promise((r) => setTimeout(r, 1000 * (attempt + 1)));
      }
    }
    return null;
  });
  mbQueue = run.catch(() => null);
  return run;
}

async function resolveArtistMbidViaMusicBrainz(
  artistName: string,
  dict: MbidDictionaryDisk
): Promise<string | undefined> {
  if (!isValidNonTestLabel(artistName)) return undefined;
  const key = normalizeLbKey(artistName);
  if (!key) return undefined;

  const existing = dict.artists[key];
  if (existing && isValidMbid(existing.mbid)) {
    return existing.mbid;
  }

  const queryUrl = `https://musicbrainz.org/ws/2/artist/?query=artist:${encodeURIComponent(
    `"${artistName}"`
  )}&fmt=json&limit=3`;
  const data = await queryMusicBrainzJson<{
    artists?: Array<{ id?: string; name?: string; score?: number }>;
  }>(queryUrl);

  const best = data?.artists?.find((a) => isValidMbid(a.id) && isValidNonTestLabel(a.name));
  if (best?.id) {
    dict.artists[key] = { mbid: best.id.trim(), name: best.name || artistName };
    return best.id.trim();
  }
  return undefined;
}

export async function resolveRecordingMbidViaMusicBrainz(
  title: string,
  artist: string,
  dict?: MbidDictionaryDisk
): Promise<string | undefined> {
  if (!isValidNonTestLabel(title) || !isValidNonTestLabel(artist)) return undefined;
  const activeDict = dict ?? (await loadMbidDict());
  const recKey = normalizeRecordingKey(title, artist);
  if (!recKey || recKey === '::') return undefined;

  const existing = activeDict.recordings[recKey];
  if (existing && isValidMbid(existing.mbid)) {
    return existing.mbid;
  }

  const cleanTitle = title.replace(/"/g, '').trim();
  const cleanArtist = artist.split(/,|&|feat\.|ft\./i)[0]?.replace(/"/g, '').trim() || artist;
  const q = `recording:"${cleanTitle}" AND artist:"${cleanArtist}"`;
  const url = `https://musicbrainz.org/ws/2/recording/?query=${encodeURIComponent(q)}&fmt=json&limit=3`;

  const data = await queryMusicBrainzJson<{
    recordings?: Array<{
      id?: string;
      title?: string;
      'artist-credit'?: Array<{ name?: string; artist?: { id?: string; name?: string } }>;
    }>;
  }>(url);

  const match = data?.recordings?.find((r) => isValidMbid(r.id) && isValidNonTestLabel(r.title));
  if (match?.id) {
    const artistMbid = match['artist-credit']?.[0]?.artist?.id;
    activeDict.recordings[recKey] = {
      mbid: match.id.trim(),
      title: match.title || title,
      artist,
      artistMbid: isValidMbid(artistMbid) ? artistMbid.trim() : undefined,
    };
    return match.id.trim();
  }
  return undefined;
}

async function fetchSitewideTopArtistsThisWeek(): Promise<ListenBrainzArtistStat[]> {
  try {
    const res = await fetch(
      'https://api.listenbrainz.org/1/stats/sitewide/artists?range=this_week&count=500',
      {
        headers: { 'User-Agent': LB_USER_AGENT, Accept: 'application/json' },
        signal: AbortSignal.timeout(10000),
      }
    );
    if (!res.ok) return [];
    const json = (await res.json()) as {
      payload?: {
        artists?: Array<{
          artist_mbid?: string;
          artist_name?: string;
          listen_count?: number;
        }>;
      };
    };

    const raw = Array.isArray(json.payload?.artists) ? json.payload.artists : [];
    const seenMbids = new Set<string>();
    const out: ListenBrainzArtistStat[] = [];

    for (const item of raw) {
      const name = String(item.artist_name ?? '').trim();
      const mbid = String(item.artist_mbid ?? '').trim();
      const listens = Math.max(0, Math.floor(Number(item.listen_count ?? 0) || 0));
      if (!isValidNonTestLabel(name)) continue;
      if (!isValidMbid(mbid)) continue;
      if (seenMbids.has(mbid)) continue;
      seenMbids.add(mbid);

      out.push({
        artistMbid: mbid,
        name,
        listensThisWeek: listens,
        rank: out.length + 1,
        similarArtists: [],
      });
    }
    return out;
  } catch {
    return [];
  }
}

async function fetchSitewideTopRecordingsThisWeek(): Promise<ListenBrainzRecordingStat[]> {
  try {
    const res = await fetch(
      'https://api.listenbrainz.org/1/stats/sitewide/recordings?range=this_week&count=500',
      {
        headers: { 'User-Agent': LB_USER_AGENT, Accept: 'application/json' },
        signal: AbortSignal.timeout(10000),
      }
    );
    if (!res.ok) return [];
    const json = (await res.json()) as {
      payload?: {
        recordings?: Array<{
          recording_mbid?: string;
          track_name?: string;
          artist_name?: string;
          artist_mbids?: string[];
          listen_count?: number;
          release_mbid?: string;
          caa_release_mbid?: string;
          caa_id?: number;
        }>;
      };
    };

    const raw = Array.isArray(json.payload?.recordings) ? json.payload.recordings : [];
    const claimedMbids = new Set<string>();
    const claimedKeys = new Set<string>();
    const out: ListenBrainzRecordingStat[] = [];

    for (const item of raw) {
      const title = String(item.track_name ?? '').trim();
      const artist = String(item.artist_name ?? '').trim();
      const mbid = String(item.recording_mbid ?? '').trim();
      const listens = Math.max(0, Math.floor(Number(item.listen_count ?? 0) || 0));

      if (!isValidNonTestLabel(title) || !isValidNonTestLabel(artist)) continue;
      if (!isValidMbid(mbid)) continue;

      // 1 song = 1 MBID, never duplicate
      const recKey = normalizeRecordingKey(title, artist);
      if (claimedMbids.has(mbid) || claimedKeys.has(recKey)) continue;
      claimedMbids.add(mbid);
      claimedKeys.add(recKey);

      const artistMbids = Array.isArray(item.artist_mbids)
        ? item.artist_mbids.filter((id) => isValidMbid(id))
        : [];

      out.push({
        recordingMbid: mbid,
        title,
        artist,
        artistMbids,
        listensThisWeek: listens,
        releaseMbid: isValidMbid(item.release_mbid) ? item.release_mbid : undefined,
        caaReleaseMbid: isValidMbid(item.caa_release_mbid) ? item.caa_release_mbid : undefined,
        caaId: typeof item.caa_id === 'number' ? item.caa_id : undefined,
        rank: out.length + 1,
      });
    }

    return out;
  } catch {
    return [];
  }
}

async function fetchArtistWeeklyListens(artistMbid: string): Promise<number> {
  if (!isValidMbid(artistMbid)) return 0;
  try {
    const res = await fetch(
      `https://api.listenbrainz.org/1/stats/artist/${encodeURIComponent(artistMbid)}/listeners?range=this_week`,
      {
        headers: { 'User-Agent': LB_USER_AGENT, Accept: 'application/json' },
        signal: AbortSignal.timeout(6000),
      }
    );
    if (!res.ok) return 0;
    const json = (await res.json()) as {
      payload?: { total_listen_count?: number };
    };
    return Math.max(0, Math.floor(Number(json.payload?.total_listen_count ?? 0) || 0));
  } catch {
    return 0;
  }
}

async function fetchSimilarArtistsFromLabs(
  artistMbid: string,
  selfName: string
): Promise<SimilarArtistSummary[]> {
  if (!isValidMbid(artistMbid)) return [];
  try {
    const url = `https://labs.api.listenbrainz.org/similar-artists/json?artist_mbids=${encodeURIComponent(
      artistMbid
    )}&algorithm=${LB_SIMILAR_ALGO}`;
    const res = await fetch(url, {
      headers: { 'User-Agent': LB_USER_AGENT, Accept: 'application/json' },
      signal: AbortSignal.timeout(7000),
    });
    if (!res.ok) return [];
    const json = (await res.json()) as Array<{
      artist_mbid?: string;
      name?: string;
      score?: number;
    }>;
    if (!Array.isArray(json)) return [];

    const selfNorm = normalizeLbKey(selfName);
    const seen = new Set<string>();
    const out: SimilarArtistSummary[] = [];

    for (const row of json) {
      const name = String(row.name ?? '').trim();
      const mbid = String(row.artist_mbid ?? '').trim();
      if (!isValidNonTestLabel(name) || !isValidMbid(mbid)) continue;
      const norm = normalizeLbKey(name);
      if (!norm || norm === selfNorm || seen.has(mbid) || seen.has(norm)) continue;
      seen.add(mbid);
      seen.add(norm);
      out.push({
        artistMbid: mbid,
        name,
        score: Number(row.score ?? 0) || 0,
      });
      if (out.length >= 6) break;
    }
    return out;
  } catch {
    return [];
  }
}

function collectPrdArtists(): Array<{ id: string; name: string }> {
  const seen = new Set<string>();
  const list: Array<{ id: string; name: string }> = [];

  for (const a of MODERN_RNB_ARTISTS) {
    const k = normalizeLbKey(a.name);
    if (k && !seen.has(k)) {
      seen.add(k);
      list.push({ id: a.id, name: a.name });
    }
  }
  for (const a of ELSEWHERE_ARTISTS) {
    const primary = a.name.split('&')[0]?.trim() || a.name;
    const k = normalizeLbKey(primary);
    if (k && !seen.has(k)) {
      seen.add(k);
      list.push({ id: a.id, name: primary });
    }
  }
  for (const v of ON_THE_RADAR_EMERGING_VOICES) {
    const k = normalizeLbKey(v.artist);
    if (k && !seen.has(k)) {
      seen.add(k);
      list.push({ id: v.id, name: v.artist });
    }
  }
  return list;
}

/**
 * Nightly ListenBrainz + MusicBrainz sync job.
 * Guarded by single-flight + 24h Redis cache so 100M users = 1 upstream fetch.
 */
export async function runListenBrainzNightlySync(
  force = false
): Promise<ListenBrainzNightlySnapshot> {
  if (!force) {
    const cached = await redisGetJson<ListenBrainzNightlySnapshot>(REDIS_KEY_BUNDLE);
    if (
      cached &&
      cached.version === 1 &&
      cached.updatedAtMs > 0 &&
      Date.now() - cached.updatedAtMs < REDIS_CACHE_TTL_MS &&
      (cached.topArtistsThisWeek.length > 0 || cached.topRecordingsThisWeek.length > 0)
    ) {
      return cached;
    }
  }

  return withSingleFlight('lb:nightly-sync', async () => {
    const existing = await redisGetJson<ListenBrainzNightlySnapshot>(REDIS_KEY_BUNDLE);
    if (
      !force &&
      existing &&
      existing.version === 1 &&
      existing.updatedAtMs > 0 &&
      Date.now() - existing.updatedAtMs < REDIS_CACHE_TTL_MS &&
      (existing.topArtistsThisWeek.length > 0 || existing.topRecordingsThisWeek.length > 0)
    ) {
      return existing;
    }

    const dict = await loadMbidDict();

    // 1. Fetch sitewide top artists & recordings this week from ListenBrainz
    const [topArtistsThisWeek, topRecordingsThisWeek] = await Promise.all([
      fetchSitewideTopArtistsThisWeek(),
      fetchSitewideTopRecordingsThisWeek(),
    ]);

    const weeklyListensByArtist: Record<string, number> = {};
    const artistMbidByKey = new Map<string, string>();
    const similarArtistsByName: Record<string, string[]> = {
      ...(existing?.similarArtistsByName ?? {}),
    };

    for (const artist of topArtistsThisWeek) {
      const k = normalizeLbKey(artist.name);
      if (k) {
        weeklyListensByArtist[k] = artist.listensThisWeek;
        artistMbidByKey.set(k, artist.artistMbid);
        if (!dict.artists[k]) {
          dict.artists[k] = { mbid: artist.artistMbid, name: artist.name };
        }
      }
    }

    const recordingStatsByKey: ListenBrainzNightlySnapshot['recordingStatsByKey'] = {};
    for (const rec of topRecordingsThisWeek) {
      const recKey = normalizeRecordingKey(rec.title, rec.artist);
      if (recKey && recKey !== '::') {
        recordingStatsByKey[recKey] = {
          recordingMbid: rec.recordingMbid,
          listensThisWeek: rec.listensThisWeek,
          artistMbid: rec.artistMbids[0],
        };
        if (!dict.recordings[recKey]) {
          dict.recordings[recKey] = {
            mbid: rec.recordingMbid,
            title: rec.title,
            artist: rec.artist,
            artistMbid: rec.artistMbids[0],
          };
        }
      }
      const ak = normalizeLbKey(rec.artist);
      if (ak && rec.artistMbids[0] && !artistMbidByKey.has(ak)) {
        artistMbidByKey.set(ak, rec.artistMbids[0]);
      }
    }

    // 2. Match PRD artists to MusicBrainz IDs & fetch weekly listens + similar artists
    const prdArtists = collectPrdArtists();
    const prdArtistsByKey: Record<string, PrdArtistInsight> = {};

    // First resolve MBIDs from cached dictionary / ListenBrainz top 500, and query MusicBrainz for uncached PRD artists (cached permanently once resolved)
    let mbBudget = 45;
    for (const prd of prdArtists) {
      const k = normalizeLbKey(prd.name);
      let mbid: string | undefined = artistMbidByKey.get(k) || dict.artists[k]?.mbid;
      if (!mbid && mbBudget > 0) {
        mbBudget--;
        mbid = await resolveArtistMbidViaMusicBrainz(prd.name, dict);
      }
      if (mbid) {
        artistMbidByKey.set(k, mbid);
      }
    }

    // Enrich top 20 ListenBrainz artists + all PRD artists with similar artists and weekly listens (concurrency 4)
    const enrichmentTargets: Array<{ id: string; name: string; mbid?: string; isPrd: boolean }> =
      prdArtists.map((p) => ({
        id: p.id,
        name: p.name,
        mbid: artistMbidByKey.get(normalizeLbKey(p.name)),
        isPrd: true,
      }));

    for (const topA of topArtistsThisWeek.slice(0, 25)) {
      const k = normalizeLbKey(topA.name);
      if (!enrichmentTargets.some((t) => normalizeLbKey(t.name) === k)) {
        enrichmentTargets.push({
          id: topA.artistMbid,
          name: topA.name,
          mbid: topA.artistMbid,
          isPrd: false,
        });
      }
    }

    const batchSize = 4;
    for (let i = 0; i < enrichmentTargets.length; i += batchSize) {
      const batch = enrichmentTargets.slice(i, i + batchSize);
      await Promise.allSettled(
        batch.map(async (target) => {
          const k = normalizeLbKey(target.name);
          if (!target.mbid) {
            if (target.isPrd) {
              prdArtistsByKey[target.id] = {
                id: target.id,
                name: target.name,
                listensThisWeek: weeklyListensByArtist[k] ?? 0,
                similarArtists: similarArtistsByName[k] ?? [],
              };
              prdArtistsByKey[k] = prdArtistsByKey[target.id];
            }
            return;
          }

          const [weeklyCount, simList] = await Promise.all([
            weeklyListensByArtist[k] !== undefined
              ? Promise.resolve(weeklyListensByArtist[k])
              : fetchArtistWeeklyListens(target.mbid),
            fetchSimilarArtistsFromLabs(target.mbid, target.name),
          ]);

          if (weeklyCount > 0) {
            weeklyListensByArtist[k] = weeklyCount;
          }

          const simNames = simList.map((s) => s.name).slice(0, 4);
          if (simNames.length > 0) {
            similarArtistsByName[k] = simNames;
          }

          const topArtistRef = topArtistsThisWeek.find((a) => a.artistMbid === target.mbid);
          if (topArtistRef && simList.length > 0) {
            topArtistRef.similarArtists = simList;
          }

          if (target.isPrd) {
            const insight: PrdArtistInsight = {
              id: target.id,
              name: target.name,
              artistMbid: target.mbid,
              listensThisWeek: weeklyCount,
              similarArtists: simNames,
            };
            prdArtistsByKey[target.id] = insight;
            prdArtistsByKey[k] = insight;
          }
        })
      );
    }

    await persistMbidDict(dict);

    // Preserve previous snapshot if upstream ListenBrainz returned completely empty
    if (
      topArtistsThisWeek.length === 0 &&
      topRecordingsThisWeek.length === 0 &&
      existing
    ) {
      return existing;
    }

    const nowMs = Date.now();
    const snapshot: ListenBrainzNightlySnapshot = {
      version: 1,
      updatedAt: new Date(nowMs).toISOString(),
      updatedAtMs: nowMs,
      topArtistsThisWeek,
      topRecordingsThisWeek,
      prdArtistsByKey,
      similarArtistsByName,
      weeklyListensByArtist,
      recordingStatsByKey,
    };

    await Promise.all([
      redisSetJson(REDIS_KEY_BUNDLE, snapshot, REDIS_CACHE_TTL_SECONDS),
      redisSetJson(REDIS_KEY_TOP_ARTISTS, topArtistsThisWeek, REDIS_CACHE_TTL_SECONDS),
      redisSetJson(REDIS_KEY_TOP_RECORDINGS, topRecordingsThisWeek, REDIS_CACHE_TTL_SECONDS),
      redisSetJson(REDIS_KEY_SIMILAR_PRD, prdArtistsByKey, REDIS_CACHE_TTL_SECONDS),
    ]);

    return snapshot;
  });
}

export async function getCachedListenBrainzSnapshot(): Promise<ListenBrainzNightlySnapshot> {
  const cached = await redisGetJson<ListenBrainzNightlySnapshot>(REDIS_KEY_BUNDLE);
  if (
    cached &&
    cached.version === 1 &&
    (cached.topArtistsThisWeek.length > 0 || cached.topRecordingsThisWeek.length > 0)
  ) {
    return cached;
  }
  return runListenBrainzNightlySync(false);
}

/**
 * Enriches an array of LiveBeatsSong strictly from the 24h Redis ListenBrainz snapshot.
 * Enforces: 1 song = 1 MBID, never duplicate, never "Testing".
 */
export async function applyListenBrainzMetadataToSongs(
  songs: LiveBeatsSong[]
): Promise<LiveBeatsSong[]> {
  const snapshot = await redisGetJson<ListenBrainzNightlySnapshot>(REDIS_KEY_BUNDLE);
  const dict = await loadMbidDict();

  const claimedMbids = new Set<string>();
  const claimedRecKeys = new Set<string>();
  const out: LiveBeatsSong[] = [];

  for (const song of songs) {
    if (!isValidNonTestLabel(song.title) || !isValidNonTestLabel(song.artist)) {
      continue;
    }

    const recKey = normalizeRecordingKey(song.title, song.artist);
    const artistKey = normalizeLbKey(song.artist);

    if (claimedRecKeys.has(recKey)) {
      continue;
    }

    const lbRecStat = snapshot?.recordingStatsByKey[recKey];
    const dictRec = dict.recordings[recKey];
    let candidateMbid =
      (isValidMbid(song.mbid) ? song.mbid : undefined) ||
      lbRecStat?.recordingMbid ||
      dictRec?.mbid;

    // 1 song = 1 MBID, never duplicate
    if (candidateMbid) {
      if (claimedMbids.has(candidateMbid)) {
        continue;
      }
      claimedMbids.add(candidateMbid);
    }
    claimedRecKeys.add(recKey);

    const artistMbid =
      song.artistMbid ||
      lbRecStat?.artistMbid ||
      dictRec?.artistMbid ||
      dict.artists[artistKey]?.mbid;

    const listensThisWeek =
      (lbRecStat?.listensThisWeek && lbRecStat.listensThisWeek > 0
        ? lbRecStat.listensThisWeek
        : undefined) ??
      (snapshot?.weeklyListensByArtist[artistKey] && snapshot.weeklyListensByArtist[artistKey] > 0
        ? snapshot.weeklyListensByArtist[artistKey]
        : undefined) ??
      song.listensThisWeek;

    const similarArtists =
      snapshot?.similarArtistsByName[artistKey] ??
      song.similarArtists;

    out.push({
      ...song,
      mbid: candidateMbid,
      artistMbid,
      listensThisWeek,
      similarArtists: similarArtists && similarArtists.length > 0 ? similarArtists.slice(0, 3) : undefined,
    });
  }

  return out;
}

/**
 * Resolves MusicBrainz recording IDs for trending/room songs not yet in the MBID dictionary.
 * Enforces 1 song = 1 MBID, never duplicates, never resolves "Testing" tracks.
 */
export async function resolveUnmatchedSongsMbids(
  songs: LiveBeatsSong[],
  maxLookups = 12
): Promise<void> {
  const dict = await loadMbidDict();
  const claimedMbids = new Set<string>();
  for (const rec of Object.values(dict.recordings)) {
    if (isValidMbid(rec.mbid)) claimedMbids.add(rec.mbid);
  }
  for (const s of songs) {
    if (isValidMbid(s.mbid)) claimedMbids.add(s.mbid);
  }

  let budget = Math.max(0, maxLookups);
  let mutated = false;

  for (const song of songs) {
    if (budget <= 0) break;
    if (song.isFreeLibraryPocket) continue;
    if (!isValidNonTestLabel(song.title) || !isValidNonTestLabel(song.artist)) continue;

    const recKey = normalizeRecordingKey(song.title, song.artist);
    if (!recKey || recKey === '::') continue;

    if (song.mbid || dict.recordings[recKey]?.mbid) continue;

    budget--;
    const mbid = await resolveRecordingMbidViaMusicBrainz(song.title, song.artist, dict);
    if (mbid && !claimedMbids.has(mbid)) {
      claimedMbids.add(mbid);
      song.mbid = mbid;
      mutated = true;
    } else if (mbid && claimedMbids.has(mbid)) {
      // Ensure 1 song = 1 MBID, never duplicate
      delete dict.recordings[recKey];
    }
  }

  if (mutated) {
    await persistMbidDict(dict);
  }
}

export async function getListenBrainzPublicPayload() {
  const snapshot = await getCachedListenBrainzSnapshot();
  const cacheInfo = getCacheBackendInfo();
  return {
    updatedAt: snapshot.updatedAt,
    cacheBackend: cacheInfo.backend,
    ttlSeconds: cacheInfo.ttlSeconds,
    topArtistsThisWeek: snapshot.topArtistsThisWeek.slice(0, 50),
    topRecordingsThisWeek: snapshot.topRecordingsThisWeek.slice(0, 50),
    prdArtistsByKey: snapshot.prdArtistsByKey,
    similarArtistsByName: snapshot.similarArtistsByName,
    weeklyListensByArtist: snapshot.weeklyListensByArtist,
  };
}

/**
 * Schedules nightly ListenBrainz fetch (runs once at next 02:00 UTC and every 24h thereafter),
 * plus a background warm check on startup if 24h Redis cache is empty/stale.
 */
export function startListenBrainzNightlyScheduler(): void {
  setTimeout(() => {
    void runListenBrainzNightlySync(false).catch(() => {});
  }, 1200);

  const now = new Date();
  const nextNight = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1, 2, 0, 0, 0)
  );
  const msUntilNight = Math.max(60_000, nextNight.getTime() - now.getTime());

  setTimeout(() => {
    void runListenBrainzNightlySync(true).catch(() => {});
    setInterval(() => {
      void runListenBrainzNightlySync(true).catch(() => {});
    }, REDIS_CACHE_TTL_MS);
  }, msUntilNight);
}
