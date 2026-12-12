import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Bookmark,
  BookOpen,
  ChevronLeft,
  ChevronRight,
  Clock,
  Download,
  ExternalLink,
  Globe,
  Headphones,
  Languages,
  Loader2,
  Pause,
  Play,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import {
  AUDIOBOOK_ALL_LANGUAGES,
  AUDIOBOOK_CATEGORIES,
  AUDIOBOOK_TOP_LANGUAGES,
  type AudiobookBookmark,
  type AudiobookCategoryKey,
  type AudiobookChapter,
  type AudiobookDetail,
  type AudiobookHomeResponse,
  type AudiobookLearnTextResponse,
  type AudiobookProgressItem,
  type AudiobookSpeed,
  type AudiobookSummary,
  type AudiobookWordTranslationResponse,
  type BestsellerBook,
  type BestsellerSummaryProgress,
  type WantToReadItem,
} from '../types/audiobooks';
import {
  fetchAudiobookLearnTextApi,
  formatAudiobookTimestamp,
  translateAudiobookWordApi,
} from '../utils/audiobookStorage';
import { offlineMusicManager } from '../utils/offlineMusicEngine';
import { OfflineDownloadButton } from './OfflineDownloadButton';
import { BestsellerGridCard, BestsellerSearchCard } from './BeatsBestsellerViews';

const LEARN_READER_LANGUAGES = ['English', 'French', 'Spanish', 'German', 'Italian'] as const;

