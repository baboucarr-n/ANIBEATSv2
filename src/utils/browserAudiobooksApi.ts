import {
  AUDIOBOOK_ALL_LANGUAGES,
  AUDIOBOOK_CATEGORIES,
  type AudiobookCategoryKey,
  type AudiobookChapter,
  type AudiobookDetail,
  type AudiobookHomeResponse,
  type AudiobookLearnChapterText,
  type AudiobookLearnTextResponse,
  type AudiobookPageResponse,
  type AudiobookSummary,
  type AudiobookWordTranslationResponse,
  type BestsellerBook,
} from '../types/audiobooks';
import {
  AUDIOBOOK_FALLBACK_CATALOG,
  AUDIOBOOK_LANGUAGE_COUNTS_FALLBACK,
  CURATED_BESTSELLERS_FALLBACK,
} from '../data/audiobooksFallback';

const LIBRIVOX_BASE = 'https://librivox.org/api/feed/audiobooks/';
const ARCHIVE_ADV_SEARCH = 'https://archive.org/advancedsearch.php';
const ARCHIVE_METADATA_BASE = 'https://archive.org/metadata';
const BROWSER_AB_CACHE_PREFIX = 'anibeats_ab_browser_v1:';
const DAY_MS = 24 * 60 * 60 * 1000;

interface LibriVoxRawAuthor {
  first_name?: string;
  last_name?: string;
}

interface LibriVoxRawSection {
  id?: string;
  section_number?: string;
  title?: string;
  listen_url?: string;
  playtime?: string | number;
}

interface LibriVoxRawBook {
  id?: string;
  title?: string;
  description?: string;
  url_librivox?: string;
  url_iarchive?: string;
  url_text_source?: string;
  language?: string;
  num_sections?: string | number;
  totaltimesecs?: string | number;
  totaltime?: string;
  authors?: LibriVoxRawAuthor[];
  genres?: Array<{ name?: string }>;
  sections?: LibriVoxRawSection[];
}

interface ArchiveSearchDoc {
  identifier?: string;
  title?: string;
  creator?: string | string[];
  language?: string | string[];
  subject?: string | string[];
  description?: string | string[];
  runtime?: string;
}

interface ArchiveFileEntry {
  name?: string;
  source?: string;
  format?: string;
  title?: string;
  track?: string;
  length?: string;
  original?: string;
  creator?: string;
}

const memoryAbCache = new Map<string, { exp: number; data: unknown }>();
let lvJsonpSeq = 0;

function readAbCache<T>(key: string): T | null {
  const fullKey = `${BROWSER_AB_CACHE_PREFIX}${key}`;
  const now = Date.now();
  const mem = memoryAbCache.get(fullKey);
  if (mem && mem.exp > now) return mem.data as T;
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(fullKey);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { exp?: number; data?: T };
    if (!parsed || typeof parsed.exp !== 'number' || parsed.exp <= now || !parsed.data) {
      window.localStorage.removeItem(fullKey);
      return null;
    }
    memoryAbCache.set(fullKey, { exp: parsed.exp, data: parsed.data });
    return parsed.data;
  } catch {
    return null;
  }
}

function writeAbCache<T>(key: string, data: T, ttlMs = DAY_MS): void {
  const fullKey = `${BROWSER_AB_CACHE_PREFIX}${key}`;
  const env = { exp: Date.now() + ttlMs, data };
  memoryAbCache.set(fullKey, env);
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(fullKey, JSON.stringify(env));
  } catch {
    // ignore quota errors cleanly
  }
}

