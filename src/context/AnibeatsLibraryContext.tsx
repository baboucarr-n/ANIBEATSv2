import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import type {
  LikedSongDto,
  PlaylistDetailDto,
  PlaylistSummaryDto,
  PopCreateDto,
  PopDto,
  SongMetadataInput,
} from '../types/anibeatsBackend';
import {
  anibeatsBackendApi,
  BackendApiError,
  normalizeSongKey,
  toSafeHttpUrl,
} from '../services/anibeatsBackendApi';
import { useAnibeatsAuth } from './AnibeatsAuthContext';

export type ToggleLikeResult =
  | { ok: true; liked: boolean }
  | { ok: false; reason: 'auth' | 'pending' | 'error'; message?: string };

export type SendPopResult =
  | { status: 'ok'; pop: PopCreateDto }
  | { status: 'auth' }
  | { status: 'duplicate'; message: string }
  | { status: 'rate_limited'; retryAfterSeconds: number; message: string }
  | { status: 'error'; message: string };

interface AnibeatsLibraryContextValue {
  // Liked songs
  likedSongs: LikedSongDto[];
  likedTotalElements: number;
  likedHasMore: boolean;
  likedLoading: boolean;
  likedLoadingMore: boolean;
  likedError: string | null;
  likedKeySet: Set<string>;
  isSongLiked: (songTitle: string, artist: string) => boolean;
  refreshLikedSongs: () => Promise<void>;
  loadMoreLikedSongs: () => Promise<void>;
  toggleLikeSong: (meta: SongMetadataInput) => Promise<ToggleLikeResult>;
  unlikeSongById: (id: string) => Promise<ToggleLikeResult>;

  // Playlists
  playlists: PlaylistSummaryDto[];
  playlistsLoading: boolean;
  playlistsError: string | null;
  activePlaylist: PlaylistDetailDto | null;
  activePlaylistLoading: boolean;
  activePlaylistError: string | null;
  refreshPlaylists: () => Promise<void>;
  createPlaylist: (name: string) => Promise<{ ok: true; playlist: PlaylistSummaryDto } | { ok: false; message: string }>;
  openPlaylist: (id: string) => Promise<void>;
  closePlaylist: () => void;
  addSongToPlaylist: (
    playlistId: string,
    meta: SongMetadataInput
  ) => Promise<{ ok: true } | { ok: false; message: string }>;
  removeSongFromPlaylist: (
    playlistId: string,
    songId: string
  ) => Promise<{ ok: true } | { ok: false; message: string }>;
  deletePlaylist: (id: string) => Promise<{ ok: true } | { ok: false; message: string }>;
  playlistPickerSong: SongMetadataInput | null;
  openAddToPlaylist: (song: SongMetadataInput) => void;
  closeAddToPlaylist: () => void;

  // POPs
  pops: PopDto[];
  popsPage: number;
  popsTotalPages: number;
  popsTotalElements: number;
  popsHasNext: boolean;
  popsHasPrevious: boolean;
  popsLoading: boolean;
  popsError: string | null;
  poppingSongKey: string | null;
  popCooldownSeconds: number;
  isSongPopped: (songTitle: string, artist: string) => boolean;
  getPopCount: (songTitle: string, artist: string) => number;
  refreshPops: (page?: number) => Promise<void>;
  sendPop: (songTitle: string, artist: string) => Promise<SendPopResult>;
}

const LIKED_PAGE_SIZE = 50;
const POPS_PAGE_SIZE = 50;

const AnibeatsLibraryContext = createContext<AnibeatsLibraryContextValue | null>(null);

