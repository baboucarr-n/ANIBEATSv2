import { useMemo } from 'react';
import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  Clock,
  Flame,
  Loader2,
  Play,
  RefreshCw,
  Trophy,
} from 'lucide-react';
import { useAnibeatsAuth } from '../../context/AnibeatsAuthContext';
import { useAnibeatsLibrary } from '../../context/AnibeatsLibraryContext';
import { normalizeSongKey } from '../../services/anibeatsBackendApi';
import type { PopDto } from '../../types/anibeatsBackend';
import { AddToPlaylistButton } from './AddToPlaylistButton';

function getRankBadgeClass(rank: number): string {
  if (rank === 1) return 'bg-[#F5B041]/20 border-[#F5B041]/50 text-[#F5B041]';
  if (rank === 2) return 'bg-zinc-200/15 border-zinc-300/35 text-zinc-200';
  if (rank === 3) return 'bg-[#EA843D]/20 border-[#EA843D]/45 text-[#EA843D]';
  return 'bg-white/[0.04] border-white/10 text-zinc-400';
}

export function formatPopRelativeTime(iso: string): string {
  const ts = Date.parse(iso);
  if (!Number.isFinite(ts)) return '';
  const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diffSec < 45) return 'just now';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDay = Math.floor(diffHr / 24);
  if (diffDay < 7) return `${diffDay}d ago`;
  return new Date(ts).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

interface PopsFeedSectionProps {
  variant: 'compact' | 'full';
  onBackToLobby?: () => void;
  hasSelectedSong: boolean;
  nowPlayingTitle: string;
  nowPlayingArtist: string;
  currentPopCount: number;
  onPopNowPlaying: () => void;
  onPlayPop: (pop: PopDto) => void;
  formatRelativeTime?: (iso: string) => string;
}

