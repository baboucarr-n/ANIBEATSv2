import { useRef, useState, type FormEvent } from 'react';
import {
  ArrowLeft,
  ChevronRight,
  ListMusic,
  Loader2,
  Music2,
  Pause,
  Play,
  Plus,
  RefreshCw,
  Trash2,
} from 'lucide-react';
import { useAnibeatsAuth } from '../../context/AnibeatsAuthContext';
import { useAnibeatsLibrary } from '../../context/AnibeatsLibraryContext';
import { normalizeSongKey, toSafeHttpUrl } from '../../services/anibeatsBackendApi';
import type { SongMetadataInput } from '../../types/anibeatsBackend';

interface MyPlaylistsSectionProps {
  onBackToLobby: () => void;
  currentSong: SongMetadataInput | null;
  activeTitle: string;
  activeArtist: string;
  isPlaying: boolean;
  onPlaySong: (song: SongMetadataInput, queue?: SongMetadataInput[]) => void;
  onTogglePlayPause: () => void;
  fallbackCover: string;
  onNotify?: (message: string, kind: 'pop' | 'unpop') => void;
}

function formatDateLabel(iso: string): string {
  const ts = Date.parse(iso);
  if (!Number.isFinite(ts)) return '';
  return new Date(ts).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

export function MyPlaylistsSection({
  onBackToLobby,
  currentSong,
  activeTitle,
  activeArtist,
  isPlaying,
  onPlaySong,
  onTogglePlayPause,
  fallbackCover,
  onNotify,
}: MyPlaylistsSectionProps) {
  const { isAuthenticated, openLogin, openSignup } = useAnibeatsAuth();
  const {
    playlists,
    playlistsLoading,
    playlistsError,
    activePlaylist,
    activePlaylistLoading,
    activePlaylistError,
    refreshPlaylists,
    createPlaylist,
    openPlaylist,
    closePlaylist,
    addSongToPlaylist,
    removeSongFromPlaylist,
    deletePlaylist,
  } = useAnibeatsLibrary();

  const [createOpen, setCreateOpen] = useState(false);
  const [newName, setNewName] = useState('');
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);

  const [addingCurrent, setAddingCurrent] = useState(false);
  const [removingSongId, setRemovingSongId] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const lastOpenedIdRef = useRef<string | null>(null);

  const activeKey =
    activeTitle.trim() && activeArtist.trim() ? normalizeSongKey(activeTitle, activeArtist) : '';

  const hasCurrentSong = Boolean(
    currentSong && currentSong.songTitle.trim() && currentSong.artist.trim()
  );

  const handleOpenPlaylist = (id: string) => {
    lastOpenedIdRef.current = id;
    setConfirmDelete(false);
    setActionError(null);
    void openPlaylist(id);
  };

  const handleCloseDetail = () => {
    setConfirmDelete(false);
    setActionError(null);
    closePlaylist();
  };

  const handleCreateSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (creating) return;
    const trimmed = newName.trim();
    if (!trimmed) {
      setCreateError('Enter a playlist name.');
      return;
    }
    if (trimmed.length > 120) {
      setCreateError('Playlist name must be 120 characters or fewer.');
      return;
    }
    setCreateError(null);
    setCreating(true);
    try {
      const res = await createPlaylist(trimmed);
      if (res.ok) {
        setNewName('');
        setCreateOpen(false);
        onNotify?.(`Created "${res.playlist.name}"`, 'pop');
      } else {
        setCreateError(res.message);
      }
    } finally {
      setCreating(false);
    }
  };

  const handleAddCurrentSong = async () => {
    if (!activePlaylist || !currentSong || !hasCurrentSong || addingCurrent) return;
    setActionError(null);
    setAddingCurrent(true);
    try {
      const res = await addSongToPlaylist(activePlaylist.id, currentSong);
      if (res.ok) {
        onNotify?.(`Added "${currentSong.songTitle}" to ${activePlaylist.name}`, 'pop');
      } else {
        setActionError(res.message);
      }
    } finally {
      setAddingCurrent(false);
    }
  };

  const handleRemoveSong = async (songId: string) => {
    if (!activePlaylist || removingSongId) return;
    setActionError(null);
    setRemovingSongId(songId);
    try {
      const res = await removeSongFromPlaylist(activePlaylist.id, songId);
      if (!res.ok) {
        setActionError(res.message);
      }
    } finally {
      setRemovingSongId(null);
    }
  };

  const handleConfirmDelete = async () => {
    if (!activePlaylist || deleting) return;
    setActionError(null);
    setDeleting(true);
    const deletedName = activePlaylist.name;
    try {
      const res = await deletePlaylist(activePlaylist.id);
      if (res.ok) {
        setConfirmDelete(false);
        onNotify?.(`Deleted "${deletedName}"`, 'unpop');
      } else {
        setActionError(res.message);
      }
    } finally {
      setDeleting(false);
    }
  };

  if (!isAuthenticated) {
    return (
      <section className="space-y-5">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onBackToLobby}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0A0B0F] border border-white/10 text-xs font-medium text-zinc-300 hover:text-white hover:border-white/25 cursor-pointer transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Lobby</span>
          </button>
          <div className="flex items-center gap-2">
            <ListMusic className="w-5 h-5 text-[#EA843D]" />
            <h2 className="text-xl sm:text-2xl font-bold tracking-tight text-white">My Playlists</h2>
          </div>
        </div>

        <div className="rounded-2xl border border-white/10 bg-[#0A0B0F] px-6 py-12 text-center space-y-4">
          <div className="w-12 h-12 rounded-2xl bg-[#EA843D]/15 border border-[#EA843D]/35 text-[#EA843D] mx-auto inline-flex items-center justify-center">
            <ListMusic className="w-6 h-6" />
          </div>
          <div className="space-y-1 max-w-sm mx-auto">
            <h3 className="text-base font-bold text-white">Sign in to manage playlists</h3>
            <p className="text-xs text-zinc-400">
              Create custom playlists and add the songs you are playing with one click.
            </p>
          </div>
          <div className="flex items-center justify-center gap-2.5">
            <button
              type="button"
              onClick={() => openLogin('Log in to access your playlists.')}
              className="px-4 py-2 rounded-xl bg-gradient-to-r from-[#EA843D] to-[#FF6B1A] text-[#08080A] text-xs font-bold cursor-pointer hover:brightness-110 transition-all"
            >
              Login
            </button>
            <button
              type="button"
              onClick={() => openSignup('Create an account to build playlists.')}
              className="px-4 py-2 rounded-xl bg-[#0D0E14] border border-white/12 text-white text-xs font-semibold cursor-pointer hover:border-white/30 transition-colors"
            >
              Sign Up
            </button>
          </div>
        </div>
      </section>
    );
  }

  // Detail view
  if (activePlaylist || activePlaylistLoading || activePlaylistError) {
    const queuePayload: SongMetadataInput[] = activePlaylist
      ? activePlaylist.songs.map((song) => ({
          songTitle: song.songTitle,
          artist: song.artist,
          coverUrl: song.coverUrl,
        }))
      : [];

    return (
      <section className="space-y-5">
        <div className="flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={handleCloseDetail}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0A0B0F] border border-white/10 text-xs font-medium text-zinc-300 hover:text-white hover:border-white/25 cursor-pointer transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to My Playlists</span>
          </button>

          {activePlaylist && (
            <button
              type="button"
              onClick={() => handleOpenPlaylist(activePlaylist.id)}
              disabled={activePlaylistLoading}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0A0B0F] border border-white/10 text-xs font-medium text-zinc-300 hover:text-white hover:border-[#EA843D]/50 cursor-pointer disabled:opacity-50 transition-colors"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${activePlaylistLoading ? 'animate-spin' : ''}`} />
              <span>Refresh</span>
            </button>
          )}
        </div>

        {activePlaylistLoading && !activePlaylist ? (
          <div className="rounded-2xl border border-white/10 bg-[#0A0B0F] px-6 py-14 flex flex-col items-center justify-center gap-3 text-zinc-400">
            <Loader2 className="w-6 h-6 text-[#EA843D] animate-spin" />
            <p className="text-xs font-medium">Loading playlist...</p>
          </div>
        ) : activePlaylistError && !activePlaylist ? (
          <div className="rounded-2xl border border-red-500/30 bg-[#0A0B0F] px-6 py-10 text-center space-y-3">
            <p className="text-sm font-semibold text-red-200">{activePlaylistError}</p>
            <div className="flex items-center justify-center gap-2">
              {lastOpenedIdRef.current && (
                <button
                  type="button"
                  onClick={() => {
                    if (lastOpenedIdRef.current) handleOpenPlaylist(lastOpenedIdRef.current);
                  }}
                  className="px-4 py-2 rounded-xl bg-[#EA843D]/15 border border-[#EA843D]/40 text-[#EA843D] hover:bg-[#EA843D] hover:text-[#08080A] text-xs font-bold cursor-pointer transition-colors"
                >
                  Try Again
                </button>
              )}
              <button
                type="button"
                onClick={handleCloseDetail}
                className="px-4 py-2 rounded-xl bg-[#0D0E14] border border-white/12 text-white text-xs font-semibold cursor-pointer hover:border-white/30 transition-colors"
              >
                All Playlists
              </button>
            </div>
          </div>
        ) : activePlaylist ? (
          <>
            <div className="rounded-2xl border border-white/10 bg-[#0A0B0F] p-5 space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div className="min-w-0 space-y-1">
                  <p className="font-data text-[10px] font-bold uppercase tracking-[0.16em] text-[#EA843D]">
                    Playlist
                  </p>
                  <h2 className="text-xl sm:text-2xl font-bold tracking-tight text-white break-words">
                    {activePlaylist.name}
                  </h2>
                  <p className="font-data text-xs text-zinc-400 tabular-nums">
                    {activePlaylist.songs.length}{' '}
                    {activePlaylist.songs.length === 1 ? 'song' : 'songs'}
                    {formatDateLabel(activePlaylist.updatedAt)
                      ? ` · Updated ${formatDateLabel(activePlaylist.updatedAt)}`
                      : ''}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void handleAddCurrentSong()}
                    disabled={!hasCurrentSong || addingCurrent}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-gradient-to-r from-[#EA843D] to-[#FF6B1A] text-[#08080A] text-xs font-bold cursor-pointer hover:brightness-110 disabled:opacity-45 disabled:cursor-not-allowed transition-all max-w-[260px]"
                  >
                    {addingCurrent ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
                    ) : (
                      <Plus className="w-3.5 h-3.5 shrink-0" />
                    )}
                    <span className="truncate">
                      {addingCurrent
                        ? 'Adding...'
                        : hasCurrentSong && currentSong
                          ? `Add "${currentSong.songTitle}"`
                          : 'Add current song'}
                    </span>
                  </button>

                  {!confirmDelete && (
                    <button
                      type="button"
                      onClick={() => setConfirmDelete(true)}
                      disabled={deleting}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#0D0E14] border border-red-500/30 text-red-300 hover:bg-red-500/15 hover:border-red-400/50 text-xs font-semibold cursor-pointer disabled:opacity-50 transition-colors"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Delete playlist</span>
                    </button>
                  )}
                </div>
              </div>

              {!hasCurrentSong && (
                <p className="text-[11px] text-zinc-500">
                  Play any song to enable adding it to this playlist.
                </p>
              )}

              {confirmDelete && (
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-red-500/40 bg-red-500/10 px-4 py-3">
                  <p className="text-xs text-red-100">
                    Delete <span className="font-semibold text-white">{activePlaylist.name}</span> and remove all of its tracks?
                  </p>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => void handleConfirmDelete()}
                      disabled={deleting}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-red-500 hover:bg-red-400 text-white text-xs font-bold cursor-pointer disabled:opacity-50 transition-colors"
                    >
                      {deleting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                      <span>{deleting ? 'Deleting...' : 'Confirm Delete'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDelete(false)}
                      disabled={deleting}
                      className="px-3 py-1.5 rounded-lg bg-[#0D0E14] border border-white/12 text-zinc-200 hover:text-white text-xs font-semibold cursor-pointer disabled:opacity-50 transition-colors"
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              )}

              {actionError && (
                <div
                  role="alert"
                  className="rounded-xl border border-red-500/35 bg-red-500/10 px-3.5 py-2.5 text-xs text-red-200"
                >
                  {actionError}
                </div>
              )}
            </div>

            {activePlaylist.songs.length === 0 ? (
              <div className="rounded-2xl border border-white/10 bg-[#0A0B0F] px-6 py-12 text-center space-y-2">
                <Music2 className="w-6 h-6 text-zinc-500 mx-auto" />
                <h3 className="text-sm font-bold text-white">No songs in this playlist yet</h3>
                <p className="text-xs text-zinc-400">
                  Play any song and tap <span className="text-zinc-200 font-medium">Add current song</span> above.
                </p>
              </div>
            ) : (
              <div className="rounded-2xl border border-white/10 bg-[#0A0B0F] divide-y divide-white/[0.06] overflow-hidden">
                {activePlaylist.songs.map((song, idx) => {
                  const rowKey = normalizeSongKey(song.songTitle, song.artist);
                  const isCurrent = Boolean(activeKey && rowKey === activeKey);
                  const isRowPlaying = isCurrent && isPlaying;
                  const safeCover = toSafeHttpUrl(song.coverUrl) || fallbackCover;
                  const isRemoving = removingSongId === song.id;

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
                        className="relative w-10 h-10 rounded-lg overflow-hidden bg-[#121218] border border-white/10 shrink-0 cursor-pointer group flex items-center justify-center"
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
                            <Pause className="w-3.5 h-3.5 text-[#EA843D] fill-current" />
                          ) : (
                            <Play className="w-3.5 h-3.5 text-white fill-current translate-x-[1px]" />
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
                              : 'bg-[#0D0E14] border-white/10 text-zinc-200 hover:border-[#EA843D]/60'
                          }`}
                        >
                          {isRowPlaying ? (
                            <Pause className="w-3 h-3 fill-current" />
                          ) : (
                            <Play className="w-3 h-3 fill-current" />
                          )}
                          <span className="hidden sm:inline">{isRowPlaying ? 'Pause' : 'Play'}</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => void handleRemoveSong(song.id)}
                          disabled={isRemoving}
                          aria-label={`Remove ${song.songTitle} from playlist`}
                          title="Remove song"
                          className="w-8 h-8 rounded-lg inline-flex items-center justify-center text-zinc-400 hover:text-red-300 hover:bg-red-500/10 cursor-pointer disabled:opacity-40 transition-colors"
                        >
                          {isRemoving ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <Trash2 className="w-3.5 h-3.5" />
                          )}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </>
        ) : null}
      </section>
    );
  }

  // Playlists list view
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
          <div className="flex items-center gap-2 min-w-0">
            <ListMusic className="w-5 h-5 text-[#EA843D] shrink-0" />
            <h2 className="text-xl sm:text-2xl font-bold tracking-tight text-white truncate">
              My Playlists
            </h2>
            <span className="font-data text-xs text-zinc-400 tabular-nums px-2 py-0.5 rounded-md bg-white/[0.04] border border-white/10">
              {playlists.length}
            </span>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void refreshPlaylists()}
            disabled={playlistsLoading}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0A0B0F] border border-white/10 text-xs font-medium text-zinc-300 hover:text-white hover:border-[#EA843D]/50 cursor-pointer disabled:opacity-50 transition-colors"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${playlistsLoading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setCreateOpen((prev) => !prev);
              setCreateError(null);
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-gradient-to-r from-[#EA843D] to-[#FF6B1A] text-[#08080A] text-xs font-bold cursor-pointer hover:brightness-110 transition-all"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Create Playlist</span>
          </button>
        </div>
      </div>

      {createOpen && (
        <form
          onSubmit={handleCreateSubmit}
          className="rounded-2xl border border-[#EA843D]/35 bg-[#0A0B0F] p-4 space-y-3"
        >
          <label
            htmlFor="anibeats-new-playlist-name"
            className="block font-data text-[11px] font-semibold uppercase tracking-[0.12em] text-zinc-300"
          >
            New Playlist Name
          </label>
          <div className="flex flex-col sm:flex-row gap-2">
            <input
              id="anibeats-new-playlist-name"
              type="text"
              value={newName}
              maxLength={120}
              disabled={creating}
              onChange={(e) => {
                setNewName(e.target.value);
                if (createError) setCreateError(null);
              }}
              placeholder="e.g. Late Night Anime Chill"
              className="flex-1 rounded-xl bg-[#0D0E14] border border-white/12 px-3.5 py-2 text-sm text-white placeholder:text-zinc-500 focus:outline-none focus:border-[#EA843D] transition-colors"
            />
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="submit"
                disabled={creating}
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-[#EA843D] hover:brightness-110 text-[#08080A] text-xs font-bold cursor-pointer disabled:opacity-50 transition-all"
              >
                {creating && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>{creating ? 'Creating...' : 'Create'}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setCreateOpen(false);
                  setNewName('');
                  setCreateError(null);
                }}
                disabled={creating}
                className="px-3.5 py-2 rounded-xl bg-[#0D0E14] border border-white/12 text-xs font-semibold text-zinc-300 hover:text-white cursor-pointer disabled:opacity-50 transition-colors"
              >
                Cancel
              </button>
            </div>
          </div>
          {createError && <p className="text-[11px] text-red-300">{createError}</p>}
        </form>
      )}

      {playlistsLoading && playlists.length === 0 ? (
        <div className="rounded-2xl border border-white/10 bg-[#0A0B0F] px-6 py-14 flex flex-col items-center justify-center gap-3 text-zinc-400">
          <Loader2 className="w-6 h-6 text-[#EA843D] animate-spin" />
          <p className="text-xs font-medium">Loading your playlists...</p>
        </div>
      ) : playlistsError && playlists.length === 0 ? (
        <div className="rounded-2xl border border-red-500/30 bg-[#0A0B0F] px-6 py-10 text-center space-y-3">
          <p className="text-sm font-semibold text-red-200">{playlistsError}</p>
          <button
            type="button"
            onClick={() => void refreshPlaylists()}
            className="px-4 py-2 rounded-xl bg-[#EA843D]/15 border border-[#EA843D]/40 text-[#EA843D] hover:bg-[#EA843D] hover:text-[#08080A] text-xs font-bold cursor-pointer transition-colors"
          >
            Try Again
          </button>
        </div>
      ) : playlists.length === 0 ? (
        <div className="rounded-2xl border border-white/10 bg-[#0A0B0F] px-6 py-12 text-center space-y-4">
          <div className="w-12 h-12 rounded-2xl bg-white/[0.04] border border-white/10 text-zinc-400 mx-auto inline-flex items-center justify-center">
            <ListMusic className="w-5 h-5" />
          </div>
          <div className="space-y-1 max-w-sm mx-auto">
            <h3 className="text-base font-bold text-white">No playlists yet</h3>
            <p className="text-xs text-zinc-400">
              Create your first playlist to collect songs from anywhere in BEATS.
            </p>
          </div>
          {!createOpen && (
            <button
              type="button"
              onClick={() => setCreateOpen(true)}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#EA843D]/15 border border-[#EA843D]/45 text-[#EA843D] hover:bg-[#EA843D] hover:text-[#08080A] text-xs font-bold cursor-pointer transition-colors"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Create Playlist</span>
            </button>
          )}
        </div>
      ) : (
        <div className="space-y-3">
          {playlistsError && (
            <div className="flex items-center justify-between gap-3 rounded-xl border border-red-500/35 bg-red-500/10 px-4 py-2.5 text-xs text-red-200">
              <span>{playlistsError}</span>
              <button
                type="button"
                onClick={() => void refreshPlaylists()}
                className="font-bold underline cursor-pointer shrink-0"
              >
                Retry
              </button>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {playlists.map((playlist) => {
              const updated = formatDateLabel(playlist.updatedAt);
              return (
                <button
                  key={playlist.id}
                  type="button"
                  onClick={() => handleOpenPlaylist(playlist.id)}
                  className="text-left group rounded-2xl border border-white/10 bg-[#0A0B0F] hover:border-[#EA843D]/55 hover:bg-[#111012] p-4 flex items-center gap-3.5 cursor-pointer transition-colors min-w-0"
                >
                  <div className="w-12 h-12 rounded-xl bg-[#EA843D]/12 border border-[#EA843D]/30 text-[#EA843D] inline-flex items-center justify-center shrink-0">
                    <ListMusic className="w-5 h-5" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-bold text-white truncate group-hover:text-[#EA843D] transition-colors">
                      {playlist.name}
                    </p>
                    <p className="font-data text-[11px] text-zinc-400 tabular-nums mt-0.5 truncate">
                      {playlist.songCount} {playlist.songCount === 1 ? 'song' : 'songs'}
                      {updated ? ` · ${updated}` : ''}
                    </p>
                  </div>
                  <ChevronRight className="w-4 h-4 text-zinc-500 group-hover:text-white shrink-0 transition-colors" />
                </button>
              );
            })}
          </div>
        </div>
      )}
    </section>
  );
}
