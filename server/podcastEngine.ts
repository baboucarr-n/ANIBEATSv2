import crypto from 'node:crypto';
import { spawn } from 'node:child_process';
import { Readable } from 'node:stream';
import type { ReadableStream as NodeWebReadableStream } from 'node:stream/web';
import type { Request, Response } from 'express';
import Parser from 'rss-parser';
import {
  PODCAST_CATEGORIES,
  type PodcastCategoryInfo,
  type PodcastCategoryKey,
  type PodcastCategoryResponse,
  type PodcastChapter,
  type PodcastChaptersTranscriptResponse,
  type PodcastEpisodeItem,
  type PodcastEpisodesResponse,
  type PodcastHomePayload,
  type PodcastSearchResponse,
  type PodcastShowSummary,
  type PodcastTranscriptCue,
} from '../src/types/beatsPodcasts.ts';
import {
  REDIS_CACHE_TTL_SECONDS,
  redisGetJson,
  redisSetJson,
  withSingleFlight,
} from './redisCache.ts';

const PODCAST_HOME_MEMORY_TTL_MS = 24 * 60 * 60 * 1000;
const PODCAST_USER_AGENT = 'ANIBEATS-Podcasts/1.0 (+https://anibeats.app)';

let podcastHomeMemCache: { expiresAt: number; payload: PodcastHomePayload } | null = null;

// SSRF protection for user/catalog-supplied RSS & media URLs
export function isSafePublicPodcastUrl(rawUrl: unknown): rawUrl is string {
  if (typeof rawUrl !== 'string') return false;
  const trimmed = rawUrl.trim();
  if (!trimmed || trimmed.length > 2048) return false;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return false;
    if (parsed.username || parsed.password) return false;
    const host = parsed.hostname.toLowerCase();
    if (
      !host ||
      host === 'localhost' ||
      host === '0.0.0.0' ||
      host === '::1' ||
      host.endsWith('.local') ||
      host.endsWith('.internal') ||
      host.startsWith('127.') ||
      host.startsWith('10.') ||
      host.startsWith('169.254.') ||
      host.startsWith('192.168.') ||
      host.startsWith('[fc') ||
      host.startsWith('[fd') ||
      host.startsWith('[fe80:')
    ) {
      return false;
    }
    const octets = host.split('.');
    if (octets.length === 4 && octets.every((o) => /^\d+$/.test(o))) {
      const a = Number(octets[0]);
      const b = Number(octets[1]);
      if (a === 172 && b >= 16 && b <= 31) return false;
      if (a === 0 || a === 100 && b >= 64 && b <= 127) return false;
    }
    return true;
  } catch {
    return false;
  }
}

function decodeXmlEntities(raw: string): string {
  return raw
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&nbsp;/gi, ' ')
    .replace(/&#(\d+);/g, (_m, code) => {
      const n = Number(code);
      return Number.isFinite(n) && n > 0 && n < 1114111 ? String.fromCodePoint(n) : ' ';
    })
    .replace(/&#x([0-9a-fA-F]+);/g, (_m, hex) => {
      const n = Number.parseInt(hex, 16);
      return Number.isFinite(n) && n > 0 && n < 1114111 ? String.fromCodePoint(n) : ' ';
    });
}

function stripHtmlCleanly(raw: unknown, maxLen = 420): string {
  const decoded = decodeXmlEntities(String(raw ?? ''));
  const cleaned = decoded
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<br\s*\/?>/gi, ' ')
    .replace(/<\/p>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (cleaned.length <= maxLen) return cleaned;
  return `${cleaned.slice(0, maxLen - 1).trimEnd()}…`;
}

function parseDurationToSeconds(raw: unknown): number {
  const val = String(raw ?? '').trim();
  if (!val) return 0;
  if (/^\d+$/.test(val)) {
    const n = Number(val);
    return Number.isFinite(n) && n > 0 ? Math.floor(n) : 0;
  }
  const parts = val.split(':').map((p) => Number(p.trim()));
  if (parts.some((p) => !Number.isFinite(p) || p < 0)) return 0;
  if (parts.length === 3) return Math.floor(parts[0] * 3600 + parts[1] * 60 + parts[2]);
  if (parts.length === 2) return Math.floor(parts[0] * 60 + parts[1]);
  return 0;
}

function makePodcastId(prefix: 'it' | 'pi' | 'fy' | 'rss', rawId: string): string {
  const clean = rawId.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 48);
  if (clean) return `${prefix}-${clean}`;
  return `${prefix}-${crypto.createHash('sha1').update(rawId).digest('hex').slice(0, 12)}`;
}

function classifyPodcastCategory(rawGenre: string): PodcastCategoryKey {
  const g = rawGenre.toLowerCase();
  if (/\b(africa|african|nigeria|ghana|kenya|gambia|afrobeat)\b/.test(g)) return 'african-stories';
  if (/\b(football|soccer|sport|nba|premier league)\b/.test(g)) return 'sports';
  if (/\b(news|politics|daily|journalism|world|current events|briefing)\b/.test(g)) return 'news';
  if (/\b(health|wellness|fitness|nutrition|medicine|neuroscience|sleep|longevity)\b/.test(g)) return 'health';
  if (/\b(tech|technology|software|ai|science & tech|developer)\b/.test(g)) return 'tech';
  if (/\b(business|entrepreneur|finance|investing|startup|marketing)\b/.test(g)) return 'business';
  if (/\b(true crime|crime|mystery)\b/.test(g)) return 'true-crime';
  if (/\b(comedy|humor|standup)\b/.test(g)) return 'comedy';
  if (/\b(anime|manga|gaming|video games|games)\b/.test(g)) return 'anime-gaming';
  if (/\b(music|song|hip hop|rap|r&b)\b/.test(g)) return 'music';
  if (/\b(motivation|self-improvement|mindset|mental health)\b/.test(g)) return 'motivation';
  if (/\b(education|history|science|study|learning|course)\b/.test(g)) return 'study-learning';
  return 'study-learning';
}

export function resolvePodcastCategory(rawInput?: string | null): PodcastCategoryInfo {
  const clean = String(rawInput ?? '').trim().toLowerCase();
  if (!clean) return PODCAST_CATEGORIES[0];
  const byKey = PODCAST_CATEGORIES.find((c) => c.key.toLowerCase() === clean);
  if (byKey) return byKey;
  const normalized = clean.replace(/[^a-z0-9]+/g, ' ').trim();
  const byLabel = PODCAST_CATEGORIES.find(
    (c) => c.label.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim() === normalized
  );
  if (byLabel) return byLabel;
  const fuzzy = PODCAST_CATEGORIES.find(
    (c) =>
      c.key.includes(clean) ||
      c.label.toLowerCase().includes(clean) ||
      (normalized && c.label.toLowerCase().includes(normalized))
  );
  return fuzzy ?? PODCAST_CATEGORIES[0];
}

// ── OPTIONAL PODCAST INDEX API (OPEN DATABASE) ──────────────────────────────
function getPodcastIndexHeaders(): Record<string, string> | null {
  const apiKey = process.env.PODCAST_INDEX_KEY?.trim();
  const apiSecret = process.env.PODCAST_INDEX_SECRET?.trim();
  if (!apiKey || !apiSecret) return null;

  const authTime = Math.floor(Date.now() / 1000).toString();
  const hash = crypto
    .createHash('sha1')
    .update(apiKey + apiSecret + authTime)
    .digest('hex');

  return {
    'User-Agent': PODCAST_USER_AGENT,
    'X-Auth-Key': apiKey,
    'X-Auth-Date': authTime,
    Authorization: hash,
    Accept: 'application/json',
  };
}

interface PodcastIndexFeedRaw {
  id?: number;
  title?: string;
  author?: string;
  ownerName?: string;
  image?: string;
  artwork?: string;
  url?: string;
  link?: string;
  description?: string;
  categories?: Record<string, string>;
  episodeCount?: number;
  language?: string;
  newestItemPublishTime?: number;
}

function mapPodcastIndexShow(feed: PodcastIndexFeedRaw): PodcastShowSummary | null {
  const title = stripHtmlCleanly(feed.title, 140);
  const feedUrl = String(feed.url ?? '').trim();
  if (!title || !isSafePublicPodcastUrl(feedUrl)) return null;
  const artworkRaw = String(feed.artwork || feed.image || '').trim();
  const artworkUrl = isSafePublicPodcastUrl(artworkRaw) ? artworkRaw : '';
  const cats = feed.categories ? Object.values(feed.categories).filter(Boolean) : [];
  const primaryCat = cats[0] || 'Podcast';
  return {
    id: makePodcastId('pi', String(feed.id ?? feedUrl)),
    podcastIndexId: typeof feed.id === 'number' ? feed.id : undefined,
    title,
    author: stripHtmlCleanly(feed.author || feed.ownerName || 'Independent Creator', 90),
    artworkUrl,
    feedUrl,
    description: stripHtmlCleanly(feed.description || '', 320),
    category: primaryCat,
    categoryKey: classifyPodcastCategory(`${primaryCat} ${title}`),
    totalEpisodes: Math.max(0, Number(feed.episodeCount ?? 0) || 0),
    source: 'podcastindex',
    websiteUrl: isSafePublicPodcastUrl(feed.link) ? feed.link : undefined,
    language: feed.language,
    latestEpisodeDate:
      typeof feed.newestItemPublishTime === 'number' && feed.newestItemPublishTime > 0
        ? new Date(feed.newestItemPublishTime * 1000).toISOString()
        : undefined,
  };
}

async function searchPodcastIndex(query: string, max = 25): Promise<PodcastShowSummary[]> {
  const headers = getPodcastIndexHeaders();
  if (!headers) return [];
  try {
    const url = new URL('https://api.podcastindex.org/api/1.0/search/byterm');
    url.searchParams.set('q', query);
    url.searchParams.set('max', String(max));
    const res = await fetch(url.toString(), {
      headers,
      signal: AbortSignal.timeout(2800),
    });
    if (!res.ok) return [];
    const json = (await res.json()) as { feeds?: PodcastIndexFeedRaw[] };
    const out: PodcastShowSummary[] = [];
    for (const f of json.feeds || []) {
      const mapped = mapPodcastIndexShow(f);
      if (mapped) out.push(mapped);
    }
    return out;
  } catch {
    return [];
  }
}

async function fetchPodcastIndexTrending(max = 20): Promise<PodcastShowSummary[]> {
  const headers = getPodcastIndexHeaders();
  if (!headers) return [];
  try {
    const res = await fetch(
      `https://api.podcastindex.org/api/1.0/podcasts/trending?max=${max}`,
      {
        headers,
        signal: AbortSignal.timeout(3000),
      }
    );
    if (!res.ok) return [];
    const json = (await res.json()) as { feeds?: PodcastIndexFeedRaw[] };
    const out: PodcastShowSummary[] = [];
    for (const f of json.feeds || []) {
      const mapped = mapPodcastIndexShow(f);
      if (mapped) out.push(mapped);
    }
    return out;
  } catch {
    return [];
  }
}