export function PopsFeedSection({
  variant,
  onBackToLobby,
  hasSelectedSong,
  nowPlayingTitle,
  nowPlayingArtist,
  currentPopCount,
  onPopNowPlaying,
  onPlayPop,
  formatRelativeTime = formatPopRelativeTime,
}: PopsFeedSectionProps) {
  const { isAuthenticated, openLogin, openSignup } = useAnibeatsAuth();
  const {
    pops,
    popsPage,
    popsTotalPages,
    popsTotalElements,
    popsHasNext,
    popsHasPrevious,
    popsLoading,
    popsError,
    poppingSongKey,
    popCooldownSeconds,
    isSongPopped,
    getPopCount,
    refreshPops,
  } = useAnibeatsLibrary();

  const { rankedSongs, rankByKey } = useMemo(() => {
    const grouped = new Map<
      string,
      {
        key: string;
        songTitle: string;
        artist: string;
        observedCount: number;
        latestTs: number;
        samplePop: PopDto;
      }
    >();

    for (const pop of pops) {
      const key = normalizeSongKey(pop.songTitle, pop.artist);
      const ts = Date.parse(pop.createdAt);
      const safeTs = Number.isFinite(ts) ? ts : 0;
      const existing = grouped.get(key);
      if (existing) {
        existing.observedCount += 1;
        if (safeTs > existing.latestTs) {
          existing.latestTs = safeTs;
          existing.samplePop = pop;
        }
      } else {
        grouped.set(key, {
          key,
          songTitle: pop.songTitle,
          artist: pop.artist,
          observedCount: 1,
          latestTs: safeTs,
          samplePop: pop,
        });
      }
    }

    const sorted = Array.from(grouped.values())
      .map((entry) => ({
        ...entry,
        count: Math.max(entry.observedCount, getPopCount(entry.songTitle, entry.artist)),
      }))
      .sort((a, b) => b.count - a.count || b.latestTs - a.latestTs);

    const map = new Map<string, number>();
    sorted.forEach((entry, idx) => {
      map.set(entry.key, idx + 1);
    });

    return { rankedSongs: sorted, rankByKey: map };
  }, [pops, getPopCount]);

  const currentKey =
    nowPlayingTitle.trim() && nowPlayingArtist.trim()
      ? normalizeSongKey(nowPlayingTitle, nowPlayingArtist)
      : '';
  const isPoppingCurrent = Boolean(currentKey && poppingSongKey === currentKey);
  const isPoppedCurrent = Boolean(hasSelectedSong && isSongPopped(nowPlayingTitle, nowPlayingArtist));
  const isCoolingDown = popCooldownSeconds > 0;

  if (variant === 'compact') {
    const visible = pops.slice(0, 8);
    return (
      <div className="space-y-2.5">
        {isCoolingDown && (
          <div
            role="status"
            className="flex items-center justify-between gap-2 rounded-lg border border-[#F5B041]/40 bg-[#F5B041]/10 px-2.5 py-1.5 text-[11px] text-[#F5B041]"
          >
            <span className="truncate">Slow down, try again in a bit</span>
            <span className="font-data font-bold tabular-nums shrink-0">{popCooldownSeconds}s</span>
          </div>
        )}

        {!isAuthenticated ? (
          <div className="rounded-xl border border-white/[0.08] bg-[#060609] px-3.5 py-4 text-center space-y-2.5">
            <Flame className="w-4 h-4 text-[#EA843D] mx-auto" />
            <p className="text-[11px] text-zinc-400 leading-relaxed">
              Log in to see recent POPs and drop your own.
            </p>
            <div className="flex items-center justify-center gap-1.5">
              <button
                type="button"
                onClick={() => openLogin('Log in to view and send POPs.')}
                className="px-2.5 py-1 rounded-lg bg-[#EA843D] text-[#08080A] text-[11px] font-bold cursor-pointer hover:brightness-110 transition-all"
              >
                Login
              </button>
              <button
                type="button"
                onClick={() => openSignup('Create an account to send POPs.')}
                className="px-2.5 py-1 rounded-lg bg-[#0D0E14] border border-white/12 text-zinc-200 hover:text-white text-[11px] font-semibold cursor-pointer transition-colors"
              >
                Sign Up
              </button>
            </div>
          </div>
        ) : popsLoading && pops.length === 0 ? (
          <div className="py-6 flex items-center justify-center gap-2 text-xs text-zinc-400">
            <Loader2 className="w-4 h-4 text-[#EA843D] animate-spin" />
            <span>Loading POPs...</span>
          </div>
        ) : popsError && pops.length === 0 ? (
          <div className="rounded-xl border border-red-500/30 bg-[#060609] px-3 py-3 text-center space-y-2">
            <p className="text-[11px] text-red-200">{popsError}</p>
            <button
              type="button"
              onClick={() => void refreshPops(0)}
              className="text-[11px] font-bold text-[#EA843D] hover:underline cursor-pointer"
            >
              Retry
            </button>
          </div>
        ) : visible.length === 0 ? (
          <div className="rounded-xl border border-white/[0.08] bg-[#060609] px-3 py-5 text-center">
            <p className="text-[11px] text-zinc-400">
              No POPs yet. Hit POP on the song you are playing.
            </p>
          </div>
        ) : (
          <div className="space-y-1.5">
            {visible.map((pop) => {
              const rank = rankByKey.get(normalizeSongKey(pop.songTitle, pop.artist));
              return (
                <button
                  key={pop.id}
                  type="button"
                  onClick={() => onPlayPop(pop)}
                  className="w-full text-left rounded-xl border border-white/[0.07] bg-[#060609] hover:border-[#EA843D]/45 hover:bg-[#100D0B] px-3 py-2 cursor-pointer transition-colors min-w-0"
                >
                  <div className="flex items-center justify-between gap-2 text-[10px]">
                    <span className="inline-flex items-center gap-1.5 font-semibold text-[#EA843D] truncate min-w-0">
                      {rank !== undefined && (
                        <span
                          className={`font-data font-bold tabular-nums px-1.5 py-0.5 rounded border text-[9px] leading-none shrink-0 ${getRankBadgeClass(rank)}`}
                        >
                          #{rank}
                        </span>
                      )}
                      <Flame className="w-3 h-3 fill-current shrink-0" />
                      <span className="truncate">{pop.username}</span>
                    </span>
                    <span className="font-data text-zinc-500 tabular-nums shrink-0">
                      {formatRelativeTime(pop.createdAt)}
                    </span>
                  </div>
                  <p className="text-xs font-semibold text-white truncate mt-0.5">{pop.songTitle}</p>
                  <p className="text-[11px] text-zinc-400 truncate">{pop.artist}</p>
                </button>
              );
            })}
          </div>
        )}
      </div>
    );
  }

  // Full feed view
  return (
    <section className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          {onBackToLobby && (
            <button
              type="button"
              onClick={onBackToLobby}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0A0B0F] border border-white/10 text-xs font-medium text-zinc-300 hover:text-white hover:border-white/25 cursor-pointer transition-colors"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Lobby</span>
            </button>
          )}
          <div className="flex items-center gap-2 min-w-0">
            <Flame className="w-5 h-5 text-[#EA843D] fill-current shrink-0" />
            <h2 className="text-xl sm:text-2xl font-bold tracking-tight text-white truncate">
              Recent POPs
            </h2>
            {isAuthenticated && (
              <span className="font-data text-xs text-zinc-400 tabular-nums px-2 py-0.5 rounded-md bg-white/[0.04] border border-white/10">
                {popsTotalElements}
              </span>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {isAuthenticated && (
            <button
              type="button"
              onClick={() => void refreshPops(popsPage)}
              disabled={popsLoading}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0A0B0F] border border-white/10 text-xs font-medium text-zinc-300 hover:text-white hover:border-[#EA843D]/50 cursor-pointer disabled:opacity-50 transition-colors"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${popsLoading ? 'animate-spin' : ''}`} />
              <span>Refresh</span>
            </button>
          )}
          <button
            type="button"
            onClick={onPopNowPlaying}
            disabled={!hasSelectedSong || isPoppingCurrent || isCoolingDown}
            className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-bold border cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed transition-all ${
              isPoppedCurrent
                ? 'bg-[#EA843D]/20 border-[#EA843D]/60 text-[#EA843D]'
                : 'bg-gradient-to-r from-[#EA843D] to-[#FF6B1A] border-transparent text-[#08080A] hover:brightness-110'
            }`}
          >
            {isPoppingCurrent ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Flame className={`w-3.5 h-3.5 ${isPoppedCurrent ? 'fill-current' : ''}`} />
            )}
            <span className="font-data tabular-nums">
              {isCoolingDown
                ? `Wait ${popCooldownSeconds}s`
                : isAuthenticated
                  ? `POP Now Playing · ${currentPopCount}`
                  : 'POP Now Playing'}
            </span>
          </button>
        </div>
      </div>

      {isCoolingDown && (
        <div
          role="status"
          className="flex items-center justify-between gap-3 rounded-xl border border-[#F5B041]/40 bg-[#F5B041]/10 px-4 py-3 text-xs text-[#F5B041]"
        >
          <span className="inline-flex items-center gap-2 font-medium">
            <Clock className="w-4 h-4 shrink-0" />
            Slow down, try again in a bit
          </span>
          <span className="font-data font-bold tabular-nums shrink-0">{popCooldownSeconds}s</span>
        </div>
      )}

      {!isAuthenticated ? (
        <div className="rounded-2xl border border-white/10 bg-[#0A0B0F] px-6 py-12 text-center space-y-4">
          <div className="w-12 h-12 rounded-2xl bg-[#EA843D]/15 border border-[#EA843D]/35 text-[#EA843D] mx-auto inline-flex items-center justify-center">
            <Flame className="w-6 h-6" />
          </div>
          <div className="space-y-1 max-w-sm mx-auto">
            <h3 className="text-base font-bold text-white">Sign in to view Recent POPs</h3>
            <p className="text-xs text-zinc-400">
              See what tracks listeners are popping right now and add yours to the feed.
            </p>
          </div>
          <div className="flex items-center justify-center gap-2.5">
            <button
              type="button"
              onClick={() => openLogin('Log in to see the POPs feed.')}
              className="px-4 py-2 rounded-xl bg-gradient-to-r from-[#EA843D] to-[#FF6B1A] text-[#08080A] text-xs font-bold cursor-pointer hover:brightness-110 transition-all"
            >
              Login
            </button>
            <button
              type="button"
              onClick={() => openSignup('Create an account to join the POPs feed.')}
              className="px-4 py-2 rounded-xl bg-[#0D0E14] border border-white/12 text-white text-xs font-semibold cursor-pointer hover:border-white/30 transition-colors"
            >
              Sign Up
            </button>
          </div>
        </div>
      ) : popsLoading && pops.length === 0 ? (
        <div className="rounded-2xl border border-white/10 bg-[#0A0B0F] px-6 py-14 flex flex-col items-center justify-center gap-3 text-zinc-400">
          <Loader2 className="w-6 h-6 text-[#EA843D] animate-spin" />
          <p className="text-xs font-medium">Loading recent POPs...</p>
        </div>
      ) : popsError && pops.length === 0 ? (
        <div className="rounded-2xl border border-red-500/30 bg-[#0A0B0F] px-6 py-10 text-center space-y-3">
          <p className="text-sm font-semibold text-red-200">{popsError}</p>
          <button
            type="button"
            onClick={() => void refreshPops(popsPage)}
            className="px-4 py-2 rounded-xl bg-[#EA843D]/15 border border-[#EA843D]/40 text-[#EA843D] hover:bg-[#EA843D] hover:text-[#08080A] text-xs font-bold cursor-pointer transition-colors"
          >
            Try Again
          </button>
        </div>
      ) : pops.length === 0 ? (
        <div className="rounded-2xl border border-white/10 bg-[#0A0B0F] px-6 py-12 text-center space-y-3">
          <div className="w-12 h-12 rounded-2xl bg-white/[0.04] border border-white/10 text-zinc-400 mx-auto inline-flex items-center justify-center">
            <Flame className="w-5 h-5" />
          </div>
          <div className="space-y-1 max-w-sm mx-auto">
            <h3 className="text-base font-bold text-white">No POPs yet</h3>
            <p className="text-xs text-zinc-400">
              Start a track and hit POP to share what you are listening to.
            </p>
          </div>
        </div>
      ) : (
        <div className="space-y-3">
          {popsError && (
            <div className="flex items-center justify-between gap-3 rounded-xl border border-red-500/35 bg-red-500/10 px-4 py-2.5 text-xs text-red-200">
              <span>{popsError}</span>
              <button
                type="button"
                onClick={() => void refreshPops(popsPage)}
                className="font-bold underline cursor-pointer shrink-0"
              >
                Retry
              </button>
            </div>
          )}

          {rankedSongs.length > 0 && (
            <div className="rounded-2xl border border-white/10 bg-[#0A0B0F] overflow-hidden">
              <div className="flex items-center justify-between gap-2 px-4 py-3 border-b border-white/[0.06] bg-[#070709]">
                <div className="flex items-center gap-2 min-w-0">
                  <Trophy className="w-4 h-4 text-[#EA843D] shrink-0" />
                  <h3 className="text-sm font-bold text-white tracking-tight truncate">
                    POP Ranking
                  </h3>
                </div>
                <span className="font-data text-[11px] text-zinc-400 tabular-nums shrink-0">
                  Top {Math.min(10, rankedSongs.length)}
                </span>
              </div>
              <div className="divide-y divide-white/[0.06]">
                {rankedSongs.slice(0, 10).map((entry, idx) => {
                  const rank = idx + 1;
                  return (
                    <div
                      key={entry.key}
                      className="flex items-center justify-between gap-3 px-4 py-2.5 hover:bg-white/[0.03] transition-colors"
                    >
                      <div className="flex items-center gap-3 min-w-0 flex-1">
                        <span
                          className={`w-8 h-8 rounded-lg border font-data text-xs font-bold tabular-nums inline-flex items-center justify-center shrink-0 ${getRankBadgeClass(rank)}`}
                        >
                          #{rank}
                        </span>
                        <div className="min-w-0 flex-1">
                          <p className="text-sm font-semibold text-white truncate">
                            {entry.songTitle}
                          </p>
                          <p className="text-xs text-zinc-400 truncate mt-0.5">{entry.artist}</p>
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <span className="inline-flex items-center gap-1 font-data text-[11px] font-bold tabular-nums text-[#EA843D] px-2 py-1 rounded-md bg-[#EA843D]/10 border border-[#EA843D]/25">
                          <Flame className="w-3 h-3 fill-current" />
                          {entry.count} {entry.count === 1 ? 'POP' : 'POPs'}
                        </span>
                        <AddToPlaylistButton
                          song={{ songTitle: entry.songTitle, artist: entry.artist }}
                          size="sm"
                        />
                        <button
                          type="button"
                          onClick={() => onPlayPop(entry.samplePop)}
                          aria-label={`Play ${entry.songTitle} by ${entry.artist}`}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#0D0E14] border border-white/10 text-[11px] font-semibold text-zinc-200 hover:border-[#EA843D]/60 hover:text-white cursor-pointer transition-colors"
                        >
                          <Play className="w-3 h-3 fill-current" />
                          <span className="hidden sm:inline">Play</span>
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          <div className="rounded-2xl border border-white/10 bg-[#0A0B0F] divide-y divide-white/[0.06] overflow-hidden">
            {pops.map((pop) => {
              const rank = rankByKey.get(normalizeSongKey(pop.songTitle, pop.artist));
              return (
                <div
                  key={pop.id}
                  className="flex items-center justify-between gap-3 px-4 py-3 hover:bg-white/[0.03] transition-colors"
                >
                  <div className="flex items-center gap-3 min-w-0 flex-1">
                    <div className="w-9 h-9 rounded-xl bg-[#EA843D]/15 border border-[#EA843D]/30 text-[#EA843D] inline-flex items-center justify-center shrink-0">
                      <Flame className="w-4 h-4 fill-current" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2 min-w-0">
                        <p className="text-sm font-semibold text-white truncate">{pop.songTitle}</p>
                        {rank !== undefined && (
                          <span
                            className={`font-data text-[10px] font-bold tabular-nums px-1.5 py-0.5 rounded border leading-none shrink-0 ${getRankBadgeClass(rank)}`}
                          >
                            #{rank}
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-zinc-400 truncate mt-0.5">
                        {pop.artist} ·{' '}
                        <span className="text-[#EA843D] font-medium">{pop.username}</span>
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <span className="font-data text-[11px] text-zinc-500 tabular-nums hidden sm:inline">
                      {formatRelativeTime(pop.createdAt)}
                    </span>
                    <AddToPlaylistButton
                      song={{ songTitle: pop.songTitle, artist: pop.artist }}
                      size="sm"
                    />
                    <button
                      type="button"
                      onClick={() => onPlayPop(pop)}
                      aria-label={`Play ${pop.songTitle} by ${pop.artist}`}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#0D0E14] border border-white/10 text-[11px] font-semibold text-zinc-200 hover:border-[#EA843D]/60 hover:text-white cursor-pointer transition-colors"
                    >
                      <Play className="w-3 h-3 fill-current" />
                      <span className="hidden sm:inline">Play</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          {(popsTotalPages > 1 || popsHasPrevious || popsHasNext) && (
            <div className="flex items-center justify-between gap-3 pt-1">
              <button
                type="button"
                onClick={() => void refreshPops(Math.max(0, popsPage - 1))}
                disabled={!popsHasPrevious || popsLoading}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#0A0B0F] border border-white/10 text-xs font-semibold text-zinc-200 hover:border-[#EA843D]/50 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
                <span>Previous</span>
              </button>
              <span className="font-data text-xs text-zinc-400 tabular-nums">
                Page {popsPage + 1} of {Math.max(1, popsTotalPages)}
              </span>
              <button
                type="button"
                onClick={() => void refreshPops(popsPage + 1)}
                disabled={!popsHasNext || popsLoading}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#0A0B0F] border border-white/10 text-xs font-semibold text-zinc-200 hover:border-[#EA843D]/50 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
              >
                <span>Next</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
