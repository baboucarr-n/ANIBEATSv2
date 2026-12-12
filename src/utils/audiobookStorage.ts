import {
  AUDIOBOOK_SPEEDS,
  type AudiobookBookmark,
  type AudiobookCategoryKey,
  type AudiobookDetail,
  type AudiobookHomeResponse,
  type AudiobookLearnTextResponse,
  type AudiobookPageResponse,
  type AudiobookProgressItem,
  type AudiobookSpeed,
  type AudiobookUserSyncPayload,
  type AudiobookWordTranslationResponse,
  type BestsellerBook,
  type BestsellerSummaryProgress,
  type WantToReadItem,
} from '../types/audiobooks';
import {
  fetchApiJsonIfAvailable,
  isBackendApiUnavailable,
} from './browserMusicApi';
import {
  fetchAudiobookCategoryInBrowser,
  fetchAudiobookDetailInBrowser,
  fetchAudiobookHomeInBrowser,
  fetchAudiobookLearnTextInBrowser,
  fetchBestsellerDetailInBrowser,
  searchAudiobooksInBrowser,
  translateAudiobookWordInBrowser,
} from './browserAudiobooksApi';

const SYNC_STORAGE_KEY = 'anibeats_audiobooks_sync_v1';
const PREFERRED_LANG_STORAGE_KEY = 'anibeats_ab_lang_v1';
const JSON_CACHE_PREFIX = 'anibeats_ab_cache_v3:';
const CLIENT_CACHE_TTL_MS = 24 * 60 * 60 * 1000;

const wordTranslationMemoryCache = new Map<string, AudiobookWordTranslationResponse>();

export function formatAudiobookTimestamp(totalSec: number): string {
  const safe = Math.max(0, Math.floor(Number(totalSec) || 0));
  const h = Math.floor(safe / 3600);
  const m = Math.floor((safe % 3600) / 60);
  const s = safe % 60;
  if (h > 0) {
    return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }
  return `${m}:${String(s).padStart(2, '0')}`;
}

export function buildAudiobookStreamProxyUrl(rawArchiveUrl: string): string {
  const clean = String(rawArchiveUrl ?? '').trim();
  if (!clean) return '';
  // On static Vercel (no /api/* server), stream Archive MP3 directly in <audio>
  if (isBackendApiUnavailable()) {
    return clean;
  }
  return `/api/audiobooks/stream?url=${encodeURIComponent(clean)}`;
}

export function loadSavedAudiobookLanguage(): string {
  if (typeof window === 'undefined') return 'English';
  try {
    const raw = window.localStorage.getItem(PREFERRED_LANG_STORAGE_KEY);
    return raw && raw.trim() ? raw.trim() : 'English';
  } catch {
    return 'English';
  }
}

export function saveSavedAudiobookLanguage(language: string): void {
  if (typeof window === 'undefined') return;
  try {
    const clean = language && language.trim() ? language.trim() : 'English';
    window.localStorage.setItem(PREFERRED_LANG_STORAGE_KEY, clean);
  } catch {
    // ignore storage quota
  }
}

export function createEmptyAudiobookSync(username = 'guest'): AudiobookUserSyncPayload {
  return {
    username,
    preferredLanguage: loadSavedAudiobookLanguage(),
    progressByBookId: {},
    speedByBookId: {},
    bookmarksByBookId: {},
    wantToReadById: {},
    summaryProgressById: {},
    updatedAt: new Date().toISOString(),
  };
}