async function lookupPodcastIndexById(feedId: string): Promise<PodcastShowSummary | null> {
  if (!/^\d{1,16}$/.test(feedId)) return null;
  const headers = getPodcastIndexHeaders();
  if (!headers) return null;
  try {
    const res = await fetch(
      `https://api.podcastindex.org/api/1.0/podcasts/byfeedid?id=${encodeURIComponent(feedId)}`,
      {
        headers,
        signal: AbortSignal.timeout(3000),
      }
    );
    if (!res.ok) return null;
    const json = (await res.json()) as { feed?: PodcastIndexFeedRaw };
    return json.feed ? mapPodcastIndexShow(json.feed) : null;
  } catch {
    return null;
  }
}

// ── FYYD.DE OPEN PODCAST DIRECTORY (NO KEY, FAST, SERVER-SIDE PAGINATION) ────
interface FyydPodcastRaw {
  id?: number;
  title?: string;
  author?: string;
  description?: string;
  subtitle?: string;
  xmlURL?: string;
  htmlURL?: string;
  imgURL?: string;
  layoutImageURL?: string;
  thumbImageURL?: string;
  smallImageURL?: string;
  language?: string;
  lastpub?: string;
  episode_count?: number;
}

function mapFyydPodcastShow(raw: FyydPodcastRaw): PodcastShowSummary | null {
  const title = stripHtmlCleanly(raw.title, 140);
  const feedUrl = String(raw.xmlURL ?? '').trim();
  if (!title || !isSafePublicPodcastUrl(feedUrl)) return null;
  const artCandidate = [raw.imgURL, raw.layoutImageURL, raw.thumbImageURL, raw.smallImageURL]
    .map((u) => String(u ?? '').trim())
    .find((u) => isSafePublicPodcastUrl(u));
  const desc = stripHtmlCleanly(raw.description || raw.subtitle || '', 320);
  return {
    id: makePodcastId('fy', String(raw.id ?? feedUrl)),
    title,
    author: stripHtmlCleanly(raw.author || 'Podcast Creator', 90),
    artworkUrl: artCandidate || '',
    feedUrl,
    description: desc,
    category: 'Podcast',
    categoryKey: classifyPodcastCategory(`${title} ${desc}`),
    totalEpisodes: Math.max(0, Number(raw.episode_count ?? 0) || 0),
    source: 'fyyd',
    websiteUrl: isSafePublicPodcastUrl(raw.htmlURL) ? raw.htmlURL : undefined,
    language: raw.language || undefined,
    latestEpisodeDate: typeof raw.lastpub === 'string' && raw.lastpub ? raw.lastpub : undefined,
  };
}

async function searchFyydPodcasts(
  query: string,
  count = 35,
  page = 0
): Promise<{ podcasts: PodcastShowSummary[]; hasNextPage: boolean }> {
  try {
    const url = new URL('https://api.fyyd.de/0.2/search/podcast');
    url.searchParams.set('term', query);
    url.searchParams.set('count', String(Math.min(50, Math.max(1, count))));
    url.searchParams.set('page', String(Math.max(0, Math.floor(page))));
    const res = await fetch(url.toString(), {
      headers: {
        'User-Agent': PODCAST_USER_AGENT,
        Accept: 'application/json',
      },
      signal: AbortSignal.timeout(4500),
    });
    if (!res.ok) return { podcasts: [], hasNextPage: false };
    const json = (await res.json()) as {
      data?: FyydPodcastRaw[];
      meta?: { paging?: { next_page?: number | null; last_page?: number; page?: number } };
    };
    const out: PodcastShowSummary[] = [];
    for (const item of json.data || []) {
      const mapped = mapFyydPodcastShow(item);
      if (mapped) out.push(mapped);
    }
    const paging = json.meta?.paging;
    const hasNextPage =
      typeof paging?.next_page === 'number' ||
      (typeof paging?.last_page === 'number' &&
        typeof paging?.page === 'number' &&
        paging.page < paging.last_page);
    return { podcasts: out, hasNextPage };
  } catch {
    return { podcasts: [], hasNextPage: false };
  }
}

async function lookupFyydPodcastById(fyId: string): Promise<PodcastShowSummary | null> {
  if (!/^\d{1,16}$/.test(fyId)) return null;
  try {
    const res = await fetch(
      `https://api.fyyd.de/0.2/podcast?podcast_id=${encodeURIComponent(fyId)}`,
      {
        headers: {
          'User-Agent': PODCAST_USER_AGENT,
          Accept: 'application/json',
        },
        signal: AbortSignal.timeout(3500),
      }
    );
    if (!res.ok) return null;
    const json = (await res.json()) as { data?: FyydPodcastRaw };
    return json.data ? mapFyydPodcastShow(json.data) : null;
  } catch {
    return null;
  }
}

// ── NO-KEY APPLE GENRE CHARTS + QUEUED ITUNES LOOKUP / SEARCH FALLBACK ───────
interface ItunesPodcastRaw {
  collectionId?: number;
  trackId?: number;
  collectionName?: string;
  trackName?: string;
  artistName?: string;
  feedUrl?: string;
  artworkUrl600?: string;
  artworkUrl100?: string;
  primaryGenreName?: string;
  genres?: string[];
  trackCount?: number;
  collectionViewUrl?: string;
  releaseDate?: string;
}

function mapItunesPodcastShow(it: ItunesPodcastRaw): PodcastShowSummary | null {
  const title = stripHtmlCleanly(it.collectionName || it.trackName, 140);
  const feedUrl = String(it.feedUrl ?? '').trim();
  const collectionId = Number(it.collectionId || it.trackId || 0);
  if (!title || !isSafePublicPodcastUrl(feedUrl)) return null;
  const artRaw = String(it.artworkUrl600 || it.artworkUrl100 || '').trim();
  const artworkUrl = isSafePublicPodcastUrl(artRaw) ? artRaw : '';
  const genre = stripHtmlCleanly(it.primaryGenreName || it.genres?.[0] || 'Podcast', 60);
  return {
    id: makePodcastId('it', String(collectionId || feedUrl)),
    collectionId: collectionId > 0 ? collectionId : undefined,
    title,
    author: stripHtmlCleanly(it.artistName || 'Podcast Creator', 90),
    artworkUrl,
    feedUrl,
    description: '',
    category: genre,
    categoryKey: classifyPodcastCategory(`${genre} ${title}`),
    totalEpisodes: Math.max(0, Number(it.trackCount ?? 0) || 0),
    source: 'itunes',
    websiteUrl: isSafePublicPodcastUrl(it.collectionViewUrl) ? it.collectionViewUrl : undefined,
    latestEpisodeDate: typeof it.releaseDate === 'string' ? it.releaseDate : undefined,
  };
}

let itunesSearchCooldownUntil = 0;
let itunesLookupCooldownUntil = 0;
let itunesLookupTail: Promise<unknown> = Promise.resolve();
let lastItunesLookupAt = 0;

function enqueueItunesLookup<T>(fn: () => Promise<T>): Promise<T> {
  const run = itunesLookupTail.then(async () => {
    const gap = 220 - (Date.now() - lastItunesLookupAt);
    if (gap > 0) await new Promise((r) => setTimeout(r, gap));
    lastItunesLookupAt = Date.now();
    return fn();
  });
  itunesLookupTail = run.catch(() => {});
  return run;
}

async function searchItunesPodcasts(
  query: string,
  limit = 40,
  country = 'US'
): Promise<PodcastShowSummary[]> {
  if (Date.now() < itunesSearchCooldownUntil) return [];
  try {
    const url = new URL('https://itunes.apple.com/search');
    url.searchParams.set('media', 'podcast');
    url.searchParams.set('entity', 'podcast');
    url.searchParams.set('term', query);
    url.searchParams.set('limit', String(Math.min(100, limit)));
    url.searchParams.set('country', country);

    const res = await fetch(url.toString(), {
      headers: { Accept: 'application/json' },
      signal: AbortSignal.timeout(3200),
    });
    if (res.status === 429 || res.status === 403) {
      itunesSearchCooldownUntil = Date.now() + 90_000;
      return [];
    }
    if (!res.ok) return [];
    const json = (await res.json()) as { results?: ItunesPodcastRaw[] };
    const out: PodcastShowSummary[] = [];
    for (const r of json.results || []) {
      const mapped = mapItunesPodcastShow(r);
      if (mapped) out.push(mapped);
    }
    return out;
  } catch {
    return [];
  }
}

async function lookupItunesPodcastById(collectionId: string): Promise<PodcastShowSummary | null> {
  if (!/^\d{4,16}$/.test(collectionId)) return null;
  if (Date.now() < itunesLookupCooldownUntil) return null;
  return enqueueItunesLookup(async () => {
    if (Date.now() < itunesLookupCooldownUntil) return null;
    try {
      const res = await fetch(
        `https://itunes.apple.com/lookup?id=${encodeURIComponent(collectionId)}&entity=podcast`,
        {
          headers: { Accept: 'application/json' },
          signal: AbortSignal.timeout(3500),
        }
      );
      if (res.status === 429 || res.status === 403) {
        itunesLookupCooldownUntil = Date.now() + 60_000;
        return null;
      }
      if (!res.ok) return null;
      const json = (await res.json()) as { results?: ItunesPodcastRaw[] };
      const first = json.results?.[0];
      return first ? mapItunesPodcastShow(first) : null;
    } catch {
      return null;
    }
  });
}

async function fetchAppleTopPodcastIds(country = 'us', count = 40): Promise<string[]> {
  try {
    const res = await fetch(
      `https://rss.marketingtools.apple.com/api/v2/${country}/podcasts/top/${Math.min(100, Math.max(10, count))}/podcasts.json`,
      {
        headers: { Accept: 'application/json' },
        signal: AbortSignal.timeout(3500),
      }
    );
    if (!res.ok) return [];
    const json = (await res.json()) as {
      feed?: { results?: Array<{ id?: string }> };
    };
    return (json.feed?.results || [])
      .map((r) => String(r.id ?? '').trim())
      .filter((id) => /^\d{4,16}$/.test(id));
  } catch {
    return [];
  }
}

