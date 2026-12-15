import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type FormEvent,
} from 'react';
import {
  Flame,
  ListMusic,
  Loader2,
  Music,
  Pause,
  Play,
  RefreshCw,
  Search,
  Sparkles,
  Trophy,
  User,
  X,
} from 'lucide-react';
import type { LiveBeatsSong } from '../types/beatsLive';
import type { JamendoSearchResponse, JamendoSortOrder, JamendoTrack, FreeLibraryPopEvent, FreeLibraryPopTrackStats, FreeLibraryPopsResponse, FreeLibrarySource, AudioPlaybackStatus } from '../types/jamendo';
import { OfflineDownloadButton } from './OfflineDownloadButton';
import {
  fetchAudiusTrendingInBrowser,
  getFreeLibraryTracksInBrowser,
} from '../utils/browserMusicApi';

interface FreeLibrarySubsectionProps {
  activeJamendoTrackId: string | null;
  playbackStatus: AudioPlaybackStatus;
  beatsUsername?: string;
  onBeatsUsernameChange?: (nextName: string) => void;
  onRewardsUpdated?: () => void;
  onInspectUser?: (username: string) => void;
  onPlayTrack: (track: JamendoTrack, queue: JamendoTrack[]) => void;
  onEnqueueTrack?: (track: JamendoTrack) => void;
}

const POP_USERNAME_STORAGE_KEY = 'anibeats_pop_username_v1';
const FREE_LIB_POPS_STORAGE_KEY = 'anibeats_free_lib_pops_v1';

function readStoredFreePops(): FreeLibraryPopsResponse {
  if (typeof window === 'undefined') return { events: [], counts: {}, top10: [] };
  try {
    const raw = window.localStorage.getItem(FREE_LIB_POPS_STORAGE_KEY);
    if (!raw) return { events: [], counts: {}, top10: [] };
    const parsed = JSON.parse(raw) as Partial<FreeLibraryPopsResponse>;
    return {
      events: Array.isArray(parsed.events) ? parsed.events : [],
      counts: parsed.counts && typeof parsed.counts === 'object' ? parsed.counts : {},
      top10: Array.isArray(parsed.top10) ? parsed.top10 : [],
    };
  } catch {
    return { events: [], counts: {}, top10: [] };
  }
}

function writeStoredFreePops(data: FreeLibraryPopsResponse): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(FREE_LIB_POPS_STORAGE_KEY, JSON.stringify(data));
  } catch {
    // ignore
  }
}

const GENRE_FILTERS: { id: string; label: string }[] = [
  { id: 'all', label: 'All Rooms' },
  { id: 'hiphop', label: 'Rap & Hip-Hop' },
  { id: 'rnb', label: 'R&B' },
  { id: 'soul', label: 'Soul' },
  { id: 'world', label: 'African Music' },
  { id: 'classical', label: 'Classical & Piano' },
  { id: 'chillout', label: 'Lo-Fi & Chill' },
  { id: 'study', label: 'Study Music' },
  { id: 'electronic', label: 'Electronic' },
  { id: 'jazz', label: 'Jazz' },
  { id: 'rock', label: 'Rock' },
  { id: 'pop', label: 'Pop' },
];

const SORT_OPTIONS: { id: JamendoSortOrder; label: string }[] = [
  { id: 'popularity_week', label: 'Weekly Popular' },
  { id: 'popularity_total', label: 'All-Time Top' },
  { id: 'releasedate_desc', label: 'Newest First' },
  { id: 'relevance', label: 'Best Match' },
];

function formatDurationSec(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds <= 0) return '0:00';
  const total = Math.floor(seconds);
  const mins = Math.floor(total / 60);
  const secs = total % 60;
  return `${mins}:${String(secs).padStart(2, '0')}`;
}

function formatPopTimestamp(isoString: string): string {
  const ts = Date.parse(isoString);
  if (!Number.isFinite(ts)) return 'Just now';
  const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  const clock = new Date(ts).toLocaleTimeString([], {
    hour: 'numeric',
    minute: '2-digit',
  });
  if (diffSec < 45) return `Just now · ${clock}`;
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago · ${clock}`;
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h ago · ${clock}`;
  const day = new Date(ts).toLocaleDateString([], { month: 'short', day: 'numeric' });
  return `${day} · ${clock}`;
}

function resolveTrackSource(rec: {
  id?: string;
  trackId?: string;
  source?: FreeLibrarySource;
}): FreeLibrarySource {
  if (rec.source === 'audius' || rec.source === 'jamendo') {
    return rec.source;
  }
  const key = String(rec.id || rec.trackId || '');
  if (key.startsWith('audius:')) return 'audius';
  return 'jamendo';
}

function livePocketToJamendoTrack(song: LiveBeatsSong): JamendoTrack {
  const source: FreeLibrarySource = song.sourceProvider === 'jamendo' ? 'jamendo' : 'audius';
  const rawTrackId = song.id.replace(/^audius:/, '');
  const streamUrl = song.audio_url || '';
  return {
    id: song.id,
    source,
    sourceTrackId: rawTrackId,
    title: song.title,
    artistId: '',
    artistName: song.artist,
    albumName: song.vibe || 'Trending Free',
    albumId: '',
    durationSec: song.durationSec || 180,
    releasedate: '',
    imageUrl: song.cover_url,
    audioUrl: streamUrl,
    downloadUrl: song.downloadUrl || streamUrl,
    downloadAllowed: Boolean(song.downloadAllowed ?? true),
    shareUrl: '',
    licenseUrl: '',
    licenseLabel: source === 'audius' ? 'Audius Stream' : 'Creative Commons',
    artistCredit: song.credit || `Music by ${song.artist}`,
    genres: [song.vibe || 'Free Audio'],
  };
}