export function loadLocalAudiobookSync(username = 'guest'): AudiobookUserSyncPayload {
  if (typeof window === 'undefined') return createEmptyAudiobookSync(username);
  try {
    const raw = window.localStorage.getItem(SYNC_STORAGE_KEY);
    if (!raw) return createEmptyAudiobookSync(username);
    const parsed = JSON.parse(raw) as Partial<AudiobookUserSyncPayload>;
    const preferredLanguage =
      typeof parsed.preferredLanguage === 'string' && parsed.preferredLanguage.trim()
        ? parsed.preferredLanguage.trim()
        : loadSavedAudiobookLanguage();
    return {
      username: username || parsed.username || 'guest',
      preferredLanguage,
      progressByBookId:
        parsed.progressByBookId && typeof parsed.progressByBookId === 'object'
          ? parsed.progressByBookId
          : {},
      speedByBookId:
        parsed.speedByBookId && typeof parsed.speedByBookId === 'object'
          ? parsed.speedByBookId
          : {},
      bookmarksByBookId:
        parsed.bookmarksByBookId && typeof parsed.bookmarksByBookId === 'object'
          ? parsed.bookmarksByBookId
          : {},
      wantToReadById:
        parsed.wantToReadById && typeof parsed.wantToReadById === 'object'
          ? parsed.wantToReadById
          : {},
      summaryProgressById:
        parsed.summaryProgressById && typeof parsed.summaryProgressById === 'object'
          ? parsed.summaryProgressById
          : {},
      updatedAt: typeof parsed.updatedAt === 'string' ? parsed.updatedAt : new Date().toISOString(),
    };
  } catch {
    return createEmptyAudiobookSync(username);
  }
}

export function saveLocalAudiobookSync(sync: AudiobookUserSyncPayload): void {
  if (typeof window === 'undefined') return;
  try {
    if (sync.preferredLanguage) {
      saveSavedAudiobookLanguage(sync.preferredLanguage);
    }
    window.localStorage.setItem(SYNC_STORAGE_KEY, JSON.stringify(sync));
  } catch {
    // ignore storage quota
  }
}

export function setLocalAudiobookLanguage(
  sync: AudiobookUserSyncPayload,
  language: string
): AudiobookUserSyncPayload {
  const clean = language && language.trim() ? language.trim() : 'English';
  const next: AudiobookUserSyncPayload = {
    ...sync,
    preferredLanguage: clean,
    updatedAt: new Date().toISOString(),
  };
  saveLocalAudiobookSync(next);
  return next;
}

export function getSavedBookSpeed(sync: AudiobookUserSyncPayload, bookId: string): AudiobookSpeed {
  const raw = sync.speedByBookId[bookId] ?? sync.progressByBookId[bookId]?.speed ?? 1;
  return (AUDIOBOOK_SPEEDS as readonly number[]).includes(raw) ? (raw as AudiobookSpeed) : 1;
}

export function getContinueListeningBooks(sync: AudiobookUserSyncPayload): AudiobookProgressItem[] {
  return Object.values(sync.progressByBookId)
    .filter((item) => item && item.bookId && item.totalBookPositionSec >= 0)
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
    .slice(0, 12);
}

export function upsertLocalAudiobookProgress(
  sync: AudiobookUserSyncPayload,
  item: AudiobookProgressItem
): AudiobookUserSyncPayload {
  const next: AudiobookUserSyncPayload = {
    ...sync,
    progressByBookId: {
      ...sync.progressByBookId,
      [item.bookId]: item,
    },
    speedByBookId: {
      ...sync.speedByBookId,
      [item.bookId]: item.speed,
    },
    updatedAt: new Date().toISOString(),
  };
  saveLocalAudiobookSync(next);
  return next;
}

export function upsertLocalAudiobookBookmark(
  sync: AudiobookUserSyncPayload,
  bookmark: AudiobookBookmark
): AudiobookUserSyncPayload {
  const existing = sync.bookmarksByBookId[bookmark.bookId] ?? [];
  // Keep only the single latest auto-pause bookmark per book (Voice-style clean auto-bookmark), plus manual bookmarks
  const filtered = bookmark.isAutoPause
    ? existing.filter((b) => !b.isAutoPause)
    : existing.filter((b) => b.id !== bookmark.id);
  const nextList = [bookmark, ...filtered].slice(0, 20);
  const next: AudiobookUserSyncPayload = {
    ...sync,
    bookmarksByBookId: {
      ...sync.bookmarksByBookId,
      [bookmark.bookId]: nextList,
    },
    updatedAt: new Date().toISOString(),
  };
  saveLocalAudiobookSync(next);
  return next;
}

