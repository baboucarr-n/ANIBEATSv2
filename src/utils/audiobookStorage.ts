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
  try {
    const res = await fetch(`/api/audiobooks/sync?username=${encodeURIComponent(username || 'guest')}`);
    if (!res.ok) return null;
    const data = (await res.json()) as { sync?: AudiobookUserSyncPayload };
    return data.sync ?? null;
  } catch {
    return null;
  }
}

export async function saveAudiobookSyncRemote(
  sync: AudiobookUserSyncPayload
): Promise<AudiobookUserSyncPayload | null> {
  try {
    const res = await fetch('/api/audiobooks/sync', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: sync.username || 'guest', sync }),
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { sync?: AudiobookUserSyncPayload };
    return data.sync ?? null;
  } catch {
    return null;
  }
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
  const res = await fetch(`/api/audiobooks/home?language=${encodeURIComponent(cleanLang)}`);
  if (!res.ok) throw new Error('Failed to load audiobooks home');
  const data = (await res.json()) as AudiobookHomeResponse;
  if (data.featured?.length) {
    writeBrowserJsonCache(`home:${cleanLang.toLowerCase()}`, data);
  }
  return data;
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
  const res = await fetch(
    `/api/audiobooks/categories?category=${encodeURIComponent(category)}&language=${encodeURIComponent(cleanLang)}&page=${page}&limit=${limit}`
  );
  if (!res.ok) throw new Error('Failed to load category audiobooks');
  const data = (await res.json()) as AudiobookPageResponse;
  if (data.books?.length) {
    writeBrowserJsonCache(`cat:${cleanLang.toLowerCase()}:${category}:${page}`, data);
  }
  return data;
}

export async function searchAudiobooksApi(
  query: string,
  page = 1,
  limit = 20,
  language = 'English',
  signal?: AbortSignal
): Promise<AudiobookPageResponse> {
  const cleanLang = language || 'English';
  const res = await fetch(
    `/api/audiobooks/search?q=${encodeURIComponent(query)}&language=${encodeURIComponent(cleanLang)}&page=${page}&limit=${limit}`,
    { signal }
  );
  if (!res.ok) throw new Error('Failed to search audiobooks');
  return (await res.json()) as AudiobookPageResponse;
}

export function getCachedAudiobookDetail(bookId: string): AudiobookDetail | null {
  return readBrowserJsonCache<AudiobookDetail>(`book:${bookId}`);
}

export async function fetchAudiobookDetailApi(bookId: string): Promise<AudiobookDetail | null> {
  const res = await fetch(`/api/audiobooks/${encodeURIComponent(bookId)}`);
  if (!res.ok) return null;
  const data = (await res.json()) as { book?: AudiobookDetail };
  if (data.book) writeBrowserJsonCache(`book:${bookId}`, data.book);
  return data.book ?? null;
}

export async function fetchAudiobookLearnTextApi(
  bookId: string,
  targetLanguage = 'English'
): Promise<AudiobookLearnTextResponse> {
  const cleanLang = targetLanguage || 'English';
  const cacheKey = `learn:${bookId}:${cleanLang.toLowerCase()}`;
  const cached = readBrowserJsonCache<AudiobookLearnTextResponse>(cacheKey);
  if (cached) return cached;

  const res = await fetch(
    `/api/audiobooks/learn-text?bookId=${encodeURIComponent(bookId)}&targetLang=${encodeURIComponent(cleanLang)}`
  );
  if (!res.ok) {
    return {
      available: false,
      bookId,
      audioLanguage: 'Unknown',
      textLanguage: cleanLang,
      chapters: [],
      reason: 'Text not available, audio only',
      cached: false,
      elapsedMs: 0,
    };
  }
  const data = (await res.json()) as AudiobookLearnTextResponse;
  if (data.available && data.chapters.length > 0) {
    writeBrowserJsonCache(cacheKey, data);
  }
  return data;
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

  const res = await fetch(
    `/api/audiobooks/translate-word?word=${encodeURIComponent(cleanWord)}&from=${encodeURIComponent(fromLang)}&to=${encodeURIComponent(toLang)}`
  );
  if (!res.ok) {
    return {
      word: cleanWord,
      translation: cleanWord,
      fromLang,
      toLang,
      cached: false,
    };
  }
  const data = (await res.json()) as AudiobookWordTranslationResponse;
  wordTranslationMemoryCache.set(key, data);
  return data;
}

export async function fetchBestsellerDetailApi(bookId: string): Promise<BestsellerBook | null> {
  const cacheKey = `bestseller:${bookId}`;
  const cached = readBrowserJsonCache<BestsellerBook>(cacheKey);
  if (cached) return cached;
  try {
    const res = await fetch(`/api/audiobooks/bestsellers/${encodeURIComponent(bookId)}`);
    if (!res.ok) return null;
    const data = (await res.json()) as { bestseller?: BestsellerBook };
    if (data.bestseller) {
      writeBrowserJsonCache(cacheKey, data.bestseller);
    }
    return data.bestseller ?? null;
  } catch {
    return null;
  }
}
