import { useEffect, useState, type FormEvent } from 'react';
import { Check, ListMusic, Loader2, Music2, Plus, RefreshCw, X } from 'lucide-react';
import { useAnibeatsLibrary } from '../../context/AnibeatsLibraryContext';
import { toSafeHttpUrl } from '../../services/anibeatsBackendApi';

export function AddToPlaylistModal() {
  const {
    playlistPickerSong,
    closeAddToPlaylist,
    playlists,
    playlistsLoading,
    playlistsError,
    refreshPlaylists,
    createPlaylist,
    addSongToPlaylist,
  } = useAnibeatsLibrary();

  const [newName, setNewName] = useState('');
  const [creating, setCreating] = useState(false);
  const [addingId, setAddingId] = useState<string | null>(null);
  const [addedIds, setAddedIds] = useState<Set<string>>(() => new Set());
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    if (!playlistPickerSong) {
      setNewName('');
      setCreating(false);
      setAddingId(null);
      setAddedIds(new Set());
      setErrorMessage(null);
      return;
    }
    setAddedIds(new Set());
    setErrorMessage(null);
  }, [playlistPickerSong]);

  useEffect(() => {
    if (!playlistPickerSong) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !creating && !addingId) {
        closeAddToPlaylist();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [playlistPickerSong, creating, addingId, closeAddToPlaylist]);

  if (!playlistPickerSong) {
    return null;
  }

  const safeCover = toSafeHttpUrl(playlistPickerSong.coverUrl);
  const isBusy = creating || Boolean(addingId);

  const handleCreateAndAdd = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (isBusy) return;

    const trimmed = newName.trim();
    if (!trimmed) {
      setErrorMessage('Enter a playlist name.');
      return;
    }

    setErrorMessage(null);
    setCreating(true);
    try {
      const createdRes = await createPlaylist(trimmed);
      if (!createdRes.ok) {
        setErrorMessage(createdRes.message);
        return;
      }
      const addRes = await addSongToPlaylist(createdRes.playlist.id, playlistPickerSong);
      if (!addRes.ok) {
        setErrorMessage(`Playlist created, but: ${addRes.message}`);
        return;
      }
      setNewName('');
      setAddedIds((prev) => {
        const next = new Set(prev);
        next.add(createdRes.playlist.id);
        return next;
      });
    } finally {
      setCreating(false);
    }
  };

  const handleAddToExisting = async (playlistId: string) => {
    if (isBusy || addedIds.has(playlistId)) return;
    setErrorMessage(null);
    setAddingId(playlistId);
    try {
      const res = await addSongToPlaylist(playlistId, playlistPickerSong);
      if (!res.ok) {
        setErrorMessage(res.message);
        return;
      }
      setAddedIds((prev) => {
        const next = new Set(prev);
        next.add(playlistId);
        return next;
      });
    } finally {
      setAddingId(null);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[90] flex items-center justify-center bg-black/75 backdrop-blur-sm px-4 py-6"
      role="dialog"
      aria-modal="true"
      aria-labelledby="anibeats-add-playlist-title"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !isBusy) {
          closeAddToPlaylist();
        }
      }}
    >
      <div className="w-full max-w-md rounded-2xl border border-white/12 bg-[#0A0B0F] text-[#F4F2EE] shadow-[0_28px_80px_rgba(0,0,0,0.85)] overflow-hidden">
        {/* Header */}
        <div className="flex items-start justify-between gap-4 bg-[#070709] border-b border-white/10 px-5 py-4">
          <div className="min-w-0">
            <p className="inline-flex items-center gap-1.5 font-data text-[10px] font-bold uppercase tracking-[0.18em] text-[#EA843D]">
              <ListMusic className="w-3 h-3" />
              Playlists
            </p>
            <h2
              id="anibeats-add-playlist-title"
              className="mt-1 text-lg font-bold tracking-tight text-white"
            >
              Add to playlist
            </h2>
          </div>
          <button
            type="button"
            onClick={closeAddToPlaylist}
            disabled={isBusy}
            aria-label="Close add to playlist modal"
            className="w-8 h-8 rounded-lg inline-flex items-center justify-center text-zinc-400 hover:text-white hover:bg-white/[0.06] cursor-pointer disabled:opacity-40 transition-colors shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="px-5 py-4 space-y-4">
          {/* Selected song preview */}
          <div className="flex items-center gap-3 rounded-xl border border-white/10 bg-[#060609] p-2.5">
            <div className="w-11 h-11 rounded-lg overflow-hidden bg-[#121218] border border-white/10 shrink-0 flex items-center justify-center">
              {safeCover ? (
                <img
                  src={safeCover}
                  alt={`${playlistPickerSong.songTitle} cover`}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              ) : (
                <Music2 className="w-4 h-4 text-zinc-500" />
              )}
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold text-white truncate">
                {playlistPickerSong.songTitle}
              </p>
              <p className="text-xs text-zinc-400 truncate mt-0.5">
                {playlistPickerSong.artist}
              </p>
            </div>
          </div>

          {errorMessage && (
            <div
              role="alert"
              className="rounded-xl border border-red-500/40 bg-red-500/10 px-3.5 py-2.5 text-xs text-red-200"
            >
              {errorMessage}
            </div>
          )}

          {/* Create new playlist inline */}
          <form onSubmit={handleCreateAndAdd} className="space-y-1.5">
            <label
              htmlFor="anibeats-new-playlist-name"
              className="block font-data text-[10px] font-semibold uppercase tracking-[0.14em] text-zinc-400"
            >
              Create new playlist
            </label>
            <div className="flex items-center gap-2">
              <input
                id="anibeats-new-playlist-name"
                type="text"
                value={newName}
                maxLength={120}
                disabled={isBusy}
                onChange={(event) => {
                  setNewName(event.target.value);
                  if (errorMessage) setErrorMessage(null);
                }}
                placeholder="Late Night Drive..."
                className="flex-1 min-w-0 rounded-xl bg-[#0D0E14] border border-white/12 focus:border-[#EA843D] px-3 py-2 text-sm text-white placeholder:text-zinc-500 focus:outline-none transition-colors"
              />
              <button
                type="submit"
                disabled={isBusy || !newName.trim()}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-[#EA843D] to-[#FF6B1A] hover:brightness-110 text-[#08080A] font-bold text-xs px-3.5 py-2.5 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed transition-all shrink-0"
              >
                {creating ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Plus className="w-3.5 h-3.5" />
                )}
                <span>Create</span>
              </button>
            </div>
          </form>

          {/* Existing playlists */}
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="font-data text-[10px] font-semibold uppercase tracking-[0.14em] text-zinc-400">
                Your playlists
              </span>
              <button
                type="button"
                onClick={() => void refreshPlaylists()}
                disabled={playlistsLoading || isBusy}
                className="inline-flex items-center gap-1 text-[11px] font-medium text-zinc-400 hover:text-white cursor-pointer disabled:opacity-40 transition-colors"
              >
                <RefreshCw className={`w-3 h-3 ${playlistsLoading ? 'animate-spin' : ''}`} />
                <span>Refresh</span>
              </button>
            </div>

            {playlistsLoading && playlists.length === 0 ? (
              <div className="py-8 flex items-center justify-center gap-2 text-xs text-zinc-400">
                <Loader2 className="w-4 h-4 text-[#EA843D] animate-spin" />
                <span>Loading playlists...</span>
              </div>
            ) : playlistsError && playlists.length === 0 ? (
              <div className="rounded-xl border border-red-500/30 bg-[#060609] px-4 py-5 text-center space-y-2.5">
                <p className="text-xs text-red-200">{playlistsError}</p>
                <button
                  type="button"
                  onClick={() => void refreshPlaylists()}
                  className="px-3 py-1.5 rounded-lg bg-[#EA843D]/15 border border-[#EA843D]/40 text-[#EA843D] hover:bg-[#EA843D] hover:text-[#08080A] text-xs font-bold cursor-pointer transition-colors"
                >
                  Retry
                </button>
              </div>
            ) : playlists.length === 0 ? (
              <div className="rounded-xl border border-white/[0.08] bg-[#060609] px-4 py-6 text-center">
                <p className="text-xs text-zinc-400">
                  No playlists yet. Create your first one above to add this track.
                </p>
              </div>
            ) : (
              <div className="max-h-60 overflow-y-auto rounded-xl border border-white/10 bg-[#060609] divide-y divide-white/[0.06]">
                {playlists.map((playlist) => {
                  const isAdded = addedIds.has(playlist.id);
                  const isAdding = addingId === playlist.id;
                  return (
                    <div
                      key={playlist.id}
                      className="flex items-center justify-between gap-3 px-3.5 py-2.5 hover:bg-white/[0.03] transition-colors"
                    >
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-semibold text-white truncate">
                          {playlist.name}
                        </p>
                        <p className="font-data text-[11px] text-zinc-500 tabular-nums">
                          {playlist.songCount} {playlist.songCount === 1 ? 'song' : 'songs'}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => void handleAddToExisting(playlist.id)}
                        disabled={isBusy || isAdded}
                        className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer disabled:cursor-not-allowed transition-colors shrink-0 ${
                          isAdded
                            ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
                            : 'bg-[#0D0E14] border-white/12 text-zinc-200 hover:border-[#EA843D]/60 hover:text-white disabled:opacity-50'
                        }`}
                      >
                        {isAdding ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : isAdded ? (
                          <Check className="w-3.5 h-3.5" />
                        ) : (
                          <Plus className="w-3.5 h-3.5" />
                        )}
                        <span>{isAdded ? 'Added' : 'Add'}</span>
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