async function fetchItunesGenreChartIds(
  country = 'us',
  genreId?: number,
  count = 40
): Promise<string[]> {
  try {
    const safeCount = Math.min(100, Math.max(10, count));
    const genreSegment = genreId ? `/genre=${genreId}` : '';
    const res = await fetch(
      `https://itunes.apple.com/${country}/rss/toppodcasts/limit=${safeCount}${genreSegment}/json`,
      {
        headers: { Accept: 'application/json' },
        signal: AbortSignal.timeout(3500),
      }
    );
    if (!res.ok) return [];
    const json = (await res.json()) as {
      feed?: {
        entry?:
          | Array<{ id?: { attributes?: { 'im:id'?: string } } }>
          | { id?: { attributes?: { 'im:id'?: string } } };
      };
    };
    const rawEntry = json.feed?.entry;
    const entries = Array.isArray(rawEntry) ? rawEntry : rawEntry ? [rawEntry] : [];
    return entries
      .map((e) => String(e?.id?.attributes?.['im:id'] ?? '').trim())
      .filter((id) => /^\d{4,16}$/.test(id));
  } catch {
    return [];
  }
}

async function lookupItunesPodcastsBatch(ids: string[]): Promise<PodcastShowSummary[]> {
  if (ids.length === 0 || Date.now() < itunesLookupCooldownUntil) return [];
  const slice = ids.slice(0, 40);
  return enqueueItunesLookup(async () => {
    if (Date.now() < itunesLookupCooldownUntil) return [];
    try {
      const res = await fetch(
        `https://itunes.apple.com/lookup?id=${slice.join(',')}&entity=podcast`,
        {
          headers: { Accept: 'application/json' },
          signal: AbortSignal.timeout(4000),
        }
      );
      if (res.status === 429 || res.status === 403) {
        itunesLookupCooldownUntil = Date.now() + 60_000;
        return [];
      }
      if (!res.ok) return [];
      const json = (await res.json()) as { results?: ItunesPodcastRaw[] };
      const out: PodcastShowSummary[] = [];
      for (const r of json.results || []) {
        const mapped = mapItunesPodcastShow(r);
        if (mapped) out.push(mapped);
      }
      return out;
    } catch {
      return [];
    }
  });
}

function mergePodcastShowLists(batches: PodcastShowSummary[][]): PodcastShowSummary[] {
  const seen = new Map<string, PodcastShowSummary>();
  for (const list of batches) {
    for (const show of list) {
      const normFeed = show.feedUrl.toLowerCase().replace(/^https?:\/\//, '').replace(/\/+$/, '');
      const normTitle = show.title.toLowerCase().replace(/[^a-z0-9]/g, '');
      const key = normFeed || normTitle;
      if (!key) continue;
      const existing = seen.get(key);
      if (!existing) {
        seen.set(key, show);
      } else {
        seen.set(key, {
          ...existing,
          description: existing.description || show.description,
          artworkUrl: existing.artworkUrl || show.artworkUrl,
          totalEpisodes: Math.max(existing.totalEpisodes, show.totalEpisodes),
          podcastIndexId: existing.podcastIndexId || show.podcastIndexId,
          collectionId: existing.collectionId || show.collectionId,
        });
      }
    }
  }
  return Array.from(seen.values());
}

// ── RSS FEED PARSER (FAST VIA NODE RSS-PARSER) ───────────────────────────────
type RssCustomFeed = {
  'itunes:author'?: string;
  'itunes:summary'?: string;
  'itunes:block'?: string;
  'itunes:image'?: { $?: { href?: string }; href?: string } | string;
  'podcast:license'?: string;
  language?: string;
};

type RssCustomItem = {
  'itunes:duration'?: string;
  'itunes:episode'?: string;
  'itunes:summary'?: string;
  'itunes:block'?: string;
  'itunes:image'?: { $?: { href?: string }; href?: string } | string;
  'content:encoded'?: string;
  'podcast:chapters'?: { $?: { url?: string }; url?: string };
  'podcast:transcript'?: { $?: { url?: string; type?: string }; url?: string; type?: string };
  mediaContent?: { $?: { url?: string; type?: string }; url?: string; type?: string };
  creator?: string;
  author?: string;
};

const podcastRssParser = new Parser<RssCustomFeed, RssCustomItem>({
  timeout: 10000,
  headers: {
    'User-Agent': PODCAST_USER_AGENT,
    Accept: 'application/rss+xml, application/xml, text/xml, */*',
  },
  customFields: {
    feed: [
      'itunes:image',
      'itunes:author',
      'itunes:summary',
      'itunes:block',
      'podcast:license',
      'language',
    ],
    item: [
      'itunes:duration',
      'itunes:image',
      'itunes:episode',
      'itunes:summary',
      'itunes:block',
      'content:encoded',
      'podcast:chapters',
      'podcast:transcript',
      ['media:content', 'mediaContent'],
    ],
  },
});

function readRssAttrUrl(val: unknown): string {
  if (!val) return '';
  if (typeof val === 'string') return val.trim();
  if (typeof val === 'object') {
    const obj = val as { $?: { href?: string; url?: string }; href?: string; url?: string };
    return String(obj.$?.href || obj.$?.url || obj.href || obj.url || '').trim();
  }
  return '';
}

function isLikelyWebpageUrl(rawUrl: string): boolean {
  try {
    const pathname = new URL(rawUrl).pathname.toLowerCase();
    return /\.(html?|php|aspx?|jsp)$/i.test(pathname);
  } catch {
    return true;
  }
}

function hasExplicitAudioExtension(rawUrl: string): boolean {
  try {
    const pathname = new URL(rawUrl).pathname.toLowerCase();
    return /\.(mp3|m4a|mp4|aac|ogg|opus|wav)$/i.test(pathname);
  } catch {
    return false;
  }
}

function extractDescriptionTimestampsAsChapters(
  descriptionRaw: string,
  durationSec: number
): PodcastChapter[] {
  const plain = decodeXmlEntities(descriptionRaw)
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/p>/gi, '\n')
    .replace(/<[^>]+>/g, ' ');

  const lines = plain.split(/\r?\n/);
  const found: PodcastChapter[] = [];
  const seenSec = new Set<number>();

  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    const m =
      /^(?:[-•*]\s*)?(?:\[|\()?((\d{1,2}:)?\d{1,2}:\d{2})(?:\]|\))?\s*(?:[-–—:]\s*)?(.{2,100})$/.exec(
        trimmed
      );
    if (!m) continue;
    const sec = parseDurationToSeconds(m[1]);
    const label = m[3].replace(/\s+/g, ' ').trim();
    if (!label || seenSec.has(sec)) continue;
    if (durationSec > 0 && sec >= durationSec) continue;
    seenSec.add(sec);
    found.push({ title: label, startTimeSec: sec });
    if (found.length >= 40) break;
  }

  found.sort((a, b) => a.startTimeSec - b.startTimeSec);
  for (let i = 0; i < found.length; i++) {
    if (i + 1 < found.length) {
      found[i].endTimeSec = found[i + 1].startTimeSec;
    } else if (durationSec > found[i].startTimeSec) {
      found[i].endTimeSec = durationSec;
    }
  }
  return found;
}

