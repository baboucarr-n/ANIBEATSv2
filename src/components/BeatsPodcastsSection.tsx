import { useState } from 'react';
import {
  ArrowLeft,
  BookmarkCheck,
  Check,
  ChevronRight,
  Clock,
  Compass,
  Download,
  Headphones,
  ListPlus,
  Loader2,
  Mic2,
  Pause,
  Play,
  Plus,
  Search,
  Scissors,
  Trash2,
  TrendingUp,
  X,
} from 'lucide-react';
import {
  PODCAST_CATEGORIES,
  type PodcastCategoryInfo,
  type PodcastCategoryKey,
  type PodcastClipItem,
  type PodcastContinueItem,
  type PodcastEpisodeItem,
  type PodcastHomePayload,
  type PodcastShowSummary,
} from '../types/beatsPodcasts';
import {
  formatPodcastTimestamp,
  getPodcastAutoDownloadEnabled,
  isPodcastFollowed,
  setPodcastAutoDownloadEnabled,
} from '../utils/podcastStorage';
import { OfflineDownloadButton } from './OfflineDownloadButton';

function formatEpisodeDate(raw?: string): string {
  if (!raw) return '';
  const ts = Date.parse(raw);
  if (!Number.isFinite(ts)) return '';
  return new Date(ts).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

function PodcastCover({
  src,
  alt,
  sizeClass = 'w-full aspect-square',
}: {
  src?: string;
  alt: string;
  sizeClass?: string;
}) {
  const [failed, setFailed] = useState(false);

  if (!src || failed) {
    return (
      <div
        className={`${sizeClass} rounded-xl bg-[#12141E] border border-white/[0.08] flex items-center justify-center text-zinc-500 shrink-0`}
        aria-label={alt}
      >
        <Mic2 className="w-6 h-6 text-[#EA843D]/70" />
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      loading="lazy"
      decoding="async"
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={`${sizeClass} rounded-xl object-cover bg-[#12141E] border border-white/[0.08] shrink-0`}
    />
  );
}

function PodcastShowCard({
  show,
  followed,
  onOpenShow,
  onToggleFollow,
}: {
  show: PodcastShowSummary;
  followed?: boolean;
  onOpenShow: (show: PodcastShowSummary) => void;
  onToggleFollow?: (show: PodcastShowSummary) => void;
}) {
  return (
    <div className="group rounded-xl bg-white/[0.03] hover:bg-white/[0.055] border border-white/[0.08] hover:border-white/20 p-3 h-full justify-between transition-colors flex flex-col gap-2.5 w-full min-w-0 relative">
      <button
        type="button"
        onClick={() => onOpenShow(show)}
        className="text-left flex flex-col gap-2.5 w-full min-w-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-[#EA843D] rounded-lg"
      >
        <PodcastCover
          src={show.artworkUrl}
          alt={`${show.title} cover`}
          sizeClass="w-full aspect-square"
        />
        <div className="min-w-0 space-y-1 w-full">
          <h4 className="text-xs sm:text-sm font-bold text-white truncate group-hover:text-[#EA843D] transition-colors">
            {show.title}
          </h4>
          <p className="text-[11px] text-zinc-400 truncate">
            {show.author}
            {show.category ? ` · ${show.category}` : ''}
          </p>
        </div>
      </button>

      {onToggleFollow && (
        <div className="flex items-center justify-between gap-2 pt-1 border-t border-white/[0.06]">
          <span className="font-data text-[10px] text-zinc-500 tabular-nums truncate">
            {show.totalEpisodes > 0 ? `${show.totalEpisodes} eps` : 'RSS Feed'}
          </span>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onToggleFollow(show);
            }}
            aria-pressed={Boolean(followed)}
            aria-label={followed ? `Unfollow ${show.title}` : `Follow ${show.title}`}
            className={`inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-semibold cursor-pointer transition-colors shrink-0 ${
              followed
                ? 'text-[#EA843D] bg-[#EA843D]/12 hover:bg-[#EA843D]/20'
                : 'text-zinc-300 hover:text-white bg-white/[0.04] hover:bg-white/[0.09]'
            }`}
          >
            {followed ? (
              <>
                <BookmarkCheck className="w-3 h-3" />
                <span>Following</span>
              </>
            ) : (
              <>
                <Plus className="w-3 h-3" />
                <span>Follow</span>
              </>
            )}
          </button>
        </div>
      )}
    </div>
  );
}