function stripHtml(raw: unknown, maxLen = 420): string {
  const text = String(raw ?? '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/\s+/g, ' ')
    .trim();
  if (text.length <= maxLen) return text;
  return `${text.slice(0, maxLen - 1).trim()}…`;
}

function parseDurationToSec(raw: unknown): number {
  if (typeof raw === 'number' && Number.isFinite(raw)) return Math.max(0, Math.round(raw));
  const str = String(raw ?? '').trim();
  if (!str) return 0;
  if (/^\d+(\.\d+)?$/.test(str)) return Math.max(0, Math.round(Number(str)));
  const parts = str.split(':').map((p) => Number(p));
  if (parts.some((n) => !Number.isFinite(n))) return 0;
  if (parts.length === 3) return Math.round(parts[0] * 3600 + parts[1] * 60 + parts[2]);
  if (parts.length === 2) return Math.round(parts[0] * 60 + parts[1]);
  return 0;
}

function formatTotalTime(sec: number): string {
  const safe = Math.max(0, Math.floor(sec));
  if (safe <= 0) return '1h 00m';
  const h = Math.floor(safe / 3600);
  const m = Math.floor((safe % 3600) / 60);
  if (h > 0) return `${h}h ${String(m).padStart(2, '0')}m`;
  return `${Math.max(1, m)}m`;
}

function extractArchiveIdentifier(urlOrId?: string): string | undefined {
  const raw = String(urlOrId ?? '').trim();
  if (!raw) return undefined;
  const match = raw.match(/archive\.org\/(?:details|download|metadata|services\/img)\/([^/?#]+)/i);
  if (match?.[1]) return decodeURIComponent(match[1]);
  if (/^[a-zA-Z0-9._-]{3,120}$/.test(raw) && !raw.includes('http')) return raw;
  return undefined;
}

function inferLanguageName(rawLang?: string | string[]): string {
  const raw = Array.isArray(rawLang) ? rawLang[0] : rawLang;
  const clean = String(raw ?? '').trim();
  if (!clean) return 'English';
  const low = clean.toLowerCase();
  const matched = AUDIOBOOK_ALL_LANGUAGES.find(
    (opt) =>
      opt.name.toLowerCase() === low ||
      opt.iso2.toLowerCase() === low ||
      opt.archiveCodes.some((c) => c.toLowerCase() === low)
  );
  return matched ? matched.name : clean;
}

function getArchiveLanguageQuery(language: string): string {
  const clean = (language || 'English').trim();
  if (!clean || clean.toLowerCase() === 'all') return '';
  const found = AUDIOBOOK_ALL_LANGUAGES.find(
    (l) => l.name.toLowerCase() === clean.toLowerCase()
  );
  const codes = found?.archiveCodes ?? [clean];
  const clauses = Array.from(new Set([...codes, clean]))
    .filter(Boolean)
    .map((c) => `language:"${c}"`);
  return clauses.length > 0 ? `(${clauses.join(' OR ')})` : '';
}

function inferCategoryKey(genres: string[], title = ''): AudiobookCategoryKey {
  const hay = `${genres.join(' ')} ${title}`.toLowerCase();
  if (/(african|africa|folktale|egypt|ethiopia|zulu|nigeria|gambia|senegal)/i.test(hay)) {
    return 'african-stories';
  }
  if (/(mystery|detective|crime|holmes|suspense|gothic|thriller)/i.test(hay)) {
    return 'mystery';
  }
  if (/(children|juvenile|kids|fairy|fable|wonderland|peter pan|pinocchio)/i.test(hay)) {
    return 'kids';
  }
  if (/(philosophy|stoic|ethics|meditations|art of war|plato|aristotle)/i.test(hay)) {
    return 'philosophy';
  }
  if (/(business|economics|wealth|finance|money|management)/i.test(hay)) {
    return 'business';
  }
  if (/(self-improvement|self-help|mindset|success|habit|emerson|thinketh)/i.test(hay)) {
    return 'self-improvement';
  }
  if (/(religion|bible|gospel|sacred|spiritual|theology|augustine)/i.test(hay)) {
    return 'religion';
  }
  if (/(history|war|revolution|biography|ancient|rome|empire)/i.test(hay)) {
    return 'history';
  }
  return 'classics';
}

function mapLibriVoxRawBook(raw: LibriVoxRawBook): AudiobookSummary | null {
  const idStr = String(raw.id ?? '').trim();
  const title = stripHtml(raw.title, 140);
  if (!idStr || !title) return null;

  const authors = Array.isArray(raw.authors) ? raw.authors : [];
  const author =
    authors
      .map((a) => [a.first_name, a.last_name].filter(Boolean).join(' ').trim())
      .filter(Boolean)
      .join(', ') || 'Public Domain Author';

  const iaId = extractArchiveIdentifier(raw.url_iarchive);
  const totalSec = parseDurationToSec(raw.totaltimesecs) || parseDurationToSec(raw.totaltime) || 3600;
  const numSections = Math.max(1, Number(raw.num_sections) || raw.sections?.length || 1);
  const genres = Array.isArray(raw.genres)
    ? raw.genres.map((g) => String(g.name ?? '').trim()).filter(Boolean)
    : [];
  const language = inferLanguageName(raw.language);

  return {
    id: iaId ? `ia:${iaId}` : `lv:${idStr}`,
    librivoxId: idStr,
    title,
    author,
    description:
      stripHtml(raw.description, 420) ||
      `${title} by ${author}. Public-domain recording via LibriVox & Internet Archive.`,
    coverUrl: iaId ? `https://archive.org/services/img/${encodeURIComponent(iaId)}` : '',
    language,
    totalTimeSec: totalSec,
    totalTimeFormatted: formatTotalTime(totalSec),
    numSections,
    genres: genres.length > 0 ? genres : ['Classics'],
    categoryKey: inferCategoryKey(genres, title),
    archiveIdentifier: iaId,
    librivoxUrl: raw.url_librivox || (iaId ? `https://archive.org/details/${encodeURIComponent(iaId)}` : ''),
    gutenbergUrl: raw.url_text_source || undefined,
    isPublicDomain: true,
    downloadAllowed: true,
    sourceLabel: 'LibriVox · Internet Archive',
  };
}

function mapArchiveDoc(doc: ArchiveSearchDoc, forcedLang?: string): AudiobookSummary | null {
  const iaId = String(doc.identifier ?? '').trim();
  const title = stripHtml(doc.title, 140);
  if (!iaId || !title) return null;

  const creatorRaw = Array.isArray(doc.creator) ? doc.creator[0] : doc.creator;
  const author = stripHtml(creatorRaw || 'LibriVox Volunteer', 90) || 'LibriVox Volunteer';
  const totalSec = parseDurationToSec(doc.runtime) || 3600;
  const subjects = Array.isArray(doc.subject)
    ? doc.subject
    : doc.subject
      ? String(doc.subject).split(/[;,]/)
      : [];
  const genres = subjects.map((s) => s.trim()).filter(Boolean).slice(0, 4);
  const rawDesc = Array.isArray(doc.description) ? doc.description[0] : doc.description;
  const language =
    forcedLang && forcedLang !== 'All'
      ? forcedLang
      : inferLanguageName(doc.language);

  return {
    id: `ia:${iaId}`,
    librivoxId: iaId,
    title,
    author,
    description:
      stripHtml(rawDesc, 400) ||
      `${title} by ${author}. Free public-domain LibriVox recording on Internet Archive.`,
    coverUrl: `https://archive.org/services/img/${encodeURIComponent(iaId)}`,
    language,
    totalTimeSec: totalSec,
    totalTimeFormatted: formatTotalTime(totalSec),
    numSections: 10,
    genres: genres.length > 0 ? genres : ['Classics'],
    categoryKey: inferCategoryKey(genres, title),
    archiveIdentifier: iaId,
    librivoxUrl: `https://archive.org/details/${encodeURIComponent(iaId)}`,
    isPublicDomain: true,
    downloadAllowed: true,
    sourceLabel: 'LibriVox · Internet Archive',
  };
}

function deduplicateBooks(books: AudiobookSummary[]): AudiobookSummary[] {
  const seen = new Set<string>();
  const out: AudiobookSummary[] = [];
  for (const b of books) {
    if (!b?.id || !b.title) continue;
    const key = `${b.title.toLowerCase().replace(/[^a-z0-9]/g, '')}::${b.language.toLowerCase()}`;
    if (seen.has(b.id) || seen.has(key)) continue;
    seen.add(b.id);
    seen.add(key);
    out.push(b);
  }
  return out;
}

function fetchLibriVoxJsonp(params: Record<string, string | number>, timeoutMs = 2600): Promise<LibriVoxRawBook[]> {
  if (typeof document === 'undefined' || typeof window === 'undefined') {
    return Promise.resolve([]);
  }
  return new Promise((resolve) => {
    const cbName = `__anibeatsLvCb_${Date.now()}_${++lvJsonpSeq}`;
    const win = window as unknown as Record<string, unknown>;
    let settled = false;
    const script = document.createElement('script');

    const cleanup = () => {
      try {
        delete win[cbName];
      } catch {
        win[cbName] = undefined;
      }
      if (script.parentNode) script.parentNode.removeChild(script);
    };

    const timer = window.setTimeout(() => {
      if (settled) return;
      settled = true;
      cleanup();
      resolve([]);
    }, timeoutMs);

    win[cbName] = (payload: { books?: LibriVoxRawBook[] | Record<string, LibriVoxRawBook> }) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      cleanup();
      const rawBooks = payload?.books;
      if (Array.isArray(rawBooks)) {
        resolve(rawBooks);
      } else if (rawBooks && typeof rawBooks === 'object') {
        resolve(Object.values(rawBooks));
      } else {
        resolve([]);
      }
    };

    script.onerror = () => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      cleanup();
      resolve([]);
    };

    const sp = new URLSearchParams();
    for (const [k, v] of Object.entries(params)) {
      if (v !== '' && v !== undefined && v !== null) sp.set(k, String(v));
    }
    sp.set('format', 'jsonp');
    sp.set('callback', cbName);
    script.src = `${LIBRIVOX_BASE}?${sp.toString()}`;
    script.async = true;
    (document.head || document.body || document.documentElement).appendChild(script);
  });
}

async function fetchLibriVoxViaAllOrigins(
  params: Record<string, string | number>,
  timeoutMs = 2400,
  signal?: AbortSignal
): Promise<LibriVoxRawBook[]> {
  try {
    const sp = new URLSearchParams();
    for (const [k, v] of Object.entries(params)) {
      if (v !== '' && v !== undefined && v !== null) sp.set(k, String(v));
    }
    sp.set('format', 'json');
    const targetUrl = `${LIBRIVOX_BASE}?${sp.toString()}`;
    const proxyUrl = `https://api.allorigins.win/raw?url=${encodeURIComponent(targetUrl)}`;
    const sig = signal ? AbortSignal.any([signal, AbortSignal.timeout(timeoutMs)]) : AbortSignal.timeout(timeoutMs);
    const res = await fetch(proxyUrl, { signal: sig });
    if (!res.ok) return [];
    const json = (await res.json()) as { books?: LibriVoxRawBook[] | Record<string, LibriVoxRawBook> };
    if (Array.isArray(json.books)) return json.books;
    if (json.books && typeof json.books === 'object') return Object.values(json.books);
    return [];
  } catch {
    return [];
  }
}

async function fetchArchiveLibrivoxSearch(
  query: string,
  page = 1,
  limit = 20,
  language = 'English',
  signal?: AbortSignal
): Promise<{ books: AudiobookSummary[]; totalCount: number }> {
  try {
    const langClause = getArchiveLanguageQuery(language);
    const fullQuery = ['collection:librivoxaudio', 'mediatype:audio', langClause, query]
      .filter(Boolean)
      .join(' AND ');
    const sp = new URLSearchParams({
      q: fullQuery,
      sort: 'downloads desc',
      rows: String(limit),
      page: String(page),
      output: 'json',
    });
    sp.append('fl[]', 'identifier');
    sp.append('fl[]', 'title');
    sp.append('fl[]', 'creator');
    sp.append('fl[]', 'language');
    sp.append('fl[]', 'subject');
    sp.append('fl[]', 'description');
    sp.append('fl[]', 'runtime');

    const sig = signal ? AbortSignal.any([signal, AbortSignal.timeout(3000)]) : AbortSignal.timeout(3000);
    const res = await fetch(`${ARCHIVE_ADV_SEARCH}?${sp.toString()}`, { signal: sig });
    if (!res.ok) return { books: [], totalCount: 0 };
    const json = (await res.json()) as {
      response?: { numFound?: number; docs?: ArchiveSearchDoc[] };
    };
    const docs = Array.isArray(json.response?.docs) ? json.response.docs : [];
    const books = docs
      .map((d) => mapArchiveDoc(d, language === 'All' ? undefined : language))
      .filter((b): b is AudiobookSummary => Boolean(b));
    return {
      books,
      totalCount: Number(json.response?.numFound) || books.length,
    };
  } catch {
    return { books: [], totalCount: 0 };
  }
}

async function fetchLibriVoxBooksInBrowser(
  params: Record<string, string | number>,
  signal?: AbortSignal
): Promise<AudiobookSummary[]> {
  const [jsonpRes, proxyRes] = await Promise.allSettled([
    fetchLibriVoxJsonp(params, 2600),
    fetchLibriVoxViaAllOrigins(params, 2400, signal),
  ]);
  const rawList: LibriVoxRawBook[] = [
    ...(jsonpRes.status === 'fulfilled' ? jsonpRes.value : []),
    ...(proxyRes.status === 'fulfilled' ? proxyRes.value : []),
  ];
  return deduplicateBooks(
    rawList.map(mapLibriVoxRawBook).filter((b): b is AudiobookSummary => Boolean(b))
  );
}

function getLocalCatalogForLanguage(language: string): AudiobookSummary[] {
  const clean = (language || 'English').trim().toLowerCase();
  if (clean === 'all') return AUDIOBOOK_FALLBACK_CATALOG;
  const matches = AUDIOBOOK_FALLBACK_CATALOG.filter(
    (b) => b.language.toLowerCase() === clean
  );
  return matches.length > 0 ? matches : AUDIOBOOK_FALLBACK_CATALOG.filter((b) => b.language === 'English');
}

export async function fetchAudiobookHomeInBrowser(
  language = 'English'
): Promise<AudiobookHomeResponse> {
  const startMs = Date.now();
  const cleanLang = language && language.trim() ? language.trim() : 'English';
  const cacheKey = `home:${cleanLang.toLowerCase()}`;
  const cached = readAbCache<AudiobookHomeResponse>(cacheKey);
  if (cached && cached.featured.length > 0) {
    return { ...cached, cached: true, elapsedMs: Date.now() - startMs };
  }

  const lvParams: Record<string, string | number> = {
    limit: 100,
    extended: 1,
  };
  if (cleanLang !== 'All') {
    lvParams.language = cleanLang;
  }

  const [archiveRes, lvBooks, frenchLearnRes] = await Promise.allSettled([
    fetchArchiveLibrivoxSearch('', 1, 24, cleanLang),
    fetchLibriVoxBooksInBrowser(lvParams),
    fetchArchiveLibrivoxSearch('(subject:fables OR subject:children OR subject:contes)', 1, 10, 'French'),
  ]);

  const archiveBooks = archiveRes.status === 'fulfilled' ? archiveRes.value.books : [];
  const archiveCount = archiveRes.status === 'fulfilled' ? archiveRes.value.totalCount : 0;
  const lvList = lvBooks.status === 'fulfilled' ? lvBooks.value : [];
  const localLangFallback = getLocalCatalogForLanguage(cleanLang);

  const featured = deduplicateBooks([...lvList, ...archiveBooks, ...localLangFallback]).slice(0, 20);

  const learnFrenchFallback = AUDIOBOOK_FALLBACK_CATALOG.filter((b) => b.language === 'French');
  const frenchLive = frenchLearnRes.status === 'fulfilled' ? frenchLearnRes.value.books : [];
  const learnFrenchStories = deduplicateBooks([...frenchLive, ...learnFrenchFallback]).slice(0, 8);

  const africanBilingualStories = deduplicateBooks([
    ...AUDIOBOOK_FALLBACK_CATALOG.filter((b) => b.categoryKey === 'african-stories'),
    ...learnFrenchFallback.slice(0, 2),
  ]).slice(0, 8);

  const languageCounts = { ...AUDIOBOOK_LANGUAGE_COUNTS_FALLBACK };
  if (archiveCount > 0) {
    languageCounts[cleanLang] = Math.max(archiveCount, languageCounts[cleanLang] || 0);
  }

  const response: AudiobookHomeResponse = {
    featured,
    categories: [...AUDIOBOOK_CATEGORIES],
    bestsellers: CURATED_BESTSELLERS_FALLBACK,
    totalPublicDomainCount: 22340,
    activeLanguage: cleanLang,
    activeLanguageCount: languageCounts[cleanLang] ?? featured.length,
    languageCounts,
    learnFrenchStories,
    africanBilingualStories,
    cached: false,
    elapsedMs: Date.now() - startMs,
  };

  if (featured.length > 0) {
    writeAbCache(cacheKey, response, DAY_MS);
  }
  return response;
}

const CATEGORY_ARCHIVE_QUERY: Record<AudiobookCategoryKey, string> = {
  classics: '(subject:literature OR subject:classics OR subject:novel)',
  'african-stories': '(subject:africa OR title:Africa OR title:Congo OR title:Nile OR subject:folklore)',
  history: '(subject:history OR subject:biography)',
  philosophy: '(subject:philosophy OR subject:ethics OR subject:stoicism)',
  mystery: '(subject:mystery OR subject:detective OR subject:crime OR subject:sherlock)',
  'self-improvement': '(subject:self-help OR subject:psychology OR subject:conduct OR title:Success)',
  kids: '(subject:children OR subject:juvenile OR subject:fairy)',
  business: '(subject:economics OR subject:business OR subject:commerce)',
  religion: '(subject:religion OR subject:bible OR subject:spiritual)',
};

export async function fetchAudiobookCategoryInBrowser(
  category: AudiobookCategoryKey,
  page = 1,
  limit = 20,
  language = 'English'
): Promise<AudiobookPageResponse> {
  const startMs = Date.now();
  const cleanLang = language && language.trim() ? language.trim() : 'English';
  const cacheKey = `cat:${cleanLang.toLowerCase()}:${category}:${page}:${limit}`;
  const cached = readAbCache<AudiobookPageResponse>(cacheKey);
  if (cached && cached.books.length > 0) {
    return { ...cached, cached: true, elapsedMs: Date.now() - startMs };
  }

  const archiveRes = await fetchArchiveLibrivoxSearch(
    CATEGORY_ARCHIVE_QUERY[category] ?? '',
    page,
    limit,
    cleanLang
  );
  const localCatMatches =
    page === 1
      ? getLocalCatalogForLanguage(cleanLang).filter(
          (b) => b.categoryKey === category || category === 'classics'
        )
      : [];

  const books = deduplicateBooks([...archiveRes.books, ...localCatMatches]).slice(0, limit);
  const resp: AudiobookPageResponse = {
    books,
    page,
    limit,
    hasMore: archiveRes.books.length >= limit && page < 10,
    category,
    language: cleanLang,
    totalCount: Math.max(archiveRes.totalCount, books.length),
    cached: false,
    elapsedMs: Date.now() - startMs,
  };

  if (books.length > 0) {
    writeAbCache(cacheKey, resp, DAY_MS);
  }
  return resp;
}

function matchBestsellersQuery(query: string): BestsellerBook[] {
  const q = query.trim().toLowerCase();
  if (!q) return [];
  const terms = q.split(/\s+/).filter(Boolean);
  return CURATED_BESTSELLERS_FALLBACK.filter((b) => {
    const hay = `${b.title} ${b.author} ${b.category} ${b.description}`.toLowerCase();
    return terms.every((t) => hay.includes(t));
  });
}

export async function searchAudiobooksInBrowser(
  query: string,
  page = 1,
  limit = 20,
  language = 'English',
  signal?: AbortSignal
): Promise<AudiobookPageResponse> {
  const startMs = Date.now();
  const cleanQ = query.trim();
  const cleanLang = language && language.trim() ? language.trim() : 'English';
  if (!cleanQ) {
    return {
      books: [],
      bestsellerMatches: [],
      page: 1,
      limit,
      hasMore: false,
      query: '',
      language: cleanLang,
      cached: false,
      elapsedMs: 0,
    };
  }

  const cacheKey = `search:${cleanLang.toLowerCase()}:${cleanQ.toLowerCase()}:${page}:${limit}`;
  const cached = readAbCache<AudiobookPageResponse>(cacheKey);
  if (cached) {
    return { ...cached, cached: true, elapsedMs: Date.now() - startMs };
  }

  const lvTitleParams: Record<string, string | number> = {
    title: `^${cleanQ}`,
    limit: 20,
    extended: 1,
  };
  if (cleanLang !== 'All') lvTitleParams.language = cleanLang;

  const lvAuthorParams: Record<string, string | number> = {
    author: cleanQ,
    limit: 15,
    extended: 1,
  };
  if (cleanLang !== 'All') lvAuthorParams.language = cleanLang;

  const [archiveRes, lvTitleRes, lvAuthorRes] = await Promise.allSettled([
    fetchArchiveLibrivoxSearch(
      `(title:(${cleanQ}) OR creator:(${cleanQ}) OR subject:(${cleanQ}))`,
      page,
      limit,
      cleanLang,
      signal
    ),
    page === 1 ? fetchLibriVoxBooksInBrowser(lvTitleParams, signal) : Promise.resolve([]),
    page === 1 ? fetchLibriVoxBooksInBrowser(lvAuthorParams, signal) : Promise.resolve([]),
  ]);

  const terms = cleanQ.toLowerCase().split(/\s+/).filter(Boolean);
  const localMatches =
    page === 1
      ? AUDIOBOOK_FALLBACK_CATALOG.filter((b) => {
          if (cleanLang !== 'All' && b.language.toLowerCase() !== cleanLang.toLowerCase()) {
            return false;
          }
          const hay = `${b.title} ${b.author} ${b.genres.join(' ')}`.toLowerCase();
          return terms.every((t) => hay.includes(t));
        })
      : [];

  const lvTitle = lvTitleRes.status === 'fulfilled' ? lvTitleRes.value : [];
  const lvAuthor = lvAuthorRes.status === 'fulfilled' ? lvAuthorRes.value : [];
  const archiveBooks = archiveRes.status === 'fulfilled' ? archiveRes.value.books : [];

  const merged = deduplicateBooks([...lvTitle, ...lvAuthor, ...archiveBooks, ...localMatches]);
  const paged = merged.slice(0, limit);
  const bestsellerMatches = page === 1 ? matchBestsellersQuery(cleanQ) : [];

  const resp: AudiobookPageResponse = {
    books: paged,
    bestsellerMatches,
    page,
    limit,
    hasMore: archiveBooks.length >= limit && page < 10,
    query: cleanQ,
    language: cleanLang,
    totalCount: Math.max(
      merged.length,
      archiveRes.status === 'fulfilled' ? archiveRes.value.totalCount : 0
    ),
    cached: false,
    elapsedMs: Date.now() - startMs,
  };

  if (paged.length > 0 || bestsellerMatches.length > 0) {
    writeAbCache(cacheKey, resp, DAY_MS);
  }
  return resp;
}

function buildArchiveDownloadUrl(iaId: string, fileName: string): string {
  const safePath = fileName
    .split('/')
    .map((seg) => encodeURIComponent(seg))
    .join('/');
  return `https://archive.org/download/${encodeURIComponent(iaId)}/${safePath}`;
}

export async function fetchAudiobookDetailInBrowser(
  bookId: string
): Promise<AudiobookDetail | null> {
  const cleanId = String(bookId ?? '').trim();
  if (!cleanId) return null;

  const cacheKey = `detail:${cleanId}`;
  const cached = readAbCache<AudiobookDetail>(cacheKey);
  if (cached && cached.chapters.length > 0) return cached;

  const fallbackMatch = AUDIOBOOK_FALLBACK_CATALOG.find(
    (b) => b.id === cleanId || b.archiveIdentifier === cleanId
  );

  let iaId = cleanId.startsWith('ia:')
    ? cleanId.slice(3)
    : fallbackMatch?.archiveIdentifier;
  let lvBook: LibriVoxRawBook | undefined;

  if (!iaId && cleanId.startsWith('lv:')) {
    const lvNumeric = cleanId.slice(3);
    const list = await fetchLibriVoxJsonp({ id: lvNumeric, extended: 1 }, 2600);
    lvBook = list[0];
    if (lvBook?.url_iarchive) {
      iaId = extractArchiveIdentifier(lvBook.url_iarchive);
    }
  } else if (!iaId && /^[a-zA-Z0-9._-]{3,120}$/.test(cleanId)) {
    iaId = cleanId;
  }

  let archiveTitle = fallbackMatch?.title || stripHtml(lvBook?.title || '', 140);
  let archiveAuthor =
    fallbackMatch?.author ||
    (lvBook?.authors
      ?.map((a) => [a.first_name, a.last_name].filter(Boolean).join(' ').trim())
      .filter(Boolean)
      .join(', ') ||
      '');
  let archiveDescription =
    fallbackMatch?.description || stripHtml(lvBook?.description || '', 500);
  let archiveLang =
    fallbackMatch?.language || inferLanguageName(lvBook?.language || 'English');
  const chapters: AudiobookChapter[] = [];

  if (iaId) {
    try {
      const res = await fetch(`${ARCHIVE_METADATA_BASE}/${encodeURIComponent(iaId)}`, {
        signal: AbortSignal.timeout(4500),
      });
      if (res.ok) {
        const meta = (await res.json()) as {
          metadata?: {
            title?: string;
            creator?: string | string[];
            description?: string | string[];
            language?: string | string[];
          };
          files?: ArchiveFileEntry[];
        };

        if (meta.metadata?.title && !archiveTitle) {
          archiveTitle = stripHtml(meta.metadata.title, 140);
        }
        if (meta.metadata?.creator && !archiveAuthor) {
          const c = Array.isArray(meta.metadata.creator)
            ? meta.metadata.creator[0]
            : meta.metadata.creator;
          archiveAuthor = stripHtml(c, 90);
        }
        if (meta.metadata?.description && !archiveDescription) {
          const d = Array.isArray(meta.metadata.description)
            ? meta.metadata.description[0]
            : meta.metadata.description;
          archiveDescription = stripHtml(d, 500);
        }
        if (meta.metadata?.language && !fallbackMatch) {
          archiveLang = inferLanguageName(meta.metadata.language);
        }

        const files = Array.isArray(meta.files) ? meta.files : [];
        const originals = files.filter(
          (f) =>
            f.name &&
            /\.mp3$/i.test(f.name) &&
            !/_64kb\.mp3$/i.test(f.name) &&
            !/_128kb\.mp3$/i.test(f.name)
        );
        const low64 = files.filter((f) => f.name && /_64kb\.mp3$/i.test(f.name));
        const baseCandidates =
          originals.length > 0
            ? originals
            : low64.length > 0
              ? low64
              : files.filter((f) => f.name && /\.mp3$/i.test(f.name));

        baseCandidates.sort((a, b) => {
          const ta = Number(a.track || 0);
          const tb = Number(b.track || 0);
          if (ta > 0 && tb > 0 && ta !== tb) return ta - tb;
          return String(a.name).localeCompare(String(b.name), undefined, { numeric: true });
        });

        let runningStartSec = 0;
        baseCandidates.forEach((file, idx) => {
          const fileName = String(file.name);
          const stem = fileName.replace(/(_64kb|_128kb)?\.mp3$/i, '');
          const lightEntry =
            low64.find(
              (l) =>
                l.original === fileName ||
                l.name?.replace(/_64kb\.mp3$/i, '') === stem
            ) ?? file;

          const highUrl = buildArchiveDownloadUrl(iaId!, fileName);
          const lightUrl = buildArchiveDownloadUrl(iaId!, String(lightEntry.name || fileName));
          const durSec = parseDurationToSec(file.length) || 480;

          chapters.push({
            id: `${cleanId}:ch:${idx + 1}`,
            bookId: cleanId,
            sectionNumber: idx + 1,
            title:
              stripHtml(file.title, 100) ||
              `Chapter ${idx + 1}`,
            durationSec: durSec,
            bookStartSec: runningStartSec,
            audioUrlLight: lightUrl,
            audioUrlHigh: highUrl,
            reader: stripHtml(file.creator, 60) || undefined,
          });
          runningStartSec += durSec;
        });
      }
    } catch {
      // ignore metadata timeout and fallback to LibriVox sections if present
    }
  }

  // Fallback to LibriVox RSS/sections if Archive metadata didn't yield chapters
  if (chapters.length === 0 && Array.isArray(lvBook?.sections) && lvBook.sections.length > 0) {
    let runningStart = 0;
    lvBook.sections.forEach((sec, idx) => {
      const url = sec.listen_url?.trim();
      if (!url) return;
      const dur = parseDurationToSec(sec.playtime) || 480;
      chapters.push({
        id: `${cleanId}:ch:${idx + 1}`,
        bookId: cleanId,
        sectionNumber: Number(sec.section_number) || idx + 1,
        title: stripHtml(sec.title, 100) || `Section ${idx + 1}`,
        durationSec: dur,
        bookStartSec: runningStart,
        audioUrlLight: url,
        audioUrlHigh: url,
      });
      runningStart += dur;
    });
  }

  if (chapters.length === 0) return null;

  const totalSec = chapters.reduce((acc, c) => acc + c.durationSec, 0);
  const detail: AudiobookDetail = {
    id: cleanId,
    librivoxId: fallbackMatch?.librivoxId || lvBook?.id || iaId || cleanId,
    title: archiveTitle || 'Public Domain Audiobook',
    author: archiveAuthor || 'LibriVox Volunteer',
    description:
      archiveDescription ||
      'Free public-domain audiobook streamed directly from Internet Archive.',
    coverUrl:
      fallbackMatch?.coverUrl ||
      (iaId ? `https://archive.org/services/img/${encodeURIComponent(iaId)}` : ''),
    language: archiveLang,
    totalTimeSec: totalSec,
    totalTimeFormatted: formatTotalTime(totalSec),
    numSections: chapters.length,
    genres: fallbackMatch?.genres ?? ['Classics'],
    categoryKey: fallbackMatch?.categoryKey ?? 'classics',
    archiveIdentifier: iaId,
    librivoxUrl:
      fallbackMatch?.librivoxUrl ||
      lvBook?.url_librivox ||
      (iaId ? `https://archive.org/details/${encodeURIComponent(iaId)}` : ''),
    gutenbergUrl: lvBook?.url_text_source || undefined,
    gutenbergTextUrl: lvBook?.url_text_source || undefined,
    isPublicDomain: true,
    downloadAllowed: true,
    sourceLabel: 'LibriVox · Internet Archive',
    chapters,
    descriptionSource: 'librivox',
    coverSource: iaId ? 'archive' : 'fallback',
  };

  writeAbCache(cacheKey, detail, DAY_MS);
  return detail;
}

export async function fetchAudiobookLearnTextInBrowser(
  bookId: string,
  targetLanguage = 'English'
): Promise<AudiobookLearnTextResponse> {
  const startMs = Date.now();
  const detail = await fetchAudiobookDetailInBrowser(bookId);
  if (!detail) {
    return {
      available: false,
      bookId,
      audioLanguage: 'Unknown',
      textLanguage: targetLanguage,
      chapters: [],
      reason: 'Text not available, audio only',
      cached: false,
      elapsedMs: Date.now() - startMs,
    };
  }

  const langOpt = AUDIOBOOK_ALL_LANGUAGES.find(
    (l) => l.name.toLowerCase() === targetLanguage.toLowerCase()
  );
  const iso2 = langOpt?.iso2 ?? 'en';

  try {
    const q = `${detail.title.split('(')[0].trim()} ${detail.author.split(',')[0].trim()}`;
    const res = await fetch(
      `https://gutendex.com/books/?search=${encodeURIComponent(q)}&languages=${encodeURIComponent(iso2)}`,
      { signal: AbortSignal.timeout(4000) }
    );
    if (!res.ok) {
      throw new Error('Gutendex unavailable');
    }
    const data = (await res.json()) as {
      results?: Array<{
        id?: number;
        title?: string;
        formats?: Record<string, string>;
      }>;
    };
    const match = data.results?.[0];
    const txtUrl =
      match?.formats?.['text/plain; charset=utf-8'] ||
      match?.formats?.['text/plain; charset=us-ascii'] ||
      match?.formats?.['text/plain'];

    if (!match || !txtUrl) {
      return {
        available: false,
        bookId,
        audioLanguage: detail.language,
        textLanguage: targetLanguage,
        chapters: [],
        reason: 'Text not available, audio only',
        cached: false,
        elapsedMs: Date.now() - startMs,
      };
    }

    // Fetch raw Gutenberg text via CORS-open proxy if needed
    const textRes = await fetch(
      `https://api.allorigins.win/raw?url=${encodeURIComponent(txtUrl)}`,
      { signal: AbortSignal.timeout(5000) }
    ).catch(() => null);

    if (!textRes || !textRes.ok) {
      return {
        available: false,
        bookId,
        audioLanguage: detail.language,
        textLanguage: targetLanguage,
        gutenbergId: match.id,
        gutenbergTitle: match.title,
        gutenbergUrl: `https://www.gutenberg.org/ebooks/${match.id}`,
        chapters: [],
        reason: 'Text not available, audio only',
        cached: false,
        elapsedMs: Date.now() - startMs,
      };
    }

    const rawText = (await textRes.text()).replace(/\r\n/g, '\n');
    const cleanBody = rawText.slice(0, 90000);
    const paras = cleanBody
      .split(/\n{2,}/)
      .map((p) => p.replace(/\s+/g, ' ').trim())
      .filter((p) => p.length > 25);

    if (paras.length < 3) {
      return {
        available: false,
        bookId,
        audioLanguage: detail.language,
        textLanguage: targetLanguage,
        chapters: [],
        reason: 'Text not available, audio only',
        cached: false,
        elapsedMs: Date.now() - startMs,
      };
    }

    const numCh = Math.max(1, Math.min(detail.chapters.length || 5, 12));
    const perCh = Math.max(3, Math.ceil(paras.length / numCh));
    const chapters: AudiobookLearnChapterText[] = [];
    for (let i = 0; i < numCh; i++) {
      const slice = paras.slice(i * perCh, (i + 1) * perCh);
      if (slice.length === 0) break;
      chapters.push({
        chapterIndex: i,
        heading: detail.chapters[i]?.title || `Chapter ${i + 1}`,
        paragraphs: slice.slice(0, 25),
      });
    }

    return {
      available: chapters.length > 0,
      bookId,
      audioLanguage: detail.language,
      textLanguage: targetLanguage,
      gutenbergId: match.id,
      gutenbergTitle: match.title,
      gutenbergUrl: `https://www.gutenberg.org/ebooks/${match.id}`,
      sourceLabel: 'Project Gutenberg · Gutendex',
      chapters,
      cached: false,
      elapsedMs: Date.now() - startMs,
    };
  } catch {
    return {
      available: false,
      bookId,
      audioLanguage: detail.language,
      textLanguage: targetLanguage,
      chapters: [],
      reason: 'Text not available, audio only',
      cached: false,
      elapsedMs: Date.now() - startMs,
    };
  }
}

export async function translateAudiobookWordInBrowser(
  word: string,
  fromLang: string,
  toLang: string
): Promise<AudiobookWordTranslationResponse> {
  const cleanWord = word.trim();
  const findIso = (name: string) =>
    AUDIOBOOK_ALL_LANGUAGES.find((l) => l.name.toLowerCase() === name.toLowerCase())?.iso2 ||
    'en';
  const fromIso = findIso(fromLang);
  const toIso = findIso(toLang);
  try {
    const res = await fetch(
      `https://api.mymemory.translated.net/get?q=${encodeURIComponent(cleanWord)}&langpair=${encodeURIComponent(`${fromIso}|${toIso}`)}`,
      { signal: AbortSignal.timeout(2500) }
    );
    if (!res.ok) throw new Error('translate failed');
    const json = (await res.json()) as {
      responseData?: { translatedText?: string };
    };
    const translated = json.responseData?.translatedText?.trim() || cleanWord;
    return {
      word: cleanWord,
      translation: translated,
      fromLang,
      toLang,
      cached: false,
    };
  } catch {
    return {
      word: cleanWord,
      translation: cleanWord,
      fromLang,
      toLang,
      cached: false,
    };
  }
}

export function fetchBestsellerDetailInBrowser(bookId: string): BestsellerBook | null {
  return (
    CURATED_BESTSELLERS_FALLBACK.find((b) => b.id === bookId || b.slug === bookId) ?? null
  );
}