export async function fetchAndParsePodcastFeed(
  podcastHint: Partial<PodcastShowSummary> & { id: string; feedUrl: string }
): Promise<{ podcast: PodcastShowSummary; episodes: PodcastEpisodeItem[] } | null> {
  if (!isSafePublicPodcastUrl(podcastHint.feedUrl)) return null;

  const feedHash = crypto.createHash('sha1').update(podcastHint.feedUrl).digest('hex').slice(0, 18);
  const redisKey = `anibeats:podcast:rss:v2:${feedHash}`;
  const cached = await redisGetJson<{
    podcast: PodcastShowSummary;
    episodes: PodcastEpisodeItem[];
  }>(redisKey);
  if (cached && Array.isArray(cached.episodes) && cached.episodes.length > 0) {
    return cached;
  }

  return withSingleFlight(`rss:${feedHash}`, async () => {
    try {
      const res = await fetch(podcastHint.feedUrl, {
        headers: {
          'User-Agent': PODCAST_USER_AGENT,
          Accept: 'application/rss+xml, application/xml, text/xml, */*',
        },
        redirect: 'follow',
        signal: AbortSignal.timeout(10000),
      });
      if (!res.ok) return null;
      if (res.url && !isSafePublicPodcastUrl(res.url)) return null;
      const contentType = (res.headers.get('content-type') || '').toLowerCase();
      if (contentType.includes('text/html') || contentType.includes('application/xhtml')) {
        return null;
      }

      const xml = await res.text();
      if (!xml || xml.length < 80 || /^\s*<!doctype\s+html/i.test(xml) || /^\s*<html/i.test(xml)) {
        return null;
      }

      const feed = await podcastRssParser.parseString(xml);
      const items = Array.isArray(feed.items) ? feed.items : [];

      const channelTitle =
        stripHtmlCleanly(feed.title, 140) ||
        podcastHint.title ||
        'Podcast Show';
      const channelAuthor =
        stripHtmlCleanly(
          feed['itunes:author'] ||
            (feed as { creator?: string }).creator ||
            podcastHint.author ||
            'Podcast Creator',
          90
        ) || 'Podcast Creator';
      const channelDesc =
        stripHtmlCleanly(feed.description || feed['itunes:summary'] || '', 520) ||
        podcastHint.description ||
        '';
      const channelArtRaw =
        readRssAttrUrl(feed['itunes:image']) ||
        String(feed.image?.url ?? '').trim();
      const channelArt =
        (isSafePublicPodcastUrl(channelArtRaw) ? channelArtRaw : '') ||
        podcastHint.artworkUrl ||
        '';
      const channelBlock = String(feed['itunes:block'] ?? '').trim().toLowerCase();
      const channelLicense = String(feed['podcast:license'] ?? '').trim().toLowerCase();
      const channelCreativeCommons = xml.toLowerCase().includes('creativecommons.org');

      const show: PodcastShowSummary = {
        id: podcastHint.id,
        collectionId: podcastHint.collectionId,
        podcastIndexId: podcastHint.podcastIndexId,
        title: channelTitle,
        author: channelAuthor,
        artworkUrl: channelArt,
        feedUrl: podcastHint.feedUrl,
        description: channelDesc,
        category: podcastHint.category || 'Podcast',
        categoryKey:
          podcastHint.categoryKey ||
          classifyPodcastCategory(`${podcastHint.category || ''} ${channelTitle}`),
        totalEpisodes: Math.max(items.length, podcastHint.totalEpisodes || 0),
        source: podcastHint.source || 'itunes',
        websiteUrl: isSafePublicPodcastUrl(feed.link)
          ? feed.link
          : podcastHint.websiteUrl,
        language: feed.language || podcastHint.language,
      };

      const episodes: PodcastEpisodeItem[] = [];
      for (let idx = 0; idx < items.length && episodes.length < 250; idx++) {
        const item = items[idx];
        const mediaUrl = item.mediaContent?.$?.url || item.mediaContent?.url || '';
        const encUrl = String(item.enclosure?.url || mediaUrl || '').trim();
        if (!isSafePublicPodcastUrl(encUrl) || isLikelyWebpageUrl(encUrl)) continue;

        const encType = String(
          item.enclosure?.type || item.mediaContent?.$?.type || item.mediaContent?.type || ''
        )
          .trim()
          .toLowerCase();
        if (encType && (encType.startsWith('video/') || encType.includes('text/html'))) {
          continue;
        }

        const epTitle = stripHtmlCleanly(item.title, 180);
        if (!epTitle) continue;

        const rawDesc = String(
          item['content:encoded'] ||
            item.content ||
            item['itunes:summary'] ||
            item.contentSnippet ||
            ''
        );
        const epDesc = stripHtmlCleanly(rawDesc, 260);
        const pubRaw = String(item.isoDate || item.pubDate || '').trim();
        const pubParsed = Date.parse(pubRaw);
        const pubDate = Number.isFinite(pubParsed) ? new Date(pubParsed).toISOString() : '';

        const durationSec = parseDurationToSeconds(item['itunes:duration']);
        const epArtRaw = readRssAttrUrl(item['itunes:image']);
        const epArt = isSafePublicPodcastUrl(epArtRaw) ? epArtRaw : channelArt;
        const guid = String(item.guid || `${encUrl}-${idx}`).trim();
        const epId = `ep-${crypto
          .createHash('sha1')
          .update(`${show.id}:${guid}`)
          .digest('hex')
          .slice(0, 14)}`;

        const chaptersUrlRaw = readRssAttrUrl(item['podcast:chapters']);
        const chaptersUrl = isSafePublicPodcastUrl(chaptersUrlRaw) ? chaptersUrlRaw : undefined;
        const transcriptObj = item['podcast:transcript'];
        const transcriptUrlRaw = readRssAttrUrl(transcriptObj);
        const transcriptUrl = isSafePublicPodcastUrl(transcriptUrlRaw)
          ? transcriptUrlRaw
          : undefined;
        const transcriptType =
          transcriptObj?.$?.type || transcriptObj?.type || undefined;

        const textChapters = extractDescriptionTimestampsAsChapters(rawDesc, durationSec);
        const itemBlock = String(item['itunes:block'] ?? '').trim().toLowerCase();
        const hasPaidToken = /token=|signature=|subscriber|patreon\.com\/file/i.test(encUrl);
        const downloadAllowed =
          channelBlock !== 'yes' &&
          itemBlock !== 'yes' &&
          !hasPaidToken &&
          (Boolean(channelLicense) || channelCreativeCommons || encUrl.startsWith('https://'));

        const epNumRaw = String(item['itunes:episode'] ?? '').trim();
        const epNum = /^\d+$/.test(epNumRaw) ? Number(epNumRaw) : undefined;

        episodes.push({
          id: epId,
          podcastId: show.id,
          podcastTitle: show.title,
          podcastAuthor: show.author,
          podcastArtworkUrl: channelArt,
          feedUrl: show.feedUrl,
          title: epTitle,
          description: epDesc,
          pubDate,
          durationSec,
          audioUrl: encUrl,
          artworkUrl: epArt || channelArt,
          episodeNumber: epNum,
          downloadAllowed,
          chaptersUrl,
          chapters: textChapters.length > 0 ? textChapters : undefined,
          transcriptUrl,
          transcriptType,
          link: isSafePublicPodcastUrl(item.link) ? item.link : undefined,
        });
      }

      if (episodes.length > 0 && !show.latestEpisodeDate) {
        show.latestEpisodeDate = episodes[0].pubDate || undefined;
      }

      const result = { podcast: show, episodes };
      if (episodes.length > 0) {
        void redisSetJson(redisKey, result, REDIS_CACHE_TTL_SECONDS).catch(() => {});
      }
      return result;
    } catch {
      return null;
    }
  });
}

// ── HOME & 50 TRENDING PODCASTS (24h REDIS + APPLE CHARTS + FYYD + PODCAST INDEX) ──
interface CategoryChartConfig {
  appleCharts: Array<{ country: string; genreId?: number; count: number }>;
  fyydQueries: string[];
  piQuery: string;
}

const CATEGORY_CHART_SOURCES: Record<PodcastCategoryKey, CategoryChartConfig> = {
  music: {
    appleCharts: [
      { country: 'us', genreId: 1310, count: 40 },
      { country: 'gb', genreId: 1310, count: 25 },
    ],
    fyydQueries: ['music', 'hip hop music'],
    piQuery: 'music album review hip hop',
  },
  tech: {
    appleCharts: [{ country: 'us', genreId: 1318, count: 45 }],
    fyydQueries: ['technology', 'software engineering'],
    piQuery: 'technology software AI',
  },
  sports: {
    appleCharts: [
      { country: 'gb', genreId: 1545, count: 40 },
      { country: 'us', genreId: 1545, count: 25 },
    ],
    fyydQueries: ['football', 'sports'],
    piQuery: 'football soccer premier league',
  },
  business: {
    appleCharts: [{ country: 'us', genreId: 1321, count: 45 }],
    fyydQueries: ['business', 'startups'],
    piQuery: 'business entrepreneurship startups',
  },
  motivation: {
    appleCharts: [
      { country: 'us', genreId: 1304, count: 25 },
      { country: 'us', genreId: 1512, count: 25 },
    ],
    fyydQueries: ['motivation', 'mindset'],
    piQuery: 'motivation mindset productivity',
  },
  comedy: {
    appleCharts: [{ country: 'us', genreId: 1303, count: 45 }],
    fyydQueries: ['comedy', 'standup'],
    piQuery: 'comedy standup conversation',
  },
  'true-crime': {
    appleCharts: [{ country: 'us', genreId: 1488, count: 45 }],
    fyydQueries: ['true crime', 'crime mystery'],
    piQuery: 'true crime investigative',
  },
  'african-stories': {
    appleCharts: [
      { country: 'ng', count: 35 },
      { country: 'za', count: 30 },
      { country: 'ke', count: 20 },
      { country: 'gh', count: 20 },
    ],
    fyydQueries: ['africa', 'afrobeats', 'african'],
    piQuery: 'africa african stories culture',
  },
  'study-learning': {
    appleCharts: [{ country: 'us', genreId: 1304, count: 45 }],
    fyydQueries: ['history', 'science'],
    piQuery: 'history science learning education',
  },
  'anime-gaming': {
    appleCharts: [{ country: 'us', genreId: 1502, count: 45 }],
    fyydQueries: ['anime', 'video games'],
    piQuery: 'anime manga video games',
  },
  news: {
    appleCharts: [
      { country: 'us', genreId: 1489, count: 40 },
      { country: 'gb', genreId: 1489, count: 25 },
    ],
    fyydQueries: ['news', 'world news'],
    piQuery: 'daily world news journalism',
  },
  health: {
    appleCharts: [{ country: 'us', genreId: 1512, count: 45 }],
    fyydQueries: ['health', 'fitness wellness'],
    piQuery: 'health wellness neuroscience fitness',
  },
};

let trendingMemCache: { expiresAt: number; payload: PodcastShowSummary[]; updatedAt: string } | null = null;
const categoryMemCache = new Map<string, { expiresAt: number; podcasts: PodcastShowSummary[] }>();

async function buildFreshTrendingPodcasts(): Promise<PodcastShowSummary[]> {
  const [
    piTrending,
    usChartIds,
    gbChartIds,
    ngChartIds,
    zaChartIds,
    caChartIds,
    fyydGeneral,
    fyydNews,
    fyydMusic,
  ] = await Promise.all([
    fetchPodcastIndexTrending(50),
    fetchAppleTopPodcastIds('us', 50),
    fetchAppleTopPodcastIds('gb', 40),
    fetchItunesGenreChartIds('ng', undefined, 25),
    fetchItunesGenreChartIds('za', undefined, 25),
    fetchAppleTopPodcastIds('ca', 25),
    searchFyydPodcasts('podcast', 35, 0),
    searchFyydPodcasts('news', 25, 0),
    searchFyydPodcasts('music', 25, 0),
  ]);

  const combinedIds = Array.from(
    new Set([...usChartIds, ...gbChartIds, ...ngChartIds, ...zaChartIds, ...caChartIds])
  ).slice(0, 80);

  const chartBatchA = await lookupItunesPodcastsBatch(combinedIds.slice(0, 40));
  const chartBatchB = await lookupItunesPodcastsBatch(combinedIds.slice(40, 80));

  let merged = mergePodcastShowLists([
    chartBatchA,
    chartBatchB,
    piTrending,
    fyydGeneral.podcasts,
    fyydNews.podcasts,
    fyydMusic.podcasts,
  ]);

  if (merged.length < 50) {
    const [fyydSport, fyydTech] = await Promise.all([
      searchFyydPodcasts('football', 25, 0),
      searchFyydPodcasts('technology', 25, 0),
    ]);
    merged = mergePodcastShowLists([merged, fyydSport.podcasts, fyydTech.podcasts]);
  }

  const withArt = merged.filter((s) => Boolean(s.artworkUrl));
  const noArt = merged.filter((s) => !s.artworkUrl);
  return [...withArt, ...noArt].slice(0, 50);
}

