import { ArrowLeft, Flame, Heart, ListPlus, Loader2, Music2, Pause, Play, Sparkles } from 'lucide-react';
import { BEATS_ROOMS } from '../data/beatsRoomsData';
import type { LiveBeatsSong } from '../types/beatsLive';
import { toThumbnailCoverUrl } from '../utils/beatsClientCache';
import { getSongPlaybackBadge } from '../utils/browserMusicApi';
import type { CuratedTrackPopInput } from './ElsewhereRoomSubsection';
import { AddToPlaylistButton } from './library/AddToPlaylistButton';
import { OfflineDownloadButton } from './OfflineDownloadButton';

function formatTrackDurationSec(durationSec?: number): string {
  if (!durationSec || !Number.isFinite(durationSec) || durationSec <= 0) return '—:—';
  const total = Math.floor(durationSec);
  const mins = Math.floor(total / 60);
  const secs = total % 60;
  return `${mins}:${String(secs).padStart(2, '0')}`;
}

interface CatalogTrackRowsListProps {
  tracks: LiveBeatsSong[];
  loadingInitial?: boolean;
  loadingMore?: boolean;
  hasMore?: boolean;
  onLoadMore?: () => void;
  totalAvailable?: number;
  activeLiveSongId?: string;
  isPlaying: boolean;
  favoriteIds: string[];
  popCounts: Record<string, number>;
  poppedSongIds?: Set<string>;
  onPlaySong: (song: LiveBeatsSong, queue: LiveBeatsSong[]) => void;
  onTogglePlayPause?: () => void;
  onPlayNext?: (song: LiveBeatsSong) => void;
  onToggleFavorite: (trackId: string) => void;
  onPopTrack: (
    input: CuratedTrackPopInput & { liveSong?: LiveBeatsSong; saveToDb?: boolean }
  ) => void;
  emptyMessage?: string;
}