export function removeLocalAudiobookBookmark(
  sync: AudiobookUserSyncPayload,
  bookId: string,
  bookmarkId: string
): AudiobookUserSyncPayload {
  const existing = sync.bookmarksByBookId[bookId] ?? [];
  const next: AudiobookUserSyncPayload = {
    ...sync,
    bookmarksByBookId: {
      ...sync.bookmarksByBookId,
      [bookId]: existing.filter((b) => b.id !== bookmarkId),
    },
    updatedAt: new Date().toISOString(),
  };
  saveLocalAudiobookSync(next);
  return next;
}

export function removeLocalAudiobookContinue(
  sync: AudiobookUserSyncPayload,
  bookId: string
): AudiobookUserSyncPayload {
  const copy = { ...sync.progressByBookId };
  delete copy[bookId];
  const next: AudiobookUserSyncPayload = {
    ...sync,
    progressByBookId: copy,
    updatedAt: new Date().toISOString(),
  };
  saveLocalAudiobookSync(next);
  return next;
}

export function getWantToReadList(sync: AudiobookUserSyncPayload): WantToReadItem[] {
  return Object.values(sync.wantToReadById ?? {})
    .filter((item) => item && item.bookId && item.title)
    .sort((a, b) => b.savedAt.localeCompare(a.savedAt));
}

export function toggleLocalWantToRead(
  sync: AudiobookUserSyncPayload,
  book: BestsellerBook | WantToReadItem
): { sync: AudiobookUserSyncPayload; saved: boolean } {
  const bookId = 'bookId' in book ? book.bookId : book.id;
  const current = { ...(sync.wantToReadById ?? {}) };
  let saved = false;
  if (current[bookId]) {
    delete current[bookId];
    saved = false;
  } else {
    current[bookId] = {
      bookId,
      title: book.title,
      author: book.author,
      coverUrl: book.coverUrl || '',
      category: book.category || 'Bestseller',
      year: book.year || 2020,
      isPublicDomainEdition: book.isPublicDomainEdition,
      editionLabel: book.editionLabel,
      savedAt: new Date().toISOString(),
    };
    saved = true;
  }
  const next: AudiobookUserSyncPayload = {
    ...sync,
    wantToReadById: current,
    updatedAt: new Date().toISOString(),
  };
  saveLocalAudiobookSync(next);
  return { sync: next, saved };
}

export function toggleLocalSummaryIdeaRead(
  sync: AudiobookUserSyncPayload,
  book: BestsellerBook,
  ideaIndex: number
): AudiobookUserSyncPayload {
  const totalIdeas = Math.max(1, book.summaryIdeas.length);
  const existing = sync.summaryProgressById?.[book.id];
  const prevSet = new Set<number>(existing?.completedIdeaIndices ?? []);
  if (prevSet.has(ideaIndex)) {
    prevSet.delete(ideaIndex);
  } else {
    prevSet.add(ideaIndex);
  }
  const completedIdeaIndices = Array.from(prevSet).sort((a, b) => a - b);
  const progressPct = Math.round((completedIdeaIndices.length / totalIdeas) * 100);
  const nextItem: BestsellerSummaryProgress = {
    bookId: book.id,
    completedIdeaIndices,
    totalIdeas,
    progressPct,
    lastIdeaIndex: ideaIndex,
    updatedAt: new Date().toISOString(),
  };
  const next: AudiobookUserSyncPayload = {
    ...sync,
    summaryProgressById: {
      ...(sync.summaryProgressById ?? {}),
      [book.id]: nextItem,
    },
    updatedAt: new Date().toISOString(),
  };
  saveLocalAudiobookSync(next);
  return next;
}

export async function fetchAudiobookSyncRemote(
  username: string
): Promise<AudiobookUserSyncPayload | null> {
  const data = await fetchApiJsonIfAvailable<{ sync?: AudiobookUserSyncPayload }>(
    `/api/audiobooks/sync?username=${encodeURIComponent(username || 'guest')}`
  );
  return data?.sync ?? null;
}