export async function getTrendingPodcastsCatalog(): Promise<{
  trendingPodcasts: PodcastShowSummary[];
  total: number;
  updatedAt: string;
}> {
  const dateKey = new Date().toISOString().slice(0, 10);
  const dailyKey = `anibeats:podcasts:trending:v3:${dateKey}`;
  const latestKey = 'anibeats:podcasts:trending:v3:latest';

  if (
    trendingMemCache &&
    trendingMemCache.expiresAt > Date.now() &&
    trendingMemCache.payload.length >= 50
  ) {
    return {
      trendingPodcasts: trendingMemCache.payload,
      total: trendingMemCache.payload.length,
      updatedAt: trendingMemCache.updatedAt,
    };
  }

  const redisDaily = await redisGetJson<{ trendingPodcasts: PodcastShowSummary[]; updatedAt: string }>(
    dailyKey
  );
  if (
    redisDaily &&
    Array.isArray(redisDaily.trendingPodcasts) &&
    redisDaily.trendingPodcasts.length >= 45
  ) {
    trendingMemCache = {
      expiresAt: Date.now() + PODCAST_HOME_MEMORY_TTL_MS,
      payload: redisDaily.trendingPodcasts,
      updatedAt: redisDaily.updatedAt,
    };
    return {
      trendingPodcasts: redisDaily.trendingPodcasts,
      total: redisDaily.trendingPodcasts.length,
      updatedAt: redisDaily.updatedAt,
    };
  }

  const staleLatest = await redisGetJson<{ trendingPodcasts: PodcastShowSummary[]; updatedAt: string }>(
    latestKey
  );
  if (
    staleLatest &&
    Array.isArray(staleLatest.trendingPodcasts) &&
    staleLatest.trendingPodcasts.length >= 45
  ) {
    trendingMemCache = {
      expiresAt: Date.now() + 5 * 60 * 1000,
      payload: staleLatest.trendingPodcasts,
      updatedAt: staleLatest.updatedAt,
    };
    void withSingleFlight(`podcast-trending:${dateKey}`, async () => {
      const fresh = await buildFreshTrendingPodcasts();
      if (fresh.length > 0) {
        const updatedAt = new Date().toISOString();
        trendingMemCache = {
          expiresAt: Date.now() + PODCAST_HOME_MEMORY_TTL_MS,
          payload: fresh,
          updatedAt,
        };
        await Promise.allSettled([
          redisSetJson(dailyKey, { trendingPodcasts: fresh, updatedAt }, REDIS_CACHE_TTL_SECONDS),
          redisSetJson(latestKey, { trendingPodcasts: fresh, updatedAt }, REDIS_CACHE_TTL_SECONDS * 3),
        ]);
      }
      return fresh;
    }).catch(() => {});
    return {
      trendingPodcasts: staleLatest.trendingPodcasts,
      total: staleLatest.trendingPodcasts.length,
      updatedAt: staleLatest.updatedAt,
    };
  }

  return withSingleFlight(`podcast-trending:${dateKey}`, async () => {
    const trendingPodcasts = await buildFreshTrendingPodcasts();
    const updatedAt = new Date().toISOString();
    if (trendingPodcasts.length >= 20) {
      trendingMemCache = {
        expiresAt: Date.now() + PODCAST_HOME_MEMORY_TTL_MS,
        payload: trendingPodcasts,
        updatedAt,
      };
      await Promise.allSettled([
        redisSetJson(dailyKey, { trendingPodcasts, updatedAt }, REDIS_CACHE_TTL_SECONDS),
        redisSetJson(latestKey, { trendingPodcasts, updatedAt }, REDIS_CACHE_TTL_SECONDS * 3),
      ]);
    }
    return {
      trendingPodcasts,
      total: trendingPodcasts.length,
      updatedAt,
    };
  });
}

async function buildFreshPodcastHomePayload(): Promise<PodcastHomePayload> {
  const trendingResult = await getTrendingPodcastsCatalog();

  return {
    trendingPodcasts: trendingResult.trendingPodcasts,
    newEpisodes: [],
    categories: PODCAST_CATEGORIES,
    updatedAt: trendingResult.updatedAt,
  };
}

function triggerBackgroundPodcastRefresh(dateKey: string): void {
  const dailyKey = `anibeats:podcasts:home:v3:${dateKey}`;
  const latestKey = 'anibeats:podcasts:home:v3:latest';
  void withSingleFlight(`podcast-home:${dateKey}`, async () => {
    const fresh = await buildFreshPodcastHomePayload();
    if (fresh.trendingPodcasts.length >= 20) {
      podcastHomeMemCache = {
        expiresAt: Date.now() + PODCAST_HOME_MEMORY_TTL_MS,
        payload: fresh,
      };
      await Promise.allSettled([
        redisSetJson(dailyKey, fresh, REDIS_CACHE_TTL_SECONDS),
        redisSetJson(latestKey, fresh, REDIS_CACHE_TTL_SECONDS * 3),
      ]);
    }
    return fresh;
  }).catch(() => {});
}

async function warmAllPodcastCategoriesBackground(): Promise<void> {
  // Warm sequentially so Apple /lookup receives gentle spaced requests with zero 429 bursts
  for (const cat of PODCAST_CATEGORIES) {
    await getPodcastCategoryCatalog({ key: cat.key, page: 1, limit: 30 }).catch(() => {});
    await new Promise((r) => setTimeout(r, 320));
  }
}

export function startPodcastDailyScheduler(): void {
  setTimeout(() => {
    void getPodcastHomeCatalog()
      .then(() => warmAllPodcastCategoriesBackground())
      .catch(() => {});
  }, 1500);

  setInterval(() => {
    const dateKey = new Date().toISOString().slice(0, 10);
    triggerBackgroundPodcastRefresh(dateKey);
    void warmAllPodcastCategoriesBackground().catch(() => {});
  }, 12 * 60 * 60 * 1000);
}

export async function getPodcastHomeCatalog(): Promise<PodcastHomePayload> {
  const dateKey = new Date().toISOString().slice(0, 10);
  const dailyKey = `anibeats:podcasts:home:v3:${dateKey}`;
  const latestKey = 'anibeats:podcasts:home:v3:latest';

  if (
    podcastHomeMemCache &&
    podcastHomeMemCache.expiresAt > Date.now() &&
    podcastHomeMemCache.payload.trendingPodcasts.length >= 45 &&
    podcastHomeMemCache.payload.categories.length === PODCAST_CATEGORIES.length
  ) {
    if (!podcastHomeMemCache.payload.updatedAt.startsWith(dateKey)) {
      triggerBackgroundPodcastRefresh(dateKey);
    }
    return podcastHomeMemCache.payload;
  }

  const redisDaily = await redisGetJson<PodcastHomePayload>(dailyKey);
  if (
    redisDaily &&
    Array.isArray(redisDaily.trendingPodcasts) &&
    redisDaily.trendingPodcasts.length >= 45 &&
    Array.isArray(redisDaily.categories) &&
    redisDaily.categories.length === PODCAST_CATEGORIES.length
  ) {
    podcastHomeMemCache = { expiresAt: Date.now() + PODCAST_HOME_MEMORY_TTL_MS, payload: redisDaily };
    return redisDaily;
  }

  const staleLatest = await redisGetJson<PodcastHomePayload>(latestKey);
  if (
    staleLatest &&
    Array.isArray(staleLatest.trendingPodcasts) &&
    staleLatest.trendingPodcasts.length >= 45 &&
    Array.isArray(staleLatest.categories) &&
    staleLatest.categories.length === PODCAST_CATEGORIES.length
  ) {
    podcastHomeMemCache = { expiresAt: Date.now() + 5 * 60 * 1000, payload: staleLatest };
    triggerBackgroundPodcastRefresh(dateKey);
    return staleLatest;
  }

  return withSingleFlight(`podcast-home:${dateKey}`, async () => {
    const fresh = await buildFreshPodcastHomePayload();
    if (fresh.trendingPodcasts.length >= 20) {
      podcastHomeMemCache = {
        expiresAt: Date.now() + PODCAST_HOME_MEMORY_TTL_MS,
        payload: fresh,
      };
      await Promise.allSettled([
        redisSetJson(dailyKey, fresh, REDIS_CACHE_TTL_SECONDS),
        redisSetJson(latestKey, fresh, REDIS_CACHE_TTL_SECONDS * 3),
      ]);
    }
    return fresh;
  });
}

// ── PODCAST SEARCH (PODCAST INDEX + FYYD + ITUNES, 24h REDIS CACHE, UNLIMITED LOAD MORE) ──
const EXPANSION_SUFFIXES = [
  'show',
  'stories',
  'interview',
  'talk',
  'daily',
  'weekly',
  'radio',
  'culture',
  'network',
  'session',
  'world',
  'deep dive',
];

export async function searchPodcastsCatalog(opts: {
  query: string;
  page?: number;
  limit?: number;
}): Promise<PodcastSearchResponse> {
  const query = String(opts.query ?? '').trim().slice(0, 120);
  const page = Math.max(1, Math.floor(opts.page || 1));
  const limit = Math.min(50, Math.max(1, Math.floor(opts.limit || 20)));

  if (!query) {
    const home = await getPodcastHomeCatalog();
    const total = home.trendingPodcasts.length;
    const offset = (page - 1) * limit;
    return {
      query: '',
      podcasts: home.trendingPodcasts.slice(offset, offset + limit),
      page,
      limit,
      total,
      hasMore: offset + limit < total,
      sourcesUsed: ['itunes', 'fyyd'],
    };
  }

  const normQ = query.toLowerCase().replace(/\s+/g, ' ');
  const redisKey = `anibeats:podcasts:search:v4:${crypto
    .createHash('sha1')
    .update(normQ)
    .digest('hex')}`;

  interface SearchPoolCache {
    podcasts: PodcastShowSummary[];
    sourcesUsed: string[];
    fyydPage?: number;
    fyydHasMore?: boolean;
    expansionStep?: number;
    exhausted?: boolean;
  }

  const cachedPool = await redisGetJson<SearchPoolCache>(redisKey);
  let activePool: SearchPoolCache =
    cachedPool && Array.isArray(cachedPool.podcasts) && cachedPool.podcasts.length > 0
      ? cachedPool
      : await withSingleFlight(`pod-search:${redisKey}`, async () => {
          // Parallel best stack: Podcast Index + iTunes Search API (no-key backup)
          const [piList, itUsList, itGbList] = await Promise.all([
            searchPodcastIndex(query, 50),
            searchItunesPodcasts(query, 60, 'US'),
            searchItunesPodcasts(query, 35, 'GB'),
          ]);
          let fyydBackup: PodcastShowSummary[] = [];
          let fyydHasNext = true;
          if (piList.length + itUsList.length < 15) {
            const fyRes = await searchFyydPodcasts(query, 35, 0);
            fyydBackup = fyRes.podcasts;
            fyydHasNext = fyRes.hasNextPage;
          }
          const merged = mergePodcastShowLists([piList, itUsList, itGbList, fyydBackup]);
          const sourcesUsed = Array.from(
            new Set([
              ...(piList.length > 0 ? ['podcastindex'] : []),
              ...(itUsList.length > 0 || itGbList.length > 0 ? ['itunes'] : []),
              ...(fyydBackup.length > 0 ? ['fyyd'] : []),
            ])
          );
          const next: SearchPoolCache = {
            podcasts: merged,
            sourcesUsed: sourcesUsed.length > 0 ? sourcesUsed : ['itunes'],
            fyydPage: fyydBackup.length > 0 ? 1 : 0,
            fyydHasMore: fyydHasNext,
            expansionStep: 0,
            exhausted: false,
          };
          if (merged.length > 0) {
            void redisSetJson(redisKey, next, REDIS_CACHE_TTL_SECONDS).catch(() => {});
          }
          return next;
        });

  const offset = (page - 1) * limit;

  // Dynamic expansion when user loads deeper pages (20 + Load More unlimited)
  let safetyLoop = 0;
  while (
    offset + limit >= activePool.podcasts.length &&
    !activePool.exhausted &&
    safetyLoop < 3
  ) {
    safetyLoop += 1;
    const basePool = activePool;
    const step = basePool.expansionStep ?? 0;
    const fyydPageToFetch = basePool.fyydPage ?? 1;
    const useDirectFyyd = basePool.fyydHasMore !== false;

    const expanded: SearchPoolCache = await withSingleFlight(
      `pod-search-exp:${redisKey}:${useDirectFyyd ? `fy-${fyydPageToFetch}` : `ex-${step}`}`,
      async () => {
        if (useDirectFyyd) {
          const fyydNext = await searchFyydPodcasts(query, 40, fyydPageToFetch);
          const merged = mergePodcastShowLists([basePool.podcasts, fyydNext.podcasts]);
          const nextPool: SearchPoolCache = {
            podcasts: merged,
            sourcesUsed: Array.from(new Set([...basePool.sourcesUsed, 'fyyd'])),
            fyydPage: fyydPageToFetch + 1,
            fyydHasMore: fyydNext.hasNextPage,
            expansionStep: step,
            exhausted: false,
          };
          void redisSetJson(redisKey, nextPool, REDIS_CACHE_TTL_SECONDS).catch(() => {});
          return nextPool;
        }

        const suffix = EXPANSION_SUFFIXES[step % EXPANSION_SUFFIXES.length];
        const facetedQuery = `${query} ${suffix}`;
        const [piExtra, fyFacet, itFacet] = await Promise.all([
          searchPodcastIndex(facetedQuery, 40),
          searchFyydPodcasts(facetedQuery, 40, 0),
          searchItunesPodcasts(facetedQuery, 50, step % 2 === 0 ? 'US' : 'GB'),
        ]);
        const merged = mergePodcastShowLists([basePool.podcasts, piExtra, fyFacet.podcasts, itFacet]);
        const grew = merged.length > basePool.podcasts.length;
        const nextStep = step + 1;
        const nextPool: SearchPoolCache = {
          podcasts: merged,
          sourcesUsed: Array.from(
            new Set([
              ...basePool.sourcesUsed,
              ...(piExtra.length > 0 ? ['podcastindex'] : []),
              ...(fyFacet.podcasts.length > 0 ? ['fyyd'] : []),
            ])
          ),
          fyydPage: fyydPageToFetch,
          fyydHasMore: false,
          expansionStep: nextStep,
          exhausted: !grew && nextStep >= EXPANSION_SUFFIXES.length,
        };
        void redisSetJson(redisKey, nextPool, REDIS_CACHE_TTL_SECONDS).catch(() => {});
        return nextPool;
      }
    );
    activePool = expanded;
  }

  const pageItems = activePool.podcasts.slice(offset, offset + limit);
  const canExpandMore =
    !activePool.exhausted &&
    (activePool.fyydHasMore !== false || (activePool.expansionStep ?? 0) < EXPANSION_SUFFIXES.length) &&
    pageItems.length > 0;

  return {
    query,
    podcasts: pageItems,
    page,
    limit,
    total: activePool.podcasts.length,
    hasMore: offset + pageItems.length < activePool.podcasts.length || canExpandMore,
    sourcesUsed: activePool.sourcesUsed,
  };
}