function popRecordToJamendoTrack(
  rec: Pick<
    FreeLibraryPopEvent | FreeLibraryPopTrackStats,
    | 'trackId'
    | 'source'
    | 'title'
    | 'artistName'
    | 'albumName'
    | 'imageUrl'
    | 'audioUrl'
    | 'downloadAllowed'
    | 'shareUrl'
    | 'licenseUrl'
    | 'licenseLabel'
    | 'artistCredit'
    | 'durationSec'
  >
): JamendoTrack {
  const source = resolveTrackSource(rec);
  const rawTrackId = rec.trackId.replace(/^audius:/, '');
  const isExternalRedirectBlocked = source === 'audius';
  return {
    id: rec.trackId,
    source,
    sourceTrackId: isExternalRedirectBlocked ? rawTrackId : rec.trackId,
    title: rec.title,
    artistId: '',
    artistName: rec.artistName,
    albumName: rec.albumName,
    albumId: '',
    durationSec: rec.durationSec,
    releasedate: '',
    imageUrl: rec.imageUrl,
    audioUrl: rec.audioUrl,
    downloadUrl:
      source === 'audius'
        ? rec.audioUrl ||
          `https://discoveryprovider.audius.co/v1/tracks/${encodeURIComponent(rawTrackId)}/stream?app_name=ANIBEATS`
        : rec.downloadAllowed
          ? `https://prod-1.storage.jamendo.com/download/track/${encodeURIComponent(rec.trackId)}/mp32/`
          : rec.audioUrl,
    downloadAllowed: rec.downloadAllowed,
    shareUrl: isExternalRedirectBlocked ? '' : rec.shareUrl,
    licenseUrl: isExternalRedirectBlocked ? '' : rec.licenseUrl,
    licenseLabel: rec.licenseLabel,
    artistCredit: rec.artistCredit,
    genres: [],
  };
}

function LibraryTrackArtwork({
  src,
  alt,
  isCurrent,
  isPlaying,
  isLoading,
  canPlay = true,
  sizeClass = 'w-16 h-16',
  onToggle,
}: {
  src: string;
  alt: string;
  isCurrent: boolean;
  isPlaying: boolean;
  isLoading: boolean;
  canPlay?: boolean;
  sizeClass?: string;
  onToggle: () => void;
}) {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [src]);

  const mediaContent = (
    <>
      {src && !failed ? (
        <img
          src={src}
          alt={alt}
          loading="lazy"
          referrerPolicy="no-referrer"
          onError={() => setFailed(true)}
          className="w-full h-full object-cover"
        />
      ) : (
        <div className="w-full h-full flex items-center justify-center">
          <Music className="w-4 h-4 text-[#8E8B84]" aria-hidden="true" />
        </div>
      )}

      {canPlay && (
        <span
          className={`absolute inset-0 flex items-center justify-center transition-opacity ${
            isCurrent
              ? 'bg-black/60 opacity-100'
              : 'bg-black/55 opacity-0 group-hover:opacity-100'
          }`}
        >
          <span className="w-7 h-7 rounded-full bg-[#EA843D] text-[#050507] inline-flex items-center justify-center shadow-md">
            {isLoading ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : isPlaying ? (
              <Pause className="w-3 h-3 fill-current" />
            ) : (
              <Play className="w-3 h-3 fill-current translate-x-[1px]" />
            )}
          </span>
        </span>
      )}
    </>
  );

  if (!canPlay) {
    return (
      <div
        className={`relative ${sizeClass} rounded-xl overflow-hidden bg-[#06070A] border border-white/10 shrink-0`}
      >
        {mediaContent}
      </div>
    );
  }

  return (
    <button
      type="button"
      onClick={onToggle}
      aria-label={isPlaying ? `Pause ${alt}` : `Play ${alt}`}
      className={`relative ${sizeClass} rounded-xl overflow-hidden bg-[#06070A] border border-white/10 shrink-0 cursor-pointer group`}
    >
      {mediaContent}
    </button>
  );
}

