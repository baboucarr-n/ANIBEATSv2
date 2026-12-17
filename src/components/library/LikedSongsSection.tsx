import { ArrowLeft, Heart, Loader2, Music2, Pause, Play, RefreshCw } from 'lucide-react';
import { useAnibeatsAuth } from '../../context/AnibeatsAuthContext';
import { useAnibeatsLibrary } from '../../context/AnibeatsLibraryContext';
import { normalizeSongKey, toSafeHttpUrl } from '../../services/anibeatsBackendApi';
import type { SongMetadataInput } from '../../types/anibeatsBackend';
import { AddToPlaylistButton } from './AddToPlaylistButton';

interface LikedSongsSectionProps {
  onBackToLobby: () => void;
  activeTitle: string;
  activeArtist: string;
  isPlaying: boolean;
  onPlaySong: (song: SongMetadataInput, queue?: SongMetadataInput[]) => void;
  onTogglePlayPause: () => void;
  fallbackCover: string;
  onNotify?: (message: string, kind: 'pop' | 'unpop') => void;
}

function formatSavedDate(iso: string): string {
  const ts = Date.parse(iso);
  if (!Number.isFinite(ts)) return '';
  return new Date(ts).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

export function LikedSongsSection({
  onBackToLobby,
  activeTitle,
  activeArtist,
  isPlaying,
  onPlaySong,
  onTogglePlayPause,
  fallbackCover,
  onNotify,
}: LikedSongsSectionProps) {
  const { isAuthenticated, openLogin, openSignup } = useAnibeatsAuth();
  const {
    likedSongs,
    likedTotalElements,
    likedHasMore,
    likedLoading,
    likedLoadingMore,
    likedError,
    refreshLikedSongs,
    loadMoreLikedSongs,
    unlikeSongById,
  } = useAnibeatsLibrary();

  const activeKey =
    activeTitle.trim() && activeArtist.trim() ? normalizeSongKey(activeTitle, activeArtist) : '';

  const queuePayload: SongMetadataInput[] = likedSongs.map((item) => ({
    songTitle: item.songTitle,
    artist: item.artist,
    coverUrl: item.coverUrl,
    previewUrl: item.previewUrl,
    fullUrl: item.fullUrl,
  }));

  const handleUnlike = async (id: string) => {
    const res = await unlikeSongById(id);
    if (!res.ok && res.reason === 'error' && res.message) {
      onNotify?.(res.message, 'unpop');
    }
  };

  return (
    <section className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onBackToLobby}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0A0B0F] border border-white/10 text-xs font-medium text-zinc-300 hover:text-white hover:border-white/25 cursor-pointer transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Lobby</span>
          </button>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <Heart className="w-5 h-5 text-[#EA843D] fill-current shrink-0" />
              <h2 className="text-xl sm:text-2xl font-bold tracking-tight text-white truncate">
                Liked Songs
              </h2>
              {isAuthenticated && (
                <span className="font-data text-xs text-zinc-400 tabular-nums px-2 py-0.5 rounded-md bg-white/[0.04] border border-white/10">
                  {likedTotalElements}
                </span>
              )}
            </div>
          </div>
        </div>

        {isAuthenticated && (
          <button
            type="button"
            onClick={() => void refreshLikedSongs()}
            disabled={likedLoading}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0A0B0F] border border-white/10 text-xs font-medium text-zinc-300 hover:text-white hover:border-[#EA843D]/50 cursor-pointer disabled:opacity-50 transition-colors"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${likedLoading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
        )}
      </div>

      {!isAuthenticated ? (
        <div className="rounded-2xl border border-white/10 bg-[#0A0B0F] px-6 py-12 text-center space-y-4">
          <div className="w-12 h-12 rounded-2xl bg-[#EA843D]/15 border border-[#EA843D]/35 text-[#EA843D] mx-auto inline-flex items-center justify-center">
            <Heart className="w-6 h-6" />
          </div>
          <div className="space-y-1 max-w-sm mx-auto">
            <h3 className="text-base font-bold text-white">Sign in to view Liked Songs</h3>
            <p className="text-xs text-zinc-400">
              Log in to your ANIBEATS account to save favorite tracks and play them anytime.
            </p>
          </div>
          <div className="flex items-center justify-center gap-2.5">
            <button
              type="button"
              onClick={() => openLogin('Log in to view your liked songs.')}
              className="px-4 py-2 rounded-xl bg-gradient-to-r from-[#EA843D] to-[#FF6B1A] text-[#08080A] text-xs font-bold cursor-pointer hover:brightness-110 transition-all"
            >
              Login
            </button>
            <button
              type="button"
              onClick={() => openSignup('Create an account to save liked songs.')}
              className="px-4 py-2 rounded-xl bg-[#0D0E14] border border-white/12 text-white text-xs font-semibold cursor-pointer hover:border-white/30 transition-colors"
            >
              Sign Up
            </button>
          </div>
        </div>
      ) : likedLoading && likedSongs.length === 0 ? (
        <div className="rounded-2xl border border-white/10 bg-[#0A0B0F] px-6 py-14 flex flex-col items-center justify-center gap-3 text-zinc-400">
          <Loader2 className="w-6 h-6 text-[#EA843D] animate-spin" />
          <p className="text-xs font-medium">Loading your liked songs...</p>
        </div>
      ) : likedError && likedSongs.length === 0 ? (
        <div className="rounded-2xl border border-red-500/30 bg-[#0A0B0F] px-6 py-10 text-center space-y-3">
          <p className="text-sm font-semibold text-red-200">{likedError}</p>
          <button
            type="button"
            onClick={() => void refreshLikedSongs()}
            className="px-4 py-2 rounded-xl bg-[#EA843D]/15 border border-[#EA843D]/40 text-[#EA843D] hover:bg-[#EA843D] hover:text-[#08080A] text-xs font-bold cursor-pointer transition-colors"
          >
            Try Again
          </button>
        </div>
      ) : likedSongs.length === 0 ? (
        <div className="rounded-2xl border border-white/10 bg-[#0A0B0F] px-6 py-12 text-center space-y-4">
          <div className="w-12 h-12 rounded-2xl bg-white/[0.04] border border-white/10 text-zinc-400 mx-auto inline-flex items-center justify-center">
            <Music2 className="w-5 h-5" />
          </div>
          <div className="space-y-1 max-w-sm mx-auto">
            <h3 className="text-base font-bold text-white">No liked songs yet</h3>
            <p className="text-xs text-zinc-400">
              Tap the heart icon on any song card or in the player bar to save it here.
            </p>
          </div>
          <button
            type="button"
            onClick={onBackToLobby}
            className="px-4 py-2 rounded-xl bg-[#0D0E14] border border-white/12 text-white text-xs font-semibold hover:border-[#EA843D]/60 cursor-pointer transition-colors"
          >
            Explore BEATS Lobby
          </button>
        </div>
      ) : (
        <div className="space-y-3">
          {likedError && (
            <div className="flex items-center justify-between gap-3 rounded-xl border border-red-500/35 bg-red-500/10 px-4 py-2.5 text-xs text-red-200">
              <span>{likedError}</span>
              <button
                type="button"
                onClick={() => void refreshLikedSongs()}
                className="font-bold underline cursor-pointer shrink-0"
              >
                Retry
              </button>
            </div>
          )}

          <div className="rounded-2xl border border-white/10 bg-[#0A0B0F] divide-y divide-white/[0.06] overflow-hidden">
            {likedSongs.map((song, idx) => {
              const rowKey = normalizeSongKey(song.songTitle, song.artist);
              const isCurrent = Boolean(activeKey && rowKey === activeKey);
              const isRowPlaying = isCurrent && isPlaying;
              const safeCover = toSafeHttpUrl(song.coverUrl) || fallbackCover;
              const savedDate = formatSavedDate(song.createdAt);

              return (
                <div
                  key={song.id}
                  className={`flex items-center gap-3 px-4 py-3 transition-colors ${
                    isCurrent ? 'bg-[#16110D]' : 'hover:bg-white/[0.03]'
                  }`}
                >
                  <span className="hidden sm:inline-block w-6 text-right font-data text-[11px] text-zinc-500 tabular-nums shrink-0">
                    {String(idx + 1).padStart(2, '0')}
                  </span>

                  <button
                    type="button"
                    onClick={() => {
                      if (isCurrent) {
                        onTogglePlayPause();
                      } else {
                        onPlaySong(queuePayload[idx], queuePayload);
                      }
                    }}
                    aria-label={isRowPlaying ? `Pause ${song.songTitle}` : `Play ${song.songTitle}`}
                    className="relative w-11 h-11 rounded-lg overflow-hidden bg-[#121218] border border-white/10 shrink-0 cursor-pointer group flex items-center justify-center"
                  >
                    {safeCover ? (
                      <img
                        src={safeCover}
                        alt={`${song.songTitle} cover`}
                        referrerPolicy="no-referrer"
                        onError={(e) => {
                          if (fallbackCover && e.currentTarget.src !== fallbackCover) {
                            e.currentTarget.src = fallbackCover;
                          } else {
                            e.currentTarget.style.display = 'none';
                          }
                        }}
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <Music2 className="w-4 h-4 text-zinc-500" />
                    )}
                    <span
                      className={`absolute inset-0 bg-black/55 inline-flex items-center justify-center transition-opacity ${
                        isRowPlaying ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'
                      }`}
                    >
                      {isRowPlaying ? (
                        <Pause className="w-4 h-4 text-[#EA843D] fill-current" />
                      ) : (
                        <Play className="w-4 h-4 text-white fill-current translate-x-[1px]" />
                      )}
                    </span>
                  </button>

                  <div className="min-w-0 flex-1">
                    <p
                      className={`text-sm font-semibold truncate ${
                        isCurrent ? 'text-[#EA843D]' : 'text-white'
                      }`}
                    >
                      {song.songTitle}
                    </p>
                    <p className="text-xs text-zinc-400 truncate mt-0.5">{song.artist}</p>
                  </div>

                  {savedDate && (
                    <span className="hidden md:inline font-data text-[11px] text-zinc-500 tabular-nums shrink-0 mr-1">
                      {savedDate}
                    </span>
                  )}

                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        if (isCurrent) {
                          onTogglePlayPause();
                        } else {
                          onPlaySong(queuePayload[idx], queuePayload);
                        }
                      }}
                      className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-semibold border cursor-pointer transition-colors ${
                        isRowPlaying
                          ? 'bg-[#EA843D] border-[#EA843D] text-[#08080A]'
                          : 'bg-[#0D0E14] border-white/10 text-zinc-200 hover:border-[#EA843D]/60 hover:text-white'
                      }`}
                    >
                      {isRowPlaying ? (
                        <>
                          <Pause className="w-3 h-3 fill-current" />
                          <span className="hidden sm:inline">Pause</span>
                        </>
                      ) : (
                        <>
                          <Play className="w-3 h-3 fill-current" />
                          <span className="hidden sm:inline">Play</span>
                        </>
                      )}
                    </button>

                    <AddToPlaylistButton song={queuePayload[idx]} size="sm" />

                    <button
                      type="button"
                      onClick={() => void handleUnlike(song.id)}
                      aria-label={`Remove ${song.songTitle} from liked songs`}
                      title="Unlike"
                      className="w-8 h-8 rounded-lg inline-flex items-center justify-center text-[#EA843D] hover:bg-white/[0.06] cursor-pointer transition-colors"
                    >
                      <Heart className="w-4 h-4 fill-current" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          {likedHasMore && (
            <div className="flex justify-center pt-1">
              <button
                type="button"
                onClick={() => void loadMoreLikedSongs()}
                disabled={likedLoadingMore}
                className="inline-flex items-center gap-2 px-5 py-2 rounded-xl bg-[#0A0B0F] border border-white/12 text-xs font-semibold text-zinc-200 hover:text-white hover:border-[#EA843D]/60 cursor-pointer disabled:opacity-50 transition-colors"
              >
                {likedLoadingMore && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>{likedLoadingMore ? 'Loading more...' : 'Load more'}</span>
              </button>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