// ── CATEGORY CATALOG (12 CATEGORIES, 30+ PODCASTS PER CATEGORY + LOAD MORE) ──
export async function getPodcastCategoryCatalog(opts: {
  key?: PodcastCategoryKey | string;
  page?: number;
  limit?: number;
}): Promise<PodcastCategoryResponse> {
  const catInfo: PodcastCategoryInfo = resolvePodcastCategory(opts.key);
  const page = Math.max(1, Math.floor(opts.page || 1));
  const limit = Math.min(50, Math.max(1, Math.floor(opts.limit || 30)));
  const dateKey = new Date().toISOString().slice(0, 10);
  const redisKey = `anibeats:podcasts:cat:v3:${catInfo.key}:${dateKey}`;

  const memHit = categoryMemCache.get(catInfo.key);
  let pool: PodcastShowSummary[] | null =
    memHit && memHit.expiresAt > Date.now() && memHit.podcasts.length >= 30
      ? memHit.podcasts
      : null;

  if (!pool) {
    const redisHit = await redisGetJson<PodcastShowSummary[]>(redisKey);
    if (Array.isArray(redisHit) && redisHit.length >= 25) {
      pool = redisHit;
      categoryMemCache.set(catInfo.key, {
        expiresAt: Date.now() + PODCAST_HOME_MEMORY_TTL_MS,
        podcasts: pool,
      });
    }
  }

  if (!pool) {
    pool = await withSingleFlight(`pod-cat:${catInfo.key}`, async () => {
      const cfg = CATEGORY_CHART_SOURCES[catInfo.key];

      const [chartIdLists, piResults, fyydLists] = await Promise.all([
        Promise.all(
          cfg.appleCharts.map((c) => fetchItunesGenreChartIds(c.country, c.genreId, c.count))
        ),
        searchPodcastIndex(cfg.piQuery, 45),
        Promise.all(cfg.fyydQueries.map((fq) => searchFyydPodcasts(fq, 35, 0))),
      ]);

      const chartIds = Array.from(new Set(chartIdLists.flat())).slice(0, 40);
      const appleShows = await lookupItunesPodcastsBatch(chartIds);

      const merged = mergePodcastShowLists([
        appleShows,
        piResults,
        ...fyydLists.map((f) => f.podcasts),
      ]).map((p) => ({
        ...p,
        categoryKey: catInfo.key,
        category: p.category && p.category !== 'Podcast' ? p.category : catInfo.label,
      }));

      const withArt = merged.filter((s) => Boolean(s.artworkUrl));
      const noArt = merged.filter((s) => !s.artworkUrl);
      const finalPool = [...withArt, ...noArt];

      if (finalPool.length > 0) {
        categoryMemCache.set(catInfo.key, {
          expiresAt: Date.now() + PODCAST_HOME_MEMORY_TTL_MS,
          podcasts: finalPool,
        });
        if (finalPool.length >= 20) {
          void redisSetJson(redisKey, finalPool, REDIS_CACHE_TTL_SECONDS).catch(() => {});
        }
      }
      return finalPool;
    });
  }

  const offset = (page - 1) * limit;

  // Allow Load More beyond initial category pool by delegating to search expansion
  if (offset + limit > pool.length && page > 1) {
    const extraRes = await searchPodcastsCatalog({
      query: catInfo.query,
      page,
      limit,
    });
    const combined = mergePodcastShowLists([
      pool,
      extraRes.podcasts.map((p) => ({ ...p, categoryKey: catInfo.key })),
    ]);
    if (combined.length > pool.length) {
      pool = combined;
      categoryMemCache.set(catInfo.key, {
        expiresAt: Date.now() + PODCAST_HOME_MEMORY_TTL_MS,
        podcasts: pool,
      });
      void redisSetJson(redisKey, pool, REDIS_CACHE_TTL_SECONDS).catch(() => {});
    }
  }

  const pageItems = pool.slice(offset, offset + limit);
  return {
    category: catInfo,
    podcasts: pageItems,
    page,
    limit,
    total: pool.length,
    hasMore: offset + pageItems.length < pool.length || page < 5,
  };
}

// ── EPISODES VIA RSS FEED (20/PAGE + LOAD MORE) ──────────────────────────────
export async function getPodcastEpisodesPage(opts: {
  podcastId: string;
  feedUrl?: string;
  title?: string;
  author?: string;
  artworkUrl?: string;
  podcastIndexId?: number;
  page?: number;
  limit?: number;
}): Promise<PodcastEpisodesResponse | null> {
  const page = Math.max(1, Math.floor(opts.page || 1));
  const limit = Math.min(40, Math.max(1, Math.floor(opts.limit || 20)));

  let resolvedFeedUrl = isSafePublicPodcastUrl(opts.feedUrl) ? opts.feedUrl : '';
  let podcastMeta: Partial<PodcastShowSummary> = {
    id: opts.podcastId,
    title: opts.title,
    author: opts.author,
    artworkUrl: isSafePublicPodcastUrl(opts.artworkUrl) ? opts.artworkUrl : '',
  };

  if (!resolvedFeedUrl && opts.podcastId.startsWith('it-')) {
    const itunesInfo = await lookupItunesPodcastById(opts.podcastId.slice(3));
    if (itunesInfo) {
      resolvedFeedUrl = itunesInfo.feedUrl;
      podcastMeta = { ...itunesInfo, ...podcastMeta, feedUrl: itunesInfo.feedUrl };
    }
  }

  if (!resolvedFeedUrl && opts.podcastId.startsWith('fy-')) {
    const fyInfo = await lookupFyydPodcastById(opts.podcastId.slice(3));
    if (fyInfo) {
      resolvedFeedUrl = fyInfo.feedUrl;
      podcastMeta = { ...fyInfo, ...podcastMeta, feedUrl: fyInfo.feedUrl };
    }
  }

  if (!resolvedFeedUrl && (opts.podcastId.startsWith('pi-') || opts.podcastIndexId)) {
    const piId = opts.podcastIndexId ? String(opts.podcastIndexId) : opts.podcastId.slice(3);
    const piInfo = await lookupPodcastIndexById(piId);
    if (piInfo) {
      resolvedFeedUrl = piInfo.feedUrl;
      podcastMeta = { ...piInfo, ...podcastMeta, feedUrl: piInfo.feedUrl };
    }
  }

  if (!resolvedFeedUrl) return null;

  const parsed = await fetchAndParsePodcastFeed({
    ...podcastMeta,
    id: opts.podcastId,
    feedUrl: resolvedFeedUrl,
  });
  if (!parsed) return null;

  const offset = (page - 1) * limit;
  const pageEpisodes = parsed.episodes.slice(offset, offset + limit);
  return {
    podcast: parsed.podcast,
    episodes: pageEpisodes,
    page,
    limit,
    total: parsed.episodes.length,
    hasMore: offset + pageEpisodes.length < parsed.episodes.length,
  };
}

