import { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  Bookmark,
  BookOpen,
  Check,
  Clock,
  ExternalLink,
  Headphones,
  Library,
  Pause,
  Play,
  Sparkles,
  Star,
  Volume2,
} from 'lucide-react';
import type {
  BestsellerBook,
  BestsellerSummaryProgress,
} from '../types/audiobooks';
import { formatAudiobookTimestamp } from '../utils/audiobookStorage';

function BestsellerCover({
  src,
  title,
  author,
  isPublicDomainEdition,
  className = 'w-full aspect-[3/4]',
}: {
  src?: string;
  title: string;
  author: string;
  isPublicDomainEdition?: boolean;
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
          <span className="font-data text-zinc-400">
            {isPublicDomainEdition ? '1937 PUBLIC DOMAIN' : 'BESTSELLER'}
          </span>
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
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={`${className} rounded-xl object-cover bg-[#12151E] border border-white/[0.08]`}
    />
  );
}

/**
 * Matches AudiobookCard size, padding, 3:4 cover, and 1-line truncation exactly
 * so New Bestsellers sits in the exact same uniform CSS Grid as LibriVox books.
 */
export function BestsellerGridCard({
  book,
  isSaved,
  summaryProgress,
  onOpen,
  onToggleWantToRead,
}: {
  book: BestsellerBook;
  isSaved: boolean;
  summaryProgress?: BestsellerSummaryProgress;
  onOpen: (book: BestsellerBook, focusSummary?: boolean) => void;
  onToggleWantToRead: (book: BestsellerBook) => void;
}) {
  return (
    <div className="group relative rounded-xl bg-[#0A0C12] hover:bg-[#11141E] border border-white/[0.07] hover:border-[#EA843D]/45 p-3 h-full flex flex-col justify-between gap-2.5 min-w-0 w-full transition-colors">
      <button
        type="button"
        onClick={() => onOpen(book, false)}
        className="text-left flex flex-col gap-2.5 min-w-0 w-full cursor-pointer flex-1"
      >
        <div className="relative w-full">
          <BestsellerCover
            src={book.coverUrl}
            title={book.title}
            author={book.author}
            isPublicDomainEdition={book.isPublicDomainEdition}
          />
          {book.isPublicDomainEdition && (
            <span className="absolute top-2 left-2 px-1.5 py-0.5 rounded bg-[#050507]/90 border border-[#EA843D]/55 text-[9px] font-bold uppercase tracking-wider text-[#EA843D]">
              1937 PD
            </span>
          )}
          {summaryProgress && summaryProgress.progressPct > 0 && (
            <span className="absolute bottom-2 left-2 px-1.5 py-0.5 rounded bg-[#050507]/90 border border-white/15 font-data tabular-nums text-[9px] font-semibold text-zinc-200">
              Summary {summaryProgress.progressPct}%
            </span>
          )}
          <span className="absolute bottom-2 right-2 w-8 h-8 rounded-lg bg-[#050507]/85 border border-white/15 text-[#EA843D] flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity">
            <BookOpen className="w-3.5 h-3.5" />
          </span>
        </div>

        <div className="space-y-0.5 min-w-0 w-full">
          <div className="text-xs font-bold text-white truncate leading-snug group-hover:text-[#F4A66C] transition-colors pr-6">
            {book.title}
          </div>
          <div className="text-[11px] text-zinc-400 truncate">{book.author}</div>
          <div className="font-data tabular-nums text-[10px] text-zinc-500 truncate pt-0.5">
            {book.rating ? `${book.rating.toFixed(1)}★ · ` : ''}
            {book.pageCount ? `${book.pageCount}p · ` : ''}
            {book.summaryMinutes}m summary
          </div>
        </div>
      </button>

      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          onToggleWantToRead(book);
        }}
        aria-pressed={isSaved}
        aria-label={isSaved ? `Remove ${book.title} from Want to Read` : `Save ${book.title} to Want to Read`}
        title={isSaved ? 'Saved in Want to Read' : 'Save to Want to Read'}
        className={`absolute top-5 right-5 w-7 h-7 rounded-lg border flex items-center justify-center transition-colors cursor-pointer ${
          isSaved
            ? 'bg-[#EA843D] border-[#EA843D] text-[#050507]'
            : 'bg-[#050507]/85 border-white/15 text-zinc-300 hover:text-white hover:border-white/35'
        }`}
      >
        <Bookmark className={`w-3.5 h-3.5 ${isSaved ? 'fill-current' : ''}`} />
      </button>
    </div>
  );
}