function tokenizeParagraphForTap(paragraph: string): Array<{ text: string; isWord: boolean }> {
  const parts = paragraph.split(/([\p{L}\p{N}’'-]+)/gu);
  return parts
    .filter((part) => part.length > 0)
    .map((part) => ({
      text: part,
      isWord: /^[\p{L}][\p{L}\p{N}’'-]*$/u.test(part),
    }));
}

function BookCover({
  src,
  title,
  author,
  className = 'w-full aspect-[3/4]',
}: {
  src?: string;
  title: string;
  author: string;
  className?: string;
}) {
  const [failed, setFailed] = useState(false);

  if (!src || failed) {
    return (
      <div
        className={`${className} rounded-xl bg-gradient-to-br from-[#171B26] via-[#10131C] to-[#08090D] border border-white/[0.08] p-3 flex flex-col justify-between overflow-hidden select-none`}
      >
        <div className="flex items-center justify-between text-[10px] font-medium text-[#EA843D]">
          <BookOpen className="w-3.5 h-3.5" />
          <span className="font-data text-zinc-500">PUBLIC DOMAIN</span>
        </div>
        <div className="space-y-1">
          <div className="text-xs font-bold text-zinc-100 line-clamp-3 leading-snug">{title}</div>
          <div className="text-[10px] text-zinc-400 truncate">{author}</div>
        </div>
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={`${title} by ${author}`}
      loading="lazy"
      decoding="async"
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={`${className} rounded-xl object-cover bg-[#12151E] border border-white/[0.08]`}
    />
  );
}

function AudiobookCard({
  book,
  onOpen,
  showLanguageBadge = false,
}: {
  book: AudiobookSummary;
  onOpen: (book: AudiobookSummary) => void;
  showLanguageBadge?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={() => onOpen(book)}
      className="group text-left rounded-xl bg-[#0A0C12] hover:bg-[#11141E] border border-white/[0.07] hover:border-[#EA843D]/45 p-3 h-full justify-between transition-colors cursor-pointer flex flex-col gap-2.5 min-w-0 w-full"
    >
      <div className="relative w-full">
        <BookCover src={book.coverUrl} title={book.title} author={book.author} />
        {showLanguageBadge && (
          <span className="absolute top-2 left-2 px-2 py-0.5 rounded-md bg-[#050507]/85 border border-white/15 text-[10px] font-semibold text-zinc-100">
            {book.language}
          </span>
        )}
        <span className="absolute bottom-2 right-2 w-8 h-8 rounded-lg bg-[#050507]/85 border border-white/15 text-[#EA843D] flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity">
          <Headphones className="w-3.5 h-3.5" />
        </span>
      </div>
      <div className="space-y-0.5 min-w-0 w-full">
        <div className="text-xs font-bold text-white truncate leading-snug group-hover:text-[#F4A66C] transition-colors">
          {book.title}
        </div>
        <div className="text-[11px] text-zinc-400 truncate">{book.author}</div>
        <div className="font-data tabular-nums text-[10px] text-zinc-500 truncate pt-0.5">
          {book.totalTimeFormatted} · {book.numSections} ch · {book.language}
        </div>
      </div>
    </button>
  );
}

interface BeatsAudiobooksHomeViewProps {
  homeData: AudiobookHomeResponse | null;
  loading: boolean;
  activeLanguage: string;
  onSelectLanguage: (language: string) => void;
  continueListening: AudiobookProgressItem[];
  wantToReadItems?: WantToReadItem[];
  wantToReadIds?: Set<string>;
  summaryProgressById?: Record<string, BestsellerSummaryProgress>;
  searchQuery: string;
  searchResults: AudiobookSummary[];
  searchBestsellerMatches?: BestsellerBook[];
  searchLoading: boolean;
  searchHasMore: boolean;
  searchLoadingMore: boolean;
  onChangeSearchQuery: (q: string) => void;
  onLoadMoreSearch: () => void;
  onOpenCategory: (category: AudiobookCategoryKey) => void;
  onOpenBook: (book: AudiobookSummary) => void;
  onOpenBestseller?: (book: BestsellerBook, focusSummary?: boolean) => void;
  onOpenWantToReadItem?: (item: WantToReadItem) => void;
  onToggleWantToRead?: (book: BestsellerBook) => void;
  onPlayPublicDomain1937?: (book: BestsellerBook) => void;
  onResumeProgress: (item: AudiobookProgressItem) => void;
  onRemoveContinue: (bookId: string) => void;
  onBackToBeats: () => void;
}

export function BeatsAudiobooksHomeView({
  homeData,
  loading,
  activeLanguage,
  onSelectLanguage,
  continueListening,
  wantToReadItems = [],
  wantToReadIds,
  summaryProgressById = {},
  searchQuery,
  searchResults,
  searchBestsellerMatches = [],
  searchLoading,
  searchHasMore,
  searchLoadingMore,
  onChangeSearchQuery,
  onLoadMoreSearch,
  onOpenCategory,
  onOpenBook,
  onOpenBestseller,
  onOpenWantToReadItem,
  onToggleWantToRead,
  onPlayPublicDomain1937,
  onResumeProgress,
  onRemoveContinue,
  onBackToBeats,
}: BeatsAudiobooksHomeViewProps) {
  const [moreLanguagesOpen, setMoreLanguagesOpen] = useState(false);
  const [languageFilterText, setLanguageFilterText] = useState('');
  const isSearching = searchQuery.trim().length >= 2;

  const isTopLanguage = (AUDIOBOOK_TOP_LANGUAGES as readonly string[]).includes(activeLanguage);
  const activeLanguageCount =
    homeData?.languageCounts?.[activeLanguage] ??
    (homeData?.activeLanguage === activeLanguage ? homeData.activeLanguageCount : undefined);

  const filteredMoreLanguages = useMemo(() => {
    const needle = languageFilterText.trim().toLowerCase();
    if (!needle) return AUDIOBOOK_ALL_LANGUAGES;
    return AUDIOBOOK_ALL_LANGUAGES.filter(
      (item) =>
        item.name.toLowerCase().includes(needle) ||
        (item.nativeLabel ?? '').toLowerCase().includes(needle) ||
        item.iso2.toLowerCase().includes(needle)
    );
  }, [languageFilterText]);

  return (
    <div className="space-y-8">
      {/* Header + Languages Filter + Debounced Search */}
      <div className="flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-xs text-zinc-400">
              <button
                type="button"
                onClick={onBackToBeats}
                className="inline-flex items-center gap-1 hover:text-white transition-colors cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>BEATS</span>
              </button>
              <span aria-hidden="true">/</span>
              <span className="text-zinc-200 font-semibold">Audiobooks</span>
            </div>
            <h2 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-white">
              Audiobooks
            </h2>
            <p className="text-xs text-zinc-400">
              22,300+ free public-domain audiobooks in 100+ languages · 64kbps fast start · Learn Mode with synced Gutenberg text
            </p>
          </div>
        </div>

        {/* Top 5 Languages Filter (Gambia-smart: English default, French second) + More (100+) */}
        <div className="space-y-2.5">
          <div className="flex flex-wrap items-center gap-2">
            {AUDIOBOOK_TOP_LANGUAGES.map((lang) => {
              const selected = activeLanguage === lang;
              return (
                <button
                  key={lang}
                  type="button"
                  onClick={() => {
                    onSelectLanguage(lang);
                    setMoreLanguagesOpen(false);
                  }}
                  aria-pressed={selected}
                  className={`px-3.5 py-1.5 rounded-full text-xs font-semibold transition-colors cursor-pointer ${
                    selected
                      ? 'bg-[#EA843D] text-[#050507] font-bold'
                      : 'bg-[#0A0C12] hover:bg-[#141824] border border-white/10 text-zinc-300 hover:text-white'
                  }`}
                >
                  {lang}
                </button>
              );
            })}

            {!isTopLanguage && (
              <button
                type="button"
                onClick={() => setMoreLanguagesOpen((v) => !v)}
                aria-pressed="true"
                className="px-3.5 py-1.5 rounded-full text-xs font-bold bg-[#EA843D] text-[#050507] cursor-pointer"
              >
                {activeLanguage}
              </button>
            )}

            <button
              type="button"
              onClick={() => setMoreLanguagesOpen((v) => !v)}
              aria-expanded={moreLanguagesOpen}
              className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-semibold border transition-colors cursor-pointer ${
                moreLanguagesOpen
                  ? 'bg-[#141824] border-[#EA843D]/70 text-white'
                  : 'bg-[#0A0C12] hover:bg-[#141824] border-white/10 text-zinc-300 hover:text-white'
              }`}
            >
              <Globe className="w-3.5 h-3.5 text-[#EA843D]" />
              <span>+ More (100+)</span>
            </button>

            {/* Live language book count */}
            <div className="ml-auto flex items-center gap-2 text-xs text-zinc-400">
              {loading && <Loader2 className="w-3.5 h-3.5 animate-spin text-[#EA843D]" />}
              <span className="font-data tabular-nums text-zinc-300">
                {activeLanguage}
                {typeof activeLanguageCount === 'number' && activeLanguageCount > 0
                  ? ` — ${activeLanguageCount.toLocaleString()} books`
                  : ''}
              </span>
            </div>
          </div>

          {/* Searchable 100+ Languages Picker Drawer */}
          {moreLanguagesOpen && (
            <div className="rounded-xl bg-[#0A0C12] border border-white/10 p-3.5 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="relative flex-1 max-w-sm">
                  <Search className="w-3.5 h-3.5 text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={languageFilterText}
                    onChange={(e) => setLanguageFilterText(e.target.value)}
                    placeholder="Filter 100+ languages (Arabic, Wolof, Portuguese, Swahili...)"
                    aria-label="Filter audiobook languages"
                    className="w-full h-9 pl-8 pr-3 rounded-lg bg-[#050507] border border-white/10 focus:border-[#EA843D] focus:outline-none text-xs text-white placeholder:text-zinc-500"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => setMoreLanguagesOpen(false)}
                  aria-label="Close language list"
                  className="p-1.5 rounded-lg text-zinc-400 hover:text-white hover:bg-white/[0.06] cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-1.5 max-h-60 overflow-y-auto pr-1">
                {filteredMoreLanguages.map((lang) => {
                  const selected = activeLanguage === lang.name;
                  const count = homeData?.languageCounts?.[lang.name];
                  return (
                    <button
                      key={lang.name}
                      type="button"
                      onClick={() => {
                        onSelectLanguage(lang.name);
                        setMoreLanguagesOpen(false);
                        setLanguageFilterText('');
                      }}
                      className={`text-left px-2.5 py-2 rounded-lg border transition-colors cursor-pointer ${
                        selected
                          ? 'bg-[#EA843D]/15 border-[#EA843D] text-white'
                          : 'bg-[#050507] hover:bg-[#131722] border-white/[0.06] text-zinc-300 hover:text-white'
                      }`}
                    >
                      <div className="text-xs font-semibold truncate">{lang.name}</div>
                      <div className="flex items-center justify-between gap-1 text-[10px] text-zinc-500 truncate">
                        <span className="truncate">{lang.nativeLabel}</span>
                        {typeof count === 'number' && count > 0 && (
                          <span className="font-data tabular-nums shrink-0">
                            {count.toLocaleString()}
                          </span>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* Search Input (300ms debounced in parent, filtered to active language) */}
        <div className="relative max-w-xl">
          <Search className="w-4 h-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => onChangeSearchQuery(e.target.value)}
            placeholder={
              activeLanguage === 'All'
                ? 'Search audiobooks in all languages by title or author...'
                : `Search ${activeLanguage} audiobooks by title or author...`
            }
            aria-label="Search audiobooks"
            className="w-full h-11 pl-10 pr-10 rounded-xl bg-[#0A0C12] border border-white/10 focus:border-[#EA843D] focus:outline-none text-sm text-white placeholder:text-zinc-500"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => onChangeSearchQuery('')}
              aria-label="Clear audiobook search"
              className="absolute right-3 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-white cursor-pointer p-1"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {/* Live Search Results View — Bestsellers FIRST (4 legal actions), then LibriVox Public Domain below */}
      {isSearching ? (
        <section className="space-y-6">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-white">
              Results for &ldquo;{searchQuery.trim()}&rdquo;
            </h3>
            {searchLoading && (
              <span className="inline-flex items-center gap-1.5 text-xs text-[#EA843D]">
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                <span>Searching Bestsellers &amp; LibriVox...</span>
              </span>
            )}
          </div>

          {searchBestsellerMatches.length > 0 && (
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h4 className="text-xs font-bold uppercase tracking-[0.12em] text-[#EA843D] font-data">
                  New Bestsellers · Legal Access &amp; 10-Min Summaries
                </h4>
                <span className="font-data tabular-nums text-[11px] text-zinc-500">
                  {searchBestsellerMatches.length} matched
                </span>
              </div>
              <div className="space-y-3">
                {searchBestsellerMatches.map((bestseller) => (
                  <BestsellerSearchCard
                    key={bestseller.id}
                    book={bestseller}
                    isSaved={Boolean(wantToReadIds?.has(bestseller.id))}
                    summaryProgress={summaryProgressById[bestseller.id]}
                    onOpen={(b, focusSummary) => onOpenBestseller?.(b, focusSummary)}
                    onToggleWantToRead={(b) => onToggleWantToRead?.(b)}
                    onPlayPublicDomain1937={onPlayPublicDomain1937}
                  />
                ))}
              </div>
            </div>
          )}

          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h4 className="text-xs font-bold uppercase tracking-[0.12em] text-zinc-400 font-data">
                LibriVox Public Domain Audiobooks
              </h4>
              {searchResults.length > 0 && (
                <span className="font-data tabular-nums text-[11px] text-zinc-500">
                  {searchResults.length} free full recordings
                </span>
              )}
            </div>

            {!searchLoading && searchResults.length === 0 ? (
              <div className="rounded-xl bg-[#0A0C12] border border-white/[0.07] p-8 text-center text-xs text-zinc-400">
                No public-domain audiobooks matched &ldquo;{searchQuery.trim()}&rdquo;.
                {searchBestsellerMatches.length > 0
                  ? ' Use the legal preview, library borrow, or 10-Min Summary options above.'
                  : ' Try an author last name or shorter title.'}
              </div>
            ) : (
              <>
                <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 2xl:grid-cols-5 gap-2.5 md:gap-3 lg:gap-4">
                  {searchResults.map((book) => (
                    <AudiobookCard key={book.id} book={book} onOpen={onOpenBook} />
                  ))}
                </div>
                {searchHasMore && (
                  <div className="flex justify-center pt-2">
                    <button
                      type="button"
                      onClick={onLoadMoreSearch}
                      disabled={searchLoadingMore}
                      className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#0A0C12] hover:bg-[#141824] border border-white/10 text-xs font-semibold text-white cursor-pointer"
                    >
                      {searchLoadingMore ? (
                        <>
                          <Loader2 className="w-3.5 h-3.5 animate-spin text-[#EA843D]" />
                          <span>Loading more...</span>
                        </>
                      ) : (
                        <span>Load More Results</span>
                      )}
                    </button>
                  </div>
                )}
              </>
            )}
          </div>
        </section>
      ) : (
        <>
          {/* New Bestsellers — Trending Now (20 Books, Legal Discovery + Official Previews + Library Borrow + 10-Min Summaries) */}
          {(homeData?.bestsellers?.length ?? 0) > 0 && (
            <section className="space-y-3">
              <div className="flex flex-wrap items-end justify-between gap-2">
                <div>
                  <h3 className="text-base font-bold text-white tracking-tight">
                    New Bestsellers — Trending Now
                  </h3>
                  <p className="text-xs text-zinc-400">
                    Official previews, library borrowing, Audible / Spotify / Kobo links &amp; ANIBEATS 10-min summaries · Think &amp; Grow Rich uses Original 1937 Public Domain Edition
                  </p>
                </div>
                <span className="font-data tabular-nums text-xs text-zinc-500">
                  {homeData?.bestsellers.length ?? 0} books
                </span>
              </div>

              <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 2xl:grid-cols-5 gap-2.5 md:gap-3 lg:gap-4">
                {(homeData?.bestsellers ?? []).map((bestseller) => (
                  <BestsellerGridCard
                    key={bestseller.id}
                    book={bestseller}
                    isSaved={Boolean(wantToReadIds?.has(bestseller.id))}
                    summaryProgress={summaryProgressById[bestseller.id]}
                    onOpen={(b, focusSummary) => onOpenBestseller?.(b, focusSummary)}
                    onToggleWantToRead={(b) => onToggleWantToRead?.(b)}
                  />
                ))}
              </div>
            </section>
          )}

          {/* Want to Read Shelf (Saved Bestsellers with Summary Reading Progress Only) */}
          {wantToReadItems.length > 0 && (
            <section className="space-y-3 pt-2 border-t border-white/[0.07]">
              <div className="flex items-center justify-between">
                <h3 className="text-base font-bold text-white tracking-tight">
                  Want to Read · My Library
                </h3>
                <span className="font-data tabular-nums text-xs text-zinc-500">
                  {wantToReadItems.length} saved · summary progress
                </span>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-2.5 md:gap-3 lg:gap-4">
                {wantToReadItems.map((item) => {
                  const sumProg = summaryProgressById[item.bookId];
                  const pct = sumProg?.progressPct ?? 0;
                  return (
                    <button
                      key={item.bookId}
                      type="button"
                      onClick={() => onOpenWantToReadItem?.(item)}
                      className="text-left flex items-center gap-3 rounded-xl bg-[#0A0C12] hover:bg-[#121622] border border-white/[0.08] hover:border-[#EA843D]/45 p-3 h-full transition-colors cursor-pointer min-w-0"
                    >
                      <BookCover
                        src={item.coverUrl}
                        title={item.title}
                        author={item.author}
                        className="w-12 h-16 shrink-0"
                      />
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="text-xs font-bold text-white truncate">{item.title}</div>
                        <div className="text-[11px] text-zinc-400 truncate">
                          {item.author} · {item.category}
                        </div>
                        <div className="w-full h-1.5 rounded-full bg-white/10 overflow-hidden">
                          <div
                            className="h-full bg-[#EA843D] rounded-full"
                            style={{ width: `${Math.max(0, Math.min(100, pct))}%` }}
                          />
                        </div>
                        <div className="flex items-center justify-between text-[10px] font-data tabular-nums text-zinc-500">
                          <span className="text-[#EA843D]">
                            {pct > 0 ? `Summary ${pct}%` : '10-Min Summary ready'}
                          </span>
                          <span>
                            {sumProg
                              ? `${sumProg.completedIdeaIndices.length}/${sumProg.totalIdeas} ideas`
                              : item.year}
                          </span>
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </section>
          )}
          {/* Continue Listening Row */}
          {continueListening.length > 0 && (
            <section className="space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-base font-bold text-white tracking-tight">Continue Listening</h3>
                <span className="font-data tabular-nums text-xs text-zinc-500">
                  {continueListening.length} in progress
                </span>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3.5">
                {continueListening.map((item) => (
                  <div
                    key={item.bookId}
                    onClick={() => onResumeProgress(item)}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        onResumeProgress(item);
                      }
                    }}
                    className="group relative flex items-center gap-3.5 rounded-xl bg-[#0A0C12] hover:bg-[#121622] border border-white/[0.08] hover:border-[#EA843D]/45 p-3 transition-colors cursor-pointer"
                  >
                    <BookCover
                      src={item.coverUrl}
                      title={item.title}
                      author={item.author}
                      className="w-16 h-20 shrink-0"
                    />
                    <div className="min-w-0 flex-1 space-y-1.5">
                      <div className="text-sm font-bold text-white truncate pr-6">{item.title}</div>
                      <div className="text-xs text-zinc-400 truncate">
                        {item.author} · {item.chapterTitle}
                      </div>
                      <div className="w-full h-1.5 rounded-full bg-white/10 overflow-hidden">
                        <div
                          className="h-full bg-[#EA843D] rounded-full"
                          style={{ width: `${Math.max(2, Math.min(100, item.progressPct))}%` }}
                        />
                      </div>
                      <div className="flex items-center justify-between gap-2 text-[11px]">
                        <span className="font-semibold text-[#EA843D] font-data tabular-nums">
                          Resume at {formatAudiobookTimestamp(item.totalBookPositionSec)}
                        </span>
                        <span className="font-data tabular-nums text-zinc-500">
                          {item.progressPct}% · {item.speed}x
                        </span>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onRemoveContinue(item.bookId);
                      }}
                      aria-label={`Remove ${item.title} from Continue Listening`}
                      className="absolute top-2.5 right-2.5 p-1 rounded text-zinc-500 hover:text-white opacity-0 group-hover:opacity-100 transition-opacity cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* 9 Categories Grid */}
          <section className="space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-white tracking-tight">Browse Categories</h3>
              <span className="text-xs text-zinc-500">20 books per page · infinite scroll</span>
            </div>
            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 2xl:grid-cols-5 gap-2.5 md:gap-3 lg:gap-4">
              {AUDIOBOOK_CATEGORIES.map((cat) => (
                <button
                  key={cat.key}
                  type="button"
                  onClick={() => onOpenCategory(cat.key)}
                  className="text-left rounded-xl bg-[#0A0C12] hover:bg-[#131722] border border-white/[0.08] hover:border-[#EA843D]/50 px-3.5 py-3 transition-colors cursor-pointer"
                >
                  <div className="text-sm font-bold text-white truncate">{cat.label}</div>
                  <div className="text-[11px] text-zinc-400 truncate mt-0.5">{cat.subtitle}</div>
                </button>
              ))}
            </div>
          </section>

          {/* Featured Free Public Domain Audiobooks (Filtered by Active Language) */}
          <section className="space-y-3">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold text-white tracking-tight">
                  {activeLanguage === 'All'
                    ? 'Featured Public Domain'
                    : `Featured in ${activeLanguage}`}
                </h3>
                <p className="text-xs text-zinc-400">
                  LibriVox unabridged recordings streamed directly from Internet Archive
                </p>
              </div>
              {loading && (
                <span className="inline-flex items-center gap-1.5 text-xs text-[#EA843D]">
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  <span>Loading...</span>
                </span>
              )}
            </div>

            {loading && (!homeData || homeData.featured.length === 0) ? (
              <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 2xl:grid-cols-5 gap-2.5 md:gap-3 lg:gap-4">
                {Array.from({ length: 10 }).map((_, idx) => (
                  <div
                    key={idx}
                    className="rounded-xl bg-[#0A0C12] border border-white/[0.06] p-2.5 space-y-2.5 animate-pulse"
                  >
                    <div className="w-full aspect-[3/4] rounded-lg bg-white/[0.05]" />
                    <div className="h-3 w-4/5 rounded bg-white/[0.06]" />
                    <div className="h-2.5 w-3/5 rounded bg-white/[0.04]" />
                  </div>
                ))}
              </div>
            ) : (homeData?.featured ?? []).length === 0 ? (
              <div className="rounded-xl bg-[#0A0C12] border border-white/[0.07] p-6 text-center space-y-2.5 text-xs text-zinc-400">
                <p>Loading public-domain books for {activeLanguage}...</p>
                {activeLanguage !== 'English' && (
                  <button
                    type="button"
                    onClick={() => onSelectLanguage('English')}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#EA843D] text-[#050507] font-bold text-xs cursor-pointer"
                  >
                    Switch to English Classics
                  </button>
                )}
              </div>
            ) : (
              <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 2xl:grid-cols-5 gap-2.5 md:gap-3 lg:gap-4">
                {(homeData?.featured ?? []).map((book) => (
                  <AudiobookCard key={book.id} book={book} onOpen={onOpenBook} />
                ))}
              </div>
            )}
          </section>

          {/* Gambia-Smart Row 1: Learn French With Stories */}
          {homeData?.learnFrenchStories && homeData.learnFrenchStories.length > 0 && (
            <section className="space-y-3 pt-2 border-t border-white/[0.07]">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-base font-bold text-white tracking-tight">
                    Learn French With Stories
                  </h3>
                  <p className="text-xs text-zinc-400">
                    French kids books, fables &amp; short stories — open any title and switch on Learn Mode to read along in English
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onSelectLanguage('French')}
                  className="text-xs font-semibold text-[#EA843D] hover:text-[#F3934E] cursor-pointer"
                >
                  Browse all French
                </button>
              </div>
              <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 2xl:grid-cols-5 gap-2.5 md:gap-3 lg:gap-4">
                {homeData.learnFrenchStories.map((book) => (
                  <AudiobookCard
                    key={`learn-fr-${book.id}`}
                    book={book}
                    onOpen={onOpenBook}
                    showLanguageBadge
                  />
                ))}
              </div>
            </section>
          )}

          {/* Gambia-Smart Row 2: African Stories in French + English */}
          {homeData?.africanBilingualStories && homeData.africanBilingualStories.length > 0 && (
            <section className="space-y-3 pt-2 border-t border-white/[0.07]">
              <div>
                <h3 className="text-base font-bold text-white tracking-tight">
                  African Stories in French + English
                </h3>
                <p className="text-xs text-zinc-400">
                  African heritage, folktales &amp; classic voices across both French and English
                </p>
              </div>
              <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 2xl:grid-cols-5 gap-2.5 md:gap-3 lg:gap-4">
                {homeData.africanBilingualStories.map((book) => (
                  <AudiobookCard
                    key={`africa-bi-${book.id}`}
                    book={book}
                    onOpen={onOpenBook}
                    showLanguageBadge
                  />
                ))}
              </div>
            </section>
          )}

        </>
      )}
    </div>
  );
}

interface BeatsAudiobookCategoryViewProps {
  categoryKey: AudiobookCategoryKey;
  activeLanguage: string;
  books: AudiobookSummary[];
  loading: boolean;
  loadingMore: boolean;
  hasMore: boolean;
  onBack: () => void;
  onLoadMore: () => void;
  onOpenBook: (book: AudiobookSummary) => void;
}

export function BeatsAudiobookCategoryView({
  categoryKey,
  activeLanguage,
  books,
  loading,
  loadingMore,
  hasMore,
  onBack,
  onLoadMore,
  onOpenBook,
}: BeatsAudiobookCategoryViewProps) {
  const sentinelRef = useRef<HTMLDivElement | null>(null);
  const meta = AUDIOBOOK_CATEGORIES.find((c) => c.key === categoryKey);

  // Automatic infinite scroll when reaching bottom sentinel
  useEffect(() => {
    const node = sentinelRef.current;
    if (!node || !hasMore || loading || loadingMore) return;
    const obs = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          onLoadMore();
        }
      },
      { rootMargin: '220px' }
    );
    obs.observe(node);
    return () => obs.disconnect();
  }, [hasMore, loading, loadingMore, onLoadMore]);

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between gap-3">
        <div className="space-y-1">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1.5 text-xs text-zinc-400 hover:text-white cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to Audiobooks</span>
          </button>
          <div className="flex flex-wrap items-center gap-2.5">
            <h2 className="text-2xl font-extrabold text-white tracking-tight">
              {meta?.label ?? categoryKey}
            </h2>
            <span className="px-2.5 py-0.5 rounded-md bg-[#0A0C12] border border-white/10 text-xs font-semibold text-zinc-300">
              {activeLanguage}
            </span>
          </div>
          {meta?.subtitle && <p className="text-xs text-zinc-400">{meta.subtitle}</p>}
        </div>
        <span className="font-data tabular-nums text-xs text-zinc-400">
          {books.length} books loaded
        </span>
      </div>

      {loading && books.length === 0 ? (
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 2xl:grid-cols-5 gap-2.5 md:gap-3 lg:gap-4">
          {Array.from({ length: 10 }).map((_, idx) => (
            <div
              key={idx}
              className="rounded-xl bg-[#0A0C12] border border-white/[0.06] p-2.5 space-y-2.5 animate-pulse"
            >
              <div className="w-full aspect-[3/4] rounded-lg bg-white/[0.05]" />
              <div className="h-3 w-4/5 rounded bg-white/[0.06]" />
              <div className="h-2.5 w-3/5 rounded bg-white/[0.04]" />
            </div>
          ))}
        </div>
      ) : books.length === 0 ? (
        <div className="rounded-xl bg-[#0A0C12] border border-white/[0.08] p-8 text-center text-xs text-zinc-400">
          No {activeLanguage === 'All' ? '' : `${activeLanguage} `}audiobooks found in this category right now.
        </div>
      ) : (
        <>
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 2xl:grid-cols-5 gap-2.5 md:gap-3 lg:gap-4">
            {books.map((book) => (
              <AudiobookCard key={book.id} book={book} onOpen={onOpenBook} />
            ))}
          </div>

          <div ref={sentinelRef} className="pt-3 flex justify-center">
            {hasMore ? (
              <button
                type="button"
                onClick={onLoadMore}
                disabled={loadingMore}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#0A0C12] hover:bg-[#141824] border border-white/10 text-xs font-semibold text-white cursor-pointer"
              >
                {loadingMore ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin text-[#EA843D]" />
                    <span>Loading next 20 books...</span>
                  </>
                ) : (
                  <span>Load More (20)</span>
                )}
              </button>
            ) : (
              <span className="text-xs text-zinc-500">End of category catalog</span>
            )}
          </div>
        </>
      )}
    </div>
  );
}

interface BeatsAudiobookDetailViewProps {
  book: AudiobookDetail | null;
  fallbackSummary: AudiobookSummary | null;
  loading: boolean;
  userPreferredLanguage: string;
  savedProgress?: AudiobookProgressItem;
  savedSpeed: AudiobookSpeed;
  bookmarks: AudiobookBookmark[];
  activeBookId?: string;
  activeChapterId?: string;
  activeChapterIndex?: number;
  isPlaying: boolean;
  onBack: () => void;
  onPlayChapter: (book: AudiobookDetail, chapterIndex: number, startSec?: number) => void;
  onDeleteBookmark: (bookId: string, bookmarkId: string) => void;
}

export function BeatsAudiobookDetailView({
  book,
  fallbackSummary,
  loading,
  userPreferredLanguage,
  savedProgress,
  savedSpeed,
  bookmarks,
  activeBookId,
  activeChapterId,
  activeChapterIndex,
  isPlaying,
  onBack,
  onPlayChapter,
  onDeleteBookmark,
}: BeatsAudiobookDetailViewProps) {
  const display = book ?? fallbackSummary;
  const isCurrentBook = Boolean(display && activeBookId === display.id);

  // Learn Mode state (chapter-synced Project Gutenberg text + tap-to-translate)
  const defaultReaderLang = useMemo(() => {
    const audioLang = display?.language || 'English';
    const pref = userPreferredLanguage && userPreferredLanguage !== 'All' ? userPreferredLanguage : 'English';
    if (pref.toLowerCase() !== audioLang.toLowerCase()) return pref;
    return audioLang.toLowerCase() === 'english' ? 'French' : 'English';
  }, [display?.language, userPreferredLanguage]);

  const [learnModeOn, setLearnModeOn] = useState(false);
  const [learnTargetLang, setLearnTargetLang] = useState<string>(defaultReaderLang);
  const [learnLoading, setLearnLoading] = useState(false);
  const [learnData, setLearnData] = useState<AudiobookLearnTextResponse | null>(null);
  const [learnChapterIdx, setLearnChapterIdx] = useState(0);

  // Word tap translation popover state
  const [selectedWordKey, setSelectedWordKey] = useState<string | null>(null);
  const [wordTranslating, setWordTranslating] = useState(false);
  const [wordTranslation, setWordTranslation] = useState<AudiobookWordTranslationResponse | null>(
    null
  );

  // Reset Learn Mode cleanly when switching to a different book
  useEffect(() => {
    setLearnModeOn(false);
    setLearnData(null);
    setSelectedWordKey(null);
    setWordTranslation(null);
    setLearnTargetLang(defaultReaderLang);
  }, [display?.id, defaultReaderLang]);

  // Keep Learn Mode chapter synced automatically with the actively playing chapter (or saved resume chapter)
  const syncedChapterIndex = useMemo(() => {
    if (isCurrentBook && typeof activeChapterIndex === 'number' && activeChapterIndex >= 0) {
      return activeChapterIndex;
    }
    if (savedProgress && typeof savedProgress.chapterIndex === 'number') {
      return savedProgress.chapterIndex;
    }
    return 0;
  }, [isCurrentBook, activeChapterIndex, savedProgress]);

  useEffect(() => {
    if (!learnData?.chapters?.length) return;
    const clamped = Math.max(0, Math.min(learnData.chapters.length - 1, syncedChapterIndex));
    setLearnChapterIdx(clamped);
  }, [syncedChapterIndex, learnData?.chapters?.length]);

  // Fetch real Project Gutenberg text when Learn Mode is enabled or reader language changes
  useEffect(() => {
    if (!learnModeOn || !display?.id) return;
    let active = true;
    setLearnLoading(true);
    setSelectedWordKey(null);
    setWordTranslation(null);
    void fetchAudiobookLearnTextApi(display.id, learnTargetLang)
      .then((res) => {
        if (!active) return;
        setLearnData(res);
      })
      .finally(() => {
        if (active) setLearnLoading(false);
      });
    return () => {
      active = false;
    };
  }, [learnModeOn, display?.id, learnTargetLang]);

  const handleTapWord = async (rawWord: string, tokenKey: string) => {
    const clean = rawWord.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, '').trim();
    if (!clean) return;
    setSelectedWordKey(tokenKey);
    setWordTranslating(true);

    const textLang = learnData?.textLanguage || learnTargetLang || 'English';
    const audioLang = display?.language || 'English';
    const userLang =
      userPreferredLanguage && userPreferredLanguage !== 'All'
        ? userPreferredLanguage
        : 'English';

    // Intuitive translation target:
    // - Reading in a foreign text language → translate into user's preferred language
    // - Reading in user's preferred language while listening to foreign audio → translate into book's audio language
    let toLang = userLang;
    if (textLang.toLowerCase() === userLang.toLowerCase()) {
      toLang =
        audioLang.toLowerCase() !== textLang.toLowerCase()
          ? audioLang
          : textLang.toLowerCase() === 'english'
            ? 'French'
            : 'English';
    }

    try {
      const res = await translateAudiobookWordApi(clean, textLang, toLang);
      setWordTranslation(res);
    } finally {
      setWordTranslating(false);
    }
  };

  const activeLearnChapter =
    learnData?.available && learnData.chapters.length > 0
      ? learnData.chapters[Math.min(learnChapterIdx, learnData.chapters.length - 1)]
      : null;

  const handlePrimaryPlay = () => {
    if (!book || book.chapters.length === 0) return;
    if (savedProgress && savedProgress.chapterIndex < book.chapters.length) {
      onPlayChapter(book, savedProgress.chapterIndex, savedProgress.positionSec);
      return;
    }
    onPlayChapter(book, 0, 0);
  };

  return (
    <div className="space-y-6">
      <button
        type="button"
        onClick={onBack}
        className="inline-flex items-center gap-1.5 text-xs text-zinc-400 hover:text-white cursor-pointer"
      >
        <ArrowLeft className="w-3.5 h-3.5" />
        <span>Back to Audiobooks</span>
      </button>

      {display ? (
        <div className="rounded-2xl bg-[#0A0C12] border border-white/[0.08] p-5 flex flex-col md:flex-row gap-6">
          <BookCover
            src={display.coverUrl}
            title={display.title}
            author={display.author}
            className="w-40 sm:w-44 aspect-[3/4] shrink-0 mx-auto md:mx-0"
          />

          <div className="flex-1 min-w-0 space-y-3.5">
            <div className="space-y-1">
              <div className="text-xs text-zinc-400">
                {display.sourceLabel} · {display.language} ·{' '}
                <span className="font-data tabular-nums">{display.totalTimeFormatted}</span> ·{' '}
                <span className="font-data tabular-nums">{display.numSections} chapters</span>
              </div>
              <h2 className="text-2xl font-extrabold text-white tracking-tight leading-tight">
                {display.title}
              </h2>
              <div className="text-sm font-medium text-zinc-300">{display.author}</div>
            </div>

            {display.description && (
              <p className="text-xs sm:text-sm text-zinc-300 leading-relaxed max-w-3xl">
                {display.description}
              </p>
            )}

            {savedProgress && (
              <div className="max-w-md space-y-1 pt-0.5">
                <div className="flex items-center justify-between text-[11px] font-data tabular-nums text-zinc-400">
                  <span>Progress: {savedProgress.progressPct}%</span>
                  <span>
                    {formatAudiobookTimestamp(savedProgress.totalBookPositionSec)} /{' '}
                    {formatAudiobookTimestamp(savedProgress.totalBookDurationSec || display.totalTimeSec)}
                  </span>
                </div>
                <div className="w-full h-1.5 rounded-full bg-white/10 overflow-hidden">
                  <div
                    className="h-full bg-[#EA843D] rounded-full"
                    style={{ width: `${Math.max(2, savedProgress.progressPct)}%` }}
                  />
                </div>
              </div>
            )}

            <div className="flex flex-wrap items-center gap-2.5 pt-1">
              <button
                type="button"
                onClick={handlePrimaryPlay}
                disabled={!book || book.chapters.length === 0}
                className="inline-flex items-center gap-2 h-10 px-5 rounded-xl bg-[#EA843D] hover:bg-[#F3934E] disabled:opacity-50 text-[#050507] text-xs font-extrabold cursor-pointer transition-colors"
              >
                {isCurrentBook && isPlaying ? (
                  <>
                    <Pause className="w-4 h-4 fill-current" />
                    <span>Playing Now</span>
                  </>
                ) : savedProgress && savedProgress.totalBookPositionSec > 5 ? (
                  <>
                    <Play className="w-4 h-4 fill-current" />
                    <span>Resume at {formatAudiobookTimestamp(savedProgress.totalBookPositionSec)}</span>
                  </>
                ) : (
                  <>
                    <Play className="w-4 h-4 fill-current" />
                    <span>Start Listening</span>
                  </>
                )}
              </button>

              {/* Smart Learn Mode Toggle */}
              <button
                type="button"
                onClick={() => setLearnModeOn((prev) => !prev)}
                aria-pressed={learnModeOn}
                className={`inline-flex items-center gap-1.5 h-10 px-4 rounded-xl border text-xs font-semibold cursor-pointer transition-colors ${
                  learnModeOn
                    ? 'bg-[#EA843D]/15 border-[#EA843D] text-[#EA843D]'
                    : 'bg-white/[0.06] hover:bg-white/[0.12] border-white/10 text-white'
                }`}
              >
                <Languages className="w-3.5 h-3.5" />
                <span>{learnModeOn ? 'Learn Mode: On' : 'Learn Mode'}</span>
              </button>

              {book && book.isPublicDomain && book.downloadAllowed && book.chapters.length > 0 && (
                <button
                  type="button"
                  onClick={() =>
                    void offlineMusicManager.downloadAudiobookChapters(book, book.chapters.slice(0, 3))
                  }
                  className="inline-flex items-center gap-1.5 h-10 px-4 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 text-xs font-semibold text-white cursor-pointer transition-colors"
                >
                  <Download className="w-3.5 h-3.5 text-[#EA843D]" />
                  <span>Save First 3 Chapters Offline</span>
                </button>
              )}

              <span className="font-data tabular-nums text-xs text-zinc-400 px-2">
                Saved speed: {savedSpeed}x
              </span>

              {book?.gutenbergTextUrl && (
                <a
                  href={book.gutenbergTextUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-xs font-semibold text-zinc-300 hover:text-white transition-colors"
                >
                  <span>Read Text (Gutenberg)</span>
                  <ExternalLink className="w-3 h-3 text-zinc-400" />
                </a>
              )}
            </div>
          </div>
        </div>
      ) : null}

      {/* Smart Learn Mode Reader Panel (Synced by Chapter + Tap Any Word to Translate) */}
      {display && learnModeOn && (
        <section className="rounded-2xl bg-[#0A0C12] border border-white/[0.08] p-4 sm:p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.07] pb-3.5">
            <div className="space-y-0.5">
              <div className="flex items-center gap-2">
                <Languages className="w-4 h-4 text-[#EA843D]" />
                <h3 className="text-sm font-bold text-white">Learn Mode</h3>
                <span className="text-[11px] text-zinc-400">
                  Audio: <strong className="text-zinc-200">{display.language}</strong>
                </span>
              </div>
              <p className="text-[11px] text-zinc-400">
                Listen in {display.language} and follow the Project Gutenberg text below. Tap any word for an instant translation.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[11px] text-zinc-500 mr-1">Read text in:</span>
              {LEARN_READER_LANGUAGES.map((lang) => (
                <button
                  key={lang}
                  type="button"
                  onClick={() => setLearnTargetLang(lang)}
                  className={`px-2.5 py-1 rounded-md text-[11px] font-semibold cursor-pointer transition-colors ${
                    learnTargetLang === lang
                      ? 'bg-[#EA843D] text-[#050507] font-bold'
                      : 'bg-[#050507] hover:bg-white/[0.08] border border-white/10 text-zinc-300'
                  }`}
                >
                  {lang}
                </button>
              ))}
            </div>
          </div>

          {learnLoading ? (
            <div className="py-8 flex items-center justify-center gap-2 text-xs text-zinc-400">
              <Loader2 className="w-4 h-4 animate-spin text-[#EA843D]" />
              <span>Loading {learnTargetLang} chapter text from Project Gutenberg...</span>
            </div>
          ) : !learnData?.available || !activeLearnChapter ? (
            <div className="rounded-xl bg-[#050507] border border-white/[0.07] p-6 text-center space-y-1.5">
              <div className="text-sm font-semibold text-zinc-200">
                Text not available, audio only
              </div>
              <p className="text-xs text-zinc-500">
                Project Gutenberg does not have a matching {learnTargetLang} text edition for this recording.
              </p>
            </div>
          ) : (
            <div className="space-y-3.5">
              {/* Chapter Sync Controls + Gutenberg Attribution */}
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={learnChapterIdx <= 0}
                    onClick={() => setLearnChapterIdx((idx) => Math.max(0, idx - 1))}
                    aria-label="Previous chapter text"
                    className="p-1.5 rounded-lg bg-[#050507] hover:bg-white/[0.08] disabled:opacity-40 border border-white/10 text-zinc-200 cursor-pointer"
                  >
                    <ChevronLeft className="w-3.5 h-3.5" />
                  </button>
                  <span className="font-semibold text-white truncate max-w-[240px] sm:max-w-sm">
                    {activeLearnChapter.heading}
                  </span>
                  <span className="font-data tabular-nums text-[11px] text-zinc-500">
                    ({learnChapterIdx + 1}/{learnData.chapters.length})
                  </span>
                  <button
                    type="button"
                    disabled={learnChapterIdx >= learnData.chapters.length - 1}
                    onClick={() =>
                      setLearnChapterIdx((idx) => Math.min(learnData.chapters.length - 1, idx + 1))
                    }
                    aria-label="Next chapter text"
                    className="p-1.5 rounded-lg bg-[#050507] hover:bg-white/[0.08] disabled:opacity-40 border border-white/10 text-zinc-200 cursor-pointer"
                  >
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                </div>

                {learnData.gutenbergUrl && (
                  <a
                    href={learnData.gutenbergUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-[11px] text-zinc-400 hover:text-white"
                  >
                    <span>{learnData.sourceLabel ?? 'Project Gutenberg'}</span>
                    <ExternalLink className="w-3 h-3" />
                  </a>
                )}
              </div>

              {/* Inline Tap-to-Translate Popover Bar */}
              <div className="rounded-xl bg-[#050507] border border-white/10 px-3.5 py-2.5 flex items-center justify-between gap-3 min-h-[42px]">
                {wordTranslating ? (
                  <div className="flex items-center gap-2 text-xs text-zinc-400">
                    <Loader2 className="w-3.5 h-3.5 animate-spin text-[#EA843D]" />
                    <span>Translating word...</span>
                  </div>
                ) : wordTranslation ? (
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className="font-bold text-white">{wordTranslation.word}</span>
                    <span className="text-zinc-500">→</span>
                    <span className="font-bold text-[#EA843D]">{wordTranslation.translation}</span>
                    <span className="font-data uppercase text-[10px] text-zinc-500 border border-white/10 rounded px-1.5 py-0.5">
                      {wordTranslation.fromLang} → {wordTranslation.toLang}
                    </span>
                  </div>
                ) : (
                  <span className="text-xs text-zinc-500">
                    Tap any word in the chapter below to see its translation.
                  </span>
                )}

                {wordTranslation && (
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedWordKey(null);
                      setWordTranslation(null);
                    }}
                    aria-label="Clear word translation"
                    className="p-1 text-zinc-500 hover:text-white cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              {/* Synced Chapter Paragraphs with Safe Plain-Text Tappable Words */}
              <div className="max-h-[380px] overflow-y-auto pr-2 space-y-3.5 text-sm sm:text-[15px] leading-[1.85] text-zinc-200">
                {activeLearnChapter.paragraphs.map((para, pIdx) => {
                  const tokens = tokenizeParagraphForTap(para);
                  return (
                    <p key={pIdx}>
                      {tokens.map((tok, tIdx) => {
                        if (!tok.isWord) {
                          return <span key={tIdx}>{tok.text}</span>;
                        }
                        const tokenKey = `${learnChapterIdx}-${pIdx}-${tIdx}`;
                        const isSelected = selectedWordKey === tokenKey;
                        return (
                          <button
                            key={tIdx}
                            type="button"
                            onClick={() => void handleTapWord(tok.text, tokenKey)}
                            className={`inline p-0 m-0 border-0 bg-transparent text-left font-normal cursor-pointer rounded transition-colors ${
                              isSelected
                                ? 'bg-[#EA843D]/30 text-white px-0.5'
                                : 'hover:bg-white/10 hover:text-white'
                            }`}
                          >
                            {tok.text}
                          </button>
                        );
                      })}
                    </p>
                  );
                })}
              </div>
            </div>
          )}
        </section>
      )}

      {/* Bookmarks (Auto-saved on pause + manual) */}
      {book && bookmarks.length > 0 && (
        <section className="space-y-2.5">
          <h3 className="text-sm font-bold text-white flex items-center gap-2">
            <Bookmark className="w-3.5 h-3.5 text-[#EA843D]" />
            <span>Saved Bookmarks</span>
          </h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
            {bookmarks.map((bm) => (
              <div
                key={bm.id}
                onClick={() => onPlayChapter(book, bm.chapterIndex, bm.positionSec)}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    onPlayChapter(book, bm.chapterIndex, bm.positionSec);
                  }
                }}
                className="flex items-center justify-between gap-3 rounded-xl bg-[#0A0C12] hover:bg-[#131722] border border-white/[0.08] px-3.5 py-2.5 cursor-pointer transition-colors"
              >
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-white truncate">
                    {bm.isAutoPause ? 'Auto-bookmark (paused)' : bm.note}
                  </div>
                  <div className="font-data tabular-nums text-[11px] text-zinc-400 truncate">
                    {bm.chapterTitle} · {formatAudiobookTimestamp(bm.positionSec)} (Book{' '}
                    {formatAudiobookTimestamp(bm.totalBookPositionSec)})
                  </div>
                </div>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onDeleteBookmark(book.id, bm.id);
                  }}
                  aria-label="Delete bookmark"
                  className="p-1.5 text-zinc-500 hover:text-white cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Chapters List */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-bold text-white">Chapters</h3>
          <span className="text-[11px] text-zinc-400 flex items-center gap-1.5">
            <Clock className="w-3 h-3 text-[#EA843D]" />
            <span>Starts in light 64kbps · upgrades automatically · preloads next chapter</span>
          </span>
        </div>

        <div className="rounded-2xl bg-[#0A0C12] border border-white/[0.08] divide-y divide-white/[0.06] overflow-hidden">
          {loading && !book ? (
            <div className="p-8 flex items-center justify-center gap-2 text-xs text-zinc-400">
              <Loader2 className="w-4 h-4 animate-spin text-[#EA843D]" />
              <span>Loading chapters from LibriVox &amp; Internet Archive...</span>
            </div>
          ) : !book || book.chapters.length === 0 ? (
            <div className="p-8 text-center text-xs text-zinc-400">
              No playable chapters were returned for this recording.
            </div>
          ) : (
            book.chapters.map((chapter: AudiobookChapter, idx: number) => {
              const isCurrentChap = isCurrentBook && activeChapterId === chapter.id;
              return (
                <div
                  key={chapter.id}
                  onClick={() => onPlayChapter(book, idx, 0)}
                  className={`flex items-center gap-3 px-4 py-3 cursor-pointer transition-colors ${
                    isCurrentChap ? 'bg-[#EA843D]/12' : 'hover:bg-white/[0.04]'
                  }`}
                >
                  <div className="w-7 text-center shrink-0">
                    {isCurrentChap && isPlaying ? (
                      <Pause className="w-3.5 h-3.5 text-[#EA843D] mx-auto fill-current" />
                    ) : (
                      <span
                        className={`font-data tabular-nums text-xs ${
                          isCurrentChap ? 'text-[#EA843D] font-bold' : 'text-zinc-500'
                        }`}
                      >
                        {String(chapter.sectionNumber).padStart(2, '0')}
                      </span>
                    )}
                  </div>

                  <div className="min-w-0 flex-1">
                    <div
                      className={`text-sm font-semibold truncate ${
                        isCurrentChap ? 'text-[#EA843D]' : 'text-white'
                      }`}
                    >
                      {chapter.title}
                    </div>
                    <div className="font-data tabular-nums text-[11px] text-zinc-500">
                      Starts at {formatAudiobookTimestamp(chapter.bookStartSec)}
                      {chapter.reader ? ` · Read by ${chapter.reader}` : ''}
                    </div>
                  </div>

                  <span className="font-data tabular-nums text-xs text-zinc-400 shrink-0">
                    {formatAudiobookTimestamp(chapter.durationSec)}
                  </span>

                  <div
                    className="flex items-center gap-2 shrink-0"
                    onClick={(e) => e.stopPropagation()}
                  >
                    {book.isPublicDomain && book.downloadAllowed && (
                      <OfflineDownloadButton
                        target={{ kind: 'audiobook', book, chapter }}
                        compact
                      />
                    )}
                    <button
                      type="button"
                      onClick={() => onPlayChapter(book, idx, 0)}
                      aria-label={`Play ${chapter.title}`}
                      className="w-8 h-8 rounded-lg bg-[#EA843D] hover:bg-[#F3934E] text-[#050507] flex items-center justify-center cursor-pointer"
                    >
                      {isCurrentChap && isPlaying ? (
                        <Pause className="w-3.5 h-3.5 fill-current" />
                      ) : (
                        <Play className="w-3.5 h-3.5 fill-current ml-0.5" />
                      )}
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </section>
    </div>
  );
}
