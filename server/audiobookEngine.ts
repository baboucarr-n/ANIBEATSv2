import {
  AUDIOBOOK_ALL_LANGUAGES,
  AUDIOBOOK_CATEGORIES,
  AUDIOBOOK_SPEEDS,
  AUDIOBOOK_TOP_LANGUAGES,
  type AudiobookBookmark,
  type AudiobookCategoryKey,
  type AudiobookChapter,
  type AudiobookDetail,
  type AudiobookHomeResponse,
  type AudiobookLanguageOption,
  type AudiobookLearnChapterText,
  type AudiobookLearnTextResponse,
  type AudiobookPageResponse,
  type AudiobookProgressItem,
  type AudiobookSpeed,
  type AudiobookSummary,
  type AudiobookUserSyncPayload,
  type AudiobookWordTranslationResponse,
  type BestsellerSummaryProgress,
  type WantToReadItem,
} from '../src/types/audiobooks.ts';
import {
  REDIS_CACHE_TTL_SECONDS,
  redisGetJson,
  redisSetJson,
  withSingleFlight,
} from './redisCache.ts';
import { getTrendingBestsellers, searchBestsellers } from './bestsellersEngine.ts';

const LIBRIVOX_BASE = 'https://librivox.org/api/feed/audiobooks';
const ARCHIVE_ADV_SEARCH = 'https://archive.org/advancedsearch.php';
const GUTENDEX_BASE = 'https://gutendex.com/books/';
const GUTENBERG_OPDS_SEARCH = 'https://www.gutenberg.org/ebooks/search.opds/';
const OPEN_LIBRARY_SEARCH = 'https://openlibrary.org/search.json';

const CACHE_PREFIX_HOME = 'anibeats:ab:home:v4:';
const CACHE_PREFIX_CAT = 'anibeats:ab:cat:v3:';
const CACHE_PREFIX_SEARCH = 'anibeats:ab:search:v3:';
const CACHE_PREFIX_BOOK = 'anibeats:ab:book:v2:';
const CACHE_PREFIX_COVER = 'anibeats:ab:olcover:v1:';
const CACHE_PREFIX_LANG_COUNTS = 'anibeats:ab:langcounts:v1';
const CACHE_PREFIX_GAMBIA_ROWS = 'anibeats:ab:gambiarows:v1';
const CACHE_PREFIX_LEARN_TEXT = 'anibeats:ab:learntext:v1:';
const CACHE_PREFIX_WORD_TR = 'anibeats:ab:wordtr:v1:';

const VALID_CATEGORY_SET = new Set<string>(AUDIOBOOK_CATEGORIES.map((c) => c.key));
const LANGUAGE_BY_LOWER = new Map<string, AudiobookLanguageOption>(
  AUDIOBOOK_ALL_LANGUAGES.map((l) => [l.name.toLowerCase(), l])
);

const ALLOWED_ARCHIVE_HOSTS = new Set([
  'archive.org',
  'www.archive.org',
  'librivox.org',
  'www.librivox.org',
]);

// Curated 20 modern bestsellers + Google Books / Open Library / official preview enrichment
// are provided by server/bestsellersEngine.ts (cached 24h in REDIS_URL).

interface LibriVoxRawAuthor {
  id?: string;
  first_name?: string;
  last_name?: string;
}

interface LibriVoxRawGenre {
  id?: string;
  name?: string;
}

interface LibriVoxRawSection {
  id?: string;
  section_number?: string | number;
  title?: string;
  listen_url?: string;
  playtime?: string | number;
  readers?: Array<{ display_name?: string }>;
}

interface LibriVoxRawBook {
  id?: string | number;
  title?: string;
  description?: string;
  url_text_source?: string;
  language?: string;
  num_sections?: string | number;
  url_rss?: string;
  url_librivox?: string;
  url_iarchive?: string;
  totaltime?: string;
  totaltimesecs?: string | number;
  authors?: LibriVoxRawAuthor[];
  genres?: LibriVoxRawGenre[];
  sections?: LibriVoxRawSection[];
}

export function isValidAudiobookCategory(raw: unknown): raw is AudiobookCategoryKey {
  return typeof raw === 'string' && VALID_CATEGORY_SET.has(raw);
}

export function isValidAudiobookId(raw: unknown): raw is string {
  if (typeof raw !== 'string') return false;
  const trimmed = raw.trim();
  if (/^[0-9]{1,10}$/.test(trimmed)) return true;
  if (/^ia:[a-zA-Z0-9._-]{3,120}$/.test(trimmed) && !trimmed.includes('..')) return true;
  return false;
}

export function normalizeAudiobookLanguage(raw?: unknown): string {
  const clean = String(raw ?? '').trim();
  if (!clean) return 'English';
  if (clean.toLowerCase() === 'all') return 'All';
  const exact = LANGUAGE_BY_LOWER.get(clean.toLowerCase());
  if (exact) return exact.name;
  // Match by ISO2 or archive code
  for (const opt of AUDIOBOOK_ALL_LANGUAGES) {
    if (
      opt.iso2.toLowerCase() === clean.toLowerCase() ||
      opt.archiveCodes.some((c) => c.toLowerCase() === clean.toLowerCase())
    ) {
      return opt.name;
    }
  }
  return 'English';
}

function getLanguageOption(langName: string): AudiobookLanguageOption | null {
  return LANGUAGE_BY_LOWER.get(langName.toLowerCase()) ?? null;
}

function getLanguageIso2(langName: string): string {
  return getLanguageOption(langName)?.iso2 ?? 'en';
}

function buildArchiveLanguageClause(langName: string): string {
  if (!langName || langName === 'All') return '';
  const opt = getLanguageOption(langName);
  const codes = opt?.archiveCodes?.length ? opt.archiveCodes : [langName];
  const parts = codes.map((c) =>
    /\s/.test(c) ? `language:"${c.replace(/"/g, '')}"` : `language:${c.replace(/[^a-zA-Z0-9_-]/g, '')}`
  );
  return `(${parts.join(' OR ')})`;
}

function parseRuntimeToSec(raw?: string | number): number {
  if (typeof raw === 'number' && Number.isFinite(raw)) return Math.max(0, Math.floor(raw));
  const str = String(raw ?? '').trim();
  if (!str) return 0;
  const parts = str.split(':').map((p) => Number(p));
  if (parts.some((n) => !Number.isFinite(n))) {
    const asNum = Number(str);
    return Number.isFinite(asNum) ? Math.max(0, Math.floor(asNum)) : 0;
  }
  if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + Math.floor(parts[2]);
  if (parts.length === 2) return parts[0] * 60 + Math.floor(parts[1]);
  return Math.max(0, Math.floor(parts[0] || 0));
}