export function CatalogTrackRowsList({
  tracks,
  loadingInitial = false,
  loadingMore = false,
  hasMore = false,
  onLoadMore,
  totalAvailable,
  activeLiveSongId,
  isPlaying,
  favoriteIds,
  popCounts,
  poppedSongIds,
  onPlaySong,
  onTogglePlayPause,
  onPlayNext,
  onToggleFavorite,
  onPopTrack,
  emptyMessage = 'No matching songs found.',
}: CatalogTrackRowsListProps) {
  if (loadingInitial && tracks.length === 0) {
    return (
      <div className="space-y-1.5">
        {Array.from({ length: 8 }).map((_, idx) => (
          <div
            key={idx}
            className="flex items-center gap-3 px-3 py-2.5 rounded-xl bg-white/[0.04] animate-pulse"
          >
            <div className="w-6 h-4 rounded bg-white/[0.06]" />
            <div className="w-12 h-12 rounded-[10px] bg-white/[0.06] shrink-0" />
            <div className="flex-1 space-y-2">
              <div className="h-3.5 w-48 rounded bg-white/[0.07]" />
              <div className="h-3 w-32 rounded bg-white/[0.05]" />
            </div>
          </div>
        ))}
      </div>
    );
  }

  if (tracks.length === 0) {
    return (
      <div className="rounded-[20px] bg-white/[0.035] p-8 text-center">
        <p className="text-sm text-zinc-400">{emptyMessage}</p>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <div className="space-y-1">
        {tracks.map((track, idx) => {
          const isActive = activeLiveSongId === track.id;
          const isPlayingThis = isActive && isPlaying;
          const isSaved = favoriteIds.includes(track.id);
          const popCount = popCounts[track.id] ?? 0;
          const isPopped = Boolean(poppedSongIds?.has(track.id));

          return (
            <div
              key={`${track.id}-${idx}`}
              onClick={() => {
                if (isPlayingThis && onTogglePlayPause) {
                  onTogglePlayPause();
                } else {
                  onPlaySong(track, tracks);
                }
              }}
              style={
                isActive
                  ? { borderLeft: '3px solid #EA843D' }
                  : { borderLeft: '3px solid transparent' }
              }
              className={`group flex items-center justify-between gap-2 sm:gap-3 px-2.5 sm:px-3 py-2.5 rounded-xl cursor-pointer transition-colors ${
                isActive ? 'bg-white/[0.085]' : 'hover:bg-white/[0.05]'
              }`}
            >
              <div className="flex items-center gap-2.5 sm:gap-3 min-w-0 flex-1">
                <span className="font-data text-[13px] text-zinc-400 tabular-nums w-6 sm:w-7 text-right shrink-0">
                  {idx + 1}
                </span>

                <div className="relative w-11 h-11 sm:w-12 sm:h-12 rounded-[10px] overflow-hidden bg-[#12131A] border border-white/[0.07] shrink-0 flex items-center justify-center">
                  <Music2 className="w-4 h-4 text-zinc-600 absolute" aria-hidden="true" />
                  {track.cover_url && (
                    <img
                      src={toThumbnailCoverUrl(track.cover_url, 48) || track.cover_url}
                      alt={`${track.title} by ${track.artist}`}
                      width={48}
                      height={48}
                      loading={idx < 10 ? 'eager' : 'lazy'}
                      decoding="async"
                      referrerPolicy="no-referrer"
                      onError={(e) => {
                        if (track.youtube_id && !e.currentTarget.src.includes('mqdefault.jpg')) {
                          e.currentTarget.src = `https://i.ytimg.com/vi/${track.youtube_id}/mqdefault.jpg`;
                        } else {
                          e.currentTarget.style.display = 'none';
                        }
                      }}
                      className="relative w-full h-full object-cover"
                    />
                  )}
                </div>

                <div className="min-w-0 flex-1">
                  <p className="text-[14px] font-bold text-white leading-snug truncate">
                    {track.title}
                  </p>
                  <div className="flex items-center gap-1.5 mt-0.5 min-w-0">
                    <span
                      className={`font-data text-[9px] font-extrabold uppercase tracking-wider px-1.5 py-0.5 rounded border shrink-0 ${
                        getSongPlaybackBadge(track) === 'FULL'
                          ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                          : 'bg-[#F5B041]/15 text-[#F5B041] border-[#F5B041]/35'
                      }`}
                    >
                      {getSongPlaybackBadge(track) === 'FULL' ? 'FULL' : 'PREVIEW - 30S'}
                    </span>
                    <p className="text-[12px] text-zinc-400 truncate">
                      {track.artist}
                    </p>
                  </div>
                  {getSongPlaybackBadge(track) === 'PREVIEW' && (
                    <p className="text-[10px] font-medium text-[#F5B041]/90 truncate mt-0.5">
                      Exact full version not found - playing preview
                    </p>
                  )}
                </div>
              </div>

              <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
                <span className="hidden md:inline font-data text-[12px] text-zinc-400 tabular-nums w-11 text-right">
                  {formatTrackDurationSec(track.durationSec)}
                </span>

                {onPlayNext && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onPlayNext(track);
                    }}
                    title="Add to Queue (Play Next)"
                    aria-label={`Add ${track.title} to queue`}
                    className="hidden sm:inline-flex w-8 h-8 rounded-lg items-center justify-center text-zinc-400 hover:text-white hover:bg-white/[0.06] cursor-pointer transition-colors"
                  >
                    <ListPlus className="w-3.5 h-3.5" />
                  </button>
                )}

                <OfflineDownloadButton
                  target={{ kind: 'song', song: track }}
                  compact
                />

                <AddToPlaylistButton
                  song={{
                    songTitle: track.title,
                    artist: track.artist,
                    coverUrl: track.cover_url,
                    previewUrl: track.preview_url,
                    fullUrl: track.audio_url,
                  }}
                  size="sm"
                  icon="listMusic"
                />

                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onToggleFavorite(track.id);
                  }}
                  aria-label={isSaved ? `Unsave ${track.title}` : `Favorite ${track.title}`}
                  className={`w-8 h-8 rounded-lg inline-flex items-center justify-center cursor-pointer transition-colors ${
                    isSaved
                      ? 'text-[#EA843D] bg-white/[0.08]'
                      : 'text-zinc-400 hover:text-white hover:bg-white/[0.06]'
                  }`}
                >
                  <Heart className={`w-3.5 h-3.5 ${isSaved ? 'fill-[#EA843D]' : ''}`} />
                </button>

                <button
                  type="button"
                  aria-pressed={isPopped}
                  onClick={(e) => {
                    e.stopPropagation();
                    onPopTrack({
                      trackKey: track.id,
                      roomKey: track.room,
                      roomTitle:
                        BEATS_ROOMS.find((r) => r.key === track.room)?.label || 'BEATS',
                      title: track.title,
                      artist: track.artist,
                      spotifyUrl: track.spotify_url,
                      youtubeVideoId: track.youtube_id,
                      mp3Url: track.audio_url || track.preview_url,
                      coverImage: track.cover_url,
                      saveToDb: true,
                      liveSong: track,
                    });
                  }}
                  aria-label={isPopped ? `Un-POP ${track.title}` : `POP ${track.title}`}
                  className={`inline-flex items-center gap-1 h-8 px-2 sm:px-2.5 rounded-lg text-[11px] font-bold cursor-pointer transition-colors border ${
                    isPopped
                      ? 'bg-[#EA843D] text-[#050507] border-[#EA843D]'
                      : 'bg-white/[0.05] hover:bg-white/[0.09] text-[#EA843D] border-white/10'
                  }`}
                >
                  <Flame className="w-3 h-3" />
                  <span className="hidden sm:inline">POP</span>
                  {popCount > 0 && (
                    <span className="font-data tabular-nums">{popCount}</span>
                  )}
                </button>

                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    if (isPlayingThis && onTogglePlayPause) {
                      onTogglePlayPause();
                    } else {
                      onPlaySong(track, tracks);
                    }
                  }}
                  aria-label={isPlayingThis ? `Pause ${track.title}` : `Play ${track.title}`}
                  className="inline-flex items-center gap-1.5 h-8 px-2.5 sm:px-3 rounded-lg bg-[#EA843D] hover:bg-[#F59A55] text-[#050507] text-[11px] font-extrabold cursor-pointer transition-colors"
                >
                  {isPlayingThis ? (
                    <>
                      <Pause className="w-3 h-3 fill-current" />
                      <span className="hidden md:inline">PAUSE</span>
                    </>
                  ) : (
                    <>
                      <Play className="w-3 h-3 fill-current" />
                      <span className="hidden md:inline">PLAY</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {hasMore && onLoadMore && (
        <div className="pt-2 flex flex-col items-center gap-1.5">
          <button
            type="button"
            disabled={loadingMore}
            onClick={onLoadMore}
            className="inline-flex items-center justify-center gap-2 min-h-[40px] px-6 py-2 rounded-full bg-white/[0.07] hover:bg-white/[0.12] disabled:opacity-60 text-xs font-bold text-white cursor-pointer transition-colors"
          >
            {loadingMore && <Loader2 className="w-3.5 h-3.5 animate-spin text-[#EA843D]" />}
            <span>{loadingMore ? 'Loading more...' : 'Load More'}</span>
          </button>
          {typeof totalAvailable === 'number' && totalAvailable > tracks.length && (
            <p className="font-data text-[10px] text-zinc-500 tabular-nums">
              Showing {tracks.length} of {totalAvailable}+ songs
            </p>
          )}
        </div>
      )}
    </div>
  );
}