// ── VALIDATED PODCAST EPISODE AUDIO RESOLVER (/api/podcasts/play) ─────────────
export interface ResolvedPodcastPlayPayload {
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

function normalizeMatchText(raw: string): string {
  return raw.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
}

function isRejectedContentType(ct: string): boolean {
  const lower = ct.toLowerCase();
  return (
    lower.includes('text/html') ||
    lower.includes('application/xhtml') ||
    lower.includes('text/xml') ||
    lower.includes('application/xml') ||
    lower.includes('application/json') ||
    lower.includes('text/plain')
  );
}

async function validatePodcastAudioUrl(
  candidateUrl: string,
  timeoutMs = 10000
): Promise<{ valid: boolean; resolvedUrl: string; contentType: string }> {
  if (!isSafePublicPodcastUrl(candidateUrl) || isLikelyWebpageUrl(candidateUrl)) {
    return { valid: false, resolvedUrl: '', contentType: '' };
  }

  const checkResponseAudio = (resUrl: string, ct: string, okStatus: boolean): boolean => {
    if (!okStatus || !isSafePublicPodcastUrl(resUrl) || isLikelyWebpageUrl(resUrl)) return false;
    if (ct && isRejectedContentType(ct)) return false;
    const isAudioCt =
      ct.startsWith('audio/') ||
      ct === 'application/octet-stream' ||
      ct === 'binary/octet-stream' ||
      ct === 'video/mp4';
    return isAudioCt || hasExplicitAudioExtension(resUrl) || hasExplicitAudioExtension(candidateUrl);
  };

  try {
    const headRes = await fetch(candidateUrl, {
      method: 'HEAD',
      headers: { 'User-Agent': PODCAST_USER_AGENT },
      redirect: 'follow',
      signal: AbortSignal.timeout(timeoutMs),
    });
    const headUrl = headRes.url || candidateUrl;
    const headCt = (headRes.headers.get('content-type') || '').split(';')[0].trim().toLowerCase();

    if (headCt && isRejectedContentType(headCt)) {
      return { valid: false, resolvedUrl: '', contentType: headCt };
    }
    if (checkResponseAudio(headUrl, headCt, headRes.ok)) {
      return { valid: true, resolvedUrl: headUrl, contentType: headCt || 'audio/mpeg' };
    }
  } catch {
    // Fall through to lightweight Range GET verification
  }

  try {
    const getRes = await fetch(candidateUrl, {
      method: 'GET',
      headers: {
        'User-Agent': PODCAST_USER_AGENT,
        Range: 'bytes=0-127',
      },
      redirect: 'follow',
      signal: AbortSignal.timeout(timeoutMs),
    });
    const finalUrl = getRes.url || candidateUrl;
    const getCt = (getRes.headers.get('content-type') || '').split(';')[0].trim().toLowerCase();

    let startsWithHtml = false;
    if (getRes.body) {
      const reader = getRes.body.getReader();
      try {
        const chunk = await reader.read();
        if (chunk.value && chunk.value.length > 0) {
          const headText = Buffer.from(chunk.value.slice(0, 64))
            .toString('utf8')
            .trimStart()
            .toLowerCase();
          if (
            headText.startsWith('<!doctype') ||
            headText.startsWith('<html') ||
            headText.startsWith('<head') ||
            headText.startsWith('<?xml')
          ) {
            startsWithHtml = true;
          }
        }
      } catch {
        // ignore read error
      } finally {
        void reader.cancel().catch(() => {});
      }
    }

    if (startsWithHtml || (getCt && isRejectedContentType(getCt))) {
      return { valid: false, resolvedUrl: '', contentType: getCt };
    }

    const statusOk = getRes.ok || getRes.status === 206;
    if (checkResponseAudio(finalUrl, getCt, statusOk)) {
      return { valid: true, resolvedUrl: finalUrl, contentType: getCt || 'audio/mpeg' };
    }
  } catch {
    return { valid: false, resolvedUrl: '', contentType: '' };
  }

  return { valid: false, resolvedUrl: '', contentType: '' };
}

interface PodcastIndexEpisodeRaw {
  id?: number;
  title?: string;
  guid?: string;
  enclosureUrl?: string;
  enclosureType?: string;
  duration?: number;
}

async function fetchPodcastIndexEpisodeAudio(opts: {
  podcastIndexId?: number;
  podcastId: string;
  episodeId: string;
  episodeTitle?: string;
}): Promise<{ url: string; durationSec: number } | null> {
  const headers = getPodcastIndexHeaders();
  if (!headers) return null;

  const piFeedId = opts.podcastIndexId
    ? String(opts.podcastIndexId)
    : opts.podcastId.startsWith('pi-')
      ? opts.podcastId.slice(3)
      : '';
  if (!/^\d{1,16}$/.test(piFeedId)) return null;

  try {
    const res = await fetch(
      `https://api.podcastindex.org/api/1.0/episodes/byfeedid?id=${encodeURIComponent(piFeedId)}&max=100`,
      {
        headers,
        signal: AbortSignal.timeout(10000),
      }
    );
    if (!res.ok) return null;
    const json = (await res.json()) as { items?: PodcastIndexEpisodeRaw[] };
    const items = json.items || [];
    const normTarget = normalizeMatchText(opts.episodeTitle || '');

    const matched =
      items.find((it) => {
        if (opts.episodeId && it.guid && opts.episodeId.includes(it.guid)) return true;
        if (normTarget && it.title && normalizeMatchText(it.title) === normTarget) return true;
        return false;
      }) ||
      (normTarget
        ? items.find(
            (it) =>
              it.title &&
              (normalizeMatchText(it.title).includes(normTarget) ||
                normTarget.includes(normalizeMatchText(it.title)))
          )
        : undefined);

    if (matched?.enclosureUrl && isSafePublicPodcastUrl(matched.enclosureUrl)) {
      return {
        url: matched.enclosureUrl.trim(),
        durationSec: Math.max(0, Math.floor(Number(matched.duration) || 0)),
      };
    }
  } catch {
    return null;
  }
  return null;
}

interface ItunesEpisodeRaw {
  wrapperType?: string;
  trackName?: string;
  episodeUrl?: string;
  previewUrl?: string;
  trackTimeMillis?: number;
}

async function lookupItunesEpisodeAudio(opts: {
  podcastId: string;
  podcastTitle?: string;
  episodeTitle?: string;
}): Promise<{ url: string; durationSec: number } | null> {
  try {
    let collectionId = opts.podcastId.startsWith('it-') ? opts.podcastId.slice(3) : '';
    if (!/^\d{4,16}$/.test(collectionId) && opts.podcastTitle) {
      const found = await searchItunesPodcasts(opts.podcastTitle, 5, 'US');
      if (found[0]?.collectionId) {
        collectionId = String(found[0].collectionId);
      }
    }
    if (!/^\d{4,16}$/.test(collectionId)) return null;

    const res = await fetch(
      `https://itunes.apple.com/lookup?id=${encodeURIComponent(collectionId)}&entity=podcastEpisode&limit=100`,
      {
        headers: { Accept: 'application/json' },
        signal: AbortSignal.timeout(10000),
      }
    );
    if (!res.ok) return null;
    const json = (await res.json()) as { results?: ItunesEpisodeRaw[] };
    const episodes = (json.results || []).filter(
      (r) => r.wrapperType === 'podcastEpisode' && (r.episodeUrl || r.previewUrl)
    );
    if (episodes.length === 0) return null;

    const normTarget = normalizeMatchText(opts.episodeTitle || '');
    const matched =
      (normTarget
        ? episodes.find((e) => e.trackName && normalizeMatchText(e.trackName) === normTarget)
        : undefined) ||
      (normTarget
        ? episodes.find(
            (e) =>
              e.trackName &&
              (normalizeMatchText(e.trackName).includes(normTarget) ||
                normTarget.includes(normalizeMatchText(e.trackName)))
          )
        : undefined);

    const bestUrl = String(matched?.episodeUrl || matched?.previewUrl || '').trim();
    if (!isSafePublicPodcastUrl(bestUrl)) return null;
    return {
      url: bestUrl,
      durationSec: matched?.trackTimeMillis
        ? Math.floor(matched.trackTimeMillis / 1000)
        : 0,
    };
  } catch {
    return null;
  }
}

export async function resolvePodcastEpisodePlayUrl(opts: {
  episodeId: string;
  podcastId: string;
  feedUrl?: string;
  candidateAudioUrl?: string;
  episodeTitle?: string;
  podcastTitle?: string;
  podcastIndexId?: number;
  forceRefresh?: boolean;
}): Promise<ResolvedPodcastPlayPayload | null> {
  const epId = String(opts.episodeId ?? '').trim();
  const podId = String(opts.podcastId ?? '').trim();
  if (!epId && !opts.candidateAudioUrl && !opts.feedUrl) return null;

  const cacheKey = `anibeats:podcasts:play:v1:${crypto
    .createHash('sha1')
    .update(`${podId}|${epId}|${opts.feedUrl || ''}|${opts.episodeTitle || ''}`)
    .digest('hex')}`;

  if (!opts.forceRefresh) {
    const cached = await redisGetJson<ResolvedPodcastPlayPayload>(cacheKey);
    if (
      cached &&
      cached.ok &&
      isSafePublicPodcastUrl(cached.audioUrl) &&
      !isLikelyWebpageUrl(cached.audioUrl)
    ) {
      return { ...cached, cached: true };
    }
  }

  return withSingleFlight(`pod-play:${cacheKey}`, async () => {
    const buildPayload = (
      validAudioUrl: string,
      source: 'podcastindex' | 'rss' | 'itunes',
      durationSec: number,
      contentType?: string
    ): ResolvedPodcastPlayPayload => {
      const payload: ResolvedPodcastPlayPayload = {
        ok: true,
        episodeId: epId || 'ep-direct',
        podcastId: podId || 'pod-rss',
        audioUrl: validAudioUrl,
        lightStreamUrl: `/api/podcasts/stream?u=${encodeURIComponent(validAudioUrl)}&q=96`,
        highStreamUrl: `/api/podcasts/stream?u=${encodeURIComponent(validAudioUrl)}&q=high&seek=1`,
        source,
        sourceLabel: 'Playing via RSS',
        durationSec,
        contentType,
        cached: false,
      };
      // Strictly never cache empty or HTML URLs
      if (isSafePublicPodcastUrl(validAudioUrl) && !isLikelyWebpageUrl(validAudioUrl)) {
        void redisSetJson(cacheKey, payload, REDIS_CACHE_TTL_SECONDS).catch(() => {});
      }
      return payload;
    };

    // 1. Podcast Index enclosure URL first (fastest, already parsed)
    const piEp = await fetchPodcastIndexEpisodeAudio({
      podcastIndexId: opts.podcastIndexId,
      podcastId: podId,
      episodeId: epId,
      episodeTitle: opts.episodeTitle,
    });
    if (piEp) {
      const check = await validatePodcastAudioUrl(piEp.url, 10000);
      if (check.valid) {
        return buildPayload(check.resolvedUrl, 'podcastindex', piEp.durationSec, check.contentType);
      }
    }

    // 2. RSS feed parsed cleanly via rss-parser -> validate enclosure.url
    const rssPage = await getPodcastEpisodesPage({
      podcastId: podId || 'custom-rss',
      feedUrl: opts.feedUrl,
      title: opts.podcastTitle,
      podcastIndexId: opts.podcastIndexId,
      page: 1,
      limit: 40,
    });

    const rssCandidates: Array<{ url: string; durationSec: number }> = [];
    if (rssPage && rssPage.episodes.length > 0) {
      const normTitle = normalizeMatchText(opts.episodeTitle || '');
      const matchedRss =
        rssPage.episodes.find((e) => e.id === epId) ||
        (normTitle
          ? rssPage.episodes.find((e) => normalizeMatchText(e.title) === normTitle)
          : undefined) ||
        (normTitle
          ? rssPage.episodes.find(
              (e) =>
                normalizeMatchText(e.title).includes(normTitle) ||
                normTitle.includes(normalizeMatchText(e.title))
            )
          : undefined);
      if (matchedRss?.audioUrl) {
        rssCandidates.push({
          url: matchedRss.audioUrl,
          durationSec: matchedRss.durationSec || 0,
        });
      }
    }
    if (opts.candidateAudioUrl && isSafePublicPodcastUrl(opts.candidateAudioUrl)) {
      if (!rssCandidates.some((c) => c.url === opts.candidateAudioUrl)) {
        rssCandidates.push({ url: opts.candidateAudioUrl, durationSec: 0 });
      }
    }

    for (const candidate of rssCandidates) {
      const check = await validatePodcastAudioUrl(candidate.url, 10000);
      if (check.valid) {
        return buildPayload(check.resolvedUrl, 'rss', candidate.durationSec, check.contentType);
      }
    }

    // 3. iTunes podcastEpisode audio lookup fallback
    const itunesEp = await lookupItunesEpisodeAudio({
      podcastId: podId,
      podcastTitle: opts.podcastTitle || rssPage?.podcast?.title,
      episodeTitle: opts.episodeTitle,
    });
    if (itunesEp) {
      const check = await validatePodcastAudioUrl(itunesEp.url, 10000);
      if (check.valid) {
        return buildPayload(check.resolvedUrl, 'itunes', itunesEp.durationSec, check.contentType);
      }
    }

    return null;
  });
}

// ── EXTERNAL CHAPTERS & TRANSCRIPT LOADER (PODVERSE + CASTOPOD IDEA) ─────────
function parseSrtOrVttCues(rawText: string): PodcastTranscriptCue[] {
  const clean = rawText.replace(/\r/g, '').trim();
  const blocks = clean.split(/\n{2,}/);
  const cues: PodcastTranscriptCue[] = [];

  for (const blk of blocks) {
    const lines = blk.split('\n').map((l) => l.trim()).filter(Boolean);
    if (lines.length === 0) continue;
    const timeLineIdx = lines.findIndex((l) => l.includes('-->'));
    if (timeLineIdx < 0) continue;
    const [startRaw, endRaw] = lines[timeLineIdx].split('-->').map((s) => s.trim());
    const parseTs = (ts: string) => {
      const noMs = ts.split(/[.,]/)[0].trim();
      return parseDurationToSeconds(noMs);
    };
    const startSec = parseTs(startRaw);
    const endSec = parseTs(endRaw);
    const bodyText = stripHtmlCleanly(lines.slice(timeLineIdx + 1).join(' '), 500);
    if (!bodyText) continue;
    cues.push({ startSec, endSec, text: bodyText });
    if (cues.length >= 400) break;
  }
  return cues;
}

export async function getPodcastChaptersAndTranscript(opts: {
  episodeId: string;
  chaptersUrl?: string;
  transcriptUrl?: string;
}): Promise<PodcastChaptersTranscriptResponse> {
  const key = `anibeats:podcasts:ct:v1:${crypto
    .createHash('sha1')
    .update(`${opts.episodeId}|${opts.chaptersUrl || ''}|${opts.transcriptUrl || ''}`)
    .digest('hex')}`;

  const cached = await redisGetJson<PodcastChaptersTranscriptResponse>(key);
  if (cached) return cached;

  const chapters: PodcastChapter[] = [];
  const transcript: PodcastTranscriptCue[] = [];

  await Promise.allSettled([
    (async () => {
      if (!isSafePublicPodcastUrl(opts.chaptersUrl)) return;
      const res = await fetch(opts.chaptersUrl, {
        headers: { 'User-Agent': PODCAST_USER_AGENT, Accept: 'application/json' },
        signal: AbortSignal.timeout(4000),
      });
      if (!res.ok) return;
      const json = (await res.json()) as {
        chapters?: Array<{
          title?: unknown;
          startTime?: unknown;
          endTime?: unknown;
          img?: unknown;
          url?: unknown;
        }>;
      };
      for (const ch of json.chapters || []) {
        const title = stripHtmlCleanly(ch.title, 120);
        const startTimeSec = Math.max(0, Math.floor(Number(ch.startTime ?? 0) || 0));
        if (!title) continue;
        chapters.push({
          title,
          startTimeSec,
          endTimeSec:
            typeof ch.endTime === 'number' && ch.endTime > startTimeSec
              ? Math.floor(ch.endTime)
              : undefined,
          img: isSafePublicPodcastUrl(ch.img) ? ch.img : undefined,
          url: isSafePublicPodcastUrl(ch.url) ? ch.url : undefined,
        });
      }
      chapters.sort((a, b) => a.startTimeSec - b.startTimeSec);
    })(),
    (async () => {
      if (!isSafePublicPodcastUrl(opts.transcriptUrl)) return;
      const res = await fetch(opts.transcriptUrl, {
        headers: { 'User-Agent': PODCAST_USER_AGENT },
        signal: AbortSignal.timeout(4500),
      });
      if (!res.ok) return;
      const ct = (res.headers.get('content-type') || '').toLowerCase();
      const raw = await res.text();
      if (ct.includes('json') || raw.trim().startsWith('{') || raw.trim().startsWith('[')) {
        try {
          const parsed = JSON.parse(raw) as {
            segments?: Array<{ startTime?: number; endTime?: number; body?: string; speaker?: string }>;
          };
          for (const seg of (parsed.segments || []).slice(0, 400)) {
            const text = stripHtmlCleanly(seg.body, 500);
            if (!text) continue;
            transcript.push({
              startSec: Math.max(0, Math.floor(Number(seg.startTime ?? 0) || 0)),
              endSec:
                typeof seg.endTime === 'number' ? Math.floor(seg.endTime) : undefined,
              text,
              speaker: seg.speaker ? stripHtmlCleanly(seg.speaker, 50) : undefined,
            });
          }
          return;
        } catch {
          // fall through to VTT/SRT/text parser
        }
      }
      const parsedCues = parseSrtOrVttCues(raw);
      if (parsedCues.length > 0) {
        transcript.push(...parsedCues);
      } else {
        // Plain text paragraphs
        const lines = stripHtmlCleanly(raw, 12000)
          .split(/(?<=[.!?])\s+/)
          .filter((l) => l.trim().length > 4)
          .slice(0, 120);
        lines.forEach((line, idx) => {
          transcript.push({ startSec: idx * 12, text: line.trim() });
        });
      }
    })(),
  ]);

  const result: PodcastChaptersTranscriptResponse = {
    chapters,
    transcript,
    hasChapters: chapters.length > 0,
    hasTranscript: transcript.length > 0,
  };
  void redisSetJson(key, result, REDIS_CACHE_TTL_SECONDS).catch(() => {});
  return result;
}

// ── RSS AUDIO STREAMING PROXY (NEVER HOSTS MP3s, 96KBPS LIGHT FIRST) ─────────
async function proxyPodcastAudioWithRange(
  req: Request,
  res: Response,
  upstreamUrl: string
): Promise<boolean> {
  if (!isSafePublicPodcastUrl(upstreamUrl)) return false;

  const rangeHeader =
    typeof req.headers.range === 'string' && /^bytes=\d*-\d*$/.test(req.headers.range.trim())
      ? req.headers.range.trim()
      : undefined;

  const upstream = await fetch(upstreamUrl, {
    headers: {
      'User-Agent': PODCAST_USER_AGENT,
      ...(rangeHeader ? { Range: rangeHeader } : {}),
    },
    redirect: 'follow',
    signal: AbortSignal.timeout(15000),
  });
  if (!upstream.ok || !upstream.body) return false;
  if (upstream.url && !isSafePublicPodcastUrl(upstream.url)) return false;

  const rawCt = (upstream.headers.get('content-type') || 'audio/mpeg').toLowerCase();
  if (isRejectedContentType(rawCt)) return false;
  const safeCt =
    rawCt.startsWith('audio/') || rawCt === 'application/octet-stream' || rawCt === 'video/mp4'
      ? rawCt.split(';')[0]
      : 'audio/mpeg';

  res.status(upstream.status === 206 ? 206 : 200);
  res.setHeader('Content-Type', safeCt);
  res.setHeader('Accept-Ranges', 'bytes');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Cache-Control', 'public, max-age=600');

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

async function streamLight96kPodcastPipe(
  res: Response,
  upstreamUrl: string
): Promise<boolean> {
  if (!isSafePublicPodcastUrl(upstreamUrl) || isLikelyWebpageUrl(upstreamUrl)) return false;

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
    }, 4200);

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
        res.setHeader('Cache-Control', 'no-store');
      }
      res.write(chunk);
    });

    proc.stdout.on('end', () => {
      clearTimeout(firstByteTimer);
      if (headersWritten) res.end();
      if (!settled) {
        settled = true;
        resolve(headersWritten);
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

export async function handlePodcastAudioStreamRequest(req: Request, res: Response): Promise<void> {
  const rawUrl = String(req.query.u ?? '').trim();
  const qRaw = String(req.query.q ?? 'light').trim().toLowerCase();
  const isStrict96 = qRaw === '96' || qRaw === 'light';
  const rangeHeader = typeof req.headers.range === 'string' ? req.headers.range.trim() : '';
  const isInitialStartRequest = !rangeHeader || /^bytes=0-\s*$/.test(rangeHeader);

  if (!isSafePublicPodcastUrl(rawUrl)) {
    res.status(400).json({ error: 'Invalid or blocked podcast audio URL.' });
    return;
  }

  try {
    // Use 96kbps light live stream for initial start (when not seeking via Range)
    if (isStrict96 && isInitialStartRequest && req.query.seek !== '1') {
      const piped = await streamLight96kPodcastPipe(res, rawUrl);
      if (piped) return;
      if (res.headersSent) return;
    }

    const ok = await proxyPodcastAudioWithRange(req, res, rawUrl);
    if (!ok && !res.headersSent) {
      res.status(502).json({ error: 'Podcast RSS audio stream unavailable.' });
    }
  } catch {
    if (!res.headersSent) {
      res.status(502).json({ error: 'Podcast audio proxy failed.' });
    }
  }
}