function sanitizeArchiveQueryToken(raw: string): string {
  return raw
    .replace(/["\\(){}[\]^~*?:!+\-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 80);
}

/**
 * Strictly validate an outbound audiobook audio URL against Internet Archive / LibriVox
 * to block SSRF and prevent proxying arbitrary or copyrighted hosts.
 */
export function isAllowedAudiobookStreamUrl(rawUrl: string): URL | null {
  try {
    const parsed = new URL(rawUrl.trim());
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return null;
    const host = parsed.hostname.toLowerCase();
    // Block loopback, private IP literals, and metadata hosts
    if (
      host === 'localhost' ||
      host.startsWith('127.') ||
      host.startsWith('10.') ||
      host.startsWith('192.168.') ||
      host.startsWith('169.254.') ||
      /^172\.(1[6-9]|2\d|3[0-1])\./.test(host) ||
      host === '::1' ||
      host.includes(':')
    ) {
      return null;
    }
    const isAllowedHost =
      ALLOWED_ARCHIVE_HOSTS.has(host) ||
      host.endsWith('.archive.org') ||
      host.endsWith('.us.archive.org') ||
      host.endsWith('.librivox.org');
    if (!isAllowedHost) return null;
    if (!/\.(mp3|m4b|ogg)(\?.*)?$/i.test(parsed.pathname)) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function stripHtmlToCleanText(raw: unknown, maxLen = 650): string {
  const str = String(raw ?? '')
    .replace(/<br\s*\/?>/gi, ' ')
    .replace(/<\/p>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/\s+/g, ' ')
    .trim();
  if (str.length <= maxLen) return str;
  return `${str.slice(0, maxLen - 1).trim()}…`;
}

export function formatAudiobookDuration(totalSec: number): string {
  const safe = Math.max(0, Math.floor(Number(totalSec) || 0));
  const h = Math.floor(safe / 3600);
  const m = Math.floor((safe % 3600) / 60);
  const s = safe % 60;
  if (h > 0) {
    return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }
  return `${m}:${String(s).padStart(2, '0')}`;
}

function extractArchiveIdentifier(urlIarchive?: string): string | undefined {
  if (!urlIarchive) return undefined;
  const m = String(urlIarchive).match(/archive\.org\/(?:details|download)\/([^/?#]+)/i);
  if (!m?.[1]) return undefined;
  const clean = m[1].replace(/[^a-zA-Z0-9._-]/g, '');
  return clean || undefined;
}

function buildAuthorString(authors?: LibriVoxRawAuthor[]): string {
  if (!Array.isArray(authors) || authors.length === 0) return 'Classic Author';
  const names = authors
    .map((a) => `${String(a?.first_name ?? '').trim()} ${String(a?.last_name ?? '').trim()}`.trim())
    .filter(Boolean);
  return names.length > 0 ? names.slice(0, 2).join(', ') : 'Classic Author';
}

function sanitizeSafeHttpsUrl(raw?: string): string | undefined {
  if (!raw) return undefined;
  try {
    const u = new URL(String(raw).trim());
    if (u.protocol !== 'https:' && u.protocol !== 'http:') return undefined;
    u.protocol = 'https:';
    return u.toString();
  } catch {
    return undefined;
  }
}

function deriveLightAndHighMp3Urls(listenUrl: string): { light: string; high: string } {
  const safe = sanitizeSafeHttpsUrl(listenUrl) ?? '';
  if (!safe) return { light: '', high: '' };

  // Archive.org LibriVox files follow predictable *_64kb.mp3 (light) and *_128kb.mp3 (high) naming
  if (/_128kb\.mp3$/i.test(safe)) {
    return {
      light: safe.replace(/_128kb\.mp3$/i, '_64kb.mp3'),
      high: safe,
    };
  }
  if (/_64kb\.mp3$/i.test(safe)) {
    return {
      light: safe,
      high: safe.replace(/_64kb\.mp3$/i, '_128kb.mp3'),
    };
  }
  return { light: safe, high: safe };
}

function mapRawLibriVoxBook(
  raw: LibriVoxRawBook,
  categoryKey?: AudiobookCategoryKey
): AudiobookSummary | null {
  const id = String(raw?.id ?? '').trim();
  const title = stripHtmlToCleanText(raw?.title, 140);
  if (!id || !title) return null;

  const author = buildAuthorString(raw.authors);
  const archiveId = extractArchiveIdentifier(raw.url_iarchive);
  // Internet Archive services/img serves fast, authentic book covers for LibriVox items
  const coverUrl = archiveId ? `https://archive.org/services/img/${encodeURIComponent(archiveId)}` : '';
  const totalSec = Math.max(0, Number(raw.totaltimesecs ?? 0) || 0);
  const numSections = Math.max(1, Number(raw.num_sections ?? 0) || (Array.isArray(raw.sections) ? raw.sections.length : 1));
  const genres = Array.isArray(raw.genres)
    ? raw.genres.map((g) => String(g?.name ?? '').trim()).filter(Boolean).slice(0, 4)
    : [];

  return {
    id,
    librivoxId: id,
    title,
    author,
    description: stripHtmlToCleanText(raw.description, 420),
    coverUrl,
    language: String(raw.language ?? 'English').trim() || 'English',
    totalTimeSec: totalSec,
    totalTimeFormatted: raw.totaltime && String(raw.totaltime).trim() ? String(raw.totaltime).trim() : formatAudiobookDuration(totalSec),
    numSections,
    genres,
    categoryKey,
    archiveIdentifier: archiveId,
    librivoxUrl: sanitizeSafeHttpsUrl(raw.url_librivox) || `https://librivox.org/search?q=${encodeURIComponent(title)}`,
    gutenbergUrl: sanitizeSafeHttpsUrl(raw.url_text_source),
    isPublicDomain: true,
    downloadAllowed: true,
    sourceLabel: 'LibriVox · Public Domain',
  };
}

async function fetchLibriVoxApi(
  params: Record<string, string | number>,
  timeoutMs = 5500
): Promise<LibriVoxRawBook[]> {
  try {
    const url = new URL(LIBRIVOX_BASE);
    url.searchParams.set('format', 'json');
    for (const [k, v] of Object.entries(params)) {
      url.searchParams.set(k, String(v));
    }
    const res = await fetch(url.toString(), {
      headers: {
        Accept: 'application/json',
        'User-Agent': 'ANIBEATS-Audiobooks/1.0 (+https://librivox.org)',
      },
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!res.ok) return [];
    const data = (await res.json()) as { books?: LibriVoxRawBook[] };
    return Array.isArray(data.books) ? data.books : [];
  } catch {
    return [];
  }
}

/**
 * Enrich missing cover / author / metadata via Open Library API (cached 24h in Redis).
 */
async function fetchOpenLibraryMeta(
  title: string,
  author: string
): Promise<{ coverUrl?: string; openLibraryKey?: string; description?: string }> {
  const keyHash = `${title.toLowerCase().slice(0, 60)}|${author.toLowerCase().slice(0, 40)}`;
  const cacheKey = `${CACHE_PREFIX_COVER}${Buffer.from(keyHash).toString('base64url').slice(0, 48)}`;
  const cached = await redisGetJson<{ coverUrl?: string; openLibraryKey?: string; description?: string }>(cacheKey);
  if (cached) return cached;

  try {
    const url = new URL(OPEN_LIBRARY_SEARCH);
    url.searchParams.set('title', title.slice(0, 80));
    if (author && author !== 'Classic Author') {
      url.searchParams.set('author', author.split(',')[0].trim().slice(0, 50));
    }
    url.searchParams.set('limit', '1');
    url.searchParams.set('fields', 'key,cover_i,first_sentence,subject');

    const res = await fetch(url.toString(), {
      headers: { Accept: 'application/json' },
      signal: AbortSignal.timeout(2600),
    });
    if (!res.ok) return {};
    const json = (await res.json()) as {
      docs?: Array<{ key?: string; cover_i?: number; first_sentence?: string[] | string }>;
    };
    const doc = json.docs?.[0];
    if (!doc) return {};

    const coverUrl =
      typeof doc.cover_i === 'number' && doc.cover_i > 0
        ? `https://covers.openlibrary.org/b/id/${doc.cover_i}-M.jpg`
        : undefined;
    const firstSentence = Array.isArray(doc.first_sentence)
      ? doc.first_sentence[0]
      : typeof doc.first_sentence === 'string'
      ? doc.first_sentence
      : undefined;

    const result = {
      coverUrl,
      openLibraryKey: typeof doc.key === 'string' ? doc.key : undefined,
      description: firstSentence ? stripHtmlToCleanText(firstSentence, 360) : undefined,
    };
    void redisSetJson(cacheKey, result, REDIS_CACHE_TTL_SECONDS).catch(() => {});
    return result;
  } catch {
    return {};
  }
}

/**
 * Enrich missing book description + full text link via Project Gutenberg (Gutendex API).
 */
async function fetchGutendexMeta(
  title: string,
  author: string
): Promise<{ description?: string; textUrl?: string }> {
  try {
    const q = `${title} ${author !== 'Classic Author' ? author.split(',')[0] : ''}`.trim().slice(0, 80);
    const url = new URL(GUTENDEX_BASE);
    url.searchParams.set('search', q);

    const res = await fetch(url.toString(), {
      headers: { Accept: 'application/json' },
      signal: AbortSignal.timeout(2600),
    });
    if (!res.ok) return {};
    const json = (await res.json()) as {
      results?: Array<{
        id?: number;
        title?: string;
        summaries?: string[];
        subjects?: string[];
        formats?: Record<string, string>;
      }>;
    };
    const match = json.results?.[0];
    if (!match) return {};

    const summary = Array.isArray(match.summaries) && match.summaries[0]
      ? stripHtmlToCleanText(match.summaries[0], 560)
      : Array.isArray(match.subjects) && match.subjects.length > 0
      ? `Public domain classic covering ${match.subjects.slice(0, 3).join(', ')}.`
      : undefined;

    const textUrl =
      sanitizeSafeHttpsUrl(match.formats?.['text/html']) ||
      sanitizeSafeHttpsUrl(match.formats?.['text/plain; charset=us-ascii']) ||
      (match.id ? `https://www.gutenberg.org/ebooks/${match.id}` : undefined);

    return { description: summary, textUrl };
  } catch {
    return {};
  }
}

/**
 * Fetch exact 64kbps + 128kbps MP3 file list from Internet Archive metadata when LibriVox
 * sections lack explicit 64kbps links or need verification.
 */
async function fetchArchiveAudioFiles(archiveId: string): Promise<{
  mp3LightByName: Map<string, string>;
  mp3HighByName: Map<string, string>;
  orderedMp3Light: string[];
  orderedMp3High: string[];
}> {
  const mp3LightByName = new Map<string, string>();
  const mp3HighByName = new Map<string, string>();
  const orderedMp3Light: string[] = [];
  const orderedMp3High: string[] = [];
  try {
    const res = await fetch(`https://archive.org/metadata/${encodeURIComponent(archiveId)}/files`, {
      headers: { Accept: 'application/json' },
      signal: AbortSignal.timeout(3000),
    });
    if (!res.ok) return { mp3LightByName, mp3HighByName, orderedMp3Light, orderedMp3High };
    const json = (await res.json()) as {
      result?: Array<{ name?: string; format?: string }>;
    };
    const files = Array.isArray(json.result) ? json.result : [];
    for (const f of files) {
      const name = String(f?.name ?? '').trim();
      if (!name || !/\.mp3$/i.test(name)) continue;
      const fullUrl = `https://archive.org/download/${encodeURIComponent(archiveId)}/${encodeURIComponent(name).replace(/%2F/g, '/')}`;
      const base = name.replace(/_(64|128)kb\.mp3$/i, '').replace(/\.mp3$/i, '').toLowerCase();
      if (/_64kb\.mp3$/i.test(name) || /64kbps/i.test(String(f?.format ?? ''))) {
        mp3LightByName.set(base, fullUrl);
        orderedMp3Light.push(fullUrl);
      } else if (/_128kb\.mp3$/i.test(name) || /128kbps/i.test(String(f?.format ?? ''))) {
        mp3HighByName.set(base, fullUrl);
        orderedMp3High.push(fullUrl);
      }
    }
  } catch {
    // non-fatal; LibriVox listen_url still works directly
  }
  return { mp3LightByName, mp3HighByName, orderedMp3Light, orderedMp3High };
}

interface CategoryQuerySpec {
  librivoxGenre?: string;
  titleQueries?: string[];
  archiveKeywords?: string[];
}

const CATEGORY_QUERY_SPECS: Record<AudiobookCategoryKey, CategoryQuerySpec> = {
  classics: {
    librivoxGenre: 'General Fiction',
    titleQueries: ['Pride', 'Odyssey', 'Jane', 'Frankenstein', 'Dracula', 'Moby'],
    archiveKeywords: ['fiction', 'novel', 'roman', 'classic', 'classique', 'cuento', 'novela'],
  },
  'african-stories': {
    titleQueries: [
      'Africa',
      'African',
      'Egypt',
      'Ethiopia',
      'Congo',
      'Zulu',
      'Nile',
      'Sahara',
      'Folk',
      'Fables',
      'Tales',
      'Arabian',
    ],
    archiveKeywords: [
      'Africa',
      'African',
      'Afrique',
      'Egypt',
      'Égypte',
      'Congo',
      'Sahara',
      'Senegal',
      'Sénégal',
      'Ethiopia',
      'Zulu',
      'Nile',
    ],
  },
  history: {
    librivoxGenre: 'History',
    archiveKeywords: ['history', 'histoire', 'historia', 'geschichte', 'storia', 'biography'],
  },
  philosophy: {
    librivoxGenre: 'Philosophy',
    archiveKeywords: ['philosophy', 'philosophie', 'filosofia', 'philosoph', 'stoic', 'ethics'],
  },
  mystery: {
    librivoxGenre: 'Detective Fiction',
    titleQueries: ['Sherlock', 'Mystery', 'Detective', 'Secret'],
    archiveKeywords: ['mystery', 'detective', 'mystère', 'sherlock', 'crime', 'secret', 'policier'],
  },
  'self-improvement': {
    librivoxGenre: 'Self-Help',
    titleQueries: ['Success', 'Habit', 'Will', 'Character', 'Think', 'Mind'],
    archiveKeywords: ['self-help', 'wisdom', 'sagesse', 'morale', 'essays', 'character', 'mind'],
  },
  kids: {
    librivoxGenre: "Children's Fiction",
    archiveKeywords: ['children', 'fables', 'contes', 'fairy', 'märchen', 'fiabe', 'niños', 'jeunesse'],
  },
  business: {
    librivoxGenre: 'Business & Economics',
    titleQueries: ['Wealth', 'Business', 'Money', 'Economics', 'Trade'],
    archiveKeywords: ['economics', 'économie', 'economy', 'trade', 'commerce', 'wealth', 'money'],
  },
  religion: {
    librivoxGenre: 'Religion',
    archiveKeywords: ['religion', 'bible', 'spiritual', 'theology', 'quran', 'evangile', 'psalms'],
  },
};

function dedupeSummaries(list: AudiobookSummary[]): AudiobookSummary[] {
  const seen = new Set<string>();
  const out: AudiobookSummary[] = [];
  for (const item of list) {
    if (!item.id || seen.has(item.id)) continue;
    seen.add(item.id);
    out.push(item);
  }
  return out;
}

interface ArchiveSearchDoc {
  identifier?: string;
  title?: string | string[];
  creator?: string | string[];
  description?: string | string[];
  language?: string | string[];
  subject?: string | string[];
  runtime?: string | number;
}

function mapArchiveDocToSummary(
  doc: ArchiveSearchDoc,
  fallbackLanguage: string,
  categoryKey?: AudiobookCategoryKey
): AudiobookSummary | null {
  const ident = String(doc?.identifier ?? '').trim();
  if (!ident || !/^[a-zA-Z0-9._-]{3,120}$/.test(ident)) return null;
  const rawTitle = Array.isArray(doc.title) ? doc.title[0] : doc.title;
  const title = stripHtmlToCleanText(rawTitle, 140);
  if (!title) return null;

  const rawCreator = Array.isArray(doc.creator) ? doc.creator.join(', ') : doc.creator;
  const author = stripHtmlToCleanText(rawCreator, 90) || 'Classic Author';
  const rawDesc = Array.isArray(doc.description) ? doc.description[0] : doc.description;
  const description = stripHtmlToCleanText(rawDesc, 420);
  const rawLang = Array.isArray(doc.language) ? doc.language[0] : doc.language;
  const resolvedLang = rawLang
    ? normalizeAudiobookLanguage(rawLang)
    : fallbackLanguage !== 'All'
      ? fallbackLanguage
      : 'English';
  const totalTimeSec = parseRuntimeToSec(doc.runtime);
  const rawSubjects = Array.isArray(doc.subject)
    ? doc.subject
    : typeof doc.subject === 'string'
      ? doc.subject.split(/[;,]/)
      : [];
  const genres = rawSubjects
    .map((s) => stripHtmlToCleanText(s, 32))
    .filter((s) => s && !/^librivox$/i.test(s) && !/^audiobook/i.test(s))
    .slice(0, 4);

  return {
    id: `ia:${ident}`,
    librivoxId: `ia:${ident}`,
    title,
    author,
    description,
    coverUrl: `https://archive.org/services/img/${encodeURIComponent(ident)}`,
    language: resolvedLang,
    totalTimeSec,
    totalTimeFormatted: totalTimeSec > 0 ? formatAudiobookDuration(totalTimeSec) : 'Full Book',
    numSections: 1,
    genres,
    categoryKey,
    archiveIdentifier: ident,
    librivoxUrl: `https://archive.org/details/${encodeURIComponent(ident)}`,
    isPublicDomain: true,
    downloadAllowed: true,
    sourceLabel: `LibriVox · ${resolvedLang}`,
  };
}

async function searchArchiveLibriVox(opts: {
  language?: string;
  queryClause?: string;
  page?: number;
  limit?: number;
  categoryKey?: AudiobookCategoryKey;
  timeoutMs?: number;
}): Promise<{ books: AudiobookSummary[]; totalCount: number }> {
  const lang = opts.language ? normalizeAudiobookLanguage(opts.language) : 'All';
  const page = Math.max(1, Math.min(25, opts.page ?? 1));
  const limit = Math.max(1, Math.min(30, opts.limit ?? 20));
  const clauses = ['collection:librivoxaudio'];
  const langClause = buildArchiveLanguageClause(lang);
  if (langClause) clauses.push(langClause);
  if (opts.queryClause?.trim()) clauses.push(`(${opts.queryClause.trim()})`);

  try {
    const url = new URL(ARCHIVE_ADV_SEARCH);
    url.searchParams.set('q', clauses.join(' AND '));
    for (const field of ['identifier', 'title', 'creator', 'description', 'language', 'subject', 'runtime']) {
      url.searchParams.append('fl[]', field);
    }
    url.searchParams.append('sort[]', 'downloads desc');
    url.searchParams.set('rows', String(limit));
    url.searchParams.set('page', String(page));
    url.searchParams.set('output', 'json');

    const res = await fetch(url.toString(), {
      headers: {
        Accept: 'application/json',
        'User-Agent': 'ANIBEATS-Audiobooks/1.0 (+https://archive.org)',
      },
      signal: AbortSignal.timeout(opts.timeoutMs ?? 5500),
    });
    if (!res.ok) return { books: [], totalCount: 0 };
    const json = (await res.json()) as {
      response?: { numFound?: number; docs?: ArchiveSearchDoc[] };
    };
    const totalCount = Math.max(0, Number(json.response?.numFound ?? 0) || 0);
    const docs = Array.isArray(json.response?.docs) ? json.response.docs : [];
    const books = dedupeSummaries(
      docs
        .map((d) => mapArchiveDocToSummary(d, lang, opts.categoryKey))
        .filter((b): b is AudiobookSummary => Boolean(b))
    );
    return { books, totalCount };
  } catch {
    return { books: [], totalCount: 0 };
  }
}

async function fetchArchiveLanguageCount(langName: string): Promise<number> {
  const lang = normalizeAudiobookLanguage(langName);
  const clause = lang === 'All' ? 'collection:librivoxaudio' : `collection:librivoxaudio AND ${buildArchiveLanguageClause(lang)}`;
  try {
    const url = new URL(ARCHIVE_ADV_SEARCH);
    url.searchParams.set('q', clause);
    url.searchParams.set('rows', '0');
    url.searchParams.set('output', 'json');
    const res = await fetch(url.toString(), {
      headers: { Accept: 'application/json' },
      signal: AbortSignal.timeout(4000),
    });
    if (!res.ok) return 0;
    const json = (await res.json()) as { response?: { numFound?: number } };
    return Math.max(0, Number(json.response?.numFound ?? 0) || 0);
  } catch {
    return 0;
  }
}

export async function getAudiobookLanguageCounts(extraLang?: string): Promise<Record<string, number>> {
  const baseCounts = await withSingleFlight(CACHE_PREFIX_LANG_COUNTS, async () => {
    const cached = await redisGetJson<Record<string, number>>(CACHE_PREFIX_LANG_COUNTS);
    if (cached && typeof cached.English === 'number' && cached.English > 0) {
      return cached;
    }
    const entries = await Promise.all(
      AUDIOBOOK_TOP_LANGUAGES.map(async (lang) => [lang, await fetchArchiveLanguageCount(lang)] as const)
    );
    const map: Record<string, number> = {};
    for (const [k, v] of entries) {
      map[k] = v;
    }
    if ((map.All ?? 0) < 22300) {
      map.All = Math.max(map.All ?? 0, 22300);
    }
    void redisSetJson(CACHE_PREFIX_LANG_COUNTS, map, REDIS_CACHE_TTL_SECONDS).catch(() => {});
    return map;
  });

  if (extraLang) {
    const norm = normalizeAudiobookLanguage(extraLang);
    if (typeof baseCounts[norm] !== 'number') {
      const singleKey = `${CACHE_PREFIX_LANG_COUNTS}:single:${norm.toLowerCase()}`;
      const cachedSingle = await redisGetJson<{ count: number }>(singleKey);
      if (cachedSingle && typeof cachedSingle.count === 'number') {
        return { ...baseCounts, [norm]: cachedSingle.count };
      }
      const count = await fetchArchiveLanguageCount(norm);
      void redisSetJson(singleKey, { count }, REDIS_CACHE_TTL_SECONDS).catch(() => {});
      return { ...baseCounts, [norm]: count };
    }
  }

  return baseCounts;
}

async function getGambiaSmartRows(): Promise<{
  learnFrenchStories: AudiobookSummary[];
  africanBilingualStories: AudiobookSummary[];
}> {
  const cached = await redisGetJson<{
    learnFrenchStories: AudiobookSummary[];
    africanBilingualStories: AudiobookSummary[];
  }>(CACHE_PREFIX_GAMBIA_ROWS);
  if (
    cached &&
    Array.isArray(cached.learnFrenchStories) &&
    cached.learnFrenchStories.length > 0 &&
    Array.isArray(cached.africanBilingualStories) &&
    cached.africanBilingualStories.length > 0
  ) {
    return cached;
  }

  return withSingleFlight(CACHE_PREFIX_GAMBIA_ROWS, async () => {
    const [frStoriesRes, frKidsFallback, afFrenchRes, afEnglishRes] = await Promise.all([
      searchArchiveLibriVox({
        language: 'French',
        queryClause:
          'title:fables OR title:contes OR title:petit OR title:perrault OR subject:children OR subject:fables OR subject:stories',
        page: 1,
        limit: 12,
        categoryKey: 'kids',
      }),
      searchArchiveLibriVox({
        language: 'French',
        page: 1,
        limit: 10,
        categoryKey: 'kids',
      }),
      searchArchiveLibriVox({
        language: 'French',
        queryClause:
          'title:Afrique OR title:Égypte OR title:Egypte OR title:Sahara OR title:Congo OR title:Sénégal OR title:Algérie OR title:Maroc OR subject:Africa OR subject:Afrique',
        page: 1,
        limit: 10,
        categoryKey: 'african-stories',
      }),
      searchArchiveLibriVox({
        language: 'English',
        queryClause:
          'title:Africa OR title:African OR title:Egypt OR title:Ethiopia OR title:Zulu OR title:Congo OR title:Sahara OR subject:Africa',
        page: 1,
        limit: 10,
        categoryKey: 'african-stories',
      }),
    ]);

    const learnFrenchStories = dedupeSummaries([
      ...frStoriesRes.books,
      ...frKidsFallback.books,
    ]).slice(0, 12);

    // Interleave French + English African stories so both languages shine side by side!
    const interleaved: AudiobookSummary[] = [];
    const maxLen = Math.max(afFrenchRes.books.length, afEnglishRes.books.length);
    for (let i = 0; i < maxLen; i++) {
      if (afFrenchRes.books[i]) interleaved.push(afFrenchRes.books[i]);
      if (afEnglishRes.books[i]) interleaved.push(afEnglishRes.books[i]);
    }
    const africanBilingualStories = dedupeSummaries(interleaved).slice(0, 12);

    const rows = { learnFrenchStories, africanBilingualStories };
    if (learnFrenchStories.length > 0 || africanBilingualStories.length > 0) {
      void redisSetJson(CACHE_PREFIX_GAMBIA_ROWS, rows, REDIS_CACHE_TTL_SECONDS).catch(() => {});
    }
    return rows;
  });
}

export async function getAudiobooksByCategory(opts: {
  category: AudiobookCategoryKey;
  page?: number;
  limit?: number;
  language?: string;
}): Promise<AudiobookPageResponse> {
  const startedAt = Date.now();
  const category = opts.category;
  const language = normalizeAudiobookLanguage(opts.language);
  const langSlug = language.toLowerCase().replace(/[^a-z0-9]+/g, '-');
  const page = Math.max(1, Math.min(25, Math.floor(Number(opts.page ?? 1) || 1)));
  const limit = Math.max(10, Math.min(30, Math.floor(Number(opts.limit ?? 20) || 20)));
  const cacheKey = `${CACHE_PREFIX_CAT}${langSlug}:${category}:p${page}:l${limit}`;

  const cached = await redisGetJson<AudiobookPageResponse>(cacheKey);
  if (cached && Array.isArray(cached.books) && cached.books.length > 0) {
    return { ...cached, cached: true, elapsedMs: Date.now() - startedAt };
  }

  const fetched = await withSingleFlight(cacheKey, async (): Promise<AudiobookPageResponse> => {
    const spec = CATEGORY_QUERY_SPECS[category];

    // Non-English languages (French, Spanish, German, Italian, 100+ More): strictly query Archive LibriVox in THAT language!
    if (language !== 'English' && language !== 'All') {
      const kwClause = spec.archiveKeywords?.length
        ? spec.archiveKeywords
            .map((kw) => `subject:"${kw}" OR title:"${kw}"`)
            .join(' OR ')
        : undefined;

      const primary = await searchArchiveLibriVox({
        language,
        queryClause: kwClause,
        page,
        limit,
        categoryKey: category,
      });

      let combined = primary.books;
      let totalCount = primary.totalCount;

      // If category keywords return sparse results in a smaller language, pad with top audiobooks in THAT SAME language
      if (combined.length < Math.min(limit, 8)) {
        const fallbackLangOnly = await searchArchiveLibriVox({
          language,
          page,
          limit,
          categoryKey: category,
        });
        combined = dedupeSummaries([...combined, ...fallbackLangOnly.books]);
        totalCount = Math.max(totalCount, fallbackLangOnly.totalCount);
      }

      const pageSlice = combined.slice(0, limit);
      const response: AudiobookPageResponse = {
        books: pageSlice,
        page,
        limit,
        hasMore: page * limit < totalCount,
        category,
        language,
        totalCount,
        cached: false,
        elapsedMs: Date.now() - startedAt,
      };
      if (pageSlice.length > 0) {
        void redisSetJson(cacheKey, response, REDIS_CACHE_TTL_SECONDS).catch(() => {});
      }
      return response;
    }

    // English / All: fast LibriVox API catalog (filtering strictly to English when language === 'English')
    const offset = (page - 1) * limit;
    let rawBooks: LibriVoxRawBook[] = [];

    if (spec.librivoxGenre) {
      rawBooks = await fetchLibriVoxApi({
        genre: spec.librivoxGenre,
        limit: limit + 6,
        offset,
      });
    }

    if (rawBooks.length < limit && spec.titleQueries && spec.titleQueries.length > 0) {
      const startIdx = ((page - 1) * 3) % spec.titleQueries.length;
      const queriesForPage = [
        spec.titleQueries[startIdx],
        spec.titleQueries[(startIdx + 1) % spec.titleQueries.length],
        spec.titleQueries[(startIdx + 2) % spec.titleQueries.length],
        spec.titleQueries[(startIdx + 3) % spec.titleQueries.length],
      ];
      const extraBatches = await Promise.all(
        queriesForPage.map((term) =>
          fetchLibriVoxApi({
            title: `^${term}`,
            limit: 12,
            offset: page > 2 ? (page - 2) * 8 : 0,
          })
        )
      );
      rawBooks = [...rawBooks, ...extraBatches.flat()];
    }

    let mapped = dedupeSummaries(
      rawBooks
        .map((b) => mapRawLibriVoxBook(b, category))
        .filter((b): b is AudiobookSummary => Boolean(b))
    );

    if (language === 'English') {
      mapped = mapped.filter((b) => b.language.toLowerCase() === 'english');
    }

    const pageSlice = mapped.slice(0, limit);

    const missingCoverBooks = pageSlice.filter((b) => !b.coverUrl).slice(0, 4);
    if (missingCoverBooks.length > 0) {
      await Promise.allSettled(
        missingCoverBooks.map(async (b) => {
          const ol = await fetchOpenLibraryMeta(b.title, b.author);
          if (ol.coverUrl) b.coverUrl = ol.coverUrl;
          if (ol.openLibraryKey) b.openLibraryKey = ol.openLibraryKey;
          if (!b.description && ol.description) b.description = ol.description;
        })
      );
    }

    const response: AudiobookPageResponse = {
      books: pageSlice,
      page,
      limit,
      hasMore: mapped.length >= limit || (spec.librivoxGenre ? rawBooks.length >= limit : page < 5),
      category,
      language,
      cached: false,
      elapsedMs: Date.now() - startedAt,
    };

    if (pageSlice.length > 0) {
      void redisSetJson(cacheKey, response, REDIS_CACHE_TTL_SECONDS).catch(() => {});
    }
    return response;
  });

  return fetched;
}

export async function searchAudiobooks(opts: {
  query: string;
  page?: number;
  limit?: number;
  language?: string;
}): Promise<AudiobookPageResponse> {
  const startedAt = Date.now();
  const cleanQuery = String(opts.query ?? '').trim().replace(/\s+/g, ' ').slice(0, 100);
  const language = normalizeAudiobookLanguage(opts.language);
  const langSlug = language.toLowerCase().replace(/[^a-z0-9]+/g, '-');
  const page = Math.max(1, Math.min(15, Math.floor(Number(opts.page ?? 1) || 1)));
  const limit = Math.max(10, Math.min(30, Math.floor(Number(opts.limit ?? 20) || 20)));

  if (!cleanQuery) {
    return {
      books: [],
      page,
      limit,
      hasMore: false,
      query: '',
      language,
      cached: true,
      elapsedMs: Date.now() - startedAt,
    };
  }

  const normKey = cleanQuery.toLowerCase().replace(/[^a-z0-9\u00c0-\u024f]+/g, '-').slice(0, 64);
  const cacheKey = `${CACHE_PREFIX_SEARCH}${langSlug}:${normKey}:p${page}:l${limit}`;

  const cached = await redisGetJson<AudiobookPageResponse>(cacheKey);
  if (cached && Array.isArray(cached.books)) {
    return { ...cached, cached: true, elapsedMs: Date.now() - startedAt };
  }

  const result = await withSingleFlight(cacheKey, async (): Promise<AudiobookPageResponse> => {
    const safeArchQ = sanitizeArchiveQueryToken(cleanQuery);
    const bestsellerPromise = page === 1 ? searchBestsellers(cleanQuery) : Promise.resolve([]);

    // Non-English language selected -> search strictly within that language on Archive LibriVox!
    if (language !== 'English' && language !== 'All') {
      const [archRes, bestsellerMatches] = await Promise.all([
        searchArchiveLibriVox({
          language,
          queryClause: `title:(${safeArchQ}) OR creator:(${safeArchQ}) OR subject:(${safeArchQ})`,
          page,
          limit,
        }),
        bestsellerPromise,
      ]);

      const payload: AudiobookPageResponse = {
        books: archRes.books.slice(0, limit),
        bestsellerMatches,
        page,
        limit,
        hasMore: page * limit < archRes.totalCount,
        query: cleanQuery,
        language,
        totalCount: archRes.totalCount,
        cached: false,
        elapsedMs: Date.now() - startedAt,
      };
      void redisSetJson(cacheKey, payload, REDIS_CACHE_TTL_SECONDS).catch(() => {});
      return payload;
    }

    const offset = (page - 1) * limit;
    const [byTitlePrefix, byTitleAny, byAuthor, archiveMatches, bestsellerMatches] = await Promise.all([
      fetchLibriVoxApi({ title: `^${cleanQuery}`, limit, offset }, 4500),
      fetchLibriVoxApi({ title: cleanQuery, limit, offset }, 4500),
      fetchLibriVoxApi({ author: cleanQuery, limit, offset }, 4500),
      safeArchQ
        ? searchArchiveLibriVox({
            language,
            queryClause: `title:(${safeArchQ}) OR creator:(${safeArchQ})`,
            page,
            limit: 10,
            timeoutMs: 3500,
          })
        : Promise.resolve({ books: [], totalCount: 0 }),
      bestsellerPromise,
    ]);

    let merged = dedupeSummaries([
      ...[...byTitlePrefix, ...byAuthor, ...byTitleAny]
        .map((b) => mapRawLibriVoxBook(b))
        .filter((b): b is AudiobookSummary => Boolean(b)),
      ...archiveMatches.books,
    ]);

    if (language === 'English') {
      merged = merged.filter((b) => b.language.toLowerCase() === 'english');
    }

    const slice = merged.slice(0, limit);
    const missingCoverBooks = slice.filter((b) => !b.coverUrl).slice(0, 4);
    if (missingCoverBooks.length > 0) {
      await Promise.allSettled(
        missingCoverBooks.map(async (b) => {
          const ol = await fetchOpenLibraryMeta(b.title, b.author);
          if (ol.coverUrl) b.coverUrl = ol.coverUrl;
          if (!b.description && ol.description) b.description = ol.description;
        })
      );
    }

    const payload: AudiobookPageResponse = {
      books: slice,
      bestsellerMatches,
      page,
      limit,
      hasMore: merged.length >= limit || page * limit < archiveMatches.totalCount,
      query: cleanQuery,
      language,
      cached: false,
      elapsedMs: Date.now() - startedAt,
    };

    void redisSetJson(cacheKey, payload, REDIS_CACHE_TTL_SECONDS).catch(() => {});
    return payload;
  });

  return result;
}

export async function getAudiobookHome(languageRaw?: string): Promise<AudiobookHomeResponse> {
  const startedAt = Date.now();
  const activeLanguage = normalizeAudiobookLanguage(languageRaw);
  const langSlug = activeLanguage.toLowerCase().replace(/[^a-z0-9]+/g, '-');
  const cacheKey = `${CACHE_PREFIX_HOME}${langSlug}`;

  const cached = await redisGetJson<AudiobookHomeResponse>(cacheKey);
  if (
    cached &&
    Array.isArray(cached.featured) &&
    cached.featured.length > 0 &&
    Array.isArray(cached.bestsellers) &&
    cached.bestsellers.length >= 15
  ) {
    return { ...cached, cached: true, elapsedMs: Date.now() - startedAt };
  }

  return withSingleFlight(cacheKey, async (): Promise<AudiobookHomeResponse> => {
    const [languageCounts, gambiaRows, bestsellers, featuredRes] = await Promise.all([
      getAudiobookLanguageCounts(activeLanguage),
      getGambiaSmartRows(),
      getTrendingBestsellers(),
      activeLanguage === 'English' || activeLanguage === 'All'
        ? Promise.all([
            getAudiobooksByCategory({ category: 'classics', page: 1, limit: 12, language: activeLanguage }),
            getAudiobooksByCategory({ category: 'african-stories', page: 1, limit: 6, language: activeLanguage }),
            getAudiobooksByCategory({ category: 'philosophy', page: 1, limit: 6, language: activeLanguage }),
          ]).then(([c, a, p]) =>
            dedupeSummaries([...c.books.slice(0, 8), ...a.books.slice(0, 6), ...p.books.slice(0, 6)]).slice(0, 20)
          )
        : searchArchiveLibriVox({ language: activeLanguage, page: 1, limit: 20 }).then((r) => r.books),
    ]);

    const activeLanguageCount = languageCounts[activeLanguage] ?? featuredRes.length;

    const payload: AudiobookHomeResponse = {
      featured: featuredRes,
      categories: [...AUDIOBOOK_CATEGORIES],
      bestsellers,
      totalPublicDomainCount: languageCounts.All ?? 22300,
      activeLanguage,
      activeLanguageCount,
      languageCounts,
      learnFrenchStories: gambiaRows.learnFrenchStories,
      africanBilingualStories: gambiaRows.africanBilingualStories,
      cached: false,
      elapsedMs: Date.now() - startedAt,
    };

    if (featuredRes.length > 0) {
      void redisSetJson(cacheKey, payload, REDIS_CACHE_TTL_SECONDS).catch(() => {});
    }
    return payload;
  });
}

function cleanChapterTitleFromArchive(rawTitle: unknown, filename: string, index: number): string {
  const raw = String(rawTitle ?? '').trim();
  // Detect corrupted multi-encoded UTF-8 mojibake (e.g. ÃƒÂ...) and fall back cleanly to filename
  if (raw && !/Ã[\x80-\xbf]|Â[\x80-\xbf]/.test(raw)) {
    const cleaned = stripHtmlToCleanText(raw, 120);
    if (cleaned) return cleaned;
  }
  const stem = filename
    .replace(/_(64|128)kb\.mp3$/i, '')
    .replace(/\.mp3$/i, '')
    .replace(/[_-]+/g, ' ')
    .trim();
  return stem ? stem.slice(0, 96) : `Chapter ${index + 1}`;
}

async function getArchiveAudiobookDetail(cleanId: string): Promise<AudiobookDetail | null> {
  const ident = cleanId.slice(3);
  try {
    const res = await fetch(`https://archive.org/metadata/${encodeURIComponent(ident)}`, {
      headers: { Accept: 'application/json' },
      signal: AbortSignal.timeout(6000),
    });
    if (!res.ok) return null;
    const json = (await res.json()) as {
      metadata?: {
        title?: string | string[];
        creator?: string | string[];
        description?: string | string[];
        language?: string | string[];
        subject?: string | string[];
        runtime?: string | number;
      };
      files?: Array<{
        name?: string;
        format?: string;
        title?: string;
        track?: string;
        length?: string | number;
        creator?: string;
      }>;
    };
    const meta = json.metadata;
    if (!meta) return null;

    const rawTitle = Array.isArray(meta.title) ? meta.title[0] : meta.title;
    const title = stripHtmlToCleanText(rawTitle, 140) || ident;
    const rawCreator = Array.isArray(meta.creator) ? meta.creator.join(', ') : meta.creator;
    const author = stripHtmlToCleanText(rawCreator, 90) || 'Classic Author';
    const rawDesc = Array.isArray(meta.description) ? meta.description[0] : meta.description;
    const baseDesc = stripHtmlToCleanText(rawDesc, 560);
    const rawLang = Array.isArray(meta.language) ? meta.language[0] : meta.language;
    const language = normalizeAudiobookLanguage(rawLang || 'English');
    const rawSubjects = Array.isArray(meta.subject)
      ? meta.subject
      : typeof meta.subject === 'string'
        ? meta.subject.split(/[;,]/)
        : [];
    const genres = rawSubjects
      .map((s) => stripHtmlToCleanText(s, 32))
      .filter((s) => s && !/^librivox$/i.test(s) && !/^audiobook/i.test(s))
      .slice(0, 4);

    const files = Array.isArray(json.files) ? json.files : [];
    const mp3Light = new Map<string, { url: string; file: (typeof files)[number] }>();
    const mp3High = new Map<string, { url: string; file: (typeof files)[number] }>();

    for (const f of files) {
      const name = String(f?.name ?? '').trim();
      if (!name || !/\.mp3$/i.test(name)) continue;
      if (/_vbr\.mp3$/i.test(name)) continue;
      const stem = name.replace(/_(64|128)kb\.mp3$/i, '').replace(/\.mp3$/i, '').toLowerCase();
      const fullUrl = `https://archive.org/download/${encodeURIComponent(ident)}/${encodeURIComponent(name).replace(/%2F/g, '/')}`;
      if (/_64kb\.mp3$/i.test(name) || /64kbps/i.test(String(f.format ?? ''))) {
        mp3Light.set(stem, { url: fullUrl, file: f });
      } else {
        mp3High.set(stem, { url: fullUrl, file: f });
      }
    }

    const stems = Array.from(new Set([...mp3Light.keys(), ...mp3High.keys()])).sort((a, b) => {
      const fa = mp3Light.get(a)?.file ?? mp3High.get(a)?.file;
      const fb = mp3Light.get(b)?.file ?? mp3High.get(b)?.file;
      const ta = Number(String(fa?.track ?? '').split('/')[0]) || 9999;
      const tb = Number(String(fb?.track ?? '').split('/')[0]) || 9999;
      if (ta !== tb) return ta - tb;
      return a.localeCompare(b, undefined, { numeric: true });
    });

    const chapters: AudiobookChapter[] = [];
    let cumulativeSec = 0;
    stems.forEach((stem, idx) => {
      const l = mp3Light.get(stem);
      const h = mp3High.get(stem);
      const refFile = l?.file ?? h?.file;
      const urlLight = l?.url || h?.url || '';
      const urlHigh = h?.url || l?.url || '';
      if (!urlLight) return;
      const dur = parseRuntimeToSec(refFile?.length);
      chapters.push({
        id: `${cleanId}-ch-${idx + 1}`,
        bookId: cleanId,
        sectionNumber: idx + 1,
        title: cleanChapterTitleFromArchive(refFile?.title, refFile?.name ?? stem, idx),
        durationSec: dur,
        bookStartSec: cumulativeSec,
        audioUrlLight: urlLight,
        audioUrlHigh: urlHigh,
      });
      cumulativeSec += dur;
    });

    if (chapters.length === 0) return null;

    const totalTimeSec = cumulativeSec > 0 ? cumulativeSec : parseRuntimeToSec(meta.runtime);
    const ol = !baseDesc || baseDesc.length < 40 ? await fetchOpenLibraryMeta(title, author) : {};
    const description =
      baseDesc && baseDesc.length >= 40
        ? baseDesc
        : ol.description || `${title} by ${author} — unabridged public-domain LibriVox recording in ${language}.`;

    return {
      id: cleanId,
      librivoxId: cleanId,
      title,
      author,
      description,
      coverUrl: `https://archive.org/services/img/${encodeURIComponent(ident)}`,
      language,
      totalTimeSec,
      totalTimeFormatted: formatAudiobookDuration(totalTimeSec),
      numSections: chapters.length,
      genres,
      archiveIdentifier: ident,
      librivoxUrl: `https://archive.org/details/${encodeURIComponent(ident)}`,
      openLibraryKey: ol.openLibraryKey,
      isPublicDomain: true,
      downloadAllowed: true,
      sourceLabel: `LibriVox · ${language}`,
      chapters,
      descriptionSource: baseDesc && baseDesc.length >= 40 ? 'librivox' : 'openlibrary',
      coverSource: 'archive',
    };
  } catch {
    return null;
  }
}

export async function getAudiobookDetail(bookId: string): Promise<AudiobookDetail | null> {
  if (!isValidAudiobookId(bookId)) return null;
  const cleanId = bookId.trim();
  const cacheKey = `${CACHE_PREFIX_BOOK}${cleanId}`;

  const cached = await redisGetJson<AudiobookDetail>(cacheKey);
  if (cached && cached.chapters && cached.chapters.length > 0) {
    return cached;
  }

  return withSingleFlight(cacheKey, async (): Promise<AudiobookDetail | null> => {
    if (cleanId.startsWith('ia:')) {
      const archDetail = await getArchiveAudiobookDetail(cleanId);
      if (archDetail && archDetail.chapters.length > 0) {
        void redisSetJson(cacheKey, archDetail, REDIS_CACHE_TTL_SECONDS).catch(() => {});
      }
      return archDetail;
    }

    const rawList = await fetchLibriVoxApi({ id: cleanId, extended: 1 }, 6000);
    const rawBook = rawList[0];
    if (!rawBook) return null;

    const base = mapRawLibriVoxBook(rawBook);
    if (!base) return null;

    // Enrich missing description (Gutendex + Open Library) & missing cover (Open Library) + exact 64kb/128kb Archive files in parallel
    const needsDescription = !base.description || base.description.length < 40;
    const needsCover = !base.coverUrl;

    const [archiveFiles, gutendex, openLib] = await Promise.all([
      base.archiveIdentifier
        ? fetchArchiveAudioFiles(base.archiveIdentifier)
        : Promise.resolve({
            mp3LightByName: new Map<string, string>(),
            mp3HighByName: new Map<string, string>(),
            orderedMp3Light: [],
            orderedMp3High: [],
          }),
      needsDescription
        ? fetchGutendexMeta(base.title, base.author)
        : Promise.resolve({} as { description?: string; textUrl?: string }),
      needsCover || needsDescription
        ? fetchOpenLibraryMeta(base.title, base.author)
        : Promise.resolve({} as { coverUrl?: string; description?: string; openLibraryKey?: string }),
    ]);

    let description = base.description;
    let descriptionSource: 'librivox' | 'gutenberg' | 'openlibrary' = 'librivox';
    if (needsDescription && gutendex.description) {
      description = gutendex.description;
      descriptionSource = 'gutenberg';
    } else if (needsDescription && openLib.description) {
      description = openLib.description;
      descriptionSource = 'openlibrary';
    }

    let coverUrl = base.coverUrl;
    let coverSource: 'archive' | 'openlibrary' | 'fallback' = coverUrl ? 'archive' : 'fallback';
    if (!coverUrl && openLib.coverUrl) {
      coverUrl = openLib.coverUrl;
      coverSource = 'openlibrary';
    }

    const rawSections = Array.isArray(rawBook.sections) ? rawBook.sections : [];
    const chapters: AudiobookChapter[] = [];
    let cumulativeSec = 0;

    rawSections.forEach((sec, idx) => {
      const listenRaw = String(sec?.listen_url ?? '').trim();
      const derived = deriveLightAndHighMp3Urls(listenRaw);
      // Cross-reference with Archive metadata for guaranteed working 64kbps light & 128kbps high URLs
      const fileStem = listenRaw
        .split('/')
        .pop()
        ?.replace(/_(64|128)kb\.mp3$/i, '')
        .replace(/\.mp3$/i, '')
        .toLowerCase();

      const matchedLight =
        (fileStem ? archiveFiles.mp3LightByName.get(fileStem) : undefined) ||
        archiveFiles.orderedMp3Light[idx] ||
        derived.light;
      const matchedHigh =
        (fileStem ? archiveFiles.mp3HighByName.get(fileStem) : undefined) ||
        archiveFiles.orderedMp3High[idx] ||
        derived.high ||
        matchedLight;

      if (!matchedLight && !matchedHigh) return;

      const secDur = Math.max(0, Number(sec?.playtime ?? 0) || 0);
      const secNum = Math.max(1, Number(sec?.section_number ?? idx + 1) || idx + 1);
      const chapTitle = stripHtmlToCleanText(sec?.title, 120) || `Chapter ${secNum}`;
      const reader = sec?.readers?.[0]?.display_name
        ? stripHtmlToCleanText(sec.readers[0].display_name, 60)
        : undefined;

      chapters.push({
        id: String(sec?.id ?? `${cleanId}-ch-${secNum}`),
        bookId: cleanId,
        sectionNumber: secNum,
        title: chapTitle,
        durationSec: secDur,
        bookStartSec: cumulativeSec,
        audioUrlLight: matchedLight || matchedHigh,
        audioUrlHigh: matchedHigh || matchedLight,
        reader,
      });

      cumulativeSec += secDur;
    });

    const totalTimeSec = base.totalTimeSec > 0 ? base.totalTimeSec : cumulativeSec;

    const detail: AudiobookDetail = {
      ...base,
      description: description || `${base.title} by ${base.author} — unabridged public-domain LibriVox recording.`,
      coverUrl,
      totalTimeSec,
      totalTimeFormatted: formatAudiobookDuration(totalTimeSec),
      numSections: chapters.length || base.numSections,
      openLibraryKey: openLib.openLibraryKey ?? base.openLibraryKey,
      gutenbergTextUrl: gutendex.textUrl ?? base.gutenbergUrl,
      chapters,
      descriptionSource,
      coverSource,
    };

    if (detail.chapters.length > 0) {
      void redisSetJson(cacheKey, detail, REDIS_CACHE_TTL_SECONDS).catch(() => {});
    }
    return detail;
  });
}

export function sanitizeAudiobookSpeed(raw: unknown): AudiobookSpeed {
  const n = Number(raw);
  if ((AUDIOBOOK_SPEEDS as readonly number[]).includes(n)) {
    return n as AudiobookSpeed;
  }
  return 1;
}

export function sanitizeAudiobookSyncPayload(
  username: string,
  raw: unknown,
  existing?: AudiobookUserSyncPayload
): AudiobookUserSyncPayload {
  const src = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const safeUser = username.trim().slice(0, 48) || 'guest';

  const nextProgress: Record<string, AudiobookProgressItem> = {
    ...(existing?.progressByBookId ?? {}),
  };
  if (src.progressByBookId && typeof src.progressByBookId === 'object') {
    const entries = Object.entries(src.progressByBookId as Record<string, unknown>).slice(0, 80);
    for (const [bookId, itemRaw] of entries) {
      if (!isValidAudiobookId(bookId) || !itemRaw || typeof itemRaw !== 'object') continue;
      const item = itemRaw as Record<string, unknown>;
      const totalDur = Math.max(0, Math.round(Number(item.totalBookDurationSec ?? 0) || 0));
      const totalPos = Math.max(0, Math.round(Number(item.totalBookPositionSec ?? 0) || 0));
      const chapDur = Math.max(0, Math.round(Number(item.chapterDurationSec ?? 0) || 0));
      const chapPos = Math.max(0, Math.round(Number(item.positionSec ?? 0) || 0));
      const pct =
        totalDur > 0
          ? Math.max(0, Math.min(100, Math.round((totalPos / totalDur) * 100)))
          : Math.max(0, Math.min(100, Math.round(Number(item.progressPct ?? 0) || 0)));

      nextProgress[bookId] = {
        bookId,
        title: stripHtmlToCleanText(item.title, 140) || 'Audiobook',
        author: stripHtmlToCleanText(item.author, 100) || 'Author',
        coverUrl: sanitizeSafeHttpsUrl(String(item.coverUrl ?? '')) || '',
        chapterIndex: Math.max(0, Math.min(500, Math.floor(Number(item.chapterIndex ?? 0) || 0))),
        chapterId: String(item.chapterId ?? '').trim().slice(0, 48),
        chapterTitle: stripHtmlToCleanText(item.chapterTitle, 120) || 'Chapter 1',
        positionSec: chapPos,
        chapterDurationSec: chapDur,
        totalBookPositionSec: totalPos,
        totalBookDurationSec: totalDur,
        progressPct: pct,
        speed: sanitizeAudiobookSpeed(item.speed),
        updatedAt: typeof item.updatedAt === 'string' && item.updatedAt ? item.updatedAt.slice(0, 40) : new Date().toISOString(),
        completed: Boolean(item.completed || pct >= 99),
      };
    }
  }

  const nextSpeeds: Record<string, AudiobookSpeed> = {
    ...(existing?.speedByBookId ?? {}),
  };
  if (src.speedByBookId && typeof src.speedByBookId === 'object') {
    for (const [bookId, sp] of Object.entries(src.speedByBookId as Record<string, unknown>).slice(0, 120)) {
      if (!isValidAudiobookId(bookId)) continue;
      nextSpeeds[bookId] = sanitizeAudiobookSpeed(sp);
    }
  }

  const nextBookmarks: Record<string, AudiobookBookmark[]> = {
    ...(existing?.bookmarksByBookId ?? {}),
  };
  if (src.bookmarksByBookId && typeof src.bookmarksByBookId === 'object') {
    for (const [bookId, listRaw] of Object.entries(src.bookmarksByBookId as Record<string, unknown>).slice(0, 80)) {
      if (!isValidAudiobookId(bookId) || !Array.isArray(listRaw)) continue;
      const cleanList: AudiobookBookmark[] = [];
      for (const bRaw of listRaw.slice(0, 25)) {
        if (!bRaw || typeof bRaw !== 'object') continue;
        const b = bRaw as Record<string, unknown>;
        const id = String(b.id ?? '').trim().replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 48);
        if (!id) continue;
        cleanList.push({
          id,
          bookId,
          chapterIndex: Math.max(0, Math.min(500, Math.floor(Number(b.chapterIndex ?? 0) || 0))),
          chapterTitle: stripHtmlToCleanText(b.chapterTitle, 120) || 'Chapter 1',
          positionSec: Math.max(0, Math.round(Number(b.positionSec ?? 0) || 0)),
          totalBookPositionSec: Math.max(0, Math.round(Number(b.totalBookPositionSec ?? 0) || 0)),
          note: stripHtmlToCleanText(b.note, 140) || 'Bookmark',
          isAutoPause: Boolean(b.isAutoPause),
          createdAt: typeof b.createdAt === 'string' && b.createdAt ? b.createdAt.slice(0, 40) : new Date().toISOString(),
        });
      }
      nextBookmarks[bookId] = cleanList;
    }
  }

  // Keep most recent 60 books in progress map
  const boundedProgress = Object.fromEntries(
    Object.entries(nextProgress)
      .sort((a, b) => b[1].updatedAt.localeCompare(a[1].updatedAt))
      .slice(0, 60)
  );

  const preferredLanguage =
    typeof src.preferredLanguage === 'string' && src.preferredLanguage.trim()
      ? normalizeAudiobookLanguage(src.preferredLanguage)
      : existing?.preferredLanguage ?? 'English';

  // Want to Read list for legal bestsellers (replace-from-client when provided so removals sync cleanly)
  const nextWantToRead: Record<string, WantToReadItem> =
    src.wantToReadById && typeof src.wantToReadById === 'object'
      ? {}
      : { ...(existing?.wantToReadById ?? {}) };
  if (src.wantToReadById && typeof src.wantToReadById === 'object') {
    for (const [bId, itemRaw] of Object.entries(src.wantToReadById as Record<string, unknown>).slice(0, 60)) {
      const cleanBookId = String(bId ?? '').trim().replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64);
      if (!cleanBookId || !itemRaw || typeof itemRaw !== 'object') continue;
      const item = itemRaw as Record<string, unknown>;
      nextWantToRead[cleanBookId] = {
        bookId: cleanBookId,
        title: stripHtmlToCleanText(item.title, 140) || 'Book',
        author: stripHtmlToCleanText(item.author, 100) || 'Author',
        coverUrl: sanitizeSafeHttpsUrl(String(item.coverUrl ?? '')) || '',
        category: stripHtmlToCleanText(item.category, 48) || 'Bestseller',
        year: Math.max(1800, Math.min(2100, Math.floor(Number(item.year ?? 2020) || 2020))),
        isPublicDomainEdition: Boolean(item.isPublicDomainEdition),
        editionLabel: item.editionLabel ? stripHtmlToCleanText(item.editionLabel, 80) : undefined,
        savedAt:
          typeof item.savedAt === 'string' && item.savedAt
            ? item.savedAt.slice(0, 40)
            : new Date().toISOString(),
      };
    }
  }

  // Summary reading progress ONLY for bestsellers (never copyrighted audio progress)
  const nextSummaryProgress: Record<string, BestsellerSummaryProgress> = {
    ...(existing?.summaryProgressById ?? {}),
  };
  if (src.summaryProgressById && typeof src.summaryProgressById === 'object') {
    for (const [bId, itemRaw] of Object.entries(
      src.summaryProgressById as Record<string, unknown>
    ).slice(0, 60)) {
      const cleanBookId = String(bId ?? '').trim().replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64);
      if (!cleanBookId || !itemRaw || typeof itemRaw !== 'object') continue;
      const item = itemRaw as Record<string, unknown>;
      const totalIdeas = Math.max(1, Math.min(12, Math.floor(Number(item.totalIdeas ?? 5) || 5)));
      const completedRaw = Array.isArray(item.completedIdeaIndices) ? item.completedIdeaIndices : [];
      const completed = Array.from(
        new Set(
          completedRaw
            .map((v) => Math.floor(Number(v)))
            .filter((n) => Number.isFinite(n) && n >= 1 && n <= totalIdeas)
        )
      ).sort((a, b) => a - b);
      const pct = Math.max(0, Math.min(100, Math.round((completed.length / totalIdeas) * 100)));
      nextSummaryProgress[cleanBookId] = {
        bookId: cleanBookId,
        completedIdeaIndices: completed,
        totalIdeas,
        progressPct: pct,
        lastIdeaIndex: Math.max(
          1,
          Math.min(totalIdeas, Math.floor(Number(item.lastIdeaIndex ?? 1) || 1))
        ),
        updatedAt:
          typeof item.updatedAt === 'string' && item.updatedAt
            ? item.updatedAt.slice(0, 40)
            : new Date().toISOString(),
      };
    }
  }

  return {
    username: safeUser,
    preferredLanguage,
    progressByBookId: boundedProgress,
    speedByBookId: nextSpeeds,
    bookmarksByBookId: nextBookmarks,
    wantToReadById: nextWantToRead,
    summaryProgressById: nextSummaryProgress,
    updatedAt: new Date().toISOString(),
  };
}

// =========================================================================
// LEARN MODE — Project Gutenberg / Gutendex Chapter-Synced Text + Word Lookup
// Strictly uses REAL public-domain Gutenberg text; NEVER invents text.
// =========================================================================

function normalizeMatchTokens(raw: string): string[] {
  return raw
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 3 && !['the', 'and', 'les', 'des', 'une', 'der', 'die', 'das', 'los', 'las', 'del', 'vol', 'livre', 'book', 'part', 'version'].includes(w));
}

function cleanTitleForGutenbergSearch(title: string): string {
  return title
    .replace(/\([^)]*\)/g, ' ')
    .replace(/,\s*(livre|vol\.?|volume|tome|book|part)\s*\d+.*$/i, '')
    .replace(/\b(version\s*\d+|dramatic\s+reading)\b/gi, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 72);
}

async function findGutenbergBookCandidate(
  title: string,
  author: string,
  targetIso2: string
): Promise<{ id: number; title: string } | null> {
  const cleanTitle = cleanTitleForGutenbergSearch(title);
  const authorLast =
    author && author !== 'Classic Author'
      ? author.split(',')[0].trim().split(/\s+/).pop() ?? ''
      : '';
  const titleTokens = normalizeMatchTokens(cleanTitle);
  const authorTokens = normalizeMatchTokens(authorLast);

  const queries = [
    `${cleanTitle} ${authorLast} l.${targetIso2}`.trim(),
    `${cleanTitle} l.${targetIso2}`.trim(),
  ];

  // Try fast official Project Gutenberg OPDS catalog first
  for (const q of queries) {
    try {
      const url = new URL(GUTENBERG_OPDS_SEARCH);
      url.searchParams.set('query', q);
      const res = await fetch(url.toString(), {
        headers: {
          Accept: 'application/atom+xml,text/xml',
          'User-Agent': 'ANIBEATS-Audiobooks/1.0 (+https://www.gutenberg.org)',
        },
        signal: AbortSignal.timeout(4500),
      });
      if (!res.ok) continue;
      const xml = await res.text();
      const entries = [...xml.matchAll(/<entry>([\s\S]*?)<\/entry>/g)].slice(0, 8);
      for (const m of entries) {
        const block = m[1];
        const idMatch = block.match(/\/ebooks\/(\d+)\.opds/);
        const titleMatch = block.match(/<title>([^<]+)<\/title>/);
        const authorMatch = block.match(/<name>([^<]+)<\/name>/);
        if (!idMatch?.[1] || !titleMatch?.[1]) continue;
        const candId = Number(idMatch[1]);
        const candTitle = stripHtmlToCleanText(titleMatch[1], 140);
        const candAuthor = stripHtmlToCleanText(authorMatch?.[1] ?? '', 80);
        const candTokens = new Set([
          ...normalizeMatchTokens(candTitle),
          ...normalizeMatchTokens(candAuthor),
        ]);
        const titleHits = titleTokens.filter((t) => candTokens.has(t)).length;
        const authorHits = authorTokens.filter((t) => candTokens.has(t)).length;
        if (candId > 0 && (titleHits >= 1 || (authorHits >= 1 && titleTokens.length <= 1))) {
          return { id: candId, title: candTitle };
        }
      }
    } catch {
      // try next query / Gutendex fallback
    }
  }

  // Fallback to Gutendex API with explicit languages filter
  try {
    const url = new URL(GUTENDEX_BASE);
    url.searchParams.set('languages', targetIso2);
    url.searchParams.set('search', `${cleanTitle} ${authorLast}`.trim());
    const res = await fetch(url.toString(), {
      headers: { Accept: 'application/json' },
      signal: AbortSignal.timeout(4000),
    });
    if (res.ok) {
      const json = (await res.json()) as {
        results?: Array<{ id?: number; title?: string; authors?: Array<{ name?: string }> }>;
      };
      for (const item of (json.results ?? []).slice(0, 5)) {
        if (!item.id || !item.title) continue;
        const candTokens = new Set([
          ...normalizeMatchTokens(item.title),
          ...normalizeMatchTokens(item.authors?.[0]?.name ?? ''),
        ]);
        if (
          titleTokens.some((t) => candTokens.has(t)) ||
          (authorTokens.length > 0 && authorTokens.some((t) => candTokens.has(t)))
        ) {
          return { id: item.id, title: stripHtmlToCleanText(item.title, 140) };
        }
      }
    }
  } catch {
    // no Gutenberg match
  }

  return null;
}

/**
 * Fetch real UTF-8 plain text strictly from official www.gutenberg.org using validated numeric eBook ID.
 */
async function fetchGutenbergPlainText(gutenbergId: number): Promise<string | null> {
  if (!Number.isInteger(gutenbergId) || gutenbergId <= 0 || gutenbergId > 9_999_999) {
    return null;
  }
  const candidateUrls = [
    `https://www.gutenberg.org/ebooks/${gutenbergId}.txt.utf-8`,
    `https://www.gutenberg.org/cache/epub/${gutenbergId}/pg${gutenbergId}.txt`,
  ];

  for (const rawUrl of candidateUrls) {
    try {
      const res = await fetch(rawUrl, {
        headers: {
          Accept: 'text/plain; charset=utf-8',
          'User-Agent': 'ANIBEATS-Audiobooks/1.0 (+https://www.gutenberg.org)',
        },
        signal: AbortSignal.timeout(5500),
      });
      if (!res.ok) continue;
      const ct = (res.headers.get('content-type') || '').toLowerCase();
      if (ct.includes('text/html')) continue;
      const text = await res.text();
      if (text && text.length > 400) {
        return text.slice(0, 950_000);
      }
    } catch {
      // try next URL
    }
  }
  return null;
}

function stripGutenbergBoilerplate(rawText: string): string {
  const normalized = rawText.replace(/\r\n/g, '\n');
  const startMatch = normalized.match(/\*\*\*\s*START OF (?:THE|THIS) PROJECT GUTENBERG[\s\S]*?\*\*\*/i);
  const endMatch = normalized.match(/\*\*\*\s*END OF (?:THE|THIS) PROJECT GUTENBERG/i);
  const startIdx = startMatch && typeof startMatch.index === 'number'
    ? startMatch.index + startMatch[0].length
    : 0;
  const endIdx = endMatch && typeof endMatch.index === 'number' && endMatch.index > startIdx
    ? endMatch.index
    : normalized.length;
  return normalized.slice(startIdx, endIdx).trim();
}

function splitGutenbergTextIntoChapters(
  cleanBody: string,
  audioChapters: AudiobookChapter[]
): AudiobookLearnChapterText[] {
  const targetCount = Math.max(1, Math.min(80, audioChapters.length || 1));

  // Try splitting on explicit CHAPTER / CHAPITRE / BOOK / FABLE / CAPITOLO / KAPITEL / CAPÍTULO markers
  const headingRegex =
    /\n{2,}(?:CHAPTER|CHAPITRE|KAPITEL|CAP[IÍ]TULO|CAPITOLO|BOOK|LIVRE|FABLE|ACT|PART|STORY|LETTER)\s+[A-Z0-9IVXLCDM]+[^\n]{0,80}\n/gi;
  const matches = [...cleanBody.matchAll(headingRegex)];

  const rawSegments: Array<{ heading: string; text: string }> = [];
  if (matches.length >= 2 && matches.length <= targetCount * 3) {
    for (let i = 0; i < matches.length; i++) {
      const start = matches[i].index ?? 0;
      const end = i + 1 < matches.length ? (matches[i + 1].index ?? cleanBody.length) : cleanBody.length;
      const chunk = cleanBody.slice(start, end).trim();
      const lines = chunk.split('\n');
      const heading = stripHtmlToCleanText(lines[0], 100);
      const body = lines.slice(1).join('\n').trim();
      if (body.length > 60) {
        rawSegments.push({ heading, text: body });
      }
    }
  }

  const toParagraphs = (text: string): string[] =>
    text
      .split(/\n{2,}/)
      .map((p) => p.replace(/\s+/g, ' ').trim())
      .filter((p) => p.length > 12)
      .slice(0, 45);

  if (rawSegments.length >= Math.max(2, Math.floor(targetCount * 0.5))) {
    return audioChapters.slice(0, 80).map((ch, idx) => {
      const segIdx = Math.min(
        rawSegments.length - 1,
        Math.floor((idx * rawSegments.length) / Math.max(1, audioChapters.length))
      );
      const seg = rawSegments[segIdx];
      return {
        chapterIndex: idx,
        heading: seg.heading || ch.title,
        paragraphs: toParagraphs(seg.text),
      };
    });
  }

  // Otherwise split real Gutenberg paragraphs proportionally across the audiobook's chapters
  const allParagraphs = cleanBody
    .split(/\n{2,}/)
    .map((p) => p.replace(/\s+/g, ' ').trim())
    .filter((p) => p.length > 20);

  if (allParagraphs.length === 0) return [];

  const perChapter = Math.max(1, Math.ceil(allParagraphs.length / targetCount));
  return audioChapters.slice(0, 80).map((ch, idx) => {
    const start = idx * perChapter;
    const slice = allParagraphs.slice(start, start + Math.min(perChapter, 40));
    return {
      chapterIndex: idx,
      heading: ch.title,
      paragraphs: slice.length > 0 ? slice : allParagraphs.slice(0, 12),
    };
  });
}

export async function getAudiobookLearnText(opts: {
  bookId: string;
  targetLanguage?: string;
}): Promise<AudiobookLearnTextResponse> {
  const startedAt = Date.now();
  const cleanId = String(opts.bookId ?? '').trim();
  const targetLang = normalizeAudiobookLanguage(opts.targetLanguage || 'English');
  const targetIso2 = getLanguageIso2(targetLang);

  if (!isValidAudiobookId(cleanId)) {
    return {
      available: false,
      bookId: cleanId,
      audioLanguage: 'Unknown',
      textLanguage: targetLang,
      chapters: [],
      reason: 'Text not available, audio only',
      cached: false,
      elapsedMs: Date.now() - startedAt,
    };
  }

  const cacheKey = `${CACHE_PREFIX_LEARN_TEXT}${cleanId}:${targetIso2}`;
  const cached = await redisGetJson<AudiobookLearnTextResponse>(cacheKey);
  if (cached) {
    return { ...cached, cached: true, elapsedMs: Date.now() - startedAt };
  }

  return withSingleFlight(cacheKey, async (): Promise<AudiobookLearnTextResponse> => {
    const book = await getAudiobookDetail(cleanId);
    if (!book) {
      return {
        available: false,
        bookId: cleanId,
        audioLanguage: 'Unknown',
        textLanguage: targetLang,
        chapters: [],
        reason: 'Text not available, audio only',
        cached: false,
        elapsedMs: Date.now() - startedAt,
      };
    }

    // 1. Check if book already has a direct Gutenberg ID when target language matches book language
    let candidate: { id: number; title: string } | null = null;
    const bookIso2 = getLanguageIso2(book.language);
    if (bookIso2 === targetIso2 && book.gutenbergUrl) {
      const m = book.gutenbergUrl.match(/gutenberg\.org\/(?:ebooks|etext)\/(\d+)/i);
      if (m?.[1]) {
        candidate = { id: Number(m[1]), title: book.title };
      }
    }

    // 2. Search Project Gutenberg / Gutendex specifically for the user's target language!
    if (!candidate) {
      candidate = await findGutenbergBookCandidate(book.title, book.author, targetIso2);
    }

    if (!candidate) {
      const notFound: AudiobookLearnTextResponse = {
        available: false,
        bookId: cleanId,
        audioLanguage: book.language,
        textLanguage: targetLang,
        chapters: [],
        reason: 'Text not available, audio only',
        cached: false,
        elapsedMs: Date.now() - startedAt,
      };
      void redisSetJson(cacheKey, notFound, 6 * 3600).catch(() => {});
      return notFound;
    }

    const rawText = await fetchGutenbergPlainText(candidate.id);
    if (!rawText) {
      const notFound: AudiobookLearnTextResponse = {
        available: false,
        bookId: cleanId,
        audioLanguage: book.language,
        textLanguage: targetLang,
        chapters: [],
        reason: 'Text not available, audio only',
        cached: false,
        elapsedMs: Date.now() - startedAt,
      };
      void redisSetJson(cacheKey, notFound, 6 * 3600).catch(() => {});
      return notFound;
    }

    const cleanBody = stripGutenbergBoilerplate(rawText);
    const chapters = splitGutenbergTextIntoChapters(cleanBody, book.chapters);

    if (chapters.length === 0) {
      const notFound: AudiobookLearnTextResponse = {
        available: false,
        bookId: cleanId,
        audioLanguage: book.language,
        textLanguage: targetLang,
        chapters: [],
        reason: 'Text not available, audio only',
        cached: false,
        elapsedMs: Date.now() - startedAt,
      };
      return notFound;
    }

    const payload: AudiobookLearnTextResponse = {
      available: true,
      bookId: cleanId,
      audioLanguage: book.language,
      textLanguage: targetLang,
      gutenbergId: candidate.id,
      gutenbergTitle: candidate.title,
      gutenbergUrl: `https://www.gutenberg.org/ebooks/${candidate.id}`,
      sourceLabel: `Project Gutenberg #${candidate.id} · ${targetLang}`,
      chapters,
      cached: false,
      elapsedMs: Date.now() - startedAt,
    };

    void redisSetJson(cacheKey, payload, REDIS_CACHE_TTL_SECONDS).catch(() => {});
    return payload;
  });
}

export async function translateAudiobookWord(opts: {
  word: string;
  fromLang: string;
  toLang: string;
}): Promise<AudiobookWordTranslationResponse> {
  const cleanWord = String(opts.word ?? '')
    .trim()
    .replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, '')
    .slice(0, 48);
  const fromIso = /^[a-z]{2}$/i.test(opts.fromLang)
    ? opts.fromLang.toLowerCase()
    : getLanguageIso2(opts.fromLang);
  const toIso = /^[a-z]{2}$/i.test(opts.toLang)
    ? opts.toLang.toLowerCase()
    : getLanguageIso2(opts.toLang);

  if (!cleanWord || fromIso === toIso) {
    return {
      word: cleanWord,
      translation: cleanWord,
      fromLang: fromIso,
      toLang: toIso,
      cached: true,
    };
  }

  const cacheKey = `${CACHE_PREFIX_WORD_TR}${fromIso}:${toIso}:${cleanWord.toLowerCase()}`;
  const cached = await redisGetJson<AudiobookWordTranslationResponse>(cacheKey);
  if (cached) {
    return { ...cached, cached: true };
  }

  try {
    const url = new URL('https://api.mymemory.translated.net/get');
    url.searchParams.set('q', cleanWord);
    url.searchParams.set('langpair', `${fromIso}|${toIso}`);
    const res = await fetch(url.toString(), {
      headers: { Accept: 'application/json' },
      signal: AbortSignal.timeout(3500),
    });
    if (res.ok) {
      const json = (await res.json()) as {
        responseData?: { translatedText?: string };
      };
      const translated = stripHtmlToCleanText(json.responseData?.translatedText ?? '', 90);
      if (translated) {
        const result: AudiobookWordTranslationResponse = {
          word: cleanWord,
          translation: translated,
          fromLang: fromIso,
          toLang: toIso,
          cached: false,
        };
        void redisSetJson(cacheKey, result, REDIS_CACHE_TTL_SECONDS).catch(() => {});
        return result;
      }
    }
  } catch {
    // fallback cleanly
  }

  return {
    word: cleanWord,
    translation: 'Translation unavailable right now',
    fromLang: fromIso,
    toLang: toIso,
    cached: false,
  };
}