interface BeatsSearchResultsPageProps {
  query: string;
  activeTab: 'songs' | 'new-releases';
  onChangeTab: (tab: 'songs' | 'new-releases') => void;
  onBackToBeats: () => void;
  searchSongs: LiveBeatsSong[];
  searchTotal: number;
  searchHasMore: boolean;
  searchLoading: boolean;
  searchLoadingMore: boolean;
  onLoadMoreSearch: () => void;
  newReleasesSongs: LiveBeatsSong[];
  newReleasesTotal: number;
  newReleasesHasMore: boolean;
  newReleasesLoading: boolean;
  newReleasesLoadingMore: boolean;
  onLoadMoreNewReleases: () => void;
  activeLiveSongId?: string;
  isPlaying: boolean;
  favoriteIds: string[];
  popCounts: Record<string, number>;
  poppedSongIds?: Set<string>;
  onPlaySong: (song: LiveBeatsSong, queue: LiveBeatsSong[]) => void;
  onTogglePlayPause?: () => void;
  onPlayNext?: (song: LiveBeatsSong) => void;
  onToggleFavorite: (trackId: string) => void;
  onPopTrack: (
    input: CuratedTrackPopInput & { liveSong?: LiveBeatsSong; saveToDb?: boolean }
  ) => void;
}