export function AnibeatsLibraryProvider({ children }: { children: ReactNode }) {
  const { user, isAuthenticated, openLogin } = useAnibeatsAuth();

  // Liked songs state
  const [likedSongs, setLikedSongs] = useState<LikedSongDto[]>([]);
  const [likedPage, setLikedPage] = useState(0);
  const [likedTotalElements, setLikedTotalElements] = useState(0);
  const [likedHasMore, setLikedHasMore] = useState(false);
  const [likedLoading, setLikedLoading] = useState(false);
  const [likedLoadingMore, setLikedLoadingMore] = useState(false);
  const [likedError, setLikedError] = useState<string | null>(null);
  const pendingLikeKeysRef = useRef<Set<string>>(new Set());
  const likedSongsRef = useRef<LikedSongDto[]>([]);
  likedSongsRef.current = likedSongs;

  // Playlists state
  const [playlists, setPlaylists] = useState<PlaylistSummaryDto[]>([]);
  const [playlistsLoading, setPlaylistsLoading] = useState(false);
  const [playlistsError, setPlaylistsError] = useState<string | null>(null);
  const [activePlaylist, setActivePlaylist] = useState<PlaylistDetailDto | null>(null);
  const [activePlaylistLoading, setActivePlaylistLoading] = useState(false);
  const [activePlaylistError, setActivePlaylistError] = useState<string | null>(null);
  const [playlistPickerSong, setPlaylistPickerSong] = useState<SongMetadataInput | null>(null);

  // POPs state
  const [pops, setPops] = useState<PopDto[]>([]);
  const [popsPage, setPopsPage] = useState(0);
  const [popsTotalPages, setPopsTotalPages] = useState(0);
  const [popsTotalElements, setPopsTotalElements] = useState(0);
  const [popsHasNext, setPopsHasNext] = useState(false);
  const [popsHasPrevious, setPopsHasPrevious] = useState(false);
  const [popsLoading, setPopsLoading] = useState(false);
  const [popsError, setPopsError] = useState<string | null>(null);
  const [popCountsByKey, setPopCountsByKey] = useState<Record<string, number>>({});
  const [poppedKeys, setPoppedKeys] = useState<Set<string>>(() => new Set());
  const [poppingSongKey, setPoppingSongKey] = useState<string | null>(null);
  const [popCooldownUntilMs, setPopCooldownUntilMs] = useState<number>(0);
  const [popCooldownSeconds, setPopCooldownSeconds] = useState<number>(0);

  // Live 1-second Retry-After countdown ticker
  useEffect(() => {
    if (popCooldownUntilMs <= Date.now()) {
      setPopCooldownSeconds(0);
      return;
    }
    const tick = () => {
      const remaining = Math.ceil((popCooldownUntilMs - Date.now()) / 1000);
      if (remaining <= 0) {
        setPopCooldownSeconds(0);
        setPopCooldownUntilMs(0);
      } else {
        setPopCooldownSeconds(remaining);
      }
    };
    tick();
    const timer = window.setInterval(tick, 1000);
    return () => window.clearInterval(timer);
  }, [popCooldownUntilMs]);

  const likedByKey = useMemo(() => {
    const map = new Map<string, LikedSongDto>();
    for (const item of likedSongs) {
      map.set(normalizeSongKey(item.songTitle, item.artist), item);
    }
    return map;
  }, [likedSongs]);

  const likedKeySet = useMemo(() => new Set(likedByKey.keys()), [likedByKey]);

  const refreshLikedSongs = useCallback(async () => {
    if (!isAuthenticated) return;
    setLikedLoading(true);
    setLikedError(null);
    try {
      const data = await anibeatsBackendApi.getLikedSongs(0, LIKED_PAGE_SIZE);
      setLikedSongs(data.items);
      setLikedPage(data.page);
      setLikedTotalElements(data.totalElements);
      setLikedHasMore(data.hasNext);
    } catch (err) {
      setLikedError(err instanceof BackendApiError ? err.message : 'Failed to load liked songs.');
    } finally {
      setLikedLoading(false);
    }
  }, [isAuthenticated]);

  const loadMoreLikedSongs = useCallback(async () => {
    if (!isAuthenticated || likedLoadingMore || !likedHasMore) return;
    setLikedLoadingMore(true);
    setLikedError(null);
    try {
      const nextPage = likedPage + 1;
      const data = await anibeatsBackendApi.getLikedSongs(nextPage, LIKED_PAGE_SIZE);
      setLikedSongs((prev) => {
        const seen = new Set(prev.map((s) => s.id));
        const novel = data.items.filter((s) => !seen.has(s.id));
        return [...prev, ...novel];
      });
      setLikedPage(data.page);
      setLikedTotalElements(data.totalElements);
      setLikedHasMore(data.hasNext);
    } catch (err) {
      setLikedError(err instanceof BackendApiError ? err.message : 'Failed to load more liked songs.');
    } finally {
      setLikedLoadingMore(false);
    }
  }, [isAuthenticated, likedHasMore, likedLoadingMore, likedPage]);

  const refreshPlaylists = useCallback(async () => {
    if (!isAuthenticated) return;
    setPlaylistsLoading(true);
    setPlaylistsError(null);
    try {
      const data = await anibeatsBackendApi.getPlaylists();
      setPlaylists(data);
    } catch (err) {
      setPlaylistsError(err instanceof BackendApiError ? err.message : 'Failed to load playlists.');
    } finally {
      setPlaylistsLoading(false);
    }
  }, [isAuthenticated]);

  const refreshPops = useCallback(
    async (page = 0) => {
      if (!isAuthenticated) return;
      setPopsLoading(true);
      setPopsError(null);
      try {
        const data = await anibeatsBackendApi.getRecentPops(page, POPS_PAGE_SIZE);
        setPops(data.items);
        setPopsPage(data.page);
        setPopsTotalPages(data.totalPages);
        setPopsTotalElements(data.totalElements);
        setPopsHasNext(data.hasNext);
        setPopsHasPrevious(data.hasPrevious);

        // Seed observed counts without downgrading an authoritative popCount from POST /api/pops.
        const observed: Record<string, number> = {};
        for (const item of data.items) {
          const k = normalizeSongKey(item.songTitle, item.artist);
          observed[k] = (observed[k] ?? 0) + 1;
        }
        setPopCountsByKey((prev) => {
          const next = { ...prev };
          for (const [k, count] of Object.entries(observed)) {
            if ((next[k] ?? 0) < count) {
              next[k] = count;
            }
          }
          return next;
        });
      } catch (err) {
        setPopsError(err instanceof BackendApiError ? err.message : 'Failed to load recent POPs.');
      } finally {
        setPopsLoading(false);
      }
    },
    [isAuthenticated]
  );

  // Hydrate library + POPs on login; clear immediately on logout.
  useEffect(() => {
    if (!user) {
      pendingLikeKeysRef.current.clear();
      setLikedSongs([]);
      setLikedPage(0);
      setLikedTotalElements(0);
      setLikedHasMore(false);
      setLikedError(null);
      setPlaylists([]);
      setPlaylistsError(null);
      setActivePlaylist(null);
      setActivePlaylistError(null);
      setPlaylistPickerSong(null);
      setPops([]);
      setPopsPage(0);
      setPopsTotalPages(0);
      setPopsTotalElements(0);
      setPopsHasNext(false);
      setPopsHasPrevious(false);
      setPopsError(null);
      setPopCountsByKey({});
      setPoppedKeys(new Set());
      setPoppingSongKey(null);
      setPopCooldownUntilMs(0);
      setPopCooldownSeconds(0);
      return;
    }
    void refreshLikedSongs();
    void refreshPlaylists();
    void refreshPops(0);
  }, [user, refreshLikedSongs, refreshPlaylists, refreshPops]);

  const isSongLiked = useCallback(
    (songTitle: string, artist: string) => {
      if (!isAuthenticated || !songTitle.trim() || !artist.trim()) return false;
      return likedByKey.has(normalizeSongKey(songTitle, artist));
    },
    [isAuthenticated, likedByKey]
  );

  const toggleLikeSong = useCallback(
    async (meta: SongMetadataInput): Promise<ToggleLikeResult> => {
      if (!isAuthenticated) {
        openLogin('Log in to like and save songs.');
        return { ok: false, reason: 'auth' };
      }

      const songTitle = meta.songTitle.trim();
      const artist = meta.artist.trim();
      if (!songTitle || !artist) {
        return { ok: false, reason: 'error', message: 'Missing song title or artist.' };
      }

      const key = normalizeSongKey(songTitle, artist);
      if (pendingLikeKeysRef.current.has(key)) {
        return { ok: false, reason: 'pending' };
      }

      const existing = likedSongsRef.current.find(
        (item) => normalizeSongKey(item.songTitle, item.artist) === key
      );

      pendingLikeKeysRef.current.add(key);

      if (existing) {
        // Optimistic unlike
        const prevList = likedSongsRef.current;
        setLikedSongs((prev) => prev.filter((item) => item.id !== existing.id));
        setLikedTotalElements((n) => Math.max(0, n - 1));

        try {
          await anibeatsBackendApi.removeLikedSong(existing.id);
          return { ok: true, liked: false };
        } catch (err) {
          // Revert on failure
          setLikedSongs(prevList);
          setLikedTotalElements((n) => n + 1);
          const message =
            err instanceof BackendApiError ? err.message : 'Could not remove liked song.';
          return { ok: false, reason: 'error', message };
        } finally {
          pendingLikeKeysRef.current.delete(key);
        }
      }

      // Optimistic like
      const tempId = `temp-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      const optimisticItem: LikedSongDto = {
        id: tempId,
        songTitle,
        artist,
        coverUrl: toSafeHttpUrl(meta.coverUrl) ?? null,
        previewUrl: toSafeHttpUrl(meta.previewUrl) ?? null,
        fullUrl: toSafeHttpUrl(meta.fullUrl) ?? null,
        createdAt: new Date().toISOString(),
      };
      setLikedSongs((prev) => [optimisticItem, ...prev]);
      setLikedTotalElements((n) => n + 1);

      try {
        const saved = await anibeatsBackendApi.likeSong({
          songTitle,
          artist,
          coverUrl: toSafeHttpUrl(meta.coverUrl),
          previewUrl: toSafeHttpUrl(meta.previewUrl),
          fullUrl: toSafeHttpUrl(meta.fullUrl),
        });
        setLikedSongs((prev) => prev.map((item) => (item.id === tempId ? saved : item)));
        return { ok: true, liked: true };
      } catch (err) {
        if (err instanceof BackendApiError && err.status === 409) {
          // Already liked on another device/page; resync list cleanly.
          void refreshLikedSongs();
          return { ok: true, liked: true };
        }
        // Revert optimistic add
        setLikedSongs((prev) => prev.filter((item) => item.id !== tempId));
        setLikedTotalElements((n) => Math.max(0, n - 1));
        const message =
          err instanceof BackendApiError ? err.message : 'Could not save liked song.';
        return { ok: false, reason: 'error', message };
      } finally {
        pendingLikeKeysRef.current.delete(key);
      }
    },
    [isAuthenticated, openLogin, refreshLikedSongs]
  );

  const unlikeSongById = useCallback(
    async (id: string): Promise<ToggleLikeResult> => {
      const match = likedSongsRef.current.find((item) => item.id === id);
      if (!match) {
        return { ok: false, reason: 'error', message: 'Liked song not found.' };
      }
      return toggleLikeSong({
        songTitle: match.songTitle,
        artist: match.artist,
        coverUrl: match.coverUrl,
        previewUrl: match.previewUrl,
        fullUrl: match.fullUrl,
      });
    },
    [toggleLikeSong]
  );

  const createPlaylist = useCallback(
    async (
      name: string
    ): Promise<{ ok: true; playlist: PlaylistSummaryDto } | { ok: false; message: string }> => {
      if (!isAuthenticated) {
        openLogin('Log in to create a playlist.');
        return { ok: false, message: 'Authentication required.' };
      }
      const trimmed = name.trim();
      if (!trimmed) {
        return { ok: false, message: 'Playlist name is required.' };
      }
      if (trimmed.length > 120) {
        return { ok: false, message: 'Playlist name must be at most 120 characters.' };
      }
      try {
        const created = await anibeatsBackendApi.createPlaylist(trimmed);
        setPlaylists((prev) => [created, ...prev]);
        return { ok: true, playlist: created };
      } catch (err) {
        return {
          ok: false,
          message: err instanceof BackendApiError ? err.message : 'Could not create playlist.',
        };
      }
    },
    [isAuthenticated, openLogin]
  );

  const openPlaylist = useCallback(
    async (id: string) => {
      if (!isAuthenticated) {
        openLogin('Log in to view your playlists.');
        return;
      }
      setActivePlaylistLoading(true);
      setActivePlaylistError(null);
      try {
        const detail = await anibeatsBackendApi.getPlaylistDetail(id);
        setActivePlaylist(detail);
      } catch (err) {
        setActivePlaylist(null);
        setActivePlaylistError(
          err instanceof BackendApiError ? err.message : 'Could not load playlist.'
        );
      } finally {
        setActivePlaylistLoading(false);
      }
    },
    [isAuthenticated, openLogin]
  );

  const closePlaylist = useCallback(() => {
    setActivePlaylist(null);
    setActivePlaylistError(null);
  }, []);

  const addSongToPlaylist = useCallback(
    async (
      playlistId: string,
      meta: SongMetadataInput
    ): Promise<{ ok: true } | { ok: false; message: string }> => {
      if (!isAuthenticated) {
        openLogin('Log in to edit playlists.');
        return { ok: false, message: 'Authentication required.' };
      }
      try {
        const added = await anibeatsBackendApi.addSongToPlaylist(playlistId, {
          songTitle: meta.songTitle.trim(),
          artist: meta.artist.trim(),
          coverUrl: toSafeHttpUrl(meta.coverUrl),
        });
        const nowIso = new Date().toISOString();
        setActivePlaylist((prev) =>
          prev && prev.id === playlistId
            ? { ...prev, updatedAt: nowIso, songs: [...prev.songs, added] }
            : prev
        );
        setPlaylists((prev) =>
          prev.map((pl) =>
            pl.id === playlistId ? { ...pl, songCount: pl.songCount + 1, updatedAt: nowIso } : pl
          )
        );
        return { ok: true };
      } catch (err) {
        return {
          ok: false,
          message:
            err instanceof BackendApiError ? err.message : 'Could not add song to playlist.',
        };
      }
    },
    [isAuthenticated, openLogin]
  );

  const removeSongFromPlaylist = useCallback(
    async (
      playlistId: string,
      songId: string
    ): Promise<{ ok: true } | { ok: false; message: string }> => {
      if (!isAuthenticated) {
        openLogin('Log in to edit playlists.');
        return { ok: false, message: 'Authentication required.' };
      }
      try {
        await anibeatsBackendApi.removeSongFromPlaylist(playlistId, songId);
        const nowIso = new Date().toISOString();
        setActivePlaylist((prev) =>
          prev && prev.id === playlistId
            ? { ...prev, updatedAt: nowIso, songs: prev.songs.filter((s) => s.id !== songId) }
            : prev
        );
        setPlaylists((prev) =>
          prev.map((pl) =>
            pl.id === playlistId
              ? { ...pl, songCount: Math.max(0, pl.songCount - 1), updatedAt: nowIso }
              : pl
          )
        );
        return { ok: true };
      } catch (err) {
        return {
          ok: false,
          message:
            err instanceof BackendApiError ? err.message : 'Could not remove song from playlist.',
        };
      }
    },
    [isAuthenticated, openLogin]
  );

  const deletePlaylist = useCallback(
    async (id: string): Promise<{ ok: true } | { ok: false; message: string }> => {
      if (!isAuthenticated) {
        openLogin('Log in to delete playlists.');
        return { ok: false, message: 'Authentication required.' };
      }
      try {
        await anibeatsBackendApi.deletePlaylist(id);
        setPlaylists((prev) => prev.filter((pl) => pl.id !== id));
        setActivePlaylist((prev) => (prev && prev.id === id ? null : prev));
        return { ok: true };
      } catch (err) {
        return {
          ok: false,
          message: err instanceof BackendApiError ? err.message : 'Could not delete playlist.',
        };
      }
    },
    [isAuthenticated, openLogin]
  );

  const openAddToPlaylist = useCallback(
    (song: SongMetadataInput) => {
      if (!isAuthenticated) {
        openLogin('Log in to add songs to a playlist.');
        return;
      }
      if (!song.songTitle.trim() || !song.artist.trim()) return;
      setPlaylistPickerSong({
        songTitle: song.songTitle.trim(),
        artist: song.artist.trim(),
        coverUrl: toSafeHttpUrl(song.coverUrl) ?? null,
        previewUrl: toSafeHttpUrl(song.previewUrl) ?? null,
        fullUrl: toSafeHttpUrl(song.fullUrl) ?? null,
      });
      if (playlists.length === 0 && !playlistsLoading) {
        void refreshPlaylists();
      }
    },
    [isAuthenticated, openLogin, playlists.length, playlistsLoading, refreshPlaylists]
  );

  const closeAddToPlaylist = useCallback(() => {
    setPlaylistPickerSong(null);
  }, []);

  const isSongPopped = useCallback(
    (songTitle: string, artist: string) => {
      if (!isAuthenticated || !songTitle.trim() || !artist.trim()) return false;
      return poppedKeys.has(normalizeSongKey(songTitle, artist));
    },
    [isAuthenticated, poppedKeys]
  );

  const getPopCount = useCallback(
    (songTitle: string, artist: string) => {
      if (!songTitle.trim() || !artist.trim()) return 0;
      return popCountsByKey[normalizeSongKey(songTitle, artist)] ?? 0;
    },
    [popCountsByKey]
  );

  const sendPop = useCallback(
    async (songTitle: string, artist: string): Promise<SendPopResult> => {
      if (!isAuthenticated) {
        openLogin('Log in to POP a song.');
        return { status: 'auth' };
      }

      const remaining = Math.ceil((popCooldownUntilMs - Date.now()) / 1000);
      if (remaining > 0) {
        return {
          status: 'rate_limited',
          retryAfterSeconds: remaining,
          message: `Slow down, try again in a bit (${remaining}s)`,
        };
      }

      const cleanTitle = songTitle.trim();
      const cleanArtist = artist.trim();
      if (!cleanTitle || !cleanArtist) {
        return { status: 'error', message: 'Pick a song before popping.' };
      }

      const key = normalizeSongKey(cleanTitle, cleanArtist);
      setPoppingSongKey(key);
      try {
        const created = await anibeatsBackendApi.createPop({
          songTitle: cleanTitle,
          artist: cleanArtist,
        });
        setPopCountsByKey((prev) => ({ ...prev, [key]: created.popCount }));
        setPoppedKeys((prev) => {
          const next = new Set(prev);
          next.add(key);
          return next;
        });
        setPops((prev) => {
          const entry: PopDto = {
            id: created.id,
            username: created.username,
            songTitle: created.songTitle,
            artist: created.artist,
            createdAt: created.createdAt,
          };
          return popsPage === 0 ? [entry, ...prev.slice(0, POPS_PAGE_SIZE - 1)] : prev;
        });
        setPopsTotalElements((n) => n + 1);
        return { status: 'ok', pop: created };
      } catch (err) {
        if (err instanceof BackendApiError) {
          if (err.status === 409) {
            setPoppedKeys((prev) => {
              const next = new Set(prev);
              next.add(key);
              return next;
            });
            return {
              status: 'duplicate',
              message: err.message || 'You can only POP the same song once per hour.',
            };
          }
          if (err.status === 429) {
            if (err.isWakeUpError) {
              return {
                status: 'error',
                message: 'Server is still waking up. Please try again in a moment.',
              };
            }
            const retrySec = err.retryAfterSeconds ?? 60;
            setPopCooldownUntilMs(Date.now() + retrySec * 1000);
            setPopCooldownSeconds(retrySec);
            return {
              status: 'rate_limited',
              retryAfterSeconds: retrySec,
              message: `Slow down, try again in a bit (${retrySec}s)`,
            };
          }
          if (err.status === 401) {
            return { status: 'auth' };
          }
          return { status: 'error', message: err.message };
        }
        return { status: 'error', message: 'Could not send POP. Please try again.' };
      } finally {
        setPoppingSongKey((curr) => (curr === key ? null : curr));
      }
    },
    [isAuthenticated, openLogin, popCooldownUntilMs, popsPage]
  );

  const value = useMemo<AnibeatsLibraryContextValue>(
    () => ({
      likedSongs,
      likedTotalElements,
      likedHasMore,
      likedLoading,
      likedLoadingMore,
      likedError,
      likedKeySet,
      isSongLiked,
      refreshLikedSongs,
      loadMoreLikedSongs,
      toggleLikeSong,
      unlikeSongById,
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
      playlistPickerSong,
      openAddToPlaylist,
      closeAddToPlaylist,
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
      sendPop,
    }),
    [
      likedSongs,
      likedTotalElements,
      likedHasMore,
      likedLoading,
      likedLoadingMore,
      likedError,
      likedKeySet,
      isSongLiked,
      refreshLikedSongs,
      loadMoreLikedSongs,
      toggleLikeSong,
      unlikeSongById,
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
      playlistPickerSong,
      openAddToPlaylist,
      closeAddToPlaylist,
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
      sendPop,
    ]
  );

  return (
    <AnibeatsLibraryContext.Provider value={value}>{children}</AnibeatsLibraryContext.Provider>
  );
}

export function useAnibeatsLibrary(): AnibeatsLibraryContextValue {
  const ctx = useContext(AnibeatsLibraryContext);
  if (!ctx) {
    throw new Error('useAnibeatsLibrary must be used inside AnibeatsLibraryProvider');
  }
  return ctx;
}
