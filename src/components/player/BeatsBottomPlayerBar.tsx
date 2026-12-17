import { useState, type RefObject } from 'react';
import {
  ArrowDown,
  ArrowUp,
  BookOpen,
  BookOpenText,
  Disc3,
  ExternalLink,
  Film,
  Flame,
  Headphones,
  Heart,
  ListMusic,
  Loader2,
  Mic2,
  Moon,
  Pause,
  Play,
  Repeat,
  Repeat1,
  RotateCcw,
  RotateCw,
  Shuffle,
  SkipBack,
  SkipForward,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import type {
  AudiobookBookmark,
  AudiobookSleepTimerMode,
  AudiobookSpeed,
  BestsellerSummaryProgress,
  WantToReadItem,
} from '../../types/audiobooks';
import type { PodcastEpisodeItem } from '../../types/beatsPodcasts';
import type { LiveBeatsSong } from '../../types/beatsLive';
import type { JamendoTrack } from '../../types/jamendo';
import type { SonicTrackItem, TrackPlayMode } from '../../types/sonicOrb';
import { formatAudiobookTimestamp } from '../../utils/audiobookStorage';
import { formatPodcastTimestamp } from '../../utils/podcastStorage';
import { AddToPlaylistButton } from '../library/AddToPlaylistButton';
import { OfflineDownloadButton } from '../OfflineDownloadButton';
import { BeatsAudiobookPanel } from './BeatsAudiobookPanel';
import { BeatsLyricsPanel } from './BeatsLyricsPanel';
import { BeatsPodcastPanel } from './BeatsPodcastPanel';
import type { BeatsPlayerSnapshot } from './BeatsSonicPlayer';

interface BeatsBottomPlayerBarProps {
  snapshot: BeatsPlayerSnapshot;
  activeTrackId: string;
  queue: SonicTrackItem[];
  fallbackArtwork: string;
  titleOverride?: string;
  artistOverride?: string;
  artworkOverride?: string;
  queueLabel?: string;
  isFavorite: boolean;
  favoriteIds: string[];
  queueDrawerOpen: boolean;
  lyricsOpen: boolean;
  podcastPanelOpen?: boolean;
  podcastUsername?: string;
  audiobookPanelOpen?: boolean;
  audiobookBookmarks?: AudiobookBookmark[];
  popCount?: number;
  isPoppedCurrent?: boolean;
  isPoppingCurrent?: boolean;
  popCooldownSeconds?: number;
  showPopCount?: boolean;
  spotifyEmbedHostRef: RefObject<HTMLDivElement | null>;
  onSelectMode: (mode: TrackPlayMode) => void;
  onToggleFavorite: (trackId: string) => void;
  onTogglePlay: () => void;
  onPrev: () => void;
  onNext: () => void;
  onSkipSeconds?: (deltaSec: number) => void;
  onCyclePlaybackRate?: () => void;
  onPlayPodcastFromQueue?: (episode: PodcastEpisodeItem) => void;
  onReorderPodcastQueue?: (fromIndex: number, toIndex: number) => void;
  onRemovePodcastQueueItem?: (episodeId: string) => void;
  onTogglePodcastPanel?: () => void;
  onToggleAudiobookPanel?: () => void;
  onSelectAudiobookChapter?: (chapterIndex: number) => void;
  onJumpToAudiobookBookmark?: (bookmark: AudiobookBookmark) => void;
  onAddManualAudiobookBookmark?: (note: string) => void;
  onDeleteAudiobookBookmark?: (bookmarkId: string) => void;
  onChangeAudiobookSpeed?: (speed: AudiobookSpeed) => void;
  onCycleAudiobookSpeed?: () => void;
  onChangeAudiobookSleepTimer?: (mode: AudiobookSleepTimerMode) => void;
  onToggleShuffle: () => void;
  onCycleRepeat: () => void;
  onSeekMs: (ms: number) => void;
  onVolumeChange: (vol: number) => void;
  onToggleMute: () => void;
  onToggleQueueDrawer: () => void;
  onToggleLyrics: () => void;
  onPopCurrent?: () => void;
  onRetry?: () => void;
  onCycleQuality?: () => void;
  onSelectTrack: (trackId: string) => void;
  onJumpToOrb: () => void;
  wantToReadItems?: WantToReadItem[];
  summaryProgressById?: Record<string, BestsellerSummaryProgress>;
  onOpenWantToReadItem?: (item: WantToReadItem) => void;
}

function formatMs(ms: number): string {
  if (!Number.isFinite(ms) || ms <= 0) return '0:00';
  const totalSec = Math.floor(ms / 1000);
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return `${mins}:${String(secs).padStart(2, '0')}`;
}

export function BeatsBottomPlayerBar({
  snapshot,
  activeTrackId,
  queue,
  fallbackArtwork,
  titleOverride,
  artistOverride,
  artworkOverride,
  queueLabel,
  isFavorite,
  favoriteIds,
  queueDrawerOpen,
  lyricsOpen,
  podcastPanelOpen = false,
  podcastUsername = 'Baboucarr',
  audiobookPanelOpen = false,
  audiobookBookmarks = [],
  popCount = 0,
  isPoppedCurrent = false,
  isPoppingCurrent = false,
  popCooldownSeconds = 0,
  showPopCount = false,
  spotifyEmbedHostRef: _spotifyEmbedHostRef,
  onSelectMode,
  onToggleFavorite,
  onTogglePlay,
  onPrev,
  onNext,
  onSkipSeconds,
  onCyclePlaybackRate,
  onPlayPodcastFromQueue,
  onReorderPodcastQueue,
  onRemovePodcastQueueItem,
  onTogglePodcastPanel,
  onToggleAudiobookPanel,
  onSelectAudiobookChapter,
  onJumpToAudiobookBookmark,
  onAddManualAudiobookBookmark,
  onDeleteAudiobookBookmark,
  onChangeAudiobookSpeed,
  onCycleAudiobookSpeed,
  onChangeAudiobookSleepTimer,
  onToggleShuffle,
  onCycleRepeat,
  onSeekMs,
  onVolumeChange,
  onToggleMute,
  onToggleQueueDrawer,
  onToggleLyrics,
  onPopCurrent,
  onRetry,
  onCycleQuality,
  onSelectTrack,
  onJumpToOrb,
  wantToReadItems = [],
  summaryProgressById = {},
  onOpenWantToReadItem,
}: BeatsBottomPlayerBarProps) {
  const [libraryDrawerTab, setLibraryDrawerTab] = useState<'queue' | 'want-to-read'>('queue');
  const isPodcast = Boolean(snapshot.isPodcast && snapshot.podcastEpisode);
  const isAudiobook = Boolean(
    snapshot.isAudiobook && snapshot.audiobookBook && snapshot.audiobookChapter
  );
  const shownTitle = (titleOverride ?? snapshot.displayTitle).trim();
  const shownArtist = (artistOverride ?? snapshot.displayArtist).trim();
  const hasTrack = Boolean(shownTitle);
  const currentBarTrackId =
    snapshot.liveSongId ||
    snapshot.youtubeTrackId ||
    snapshot.jamendoTrackId ||
    snapshot.radarUploadId ||
    activeTrackId;
  const isAudioOnlyLibraryTrack = Boolean(
    isAudiobook || isPodcast || snapshot.jamendoTrackId || snapshot.radarUploadId
  );
  const isPlaying = hasTrack && snapshot.status === 'playing';
  const hasPlaybackStarted =
    hasTrack &&
    (snapshot.status === 'playing' || snapshot.status === 'paused' || snapshot.positionMs > 0);
  const artworkSrc =
    hasTrack ? artworkOverride || snapshot.artworkUrl || fallbackArtwork : '';
  const currentQueueIdx = activeTrackId
    ? Math.max(
        0,
        queue.findIndex((t) => t.id === activeTrackId)
      )
    : -1;
  const progressMax = Math.max(1000, snapshot.durationMs || 1000);
  const progressPct =
    hasTrack && snapshot.durationMs > 0
      ? Math.min(100, Math.max(0, (snapshot.positionMs / progressMax) * 100))
      : 0;

  const isPreviewMode = Boolean(
    hasTrack &&
      !isAudioOnlyLibraryTrack &&
      (snapshot.exactFullNotFound ||
        snapshot.anibeatsSource === 'spotify-preview' ||
        (!snapshot.youtubeVideoId && !snapshot.mp3Url && Boolean(snapshot.previewUrl)))
  );
  const isFullSongMode = Boolean(
    hasTrack &&
      !isPreviewMode &&
      (isAudioOnlyLibraryTrack ||
        snapshot.isLocalAudioMode ||
        snapshot.anibeatsSource === 'mp3' ||
        snapshot.anibeatsSource === 'youtube-audio' ||
        snapshot.activeMode === 'video' ||
        Boolean(snapshot.mp3Url || snapshot.youtubeVideoId))
  );

  return (
    <div className="fixed bottom-0 left-0 right-0 z-50 w-full bg-[#07070A]/96 backdrop-blur-md text-[#F4F2EE] border-t border-white/10 shadow-[0_-20px_52px_-12px_rgba(0,0,0,0.8)] pb-[env(safe-area-inset-bottom)]">
      {/* Thin animated orange loading bar at top edge while buffering */}
      {hasTrack && (snapshot.status === 'loading' || snapshot.isBuffering) && (
        <div
          aria-hidden="true"
          className="absolute top-0 inset-x-0 h-[2.5px] overflow-hidden pointer-events-none bg-white/5"
        >
          <div className="h-full bg-[#EA843D] anibeats-loading-bar" />
        </div>
      )}

      {/* Slide-Up Panel: Audiobooks (Chapters/Bookmarks/Sleep) OR Podcasts OR Music Lyrics */}
      {hasTrack &&
      isAudiobook &&
      snapshot.audiobookBook &&
      onToggleAudiobookPanel &&
      onSelectAudiobookChapter &&
      onJumpToAudiobookBookmark &&
      onAddManualAudiobookBookmark &&
      onDeleteAudiobookBookmark &&
      onChangeAudiobookSpeed &&
      onChangeAudiobookSleepTimer ? (
        <BeatsAudiobookPanel
          open={audiobookPanelOpen}
          book={snapshot.audiobookBook}
          activeChapterIndex={snapshot.audiobookChapterIndex ?? 0}
          positionMs={snapshot.positionMs}
          isPlaying={isPlaying}
          speed={snapshot.audiobookSpeed ?? 1}
          sleepTimerMode={snapshot.audiobookSleepTimerMode ?? 'off'}
          sleepRemainingSec={snapshot.audiobookSleepRemainingSec ?? null}
          bookmarks={audiobookBookmarks}
          onSelectChapter={onSelectAudiobookChapter}
          onJumpToBookmark={onJumpToAudiobookBookmark}
          onAddManualBookmark={onAddManualAudiobookBookmark}
          onDeleteBookmark={onDeleteAudiobookBookmark}
          onChangeSpeed={onChangeAudiobookSpeed}
          onChangeSleepTimer={onChangeAudiobookSleepTimer}
          onClose={onToggleAudiobookPanel}
        />
      ) : hasTrack && isPodcast && snapshot.podcastEpisode && onTogglePodcastPanel ? (
        <BeatsPodcastPanel
          open={podcastPanelOpen}
          episode={snapshot.podcastEpisode}
          inlineChapters={snapshot.podcastEpisode.chapters}
          positionMs={snapshot.positionMs}
          username={podcastUsername}
          onSeekMs={onSeekMs}
          onClose={onTogglePodcastPanel}
        />
      ) : hasTrack ? (
        <BeatsLyricsPanel
          open={lyricsOpen}
          title={shownTitle}
          artist={shownArtist}
          albumName={snapshot.displayCollection}
          durationSec={
            snapshot.durationMs > 0 ? Math.round(snapshot.durationMs / 1000) : undefined
          }
          youtubeId={snapshot.youtubeVideoId}
          positionMs={snapshot.positionMs}
          canSeek={snapshot.canSeek}
          onSeekMs={onSeekMs}
          onClose={onToggleLyrics}
        />
      ) : null}

      {/* Compact Popover Queue Drawer (Reorderable Podcast Up Next OR Music Track Queue) */}
      {queueDrawerOpen && isPodcast ? (
        <div className="border-b border-white/10 bg-[#0A0B0F] px-4 sm:px-6 py-4">
          <div className="max-w-[1380px] mx-auto">
            <div className="flex items-center justify-between gap-4 mb-3">
              <div className="flex items-center gap-3">
                <h4 className="font-data text-xs font-bold uppercase tracking-[0.14em] text-[#EA843D]">
                  Up Next · Podcasts
                </h4>
                <span className="font-data text-xs text-zinc-400 tabular-nums">
                  {snapshot.podcastQueue?.length ?? 0} episodes queued
                </span>
              </div>
              <button
                type="button"
                onClick={onToggleQueueDrawer}
                aria-label="Close podcast queue drawer"
                className="w-8 h-8 rounded-lg inline-flex items-center justify-center text-zinc-400 hover:text-white hover:bg-white/[0.06] cursor-pointer transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {!snapshot.podcastQueue || snapshot.podcastQueue.length === 0 ? (
              <p className="text-xs text-zinc-400 py-3">
                No episodes in Up Next yet. Use + Up Next on any episode card to build your queue.
              </p>
            ) : (
              <div className="space-y-1.5 max-h-60 overflow-y-auto pr-1">
                {snapshot.podcastQueue.map((ep, idx) => {
                  const isCurrent = ep.id === snapshot.podcastEpisode?.id;
                  return (
                    <div
                      key={ep.id}
                      className={`flex items-center justify-between gap-2 rounded-lg px-3 py-2 border transition-colors ${
                        isCurrent
                          ? 'bg-[#151210] border-[#EA843D]/70'
                          : 'bg-[#060608] border-white/[0.08] hover:border-white/20'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => onPlayPodcastFromQueue?.(ep)}
                        className="min-w-0 flex-1 text-left cursor-pointer"
                      >
                        <p className="text-xs font-semibold text-white truncate">
                          <span className="font-data text-[11px] text-zinc-500 mr-2 tabular-nums">
                            {String(idx + 1).padStart(2, '0')}
                          </span>
                          {ep.title}
                        </p>
                        <p className="text-[11px] text-zinc-400 truncate mt-0.5">
                          {ep.podcastTitle}
                          {ep.durationSec > 0 ? ` · ${formatPodcastTimestamp(ep.durationSec)}` : ''}
                        </p>
                      </button>

                      <div className="flex items-center gap-1 shrink-0">
                        {onReorderPodcastQueue && (
                          <>
                            <button
                              type="button"
                              disabled={idx === 0}
                              onClick={() => onReorderPodcastQueue(idx, idx - 1)}
                              aria-label={`Move ${ep.title} up`}
                              className="w-7 h-7 rounded-md inline-flex items-center justify-center text-zinc-400 hover:text-white disabled:opacity-30 cursor-pointer transition-colors"
                            >
                              <ArrowUp className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              disabled={idx >= (snapshot.podcastQueue?.length ?? 1) - 1}
                              onClick={() => onReorderPodcastQueue(idx, idx + 1)}
                              aria-label={`Move ${ep.title} down`}
                              className="w-7 h-7 rounded-md inline-flex items-center justify-center text-zinc-400 hover:text-white disabled:opacity-30 cursor-pointer transition-colors"
                            >
                              <ArrowDown className="w-3.5 h-3.5" />
                            </button>
                          </>
                        )}
                        {onRemovePodcastQueueItem && (
                          <button
                            type="button"
                            onClick={() => onRemovePodcastQueueItem(ep.id)}
                            aria-label={`Remove ${ep.title} from Up Next`}
                            className="w-7 h-7 rounded-md inline-flex items-center justify-center text-zinc-500 hover:text-red-400 cursor-pointer transition-colors"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      ) : queueDrawerOpen ? (
        <div className="border-b border-white/10 bg-[#0A0B0F] px-4 sm:px-6 py-4">
          <div className="max-w-[1380px] mx-auto">
            <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setLibraryDrawerTab('queue')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold uppercase tracking-[0.12em] font-data cursor-pointer transition-colors border ${
                    libraryDrawerTab === 'queue'
                      ? 'bg-[#EA843D]/15 border-[#EA843D]/70 text-[#EA843D]'
                      : 'bg-white/[0.03] border-white/10 text-zinc-400 hover:text-white'
                  }`}
                >
                  {queueLabel ? `${queueLabel} Queue` : 'Track Queue'}
                </button>
                <button
                  type="button"
                  onClick={() => setLibraryDrawerTab('want-to-read')}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold uppercase tracking-[0.12em] font-data cursor-pointer transition-colors border ${
                    libraryDrawerTab === 'want-to-read'
                      ? 'bg-[#EA843D]/15 border-[#EA843D]/70 text-[#EA843D]'
                      : 'bg-white/[0.03] border-white/10 text-zinc-400 hover:text-white'
                  }`}
                >
                  <BookOpen className="w-3.5 h-3.5" />
                  <span>Want to Read ({wantToReadItems.length})</span>
                </button>
                <span className="hidden sm:inline font-data text-xs text-zinc-400 tabular-nums ml-1">
                  {libraryDrawerTab === 'queue'
                    ? `${currentQueueIdx + 1} / ${queue.length} · ${favoriteIds.length} saved`
                    : 'Summary progress only'}
                </span>
              </div>
              <button
                type="button"
                onClick={onToggleQueueDrawer}
                aria-label="Close queue drawer"
                className="w-8 h-8 rounded-lg inline-flex items-center justify-center text-zinc-400 hover:text-white hover:bg-white/[0.06] cursor-pointer transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {libraryDrawerTab === 'want-to-read' ? (
              wantToReadItems.length === 0 ? (
                <p className="text-xs text-zinc-400 py-3">
                  No books in Want to Read yet. Open Audiobooks and tap Save on any New Bestseller to track your reading list and 10-Min Summary progress.
                </p>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 max-h-56 overflow-y-auto pr-1">
                  {wantToReadItems.map((book) => {
                    const sumProg = summaryProgressById[book.bookId];
                    const pct = sumProg?.progressPct ?? 0;
                    return (
                      <button
                        key={book.bookId}
                        type="button"
                        onClick={() => {
                          onOpenWantToReadItem?.(book);
                          onToggleQueueDrawer();
                        }}
                        className="text-left flex items-center justify-between gap-2.5 rounded-lg px-3 py-2 border bg-[#060608] border-white/[0.08] hover:border-[#EA843D]/60 transition-colors cursor-pointer min-w-0"
                      >
                        <div className="min-w-0 flex-1 space-y-1">
                          <p className="text-xs font-semibold text-white truncate">{book.title}</p>
                          <p className="text-[11px] text-zinc-400 truncate">
                            {book.author} · {book.category}
                          </p>
                          <div className="w-full h-1 rounded-full bg-white/10 overflow-hidden">
                            <div
                              className="h-full bg-[#EA843D] rounded-full"
                              style={{ width: `${Math.max(0, Math.min(100, pct))}%` }}
                            />
                          </div>
                        </div>
                        <span className="font-data tabular-nums text-[10px] font-semibold text-[#EA843D] shrink-0">
                          {pct > 0 ? `${pct}%` : 'Summary'}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 max-h-56 overflow-y-auto pr-1">
                {queue.map((item, idx) => {
                  const isCurrent = item.id === activeTrackId;
                  const saved = favoriteIds.includes(item.id);
                  return (
                    <div
                      key={item.id}
                      className={`flex items-center justify-between gap-2 rounded-lg px-3 py-2 border transition-colors ${
                        isCurrent
                          ? 'bg-[#151210] border-[#EA843D]/70'
                          : 'bg-[#060608] border-white/[0.08] hover:border-white/20'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => onSelectTrack(item.id)}
                        className="min-w-0 flex-1 text-left cursor-pointer"
                      >
                        <p className="text-xs font-semibold text-white truncate">
                          <span className="font-data text-[11px] text-zinc-500 mr-2 tabular-nums">
                            {String(idx + 1).padStart(2, '0')}
                          </span>
                          {item.title}
                        </p>
                        <p className="text-[11px] text-zinc-400 truncate mt-0.5">
                          {item.artist} · {item.collection}
                        </p>
                      </button>

                      <div className="flex items-center gap-0.5 shrink-0">
                        <AddToPlaylistButton
                          song={{
                            songTitle: item.title,
                            artist: item.artist,
                            coverUrl: item.artworkUrl,
                            previewUrl: item.previewUrl,
                            fullUrl: item.mp3Url,
                          }}
                          size="xs"
                        />
                        <button
                          type="button"
                          onClick={() => onToggleFavorite(item.id)}
                          aria-label={saved ? `Remove ${item.title} from favorites` : `Save ${item.title} to favorites`}
                          className={`w-7 h-7 rounded-md inline-flex items-center justify-center shrink-0 cursor-pointer transition-colors ${
                            saved ? 'text-[#EA843D]' : 'text-zinc-500 hover:text-white'
                          }`}
                        >
                          <Heart className={`w-3.5 h-3.5 ${saved ? 'fill-current' : ''}`} />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      ) : null}

      {/* Main Bottom Transport Bar */}
      <div className="h-[72px] md:h-auto px-3 sm:px-5 lg:px-6 py-1.5 md:py-2.5 flex flex-col justify-center">
        <div className="max-w-[1440px] w-full mx-auto flex flex-col md:flex-row md:flex-wrap lg:flex-nowrap items-stretch md:items-center justify-between gap-1 md:gap-3 lg:gap-5">
          {/* Left: Current Track Thumbnail + Title + Artist + Favorite (+ Compact Mobile Play/Next) */}
          <div className="flex items-center gap-2 sm:gap-3 min-w-0 w-full md:w-auto lg:w-[270px] shrink-0">
            <button
              type="button"
              onClick={onJumpToOrb}
              aria-label="Jump to 3D Sonic Orb player"
              className="w-9 h-9 md:w-11 md:h-11 rounded-lg overflow-hidden bg-[#121216] border border-white/12 shrink-0 cursor-pointer hover:border-[#EA843D] transition-colors flex items-center justify-center"
            >
              {hasTrack && artworkSrc ? (
                <img
                  src={artworkSrc}
                  alt={`${shownTitle} cover art`}
                  referrerPolicy="no-referrer"
                  onError={(e) => {
                    e.currentTarget.style.display = 'none';
                  }}
                  className="w-full h-full object-cover"
                />
              ) : (
                <Disc3 className="w-5 h-5 text-zinc-500" aria-hidden="true" />
              )}
            </button>

            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2 min-w-0">
                <p
                  className={`text-xs sm:text-sm font-semibold truncate leading-tight ${
                    hasTrack ? 'text-white' : 'text-zinc-400'
                  }`}
                >
                  {hasTrack ? shownTitle : 'Pick a song to play'}
                </p>
                {hasTrack && (
                  <span
                    aria-hidden="true"
                    className="inline-flex items-end gap-[2px] h-3 shrink-0"
                  >
                    {[
                      { dur: '0.62s', delay: '0s' },
                      { dur: '0.48s', delay: '0.12s' },
                      { dur: '0.70s', delay: '0.22s' },
                      { dur: '0.52s', delay: '0.08s' },
                      { dur: '0.64s', delay: '0.18s' },
                    ].map((bar, idx) => (
                      <span
                        key={idx}
                        className={`w-[2px] rounded-full transition-opacity duration-200 ${
                          isPlaying
                            ? 'h-3 bg-[#EA843D] anibeats-eq-bar opacity-95'
                            : 'h-[3px] bg-zinc-500 opacity-45'
                        }`}
                        style={
                          isPlaying
                            ? { animationDuration: bar.dur, animationDelay: bar.delay }
                            : undefined
                        }
                      />
                    ))}
                  </span>
                )}
              </div>
              {hasTrack && shownArtist && (
                <div className="flex items-center gap-1.5 mt-0.5 min-w-0">
                  <p className="text-[11px] sm:text-xs text-zinc-400 truncate min-w-0">
                    {shownArtist}
                    {isPodcast && snapshot.podcastEpisode?.podcastAuthor
                      ? ` · ${snapshot.podcastEpisode.podcastAuthor}`
                      : ''}
                  </p>
                  {isPodcast || isAudiobook ? null : isPreviewMode ? (
                    <span className="font-data text-[9px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded bg-[#F5B041]/15 text-[#F5B041] border border-[#F5B041]/35 shrink-0">
                      PREVIEW - 30S
                    </span>
                  ) : isFullSongMode ? (
                    <span className="font-data text-[9px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 shrink-0">
                      FULL
                    </span>
                  ) : null}
                  {snapshot.fastStartActive && (
                    <span className="font-data text-[9px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-300 border border-emerald-500/35 shrink-0">
                      Fast Start
                    </span>
                  )}
                </div>
              )}
              {hasTrack && !isPodcast && !isAudiobook && isPreviewMode && (
                <p className="hidden md:block mt-0.5 text-[10px] font-medium text-[#F5B041] truncate">
                  Exact full version not found - playing preview
                </p>
              )}
              {isAudiobook && snapshot.audiobookBook && snapshot.audiobookChapter && (
                <p className="hidden md:block mt-0.5 text-[10px] text-zinc-400 truncate">
                  {snapshot.playbackSourceLabel || 'LibriVox Public Domain'} · Ch{' '}
                  {(snapshot.audiobookChapterIndex ?? 0) + 1}/{snapshot.audiobookBook.chapters.length}{' '}
                  · {snapshot.audiobookChapter.title}
                </p>
              )}
              {isPodcast && snapshot.podcastEpisode && (
                <p className="hidden md:block mt-0.5 text-[10px] text-zinc-400 truncate">
                  {snapshot.playbackSourceLabel || 'Playing via RSS'} ·{' '}
                  {snapshot.podcastEpisode.podcastTitle} · {snapshot.podcastEpisode.podcastAuthor}
                </p>
              )}
              {hasTrack &&
                (snapshot.status === 'loading' ||
                  snapshot.isBuffering ||
                  snapshot.playbackFailed) &&
                snapshot.playbackMessage && (
                  <div className="flex items-center gap-1.5 mt-0.5 min-w-0">
                    {(snapshot.status === 'loading' || snapshot.isBuffering) && (
                      <Loader2 className="w-3 h-3 text-[#EA843D] animate-spin shrink-0" />
                    )}
                    <p
                      className={`text-[10px] font-medium truncate ${
                        snapshot.playbackFailed ? 'text-[#F5B041]' : 'text-[#EA843D]'
                      }`}
                    >
                      {snapshot.playbackMessage}
                    </p>
                    {snapshot.playbackFailed && onRetry && (
                      <button
                        type="button"
                        onClick={onRetry}
                        className="text-[10px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded bg-[#EA843D]/15 text-[#EA843D] hover:bg-[#EA843D] hover:text-[#08080A] border border-[#EA843D]/40 cursor-pointer shrink-0 transition-colors"
                      >
                        Retry
                      </button>
                    )}
                  </div>
                )}
              {hasTrack &&
                snapshot.liveCredit?.startsWith('Originally curated by') && (
                  <p className="mt-0.5 text-[11px] text-zinc-400 truncate max-w-full">
                    {snapshot.liveCredit}
                  </p>
                )}
              {snapshot.activeMode === 'anibeats' &&
                hasPlaybackStarted &&
                !snapshot.liveCredit?.startsWith('Originally curated by') &&
                (snapshot.artistCredit || snapshot.liveCredit) && (
                  <div className="flex items-center gap-1.5 mt-0.5 max-w-full text-[10px] text-zinc-400">
                    {snapshot.creditUrl ? (
                      <a
                        href={snapshot.creditUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-[10px] text-zinc-400 hover:text-zinc-200 hover:underline truncate min-w-0"
                      >
                        <span className="truncate">
                          {snapshot.artistCredit || snapshot.liveCredit}
                        </span>
                        <ExternalLink className="w-2.5 h-2.5 shrink-0" />
                      </a>
                    ) : (
                      <span className="text-[10px] text-zinc-400 truncate min-w-0">
                        {snapshot.artistCredit || snapshot.liveCredit}
                      </span>
                    )}
                    {snapshot.licenseUrl && snapshot.licenseLabel && (
                      <a
                        href={snapshot.licenseUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-[10px] text-zinc-500 hover:text-zinc-300 hover:underline shrink-0"
                      >
                        · {snapshot.licenseLabel}
                      </a>
                    )}
                  </div>
                )}
            </div>

            {hasTrack && !isPodcast && !isAudiobook && (
              <div className="hidden md:inline-flex items-center gap-0.5 shrink-0">
                <button
                  type="button"
                  onClick={() => onToggleFavorite(currentBarTrackId)}
                  aria-pressed={isFavorite}
                  aria-label={isFavorite ? 'Remove current track from liked songs' : 'Save current track to liked songs'}
                  className={`w-8 h-8 sm:w-9 sm:h-9 rounded-full inline-flex items-center justify-center shrink-0 cursor-pointer transition-colors ${
                    isFavorite
                      ? 'text-[#EA843D]'
                      : 'text-zinc-500 hover:text-white'
                  }`}
                >
                  <Heart className={`w-4 h-4 ${isFavorite ? 'fill-current' : ''}`} />
                </button>
                {shownTitle && shownArtist && (
                  <AddToPlaylistButton
                    song={{
                      songTitle: shownTitle,
                      artist: shownArtist,
                      coverUrl: artworkSrc,
                      previewUrl: snapshot.previewUrl,
                      fullUrl: snapshot.mp3Url,
                    }}
                    size="xs"
                    className="rounded-full"
                  />
                )}
              </div>
            )}

            {/* Mobile-only compact transport (Cover + Title + Heart + Lyrics + Play + Next + Queue fit cleanly on 375px within 72px height) */}
            <div className="flex md:hidden items-center gap-0.5 shrink-0">
              {hasTrack && !isPodcast && !isAudiobook && (
                <>
                  <button
                    type="button"
                    onClick={() => onToggleFavorite(currentBarTrackId)}
                    aria-pressed={isFavorite}
                    aria-label={isFavorite ? 'Remove current track from liked songs' : 'Save current track to liked songs'}
                    className={`w-7 h-7 rounded-full inline-flex items-center justify-center cursor-pointer transition-colors ${
                      isFavorite ? 'text-[#EA843D]' : 'text-zinc-300'
                    }`}
                  >
                    <Heart className={`w-3.5 h-3.5 ${isFavorite ? 'fill-current' : ''}`} />
                  </button>
                  <button
                    type="button"
                    onClick={onToggleLyrics}
                    aria-expanded={lyricsOpen}
                    aria-label="Toggle song lyrics"
                    className={`w-7 h-7 rounded-full inline-flex items-center justify-center cursor-pointer transition-colors ${
                      lyricsOpen ? 'text-[#EA843D]' : 'text-zinc-300'
                    }`}
                  >
                    <Mic2 className="w-3.5 h-3.5" />
                  </button>
                </>
              )}

              <button
                type="button"
                onClick={onTogglePlay}
                disabled={!hasTrack}
                aria-label={snapshot.status === 'playing' ? 'Pause playback' : 'Play current track'}
                className="w-8 h-8 rounded-full bg-white hover:bg-[#EA843D] text-[#08080A] inline-flex items-center justify-center shrink-0 cursor-pointer disabled:opacity-40 transition-colors active:scale-95"
              >
                {hasTrack && snapshot.status === 'loading' ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : hasTrack && snapshot.status === 'playing' ? (
                  <Pause className="w-4 h-4 fill-current" />
                ) : (
                  <Play className="w-4 h-4 fill-current translate-x-[1px]" />
                )}
              </button>

              <button
                type="button"
                onClick={onNext}
                disabled={!hasTrack}
                aria-label="Next track"
                className="w-7 h-7 rounded-full inline-flex items-center justify-center text-white hover:text-[#EA843D] cursor-pointer disabled:opacity-40 transition-colors"
              >
                <SkipForward className="w-3.5 h-3.5 fill-current" />
              </button>

              <button
                type="button"
                onClick={onToggleQueueDrawer}
                aria-expanded={queueDrawerOpen}
                aria-label="Toggle BEATS listening queue"
                className={`w-7 h-7 rounded-full inline-flex items-center justify-center cursor-pointer transition-colors ${
                  queueDrawerOpen ? 'text-[#EA843D]' : 'text-zinc-300'
                }`}
              >
                <ListMusic className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {/* Center: Transport Controls + Orange Scrub Progress */}
          <div className="w-full md:flex-1 md:min-w-[230px] max-w-[490px] mx-auto flex flex-col items-center gap-1 md:gap-1.5">
            <div className="hidden md:flex items-center justify-center gap-3 sm:gap-5">
              {!isPodcast && !isAudiobook && (
                <button
                  type="button"
                  onClick={onToggleShuffle}
                  aria-pressed={snapshot.shuffleEnabled}
                  aria-label="Toggle shuffle"
                  className={`w-8 h-8 rounded-full inline-flex items-center justify-center cursor-pointer transition-colors ${
                    snapshot.shuffleEnabled ? 'text-[#EA843D]' : 'text-zinc-400 hover:text-white'
                  }`}
                >
                  <Shuffle className="w-4 h-4" />
                </button>
              )}

              <button
                type="button"
                onClick={onPrev}
                disabled={!hasTrack}
                aria-label={
                  isAudiobook
                    ? 'Previous chapter'
                    : isPodcast
                      ? 'Previous episode'
                      : 'Previous track'
                }
                className="w-8 h-8 rounded-full inline-flex items-center justify-center text-white hover:text-[#EA843D] cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
              >
                <SkipBack className="w-4 h-4 fill-current" />
              </button>

              {(isPodcast || isAudiobook) && onSkipSeconds && (
                <button
                  type="button"
                  onClick={() => onSkipSeconds(isAudiobook ? -30 : -15)}
                  disabled={!hasTrack}
                  aria-label={isAudiobook ? 'Rewind 30 seconds' : 'Rewind 15 seconds'}
                  title={isAudiobook ? 'Skip back 30s' : 'Skip back 15s'}
                  className="inline-flex items-center gap-0.5 px-2 py-1 rounded-md text-[11px] font-data font-bold text-zinc-200 hover:text-[#EA843D] hover:bg-white/[0.06] whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-40 transition-colors"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>{isAudiobook ? '30' : '15'}</span>
                </button>
              )}

              {(!hasTrack ||
                snapshot.activeMode !== 'anibeats' ||
                snapshot.canPlayAnibeats ||
                snapshot.isLocalAudioMode) && (
                <button
                  type="button"
                  onClick={onTogglePlay}
                  disabled={!hasTrack}
                  aria-label={snapshot.status === 'playing' ? 'Pause playback' : 'Play current track'}
                  className="w-9 h-9 sm:w-10 sm:h-10 rounded-full bg-white hover:bg-[#EA843D] text-[#08080A] inline-flex items-center justify-center shrink-0 cursor-pointer disabled:opacity-40 disabled:hover:bg-white disabled:cursor-not-allowed transition-colors active:scale-95"
                >
                  {hasTrack && snapshot.status === 'loading' ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : hasTrack && snapshot.status === 'playing' ? (
                    <Pause className="w-4 h-4 fill-current" />
                  ) : (
                    <Play className="w-4 h-4 fill-current translate-x-[1px]" />
                  )}
                </button>
              )}

              {(isPodcast || isAudiobook) && onSkipSeconds && (
                <button
                  type="button"
                  onClick={() => onSkipSeconds(isAudiobook ? 30 : 15)}
                  disabled={!hasTrack}
                  aria-label={isAudiobook ? 'Skip forward 30 seconds' : 'Skip forward 15 seconds'}
                  title={isAudiobook ? 'Skip forward 30s' : 'Skip forward 15s'}
                  className="inline-flex items-center gap-0.5 px-2 py-1 rounded-md text-[11px] font-data font-bold text-zinc-200 hover:text-[#EA843D] hover:bg-white/[0.06] whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-40 transition-colors"
                >
                  <span>{isAudiobook ? '30' : '15'}</span>
                  <RotateCw className="w-3.5 h-3.5" />
                </button>
              )}

              <button
                type="button"
                onClick={onNext}
                disabled={!hasTrack}
                aria-label={
                  isAudiobook ? 'Next chapter' : isPodcast ? 'Next episode' : 'Next track'
                }
                className="w-8 h-8 rounded-full inline-flex items-center justify-center text-white hover:text-[#EA843D] cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
              >
                <SkipForward className="w-4 h-4 fill-current" />
              </button>

              {!isPodcast && !isAudiobook && (
                <button
                  type="button"
                  onClick={onCycleRepeat}
                  aria-label={`Repeat mode: ${snapshot.repeatMode}`}
                  className={`w-8 h-8 rounded-full inline-flex items-center justify-center cursor-pointer transition-colors ${
                    snapshot.repeatMode !== 'off' ? 'text-[#EA843D]' : 'text-zinc-400 hover:text-white'
                  }`}
                >
                  {snapshot.repeatMode === 'track' ? (
                    <Repeat1 className="w-4 h-4" />
                  ) : (
                    <Repeat className="w-4 h-4" />
                  )}
                </button>
              )}
            </div>

            <div className="w-full flex items-center gap-2.5">
              <span className="font-data text-[11px] text-zinc-400 tabular-nums w-9 text-right shrink-0">
                {hasTrack ? formatMs(snapshot.positionMs) : '0:00'}
              </span>

              <div className="relative flex-1 h-[3px] rounded-full bg-white/15">
                <div
                  className="h-[3px] rounded-full bg-[#EA843D] transition-[width] duration-150"
                  style={{ width: `${progressPct}%` }}
                />
                <span
                  aria-hidden="true"
                  className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-2.5 h-2.5 rounded-full bg-white shadow-sm pointer-events-none"
                  style={{ left: `${progressPct}%` }}
                />
                <input
                  type="range"
                  min={0}
                  max={progressMax}
                  value={hasTrack ? Math.min(progressMax, snapshot.positionMs) : 0}
                  disabled={!hasTrack || !snapshot.canSeek}
                  onChange={(e) => onSeekMs(Number(e.target.value))}
                  aria-label="Seek bottom player playback position"
                  className="absolute -top-2 inset-x-0 w-full h-5 opacity-0 cursor-pointer disabled:cursor-default"
                />
              </div>

              <span className="font-data text-[11px] text-zinc-400 tabular-nums w-9 shrink-0">
                {hasTrack && snapshot.durationMs > 0 ? formatMs(snapshot.durationMs) : '--:--'}
              </span>
            </div>
          </div>

          {/* Right: 3-Mode Switcher + Volume Slider + Sonic Orb + Queue (Desktop / Tablet) */}
          <div className="hidden md:flex items-center justify-end gap-2 shrink-0 flex-wrap">
            {hasTrack && (
              <div
                className="inline-flex items-center p-0.5 rounded-lg bg-[#050507] border border-white/10"
                role="group"
                aria-label="Playback mode"
              >
                {(snapshot.canPlayAnibeats || snapshot.isLocalAudioMode) && (
                  <button
                    type="button"
                    onClick={() => onSelectMode('anibeats')}
                    aria-pressed={snapshot.activeMode === 'anibeats'}
                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-semibold whitespace-nowrap cursor-pointer transition-colors ${
                      snapshot.activeMode === 'anibeats'
                        ? 'bg-[#EA843D] text-[#08080A]'
                        : 'text-zinc-300 hover:text-white'
                    }`}
                  >
                    <Headphones className="w-3 h-3" />
                    <span>ANIBEATS Play</span>
                  </button>
                )}

                {!isAudioOnlyLibraryTrack && snapshot.youtubeVideoId && (
                  <button
                    type="button"
                    onClick={() =>
                      onSelectMode(snapshot.activeMode === 'video' ? 'anibeats' : 'video')
                    }
                    aria-pressed={snapshot.activeMode === 'video'}
                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-semibold whitespace-nowrap cursor-pointer transition-colors ${
                      snapshot.activeMode === 'video'
                        ? 'bg-white text-[#08080A]'
                        : 'text-zinc-300 hover:text-white'
                    }`}
                  >
                    <Film className="w-3 h-3" />
                    <span>{snapshot.activeMode === 'video' ? 'Hide Video' : 'Watch Video'}</span>
                  </button>
                )}
              </div>
            )}

            {hasTrack &&
            isAudiobook &&
            snapshot.audiobookBook?.isPublicDomain &&
            snapshot.audiobookBook?.downloadAllowed &&
            snapshot.audiobookChapter ? (
              <OfflineDownloadButton
                target={{
                  kind: 'audiobook',
                  book: snapshot.audiobookBook,
                  chapter: snapshot.audiobookChapter,
                }}
                compact={false}
              />
            ) : hasTrack && isPodcast && snapshot.podcastEpisode?.downloadAllowed ? (
              <OfflineDownloadButton
                target={{ kind: 'podcast', episode: snapshot.podcastEpisode }}
                compact={false}
              />
            ) : hasTrack && snapshot.jamendoTrackId ? (
              <OfflineDownloadButton
                target={{
                  kind: 'jamendo',
                  track: {
                    id: snapshot.jamendoTrackId,
                    source: snapshot.freeLibrarySource || 'audius',
                    title: shownTitle,
                    artistId: '',
                    artistName: shownArtist,
                    albumName: snapshot.displayCollection || '',
                    albumId: '',
                    durationSec: Math.round((snapshot.durationMs || 0) / 1000),
                    releasedate: '',
                    imageUrl: artworkSrc,
                    audioUrl: snapshot.mp3Url || '',
                    downloadUrl: snapshot.downloadUrl || snapshot.mp3Url || '',
                    downloadAllowed: true,
                    shareUrl: snapshot.creditUrl || '',
                    licenseUrl: snapshot.licenseUrl || '',
                    licenseLabel: snapshot.licenseLabel || 'Creative Commons',
                    artistCredit: snapshot.artistCredit || shownArtist,
                    genres: [],
                  } satisfies JamendoTrack,
                }}
                compact={false}
              />
            ) : hasTrack && !isPodcast && !isAudiobook && !snapshot.isLocalAudioMode && shownTitle ? (
              <OfflineDownloadButton
                target={{
                  kind: 'song',
                  song: {
                    id: snapshot.liveSongId || activeTrackId || `bar:${shownTitle}:${shownArtist}`,
                    title: shownTitle,
                    artist: shownArtist,
                    cover_url: artworkSrc,
                    room: (snapshot.liveRoomKey as LiveBeatsSong['room']) || 'lofi',
                    vibe: 'Chill',
                    audio_url: snapshot.mp3Url,
                    youtube_id: snapshot.youtubeVideoId,
                    sourceProvider:
                      snapshot.resolvedSourceKey === 'audius'
                        ? 'audius'
                        : snapshot.resolvedSourceKey === 'jamendo'
                          ? 'jamendo'
                          : 'ytmusic',
                    rankScore: 100,
                    durationSec: Math.round((snapshot.durationMs || 0) / 1000),
                  } satisfies LiveBeatsSong,
                }}
                compact={false}
              />
            ) : null}

            {(snapshot.activeMode === 'anibeats' ||
              snapshot.activeMode === 'video' ||
              snapshot.isLocalAudioMode) && (
              <div className="hidden lg:flex items-center gap-1">
                <button
                  type="button"
                  onClick={onToggleMute}
                  aria-label={snapshot.muted || snapshot.volume === 0 ? 'Unmute audio' : 'Mute audio'}
                  className="w-8 h-8 rounded-lg inline-flex items-center justify-center text-zinc-300 hover:text-white cursor-pointer transition-colors"
                >
                  {snapshot.muted || snapshot.volume === 0 ? (
                    <VolumeX className="w-4 h-4" />
                  ) : (
                    <Volume2 className="w-4 h-4" />
                  )}
                </button>

                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.02}
                  value={snapshot.muted ? 0 : snapshot.volume}
                  onChange={(e) => onVolumeChange(Number(e.target.value))}
                  aria-label="Volume level"
                  className="w-16 h-1 rounded-full accent-[#EA843D] cursor-pointer"
                />
              </div>
            )}

            {onCycleQuality && (
              <button
                type="button"
                onClick={onCycleQuality}
                aria-label={`Audio quality: ${
                  snapshot.audioQuality === 'data-saver'
                    ? 'Data Saver (96kbps)'
                    : snapshot.audioQuality === 'high'
                      ? 'High (256kbps)'
                      : 'Auto'
                }. Click to switch`}
                title="Switch audio quality (Auto / Data Saver / High)"
                className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border text-[11px] font-semibold whitespace-nowrap cursor-pointer transition-colors ${
                  snapshot.audioQuality === 'data-saver'
                    ? 'bg-white/[0.08] text-emerald-300 border-emerald-500/35 hover:text-white'
                    : snapshot.audioQuality === 'high'
                      ? 'bg-white/[0.08] text-[#EA843D] border-[#EA843D]/40 hover:text-white'
                      : 'bg-white/[0.06] text-zinc-200 border-white/10 hover:text-white'
                }`}
              >
                <span>
                  {snapshot.audioQuality === 'data-saver'
                    ? 'Data Saver'
                    : snapshot.audioQuality === 'high'
                      ? 'High'
                      : 'Auto'}
                </span>
                {hasTrack && snapshot.activeBitrateKbps ? (
                  <span className="font-data text-[9px] text-zinc-400 tabular-nums">
                    {snapshot.activeBitrateKbps}k
                  </span>
                ) : null}
              </button>
            )}

            {isAudiobook && onCycleAudiobookSpeed ? (
              <button
                type="button"
                onClick={onCycleAudiobookSpeed}
                aria-label={`Audiobook speed ${snapshot.audiobookSpeed || 1}x. Click to cycle`}
                title="Cycle speed (0.75x / 1x / 1.25x / 1.5x / 2x) · saved per book"
                className="font-data tabular-nums inline-flex items-center px-2.5 py-1.5 rounded-lg bg-white/[0.08] hover:bg-white/[0.14] border border-white/10 text-[11px] font-bold text-[#EA843D] whitespace-nowrap shrink-0 cursor-pointer transition-colors"
              >
                {snapshot.audiobookSpeed || 1}x
              </button>
            ) : isPodcast && onCyclePlaybackRate ? (
              <button
                type="button"
                onClick={onCyclePlaybackRate}
                aria-label={`Podcast playback speed ${snapshot.playbackRate || 1}x. Click to cycle`}
                title="Cycle speed (1x / 1.5x / 2x)"
                className="font-data tabular-nums inline-flex items-center px-2.5 py-1.5 rounded-lg bg-white/[0.08] hover:bg-white/[0.14] border border-white/10 text-[11px] font-bold text-[#EA843D] whitespace-nowrap shrink-0 cursor-pointer transition-colors"
              >
                {snapshot.playbackRate || 1}x
              </button>
            ) : null}

            {hasTrack && !isPodcast && !isAudiobook && onPopCurrent && (
              <button
                type="button"
                onClick={onPopCurrent}
                disabled={isPoppingCurrent || popCooldownSeconds > 0}
                aria-pressed={isPoppedCurrent}
                aria-label={
                  popCooldownSeconds > 0
                    ? `Slow down, try again in ${popCooldownSeconds} seconds`
                    : isPoppedCurrent
                      ? `${shownTitle} popped`
                      : `POP ${shownTitle}`
                }
                title={
                  popCooldownSeconds > 0
                    ? `Slow down, try again in ${popCooldownSeconds}s`
                    : `POP ${shownTitle}`
                }
                className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border text-[11px] font-bold whitespace-nowrap shrink-0 cursor-pointer transition-colors disabled:opacity-50 disabled:cursor-not-allowed ${
                  isPoppedCurrent
                    ? 'bg-[#EA843D] border-[#EA843D] text-[#050507]'
                    : 'bg-white/[0.06] hover:bg-[#EA843D]/20 border-white/10 hover:border-[#EA843D]/55 text-[#EA843D]'
                }`}
              >
                {isPoppingCurrent ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Flame className={`w-3.5 h-3.5 ${isPoppedCurrent ? 'fill-current' : ''}`} />
                )}
                <span>{popCooldownSeconds > 0 ? `${popCooldownSeconds}s` : 'POP'}</span>
                {popCooldownSeconds === 0 && (showPopCount || popCount > 0) && (
                  <span className="font-data tabular-nums text-[10px]">
                    {popCount}
                  </span>
                )}
              </button>
            )}

            {hasTrack && isAudiobook && onToggleAudiobookPanel ? (
              <button
                type="button"
                onClick={onToggleAudiobookPanel}
                aria-expanded={audiobookPanelOpen}
                aria-label="Toggle audiobook chapters, bookmarks, and sleep timer"
                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-[11px] font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                  audiobookPanelOpen
                    ? 'bg-[#EA843D] text-[#050507] border-[#EA843D] font-bold'
                    : 'bg-white/[0.06] hover:bg-white/12 text-zinc-200 border-white/10 hover:text-white'
                }`}
              >
                {snapshot.audiobookSleepTimerMode && snapshot.audiobookSleepTimerMode !== 'off' ? (
                  <Moon className="w-3.5 h-3.5" />
                ) : (
                  <BookOpen className="w-3.5 h-3.5" />
                )}
                <span>
                  {snapshot.audiobookSleepTimerMode === 'end-of-chapter'
                    ? 'Chapters · Ch End'
                    : snapshot.audiobookSleepTimerMode &&
                        snapshot.audiobookSleepTimerMode !== 'off' &&
                        typeof snapshot.audiobookSleepRemainingSec === 'number'
                      ? `Chapters · ${formatAudiobookTimestamp(snapshot.audiobookSleepRemainingSec)}`
                      : 'Chapters · Sleep'}
                </span>
              </button>
            ) : hasTrack && isPodcast && onTogglePodcastPanel ? (
              <button
                type="button"
                onClick={onTogglePodcastPanel}
                aria-expanded={podcastPanelOpen}
                aria-label="Toggle podcast chapters, transcript, and 30s clips"
                className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border text-[11px] font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                  podcastPanelOpen
                    ? 'bg-[#EA843D] text-[#050507] border-[#EA843D] font-bold'
                    : 'bg-white/[0.06] hover:bg-white/12 text-zinc-200 border-white/10 hover:text-white'
                }`}
              >
                <BookOpenText className="w-3.5 h-3.5" />
                <span>Chapters · Clips</span>
              </button>
            ) : hasTrack ? (
              <button
                type="button"
                onClick={onToggleLyrics}
                aria-expanded={lyricsOpen}
                aria-label="Toggle song lyrics"
                className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border text-[11px] font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                  lyricsOpen
                    ? 'bg-[#EA843D] text-[#050507] border-[#EA843D] font-bold'
                    : 'bg-white/[0.06] hover:bg-white/12 text-zinc-200 border-white/10 hover:text-white'
                }`}
              >
                <Mic2 className="w-3.5 h-3.5" />
                <span>Lyrics</span>
              </button>
            ) : null}

            <button
              type="button"
              onClick={onJumpToOrb}
              aria-label="Open 3D Sonic Orb player"
              title="Jump to 3D Sonic Orb"
              className="w-8 h-8 rounded-lg inline-flex items-center justify-center text-zinc-400 hover:text-[#EA843D] hover:bg-white/[0.06] cursor-pointer transition-colors"
            >
              <Disc3 className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={onToggleQueueDrawer}
              aria-expanded={queueDrawerOpen}
              aria-label="Toggle BEATS listening queue"
              title="Listening Queue"
              className={`w-8 h-8 rounded-lg inline-flex items-center justify-center cursor-pointer transition-colors ${
                queueDrawerOpen
                  ? 'text-[#EA843D] bg-white/[0.08]'
                  : 'text-zinc-300 hover:text-white hover:bg-white/[0.06]'
              }`}
            >
              <ListMusic className="w-4 h-4" />
            </button>
          </div>
        </div>
        {hasTrack && !isPodcast && !isAudiobook && isPreviewMode && (
          <p className="hidden md:block text-center text-[10px] text-zinc-400 pt-1 truncate">
            Full version not found for exact match
          </p>
        )}
      </div>
    </div>
  );
}