export async function saveAudiobookSyncRemote(
  sync: AudiobookUserSyncPayload
): Promise<AudiobookUserSyncPayload | null> {
  const data = await fetchApiJsonIfAvailable<{ sync?: AudiobookUserSyncPayload }>(
    '/api/audiobooks/sync',
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: sync.username || 'guest', sync }),
    }
  );
  return data?.sync ?? null;
}

function readBrowserJsonCache<T>(key: string): T | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(`${JSON_CACHE_PREFIX}${key}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { exp: number; data: T };
    if (!parsed || typeof parsed.exp !== 'number' || parsed.exp < Date.now()) {
      window.localStorage.removeItem(`${JSON_CACHE_PREFIX}${key}`);
      return null;
    }
    return parsed.data;
  } catch {
    return null;
  }
}

function writeBrowserJsonCache<T>(key: string, data: T): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(
      `${JSON_CACHE_PREFIX}${key}`,
      JSON.stringify({ exp: Date.now() + CLIENT_CACHE_TTL_MS, data })
    );
  } catch {
    // ignore quota
  }
}

export function getCachedAudiobookHome(language = 'English'): AudiobookHomeResponse | null {
  const langKey = (language || 'English').toLowerCase();
  return readBrowserJsonCache<AudiobookHomeResponse>(`home:${langKey}`);
}

export async function fetchAudiobookHomeApi(language = 'English'): Promise<AudiobookHomeResponse> {
  const cleanLang = language || 'English';
  const serverData = await fetchApiJsonIfAvailable<AudiobookHomeResponse>(
    `/api/audiobooks/home?language=${encodeURIComponent(cleanLang)}`,
    { timeoutMs: 4500 }
  );
  if (serverData && Array.isArray(serverData.featured) && serverData.featured.length > 0) {
    writeBrowserJsonCache(`home:${cleanLang.toLowerCase()}`, serverData);
    return serverData;
  }
  const browserData = await fetchAudiobookHomeInBrowser(cleanLang);
  if (browserData.featured?.length) {
    writeBrowserJsonCache(`home:${cleanLang.toLowerCase()}`, browserData);
  }
  return browserData;
}

export function getCachedAudiobookCategory(
  category: AudiobookCategoryKey,
  page = 1,
  language = 'English'
): AudiobookPageResponse | null {
  const langKey = (language || 'English').toLowerCase();
  return readBrowserJsonCache<AudiobookPageResponse>(`cat:${langKey}:${category}:${page}`);
}

export async function fetchAudiobookCategoryApi(
  category: AudiobookCategoryKey,
  page = 1,
  limit = 20,
  language = 'English'
): Promise<AudiobookPageResponse> {
  const cleanLang = language || 'English';
  const serverData = await fetchApiJsonIfAvailable<AudiobookPageResponse>(
    `/api/audiobooks/categories?category=${encodeURIComponent(category)}&language=${encodeURIComponent(cleanLang)}&page=${page}&limit=${limit}`,
    { timeoutMs: 4500 }
  );
  if (serverData && Array.isArray(serverData.books) && serverData.books.length > 0) {
    writeBrowserJsonCache(`cat:${cleanLang.toLowerCase()}:${category}:${page}`, serverData);
    return serverData;
  }
  const browserData = await fetchAudiobookCategoryInBrowser(category, page, limit, cleanLang);
  if (browserData.books?.length) {
    writeBrowserJsonCache(`cat:${cleanLang.toLowerCase()}:${category}:${page}`, browserData);
  }
  return browserData;
}

export async function searchAudiobooksApi(
  query: string,
  page = 1,
  limit = 20,
  language = 'English',
  signal?: AbortSignal
): Promise<AudiobookPageResponse> {
  const cleanLang = language || 'English';
  const serverData = await fetchApiJsonIfAvailable<AudiobookPageResponse>(
    `/api/audiobooks/search?q=${encodeURIComponent(query)}&language=${encodeURIComponent(cleanLang)}&page=${page}&limit=${limit}`,
    { signal, timeoutMs: 4500 }
  );
  if (serverData && (Array.isArray(serverData.books) || Array.isArray(serverData.bestsellerMatches))) {
    return serverData;
  }
  return searchAudiobooksInBrowser(query, page, limit, cleanLang, signal);
}

export function getCachedAudiobookDetail(bookId: string): AudiobookDetail | null {
  return readBrowserJsonCache<AudiobookDetail>(`book:${bookId}`);
}

export async function fetchAudiobookDetailApi(bookId: string): Promise<AudiobookDetail | null> {
  const serverData = await fetchApiJsonIfAvailable<{ book?: AudiobookDetail }>(
    `/api/audiobooks/${encodeURIComponent(bookId)}`,
    { timeoutMs: 4500 }
  );
  if (serverData?.book && serverData.book.chapters?.length > 0) {
    writeBrowserJsonCache(`book:${bookId}`, serverData.book);
    return serverData.book;
  }
  const browserBook = await fetchAudiobookDetailInBrowser(bookId);
  if (browserBook && browserBook.chapters?.length > 0) {
    writeBrowserJsonCache(`book:${bookId}`, browserBook);
  }
  return browserBook;
}

export async function fetchAudiobookLearnTextApi(
  bookId: string,
  targetLanguage = 'English'
): Promise<AudiobookLearnTextResponse> {
  const cleanLang = targetLanguage || 'English';
  const cacheKey = `learn:${bookId}:${cleanLang.toLowerCase()}`;
  const cached = readBrowserJsonCache<AudiobookLearnTextResponse>(cacheKey);
  if (cached) return cached;

  const serverData = await fetchApiJsonIfAvailable<AudiobookLearnTextResponse>(
    `/api/audiobooks/learn-text?bookId=${encodeURIComponent(bookId)}&targetLang=${encodeURIComponent(cleanLang)}`,
    { timeoutMs: 5000 }
  );
  if (serverData) {
    if (serverData.available && serverData.chapters.length > 0) {
      writeBrowserJsonCache(cacheKey, serverData);
    }
    return serverData;
  }

  const browserLearn = await fetchAudiobookLearnTextInBrowser(bookId, cleanLang);
  if (browserLearn.available && browserLearn.chapters.length > 0) {
    writeBrowserJsonCache(cacheKey, browserLearn);
  }
  return browserLearn;
}

export async function translateAudiobookWordApi(
  word: string,
  fromLang: string,
  toLang: string
): Promise<AudiobookWordTranslationResponse> {
  const cleanWord = word.trim();
  const key = `${fromLang.toLowerCase()}|${toLang.toLowerCase()}|${cleanWord.toLowerCase()}`;
  const mem = wordTranslationMemoryCache.get(key);
  if (mem) return mem;

  const serverData = await fetchApiJsonIfAvailable<AudiobookWordTranslationResponse>(
    `/api/audiobooks/translate-word?word=${encodeURIComponent(cleanWord)}&from=${encodeURIComponent(fromLang)}&to=${encodeURIComponent(toLang)}`,
    { timeoutMs: 3500 }
  );
  if (serverData) {
    wordTranslationMemoryCache.set(key, serverData);
    return serverData;
  }

  const browserRes = await translateAudiobookWordInBrowser(cleanWord, fromLang, toLang);
  wordTranslationMemoryCache.set(key, browserRes);
  return browserRes;
}

export async function fetchBestsellerDetailApi(bookId: string): Promise<BestsellerBook | null> {
  const cacheKey = `bestseller:${bookId}`;
  const cached = readBrowserJsonCache<BestsellerBook>(cacheKey);
  if (cached) return cached;
  const serverData = await fetchApiJsonIfAvailable<{ bestseller?: BestsellerBook }>(
    `/api/audiobooks/bestsellers/${encodeURIComponent(bookId)}`,
    { timeoutMs: 3500 }
  );
  if (serverData?.bestseller) {
    writeBrowserJsonCache(cacheKey, serverData.bestseller);
    return serverData.bestseller;
  }
  const browserMatch = fetchBestsellerDetailInBrowser(bookId);
  if (browserMatch) {
    writeBrowserJsonCache(cacheKey, browserMatch);
  }
  return browserMatch;
}