export function BeatsPodcastsHomeView({
  homeData,
  loading,
  followedPodcasts = [],
  continueListening,
  searchQuery = '',
  searchResults = [],
  searchLoading = false,
  searchHasMore = false,
  searchLoadingMore = false,
  sharedClip = null,
  onDismissSharedClip,
  onPlaySharedClip,
  onBackToBeats,
  onChangeSearchQuery,
  onSubmitSearch,
  onLoadMoreSearch,
  onOpenShow,
  onOpenCategory,
  onToggleFollow,
  onPlayEpisode,
  onRemoveContinueItem,
  onSelectShow,
}: {
  homeData: PodcastHomePayload | null;
  loading: boolean;
  continueListening: PodcastContinueItem[];
  onBackToBeats: () => void;
  onOpenCategory: (category: PodcastCategoryInfo) => void;
  onOpenShow?: (show: PodcastShowSummary) => void;
  onSelectShow?: (show: PodcastShowSummary) => void;
  followedPodcasts?: PodcastShowSummary[];
  searchQuery?: string;
  searchResults?: PodcastShowSummary[];
  searchLoading?: boolean;
  searchHasMore?: boolean;
  searchLoadingMore?: boolean;
  activeEpisodeId?: string;
  isPlaying?: boolean;
  sharedClip?: PodcastClipItem | null;
  onDismissSharedClip?: () => void;
  onPlaySharedClip?: (clip: PodcastClipItem) => void;
  onChangeSearchQuery?: (q: string) => void;
  onSubmitSearch?: (q: string) => void;
  onLoadMoreSearch?: () => void;
  onToggleFollow?: (show: PodcastShowSummary) => void;
  onPlayEpisode?: (ep: PodcastEpisodeItem, resumeAtSec?: number) => void;
  onEnqueueEpisode?: (ep: PodcastEpisodeItem) => void;
  onRemoveContinueItem?: (episodeId: string) => void;
}) {
  const [showAllTrending, setShowAllTrending] = useState(false);
  const [autoDownload, setAutoDownload] = useState(() =>
    getPodcastAutoDownloadEnabled()
  );

  const openShow = (show: PodcastShowSummary) => {
    if (onOpenShow) onOpenShow(show);
    else if (onSelectShow) onSelectShow(show);
  };

  const fullTrending = homeData?.trendingPodcasts ?? [];
  const trendingList = showAllTrending
    ? fullTrending.slice(0, 50)
    : fullTrending.slice(0, 15);

  const categoriesList =
    homeData?.categories && homeData.categories.length >= PODCAST_CATEGORIES.length
      ? homeData.categories
      : PODCAST_CATEGORIES;

  const isSearching = Boolean(searchQuery.trim().length >= 2);

  const handleToggleAutoDownload = () => {
    const next = !autoDownload;
    setAutoDownload(next);
    setPodcastAutoDownloadEnabled(next);
  };

  return (
    <div className="space-y-8 pb-8">
      {/* Top Header + Podcast Search */}
      <div className="rounded-2xl bg-[#0A0C12] border border-white/[0.08] p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={onBackToBeats}
              className="inline-flex items-center gap-1.5 h-10 px-3.5 rounded-xl bg-white/[0.05] hover:bg-white/[0.1] border border-white/10 text-xs font-semibold text-white whitespace-nowrap shrink-0 cursor-pointer transition-colors"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Back to Music</span>
            </button>
            <div className="min-w-0">
              <p className="text-[11px] font-semibold text-[#EA843D]">
                ANIBEATS Podcasts
              </p>
              <h2 className="text-lg sm:text-xl font-extrabold text-white truncate">
                Shows, Stories &amp; Conversations
              </h2>
            </div>
          </div>

          <p className="text-[11px] text-zinc-400 whitespace-nowrap">
            Podcast Index · iTunes · Creator RSS Feeds
          </p>
        </div>

        {/* Dedicated Podcast Catalog Search */}
        {onChangeSearchQuery && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (searchQuery.trim()) {
                onSubmitSearch?.(searchQuery);
              }
            }}
            className="flex items-center gap-2"
          >
            <div className="relative flex-1 min-w-0">
              <Search className="w-4 h-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => onChangeSearchQuery(e.target.value)}
                placeholder="Search millions of podcasts, hosts, or topics..."
                aria-label="Search podcasts catalog"
                className="w-full h-11 pl-10 pr-9 rounded-xl bg-[#06070B] border border-white/12 focus:border-[#EA843D] focus:outline-none text-xs sm:text-sm text-white placeholder:text-zinc-500 transition-colors"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => onChangeSearchQuery('')}
                  aria-label="Clear podcast search"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 w-6 h-6 rounded-md inline-flex items-center justify-center text-zinc-400 hover:text-white cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
            <button
              type="submit"
              disabled={!searchQuery.trim() || searchLoading}
              className="h-11 px-4 rounded-xl bg-[#EA843D] hover:bg-[#f09352] text-[#050507] text-xs font-extrabold whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50 transition-colors"
            >
              {searchLoading ? 'Searching...' : 'Search'}
            </button>
          </form>
        )}
      </div>

      {/* Shared 30s Clip Deep-Link Banner (Podverse style) */}
      {sharedClip && (
        <div className="rounded-2xl bg-[#0C0E16] border border-[#EA843D]/40 p-4 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3.5 min-w-0 flex-1">
            <PodcastCover
              src={sharedClip.artworkUrl}
              alt={sharedClip.podcastTitle}
              sizeClass="w-14 h-14"
            />
            <div className="min-w-0 space-y-0.5">
              <p className="text-[11px] font-semibold text-[#EA843D]">
                Shared 30s Clip ·{' '}
                <span className="font-data tabular-nums">
                  {formatPodcastTimestamp(sharedClip.startSec)} –{' '}
                  {formatPodcastTimestamp(sharedClip.endSec)}
                </span>
              </p>
              <h3 className="text-sm font-bold text-white truncate">
                {sharedClip.episodeTitle}
              </h3>
              <p className="text-xs text-zinc-400 truncate">
                {sharedClip.podcastTitle} · {sharedClip.podcastAuthor} · Clipped by{' '}
                {sharedClip.createdBy}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => onPlaySharedClip?.(sharedClip)}
              className="inline-flex items-center gap-1.5 h-10 px-4 rounded-xl bg-[#EA843D] hover:bg-[#f09352] text-[#050507] text-xs font-extrabold cursor-pointer transition-colors"
            >
              <Scissors className="w-3.5 h-3.5" />
              <span>Play 30s Clip</span>
            </button>
            {onDismissSharedClip && (
              <button
                type="button"
                onClick={onDismissSharedClip}
                aria-label="Dismiss shared clip"
                className="w-10 h-10 rounded-xl bg-white/[0.05] hover:bg-white/[0.1] text-zinc-400 hover:text-white inline-flex items-center justify-center cursor-pointer transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>
      )}

      {/* Search Results (when active) */}
      {isSearching && (
        <section className="space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-base font-extrabold text-white">
              Results for &ldquo;{searchQuery.trim()}&rdquo;
            </h3>
            {searchLoading ? (
              <span className="inline-flex items-center gap-1.5 text-xs text-zinc-400">
                <Loader2 className="w-3.5 h-3.5 animate-spin text-[#EA843D]" />
                Searching Podcast Index &amp; iTunes...
              </span>
            ) : (
              <span className="font-data text-xs text-zinc-400 tabular-nums">
                {searchResults.length} shows loaded
              </span>
            )}
          </div>

          {searchLoading && searchResults.length === 0 ? (
            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 2xl:grid-cols-5 gap-2.5 md:gap-3 lg:gap-4">
              {Array.from({ length: 10 }).map((_, i) => (
                <div
                  key={i}
                  className="rounded-xl bg-white/[0.03] border border-white/[0.06] p-3 space-y-2.5 animate-pulse"
                >
                  <div className="w-full aspect-square rounded-xl bg-white/[0.05]" />
                  <div className="h-3.5 w-3/4 rounded bg-white/[0.06]" />
                  <div className="h-3 w-1/2 rounded bg-white/[0.04]" />
                </div>
              ))}
            </div>
          ) : searchResults.length === 0 ? (
            <div className="rounded-xl bg-white/[0.03] border border-white/[0.08] p-6 text-center text-xs text-zinc-400">
              No podcasts matched that search yet. Try another show name or topic.
            </div>
          ) : (
            <>
              <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 2xl:grid-cols-5 gap-2.5 md:gap-3 lg:gap-4">
                {searchResults.map((show) => (
                  <PodcastShowCard
                    key={show.id}
                    show={show}
                    followed={isPodcastFollowed(followedPodcasts, show)}
                    onOpenShow={openShow}
                    onToggleFollow={onToggleFollow}
                  />
                ))}
              </div>

              {searchHasMore && onLoadMoreSearch && (
                <div className="flex justify-center pt-1">
                  <button
                    type="button"
                    disabled={searchLoadingMore}
                    onClick={onLoadMoreSearch}
                    className="inline-flex items-center gap-2 h-10 px-5 rounded-xl bg-white/[0.06] hover:bg-white/[0.1] border border-white/10 text-xs font-bold text-white cursor-pointer disabled:opacity-60 transition-colors"
                  >
                    {searchLoadingMore && (
                      <Loader2 className="w-3.5 h-3.5 animate-spin text-[#EA843D]" />
                    )}
                    <span>{searchLoadingMore ? 'Loading more...' : 'Load More Podcasts'}</span>
                  </button>
                </div>
              )}
            </>
          )}
        </section>
      )}

      {/* MY PODCASTS (Followed shows — gPodder cross-device sync + AntennaPod auto-download toggle) */}
      {followedPodcasts.length > 0 && (
        <section className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <BookmarkCheck className="w-4 h-4 text-[#EA843D]" />
              <h3 className="text-base font-extrabold text-white">
                My Podcasts
              </h3>
              <span className="font-data text-xs text-zinc-400 tabular-nums">
                · {followedPodcasts.length} followed
              </span>
            </div>

            <button
              type="button"
              onClick={handleToggleAutoDownload}
              aria-pressed={autoDownload}
              className={`inline-flex items-center gap-1.5 h-8 px-3 rounded-lg border text-[11px] font-semibold cursor-pointer transition-colors ${
                autoDownload
                  ? 'bg-[#EA843D]/14 border-[#EA843D]/45 text-[#F4B180]'
                  : 'bg-white/[0.03] border-white/10 text-zinc-400 hover:text-white'
              }`}
              title="Automatically save the latest open-RSS episode for offline listening when opening a followed show"
            >
              <Download className="w-3 h-3" />
              <span>
                Auto-save offline: {autoDownload ? 'On' : 'Off'}
              </span>
            </button>
          </div>

          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 2xl:grid-cols-5 gap-2.5 md:gap-3 lg:gap-4">
            {followedPodcasts.map((show) => (
              <PodcastShowCard
                key={`followed-${show.id}`}
                show={show}
                followed={true}
                onOpenShow={openShow}
                onToggleFollow={onToggleFollow}
              />
            ))}
          </div>
        </section>
      )}

      {/* CONTINUE LISTENING (Real timestamp resume synced across devices) */}
      <section className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Clock className="w-4 h-4 text-[#EA843D]" />
            <h3 className="text-base font-extrabold text-white">
              Continue Listening
            </h3>
          </div>
          <span className="text-xs text-zinc-400">
            Resume at exact timestamp
          </span>
        </div>

        {continueListening.length > 0 ? (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-2.5 md:gap-3 lg:gap-4">
            {continueListening.slice(0, 6).map((item) => {
              const dur = item.durationSec || item.episode.durationSec || 0;
              const pct =
                dur > 0
                  ? Math.min(100, Math.round((item.positionSec / dur) * 100))
                  : 20;
              return (
                <div
                  key={item.episode.id}
                  className="rounded-xl bg-white/[0.035] hover:bg-white/[0.06] border border-white/[0.08] hover:border-[#EA843D]/40 p-3.5 flex items-center gap-3.5 transition-colors group relative"
                >
                  <button
                    type="button"
                    onClick={() => onPlayEpisode?.(item.episode, item.positionSec)}
                    className="flex items-center gap-3.5 min-w-0 flex-1 text-left cursor-pointer"
                  >
                    <div className="relative shrink-0">
                      <PodcastCover
                        src={
                          item.episode.artworkUrl ||
                          item.episode.podcastArtworkUrl
                        }
                        alt={item.episode.title}
                        sizeClass="w-14 h-14"
                      />
                      <span
                        aria-hidden="true"
                        className="absolute inset-0 rounded-xl bg-black/45 opacity-0 group-hover:opacity-100 flex items-center justify-center transition-opacity"
                      >
                        <Play className="w-4 h-4 text-white fill-current" />
                      </span>
                    </div>
                    <div className="min-w-0 flex-1 space-y-1">
                      <p className="text-[11px] text-zinc-400 truncate">
                        {item.episode.podcastTitle} · {item.episode.podcastAuthor}
                      </p>
                      <h4 className="text-xs sm:text-sm font-bold text-white truncate group-hover:text-[#EA843D] transition-colors">
                        {item.episode.title}
                      </h4>
                      <div className="flex items-center gap-2 pt-0.5">
                        <div className="flex-1 h-1 rounded-full bg-white/10 overflow-hidden">
                          <div
                            className="h-full bg-[#EA843D]"
                            style={{ width: `${Math.max(4, pct)}%` }}
                          />
                        </div>
                        <span className="font-data text-[10px] text-zinc-400 tabular-nums shrink-0">
                          {formatPodcastTimestamp(item.positionSec)}
                          {dur > 0 ? ` / ${formatPodcastTimestamp(dur)}` : ''}
                        </span>
                      </div>
                    </div>
                  </button>

                  {onRemoveContinueItem && (
                    <button
                      type="button"
                      onClick={() => onRemoveContinueItem(item.episode.id)}
                      aria-label={`Remove ${item.episode.title} from Continue Listening`}
                      className="w-7 h-7 rounded-lg inline-flex items-center justify-center text-zinc-500 hover:text-zinc-200 hover:bg-white/[0.06] cursor-pointer shrink-0 transition-colors"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        ) : (
          <div className="rounded-xl bg-white/[0.025] border border-white/[0.07] px-4 py-3.5 text-xs text-zinc-400">
            Start playing any podcast episode below — your exact timestamp saves automatically so you can resume right where you left off.
          </div>
        )}
      </section>

      {/* TRENDING PODCASTS (Up to 50 Real Shows from Podcast Index + Apple Top Charts) */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <TrendingUp className="w-4 h-4 text-[#EA843D]" />
            <h3 className="text-base font-extrabold text-white">
              Trending Podcasts
            </h3>
            {fullTrending.length > 0 && (
              <span className="font-data text-xs text-zinc-400 tabular-nums">
                · Top {fullTrending.length}
              </span>
            )}
          </div>

          <div className="flex items-center gap-3">
            {loading && !homeData ? (
              <span className="inline-flex items-center gap-1.5 text-xs text-zinc-400">
                <Loader2 className="w-3.5 h-3.5 animate-spin text-[#EA843D]" />
                Loading 50 trending podcasts...
              </span>
            ) : fullTrending.length > 15 ? (
              <button
                type="button"
                onClick={() => setShowAllTrending((v) => !v)}
                className="text-xs font-semibold text-[#EA843D] hover:underline cursor-pointer"
              >
                {showAllTrending
                  ? 'Show top 15'
                  : `Browse all ${fullTrending.length}`}
              </button>
            ) : null}
          </div>
        </div>

        {trendingList.length > 0 ? (
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 2xl:grid-cols-5 gap-2.5 md:gap-3 lg:gap-4">
            {trendingList.map((show) => (
              <PodcastShowCard
                key={show.id}
                show={show}
                followed={isPodcastFollowed(followedPodcasts, show)}
                onOpenShow={openShow}
                onToggleFollow={onToggleFollow}
              />
            ))}
          </div>
        ) : !loading ? (
          <div className="rounded-xl bg-white/[0.03] border border-white/[0.08] p-6 text-center text-xs text-zinc-400">
            Refreshing trending podcasts from Podcast Index &amp; iTunes. Please wait a moment.
          </div>
        ) : (
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 2xl:grid-cols-5 gap-2.5 md:gap-3 lg:gap-4">
            {Array.from({ length: 10 }).map((_, i) => (
              <div
                key={i}
                className="rounded-xl bg-white/[0.03] border border-white/[0.06] p-3 space-y-2.5 animate-pulse"
              >
                <div className="w-full aspect-square rounded-xl bg-white/[0.05]" />
                <div className="h-3.5 w-3/4 rounded bg-white/[0.06]" />
                <div className="h-3 w-1/2 rounded bg-white/[0.04]" />
              </div>
            ))}
          </div>
        )}
      </section>

      {/* CATEGORIES (All 12 Topic Rooms) */}
      <section className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Compass className="w-4 h-4 text-[#EA843D]" />
            <h3 className="text-base font-extrabold text-white">Categories</h3>
          </div>
          <span className="font-data text-xs text-zinc-400 tabular-nums">
            {categoriesList.length} Topic Rooms · 30+ shows each
          </span>
        </div>

        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-2.5 md:gap-3 lg:gap-4">
          {categoriesList.map((cat) => (
            <button
              key={cat.key}
              type="button"
              onClick={() => onOpenCategory(cat)}
              className="rounded-xl bg-white/[0.035] hover:bg-white/[0.07] border border-white/[0.08] hover:border-[#EA843D]/50 p-3.5 text-left cursor-pointer transition-colors group"
            >
              <div className="flex items-center justify-between gap-1">
                <p className="text-xs sm:text-sm font-bold text-white truncate group-hover:text-[#EA843D] transition-colors">
                  {cat.label}
                </p>
                <ChevronRight className="w-3.5 h-3.5 text-zinc-500 group-hover:text-[#EA843D] transition-colors shrink-0" />
              </div>
              <p className="text-[11px] text-zinc-400 mt-1 line-clamp-1">
                {cat.accentNote}
              </p>
            </button>
          ))}
        </div>
      </section>
    </div>
  );
}

export function BeatsPodcastCategoryView({
  categoryKey,
  podcasts,
  loading,
  loadingMore,
  hasMore,
  followedPodcasts = [],
  onBackToPodcasts,
  onLoadMore,
  onOpenShow,
  onToggleFollow,
}: {
  categoryKey: PodcastCategoryKey;
  podcasts: PodcastShowSummary[];
  loading: boolean;
  loadingMore: boolean;
  hasMore: boolean;
  onBackToPodcasts: () => void;
  onLoadMore: () => void;
  onOpenShow: (show: PodcastShowSummary) => void;
  followedPodcasts?: PodcastShowSummary[];
  onToggleFollow?: (show: PodcastShowSummary) => void;
}) {
  const categoryMeta =
    PODCAST_CATEGORIES.find((c) => c.key === categoryKey) ?? PODCAST_CATEGORIES[0];

  return (
    <div className="space-y-5 pb-8">
      <div className="rounded-2xl bg-[#0A0C12] border border-white/[0.08] p-4 sm:p-5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onBackToPodcasts}
            className="inline-flex items-center gap-1.5 h-10 px-3.5 rounded-xl bg-white/[0.05] hover:bg-white/[0.1] border border-white/10 text-xs font-semibold text-white whitespace-nowrap shrink-0 cursor-pointer transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to Podcasts</span>
          </button>
          <div className="min-w-0">
            <p className="text-[11px] font-semibold text-[#EA843D]">
              Category Room
            </p>
            <h2 className="text-lg sm:text-xl font-extrabold text-white truncate">
              {categoryMeta.label}
            </h2>
            <p className="text-xs text-zinc-400 truncate">
              {categoryMeta.accentNote}
              {podcasts.length > 0 ? ` · ${podcasts.length} shows loaded` : ''}
            </p>
          </div>
        </div>
        {loading && (
          <span className="inline-flex items-center gap-1.5 text-xs text-zinc-400">
            <Loader2 className="w-3.5 h-3.5 animate-spin text-[#EA843D]" />
            Loading {categoryMeta.label} podcasts...
          </span>
        )}
      </div>

      {!loading && podcasts.length === 0 ? (
        <div className="rounded-xl bg-white/[0.03] border border-white/[0.08] p-8 text-center">
          <p className="text-sm text-zinc-300">
            No podcasts loaded for {categoryMeta.label} yet.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 2xl:grid-cols-5 gap-2.5 md:gap-3 lg:gap-4">
          {podcasts.map((show) => (
            <PodcastShowCard
              key={show.id}
              show={show}
              followed={isPodcastFollowed(followedPodcasts, show)}
              onOpenShow={onOpenShow}
              onToggleFollow={onToggleFollow}
            />
          ))}
        </div>
      )}

      {hasMore && (
        <div className="flex justify-center pt-2">
          <button
            type="button"
            disabled={loadingMore}
            onClick={onLoadMore}
            className="inline-flex items-center gap-2 h-10 px-5 rounded-xl bg-white/[0.06] hover:bg-white/[0.1] border border-white/10 text-xs font-bold text-white cursor-pointer disabled:opacity-60 transition-colors"
          >
            {loadingMore && <Loader2 className="w-3.5 h-3.5 animate-spin text-[#EA843D]" />}
            <span>{loadingMore ? 'Loading more...' : 'Load More Shows'}</span>
          </button>
        </div>
      )}
    </div>
  );
}

export function BeatsPodcastDetailView({
  podcast,
  episodes = [],
  totalEpisodes = 0,
  loading = false,
  loadingMore = false,
  hasMore = false,
  followed = false,
  continueListening = [],
  activeEpisodeId,
  isPlaying = false,
  onBack,
  onToggleFollow,
  onPlayEpisode,
  onEnqueueEpisode,
  onLoadMore,
}: {
  podcast: PodcastShowSummary;
  episodes?: PodcastEpisodeItem[];
  totalEpisodes?: number;
  loading?: boolean;
  loadingMore?: boolean;
  hasMore?: boolean;
  followed?: boolean;
  continueListening?: PodcastContinueItem[];
  activeEpisodeId?: string;
  isPlaying?: boolean;
  onBack: () => void;
  onToggleFollow?: (show: PodcastShowSummary) => void;
  onPlayEpisode?: (ep: PodcastEpisodeItem, resumeAtSec?: number) => void;
  onEnqueueEpisode?: (ep: PodcastEpisodeItem) => void;
  onLoadMore?: () => void;
}) {
  const continueByEpId = new Map<string, PodcastContinueItem>();
  for (const item of continueListening) {
    continueByEpId.set(item.episode.id, item);
  }

  const resolvedTotal = Math.max(
    totalEpisodes || 0,
    podcast.totalEpisodes || 0,
    episodes.length
  );

  return (
    <div className="space-y-6 pb-8">
      {/* Show Hero */}
      <div className="rounded-2xl bg-[#0A0C12] border border-white/[0.08] p-4 sm:p-6 space-y-5">
        <div className="flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1.5 h-10 px-3.5 rounded-xl bg-white/[0.05] hover:bg-white/[0.1] border border-white/10 text-xs font-semibold text-white whitespace-nowrap cursor-pointer transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back</span>
          </button>

          {onToggleFollow && (
            <button
              type="button"
              onClick={() => onToggleFollow(podcast)}
              aria-pressed={followed}
              className={`inline-flex items-center gap-2 h-10 px-4 rounded-xl border text-xs font-bold whitespace-nowrap cursor-pointer transition-colors ${
                followed
                  ? 'bg-[#EA843D]/15 border-[#EA843D]/60 text-[#F4B180] hover:bg-[#EA843D]/25'
                  : 'bg-[#EA843D] border-[#EA843D] text-[#050507] hover:bg-[#f09352]'
              }`}
            >
              {followed ? (
                <>
                  <BookmarkCheck className="w-4 h-4" />
                  <span>Following · In My Podcasts</span>
                </>
              ) : (
                <>
                  <Plus className="w-4 h-4" />
                  <span>Follow Podcast</span>
                </>
              )}
            </button>
          )}
        </div>

        <div className="flex flex-col sm:flex-row items-start gap-4 sm:gap-6">
          <PodcastCover
            src={podcast.artworkUrl}
            alt={`${podcast.title} artwork`}
            sizeClass="w-28 h-28 sm:w-36 sm:h-36"
          />

          <div className="min-w-0 flex-1 space-y-2.5">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-zinc-400">
              <span>{podcast.category || 'Podcast'}</span>
              <span aria-hidden="true">·</span>
              <span className="font-data tabular-nums">
                {resolvedTotal > 0 ? `${resolvedTotal} episodes` : 'Creator RSS Feed'}
              </span>
              {podcast.language && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>{podcast.language.toUpperCase()}</span>
                </>
              )}
            </div>

            <h2 className="text-xl sm:text-2xl font-extrabold text-white leading-tight">
              {podcast.title}
            </h2>
            <p className="text-xs sm:text-sm font-semibold text-zinc-300">
              Creator: {podcast.author}
            </p>

            {podcast.description && (
              <p className="text-xs sm:text-sm text-zinc-400 leading-relaxed max-w-3xl">
                {podcast.description}
              </p>
            )}

            <p className="text-[11px] text-zinc-500 pt-0.5">
              Streamed legally via public RSS feed · Credit to {podcast.author}
            </p>
          </div>
        </div>
      </div>

      {/* Episodes List (20 + Load More) */}
      <section className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Headphones className="w-4 h-4 text-[#EA843D]" />
            <h3 className="text-base font-extrabold text-white">
              All Episodes
            </h3>
            {episodes.length > 0 && (
              <span className="font-data text-xs text-zinc-400 tabular-nums">
                · Showing {episodes.length}
                {resolvedTotal > episodes.length ? ` of ${resolvedTotal}` : ''}
              </span>
            )}
          </div>
          {loading && (
            <span className="inline-flex items-center gap-1.5 text-xs text-zinc-400">
              <Loader2 className="w-3.5 h-3.5 animate-spin text-[#EA843D]" />
              Loading RSS episodes...
            </span>
          )}
        </div>

        {loading && episodes.length === 0 ? (
          <div className="space-y-2.5">
            {Array.from({ length: 6 }).map((_, idx) => (
              <div
                key={idx}
                className="rounded-xl bg-white/[0.03] border border-white/[0.06] p-4 space-y-2 animate-pulse"
              >
                <div className="h-4 w-2/3 rounded bg-white/[0.06]" />
                <div className="h-3 w-1/3 rounded bg-white/[0.04]" />
                <div className="h-3 w-full rounded bg-white/[0.03]" />
              </div>
            ))}
          </div>
        ) : episodes.length === 0 ? (
          <div className="rounded-xl bg-white/[0.03] border border-white/[0.08] p-8 text-center space-y-1">
            <p className="text-sm font-semibold text-zinc-200">
              No playable audio episodes found in this RSS feed
            </p>
            <p className="text-xs text-zinc-500">
              The creator&apos;s RSS feed could not be reached or contained no public MP3/M4A enclosures.
            </p>
          </div>
        ) : (
          <div className="space-y-2.5">
            {episodes.map((ep) => {
              const isCurrent = ep.id === activeEpisodeId;
              const isCurrentPlaying = isCurrent && isPlaying;
              const saved = continueByEpId.get(ep.id);
              const resumeSec =
                saved && saved.positionSec >= 5 ? saved.positionSec : 0;
              const dateLabel = formatEpisodeDate(ep.pubDate);

              return (
                <article
                  key={ep.id}
                  className={`rounded-xl border p-4 transition-colors space-y-3 ${
                    isCurrent
                      ? 'bg-[#12100E] border-[#EA843D]/55'
                      : 'bg-white/[0.03] hover:bg-white/[0.05] border-white/[0.08]'
                  }`}
                >
                  <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                    <div className="min-w-0 flex-1 space-y-1.5">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-zinc-400">
                        {ep.episodeNumber ? (
                          <>
                            <span className="font-data tabular-nums">
                              Ep {ep.episodeNumber}
                            </span>
                            <span aria-hidden="true">·</span>
                          </>
                        ) : null}
                        {dateLabel && <span>{dateLabel}</span>}
                        {ep.durationSec > 0 && (
                          <>
                            {dateLabel && <span aria-hidden="true">·</span>}
                            <span className="font-data tabular-nums">
                              {formatPodcastTimestamp(ep.durationSec)}
                            </span>
                          </>
                        )}
                        {resumeSec > 0 && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="font-data tabular-nums text-[#EA843D] font-semibold">
                              Resume {formatPodcastTimestamp(resumeSec)}
                            </span>
                          </>
                        )}
                        {(ep.chapters?.length || ep.chaptersUrl) && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span>Chapters</span>
                          </>
                        )}
                        {ep.transcriptUrl && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span>Transcript</span>
                          </>
                        )}
                      </div>

                      <h4
                        className={`text-sm sm:text-base font-bold leading-snug ${
                          isCurrent ? 'text-[#EA843D]' : 'text-white'
                        }`}
                      >
                        {ep.title}
                      </h4>

                      {ep.description && (
                        <p className="text-xs text-zinc-400 leading-relaxed line-clamp-2">
                          {ep.description}
                        </p>
                      )}
                    </div>

                    <div className="flex items-center gap-2 shrink-0 flex-wrap">
                      <button
                        type="button"
                        onClick={() => onPlayEpisode?.(ep, resumeSec > 0 ? resumeSec : undefined)}
                        className={`inline-flex items-center gap-1.5 h-10 px-4 rounded-xl text-xs font-extrabold whitespace-nowrap cursor-pointer transition-colors ${
                          isCurrentPlaying
                            ? 'bg-white text-[#050507] hover:bg-[#EA843D]'
                            : 'bg-[#EA843D] hover:bg-[#f09352] text-[#050507]'
                        }`}
                      >
                        {isCurrentPlaying ? (
                          <>
                            <Pause className="w-3.5 h-3.5 fill-current" />
                            <span>Pause</span>
                          </>
                        ) : (
                          <>
                            <Play className="w-3.5 h-3.5 fill-current" />
                            <span>
                              {resumeSec > 0
                                ? `Resume ${formatPodcastTimestamp(resumeSec)}`
                                : 'Play'}
                            </span>
                          </>
                        )}
                      </button>

                      {onEnqueueEpisode && (
                        <button
                          type="button"
                          onClick={() => onEnqueueEpisode(ep)}
                          aria-label={`Add ${ep.title} to Up Next`}
                          className="inline-flex items-center gap-1.5 h-10 px-3 rounded-xl bg-white/[0.05] hover:bg-white/[0.1] border border-white/10 text-xs font-semibold text-zinc-200 hover:text-white whitespace-nowrap cursor-pointer transition-colors"
                        >
                          <ListPlus className="w-3.5 h-3.5" />
                          <span>Up Next</span>
                        </button>
                      )}

                      {ep.downloadAllowed && (
                        <OfflineDownloadButton
                          target={{ kind: 'podcast', episode: ep }}
                          className="h-10 rounded-xl"
                        />
                      )}
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}

        {hasMore && onLoadMore && (
          <div className="flex justify-center pt-2">
            <button
              type="button"
              disabled={loadingMore}
              onClick={onLoadMore}
              className="inline-flex items-center gap-2 h-10 px-5 rounded-xl bg-white/[0.06] hover:bg-white/[0.1] border border-white/10 text-xs font-bold text-white cursor-pointer disabled:opacity-60 transition-colors"
            >
              {loadingMore && <Loader2 className="w-3.5 h-3.5 animate-spin text-[#EA843D]" />}
              <span>{loadingMore ? 'Loading episodes...' : 'Load More Episodes'}</span>
            </button>
          </div>
        )}
      </section>
    </div>
  );
}
