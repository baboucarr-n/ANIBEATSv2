import fs from 'node:fs/promises';
import path from 'node:path';
import type { LyricsLine, LyricsResponse } from '../src/types/beatsLive.ts';

const YTMUSIC_WEB_CLIENT = {
  clientName: 'WEB_REMIX',
  clientVersion: '1.20241127.01.00',
  hl: 'en',
  gl: 'US',
};

const YTMUSIC_HEADERS = {
  'Content-Type': 'application/json',
  'User-Agent': 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
  Origin: 'https://music.youtube.com',
  Referer: 'https://music.youtube.com/',
};

const LYRICS_CACHE_TTL_MS = 24 * 60 * 60 * 1000;
const MAX_LYRICS_CACHE_ENTRIES = 600;

interface CachedLyricsEntry {
  cachedAt: number;
  payload: LyricsResponse;
}

const memoryLyricsCache = new Map<string, CachedLyricsEntry>();
let diskLyricsCacheLoaded = false;
let lyricsWriteQueue: Promise<void> = Promise.resolve();

function getLyricsCacheFile(): string {
  return path.resolve(process.cwd(), 'data', 'anibeats-lyrics-cache.json');
}

export function cleanSongTitleForMatching(raw: string): string {
  return String(raw ?? '')
    .replace(/\([^)]*(feat|ft\.|with|official|video|audio|lyric|remix|live|version|visualizer|hd|4k)[^)]*\)/gi, ' ')
    .replace(/\[[^\]]*(official|video|audio|lyric|hd|4k|visualizer)[^\]]*\]/gi, ' ')
    .replace(/\s+(feat\.?|ft\.?)\s+.+$/i, '')
    .toLowerCase()
    .replace(/['’`]/g, '')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function cleanArtistForMatching(raw: string): string {
  return String(raw ?? '')
    .replace(/\s*-\s*topic$/i, '')
    .replace(/vevo$/i, '')
    .toLowerCase()
    .replace(/\s*(,|&|\bx\b|\bfeat\.?\b|\bft\.?\b|\band\b|\bwith\b)\s*/gi, ' ')
    .replace(/['’`]/g, '')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function tokenOverlapRatio(a: string, b: string): number {
  const ta = a.split(' ').filter((w) => w.length >= 2);
  const tb = b.split(' ').filter((w) => w.length >= 2);
  if (ta.length === 0 || tb.length === 0) return a === b && a.length > 0 ? 1 : 0;
  const setB = new Set(tb);
  const hits = ta.filter((w) => setB.has(w)).length;
  return hits / Math.max(ta.length, tb.length);
}

export function isExactTitleAndArtistMatch(
  expectedTitle: string,
  expectedArtist: string,
  candidateTitle: string,
  candidateArtist: string
): boolean {
  const t1 = cleanSongTitleForMatching(expectedTitle);
  const t2 = cleanSongTitleForMatching(candidateTitle);
  const a1 = cleanArtistForMatching(expectedArtist);
  const a2 = cleanArtistForMatching(candidateArtist);

  if (!t1 || !t2 || !a1 || !a2) return false;

  const titleMatches =
    t1 === t2 ||
    (t1.length >= 4 && t2.length >= 4 && (t1.includes(t2) || t2.includes(t1))) ||
    tokenOverlapRatio(t1, t2) >= 0.75;

  if (!titleMatches) return false;

  const primaryA1 = a1.split(' ')[0] || '';
  const artistWordsA1 = a1.split(' ').filter((w) => w.length >= 2);
  const artistWordsA2 = a2.split(' ').filter((w) => w.length >= 2);

  const artistMatches =
    a1 === a2 ||
    (a1.length >= 3 && a2.length >= 3 && (a1.includes(a2) || a2.includes(a1))) ||
    (primaryA1.length >= 3 && artistWordsA2.includes(primaryA1)) ||
    (artistWordsA1.length > 0 &&
      artistWordsA1.some((w) => w.length >= 3 && artistWordsA2.includes(w)));

  return artistMatches;
}

export function parseLrcSyncedLyrics(lrcText: string): LyricsLine[] {
  const lines: LyricsLine[] = [];
  const rawLines = lrcText.split(/\r?\n/);
  const tagRegex = /\[(\d{1,2}):(\d{2})(?:\.(\d{1,3}))?\]/g;

  for (const raw of rawLines) {
    const matches = [...raw.matchAll(tagRegex)];
    if (matches.length === 0) continue;
    const text = raw.replace(tagRegex, '').trim();
    if (!text) continue;

    for (const m of matches) {
      const mins = Number(m[1] || 0);
      const secs = Number(m[2] || 0);
      const fracRaw = (m[3] || '0').padEnd(3, '0').slice(0, 3);
      const ms = mins * 60_000 + secs * 1000 + Number(fracRaw);
      if (Number.isFinite(ms)) {
        lines.push({ timeMs: ms, text });
      }
    }
  }

  return lines.sort((a, b) => (a.timeMs ?? 0) - (b.timeMs ?? 0));
}

function plainTextToLines(text: string): LyricsLine[] {
  return text
    .split(/\r?\n/)
    .map((line) => line.trimEnd())
    .reduce<LyricsLine[]>((acc, line) => {
      // Collapse excessive consecutive empty lines
      if (!line.trim() && acc.length > 0 && !acc[acc.length - 1].text.trim()) {
        return acc;
      }
      acc.push({ timeMs: null, text: line.trim() });
      return acc;
    }, [])
    .filter((l, idx, arr) => !(idx === 0 && !l.text) && !(idx === arr.length - 1 && !l.text));
}

async function ensureDiskCacheLoaded(): Promise<void> {
  if (diskLyricsCacheLoaded) return;
  diskLyricsCacheLoaded = true;
  try {
    const raw = await fs.readFile(getLyricsCacheFile(), 'utf-8');
    const parsed = JSON.parse(raw) as Record<string, CachedLyricsEntry>;
    if (parsed && typeof parsed === 'object') {
      const now = Date.now();
      for (const [k, v] of Object.entries(parsed)) {
        if (v && typeof v.cachedAt === 'number' && now - v.cachedAt < LYRICS_CACHE_TTL_MS && v.payload) {
          memoryLyricsCache.set(k, v);
        }
      }
    }
  } catch {
    // fresh cache
  }
}

async function saveLyricsCacheEntry(key: string, payload: LyricsResponse): Promise<void> {
  if (memoryLyricsCache.size >= MAX_LYRICS_CACHE_ENTRIES) {
    const oldest = memoryLyricsCache.keys().next().value;
    if (oldest) memoryLyricsCache.delete(oldest);
  }
  memoryLyricsCache.set(key, { cachedAt: Date.now(), payload });

  lyricsWriteQueue = lyricsWriteQueue
    .then(async () => {
      const obj: Record<string, CachedLyricsEntry> = {};
      for (const [k, v] of memoryLyricsCache.entries()) {
        obj[k] = v;
      }
      const file = getLyricsCacheFile();
      await fs.mkdir(path.dirname(file), { recursive: true });
      await fs.writeFile(file, JSON.stringify(obj), 'utf-8');
    })
    .catch(() => {});
}

// ── 2nd Source: ytmusicapi architecture (YouTube Music InnerTube next -> browse MPLYt, FREE, NO KEY) ──
function extractRunsText(node: unknown): string {
  if (!node || typeof node !== 'object') return '';
  const runs = (node as { runs?: Array<{ text?: string }> }).runs;
  if (Array.isArray(runs)) {
    return runs.map((r) => String(r?.text ?? '')).join('').trim();
  }
  const simple = (node as { simpleText?: unknown }).simpleText;
  return typeof simple === 'string' ? simple.trim() : '';
}

function findLyricsBrowseIdInNext(nextJson: Record<string, unknown>): string | null {
  const str = JSON.stringify(nextJson);
  const m = /"browseId"\s*:\s*"(MPLYt[^"]+)"/.exec(str);
  return m?.[1] ?? null;
}

async function resolveYtMusicSongForLyrics(
  title: string,
  artist: string,
  explicitVideoId?: string
): Promise<{ videoId: string; foundTitle: string; foundArtist: string } | null> {
  if (explicitVideoId && /^[A-Za-z0-9_-]{11}$/.test(explicitVideoId)) {
    return {
      videoId: explicitVideoId,
      foundTitle: title,
      foundArtist: artist,
    };
  }

  try {
    const query = `${artist} ${title}`.trim();
    const res = await fetch('https://music.youtube.com/youtubei/v1/search', {
      method: 'POST',
      headers: YTMUSIC_HEADERS,
      body: JSON.stringify({
        context: { client: YTMUSIC_WEB_CLIENT },
        query,
        params: 'EgWKAQIIAWoKEAMQBBAJEAoQBQ%3D%3D',
      }),
      signal: AbortSignal.timeout(5500),
    });
    if (!res.ok) return null;
    const json = (await res.json()) as Record<string, unknown>;
    const tabs = (json?.contents as { tabbedSearchResultsRenderer?: { tabs?: Array<Record<string, unknown>> } })
      ?.tabbedSearchResultsRenderer?.tabs;
    const sections = (
      tabs?.[0]?.tabRenderer as {
        content?: { sectionListRenderer?: { contents?: Array<Record<string, unknown>> } };
      }
    )?.content?.sectionListRenderer?.contents;

    if (!Array.isArray(sections)) return null;
    for (const sec of sections) {
      const shelfItems = (sec.musicShelfRenderer as { contents?: Array<Record<string, unknown>> })?.contents;
      if (!Array.isArray(shelfItems)) continue;
      for (const itemWrap of shelfItems.slice(0, 6)) {
        const item = itemWrap.musicResponsiveListItemRenderer as Record<string, unknown> | undefined;
        if (!item) continue;
        const cols = item.flexColumns as Array<Record<string, unknown>> | undefined;
        const foundTitle = extractRunsText(
          (cols?.[0]?.musicResponsiveListItemFlexColumnRenderer as { text?: unknown })?.text
        );
        const col1Runs = (
          (cols?.[1]?.musicResponsiveListItemFlexColumnRenderer as { text?: { runs?: Array<{ text?: string }> } })
            ?.text?.runs ?? []
        );
        const foundArtist = col1Runs
          .map((r) => String(r?.text ?? '').trim())
          .filter((txt) => txt && txt !== '•' && !/^\d+:\d+$/.test(txt) && !/plays|views/i.test(txt))[0] || '';

        const itemStr = JSON.stringify(item);
        const vidMatch = /"videoId"\s*:\s*"([A-Za-z0-9_-]{11})"/.exec(itemStr);
        const videoId = vidMatch?.[1];
        if (!videoId) continue;

        if (isExactTitleAndArtistMatch(title, artist, foundTitle, foundArtist)) {
          return { videoId, foundTitle, foundArtist };
        }
      }
    }
  } catch {
    // ignore transient ytmusic failure
  }
  return null;
}

async function fetchYtMusicLyrics(
  title: string,
  artist: string,
  explicitVideoId?: string
): Promise<LyricsResponse | null> {
  try {
    const resolved = await resolveYtMusicSongForLyrics(title, artist, explicitVideoId);
    if (!resolved) return null;

    const nextRes = await fetch('https://music.youtube.com/youtubei/v1/next', {
      method: 'POST',
      headers: YTMUSIC_HEADERS,
      body: JSON.stringify({
        context: { client: YTMUSIC_WEB_CLIENT },
        videoId: resolved.videoId,
      }),
      signal: AbortSignal.timeout(5500),
    });
    if (!nextRes.ok) return null;
    const nextJson = (await nextRes.json()) as Record<string, unknown>;

    // Verify metadata returned by YouTube Music Watch endpoint when videoId was passed
    const nextStr = JSON.stringify(nextJson);
    const playlistPanelMatch = /"playlistPanelVideoRenderer":\{"title":\{"runs":\[\{"text":"([^"]+)"\}\]\},"longBylineText":\{"runs":\[\{"text":"([^"]+)"/.exec(
      nextStr
    );
    const actualTitle = playlistPanelMatch?.[1] || resolved.foundTitle;
    const actualArtist = playlistPanelMatch?.[2] || resolved.foundArtist;

    if (!isExactTitleAndArtistMatch(title, artist, actualTitle, actualArtist)) {
      return null;
    }

    const browseId = findLyricsBrowseIdInNext(nextJson);
    if (!browseId) return null;

    const browseRes = await fetch('https://music.youtube.com/youtubei/v1/browse', {
      method: 'POST',
      headers: YTMUSIC_HEADERS,
      body: JSON.stringify({
        context: { client: YTMUSIC_WEB_CLIENT },
        browseId,
      }),
      signal: AbortSignal.timeout(5500),
    });
    if (!browseRes.ok) return null;
    const browseJson = (await browseRes.json()) as Record<string, unknown>;
    const sections = (
      browseJson.contents as { sectionListRenderer?: { contents?: Array<Record<string, unknown>> } }
    )?.sectionListRenderer?.contents;

    if (!Array.isArray(sections)) return null;
    for (const sec of sections) {
      const desc = (sec.musicDescriptionShelfRenderer as { description?: unknown })?.description;
      const text = extractRunsText(desc);
      if (text && text.length >= 25) {
        const lines = plainTextToLines(text);
        if (lines.length === 0) return null;
        return {
          found: true,
          synced: false,
          source: 'ytmusic',
          sourceLabel: 'YouTube Music',
          matchedTitle: actualTitle,
          matchedArtist: actualArtist,
          lines,
          plainText: text,
        };
      }
    }
  } catch {
    // ignore transient ytmusic error
  }
  return null;
}

// ── 1st Source: lrclib (FREE, NO KEY, synced line-by-line & plain lyrics) ──
interface LrclibRecord {
  trackName?: string;
  artistName?: string;
  instrumental?: boolean;
  syncedLyrics?: string;
  plainLyrics?: string;
}

function buildLrclibPayload(
  expectedTitle: string,
  expectedArtist: string,
  record: LrclibRecord
): LyricsResponse | null {
  if (
    !record ||
    record.instrumental ||
    !isExactTitleAndArtistMatch(
      expectedTitle,
      expectedArtist,
      String(record.trackName ?? ''),
      String(record.artistName ?? '')
    )
  ) {
    return null;
  }

  if (record.syncedLyrics) {
    const parsed = parseLrcSyncedLyrics(record.syncedLyrics);
    if (parsed.length > 0) {
      return {
        found: true,
        synced: true,
        source: 'lrclib',
        sourceLabel: 'lrclib · Synced',
        matchedTitle: String(record.trackName ?? expectedTitle),
        matchedArtist: String(record.artistName ?? expectedArtist),
        lines: parsed,
        plainText: parsed.map((l) => l.text).join('\n'),
      };
    }
  }

  if (record.plainLyrics && record.plainLyrics.trim().length > 20) {
    const lines = plainTextToLines(record.plainLyrics);
    if (lines.length > 0) {
      return {
        found: true,
        synced: false,
        source: 'lrclib',
        sourceLabel: 'lrclib',
        matchedTitle: String(record.trackName ?? expectedTitle),
        matchedArtist: String(record.artistName ?? expectedArtist),
        lines,
        plainText: record.plainLyrics.trim(),
      };
    }
  }

  return null;
}

async function fetchLrclibLyrics(title: string, artist: string): Promise<LyricsResponse | null> {
  const cleanT = cleanSongTitleForMatching(title) || title;
  const cleanA = artist.split(/,|&|\bfeat\.?\b|\bft\.?\b/i)[0]?.trim() || artist;
  const headers = { Accept: 'application/json', 'User-Agent': 'ANIBEATS/1.0' };

  // 1) Direct exact lookup on lrclib.net/api/get
  try {
    const params = new URLSearchParams({
      artist_name: cleanA,
      track_name: cleanT,
    });
    const res = await fetch(`https://lrclib.net/api/get?${params.toString()}`, {
      headers,
      signal: AbortSignal.timeout(5000),
    });
    if (res.ok) {
      const json = (await res.json()) as LrclibRecord;
      const direct = buildLrclibPayload(title, artist, json);
      if (direct) return direct;
    }
  } catch {
    // fall through to verified lrclib search
  }

  // 2) Verified search fallback on lrclib.net/api/search (strict title + artist match only)
  try {
    const searchParams = new URLSearchParams({
      track_name: cleanT,
      artist_name: cleanA,
    });
    const searchRes = await fetch(`https://lrclib.net/api/search?${searchParams.toString()}`, {
      headers,
      signal: AbortSignal.timeout(5000),
    });
    if (searchRes.ok) {
      const candidates = (await searchRes.json()) as LrclibRecord[];
      if (Array.isArray(candidates) && candidates.length > 0) {
        let plainCandidate: LyricsResponse | null = null;
        for (const cand of candidates.slice(0, 8)) {
          const built = buildLrclibPayload(title, artist, cand);
          if (!built) continue;
          if (built.synced) return built;
          if (!plainCandidate) plainCandidate = built;
        }
        if (plainCandidate) return plainCandidate;
      }
    }
  } catch {
    // ignore transient error
  }

  return null;
}

// ── 3rd Source: Genius API (optional only when GENIUS_ACCESS_TOKEN exists on server) ──
function extractGeniusLyricsFromHtml(html: string): string {
  const chunks: string[] = [];
  const regex = /<div[^>]*data-lyrics-container="true"[^>]*>([\s\S]*?)<\/div>/gi;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(html)) !== null) {
    const cleaned = match[1]
      .replace(/<br\s*\/?>/gi, '\n')
      .replace(/<\/(p|div|li)>/gi, '\n')
      .replace(/<[^>]+>/g, '')
      .replace(/&amp;/g, '&')
      .replace(/&quot;/g, '"')
      .replace(/&#x27;|&#39;/g, "'")
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .trim();
    if (cleaned) chunks.push(cleaned);
  }
  return chunks.join('\n\n').trim();
}

async function fetchGeniusLyrics(title: string, artist: string): Promise<LyricsResponse | null> {
  const token = process.env.GENIUS_ACCESS_TOKEN?.trim();
  if (!token) return null;

  try {
    const q = encodeURIComponent(`${artist} ${cleanSongTitleForMatching(title) || title}`);
    const searchRes = await fetch(`https://api.genius.com/search?q=${q}`, {
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: 'application/json',
      },
      signal: AbortSignal.timeout(5500),
    });
    if (!searchRes.ok) return null;
    const json = (await searchRes.json()) as {
      response?: {
        hits?: Array<{
          type?: string;
          result?: {
            title?: string;
            url?: string;
            primary_artist?: { name?: string };
          };
        }>;
      };
    };

    const hits = json.response?.hits ?? [];
    for (const hit of hits.slice(0, 5)) {
      const result = hit.result;
      if (!result?.url || !result.url.startsWith('https://genius.com/')) continue;
      const candTitle = String(result.title ?? '');
      const candArtist = String(result.primary_artist?.name ?? '');
      if (!isExactTitleAndArtistMatch(title, artist, candTitle, candArtist)) continue;

      const pageRes = await fetch(result.url, {
        headers: {
          'User-Agent': 'Mozilla/5.0',
          Accept: 'text/html',
        },
        signal: AbortSignal.timeout(6000),
      });
      if (!pageRes.ok) continue;
      const html = await pageRes.text();
      const plainText = extractGeniusLyricsFromHtml(html);
      const lines = plainTextToLines(plainText);
      if (lines.length > 0 && plainText.length > 25) {
        return {
          found: true,
          synced: false,
          source: 'genius',
          sourceLabel: 'Genius',
          matchedTitle: candTitle,
          matchedArtist: candArtist,
          lines,
          plainText,
        };
      }
    }
  } catch {
    // ignore transient genius error
  }
  return null;
}

const EMPTY_LYRICS: LyricsResponse = {
  found: false,
  synced: false,
  source: 'none',
  sourceLabel: '',
  matchedTitle: '',
  matchedArtist: '',
  lines: [],
  plainText: '',
};

/**
 * Resolves verified lyrics strictly matching `title` + `artist`:
 * Source order:
 *   1st: lrclib (FREE, NO KEY, synced line-by-line & plain lyrics)
 *   2nd: ytmusicapi (YouTube Music InnerTube, FREE, NO KEY)
 *   3rd: Genius (optional only if GENIUS_ACCESS_TOKEN exists on server)
 */
export async function resolveVerifiedLyrics(opts: {
  title: string;
  artist: string;
  youtubeId?: string;
}): Promise<LyricsResponse> {
  const title = String(opts.title ?? '').trim().slice(0, 140);
  const artist = String(opts.artist ?? '').trim().slice(0, 120);
  const youtubeId =
    opts.youtubeId && /^[A-Za-z0-9_-]{11}$/.test(opts.youtubeId.trim())
      ? opts.youtubeId.trim()
      : undefined;

  if (!title || !artist) {
    return EMPTY_LYRICS;
  }

  await ensureDiskCacheLoaded();

  const cacheKey = `${cleanArtistForMatching(artist)}::${cleanSongTitleForMatching(title)}`;
  const cached = memoryLyricsCache.get(cacheKey);
  if (cached && Date.now() - cached.cachedAt < LYRICS_CACHE_TTL_MS) {
    return cached.payload;
  }

  // Run 1st (lrclib) + 2nd (ytmusicapi) in parallel for fast response <800ms
  const [lrclibSettled, ytSettled] = await Promise.allSettled([
    fetchLrclibLyrics(title, artist),
    fetchYtMusicLyrics(title, artist, youtubeId),
  ]);

  const lrclibResult = lrclibSettled.status === 'fulfilled' ? lrclibSettled.value : null;
  const ytResult = ytSettled.status === 'fulfilled' ? ytSettled.value : null;

  let chosen: LyricsResponse | null = null;

  // Priority: 1st lrclib -> 2nd ytmusicapi -> 3rd optional Genius
  if (lrclibResult?.found) {
    chosen = lrclibResult;
  } else if (ytResult?.found) {
    chosen = ytResult;
  } else {
    chosen = await fetchGeniusLyrics(title, artist);
  }

  const finalPayload = chosen ?? EMPTY_LYRICS;
  await saveLyricsCacheEntry(cacheKey, finalPayload);
  return finalPayload;
}
