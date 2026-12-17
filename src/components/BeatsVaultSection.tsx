import { useEffect, useRef, useState } from 'react';
import {
  Check,
  ChevronLeft,
  Download,
  Flame,
  Heart,
  ListMusic,
  ListPlus,
  MoreHorizontal,
  Pause,
  Play,
} from 'lucide-react';
import { useAnibeatsLibrary } from '../context/AnibeatsLibraryContext';
import type { LiveBeatsSong } from '../types/beatsLive';
import type {
  VaultCategorySummary,
  VaultPlatform,
  VaultPlaylistSummary,
} from '../types/beatsVault';
import { toThumbnailCoverUrl } from '../utils/beatsClientCache';
import { getSongPlaybackBadge } from '../utils/browserMusicApi';
import { offlineMusicManager } from '../utils/offlineMusicEngine';
import type { CuratedTrackPopInput } from './ElsewhereRoomSubsection';
import { OfflineDownloadButton } from './OfflineDownloadButton';

function formatTrackDuration(durationSec?: number): string {
  if (!durationSec || !Number.isFinite(durationSec) || durationSec <= 0) {
    return '3:15';
  }
  const mins = Math.floor(durationSec / 60);
  const secs = Math.floor(durationSec % 60);
  return `${mins}:${String(secs).padStart(2, '0')}`;
}

function AfricanDividerLine() {
  return (
    <div
      aria-hidden="true"
      className="h-[1px] w-full"
      style={{
        background: 'linear-gradient(90deg, #16A34A 0%, #EA843D 100%)',
      }}
    />
  );
}

interface VaultCollageCoverProps {
  images?: string[];
  alt: string;
  fallbackGradient: string;
  className?: string;
}

export function VaultCollageCover({
  images,
  alt,
  fallbackGradient,
  className = '',
}: VaultCollageCoverProps) {
  const [failedIdx, setFailedIdx] = useState<Record<number, boolean>>({});
  const cleanImages = (images ?? []).filter(Boolean);
  const tiles = [0, 1, 2, 3].map(
    (idx) => cleanImages[idx] || cleanImages[idx % Math.max(1, cleanImages.length)] || ''
  );

  if (cleanImages.length === 0) {
    return (
      <div
        aria-hidden="true"
        className={`w-full h-full rounded-[16px] ${className}`}
        style={{ backgroundImage: fallbackGradient }}
      />
    );
  }

  return (
    <div
      className={`grid grid-cols-2 grid-rows-2 w-full h-full rounded-[16px] overflow-hidden bg-[#12131A] ${className}`}
      style={{ backgroundImage: fallbackGradient }}
    >
      {tiles.map((src, idx) => (
        <div key={`${idx}-${src}`} className="w-full h-full overflow-hidden">
          {!src || failedIdx[idx] ? (
            <div
              aria-hidden="true"
              className="w-full h-full"
              style={{ backgroundImage: fallbackGradient }}
            />
          ) : (
            <img
              src={toThumbnailCoverUrl(src, 150) || src}
              alt={`${alt} artwork ${idx + 1}`}
              loading="lazy"
              decoding="async"
              referrerPolicy="no-referrer"
              onError={() =>
                setFailedIdx((prev) => (prev[idx] ? prev : { ...prev, [idx]: true }))
              }
              className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
            />
          )}
        </div>
      ))}
    </div>
  );
}

/* =========================================================================
   LEVEL 1 — THE VAULT HOME (Category Cards Only — 4/row desktop, 2/row mobile)
   ========================================================================= */
interface BeatsVaultHomeViewProps {
  activePlatform: VaultPlatform;
  onChangePlatform: (platform: VaultPlatform) => void;
  spotifyCategories: VaultCategorySummary[];
  appleCategories: VaultCategorySummary[];
  loading: boolean;
  onBackToBeats: () => void;
  onOpenCategory: (category: VaultCategorySummary) => void;
}