/**
 * Shown FIRST in Audiobooks Search when a user searches a modern bestseller (e.g. "Atomic Habits").
 * Exposes all 4 legal actions directly on the card + 1-click access to Original 1937 PD playback if applicable.
 */
export function BestsellerSearchCard({
  book,
  isSaved,
  summaryProgress,
  onOpen,
  onToggleWantToRead,
  onPlayPublicDomain1937,
}: {
  book: BestsellerBook;
  isSaved: boolean;
  summaryProgress?: BestsellerSummaryProgress;
  onOpen: (book: BestsellerBook, focusSummary?: boolean) => void;
  onToggleWantToRead: (book: BestsellerBook) => void;
  onPlayPublicDomain1937?: (book: BestsellerBook) => void;
}) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [previewPlaying, setPreviewPlaying] = useState(false);
  const [libraryMenuOpen, setLibraryMenuOpen] = useState(false);

  useEffect(() => {
    return () => {
      if (audioRef.current) {
        audioRef.current.pause();
      }
    };
  }, []);

  const handleTogglePreviewAudio = () => {
    const el = audioRef.current;
    if (!el || !book.previewAudioUrl) return;
    if (previewPlaying) {
      el.pause();
      setPreviewPlaying(false);
    } else {
      void el
        .play()
        .then(() => setPreviewPlaying(true))
        .catch(() => setPreviewPlaying(false));
    }
  };

  return (
    <article className="rounded-xl bg-[#0A0C12] border border-white/[0.08] p-4 flex flex-col sm:flex-row gap-4">
      <button
        type="button"
        onClick={() => onOpen(book, false)}
        className="w-24 sm:w-28 aspect-[3/4] shrink-0 cursor-pointer self-start"
      >
        <BestsellerCover
          src={book.coverUrl}
          title={book.title}
          author={book.author}
          isPublicDomainEdition={book.isPublicDomainEdition}
          className="w-full h-full"
        />
      </button>

      <div className="flex-1 min-w-0 space-y-2.5">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0 space-y-0.5">
            <div className="flex flex-wrap items-center gap-2 text-[11px] text-zinc-400">
              <span className="font-semibold text-[#EA843D]">
                {book.isPublicDomainEdition
                  ? book.editionLabel || 'Original 1937 Public Domain Edition'
                  : 'Bestseller · Legal Access'}
              </span>
              <span>· {book.category}</span>
              <span>· {book.year}</span>
              {book.rating && (
                <span className="inline-flex items-center gap-0.5 font-data tabular-nums text-zinc-300">
                  <Star className="w-3 h-3 text-[#EA843D] fill-current" />
                  {book.rating.toFixed(1)}
                </span>
              )}
              {book.pageCount && (
                <span className="font-data tabular-nums text-zinc-500">{book.pageCount} pages</span>
              )}
            </div>
            <button
              type="button"
              onClick={() => onOpen(book, false)}
              className="text-left text-base font-extrabold text-white hover:text-[#F4A66C] transition-colors cursor-pointer truncate block max-w-full"
            >
              {book.title}
            </button>
            <div className="text-xs text-zinc-300 truncate">{book.author}</div>
          </div>

          <button
            type="button"
            onClick={() => onToggleWantToRead(book)}
            aria-pressed={isSaved}
            className={`inline-flex items-center gap-1.5 h-8 px-2.5 rounded-lg border text-xs font-semibold shrink-0 cursor-pointer transition-colors ${
              isSaved
                ? 'bg-[#EA843D]/15 border-[#EA843D] text-[#EA843D]'
                : 'bg-white/[0.04] hover:bg-white/[0.08] border-white/10 text-zinc-300 hover:text-white'
            }`}
          >
            <Bookmark className={`w-3.5 h-3.5 ${isSaved ? 'fill-current' : ''}`} />
            <span className="hidden sm:inline">{isSaved ? 'Want to Read' : 'Save'}</span>
          </button>
        </div>

        <p className="text-xs text-zinc-400 line-clamp-2 leading-relaxed">{book.description}</p>

        {/* Official Preview Audio Element (Sample Only — NEVER full copyrighted book) */}
        {book.previewAudioUrl && (
          <audio
            ref={audioRef}
            src={book.previewAudioUrl}
            preload="none"
            onEnded={() => setPreviewPlaying(false)}
            onPause={() => setPreviewPlaying(false)}
          />
        )}

        {/* 4 Legal Actions Row */}
        <div className="flex flex-wrap items-center gap-2 pt-1">
          {book.isPublicDomainEdition && onPlayPublicDomain1937 && (
            <button
              type="button"
              onClick={() => onPlayPublicDomain1937(book)}
              className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg bg-[#EA843D] hover:bg-[#F3934E] text-[#050507] text-xs font-extrabold cursor-pointer transition-colors"
            >
              <Play className="w-3.5 h-3.5 fill-current" />
              <span>Play Original 1937 Public Domain Edition</span>
            </button>
          )}

          {/* Action 1: Listen Preview (Official Sample Only) */}
          {book.previewAudioUrl ? (
            <button
              type="button"
              onClick={handleTogglePreviewAudio}
              className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg bg-white/[0.07] hover:bg-white/[0.13] border border-white/12 text-xs font-semibold text-white cursor-pointer transition-colors"
            >
              {previewPlaying ? (
                <Pause className="w-3.5 h-3.5 text-[#EA843D] fill-current" />
              ) : (
                <Volume2 className="w-3.5 h-3.5 text-[#EA843D]" />
              )}
              <span>{previewPlaying ? 'Pause Preview' : 'Listen Preview'}</span>
            </button>
          ) : book.previewWebUrl ? (
            <a
              href={book.previewWebUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg bg-white/[0.07] hover:bg-white/[0.13] border border-white/12 text-xs font-semibold text-white transition-colors"
            >
              <Volume2 className="w-3.5 h-3.5 text-[#EA843D]" />
              <span>Listen / Read Preview</span>
              <ExternalLink className="w-3 h-3 text-zinc-400" />
            </a>
          ) : null}

          {/* Action 4: 10-Min Summary */}
          <button
            type="button"
            onClick={() => onOpen(book, true)}
            className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg bg-[#EA843D]/15 hover:bg-[#EA843D]/25 border border-[#EA843D]/45 text-xs font-semibold text-[#F4A66C] cursor-pointer transition-colors"
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>
              10-Min Summary
              {summaryProgress && summaryProgress.progressPct > 0
                ? ` (${summaryProgress.progressPct}%)`
                : ''}
            </span>
          </button>

          {/* Action 2: Borrow via Library */}
          <button
            type="button"
            onClick={() => setLibraryMenuOpen((v) => !v)}
            aria-expanded={libraryMenuOpen}
            className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg bg-white/[0.05] hover:bg-white/[0.1] border border-white/10 text-xs font-semibold text-zinc-200 cursor-pointer transition-colors"
          >
            <Library className="w-3.5 h-3.5 text-[#EA843D]" />
            <span>Borrow with Library Card</span>
          </button>

          {/* Action 3: Listen on Audible / Spotify / Kobo */}
          <a
            href={book.audibleUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 h-8 px-2.5 rounded-lg bg-white/[0.04] hover:bg-white/[0.1] border border-white/10 text-[11px] font-semibold text-zinc-200 transition-colors"
          >
            <span>Opens Audible</span>
            <ExternalLink className="w-3 h-3 text-[#EA843D]" />
          </a>
          <a
            href={book.spotifyUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 h-8 px-2.5 rounded-lg bg-white/[0.04] hover:bg-white/[0.1] border border-white/10 text-[11px] font-semibold text-zinc-300 hover:text-white transition-colors"
          >
            <span>Opens Spotify</span>
            <ExternalLink className="w-3 h-3 text-zinc-400" />
          </a>
          <a
            href={book.koboUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 h-8 px-2.5 rounded-lg bg-white/[0.04] hover:bg-white/[0.1] border border-white/10 text-[11px] font-semibold text-zinc-300 hover:text-white transition-colors"
          >
            <span>Opens Kobo</span>
            <ExternalLink className="w-3 h-3 text-zinc-400" />
          </a>
        </div>

        {libraryMenuOpen && (
          <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-white/[0.07] text-xs">
            <span className="text-zinc-400">Borrow free with your library card:</span>
            <a
              href={book.libbyUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 text-white font-semibold"
            >
              <span>Libby</span>
              <ExternalLink className="w-3 h-3 text-[#EA843D]" />
            </a>
            <a
              href={book.overdriveUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 text-white font-semibold"
            >
              <span>OverDrive</span>
              <ExternalLink className="w-3 h-3 text-[#EA843D]" />
            </a>
            <a
              href={book.hooplaUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 text-white font-semibold"
            >
              <span>Hoopla</span>
              <ExternalLink className="w-3 h-3 text-[#EA843D]" />
            </a>
          </div>
        )}
      </div>
    </article>
  );
}

interface BeatsBestsellerDetailViewProps {
  book: BestsellerBook;
  initialFocusSummary?: boolean;
  isSaved: boolean;
  summaryProgress?: BestsellerSummaryProgress;
  publicDomainLoading?: boolean;
  onBack: () => void;
  onToggleWantToRead: (book: BestsellerBook) => void;
  onToggleSummaryIdeaRead: (book: BestsellerBook, ideaIndex: number) => void;
  onPlayPublicDomain1937: (book: BestsellerBook) => void;
}

export function BeatsBestsellerDetailView({
  book,
  initialFocusSummary = false,
  isSaved,
  summaryProgress,
  publicDomainLoading = false,
  onBack,
  onToggleWantToRead,
  onToggleSummaryIdeaRead,
  onPlayPublicDomain1937,
}: BeatsBestsellerDetailViewProps) {
  const summarySectionRef = useRef<HTMLElement | null>(null);
  const previewAudioRef = useRef<HTMLAudioElement | null>(null);
  const [previewPlaying, setPreviewPlaying] = useState(false);
  const [previewTimeSec, setPreviewTimeSec] = useState(0);
  const [previewDurationSec, setPreviewDurationSec] = useState(0);
  const [previewError, setPreviewError] = useState(false);
  const [showLibraryOptions, setShowLibraryOptions] = useState(true);

  const completedSet = new Set(summaryProgress?.completedIdeaIndices ?? []);
  const completedCount = completedSet.size;
  const totalIdeas = book.summaryIdeas.length;
  const progressPct =
    totalIdeas > 0 ? Math.round((completedCount / totalIdeas) * 100) : 0;

  useEffect(() => {
    setPreviewPlaying(false);
    setPreviewTimeSec(0);
    setPreviewDurationSec(0);
    setPreviewError(false);
    setShowLibraryOptions(true);
    if (previewAudioRef.current) {
      previewAudioRef.current.pause();
      previewAudioRef.current.currentTime = 0;
    }
  }, [book.id]);

  useEffect(() => {
    if (initialFocusSummary && summarySectionRef.current) {
      summarySectionRef.current.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }, [initialFocusSummary, book.id]);

  const handleTogglePreview = () => {
    const el = previewAudioRef.current;
    if (!el || !book.previewAudioUrl) return;
    setPreviewError(false);
    if (previewPlaying) {
      el.pause();
      setPreviewPlaying(false);
    } else {
      void el
        .play()
        .then(() => setPreviewPlaying(true))
        .catch(() => {
          setPreviewPlaying(false);
          setPreviewError(true);
        });
    }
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

      {/* Top Metadata + Legal Discovery Card */}
      <div className="rounded-2xl bg-[#0A0C12] border border-white/[0.08] p-5 flex flex-col md:flex-row gap-6">
        <BestsellerCover
          src={book.coverUrl}
          title={book.title}
          author={book.author}
          isPublicDomainEdition={book.isPublicDomainEdition}
          className="w-40 sm:w-44 aspect-[3/4] shrink-0 mx-auto md:mx-0"
        />

        <div className="flex-1 min-w-0 space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="space-y-1 min-w-0">
              <div className="flex flex-wrap items-center gap-2 text-xs text-zinc-400">
                <span className="font-semibold text-[#EA843D]">
                  {book.isPublicDomainEdition
                    ? book.editionLabel || 'Original 1937 Public Domain Edition'
                    : 'New Bestseller · Legal Discovery'}
                </span>
                <span>· {book.category}</span>
                <span>· {book.year}</span>
                {book.pageCount && (
                  <span className="font-data tabular-nums">· {book.pageCount} pages</span>
                )}
                {book.rating && (
                  <span className="inline-flex items-center gap-1 font-data tabular-nums text-zinc-200">
                    · <Star className="w-3 h-3 text-[#EA843D] fill-current" />
                    {book.rating.toFixed(1)}
                    {book.ratingsCount ? ` (${book.ratingsCount.toLocaleString()})` : ''}
                  </span>
                )}
              </div>
              <h2 className="text-2xl font-extrabold text-white tracking-tight leading-tight">
                {book.title}
              </h2>
              <div className="text-sm font-medium text-zinc-300">{book.author}</div>
            </div>

            <button
              type="button"
              onClick={() => onToggleWantToRead(book)}
              aria-pressed={isSaved}
              className={`inline-flex items-center gap-1.5 h-9 px-3.5 rounded-xl border text-xs font-semibold cursor-pointer transition-colors shrink-0 ${
                isSaved
                  ? 'bg-[#EA843D]/15 border-[#EA843D] text-[#EA843D]'
                  : 'bg-white/[0.05] hover:bg-white/[0.1] border-white/10 text-white'
              }`}
            >
              <Bookmark className={`w-3.5 h-3.5 ${isSaved ? 'fill-current' : ''}`} />
              <span>{isSaved ? 'Saved in Want to Read' : 'Save to Want to Read'}</span>
            </button>
          </div>

          <p className="text-xs sm:text-sm text-zinc-300 leading-relaxed max-w-3xl">
            {book.description}
          </p>

          {/* Clear Legal Notice */}
          <div className="rounded-xl bg-[#050507] border border-white/[0.07] px-3.5 py-2.5 text-[11px] text-zinc-400 leading-relaxed">
            {book.isPublicDomainEdition ? (
              <span>
                <strong className="text-[#EA843D]">Original 1937 Public Domain Edition:</strong>{' '}
                Only the original 1937 public domain text/audio is played in full inside ANIBEATS (not modern revised editions).
              </span>
            ) : (
              <span>
                <strong className="text-zinc-200">Copyrighted Bestseller:</strong> ANIBEATS never hosts copyrighted full audiobooks. Listen to the official publisher sample, borrow free with your library card, open on Audible / Spotify / Kobo, or read ANIBEATS&apos; original 10-min summary below.
              </span>
            )}
          </div>

          {/* Original 1937 Public Domain Full Playback Button (Think and Grow Rich ONLY) */}
          {book.isPublicDomainEdition && (
            <div className="pt-0.5">
              <button
                type="button"
                disabled={publicDomainLoading}
                onClick={() => onPlayPublicDomain1937(book)}
                className="inline-flex items-center gap-2 h-10 px-5 rounded-xl bg-[#EA843D] hover:bg-[#F3934E] disabled:opacity-60 text-[#050507] text-xs font-extrabold cursor-pointer transition-colors"
              >
                <Headphones className="w-4 h-4" />
                <span>
                  {publicDomainLoading
                    ? 'Opening Original 1937 Edition...'
                    : 'Listen Full Original 1937 Public Domain Edition'}
                </span>
              </button>
            </div>
          )}

          {/* 4 LEGAL ACTIONS GRID */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
            {/* 1. Listen Preview (Official Publisher Sample Only) */}
            <div className="rounded-xl bg-[#06070B] border border-white/[0.08] p-3.5 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-xs font-bold text-white">
                  <Volume2 className="w-3.5 h-3.5 text-[#EA843D]" />
                  <span>1. Listen Preview</span>
                </div>
                <span className="text-[10px] text-zinc-500">Official sample only</span>
              </div>

              {book.previewAudioUrl ? (
                <div className="space-y-2">
                  <audio
                    ref={previewAudioRef}
                    src={book.previewAudioUrl}
                    preload="metadata"
                    onTimeUpdate={(e) => setPreviewTimeSec(e.currentTarget.currentTime)}
                    onLoadedMetadata={(e) => setPreviewDurationSec(e.currentTarget.duration || 0)}
                    onEnded={() => setPreviewPlaying(false)}
                    onError={() => {
                      setPreviewPlaying(false);
                      setPreviewError(true);
                    }}
                  />
                  <div className="flex items-center gap-2.5">
                    <button
                      type="button"
                      onClick={handleTogglePreview}
                      className="inline-flex items-center gap-1.5 h-8 px-3.5 rounded-lg bg-[#EA843D] hover:bg-[#F3934E] text-[#050507] text-xs font-extrabold cursor-pointer transition-colors shrink-0"
                    >
                      {previewPlaying ? (
                        <Pause className="w-3.5 h-3.5 fill-current" />
                      ) : (
                        <Play className="w-3.5 h-3.5 fill-current" />
                      )}
                      <span>{previewPlaying ? 'Pause Sample' : 'Play Sample'}</span>
                    </button>
                    <div className="flex-1 min-w-0 space-y-1">
                      <div className="w-full h-1.5 rounded-full bg-white/10 overflow-hidden">
                        <div
                          className="h-full bg-[#EA843D] rounded-full transition-all"
                          style={{
                            width:
                              previewDurationSec > 0
                                ? `${Math.min(100, (previewTimeSec / previewDurationSec) * 100)}%`
                                : '0%',
                          }}
                        />
                      </div>
                      <div className="flex items-center justify-between font-data tabular-nums text-[10px] text-zinc-500">
                        <span>{formatAudiobookTimestamp(previewTimeSec)}</span>
                        <span>
                          {previewDurationSec > 0
                            ? formatAudiobookTimestamp(previewDurationSec)
                            : 'Sample'}
                        </span>
                      </div>
                    </div>
                  </div>
                  {previewError && book.previewWebUrl && (
                    <a
                      href={book.previewWebUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#EA843D] hover:underline"
                    >
                      <span>Open Official Google Books Sample</span>
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  )}
                </div>
              ) : (
                <div className="flex flex-wrap items-center gap-2">
                  {book.previewWebUrl && (
                    <a
                      href={book.previewWebUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg bg-white/[0.07] hover:bg-white/[0.13] border border-white/10 text-xs font-semibold text-white transition-colors"
                    >
                      <span>Open Google Books Preview</span>
                      <ExternalLink className="w-3 h-3 text-[#EA843D]" />
                    </a>
                  )}
                </div>
              )}
            </div>

            {/* 2. Borrow via Library */}
            <div className="rounded-xl bg-[#06070B] border border-white/[0.08] p-3.5 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-xs font-bold text-white">
                  <Library className="w-3.5 h-3.5 text-[#EA843D]" />
                  <span>2. Borrow via Library</span>
                </div>
                <span className="text-[10px] text-zinc-500">Free with library card</span>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setShowLibraryOptions((v) => !v)}
                  aria-expanded={showLibraryOptions}
                  className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg bg-white/[0.07] hover:bg-white/[0.13] border border-white/10 text-xs font-semibold text-white cursor-pointer transition-colors"
                >
                  <Library className="w-3.5 h-3.5 text-[#EA843D]" />
                  <span>Borrow with Library Card</span>
                </button>
                {showLibraryOptions && (
                  <>
                    <a
                      href={book.libbyUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 h-8 px-2.5 rounded-lg bg-white/[0.04] hover:bg-white/[0.1] border border-white/10 text-[11px] font-semibold text-zinc-200 transition-colors"
                    >
                      <span>Libby</span>
                      <ExternalLink className="w-3 h-3 text-[#EA843D]" />
                    </a>
                    <a
                      href={book.overdriveUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 h-8 px-2.5 rounded-lg bg-white/[0.04] hover:bg-white/[0.1] border border-white/10 text-[11px] font-semibold text-zinc-200 transition-colors"
                    >
                      <span>OverDrive</span>
                      <ExternalLink className="w-3 h-3 text-zinc-400" />
                    </a>
                    <a
                      href={book.hooplaUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 h-8 px-2.5 rounded-lg bg-white/[0.04] hover:bg-white/[0.1] border border-white/10 text-[11px] font-semibold text-zinc-200 transition-colors"
                    >
                      <span>Hoopla</span>
                      <ExternalLink className="w-3 h-3 text-zinc-400" />
                    </a>
                  </>
                )}
              </div>
            </div>

            {/* 3. Listen on Audible / Spotify / Kobo */}
            <div className="rounded-xl bg-[#06070B] border border-white/[0.08] p-3.5 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-xs font-bold text-white">
                  <ExternalLink className="w-3.5 h-3.5 text-[#EA843D]" />
                  <span>3. Listen on Official Platforms</span>
                </div>
                <span className="text-[10px] text-zinc-500">External link</span>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <a
                  href={book.audibleUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg bg-white/[0.07] hover:bg-white/[0.13] border border-white/10 text-xs font-semibold text-white transition-colors"
                >
                  <span>Opens Audible</span>
                  <ExternalLink className="w-3 h-3 text-[#EA843D]" />
                </a>
                <a
                  href={book.spotifyUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg bg-white/[0.05] hover:bg-white/[0.11] border border-white/10 text-xs font-semibold text-zinc-200 hover:text-white transition-colors"
                >
                  <span>Opens Spotify</span>
                  <ExternalLink className="w-3 h-3 text-zinc-400" />
                </a>
                <a
                  href={book.koboUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg bg-white/[0.05] hover:bg-white/[0.11] border border-white/10 text-xs font-semibold text-zinc-200 hover:text-white transition-colors"
                >
                  <span>Opens Kobo</span>
                  <ExternalLink className="w-3 h-3 text-zinc-400" />
                </a>
              </div>
            </div>

            {/* 4. 10-Min Summary Jump Card */}
            <div className="rounded-xl bg-[#06070B] border border-white/[0.08] p-3.5 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-xs font-bold text-white">
                  <Sparkles className="w-3.5 h-3.5 text-[#EA843D]" />
                  <span>4. {book.summaryMinutes}-Min Summary</span>
                </div>
                <span className="font-data tabular-nums text-[10px] text-zinc-400">
                  {completedCount}/{totalIdeas} ideas read ({progressPct}%)
                </span>
              </div>
              <div className="flex items-center justify-between gap-3">
                <div className="flex-1 h-1.5 rounded-full bg-white/10 overflow-hidden">
                  <div
                    className="h-full bg-[#EA843D] rounded-full transition-all"
                    style={{ width: `${progressPct}%` }}
                  />
                </div>
                <button
                  type="button"
                  onClick={() =>
                    summarySectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
                  }
                  className="h-8 px-3 rounded-lg bg-[#EA843D]/15 hover:bg-[#EA843D]/25 border border-[#EA843D]/50 text-xs font-semibold text-[#F4A66C] cursor-pointer transition-colors shrink-0"
                >
                  Read Key Ideas
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* ANIBEATS Original 10-Min Summary Section (5–7 Key Ideas in Our Own Words) */}
      <section
        ref={summarySectionRef}
        className="rounded-2xl bg-[#0A0C12] border border-white/[0.08] p-5 space-y-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-3 pb-3.5 border-b border-white/[0.07]">
          <div className="space-y-0.5">
            <div className="flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-[#EA843D]" />
              <h3 className="text-base font-extrabold text-white tracking-tight">
                {book.summaryMinutes}-Min Summary · ANIBEATS Original
              </h3>
            </div>
            <p className="text-xs text-zinc-400">
              {totalIdeas} key ideas written in ANIBEATS&apos; own words for fast learning — not excerpts or full book text. Progress below tracks your summary reading only.
            </p>
          </div>
          <div className="flex items-center gap-2 font-data tabular-nums text-xs text-zinc-300">
            <Clock className="w-3.5 h-3.5 text-[#EA843D]" />
            <span>
              {completedCount}/{totalIdeas} ideas · {progressPct}%
            </span>
          </div>
        </div>

        <div className="space-y-3">
          {book.summaryIdeas.map((idea) => {
            const isRead = completedSet.has(idea.index);
            return (
              <article
                key={idea.index}
                className={`rounded-xl border p-4 space-y-2.5 transition-colors ${
                  isRead
                    ? 'bg-[#0D1017] border-[#EA843D]/40'
                    : 'bg-[#06070B] border-white/[0.07]'
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="space-y-0.5 min-w-0">
                    <div className="flex items-center gap-2 text-[11px] font-data tabular-nums text-zinc-500">
                      <span className="text-[#EA843D] font-bold">
                        IDEA {String(idea.index).padStart(2, '0')}
                      </span>
                      <span>· ~{idea.readMinutes} min read</span>
                    </div>
                    <h4 className="text-sm font-bold text-white leading-snug">{idea.title}</h4>
                  </div>

                  <button
                    type="button"
                    onClick={() => onToggleSummaryIdeaRead(book, idea.index)}
                    aria-pressed={isRead}
                    className={`inline-flex items-center gap-1 h-7 px-2.5 rounded-lg border text-[11px] font-semibold shrink-0 cursor-pointer transition-colors ${
                      isRead
                        ? 'bg-[#EA843D] border-[#EA843D] text-[#050507]'
                        : 'bg-white/[0.04] hover:bg-white/[0.1] border-white/10 text-zinc-300 hover:text-white'
                    }`}
                  >
                    <Check className="w-3 h-3" />
                    <span>{isRead ? 'Read' : 'Mark Read'}</span>
                  </button>
                </div>

                <p className="text-xs sm:text-sm text-zinc-300 leading-relaxed">{idea.body}</p>

                <div className="rounded-lg bg-white/[0.03] border-l-2 border-[#EA843D] px-3 py-2 text-xs text-zinc-200">
                  <span className="font-bold text-[#EA843D] mr-1.5">Key Takeaway:</span>
                  <span>{idea.keyTakeaway}</span>
                </div>
              </article>
            );
          })}
        </div>
      </section>
    </div>
  );
}