export function FreeLibrarySubsection({
  activeJamendoTrackId,
  playbackStatus,
  beatsUsername,
  onBeatsUsernameChange,
  onRewardsUpdated,
  onInspectUser,
  onPlayTrack,
  onEnqueueTrack,
}: FreeLibrarySubsectionProps) {
  const [searchInput, setSearchInput] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [selectedGenre, setSelectedGenre] = useState<string>('all');
  const [sortOrder, setSortOrder] = useState<JamendoSortOrder>('popularity_week');

  const [tracks, setTracks] = useState<JamendoTrack[]>([]);
  const [trendingPocketTracks, setTrendingPocketTracks] = useState<JamendoTrack[]>([]);
  const [sourceStats, setSourceStats] = useState<JamendoSearchResponse['sources'] | null>(null);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [retryTick, setRetryTick] = useState(0);

  const [localUsername, setLocalUsername] = useState<string>(() => {
    if (typeof window === 'undefined') return 'Baboucarr';
    try {
      const saved = window.localStorage.getItem(POP_USERNAME_STORAGE_KEY);
      return saved && saved.trim() ? saved.trim().slice(0, 32) : 'Baboucarr';
    } catch {
      return 'Baboucarr';
    }
  });
  const username = beatsUsername !== undefined ? beatsUsername : localUsername;
  const setUsername = (nextVal: string) => {
    if (onBeatsUsernameChange) {
      onBeatsUsernameChange(nextVal);
    } else {
      setLocalUsername(nextVal);
    }
  };
  const [popEvents, setPopEvents] = useState<FreeLibraryPopEvent[]>([]);
  const [popCounts, setPopCounts] = useState<Record<string, number>>({});
  const [popTop10, setPopTop10] = useState<FreeLibraryPopTrackStats[]>([]);
  const [popLoading, setPopLoading] = useState(true);
  const [poppingTrackId, setPoppingTrackId] = useState<string | null>(null);
  const [recentPoppedId, setRecentPoppedId] = useState<string | null>(null);
  const [popNotice, setPopNotice] = useState<string | null>(null);
  const [poppingTab, setPoppingTab] = useState<'feed' | 'queue'>('feed');

  useEffect(() => {
    if (beatsUsername !== undefined) return;
    try {
      const cleaned = localUsername.trim().slice(0, 32);
      if (cleaned) {
        window.localStorage.setItem(POP_USERNAME_STORAGE_KEY, cleaned);
      }
    } catch {
      // ignore storage failure
    }
  }, [beatsUsername, localUsername]);

  useEffect(() => {
    let cancelled = false;
    setPopLoading(true);
    const localPops = readStoredFreePops();
    setPopEvents(localPops.events);
    setPopCounts(localPops.counts);
    setPopTop10(localPops.top10);
    setPopLoading(false);

    void fetchAudiusTrendingInBrowser(20, undefined, 2200).then((songs) => {
      if (cancelled || !songs.length) return;
      const mapped = songs
        .filter((s) => Boolean(s.audio_url?.trim()))
        .map((s) => ({
          id: s.id,
          source: (s.sourceProvider === 'jamendo' ? 'jamendo' : 'audius') as FreeLibrarySource,
          sourceTrackId: s.id.replace(/^audius:/, ''),
          title: s.title,
          artistId: '',
          artistName: s.artist,
          albumName: s.vibe || 'Trending Free',
          albumId: '',
          durationSec: s.durationSec || 180,
          releasedate: '',
          imageUrl: s.cover_url,
          audioUrl: s.audio_url || '',
          downloadUrl: s.downloadUrl || s.audio_url || '',
          downloadAllowed: Boolean(s.downloadAllowed ?? true),
          shareUrl: '',
          licenseUrl: '',
          licenseLabel: 'Audius Stream',
          artistCredit: s.credit || `Music by ${s.artist}`,
          genres: [s.vibe || 'Free Audio'],
        }));
      setTrendingPocketTracks(mapped);
    });

    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedQuery(searchInput.trim());
    }, 300);
    return () => window.clearTimeout(timer);
  }, [searchInput]);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setErrorMsg(null);

    getFreeLibraryTracksInBrowser({
      q: debouncedQuery,
      tag: selectedGenre,
      limit: 16,
      offset: 0,
    })
      .then((browserData) => {
        if (controller.signal.aborted) return;
        setTracks(browserData.tracks);
        setHasMore(browserData.hasMore);
        setSourceStats(browserData.sources ?? null);
      })
      .catch((err: unknown) => {
        if (err instanceof Error && err.name === 'AbortError') return;
        setErrorMsg(
          err instanceof Error
            ? err.message
            : 'Unable to reach Jamendo or Audius catalogs.'
        );
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      });

    return () => controller.abort();
  }, [debouncedQuery, retryTick, selectedGenre, sortOrder]);

  const handleLoadMore = useCallback(async () => {
    if (loadingMore || !hasMore) return;
    setLoadingMore(true);

    try {
      const data = await getFreeLibraryTracksInBrowser({
        q: debouncedQuery,
        tag: selectedGenre,
        limit: 16,
        offset: tracks.length,
      });
      const seen = new Set(tracks.map((t) => t.id));
      const merged = [...tracks, ...data.tracks.filter((t) => !seen.has(t.id))];
      setTracks(merged);
      setSourceStats({
        jamendoCount: merged.filter((t) => resolveTrackSource(t) === 'jamendo').length,
        audiusCount: merged.filter((t) => resolveTrackSource(t) === 'audius').length,
      });
      setHasMore(data.hasMore);
    } catch (err: unknown) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Unable to load more tracks.'
      );
    } finally {
      setLoadingMore(false);
    }
  }, [debouncedQuery, hasMore, loadingMore, selectedGenre, tracks]);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    setDebouncedQuery(searchInput.trim());
  };

  const isSupportedFreeLibraryItem = (item?: { source?: unknown } | null) =>
    item?.source === undefined || item?.source === 'jamendo' || item?.source === 'audius';

  const visibleTracks = useMemo(() => {
    const base = tracks.filter((t) => isSupportedFreeLibraryItem(t));
    if (!debouncedQuery && selectedGenre === 'all' && trendingPocketTracks.length > 0) {
      const seen = new Set<string>();
      const combined: JamendoTrack[] = [];
      for (const t of [...trendingPocketTracks, ...base]) {
        if (!seen.has(t.id) && t.audioUrl?.trim()) {
          seen.add(t.id);
          combined.push(t);
        }
      }
      return combined;
    }
    return base;
  }, [debouncedQuery, selectedGenre, tracks, trendingPocketTracks]);

  const visiblePopEvents = useMemo(
    () => popEvents.filter((ev) => isSupportedFreeLibraryItem(ev)),
    [popEvents]
  );

  const visiblePopTop10 = useMemo(
    () => popTop10.filter((entry) => isSupportedFreeLibraryItem(entry)),
    [popTop10]
  );

  const popQueueTracks = useMemo(() => {
    const seen = new Set<string>();
    const list: JamendoTrack[] = [];
    for (const ev of visiblePopEvents) {
      if (!seen.has(ev.trackId) && ev.audioUrl?.trim()) {
        seen.add(ev.trackId);
        list.push(popRecordToJamendoTrack(ev));
      }
    }
    return list;
  }, [visiblePopEvents]);

  const top10PlayableQueue = useMemo(
    () =>
      visiblePopTop10
        .filter((entry) => Boolean(entry.audioUrl?.trim()))
        .map((entry) => popRecordToJamendoTrack(entry)),
    [visiblePopTop10]
  );

  const handlePopTrack = useCallback(
    async (track: JamendoTrack) => {
      if (poppingTrackId === track.id) return;
      const activeUser = username.trim().slice(0, 32) || 'Baboucarr';
      setPoppingTrackId(track.id);
      setPopNotice(null);

      try {
        const resolvedSource = resolveTrackSource(track);
        const nowIso = new Date().toISOString();
        const event: FreeLibraryPopEvent = {
          id: `pop-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
          trackId: track.id,
          source: resolvedSource,
          title: track.title,
          artistName: track.artistName,
          albumName: track.albumName,
          imageUrl: track.imageUrl,
          audioUrl: track.audioUrl,
          downloadAllowed: track.downloadAllowed,
          shareUrl: track.shareUrl,
          licenseUrl: track.licenseUrl,
          licenseLabel: track.licenseLabel,
          artistCredit: track.artistCredit,
          durationSec: track.durationSec,
          username: activeUser,
          poppedAt: nowIso,
        };
        const stored = readStoredFreePops();
        const nextCounts = {
          ...stored.counts,
          [track.id]: (stored.counts[track.id] ?? 0) + 1,
        };
        const nextEvents = [event, ...stored.events].slice(0, 40);
        const topMap = new Map<string, FreeLibraryPopTrackStats>();
        for (const item of stored.top10) {
          topMap.set(item.trackId, item);
        }
        topMap.set(track.id, {
          trackId: track.id,
          source: resolvedSource,
          title: track.title,
          artistName: track.artistName,
          albumName: track.albumName,
          imageUrl: track.imageUrl,
          audioUrl: track.audioUrl,
          downloadAllowed: track.downloadAllowed,
          shareUrl: track.shareUrl,
          licenseUrl: track.licenseUrl,
          licenseLabel: track.licenseLabel,
          artistCredit: track.artistCredit,
          durationSec: track.durationSec,
          popCount: nextCounts[track.id],
          lastPoppedAt: nowIso,
          lastPoppedBy: activeUser,
        });
        const nextTop10 = Array.from(topMap.values())
          .sort((a, b) => b.popCount - a.popCount)
          .slice(0, 10);
        const nextState: FreeLibraryPopsResponse = {
          events: nextEvents,
          counts: nextCounts,
          top10: nextTop10,
        };
        writeStoredFreePops(nextState);
        setPopEvents(nextEvents);
        setPopCounts(nextCounts);
        setPopTop10(nextTop10);

        onEnqueueTrack?.(track);
        onRewardsUpdated?.();
        setRecentPoppedId(track.id);
        window.setTimeout(() => {
          setRecentPoppedId((curr) => (curr === track.id ? null : curr));
        }, 1500);
      } catch (err: unknown) {
        setPopNotice(err instanceof Error ? err.message : 'Could not POP this track.');
      } finally {
        setPoppingTrackId(null);
      }
    },
    [onEnqueueTrack, onRewardsUpdated, poppingTrackId, username]
  );

  return (
    <div className="space-y-6">
      {/* Header + Search + Handle */}
      <div className="rounded-2xl bg-[#0A0C12] border border-white/10 p-6 sm:p-8 flex flex-col xl:flex-row xl:items-end justify-between gap-6 shadow-[0_20px_54px_-24px_rgba(0,0,0,0.86)]">
        <div className="max-w-2xl">
          <div className="flex flex-wrap items-center gap-2 text-xs font-bold uppercase tracking-[0.12em] text-[#EA843D]">
            <span>09 · Free Library</span>
          </div>
          <h3 className="text-3xl sm:text-4xl font-extrabold text-white mt-2 leading-tight tracking-tight">
            Free MP3 Library Across All Rooms
          </h3>
          <p className="text-sm text-[#9E9B92] mt-2 leading-relaxed">
            Trending pocket tracks load first. Stream full audio inside ANIBEATS, POP favorites for +2 points, or download eligible MP3s.
          </p>
          {sourceStats && !loading && visibleTracks.length > 0 && (
            <p className="font-data text-[11px] text-[#8E8B84] mt-2.5 tabular-nums">
              Showing {visibleTracks.length} playable tracks
            </p>
          )}
        </div>

        <div className="flex flex-col gap-2.5 w-full xl:w-auto xl:min-w-[470px]">
          <form
            onSubmit={handleSubmit}
            className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5"
          >
            <div className="relative flex-1 min-w-0">
              <Search
                aria-hidden="true"
                className="w-4 h-4 text-[#8E8B84] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
              />
              <input
                type="search"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder="Search Jamendo + Audius..."
                aria-label="Search Jamendo and Audius Free Library"
                className="w-full h-10 pl-9 pr-8 rounded-xl bg-[#06070A] border border-white/10 focus:border-[#EA843D] text-xs sm:text-sm text-white placeholder:text-[#7C7971] focus:outline-none [&::-webkit-search-cancel-button]:appearance-none transition-colors"
              />
              {searchInput && (
                <button
                  type="button"
                  onClick={() => {
                    setSearchInput('');
                    setDebouncedQuery('');
                  }}
                  aria-label="Clear Free Library search"
                  className="absolute right-2 top-1/2 -translate-y-1/2 w-6 h-6 rounded hover:bg-white/10 text-[#8E8B84] hover:text-white inline-flex items-center justify-center cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            <select
              value={sortOrder}
              onChange={(e) => setSortOrder(e.target.value as JamendoSortOrder)}
              aria-label="Sort Free Library songs"
              className="h-10 px-3 rounded-xl bg-[#06070A] border border-white/10 text-xs font-medium text-white focus:outline-none focus:border-[#EA843D] cursor-pointer shrink-0"
            >
              {SORT_OPTIONS.map((opt) => (
                <option key={opt.id} value={opt.id} className="bg-[#0A0C12] text-white">
                  {opt.label}
                </option>
              ))}
            </select>
          </form>

          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <label
              htmlFor="free-library-pop-username"
              className="inline-flex items-center gap-1.5 text-[#9E9B92]"
            >
              <User className="w-3.5 h-3.5 text-[#EA843D]" aria-hidden="true" />
              <span>Popping as</span>
              <input
                id="free-library-pop-username"
                type="text"
                maxLength={32}
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                onBlur={() => {
                  if (!username.trim()) setUsername('Baboucarr');
                }}
                placeholder="Your username"
                className="w-36 h-8 px-2.5 rounded-lg bg-[#06070A] border border-white/10 focus:border-[#EA843D] text-xs font-semibold text-white focus:outline-none transition-colors"
              />
            </label>

            {popNotice && <span className="text-xs text-rose-400">{popNotice}</span>}
          </div>
        </div>
      </div>

      {/* What's Popping Feed + Queue & POP Ranking Top 10 */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-stretch">
        <section
          aria-labelledby="whats-popping-heading"
          className="rounded-2xl bg-[#0A0C12] border border-white/10 p-5 sm:p-6 flex flex-col justify-between gap-4 shadow-[0_18px_46px_-22px_rgba(0,0,0,0.85)]"
        >
          <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-white/10">
            <div>
              <h4
                id="whats-popping-heading"
                className="text-base sm:text-lg font-extrabold text-white flex items-center gap-2"
              >
                <Flame className="w-4 h-4 text-[#EA843D]" aria-hidden="true" />
                <span>What&apos;s Popping</span>
              </h4>
              <p className="text-xs text-[#8E8B84] mt-0.5">
                Live feed &amp; playable queue of popped tracks
              </p>
            </div>

            <div className="flex items-center gap-2">
              <div
                className="inline-flex items-center p-0.5 rounded-lg bg-[#06070A] border border-white/10"
                role="tablist"
                aria-label="What's Popping view"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={poppingTab === 'feed'}
                  onClick={() => setPoppingTab('feed')}
                  className={`px-2.5 py-1 rounded-md text-xs font-semibold whitespace-nowrap cursor-pointer transition-colors ${
                    poppingTab === 'feed'
                      ? 'bg-[#EA843D] text-[#050507]'
                      : 'text-[#A8A49B] hover:text-white'
                  }`}
                >
                  Feed ({visiblePopEvents.length})
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={poppingTab === 'queue'}
                  onClick={() => setPoppingTab('queue')}
                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-semibold whitespace-nowrap cursor-pointer transition-colors ${
                    poppingTab === 'queue'
                      ? 'bg-[#EA843D] text-[#050507]'
                      : 'text-[#A8A49B] hover:text-white'
                  }`}
                >
                  <ListMusic className="w-3 h-3" />
                  <span>Queue ({popQueueTracks.length})</span>
                </button>
              </div>

              {popQueueTracks.length > 0 && (
                <button
                  type="button"
                  onClick={() => onPlayTrack(popQueueTracks[0], popQueueTracks)}
                  className="inline-flex items-center gap-1.5 min-h-[32px] px-3 py-1 rounded-lg bg-[#EA843D] hover:bg-[#F39652] text-[#050507] text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors"
                >
                  <Play className="w-3 h-3 fill-current" />
                  <span>Play Queue</span>
                </button>
              )}
            </div>
          </div>

          {popLoading ? (
            <div className="space-y-2.5 flex-1">
              {Array.from({ length: 4 }).map((_, idx) => (
                <div key={idx} className="h-14 rounded-xl bg-white/[0.04] animate-pulse" />
              ))}
            </div>
          ) : visiblePopEvents.length === 0 ? (
            <div className="flex-1 flex flex-col items-center justify-center text-center py-8 px-4">
              <Flame className="w-6 h-6 text-[#EA843D] mb-2" aria-hidden="true" />
              <p className="text-sm font-semibold text-white">No songs popped yet</p>
              <p className="text-xs text-[#8E8B84] mt-1 max-w-xs">
                Click POP on any song below to post it to What&apos;s Popping and add it to the queue.
              </p>
            </div>
          ) : poppingTab === 'feed' ? (
            <div className="space-y-2 max-h-[340px] overflow-y-auto pr-1 flex-1">
              {visiblePopEvents.map((ev) => {
                const trackObj = popRecordToJamendoTrack(ev);
                const canPlayAudio = Boolean(trackObj.audioUrl?.trim());
                const isCurrent = activeJamendoTrackId === ev.trackId;
                const isPlayingThis = isCurrent && playbackStatus === 'playing';
                const isLoadingThis = isCurrent && playbackStatus === 'loading';
                const trackPopCount = popCounts[ev.trackId] ?? 1;

                return (
                  <div
                    key={ev.id}
                    className={`rounded-xl px-3 py-2.5 border flex items-center justify-between gap-3 transition-colors ${
                      isCurrent
                        ? 'bg-[#EA843D]/12 border-[#EA843D]/70'
                        : 'bg-[#06070A] border-white/10 hover:border-white/25'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0 flex-1">
                      <LibraryTrackArtwork
                        src={ev.imageUrl}
                        alt={`${ev.title} by ${ev.artistName}`}
                        isCurrent={isCurrent}
                        isPlaying={isPlayingThis}
                        isLoading={isLoadingThis}
                        canPlay={canPlayAudio}
                        sizeClass="w-11 h-11"
                        onToggle={() => onPlayTrack(trackObj, popQueueTracks)}
                      />

                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2 min-w-0">
                          {canPlayAudio ? (
                            <button
                              type="button"
                              onClick={() => onPlayTrack(trackObj, popQueueTracks)}
                              className="text-left min-w-0 flex-1 cursor-pointer"
                            >
                              <p className="text-xs sm:text-sm font-semibold text-white truncate">
                                {ev.title}
                              </p>
                            </button>
                          ) : (
                            <p className="text-xs sm:text-sm font-semibold text-white truncate min-w-0 flex-1">
                              {ev.title}
                            </p>
                          )}
                        </div>
                        <p className="text-[11px] text-[#9E9B92] truncate">
                          {ev.artistName}
                        </p>
                        <p className="font-data text-[11px] text-[#7C7971] truncate mt-0.5 tabular-nums">
                          <button
                            type="button"
                            onClick={() => onInspectUser?.(ev.username)}
                            className={`font-sans font-bold cursor-pointer hover:underline ${
                              ev.isGoldName ? 'text-amber-300' : 'text-[#EA843D]'
                            }`}
                          >
                            {ev.username}
                          </button>
                          {ev.rankBadge && (
                            <>
                              <span aria-hidden="true"> · </span>
                              <span className="text-[#B8B4AC]">{ev.rankBadge}</span>
                            </>
                          )}
                          {ev.isBoostedInPopping && (
                            <>
                              <span aria-hidden="true"> · </span>
                              <span className="text-[#0EA5FF] font-semibold">Boosted</span>
                            </>
                          )}
                          <span aria-hidden="true"> · </span>
                          <span>{formatPopTimestamp(ev.poppedAt)}</span>
                          <span aria-hidden="true"> · </span>
                          <span className="text-[#EA843D] font-semibold">
                            {trackPopCount} POP{trackPopCount === 1 ? '' : 's'}
                          </span>
                        </p>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => void handlePopTrack(trackObj)}
                      disabled={poppingTrackId === ev.trackId}
                      aria-label={`POP ${ev.title}`}
                      className="inline-flex items-center gap-1 min-h-[34px] px-2.5 py-1 rounded-lg bg-white/[0.06] hover:bg-[#EA843D] text-white hover:text-[#050507] border border-white/10 text-[11px] font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors disabled:opacity-50"
                    >
                      <Flame className="w-3 h-3" />
                      <span>POP</span>
                    </button>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="space-y-2 max-h-[340px] overflow-y-auto pr-1 flex-1">
              {popQueueTracks.map((track, idx) => {
                const isCurrent = activeJamendoTrackId === track.id;
                const isPlayingThis = isCurrent && playbackStatus === 'playing';
                const isLoadingThis = isCurrent && playbackStatus === 'loading';
                const count = popCounts[track.id] ?? 1;

                return (
                  <div
                    key={track.id}
                    className={`rounded-xl px-3 py-2 border flex items-center justify-between gap-3 transition-colors ${
                      isCurrent
                        ? 'bg-[#EA843D]/12 border-[#EA843D]/70'
                        : 'bg-[#06070A] border-white/10 hover:border-white/25'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => onPlayTrack(track, popQueueTracks)}
                      className="flex items-center gap-3 min-w-0 flex-1 text-left cursor-pointer"
                    >
                      <span className="font-data text-xs font-semibold text-[#8E8B84] tabular-nums w-5 shrink-0">
                        {String(idx + 1).padStart(2, '0')}
                      </span>
                      <span
                        className={`w-7 h-7 rounded-full inline-flex items-center justify-center shrink-0 ${
                          isPlayingThis
                            ? 'bg-[#EA843D] text-[#050507]'
                            : 'bg-white/10 text-white'
                        }`}
                      >
                        {isLoadingThis ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : isPlayingThis ? (
                          <Pause className="w-3 h-3 fill-current" />
                        ) : (
                          <Play className="w-3 h-3 fill-current translate-x-[0.5px]" />
                        )}
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2 min-w-0">
                          <p className="text-xs sm:text-sm font-semibold text-white truncate">
                            {track.title}
                          </p>
                        </div>
                        <p className="text-[11px] text-[#9E9B92] truncate">
                          {track.artistName} · {formatDurationSec(track.durationSec)}
                        </p>
                      </div>
                    </button>

                    <span className="font-data text-[11px] font-semibold text-[#EA843D] tabular-nums shrink-0">
                      {count} POP{count === 1 ? '' : 's'}
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Right: POP Ranking Top 10 */}
        <section
          aria-labelledby="pop-ranking-heading"
          className="rounded-2xl bg-[#0A0C12] border border-white/10 p-5 sm:p-6 flex flex-col justify-between gap-4 shadow-[0_18px_46px_-22px_rgba(0,0,0,0.85)]"
        >
          <div className="flex items-center justify-between gap-3 pb-3 border-b border-white/10">
            <div>
              <h4
                id="pop-ranking-heading"
                className="text-base sm:text-lg font-extrabold text-white flex items-center gap-2"
              >
                <Trophy className="w-4 h-4 text-[#EA843D]" aria-hidden="true" />
                <span>POP Ranking · Top 10</span>
              </h4>
              <p className="text-xs text-[#8E8B84] mt-0.5">
                Most popped Free Library tracks ranked by total POPs
              </p>
            </div>

            {top10PlayableQueue.length > 0 && (
              <button
                type="button"
                onClick={() => onPlayTrack(top10PlayableQueue[0], top10PlayableQueue)}
                className="inline-flex items-center gap-1.5 min-h-[32px] px-3 py-1 rounded-lg bg-[#EA843D] hover:bg-[#F39652] text-[#050507] text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors"
              >
                <Play className="w-3 h-3 fill-current" />
                <span>Play Top 10</span>
              </button>
            )}
          </div>

          {popLoading ? (
            <div className="space-y-2 flex-1">
              {Array.from({ length: 5 }).map((_, idx) => (
                <div key={idx} className="h-12 rounded-xl bg-white/[0.04] animate-pulse" />
              ))}
            </div>
          ) : visiblePopTop10.length === 0 ? (
            <div className="flex-1 flex flex-col items-center justify-center text-center py-8 px-4">
              <Trophy className="w-6 h-6 text-[#EA843D] mb-2" aria-hidden="true" />
              <p className="text-sm font-semibold text-white">Top 10 Leaderboard Empty</p>
              <p className="text-xs text-[#8E8B84] mt-1 max-w-xs">
                Songs climb the Top 10 automatically as listeners POP tracks in Free Library.
              </p>
            </div>
          ) : (
            <ol className="space-y-2 max-h-[340px] overflow-y-auto pr-1 flex-1">
              {visiblePopTop10.map((entry, idx) => {
                const trackObj = popRecordToJamendoTrack(entry);
                const canPlayAudio = Boolean(trackObj.audioUrl?.trim());
                const isCurrent = activeJamendoTrackId === entry.trackId;
                const isPlayingThis = isCurrent && playbackStatus === 'playing';
                const isLoadingThis = isCurrent && playbackStatus === 'loading';

                return (
                  <li
                    key={entry.trackId}
                    className={`rounded-xl px-3 py-2 border flex items-center justify-between gap-2.5 transition-colors ${
                      isCurrent
                        ? 'bg-[#EA843D]/12 border-[#EA843D]/70'
                        : 'bg-[#06070A] border-white/10 hover:border-white/25'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0 flex-1">
                      <span
                        className={`font-data text-xs font-bold tabular-nums w-6 text-center shrink-0 ${
                          idx < 3 ? 'text-[#EA843D]' : 'text-[#8E8B84]'
                        }`}
                      >
                        {String(idx + 1).padStart(2, '0')}
                      </span>

                      <LibraryTrackArtwork
                        src={entry.imageUrl}
                        alt={`${entry.title} by ${entry.artistName}`}
                        isCurrent={isCurrent}
                        isPlaying={isPlayingThis}
                        isLoading={isLoadingThis}
                        canPlay={canPlayAudio}
                        sizeClass="w-10 h-10"
                        onToggle={() => onPlayTrack(trackObj, top10PlayableQueue)}
                      />

                      {canPlayAudio ? (
                        <button
                          type="button"
                          onClick={() => onPlayTrack(trackObj, top10PlayableQueue)}
                          className="min-w-0 flex-1 text-left cursor-pointer"
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <p className="text-xs sm:text-sm font-semibold text-white truncate">
                              {entry.title}
                            </p>
                          </div>
                          <p className="text-[11px] text-[#9E9B92] truncate">
                            {entry.artistName} · Last by {entry.lastPoppedBy}
                          </p>
                        </button>
                      ) : (
                        <div className="min-w-0 flex-1 text-left">
                          <div className="flex items-center gap-2 min-w-0">
                            <p className="text-xs sm:text-sm font-semibold text-white truncate">
                              {entry.title}
                            </p>
                          </div>
                          <p className="text-[11px] text-[#9E9B92] truncate">
                            {entry.artistName} · Last by {entry.lastPoppedBy}
                          </p>
                        </div>
                      )}
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <span className="font-data text-xs font-bold text-[#EA843D] tabular-nums">
                        {entry.popCount} POP{entry.popCount === 1 ? '' : 's'}
                      </span>
                      <button
                        type="button"
                        onClick={() => void handlePopTrack(trackObj)}
                        disabled={poppingTrackId === entry.trackId}
                        aria-label={`POP ${entry.title}`}
                        className="inline-flex items-center gap-1 min-h-[32px] px-2.5 py-1 rounded-lg bg-[#EA843D]/15 hover:bg-[#EA843D] text-[#EA843D] hover:text-[#050507] border border-[#EA843D]/40 text-[11px] font-semibold whitespace-nowrap cursor-pointer transition-colors disabled:opacity-50"
                      >
                        <Flame className="w-3 h-3" />
                        <span>POP</span>
                      </button>
                    </div>
                  </li>
                );
              })}
            </ol>
          )}
        </section>
      </div>

      {/* Interactive Genre Filter Controls */}
      <div
        className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1"
        role="group"
        aria-label="Filter Jamendo songs by genre"
      >
        {GENRE_FILTERS.map((genre) => {
          const active = selectedGenre === genre.id;
          return (
            <button
              key={genre.id}
              type="button"
              onClick={() => setSelectedGenre(genre.id)}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold cursor-pointer whitespace-nowrap shrink-0 transition-colors border ${
                active
                  ? 'bg-[#EA843D] text-[#050507] border-[#EA843D]'
                  : 'bg-[#0A0C12] text-[#A8A49B] hover:text-white border-white/10 hover:border-white/25'
              }`}
            >
              {genre.label}
            </button>
          );
        })}
      </div>

      {/* Track Results States */}
      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4" aria-busy="true">
          {Array.from({ length: 6 }).map((_, idx) => (
            <div
              key={idx}
              className="rounded-2xl bg-[#0A0C12] border border-white/10 p-4 flex items-center gap-4 animate-pulse"
            >
              <div className="w-16 h-16 rounded-xl bg-white/[0.06] shrink-0" />
              <div className="flex-1 min-w-0 space-y-2">
                <div className="h-4 w-3/5 rounded bg-white/10" />
                <div className="h-3 w-2/5 rounded bg-white/[0.06]" />
                <div className="h-8 w-40 rounded-lg bg-white/[0.06]" />
              </div>
            </div>
          ))}
        </div>
      ) : errorMsg ? (
        <div className="rounded-2xl bg-[#0A0C12] border border-rose-500/35 p-8 text-center space-y-3">
          <p className="text-sm font-semibold text-white">{errorMsg}</p>
          <button
            type="button"
            onClick={() => setRetryTick((n) => n + 1)}
            className="inline-flex items-center gap-2 min-h-[38px] px-4 py-1.5 rounded-xl bg-[#EA843D] hover:bg-[#F39652] text-[#050507] text-xs font-semibold cursor-pointer transition-colors"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Retry Free Library Search</span>
          </button>
        </div>
      ) : visibleTracks.length === 0 ? (
        <div className="rounded-2xl bg-[#0A0C12] border border-white/10 p-10 text-center space-y-3">
          <Sparkles className="w-6 h-6 text-[#EA843D] mx-auto" aria-hidden="true" />
          <p className="text-base font-semibold text-white">No matching free tracks found</p>
          <p className="text-xs text-[#8E8B84]">
            Try a different artist, mood, or reset the genre filter.
          </p>
          <button
            type="button"
            onClick={() => {
              setSearchInput('');
              setDebouncedQuery('');
              setSelectedGenre('all');
            }}
            className="inline-flex items-center gap-2 min-h-[38px] px-4 py-1.5 rounded-xl bg-[#EA843D] hover:bg-[#F39652] text-[#050507] text-xs font-semibold cursor-pointer transition-colors"
          >
            Reset Filters
          </button>
        </div>
      ) : (
        <div className="space-y-5">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {visibleTracks.map((track) => {
              const canPlayAudio = Boolean(track.audioUrl?.trim());
              const playableTracks = visibleTracks.filter((t) => Boolean(t.audioUrl?.trim()));
              const isCurrent = activeJamendoTrackId === track.id;
              const isPlayingThis = isCurrent && playbackStatus === 'playing';
              const isLoadingThis = isCurrent && playbackStatus === 'loading';
              const popCount = popCounts[track.id] ?? 0;
              const isPopping = poppingTrackId === track.id;
              const justPopped = recentPoppedId === track.id;

              return (
                <article
                  key={track.id}
                  className={`rounded-2xl p-4 sm:p-5 border transition-colors flex flex-col justify-between gap-4 shadow-[0_14px_38px_-22px_rgba(0,0,0,0.8)] ${
                    isCurrent
                      ? 'bg-[#0C1018] border-[#EA843D]/70'
                      : 'bg-[#0A0C12] border-white/10 hover:border-white/25'
                  }`}
                >
                  <div className="flex items-start gap-3.5 min-w-0">
                    <LibraryTrackArtwork
                      src={track.imageUrl}
                      alt={`${track.title} by ${track.artistName}`}
                      isCurrent={isCurrent}
                      isPlaying={isPlayingThis}
                      isLoading={isLoadingThis}
                      canPlay={canPlayAudio}
                      onToggle={() => onPlayTrack(track, playableTracks)}
                    />

                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0 flex-1">
                          <h4 className="text-[15px] font-bold text-white truncate">
                            {track.title}
                          </h4>
                          <span className="font-data text-[9px] font-bold uppercase tracking-[0.06em] px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 shrink-0">
                            FULL
                          </span>
                        </div>
                        <span className="font-data text-[11px] font-semibold text-[#EA843D] tabular-nums shrink-0">
                          {popCount} POP{popCount === 1 ? '' : 's'}
                        </span>
                      </div>

                      <p className="text-xs font-medium text-[#B8B4AC] truncate mt-0.5">
                        {track.artistName}
                      </p>

                      {/* Clean Vibe / Genre Tag + Duration */}
                      <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-[#8E8B84] mt-1.5 font-data tabular-nums">
                        {track.genres.length > 0 ? (
                          <span className="font-sans capitalize truncate max-w-[140px]">
                            {track.genres.slice(0, 2).join(', ')}
                          </span>
                        ) : (
                          <span className="font-sans truncate max-w-[160px]">
                            {track.albumName}
                          </span>
                        )}
                        <span aria-hidden="true">·</span>
                        <span>{formatDurationSec(track.durationSec)}</span>
                      </div>
                    </div>
                  </div>

                  {/* Single-Line Actions: Play Full Song (only when audioUrl exists) + POP + Download MP3 */}
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-white/10">
                    <div className="flex items-center gap-2">
                      {canPlayAudio && (
                        <button
                          type="button"
                          onClick={() => onPlayTrack(track, playableTracks)}
                          className={`inline-flex items-center gap-1.5 min-h-[38px] px-3.5 py-1.5 rounded-xl text-xs font-semibold cursor-pointer whitespace-nowrap shrink-0 transition-colors ${
                            isPlayingThis
                              ? 'bg-[#EA843D] text-[#050507]'
                              : 'bg-white/10 hover:bg-[#EA843D] text-white hover:text-[#050507]'
                          }`}
                        >
                          {isLoadingThis ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : isPlayingThis ? (
                            <Pause className="w-3.5 h-3.5 fill-current" />
                          ) : (
                            <Play className="w-3.5 h-3.5 fill-current" />
                          )}
                          <span>
                            {isLoadingThis
                              ? 'Loading'
                              : isPlayingThis
                                ? 'Pause'
                                : 'Play Full Song'}
                          </span>
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => void handlePopTrack(track)}
                        disabled={isPopping}
                        aria-label={`POP ${track.title} (current POP count ${popCount})`}
                        className={`inline-flex items-center gap-1.5 min-h-[38px] px-3.5 py-1.5 rounded-xl text-xs font-semibold cursor-pointer whitespace-nowrap shrink-0 transition-colors border disabled:opacity-60 ${
                          justPopped
                            ? 'bg-[#EA843D] text-[#050507] border-[#EA843D]'
                            : 'bg-[#06070A] hover:bg-[#EA843D] text-[#F4F2EE] hover:text-[#050507] border-white/12 hover:border-[#EA843D]'
                        }`}
                      >
                        {isPopping ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Flame className="w-3.5 h-3.5" />
                        )}
                        <span className="font-data tabular-nums">
                          {justPopped ? `Popped · ${popCount}` : `POP · ${popCount}`}
                        </span>
                      </button>
                    </div>

                    {track.downloadAllowed ? (
                      <OfflineDownloadButton
                        target={{ kind: 'jamendo', track }}
                        darkSurface={false}
                      />
                    ) : (
                      <span className="text-[11px] text-[#8E8B84]">
                        Stream only
                      </span>
                    )}
                  </div>
                </article>
              );
            })}
          </div>

          {hasMore && (
            <div className="flex justify-center pt-1">
              <button
                type="button"
                onClick={() => void handleLoadMore()}
                disabled={loadingMore}
                className="inline-flex items-center gap-2 min-h-[40px] px-5 py-2 rounded-xl bg-[#0A0C12] hover:bg-[#EA843D] border border-white/15 text-xs font-semibold text-white hover:text-[#050507] cursor-pointer disabled:opacity-50 transition-colors"
              >
                {loadingMore && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>{loadingMore ? 'Loading more...' : 'Load More Free Songs'}</span>
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