export function BeatsSearchResultsPage({
  query,
  activeTab,
  onChangeTab,
  onBackToBeats,
  searchSongs,
  searchTotal,
  searchHasMore,
  searchLoading,
  searchLoadingMore,
  onLoadMoreSearch,
  newReleasesSongs,
  newReleasesTotal,
  newReleasesHasMore,
  newReleasesLoading,
  newReleasesLoadingMore,
  onLoadMoreNewReleases,
  activeLiveSongId,
  isPlaying,
  favoriteIds,
  popCounts,
  poppedSongIds,
  onPlaySong,
  onTogglePlayPause,
  onPlayNext,
  onToggleFavorite,
  onPopTrack,
}: BeatsSearchResultsPageProps) {
  const activeQueue = activeTab === 'songs' ? searchSongs : newReleasesSongs;

  return (
    <section aria-label="Search Results" className="space-y-5 pb-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={onBackToBeats}
          className="inline-flex items-center gap-1.5 min-h-[36px] px-3.5 py-1.5 rounded-full bg-white/[0.06] hover:bg-white/[0.11] text-xs font-semibold text-white cursor-pointer transition-colors"
        >
          <ArrowLeft className="w-3.5 h-3.5 text-[#EA843D]" />
          <span>&lt; Back to BEATS</span>
        </button>

        {activeQueue.length > 0 && (
          <button
            type="button"
            onClick={() => onPlaySong(activeQueue[0], activeQueue)}
            className="inline-flex items-center gap-2 px-5 py-2 rounded-full bg-[#161822] hover:bg-[#1E2231] text-white text-xs font-extrabold cursor-pointer transition-colors"
          >
            <Play className="w-3.5 h-3.5 text-[#EA843D] fill-[#EA843D]" />
            <span>PLAY ALL</span>
          </button>
        )}
      </div>

      <div className="space-y-2">
        <p className="font-data text-[10px] font-bold uppercase tracking-[0.16em] text-[#EA843D]">
          Global Music Catalog
        </p>
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
          <div>
            <h2 className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight">
              {activeTab === 'songs'
                ? query.trim()
                  ? `Search: "${query.trim()}"`
                  : 'Search Any Song Worldwide'
                : 'New This Week'}
            </h2>
            <p className="text-xs sm:text-sm text-zinc-400 mt-1">
              {activeTab === 'songs'
                ? 'Worldwide tracks across YouTube Music, iTunes & Deezer — play full songs inside ANIBEATS.'
                : 'Today’s newest songs & weekly drops — updated daily.'}
            </p>
          </div>

          {/* 2 Tabs: Songs / New This Week */}
          <div className="flex items-center gap-2 shrink-0" role="tablist">
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'songs'}
              onClick={() => onChangeTab('songs')}
              className={`px-4 py-2 rounded-full text-xs font-bold cursor-pointer transition-colors ${
                activeTab === 'songs'
                  ? 'bg-[#161822] text-white'
                  : 'bg-transparent text-zinc-400 hover:text-white hover:bg-white/[0.05]'
              }`}
            >
              Songs{searchTotal > 0 ? ` (${searchTotal}+)` : ''}
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'new-releases'}
              onClick={() => onChangeTab('new-releases')}
              className={`px-4 py-2 rounded-full text-xs font-bold cursor-pointer transition-colors ${
                activeTab === 'new-releases'
                  ? 'bg-[#161822] text-white'
                  : 'bg-transparent text-zinc-400 hover:text-white hover:bg-white/[0.05]'
              }`}
            >
              New This Week{newReleasesTotal > 0 ? ` (${newReleasesTotal}+)` : ''}
            </button>
          </div>
        </div>
      </div>

      {/* Thin African divider line (green to orange, 1px, no glow, no neon) */}
      <div
        aria-hidden="true"
        className="h-[1px] w-full"
        style={{ background: 'linear-gradient(90deg, #1E9E5A 0%, #EA843D 100%)' }}
      />

      <div className="rounded-[20px] bg-white/[0.035] p-3 sm:p-4 shadow-[0_14px_34px_-18px_rgba(0,0,0,0.85)]">
        {activeTab === 'songs' ? (
          <CatalogTrackRowsList
            tracks={searchSongs}
            loadingInitial={searchLoading}
            loadingMore={searchLoadingMore}
            hasMore={searchHasMore}
            onLoadMore={onLoadMoreSearch}
            totalAvailable={searchTotal}
            activeLiveSongId={activeLiveSongId}
            isPlaying={isPlaying}
            favoriteIds={favoriteIds}
            popCounts={popCounts}
            poppedSongIds={poppedSongIds}
            onPlaySong={onPlaySong}
            onTogglePlayPause={onTogglePlayPause}
            onPlayNext={onPlayNext}
            onToggleFavorite={onToggleFavorite}
            onPopTrack={onPopTrack}
            emptyMessage={
              query.trim()
                ? 'No results, try another spelling'
                : 'Type any song, artist, or "new SZA" in the search bar above.'
            }
          />
        ) : (
          <CatalogTrackRowsList
            tracks={newReleasesSongs}
            loadingInitial={newReleasesLoading}
            loadingMore={newReleasesLoadingMore}
            hasMore={newReleasesHasMore}
            onLoadMore={onLoadMoreNewReleases}
            totalAvailable={newReleasesTotal}
            activeLiveSongId={activeLiveSongId}
            isPlaying={isPlaying}
            favoriteIds={favoriteIds}
            popCounts={popCounts}
            poppedSongIds={poppedSongIds}
            onPlaySong={onPlaySong}
            onTogglePlayPause={onTogglePlayPause}
            onPlayNext={onPlayNext}
            onToggleFavorite={onToggleFavorite}
            onPopTrack={onPopTrack}
            emptyMessage="Loading today's newest releases..."
          />
        )}
      </div>
    </section>
  );
}