export function BeatsVaultHomeView({
  activePlatform,
  onChangePlatform,
  spotifyCategories,
  appleCategories,
  loading,
  onBackToBeats,
  onOpenCategory,
}: BeatsVaultHomeViewProps) {
  const categories = activePlatform === 'spotify' ? spotifyCategories : appleCategories;

  return (
    <section aria-labelledby="beats-vault-home-heading" className="space-y-6 pb-6">
      {/* Top Back Button */}
      <div>
        <button
          type="button"
          onClick={onBackToBeats}
          className="inline-flex items-center gap-1.5 min-h-[36px] px-3.5 py-1.5 rounded-full bg-white/[0.06] hover:bg-white/[0.11] text-xs font-semibold text-white cursor-pointer transition-colors"
        >
          <ChevronLeft className="w-4 h-4 text-[#EA843D]" />
          <span>&lt; Back to BEATS</span>
        </button>
      </div>

      {/* VAULT Hero */}
      <div className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div className="space-y-1.5 min-w-0">
            <h2
              id="beats-vault-home-heading"
              className="text-3xl sm:text-4xl font-extrabold tracking-tight text-white leading-tight"
            >
              THE VAULT
            </h2>
            <p className="text-xs sm:text-sm text-zinc-400">
              The best playlists ever made, playing inside ANIBEATS.
            </p>
            <p className="text-[11px] text-zinc-500">
              Curated lists originally from Spotify &amp; Apple Music
            </p>
          </div>

          <div
            role="tablist"
            aria-label="Choose Vault catalog"
            className="inline-flex items-center gap-1.5 self-start sm:self-auto shrink-0"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activePlatform === 'spotify'}
              onClick={() => onChangePlatform('spotify')}
              className={`px-4 py-2 rounded-full text-xs font-semibold whitespace-nowrap cursor-pointer transition-colors ${
                activePlatform === 'spotify'
                  ? 'bg-[#141620] text-white'
                  : 'bg-transparent text-zinc-400 hover:text-zinc-200'
              }`}
            >
              Spotify Vault
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activePlatform === 'apple'}
              onClick={() => onChangePlatform('apple')}
              className={`px-4 py-2 rounded-full text-xs font-semibold whitespace-nowrap cursor-pointer transition-colors ${
                activePlatform === 'apple'
                  ? 'bg-[#141620] text-white'
                  : 'bg-transparent text-zinc-400 hover:text-zinc-200'
              }`}
            >
              Apple Vault
            </button>
          </div>
        </div>

        <AfricanDividerLine />
      </div>

      {/* Category Grid ONLY: 2 mobile, 3 tablet, 4 desktop, uniform card heights */}
      {loading && categories.length === 0 ? (
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-2.5 md:gap-3 lg:gap-4">
          {Array.from({ length: 12 }).map((_, i) => (
            <div
              key={i}
              className="rounded-[20px] bg-white/[0.05] p-3 animate-pulse space-y-3 h-full"
            >
              <div className="aspect-square w-full rounded-[14px] bg-white/[0.06]" />
              <div className="h-4 w-3/4 rounded bg-white/[0.06]" />
              <div className="h-3 w-1/2 rounded bg-white/[0.05]" />
            </div>
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-2.5 md:gap-3 lg:gap-4">
          {categories.map((category) => (
            <button
              key={category.id}
              type="button"
              onClick={() => onOpenCategory(category)}
              className="group text-left rounded-[20px] bg-white/[0.055] hover:bg-white/[0.085] p-3 h-full flex flex-col justify-between shadow-[0_10px_28px_-14px_rgba(0,0,0,0.7)] hover:shadow-[0_18px_36px_-12px_rgba(0,0,0,0.88)] hover:-translate-y-1 transition-all duration-300 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#EA843D]/70 min-w-0"
            >
              {/* 1:1 Sharp 2x2 Album Cover Collage */}
              <div className="relative aspect-square w-full rounded-[16px] overflow-hidden shrink-0">
                <VaultCollageCover
                  images={category.coverImages}
                  alt={category.name}
                  fallbackGradient={category.gradientCss}
                />

                <span className="absolute top-2 left-2 rounded-full bg-white/95 text-[#0B0C10] text-[10px] font-semibold px-2 py-0.5 shadow-sm">
                  Updated Daily
                </span>
              </div>

              {/* Below Cover: Category Name Bold, Vibe Tag Grey, "10 playlists inside" Tiny Grey */}
              <div className="pt-3 px-0.5 space-y-1 min-w-0 w-full">
                <h3 className="text-sm sm:text-[15px] font-bold text-white leading-snug truncate">
                  {category.name}
                </h3>
                <p className="text-xs text-zinc-400 truncate">
                  {category.vibeTag}
                </p>
                <p className="text-[11px] text-zinc-500 truncate">
                  {category.playlistCountLabel}
                </p>
              </div>
            </button>
          ))}
        </div>
      )}
    </section>
  );
}

/* =========================================================================
   LEVEL 2 — CATEGORY PAGE (10 Playlists inside Category — 2 per row grid)
   ========================================================================= */
interface BeatsVaultCategoryViewProps {
  category: VaultCategorySummary;
  onBackToVault: () => void;
  onBackToBeats: () => void;
  onOpenPlaylist: (playlist: VaultPlaylistSummary) => void;
}

export function BeatsVaultCategoryView({
  category,
  onBackToVault,
  onBackToBeats,
  onOpenPlaylist,
}: BeatsVaultCategoryViewProps) {
  return (
    <section aria-labelledby="vault-category-title" className="space-y-6 pb-6">
      {/* Top Navigation */}
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={onBackToVault}
          className="inline-flex items-center gap-1.5 min-h-[36px] px-3.5 py-1.5 rounded-full bg-white/[0.06] hover:bg-white/[0.11] text-xs font-semibold text-white cursor-pointer transition-colors"
        >
          <ChevronLeft className="w-4 h-4 text-[#EA843D]" />
          <span>THE VAULT</span>
        </button>

        <button
          type="button"
          onClick={onBackToBeats}
          className="inline-flex items-center gap-1 min-h-[36px] px-3.5 py-1.5 rounded-full bg-transparent hover:bg-white/[0.06] text-xs font-medium text-zinc-400 hover:text-white cursor-pointer transition-colors"
        >
          <span>&lt; Back to BEATS</span>
        </button>
      </div>

      {/* Category Title */}
      <div className="space-y-4">
        <div className="space-y-1.5">
          <p className="font-data text-[11px] font-bold uppercase tracking-[0.18em] text-[#EA843D]">
            {category.platform === 'spotify' ? 'Spotify Vault' : 'Apple Vault'} · 10 Playlists
          </p>
          <h2
            id="vault-category-title"
            className="text-2xl sm:text-4xl font-extrabold tracking-tight text-white leading-tight"
          >
            {category.name} — Best Playlists
          </h2>
          <p className="text-xs sm:text-sm text-zinc-400">
            {category.vibeTag} · Playing full tracks inside ANIBEATS
          </p>
        </div>

        <AfricanDividerLine />
      </div>

      {/* 10 Playlists — Grid 2 per row, uniform height, 1-line truncated titles */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 md:gap-3 lg:gap-4">
        {category.playlists.map((playlist) => (
          <button
            key={playlist.id}
            type="button"
            onClick={() => onOpenPlaylist(playlist)}
            className="group text-left rounded-[20px] bg-white/[0.055] hover:bg-white/[0.085] p-3 h-full shadow-[0_10px_28px_-14px_rgba(0,0,0,0.7)] hover:shadow-[0_18px_36px_-12px_rgba(0,0,0,0.88)] hover:-translate-y-1 transition-all duration-300 cursor-pointer flex items-center gap-3.5 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#EA843D]/70 min-w-0"
          >
            {/* Square 2x2 Album Cover Collage */}
            <div className="relative w-24 h-24 sm:w-28 sm:h-28 rounded-[16px] overflow-hidden shrink-0">
              <VaultCollageCover
                images={playlist.coverImages}
                alt={playlist.name}
                fallbackGradient={playlist.gradientCss}
              />
              <span className="absolute top-2 left-2 rounded-full bg-white/95 text-[#0B0C10] text-[9px] font-semibold px-2 py-0.5 shadow-sm">
                Updated Daily
              </span>
            </div>

            {/* Metadata */}
            <div className="min-w-0 flex-1 space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <span className="font-data text-[10px] font-semibold text-zinc-300 bg-white/[0.08] px-2 py-0.5 rounded-full tabular-nums">
                  {playlist.trackCountLabel}
                </span>
              </div>

              <h3 className="text-[15px] sm:text-[16px] font-bold text-white leading-snug truncate">
                {playlist.name}
              </h3>

              <p className="text-xs text-zinc-400 truncate">
                {playlist.vibeTag}
              </p>

              <p className="text-[11px] text-zinc-500 truncate">
                {playlist.exampleArtists.join(' • ')}
              </p>
            </div>
          </button>
        ))}
      </div>
    </section>
  );
}

/* =========================================================================
   LEVEL 3 — PLAYLIST PAGE (40+ tracks, or 15+ tracks for Focus/Study/Sleep)
   ========================================================================= */
interface BeatsVaultPlaylistViewProps {
  playlist: VaultPlaylistSummary;
  tracks: LiveBeatsSong[];
  loadingTracks: boolean;
  activeLiveSongId?: string;
  isPlaying: boolean;
  favoriteIds: string[];
  popCounts?: Record<string, number>;
  poppedSongIds?: Set<string>;
  onBackToCategory: () => void;
  onPlaySong: (song: LiveBeatsSong, queue: LiveBeatsSong[]) => void;
  onTogglePlayPause?: () => void;
  onPlayNext: (song: LiveBeatsSong) => void;
  onToggleFavorite: (trackId: string) => void;
  onPopTrack: (
    input: CuratedTrackPopInput & { liveSong?: LiveBeatsSong; saveToDb?: boolean }
  ) => void;
}

export function BeatsVaultPlaylistView({
  playlist,
  tracks,
  loadingTracks,
  activeLiveSongId,
  isPlaying,
  favoriteIds,
  popCounts = {},
  poppedSongIds,
  onBackToCategory,
  onPlaySong,
  onTogglePlayPause,
  onPlayNext,
  onToggleFavorite,
  onPopTrack,
}: BeatsVaultPlaylistViewProps) {
  const { openAddToPlaylist } = useAnibeatsLibrary();
  const [openMenuTrackId, setOpenMenuTrackId] = useState<string | null>(null);
  const [copiedTrackId, setCopiedTrackId] = useState<string | null>(null);
  const [visibleCount, setVisibleCount] = useState(12);
  const scrollSentinelRef = useRef<HTMLDivElement | null>(null);
  const menuContainerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setVisibleCount(12);
  }, [playlist.id]);

  useEffect(() => {
    if (loadingTracks || visibleCount >= tracks.length) return;
    const node = scrollSentinelRef.current;
    if (!node) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          setVisibleCount((prev) => Math.min(tracks.length, prev + 12));
        }
      },
      { rootMargin: '350px' }
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [tracks.length, loadingTracks, visibleCount]);

  useEffect(() => {
    if (!openMenuTrackId) return;
    const handleOutside = (e: MouseEvent) => {
      if (
        menuContainerRef.current &&
        !menuContainerRef.current.contains(e.target as Node)
      ) {
        setOpenMenuTrackId(null);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [openMenuTrackId]);

  const playableTracks = tracks.filter((t) =>
    Boolean(t.audio_url || t.youtube_id || t.preview_url)
  );
  const shownTrackCount = tracks.length > 0 ? tracks.length : playlist.trackCount;

  return (
    <section aria-labelledby="vault-playlist-title" className="space-y-6 pb-6">
      {/* Top Back Button */}
      <div>
        <button
          type="button"
          onClick={onBackToCategory}
          className="inline-flex items-center gap-1.5 min-h-[36px] px-3.5 py-1.5 rounded-full bg-white/[0.06] hover:bg-white/[0.11] text-xs font-semibold text-white cursor-pointer transition-colors"
        >
          <ChevronLeft className="w-4 h-4 text-[#EA843D]" />
          <span>{playlist.categoryName}</span>
        </button>
      </div>

      {/* Playlist Header — 160px Sharp 2x2 Album Collage */}
      <div className="flex flex-col sm:flex-row sm:items-end gap-5 sm:gap-6">
        <div className="w-40 h-40 rounded-[16px] overflow-hidden shrink-0 shadow-[0_18px_40px_-16px_rgba(0,0,0,0.85)]">
          <VaultCollageCover
            images={
              tracks.length > 0
                ? tracks.slice(0, 4).map((t) => t.cover_url).filter(Boolean)
                : playlist.coverImages
            }
            alt={playlist.name}
            fallbackGradient={playlist.gradientCss}
          />
        </div>

        <div className="min-w-0 flex-1 space-y-2.5">
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-full bg-white/90 text-[#0B0C10] text-[10px] font-semibold px-2.5 py-0.5">
              Updated Daily
            </span>
            <span className="font-data text-xs text-zinc-400">
              {playlist.vibeTag}
            </span>
          </div>

          <h2
            id="vault-playlist-title"
            className="text-2xl sm:text-4xl font-extrabold text-white tracking-tight leading-tight"
          >
            {playlist.name}
          </h2>

          <p className="text-xs sm:text-sm text-zinc-400">
            Originally curated by {playlist.curator} · {shownTrackCount} playable tracks
          </p>

          <div className="pt-1 flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              disabled={playableTracks.length === 0}
              onClick={() => {
                const first = playableTracks[0] || tracks[0];
                if (first) {
                  onPlaySong(first, tracks);
                }
              }}
              className="inline-flex items-center gap-2 px-6 py-2.5 rounded-full bg-[#161822] hover:bg-[#1E2231] disabled:opacity-50 text-white text-xs font-extrabold tracking-wide cursor-pointer shadow-[0_10px_24px_-10px_rgba(0,0,0,0.8)] transition-colors"
            >
              <Play className="w-4 h-4 text-[#EA843D] fill-[#EA843D]" />
              <span>PLAY ALL</span>
            </button>

            <button
              type="button"
              disabled={tracks.length === 0}
              onClick={() => void offlineMusicManager.downloadPlaylist(tracks)}
              title="Download Creative Commons songs from this playlist inside ANIBEATS (first 3 songs first)"
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-white/[0.06] hover:bg-white/[0.12] disabled:opacity-50 border border-white/10 text-white text-xs font-bold cursor-pointer transition-colors"
            >
              <Download className="w-3.5 h-3.5 text-[#EA843D]" />
              <span>Download Playlist</span>
            </button>
          </div>
        </div>
      </div>

      <AfricanDividerLine />

      {/* Track List */}
      {loadingTracks && tracks.length === 0 ? (
        <div className="space-y-2">
          {Array.from({ length: 10 }).map((_, idx) => (
            <div
              key={idx}
              className="flex items-center gap-3 px-3 py-2.5 rounded-xl bg-white/[0.04] animate-pulse"
            >
              <div className="w-5 h-4 rounded bg-white/[0.06]" />
              <div className="w-12 h-12 rounded-[10px] bg-white/[0.06] shrink-0" />
              <div className="flex-1 space-y-2">
                <div className="h-3.5 w-48 rounded bg-white/[0.07]" />
                <div className="h-3 w-28 rounded bg-white/[0.05]" />
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div ref={menuContainerRef} className="space-y-1">
          {tracks.slice(0, visibleCount).map((track, idx) => {
            const isActive = activeLiveSongId === track.id;
            const isPlayingThis = isActive && isPlaying;
            const isSaved = favoriteIds.includes(track.id);
            const isMenuOpen = openMenuTrackId === track.id;
            const popCount = popCounts[track.id] ?? 0;
            const isPopped = Boolean(poppedSongIds?.has(track.id));
            const playbackBadge = getSongPlaybackBadge(track);

            return (
              <div
                key={track.id}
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
                className={`group relative flex items-center justify-between gap-2.5 sm:gap-3 px-2.5 sm:px-3 py-2 rounded-xl cursor-pointer transition-colors ${
                  isActive ? 'bg-white/[0.08]' : 'hover:bg-white/[0.05]'
                }`}
              >
                {/* Left: Index + 48px Cover + 1-line Truncated Title & Artist */}
                <div className="flex items-center gap-2.5 sm:gap-3 min-w-0 flex-1">
                  <span className="font-data text-[13px] text-zinc-400 tabular-nums w-5 sm:w-6 text-right shrink-0">
                    {idx + 1}
                  </span>

                  <div
                    className="relative w-11 h-11 sm:w-12 sm:h-12 rounded-[10px] overflow-hidden bg-[#12131A] shrink-0"
                    style={{ backgroundImage: playlist.gradientCss }}
                  >
                    {track.cover_url && (
                      <img
                        src={toThumbnailCoverUrl(track.cover_url, 48) || track.cover_url}
                        alt={`${track.title} by ${track.artist}`}
                        width={48}
                        height={48}
                        loading="lazy"
                        decoding="async"
                        referrerPolicy="no-referrer"
                        onError={(e) => {
                          if (track.youtube_id && !e.currentTarget.src.includes('mqdefault.jpg')) {
                            e.currentTarget.src = `https://i.ytimg.com/vi/${track.youtube_id}/mqdefault.jpg`;
                          } else {
                            e.currentTarget.style.display = 'none';
                          }
                        }}
                        className="w-full h-full object-cover"
                      />
                    )}
                    <span
                      className={`absolute inset-0 bg-black/50 flex items-center justify-center transition-opacity ${
                        isPlayingThis
                          ? 'opacity-100'
                          : 'opacity-0 group-hover:opacity-100'
                      }`}
                    >
                      {isPlayingThis ? (
                        <Pause className="w-4 h-4 text-[#EA843D] fill-current" />
                      ) : (
                        <Play className="w-4 h-4 text-white fill-current translate-x-[1px]" />
                      )}
                    </span>
                  </div>

                  <div className="min-w-0 flex-1">
                    <p
                      className={`text-sm sm:text-[15px] font-bold leading-snug truncate ${
                        isActive ? 'text-[#EA843D]' : 'text-white'
                      }`}
                    >
                      {track.title}
                    </p>
                    <div className="flex items-center gap-1.5 mt-0.5 min-w-0">
                      <span
                        className={`font-data text-[9px] font-extrabold uppercase tracking-wider px-1.5 py-0.5 rounded border shrink-0 ${
                          playbackBadge === 'FULL'
                            ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                            : 'bg-[#F5B041]/15 text-[#F5B041] border-[#F5B041]/35'
                        }`}
                      >
                        {playbackBadge === 'FULL' ? 'FULL' : 'PREVIEW - 30S'}
                      </span>
                      <p className="text-xs sm:text-[13px] text-zinc-400 truncate">
                        {track.artist}
                      </p>
                    </div>
                    {playbackBadge === 'PREVIEW' && (
                      <p className="text-[10px] font-medium text-[#F5B041]/90 truncate mt-0.5">
                        Exact full version not found - playing preview
                      </p>
                    )}
                  </div>
                </div>

                {/* Right: Duration + POP + Offline Download + Heart + 3-dot Menu */}
                <div
                  className="flex items-center gap-1.5 sm:gap-2 shrink-0"
                  onClick={(e) => e.stopPropagation()}
                >
                  <span className="hidden sm:inline font-data text-xs text-zinc-400 tabular-nums w-10 text-right">
                    {formatTrackDuration(track.durationSec)}
                  </span>

                  <button
                    type="button"
                    aria-pressed={isPopped}
                    onClick={() =>
                      onPopTrack({
                        trackKey: track.id,
                        roomKey: track.room,
                        roomTitle: playlist.name,
                        title: track.title,
                        artist: track.artist,
                        spotifyUrl: track.spotify_url,
                        youtubeVideoId: track.youtube_id,
                        mp3Url: track.audio_url || track.preview_url,
                        coverImage: track.cover_url,
                        saveToDb: true,
                        liveSong: track,
                      })
                    }
                    aria-label={isPopped ? `Un-POP ${track.title}` : `POP ${track.title}`}
                    className={`inline-flex items-center gap-1 h-8 px-2 rounded-lg text-[11px] font-bold cursor-pointer transition-colors border ${
                      isPopped
                        ? 'bg-[#EA843D] text-[#050507] border-[#EA843D]'
                        : 'bg-white/[0.05] hover:bg-white/[0.09] text-[#EA843D] border-white/10'
                    }`}
                  >
                    <Flame className="w-3 h-3" />
                    <span className="hidden md:inline">POP</span>
                    {popCount > 0 && (
                      <span className="font-data tabular-nums">{popCount}</span>
                    )}
                  </button>

                  <OfflineDownloadButton
                    target={{ kind: 'song', song: track }}
                    compact
                  />

                  <button
                    type="button"
                    onClick={() => onToggleFavorite(track.id)}
                    aria-label={
                      isSaved
                        ? `Remove ${track.title} from favorites`
                        : `Save ${track.title} to favorites`
                    }
                    className={`w-8 h-8 rounded-full inline-flex items-center justify-center cursor-pointer transition-colors ${
                      isSaved
                        ? 'text-[#EA843D]'
                        : 'text-zinc-500 hover:text-white'
                    }`}
                  >
                    <Heart className={`w-4 h-4 ${isSaved ? 'fill-current' : ''}`} />
                  </button>

                  <div className="relative">
                    <button
                      type="button"
                      onClick={() =>
                        setOpenMenuTrackId((prev) =>
                          prev === track.id ? null : track.id
                        )
                      }
                      aria-label={`More actions for ${track.title}`}
                      aria-expanded={isMenuOpen}
                      className="w-8 h-8 rounded-full inline-flex items-center justify-center text-zinc-500 hover:text-white hover:bg-white/[0.08] cursor-pointer transition-colors"
                    >
                      <MoreHorizontal className="w-4 h-4" />
                    </button>

                    {isMenuOpen && (
                      <div className="absolute right-0 top-9 z-30 w-44 rounded-xl bg-[#11131B] shadow-[0_16px_36px_-10px_rgba(0,0,0,0.92)] p-1.5 space-y-0.5">
                        <button
                          type="button"
                          onClick={() => {
                            onPlayNext(track);
                            setOpenMenuTrackId(null);
                          }}
                          className="w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-xs font-medium text-zinc-200 hover:bg-white/[0.08] text-left cursor-pointer"
                        >
                          <ListPlus className="w-3.5 h-3.5 text-[#EA843D]" />
                          <span>Play Next</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            openAddToPlaylist({
                              songTitle: track.title,
                              artist: track.artist,
                              coverUrl: track.cover_url,
                              previewUrl: track.preview_url,
                              fullUrl: track.audio_url,
                            });
                            setOpenMenuTrackId(null);
                          }}
                          className="w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-xs font-medium text-zinc-200 hover:bg-white/[0.08] text-left cursor-pointer"
                        >
                          <ListMusic className="w-3.5 h-3.5 text-[#EA843D]" />
                          <span>Add to Playlist</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            onPopTrack({
                              trackKey: track.id,
                              roomKey: track.room,
                              roomTitle: playlist.name,
                              title: track.title,
                              artist: track.artist,
                              youtubeVideoId: track.youtube_id,
                              coverImage: track.cover_url,
                              saveToDb: true,
                              liveSong: track,
                            });
                            setOpenMenuTrackId(null);
                          }}
                          className="w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-xs font-medium text-zinc-200 hover:bg-white/[0.08] text-left cursor-pointer"
                        >
                          <Flame className="w-3.5 h-3.5 text-[#EA843D]" />
                          <span>POP Track</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            void navigator.clipboard
                              ?.writeText(`${track.title} — ${track.artist}`)
                              .catch(() => {});
                            setCopiedTrackId(track.id);
                            window.setTimeout(() => {
                              setCopiedTrackId((cur) =>
                                cur === track.id ? null : cur
                              );
                            }, 1200);
                            setOpenMenuTrackId(null);
                          }}
                          className="w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-xs font-medium text-zinc-200 hover:bg-white/[0.08] text-left cursor-pointer"
                        >
                          <Check className="w-3.5 h-3.5 text-emerald-400" />
                          <span>
                            {copiedTrackId === track.id
                              ? 'Copied!'
                              : 'Copy Track Info'}
                          </span>
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
          {visibleCount < tracks.length && (
            <div ref={scrollSentinelRef} aria-hidden="true" className="h-4 w-full" />
          )}
        </div>
      )}
    </section>
  );
}