interface BeatsNewReleasesHugeListSectionProps {
  songs: LiveBeatsSong[];
  total: number;
  hasMore: boolean;
  loadingInitial: boolean;
  loadingMore: boolean;
  onLoadMore: () => void;
  activeLiveSongId?: string;
  isPlaying: boolean;
  favoriteIds: string[];
  popCounts: Record<string, number>;
  poppedSongIds?: Set<string>;
  onPlaySong: (song: LiveBeatsSong, queue: LiveBeatsSong[]) => void;
  onTogglePlayPause?: () => void;
  onPlayNext?: (song: LiveBeatsSong) => void;
  onToggleFavorite: (trackId: string) => void;
  onPopTrack: (
    input: CuratedTrackPopInput & { liveSong?: LiveBeatsSong; saveToDb?: boolean }
  ) => void;
}

export function BeatsNewReleasesHugeListSection({
  songs,
  total,
  hasMore,
  loadingInitial,
  loadingMore,
  onLoadMore,
  activeLiveSongId,
  isPlaying,
  favoriteIds,
  popCounts,
  poppedSongIds,
  onPlaySong,
  onTogglePlayPause,
  onPlayNext,
  onToggleFavorite,
  onPopTrack,
}: BeatsNewReleasesHugeListSectionProps) {
  return (
    <section aria-labelledby="new-this-week-huge-list-title" className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-[#EA843D] shrink-0" aria-hidden="true" />
            <h2
              id="new-this-week-huge-list-title"
              className="text-lg sm:text-xl font-extrabold text-white tracking-tight"
            >
              NEW THIS WEEK — HUGE LIST
            </h2>
          </div>
          <p className="text-xs text-zinc-400 mt-0.5">
            Newest songs dropped today &amp; this week · Updated every day
            {total > 0 ? ` · ${total}+ tracks` : ''}
          </p>
        </div>

        {songs.length > 0 && (
          <button
            type="button"
            onClick={() => onPlaySong(songs[0], songs)}
            className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full bg-white/[0.06] hover:bg-white/[0.11] text-xs font-bold text-white cursor-pointer transition-colors"
          >
            <Play className="w-3.5 h-3.5 text-[#EA843D] fill-[#EA843D]" />
            <span>Play New Drops</span>
          </button>
        )}
      </div>

      <div className="rounded-[20px] bg-white/[0.035] p-3 sm:p-4 shadow-[0_14px_34px_-18px_rgba(0,0,0,0.85)]">
        <CatalogTrackRowsList
          tracks={songs}
          loadingInitial={loadingInitial}
          loadingMore={loadingMore}
          hasMore={hasMore}
          onLoadMore={onLoadMore}
          totalAvailable={total}
          activeLiveSongId={activeLiveSongId}
          isPlaying={isPlaying}
          favoriteIds={favoriteIds}
          popCounts={popCounts}
          poppedSongIds={poppedSongIds}
          onPlaySong={onPlaySong}
          onTogglePlayPause={onTogglePlayPause}
          onPlayNext={onPlayNext}
          onToggleFavorite={onToggleFavorite}
          onPopTrack={onPopTrack}
          emptyMessage="Fetching today's newest songs..."
        />
      </div>
    </section>
  );
}
