import {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type RefObject,
} from 'react';
import {
  Download,
  ExternalLink,
  Film,
  Headphones,
  Link2,
  ListMusic,
  Loader2,
  Pause,
  Play,
  Radio,
  Repeat,
  Repeat1,
  Shuffle,
  SkipBack,
  SkipForward,
  Upload,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import type { JamendoTrack } from '../../types/jamendo';
import type { LiveBeatsSong } from '../../types/beatsLive';
import type { OnTheRadarUploadTrack } from '../../types/radarUpload';
import type {
  OrbPlaybackStatus,
  OrbSyncMode,
  SonicTrackItem,
  SpotifyConnectionStatus,
  TrackPlayMode,
  WebAudioSourceKind,
} from '../../types/sonicOrb';
import { WebAudioAnalyserEngine } from '../../utils/orbAudioSync';
import {
  getAudiobookOfflineTargetKey,
  resolveOfflineAudioBlobUrl,
} from '../../utils/offlineMusicEngine';
import { OfflineDownloadButton } from '../OfflineDownloadButton';
import { useAnibeatsAuth, type PendingPlaybackInfo } from '../../context/AnibeatsAuthContext';
import { parseSpotifyUrl } from '../../utils/spotify';
import {
  fetchSpotifyOembedMetadata,
  loadSpotifyIframeApi,
  spotifyUrlToUri,
  type SpotifyEmbedController,
} from '../../utils/spotifyEmbedApi';
import {
  loadYouTubeIframeApi,
  type YouTubePlayerInstance,
} from '../../utils/youtubeIframeApi';
import { findClientCatalogYoutubeId } from '../../utils/beatsCatalogLookup';
import {
  adjustStreamUrlForQuality,
  buildPlaySongCacheKey,
  extractVaultPlaylistId,
  getSavedAudioQuality,
  isLikelyGoodNetwork,
  preloadLiveSongThumbnail,
  resolveUnifiedPlayWithSessionCache,
  saveAudioQuality,
  warmAudioStreamRangeOnce,
  type AudioQualityMode,
  type CachedUnifiedPlayResponse,
  type CachedUnifiedSourceKey,
} from '../../utils/beatsClientCache';
import {
  markTrackResolvedExactPreview,
  resolveYoutubeIdInBrowser,
} from '../../utils/browserMusicApi';
import { fetchPodcastChaptersTranscriptInBrowser } from '../../utils/browserPodcastsApi';
import type {
  PodcastContinueItem,
  PodcastEpisodeItem,
} from '../../types/beatsPodcasts';
import {
  getEpisodeResumeSeconds,
  getLocalContinueListening,
  getLocalPodcastQueue,
  getStoredPodcastSpeed,
  PODCAST_PLAYBACK_RATES,
  resolveOfflineEpisodeObjectUrl,
  resolvePodcastPlayUrl,
  saveLocalEpisodeProgress,
  setLocalPodcastQueue,
  setStoredPodcastSpeed,
  syncPodcastProgressRemote,
  type PodcastPlaybackRate,
  type ResolvedPodcastPlayUrl,
} from '../../utils/podcastStorage';
import {
  AUDIOBOOK_SPEEDS,
  type AudiobookBookmark,
  type AudiobookChapter,
  type AudiobookDetail,
  type AudiobookProgressItem,
  type AudiobookSleepTimerMode,
  type AudiobookSpeed,
} from '../../types/audiobooks';
import { buildAudiobookStreamProxyUrl } from '../../utils/audiobookStorage';
import { SonicOrbCanvas } from '../three/SonicOrbCanvas';

export type RepeatMode = 'off' | 'queue' | 'track';

export interface YouTubeCatalogTrackInput {
  id: string;
  title: string;
  artist: string;
  youtubeVideoId: string;
  roomLabel: string;
  vibe?: string;
  year?: number;
}

export type UnifiedClientSourceKey = CachedUnifiedSourceKey;
type UnifiedPlayApiResponse = CachedUnifiedPlayResponse;

interface UnifiedPlayTarget {
  id: string;
  title: string;
  artist: string;
  room?: string;
  vibe?: string;
  youtubeId?: string;
  playlistId?: string;
  durationSec?: number;
}

export interface BeatsPlayerSnapshot {
  status: OrbPlaybackStatus;
  playbackMessage?: string | null;
  playbackSourceLabel?: string | null;
  exactFullNotFound?: boolean;
  resolvedSourceKey?: UnifiedClientSourceKey | 'mp3';
  playbackFailed?: boolean;
  audioQuality: AudioQualityMode;
  activeBitrateKbps?: number;
  fastStartActive?: boolean;
  isBuffering?: boolean;
  activeMode: TrackPlayMode;
  positionMs: number;
  durationMs: number;
  shuffleEnabled: boolean;
  repeatMode: RepeatMode;
  volume: number;
  muted: boolean;
  canSeek: boolean;
  artworkUrl?: string;
  displayTitle: string;
  displayArtist: string;
  displayCollection: string;
  artistCredit?: string;
  creditUrl?: string;
  jamendoTrackId?: string;
  freeLibrarySource?: 'jamendo' | 'audius';
  radarUploadId?: string;
  youtubeTrackId?: string;
  liveSongId?: string;
  liveCredit?: string;
  liveRoomKey?: string;
  downloadUrl?: string;
  licenseUrl?: string;
  licenseLabel?: string;
  spotifyUrl?: string;
  mp3Url?: string;
  previewUrl?: string;
  youtubeVideoId?: string;
  failedYoutubeIds: string[];
  anibeatsSource: 'mp3' | 'youtube-audio' | 'spotify-preview' | 'none';
  canPlayAnibeats: boolean;
  spotifyStatus: SpotifyConnectionStatus;
  isLocalAudioMode: boolean;
  trackIndex: number;
  queueLength: number;
  isPodcast?: boolean;
  podcastEpisode?: PodcastEpisodeItem | null;
  podcastQueue?: PodcastEpisodeItem[];
  playbackRate?: PodcastPlaybackRate;
  podcastClipRange?: { startSec: number; endSec: number } | null;
  isAudiobook?: boolean;
  audiobookBook?: AudiobookDetail | null;
  audiobookChapterIndex?: number;
  audiobookChapter?: AudiobookChapter | null;
  audiobookSpeed?: AudiobookSpeed;
  audiobookSleepTimerMode?: AudiobookSleepTimerMode;
  audiobookSleepRemainingSec?: number | null;
}

export interface BeatsSonicPlayerHandle {
  togglePlay: () => void;
  playTrack: (trackId: string) => void;
  ensurePlayTrack: (trackId: string) => void;
  playTrackWithMode: (trackId: string, mode: TrackPlayMode) => void;
  playJamendoTrack: (track: JamendoTrack, queue?: JamendoTrack[]) => void;
  enqueueJamendoTrack: (track: JamendoTrack) => void;
  playRadarUpload: (track: OnTheRadarUploadTrack, queue?: OnTheRadarUploadTrack[]) => void;
  enqueueRadarUpload: (track: OnTheRadarUploadTrack) => void;
  playYouTubeCatalogTrack: (
    track: YouTubeCatalogTrackInput,
    queue?: YouTubeCatalogTrackInput[]
  ) => void;
  playLiveSong: (song: LiveBeatsSong, queue?: LiveBeatsSong[]) => void;
  enqueueLiveSong: (song: LiveBeatsSong) => void;
  appendLiveSongs?: (songs: LiveBeatsSong[]) => void;
  playPodcastEpisode?: (
    episode: PodcastEpisodeItem,
    queue?: PodcastEpisodeItem[],
    startSecOverride?: number,
    clipEndSec?: number
  ) => void;
  enqueuePodcastEpisode?: (episode: PodcastEpisodeItem) => void;
  removePodcastQueueItem?: (episodeId: string) => void;
  reorderPodcastQueue?: (fromIndex: number, toIndex: number) => void;
  preloadPodcastEpisodes?: (episodes: PodcastEpisodeItem[]) => void;
  playAudiobookChapter?: (
    book: AudiobookDetail,
    chapterIndex: number,
    startSecOverride?: number,
    savedSpeed?: AudiobookSpeed
  ) => void;
  setAudiobookSpeed?: (speed: AudiobookSpeed) => void;
  cycleAudiobookSpeed?: () => void;
  setAudiobookSleepTimer?: (mode: AudiobookSleepTimerMode) => void;
  skipBySeconds?: (deltaSec: number) => void;
  cyclePlaybackRate?: () => void;
  preloadLiveSong?: (song: LiveBeatsSong) => void;
  preloadSongsBatch?: (songs: LiveBeatsSong[]) => void;
  cycleQuality?: () => void;
  setQuality?: (quality: AudioQualityMode) => void;
  retryCurrentTrack?: () => void;
  handleYoutubeError: (videoId?: string) => void;
  setMode: (mode: TrackPlayMode) => void;
  pauseAll: () => void;
  nextTrack: () => void;
  prevTrack: () => void;
  seekMs: (ms: number) => void;
  toggleShuffle: () => void;
  cycleRepeat: () => void;
  setVolumeLevel: (vol: number) => void;
  toggleMute: () => void;
  toggleQueueDrawer: () => void;
  toggleSpotifyDock: () => void;
}

interface BeatsSonicPlayerProps {
  queue: SonicTrackItem[];
  activeTrackId: string;
  podcastUsername?: string;
  onPodcastProgressSaved?: (list: PodcastContinueItem[]) => void;
  onAudiobookProgress?: (item: AudiobookProgressItem) => void;
  onAudiobookPauseBookmark?: (bookmark: AudiobookBookmark) => void;
  onAudiobookSpeedChanged?: (bookId: string, speed: AudiobookSpeed) => void;
  spotifyEmbedHostRef: RefObject<HTMLDivElement | null>;
  youtubeAudioHostRef: RefObject<HTMLDivElement | null>;
  onSelectTrack: (trackId: string) => void;
  onStateChange?: (snapshot: BeatsPlayerSnapshot) => void;
  onLiveTrackSkippedEarly?: (song: LiveBeatsSong, playedSec: number) => void;
  onLiveQueueRunningLow?: (remainingCount: number, currentSong: LiveBeatsSong) => void;
}

function formatMs(ms: number): string {
  if (!Number.isFinite(ms) || ms <= 0) return '0:00';
  const totalSec = Math.floor(ms / 1000);
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return `${mins}:${String(secs).padStart(2, '0')}`;
}

function isValidYoutubeVideoId(raw?: string | null): raw is string {
  return typeof raw === 'string' && /^[A-Za-z0-9_-]{11}$/.test(raw.trim());
}

function safeSpotifyCall(fn: () => unknown): void {
  try {
    Promise.resolve(fn()).catch(() => {});
  } catch {
    // ignore synchronous Spotify controller error
  }
}

function clearAudioElement(audio: HTMLAudioElement | null): void {
  if (!audio) return;
  audio.pause();
  if (audio.hasAttribute('src')) {
    audio.removeAttribute('src');
  }
}

function extractVaultPlaylistIdFromSongId(songId?: string): string | undefined {
  return extractVaultPlaylistId(songId);
}

function areSnapshotsEqual(a: BeatsPlayerSnapshot | null, b: BeatsPlayerSnapshot): boolean {
  if (!a) return false;
  if (
    a.status !== b.status ||
    a.playbackMessage !== b.playbackMessage ||
    a.playbackSourceLabel !== b.playbackSourceLabel ||
    a.exactFullNotFound !== b.exactFullNotFound ||
    a.resolvedSourceKey !== b.resolvedSourceKey ||
    a.playbackFailed !== b.playbackFailed ||
    a.audioQuality !== b.audioQuality ||
    a.activeBitrateKbps !== b.activeBitrateKbps ||
    a.fastStartActive !== b.fastStartActive ||
    a.isBuffering !== b.isBuffering ||
    a.activeMode !== b.activeMode ||
    Math.floor(a.positionMs / 250) !== Math.floor(b.positionMs / 250) ||
    a.durationMs !== b.durationMs ||
    a.shuffleEnabled !== b.shuffleEnabled ||
    a.repeatMode !== b.repeatMode ||
    a.volume !== b.volume ||
    a.muted !== b.muted ||
    a.canSeek !== b.canSeek ||
    a.artworkUrl !== b.artworkUrl ||
    a.displayTitle !== b.displayTitle ||
    a.displayArtist !== b.displayArtist ||
    a.displayCollection !== b.displayCollection ||
    a.artistCredit !== b.artistCredit ||
    a.creditUrl !== b.creditUrl ||
    a.jamendoTrackId !== b.jamendoTrackId ||
    a.freeLibrarySource !== b.freeLibrarySource ||
    a.radarUploadId !== b.radarUploadId ||
    a.youtubeTrackId !== b.youtubeTrackId ||
    a.liveSongId !== b.liveSongId ||
    a.liveCredit !== b.liveCredit ||
    a.liveRoomKey !== b.liveRoomKey ||
    a.downloadUrl !== b.downloadUrl ||
    a.licenseUrl !== b.licenseUrl ||
    a.licenseLabel !== b.licenseLabel ||
    a.spotifyUrl !== b.spotifyUrl ||
    a.mp3Url !== b.mp3Url ||
    a.previewUrl !== b.previewUrl ||
    a.youtubeVideoId !== b.youtubeVideoId ||
    a.anibeatsSource !== b.anibeatsSource ||
    a.canPlayAnibeats !== b.canPlayAnibeats ||
    a.spotifyStatus !== b.spotifyStatus ||
    a.isLocalAudioMode !== b.isLocalAudioMode ||
    a.trackIndex !== b.trackIndex ||
    a.queueLength !== b.queueLength ||
    a.isPodcast !== b.isPodcast ||
    a.podcastEpisode?.id !== b.podcastEpisode?.id ||
    a.podcastQueue?.length !== b.podcastQueue?.length ||
    a.playbackRate !== b.playbackRate ||
    a.podcastClipRange?.startSec !== b.podcastClipRange?.startSec ||
    a.podcastClipRange?.endSec !== b.podcastClipRange?.endSec ||
    a.isAudiobook !== b.isAudiobook ||
    a.audiobookBook?.id !== b.audiobookBook?.id ||
    a.audiobookChapterIndex !== b.audiobookChapterIndex ||
    a.audiobookChapter?.id !== b.audiobookChapter?.id ||
    a.audiobookSpeed !== b.audiobookSpeed ||
    a.audiobookSleepTimerMode !== b.audiobookSleepTimerMode ||
    a.audiobookSleepRemainingSec !== b.audiobookSleepRemainingSec ||
    a.failedYoutubeIds.length !== b.failedYoutubeIds.length
  ) {
    return false;
  }
  if (a.podcastQueue && b.podcastQueue) {
    for (let i = 0; i < a.podcastQueue.length; i++) {
      if (a.podcastQueue[i]?.id !== b.podcastQueue[i]?.id) return false;
    }
  }
  for (let i = 0; i < a.failedYoutubeIds.length; i++) {
    if (a.failedYoutubeIds[i] !== b.failedYoutubeIds[i]) return false;
  }
  return true;
}

const EMPTY_ORB_TRACK: SonicTrackItem = {
  id: 'anibeats-empty-idle',
  title: 'Pick a song to play',
  artist: '',
  collection: 'ANIBEATS',
  roomKey: 'rnb',
  roomLabel: 'BEATS',
  platform: 'Spotify',
  openLinkUrl: '',
  durationMs: 0,
  energyProfile: { bpm: 92, warmth: 0.55, depth: 0.6 },
};

function youtubeCatalogToSonicItem(track: YouTubeCatalogTrackInput): SonicTrackItem {
  return {
    id: track.id,
    title: track.title,
    artist: track.artist,
    collection: `${track.roomLabel} · Watch on YouTube`,
    roomKey: 'rnb',
    roomLabel: track.roomLabel,
    platform: 'Spotify',
    openLinkUrl: '',
    youtubeVideoId: track.youtubeVideoId,
    artworkUrl: `https://i.ytimg.com/vi/${encodeURIComponent(track.youtubeVideoId)}/hqdefault.jpg`,
    durationMs: 0,
    energyProfile: { bpm: 102, warmth: 0.78, depth: 0.82 },
  };
}

function liveSongToSonicItem(song: LiveBeatsSong): SonicTrackItem {
  return {
    id: song.id,
    title: song.title,
    artist: song.artist,
    collection: `${song.vibe} · Live`,
    roomKey: song.room,
    roomLabel: song.room,
    platform: 'Spotify',
    spotifyUrl: song.isFreeLibraryPocket ? undefined : song.spotify_url,
    openLinkUrl: song.isFreeLibraryPocket ? '' : song.spotify_url || '',
    mp3Url: song.audio_url,
    previewUrl: song.preview_url,
    youtubeVideoId: song.isFreeLibraryPocket
      ? undefined
      : song.youtube_id || findClientCatalogYoutubeId(song.title, song.artist),
    artworkUrl:
      song.cover_url ||
      (!song.isFreeLibraryPocket && song.youtube_id
        ? `https://i.ytimg.com/vi/${encodeURIComponent(song.youtube_id)}/hqdefault.jpg`
        : undefined),
    durationMs: song.durationSec ? song.durationSec * 1000 : 0,
    energyProfile: { bpm: 104, warmth: 0.72, depth: 0.8 },
  };
}

export const BeatsSonicPlayer = forwardRef<BeatsSonicPlayerHandle, BeatsSonicPlayerProps>(
  function BeatsSonicPlayer(
    {
      queue,
      activeTrackId,
      podcastUsername = 'Baboucarr',
      onPodcastProgressSaved,
      onAudiobookProgress,
      onAudiobookPauseBookmark,
      onAudiobookSpeedChanged,
      spotifyEmbedHostRef,
      youtubeAudioHostRef,
      onSelectTrack,
      onStateChange,
      onLiveTrackSkippedEarly,
      onLiveQueueRunningLow,
    },
    ref
  ) {
    const { isAuthenticated, isAuthenticatedNow, requestAuthenticatedPlayback } = useAnibeatsAuth();
    const latestGateActionsRef = useRef<{
      isNonMusicActive: () => boolean;
      getCurrentMusicInfo: () => PendingPlaybackInfo;
      togglePlay: () => void;
      restartAndPlayCurrent: () => void;
      playExactLive: (song: LiveBeatsSong, mode: TrackPlayMode, nextQueue?: LiveBeatsSong[]) => void;
      playExactCurated: (track: SonicTrackItem, mode: TrackPlayMode) => void;
      playJamendoTrack: (track: JamendoTrack, nextQueue?: JamendoTrack[]) => void;
      playRadarUpload: (track: OnTheRadarUploadTrack, nextQueue?: OnTheRadarUploadTrack[]) => void;
      playYouTubeCatalogTrack: (
        track: YouTubeCatalogTrackInput,
        nextQueue?: YouTubeCatalogTrackInput[]
      ) => void;
      setMode: (mode: TrackPlayMode) => void;
      retryCurrentTrack: () => void;
      applyLocalAudioFile: (file: File) => void;
      applyCustomMp3: (track: SonicTrackItem, url: string) => void;
    } | null>(null);
    const onLiveTrackSkippedEarlyRef = useRef(onLiveTrackSkippedEarly);
    onLiveTrackSkippedEarlyRef.current = onLiveTrackSkippedEarly;
    const onLiveQueueRunningLowRef = useRef(onLiveQueueRunningLow);
    onLiveQueueRunningLowRef.current = onLiveQueueRunningLow;
    const onAudiobookProgressRef = useRef(onAudiobookProgress);
    onAudiobookProgressRef.current = onAudiobookProgress;
    const onAudiobookPauseBookmarkRef = useRef(onAudiobookPauseBookmark);
    onAudiobookPauseBookmarkRef.current = onAudiobookPauseBookmark;
    const onAudiobookSpeedChangedRef = useRef(onAudiobookSpeedChanged);
    onAudiobookSpeedChangedRef.current = onAudiobookSpeedChanged;
    const liveSongStartedAtMsRef = useRef<number>(0);
    const activeIndex = useMemo(() => {
      if (!activeTrackId) return -1;
      return queue.findIndex((item) => item.id === activeTrackId);
    }, [queue, activeTrackId]);

    const activeTrack: SonicTrackItem | undefined =
      activeIndex >= 0 ? queue[activeIndex] : undefined;

    // Active playback mode per track:
    // 1. 'anibeats' -> THIS song's youtube_id (main rooms), real mp3Url (Free Library / Uploads), or 30s previewUrl
    // 2. 'spotify'  -> Spotify preview + Open in Spotify button
    // 3. 'video'    -> YouTube video mini player inside ANIBEATS
    const [activeMode, setActiveMode] = useState<TrackPlayMode>('anibeats');
    const [anibeatsSource, setAnibeatsSource] = useState<
      'mp3' | 'youtube-audio' | 'spotify-preview' | 'none'
    >('none');
    const [spotifyUsingPreview, setSpotifyUsingPreview] = useState(false);
    const [isUsingCustomMp3, setIsUsingCustomMp3] = useState(false);
    const [status, setStatus] = useState<OrbPlaybackStatus>('idle');
    const [syncMode, setSyncMode] = useState<OrbSyncMode>('playback-sync');
    const [audioSourceKind, setAudioSourceKind] = useState<WebAudioSourceKind>('local-file');
    const [spotifyStatus, setSpotifyStatus] = useState<SpotifyConnectionStatus>('external-only');
    const [positionMs, setPositionMs] = useState(0);
    const [durationMs, setDurationMs] = useState(0);
    const [shuffleEnabled, setShuffleEnabled] = useState(false);
    const [repeatMode, setRepeatMode] = useState<RepeatMode>('queue');

    // Custom MP3 URL override, Jamendo Free Library, ON THE RADAR Uploads, & Watch on YouTube playback
    const [customMp3Urls, setCustomMp3Urls] = useState<Record<string, string>>({});
    const [mp3InputDraft, setMp3InputDraft] = useState('');
    const [activeJamendoTrack, setActiveJamendoTrack] = useState<JamendoTrack | null>(null);
    const [jamendoQueue, setJamendoQueue] = useState<JamendoTrack[]>([]);
    const [activeRadarUpload, setActiveRadarUpload] = useState<OnTheRadarUploadTrack | null>(null);
    const [radarQueue, setRadarQueue] = useState<OnTheRadarUploadTrack[]>([]);
    const [activeYouTubeTrack, setActiveYouTubeTrack] = useState<YouTubeCatalogTrackInput | null>(null);
    const [youtubeQueue, setYoutubeQueue] = useState<YouTubeCatalogTrackInput[]>([]);
    const [activeLiveSong, setActiveLiveSong] = useState<LiveBeatsSong | null>(null);
    const [liveSongQueue, setLiveSongQueue] = useState<LiveBeatsSong[]>([]);
    const [activePodcastEpisode, setActivePodcastEpisode] = useState<PodcastEpisodeItem | null>(null);
    const [podcastQueue, setPodcastQueue] = useState<PodcastEpisodeItem[]>(() =>
      getLocalPodcastQueue()
    );
    const [playbackRate, setPlaybackRate] = useState<PodcastPlaybackRate>(() =>
      getStoredPodcastSpeed()
    );
    const [podcastClipRange, setPodcastClipRange] = useState<{
      startSec: number;
      endSec: number;
    } | null>(null);
    const [activeAudiobook, setActiveAudiobook] = useState<AudiobookDetail | null>(null);
    const [activeAudiobookChapterIndex, setActiveAudiobookChapterIndex] = useState<number>(0);
    const [audiobookSpeed, setAudiobookSpeedState] = useState<AudiobookSpeed>(1);
    const [audiobookSleepTimerMode, setAudiobookSleepTimerModeState] =
      useState<AudiobookSleepTimerMode>('off');
    const [audiobookSleepRemainingSec, setAudiobookSleepRemainingSec] = useState<number | null>(
      null
    );

    // Clean unobtrusive trays toggled from the minimal bottom utility bar
    const [queueOpen, setQueueOpen] = useState(false);
    const [volumeOpen, setVolumeOpen] = useState(false);
    const [dockExpanded, setDockExpanded] = useState(false);
    const [trackChangeKey, setTrackChangeKey] = useState(0);
    const [audioNotice, setAudioNotice] = useState<string | null>(null);
    const musicOfflineBlobUrlRef = useRef<string | null>(null);

    // Artwork cache fetched from official Spotify oEmbed endpoint
    const [artworkMap, setArtworkMap] = useState<Record<string, string>>({});

    // Local non-DRM <audio> (Web Audio FFT) and Remote <audio>
    const [localAudioUrl, setLocalAudioUrl] = useState<string | null>(null);
    const [localAudioName, setLocalAudioName] = useState<string>('');
    const [volume, setVolume] = useState(1);
    const [muted, setMuted] = useState(false);

    const webAudioEngine = useMemo(() => new WebAudioAnalyserEngine(), []);
    const localAudioRef = useRef<HTMLAudioElement | null>(null);
    const mp3AudioRef = useRef<HTMLAudioElement | null>(null);
    const audioDeckARef = useRef<HTMLAudioElement | null>(null);
    const audioDeckBRef = useRef<HTMLAudioElement | null>(null);
    const upgradeAudioRef = useRef<HTMLAudioElement | null>(null);
    const activeDeckRef = useRef<'a' | 'b'>('a');
    const activeAudioSlotRef = useRef<'a' | 'b' | 'upgrade'>('a');
    const deckCrossfadeTimerRef = useRef<number | null>(null);
    const fileInputRef = useRef<HTMLInputElement | null>(null);

    // Single unified YouTube IFrame player (hidden in bottom bar for audio, expanded inside Now Playing for video)
    const ytAudioPlayerRef = useRef<YouTubePlayerInstance | null>(null);
    const ytAudioReadyRef = useRef(false);
    const ytAudioCreatingRef = useRef(false);
    const ytAudioPendingRef = useRef<{ videoId: string; autoPlay: boolean } | null>(null);
    const loadedYoutubeVideoIdRef = useRef<string | null>(null);
    const ytStallTimerRef = useRef<number | null>(null);
    const [failedYoutubeIds, setFailedYoutubeIds] = useState<string[]>([]);
    const failedYoutubeIdsRef = useRef<Set<string>>(new Set());
    const failedAudioUrlsRef = useRef<Set<string>>(new Set());
    const lastEmittedSnapshotRef = useRef<BeatsPlayerSnapshot | null>(null);

    const controllerRef = useRef<SpotifyEmbedController | null>(null);
    const spotifyReadyRef = useRef(false);
    const spotifyPlayingRef = useRef(false);
    const spotifyInitializingRef = useRef(false);
    const lastLoadedUriRef = useRef<string | null>(null);
    const pendingAutoPlayRef = useRef(false);
    const loadingResetTimerRef = useRef<number | null>(null);
    const trackEndedHandledRef = useRef(false);
    const handleNextRef = useRef<(autoSkip?: boolean) => void>(() => {});

    const activeTrackRef = useRef<SonicTrackItem | undefined>(activeTrack);
    activeTrackRef.current = activeTrack;
    const activeModeRef = useRef<TrackPlayMode>(activeMode);
    activeModeRef.current = activeMode;
    const anibeatsSourceRef = useRef<'mp3' | 'youtube-audio' | 'spotify-preview' | 'none'>(anibeatsSource);
    anibeatsSourceRef.current = anibeatsSource;
    const spotifyUsingPreviewRef = useRef(spotifyUsingPreview);
    spotifyUsingPreviewRef.current = spotifyUsingPreview;
    const volumeRef = useRef(volume);
    volumeRef.current = volume;
    const mutedRef = useRef(muted);
    mutedRef.current = muted;
    const activeJamendoTrackRef = useRef<JamendoTrack | null>(activeJamendoTrack);
    activeJamendoTrackRef.current = activeJamendoTrack;
    const jamendoQueueRef = useRef<JamendoTrack[]>(jamendoQueue);
    jamendoQueueRef.current = jamendoQueue;
    const activeRadarUploadRef = useRef<OnTheRadarUploadTrack | null>(activeRadarUpload);
    activeRadarUploadRef.current = activeRadarUpload;
    const radarQueueRef = useRef<OnTheRadarUploadTrack[]>(radarQueue);
    radarQueueRef.current = radarQueue;
    const activeYouTubeTrackRef = useRef<YouTubeCatalogTrackInput | null>(activeYouTubeTrack);
    activeYouTubeTrackRef.current = activeYouTubeTrack;
    const youtubeQueueRef = useRef<YouTubeCatalogTrackInput[]>(youtubeQueue);
    youtubeQueueRef.current = youtubeQueue;
    const activeLiveSongRef = useRef<LiveBeatsSong | null>(activeLiveSong);
    activeLiveSongRef.current = activeLiveSong;
    const liveSongQueueRef = useRef<LiveBeatsSong[]>(liveSongQueue);
    liveSongQueueRef.current = liveSongQueue;
    const activePodcastEpisodeRef = useRef<PodcastEpisodeItem | null>(activePodcastEpisode);
    activePodcastEpisodeRef.current = activePodcastEpisode;
    const podcastQueueRef = useRef<PodcastEpisodeItem[]>(podcastQueue);
    podcastQueueRef.current = podcastQueue;
    const playbackRateRef = useRef<PodcastPlaybackRate>(playbackRate);
    playbackRateRef.current = playbackRate;
    const podcastClipRangeRef = useRef<{ startSec: number; endSec: number } | null>(
      podcastClipRange
    );
    podcastClipRangeRef.current = podcastClipRange;
    const activeAudiobookRef = useRef<AudiobookDetail | null>(activeAudiobook);
    activeAudiobookRef.current = activeAudiobook;
    const activeAudiobookChapterIndexRef = useRef<number>(activeAudiobookChapterIndex);
    activeAudiobookChapterIndexRef.current = activeAudiobookChapterIndex;
    const audiobookSpeedRef = useRef<AudiobookSpeed>(audiobookSpeed);
    audiobookSpeedRef.current = audiobookSpeed;
    const audiobookSleepTimerModeRef = useRef<AudiobookSleepTimerMode>(audiobookSleepTimerMode);
    audiobookSleepTimerModeRef.current = audiobookSleepTimerMode;
    const audiobookSleepDeadlineMsRef = useRef<number | null>(null);
    const lastAudiobookProgressSyncMsRef = useRef<number>(0);
    const audiobookPreloadElRef = useRef<HTMLAudioElement | null>(null);
    const audiobookFallbackTriedRef = useRef<boolean>(false);
    const offlineBlobUrlRef = useRef<string | null>(null);
    const activePodcastResolvedRef = useRef<ResolvedPodcastPlayUrl | null>(null);
    const podcastRetryStageRef = useRef<number>(0);
    const lastPodcastProgressSyncMsRef = useRef<number>(0);
    const podcastUsernameRef = useRef<string>(podcastUsername);
    podcastUsernameRef.current = podcastUsername;
    const onPodcastProgressSavedRef = useRef(onPodcastProgressSaved);
    onPodcastProgressSavedRef.current = onPodcastProgressSaved;
    const repeatModeRef = useRef<RepeatMode>(repeatMode);
    repeatModeRef.current = repeatMode;
    const syncModeRef = useRef<OrbSyncMode>(syncMode);
    syncModeRef.current = syncMode;
    const audioSourceKindRef = useRef<WebAudioSourceKind>(audioSourceKind);
    audioSourceKindRef.current = audioSourceKind;
    const statusRef = useRef<OrbPlaybackStatus>(status);
    statusRef.current = status;
    const liveYtResolveAttemptedRef = useRef<Set<string>>(new Set());
    const consecutiveAutoSkipsRef = useRef(0);
    const [playbackFailed, setPlaybackFailed] = useState(false);
    const [manualStatusMessage, setManualStatusMessage] = useState<string | null>(null);
    const [statusPhaseMessage, setStatusPhaseMessage] = useState<string | null>(null);
    const [playbackSourceLabel, setPlaybackSourceLabel] = useState<string | null>(null);
    const [exactFullNotFound, setExactFullNotFound] = useState(false);
    const exactFullNotFoundRef = useRef(false);
    exactFullNotFoundRef.current = exactFullNotFound;
    const [resolvedSourceKey, setResolvedSourceKey] = useState<UnifiedClientSourceKey | 'mp3' | undefined>(undefined);
    const [resolvedStreamUrl, setResolvedStreamUrl] = useState<string>('');
    const [audioQuality, setAudioQuality] = useState<AudioQualityMode>(() => getSavedAudioQuality());
    const audioQualityRef = useRef<AudioQualityMode>(audioQuality);
    audioQualityRef.current = audioQuality;
    const [activeBitrateKbps, setActiveBitrateKbps] = useState<number | undefined>(undefined);
    const [fastStartActive, setFastStartActive] = useState(false);
    const [isBuffering, setIsBuffering] = useState(false);
    const fastStartTimerRef = useRef<number | null>(null);
    const playbackStartMeasuredForKeyRef = useRef<string | null>(null);
    const currentUnifiedMetaRef = useRef<{
      songKey: string;
      res: UnifiedPlayApiResponse;
      activeBitrate: number;
      upgraded: boolean;
      upgrading: boolean;
      nonce: number;
      measuredStartupMs: number | null;
    } | null>(null);
    const standbyPreloadTargetRef = useRef<{
      trackKey: string;
      streamUrl: string;
      res: UnifiedPlayApiResponse;
      bitrateKbps: number;
      deck: 'a' | 'b';
    } | null>(null);
    const playbackSourceLabelRef = useRef<string | null>(null);
    playbackSourceLabelRef.current = playbackSourceLabel;
    const resolvedSourceKeyRef = useRef<UnifiedClientSourceKey | 'mp3' | undefined>(undefined);
    resolvedSourceKeyRef.current = resolvedSourceKey;
    const activeUnifiedTargetRef = useRef<UnifiedPlayTarget | null>(null);
    const triedSourcesForTrackRef = useRef<Set<UnifiedClientSourceKey>>(new Set());
    const playRequestNonceRef = useRef(0);
    const unifiedPlayClientCacheRef = useRef<Map<string, UnifiedPlayApiResponse>>(new Map());
    const loadingStartMsRef = useRef<number | null>(null);
    const audioStallTimerRef = useRef<number | null>(null);
    const gaplessFadeTimerRef = useRef<number | null>(null);
    const gaplessTriggeredForIdRef = useRef<string | null>(null);
    const prefetchedLiveKeysRef = useRef<Set<string>>(new Set());

    const isLocalAudioMode = syncMode === 'web-audio-fft' && audioSourceKind === 'local-file';
    const isRadarUploadMode =
      activeMode === 'anibeats' && !isLocalAudioMode && !isUsingCustomMp3 && Boolean(activeRadarUpload);
    const isJamendoMode =
      activeMode === 'anibeats' &&
      !isLocalAudioMode &&
      !isUsingCustomMp3 &&
      !activeRadarUpload &&
      Boolean(activeJamendoTrack);
    const isLiveSongMode = Boolean(
      activeLiveSong &&
        !isLocalAudioMode &&
        !isRadarUploadMode &&
        !isJamendoMode &&
        !activeYouTubeTrack &&
        !isUsingCustomMp3
    );
    const isYouTubeCatalogMode = Boolean(
      activeYouTubeTrack &&
        !isLocalAudioMode &&
        !isRadarUploadMode &&
        !isJamendoMode &&
        (activeMode === 'video' || (activeMode === 'anibeats' && !isUsingCustomMp3))
    );
    const isPodcastMode = Boolean(
      activePodcastEpisode &&
        !isLocalAudioMode &&
        !isRadarUploadMode &&
        !isJamendoMode &&
        !isLiveSongMode &&
        !isYouTubeCatalogMode &&
        !isUsingCustomMp3
    );
    const activeAudiobookChapter = activeAudiobook
      ? activeAudiobook.chapters[activeAudiobookChapterIndex] ?? activeAudiobook.chapters[0] ?? null
      : null;
    const isAudiobookMode = Boolean(
      activeAudiobook &&
        activeAudiobookChapter &&
        !isLocalAudioMode &&
        !isRadarUploadMode &&
        !isJamendoMode &&
        !isLiveSongMode &&
        !isYouTubeCatalogMode &&
        !isPodcastMode &&
        !isUsingCustomMp3
    );
    const hasActiveSong = Boolean(
      (isLocalAudioMode && localAudioUrl) ||
        isAudiobookMode ||
        isPodcastMode ||
        isRadarUploadMode ||
        isJamendoMode ||
        isLiveSongMode ||
        isYouTubeCatalogMode ||
        activeTrack
    );

    const activeTrackIdSafe = activeTrack?.id ?? '';
    const effectiveMp3Url =
      resolvedStreamUrl ||
      (isUsingCustomMp3 && activeTrackIdSafe
        ? customMp3Urls[activeTrackIdSafe] || activeTrack?.mp3Url || ''
        : activeRadarUpload && activeMode === 'anibeats'
          ? activeRadarUpload.audioUrl
          : activeJamendoTrack && activeMode === 'anibeats'
            ? activeJamendoTrack.audioUrl
            : activeLiveSong && activeMode === 'anibeats'
              ? activeLiveSong.audio_url ||
                (anibeatsSource === 'spotify-preview' ? activeLiveSong.preview_url || '' : '')
              : activeMode === 'spotify' && spotifyUsingPreview
                ? activeTrack?.previewUrl || ''
                : (activeTrackIdSafe ? customMp3Urls[activeTrackIdSafe] : '') ||
                  activeTrack?.mp3Url ||
                  (anibeatsSource === 'spotify-preview' ? activeTrack?.previewUrl || '' : ''));

    const displayTrack: SonicTrackItem = useMemo(() => {
      if (syncMode === 'web-audio-fft' && audioSourceKind === 'local-file' && localAudioUrl) {
        return {
          ...(activeTrack ?? EMPTY_ORB_TRACK),
          id: `local-${localAudioName}`,
          title: localAudioName || 'Local Audio File',
          artist: 'Web Audio API · Live Frequency Spectrum',
          collection: 'Direct Frequency Analysis (FFT)',
          roomLabel: 'Web Audio FFT',
          energyProfile: { bpm: 100, warmth: 0.65, depth: 0.85 },
        };
      }
      if (isAudiobookMode && activeAudiobook && activeAudiobookChapter) {
        return {
          ...(activeTrack ?? EMPTY_ORB_TRACK),
          id: `ab-${activeAudiobook.id}-ch-${activeAudiobookChapter.sectionNumber}`,
          title: `${activeAudiobook.title} · Ch ${activeAudiobookChapter.sectionNumber}`,
          artist: activeAudiobook.author,
          collection: `Audiobook · ${activeAudiobookChapter.title}`,
          roomLabel: 'AUDIOBOOKS',
          artworkUrl: activeAudiobook.coverUrl || undefined,
          mp3Url: activeAudiobookChapter.audioUrlLight || activeAudiobookChapter.audioUrlHigh,
          youtubeVideoId: undefined,
          spotifyUrl: '',
          openLinkUrl: '',
          durationMs: (activeAudiobookChapter.durationSec || 0) * 1000,
          energyProfile: { bpm: 84, warmth: 0.74, depth: 0.65 },
        };
      }
      if (isPodcastMode && activePodcastEpisode) {
        return {
          ...(activeTrack ?? EMPTY_ORB_TRACK),
          id: `pod-${activePodcastEpisode.id}`,
          title: activePodcastEpisode.title,
          artist: activePodcastEpisode.podcastTitle,
          collection: `Podcast · ${activePodcastEpisode.podcastAuthor}`,
          roomLabel: 'PODCASTS',
          artworkUrl:
            activePodcastEpisode.artworkUrl || activePodcastEpisode.podcastArtworkUrl || undefined,
          mp3Url: activePodcastEpisode.audioUrl,
          youtubeVideoId: undefined,
          spotifyUrl: '',
          openLinkUrl: '',
          durationMs: (activePodcastEpisode.durationSec || 0) * 1000,
          energyProfile: { bpm: 88, warmth: 0.72, depth: 0.68 },
        };
      }
      if (isYouTubeCatalogMode && activeYouTubeTrack) {
        return youtubeCatalogToSonicItem(activeYouTubeTrack);
      }
      if (isLiveSongMode && activeLiveSong) {
        return liveSongToSonicItem(activeLiveSong);
      }
      if (activeMode === 'anibeats' && !isUsingCustomMp3 && activeRadarUpload) {
        return {
          ...(activeTrack ?? EMPTY_ORB_TRACK),
          id: `radar-upload-${activeRadarUpload.id}`,
          title: activeRadarUpload.title,
          artist: activeRadarUpload.artistName,
          collection: `${activeRadarUpload.genre} · ON THE RADAR`,
          roomLabel: 'ON THE RADAR',
          artworkUrl: activeRadarUpload.coverUrl || undefined,
          mp3Url: activeRadarUpload.audioUrl,
          youtubeVideoId: undefined,
          spotifyUrl: '',
          durationMs: activeRadarUpload.durationSec * 1000,
          energyProfile: { bpm: 104, warmth: 0.75, depth: 0.85 },
        };
      }
      if (activeMode === 'anibeats' && !isUsingCustomMp3 && activeJamendoTrack) {
        const freeSource =
          activeJamendoTrack.source === 'audius' ||
          activeJamendoTrack.id.startsWith('audius:')
            ? 'audius'
            : 'jamendo';
        return {
          ...(activeTrack ?? EMPTY_ORB_TRACK),
          id: `jamendo-${activeJamendoTrack.id}`,
          title: activeJamendoTrack.title,
          artist: activeJamendoTrack.artistName,
          collection:
            activeJamendoTrack.albumName ||
            (freeSource === 'audius'
              ? 'Free Library · Audius'
              : 'Free Library · Jamendo'),
          roomLabel: 'Free Library',
          artworkUrl: activeJamendoTrack.imageUrl || undefined,
          mp3Url: activeJamendoTrack.audioUrl,
          youtubeVideoId: undefined,
          spotifyUrl: '',
          openLinkUrl: '',
          durationMs: activeJamendoTrack.durationSec * 1000,
          energyProfile: { bpm: 105, warmth: 0.7, depth: 0.8 },
        };
      }
      return activeTrack ?? EMPTY_ORB_TRACK;
    }, [
      activeAudiobook,
      activeAudiobookChapter,
      activeJamendoTrack,
      activeLiveSong,
      activeMode,
      activePodcastEpisode,
      activeRadarUpload,
      activeTrack,
      activeYouTubeTrack,
      audioSourceKind,
      isAudiobookMode,
      isLiveSongMode,
      isPodcastMode,
      isUsingCustomMp3,
      isYouTubeCatalogMode,
      localAudioName,
      localAudioUrl,
      syncMode,
    ]);

    // Sync MP3 input draft when changing tracks
    useEffect(() => {
      setMp3InputDraft(effectiveMp3Url);
    }, [effectiveMp3Url]);

    // Fetch genuine album/track thumbnail from Spotify oEmbed for active track
    useEffect(() => {
      if (!activeTrack?.spotifyUrl) return;
      if (activeTrack.artworkUrl || artworkMap[activeTrack.id]) return;

      let cancelled = false;
      void fetchSpotifyOembedMetadata(activeTrack.spotifyUrl).then((meta) => {
        if (!cancelled && meta?.thumbnailUrl) {
          setArtworkMap((prev) =>
            prev[activeTrack.id] === meta.thumbnailUrl
              ? prev
              : {
                  ...prev,
                  [activeTrack.id]: meta.thumbnailUrl!,
                }
          );
        }
      });
      return () => {
        cancelled = true;
      };
    }, [activeTrack]);

    // Trigger gentle orb harmonic pulse on track change without resetting the 3D WebGL scene
    const prevTrackIdRef = useRef(activeTrack?.id);
    useEffect(() => {
      if (prevTrackIdRef.current !== activeTrack?.id) {
        prevTrackIdRef.current = activeTrack?.id;
        setTrackChangeKey((k) => k + 1);
        if (activeTrack) {
          setPositionMs(0);
          if (activeModeRef.current !== 'anibeats') {
            setDurationMs(activeTrack.durationMs ?? 0);
          }
        } else if (
          !activeJamendoTrackRef.current &&
          !activeRadarUploadRef.current &&
          !activeYouTubeTrackRef.current &&
          !activeLiveSongRef.current &&
          !activePodcastEpisodeRef.current
        ) {
          setPositionMs(0);
          setDurationMs(0);
        }
        trackEndedHandledRef.current = false;

        if (syncModeRef.current === 'web-audio-fft' && audioSourceKindRef.current === 'local-file') {
          localAudioRef.current?.pause();
          setSyncMode('playback-sync');
        }
      }
    }, [activeTrack]);

    // Dispose WebAudioContext & hidden YouTube audio player on unmount
    useEffect(() => {
      return () => {
        if (loadingResetTimerRef.current !== null) {
          window.clearTimeout(loadingResetTimerRef.current);
        }
        if (ytAudioPlayerRef.current) {
          try {
            ytAudioPlayerRef.current.destroy();
          } catch {
            // ignore
          }
          ytAudioPlayerRef.current = null;
        }
        ytAudioReadyRef.current = false;
        webAudioEngine.dispose();
      };
    }, [webAudioEngine]);

    useEffect(() => {
      return () => {
        if (localAudioUrl) {
          URL.revokeObjectURL(localAudioUrl);
        }
      };
    }, [localAudioUrl]);

    const clearYtStallTimer = useCallback(() => {
      if (ytStallTimerRef.current !== null) {
        window.clearTimeout(ytStallTimerRef.current);
        ytStallTimerRef.current = null;
      }
    }, []);

    const clearAudioStallTimer = useCallback(() => {
      if (audioStallTimerRef.current !== null) {
        window.clearTimeout(audioStallTimerRef.current);
        audioStallTimerRef.current = null;
      }
    }, []);

    const clearGaplessFade = useCallback(() => {
      if (gaplessFadeTimerRef.current !== null) {
        window.clearInterval(gaplessFadeTimerRef.current);
        gaplessFadeTimerRef.current = null;
      }
    }, []);

    const clearDeckCrossfade = useCallback(() => {
      if (deckCrossfadeTimerRef.current !== null) {
        window.clearInterval(deckCrossfadeTimerRef.current);
        deckCrossfadeTimerRef.current = null;
      }
    }, []);

    const clearFastStartTimer = useCallback(() => {
      if (fastStartTimerRef.current !== null) {
        window.clearTimeout(fastStartTimerRef.current);
        fastStartTimerRef.current = null;
      }
    }, []);

    const triggerFastStartBadge = useCallback(
      (measuredKey: string) => {
        if (playbackStartMeasuredForKeyRef.current === measuredKey) return;
        playbackStartMeasuredForKeyRef.current = measuredKey;
        const startTs = loadingStartMsRef.current;
        if (!startTs) return;
        const elapsed = Date.now() - startTs;
        if (currentUnifiedMetaRef.current && currentUnifiedMetaRef.current.measuredStartupMs === null) {
          currentUnifiedMetaRef.current.measuredStartupMs = elapsed;
        }
        if (elapsed <= 2000) {
          clearFastStartTimer();
          setFastStartActive(true);
          fastStartTimerRef.current = window.setTimeout(() => {
            setFastStartActive(false);
          }, 3000);
        }
      },
      [clearFastStartTimer]
    );

    const getAudioElForSlot = useCallback((slot: 'a' | 'b' | 'upgrade'): HTMLAudioElement | null => {
      if (slot === 'b') return audioDeckBRef.current;
      if (slot === 'upgrade') return upgradeAudioRef.current;
      return audioDeckARef.current;
    }, []);

    const setActiveAudioSlot = useCallback(
      (slot: 'a' | 'b' | 'upgrade') => {
        activeAudioSlotRef.current = slot;
        if (slot === 'a' || slot === 'b') {
          activeDeckRef.current = slot;
        }
        const el = getAudioElForSlot(slot);
        if (el) {
          mp3AudioRef.current = el;
        }
        return el;
      },
      [getAudioElForSlot]
    );

    const pauseAllHtmlAudioDecks = useCallback((exceptSlot?: 'a' | 'b' | 'upgrade') => {
      const slots: Array<{ slot: 'a' | 'b' | 'upgrade'; el: HTMLAudioElement | null }> = [
        { slot: 'a', el: audioDeckARef.current },
        { slot: 'b', el: audioDeckBRef.current },
        { slot: 'upgrade', el: upgradeAudioRef.current },
      ];
      for (const item of slots) {
        if (item.slot !== exceptSlot && item.el && !item.el.paused) {
          item.el.pause();
        }
      }
    }, []);

    useEffect(() => {
      mp3AudioRef.current = audioDeckARef.current;
      return () => {
        clearYtStallTimer();
        clearAudioStallTimer();
        clearGaplessFade();
        clearDeckCrossfade();
        clearFastStartTimer();
      };
    }, [
      clearAudioStallTimer,
      clearDeckCrossfade,
      clearFastStartTimer,
      clearGaplessFade,
      clearYtStallTimer,
    ]);

    // Honest slow-network speed feedback:
    // 0-1s: "Loading...", 1-3s: "Starting on slow network...", 3-8s: "Buffering audio...", 8s+: "Trying another source..."
    useEffect(() => {
      if (status !== 'loading' && !isBuffering) {
        setStatusPhaseMessage(null);
        return;
      }
      if (loadingStartMsRef.current === null) {
        loadingStartMsRef.current = Date.now();
      }
      const updatePhase = () => {
        if (manualStatusMessage) {
          setStatusPhaseMessage(manualStatusMessage);
          return;
        }
        const elapsed = Date.now() - (loadingStartMsRef.current ?? Date.now());
        if (elapsed < 1000) {
          setStatusPhaseMessage('Loading...');
        } else if (elapsed < 3000) {
          setStatusPhaseMessage('Starting on slow network...');
        } else if (elapsed < 8000) {
          setStatusPhaseMessage('Buffering audio...');
        } else {
          setStatusPhaseMessage('Trying another source...');
        }
      };
      updatePhase();
      const timer = window.setInterval(updatePhase, 250);
      return () => window.clearInterval(timer);
    }, [isBuffering, manualStatusMessage, status]);

    const scheduleLoadingSafetyReset = useCallback(() => {
      if (loadingResetTimerRef.current !== null) {
        window.clearTimeout(loadingResetTimerRef.current);
      }
      loadingResetTimerRef.current = window.setTimeout(() => {
        if (statusRef.current === 'loading') {
          pendingAutoPlayRef.current = false;
          setStatus('idle');
        }
      }, 15000);
    }, []);

    const pauseHiddenYoutube = useCallback(() => {
      clearYtStallTimer();
      ytAudioPendingRef.current = null;
      if (ytAudioPlayerRef.current && ytAudioReadyRef.current) {
        try {
          ytAudioPlayerRef.current.pauseVideo();
        } catch {
          // ignore
        }
      }
    }, [clearYtStallTimer]);

    const pauseSpotifyController = useCallback(() => {
      pendingAutoPlayRef.current = false;
      if (loadingResetTimerRef.current !== null) {
        window.clearTimeout(loadingResetTimerRef.current);
        loadingResetTimerRef.current = null;
      }
      if (controllerRef.current && spotifyReadyRef.current && spotifyPlayingRef.current) {
        spotifyPlayingRef.current = false;
        safeSpotifyCall(() => controllerRef.current?.pause());
      }
    }, []);

    // Strict Single-Playback Guard: stops every source except `keepMode`
    // Note: 'anibeats' (youtube-audio) and 'video' share the single YT.Player host
    const stopOtherSources = useCallback(
      (keepMode: TrackPlayMode) => {
        if (keepMode !== 'anibeats' && keepMode !== 'video') {
          pauseHiddenYoutube();
        }
        if (keepMode !== 'anibeats') {
          if (!(keepMode === 'spotify' && spotifyUsingPreviewRef.current)) {
            pauseAllHtmlAudioDecks();
          }
        }

        if (keepMode !== 'spotify') {
          pauseSpotifyController();
        }

        if (syncModeRef.current === 'web-audio-fft' && audioSourceKindRef.current === 'local-file') {
          localAudioRef.current?.pause();
          setSyncMode('playback-sync');
        }
      },
      [pauseAllHtmlAudioDecks, pauseHiddenYoutube, pauseSpotifyController]
    );

    const startJamendoTrack = useCallback(
      (track: JamendoTrack, nextQueue?: JamendoTrack[], autoPlay = true) => {
        const realAudioUrl = track.audioUrl?.trim();
        if (!realAudioUrl) {
          stopOtherSources('anibeats');
          pauseHiddenYoutube();
          clearAudioElement(mp3AudioRef.current);
          setStatus('idle');
          setAudioNotice('No MP3 audio stream is available for this Free Library track.');
          return;
        }
        failedAudioUrlsRef.current.delete(realAudioUrl);

        const playableQueue = (nextQueue ?? jamendoQueueRef.current).filter((t) =>
          Boolean(t.audioUrl?.trim())
        );
        if (nextQueue && playableQueue.length > 0) {
          jamendoQueueRef.current = playableQueue;
          setJamendoQueue(playableQueue);
        } else if (!jamendoQueueRef.current.some((t) => t.id === track.id)) {
          const updated = [track, ...jamendoQueueRef.current];
          jamendoQueueRef.current = updated;
          setJamendoQueue(updated);
        }

        const audio = setActiveAudioSlot('a');
        if (!audio) return;
        pauseAllHtmlAudioDecks('a');
        currentUnifiedMetaRef.current = null;
        clearFastStartTimer();
        setFastStartActive(false);
        setActiveBitrateKbps(undefined);
        setIsBuffering(autoPlay);
        loadingStartMsRef.current = autoPlay ? Date.now() : null;

        // Toggle if user clicks the currently active Free Library track
        const sameAudioSrc =
          audio.src === realAudioUrl ||
          (realAudioUrl.startsWith('/') && audio.src.endsWith(realAudioUrl));
        if (
          activeJamendoTrackRef.current?.id === track.id &&
          !activeRadarUploadRef.current &&
          activeModeRef.current === 'anibeats' &&
          !isLocalAudioMode &&
          sameAudioSrc
        ) {
          if (audio.paused) {
            stopOtherSources('anibeats');
            setStatus('loading');
            void audio.play().catch(() => {
              setStatus('paused');
              setIsBuffering(false);
              setAudioNotice('Tap Play in the bottom bar to resume this track.');
            });
          } else {
            audio.pause();
          }
          return;
        }

        onSelectTrack('');
        stopOtherSources('anibeats');
        pauseHiddenYoutube();
        activeModeRef.current = 'anibeats';
        setActiveMode('anibeats');
        anibeatsSourceRef.current = 'mp3';
        setAnibeatsSource('mp3');
        spotifyUsingPreviewRef.current = false;
        setSpotifyUsingPreview(false);
        setIsUsingCustomMp3(false);
        activeRadarUploadRef.current = null;
        setActiveRadarUpload(null);
        activeYouTubeTrackRef.current = null;
        setActiveYouTubeTrack(null);
        activeLiveSongRef.current = null;
        setActiveLiveSong(null);
        activePodcastEpisodeRef.current = null;
        setActivePodcastEpisode(null);
        podcastClipRangeRef.current = null;
        setPodcastClipRange(null);
        activeAudiobookRef.current = null;
        setActiveAudiobook(null);
        audio.playbackRate = 1;
        activeJamendoTrackRef.current = track;
        setActiveJamendoTrack(track);
        setAudioNotice(null);
        setTrackChangeKey((k) => k + 1);

        setPlaybackSourceLabel(null);
        const jamendoNonce = ++playRequestNonceRef.current;

        const playJamendoSource = (targetUrl: string, fromOffline: boolean) => {
          if (playRequestNonceRef.current !== jamendoNonce) {
            if (fromOffline) URL.revokeObjectURL(targetUrl);
            return;
          }
          if (musicOfflineBlobUrlRef.current && musicOfflineBlobUrlRef.current !== targetUrl) {
            URL.revokeObjectURL(musicOfflineBlobUrlRef.current);
            musicOfflineBlobUrlRef.current = null;
          }
          if (fromOffline) {
            musicOfflineBlobUrlRef.current = targetUrl;
            setPlaybackSourceLabel('Offline inside ANIBEATS');
          }
          audio.volume = muted ? 0 : volume;
          if (!sameAudioSrc || fromOffline) {
            audio.src = targetUrl;
            audio.currentTime = 0;
            setPositionMs(0);
            setDurationMs(track.durationSec * 1000);
          }

          if (autoPlay) {
            setStatus('loading');
            void audio.play().catch(() => {
              setStatus('paused');
              setIsBuffering(false);
              setAudioNotice('Tap Play in the bottom bar to start MP3 playback.');
            });
          } else {
            audio.pause();
            setIsBuffering(false);
            setStatus('idle');
          }
        };

        void resolveOfflineAudioBlobUrl({
          id: track.id,
          title: track.title,
          artist: track.artistName,
        }).then((offlineHit) => {
          if (offlineHit) {
            setActiveBitrateKbps(offlineHit.record.bitrateKbps);
            playJamendoSource(offlineHit.blobUrl, true);
            return;
          }
          if (typeof navigator !== 'undefined' && !navigator.onLine) {
            setIsBuffering(false);
            setPlaybackFailed(true);
            setManualStatusMessage('Offline — save CC tracks when online');
            setStatus('idle');
            return;
          }
          playJamendoSource(realAudioUrl, false);
        });
      },
      [
        clearFastStartTimer,
        isLocalAudioMode,
        muted,
        onSelectTrack,
        pauseAllHtmlAudioDecks,
        pauseHiddenYoutube,
        setActiveAudioSlot,
        stopOtherSources,
        volume,
      ]
    );

    const startRadarUpload = useCallback(
      (track: OnTheRadarUploadTrack, nextQueue?: OnTheRadarUploadTrack[], autoPlay = true) => {
        if (track.status !== 'published') return;
        const realAudioUrl = track.audioUrl?.trim();
        if (!realAudioUrl) {
          stopOtherSources('anibeats');
          pauseHiddenYoutube();
          setStatus('idle');
          return;
        }
        if (nextQueue && nextQueue.length > 0) {
          const playable = nextQueue.filter((t) => Boolean(t.audioUrl?.trim()));
          radarQueueRef.current = playable;
          setRadarQueue(playable);
        } else if (!radarQueueRef.current.some((t) => t.id === track.id)) {
          const updated = [track, ...radarQueueRef.current];
          radarQueueRef.current = updated;
          setRadarQueue(updated);
        }

        const audio = setActiveAudioSlot('a');
        if (!audio) return;
        pauseAllHtmlAudioDecks('a');
        currentUnifiedMetaRef.current = null;
        clearFastStartTimer();
        setFastStartActive(false);
        setActiveBitrateKbps(undefined);
        setIsBuffering(autoPlay);
        loadingStartMsRef.current = autoPlay ? Date.now() : null;

        if (
          activeRadarUploadRef.current?.id === track.id &&
          activeModeRef.current === 'anibeats' &&
          !isLocalAudioMode &&
          audio.src.endsWith(realAudioUrl)
        ) {
          if (audio.paused) {
            stopOtherSources('anibeats');
            setStatus('loading');
            void audio.play().catch(() => {
              setStatus('paused');
              setIsBuffering(false);
              setAudioNotice('Tap Play in the bottom bar to resume this track.');
            });
          } else {
            audio.pause();
          }
          return;
        }

        onSelectTrack('');
        stopOtherSources('anibeats');
        pauseHiddenYoutube();
        activeModeRef.current = 'anibeats';
        setActiveMode('anibeats');
        anibeatsSourceRef.current = 'mp3';
        setAnibeatsSource('mp3');
        spotifyUsingPreviewRef.current = false;
        setSpotifyUsingPreview(false);
        setIsUsingCustomMp3(false);
        activeJamendoTrackRef.current = null;
        setActiveJamendoTrack(null);
        activeYouTubeTrackRef.current = null;
        setActiveYouTubeTrack(null);
        activeLiveSongRef.current = null;
        setActiveLiveSong(null);
        activePodcastEpisodeRef.current = null;
        setActivePodcastEpisode(null);
        podcastClipRangeRef.current = null;
        setPodcastClipRange(null);
        activeAudiobookRef.current = null;
        setActiveAudiobook(null);
        audio.playbackRate = 1;
        activeRadarUploadRef.current = track;
        setActiveRadarUpload(track);
        setAudioNotice(null);
        setTrackChangeKey((k) => k + 1);

        audio.volume = muted ? 0 : volume;
        if (!audio.src.endsWith(realAudioUrl)) {
          audio.src = realAudioUrl;
          audio.currentTime = 0;
          setPositionMs(0);
          setDurationMs(track.durationSec * 1000);
        }

        if (autoPlay) {
          setStatus('loading');
          void audio.play().catch(() => {
            setStatus('paused');
            setIsBuffering(false);
            setAudioNotice('Tap Play in the bottom bar to start MP3 playback.');
          });
        } else {
          audio.pause();
          setIsBuffering(false);
          setStatus('idle');
        }
      },
      [
        clearFastStartTimer,
        isLocalAudioMode,
        muted,
        onSelectTrack,
        pauseAllHtmlAudioDecks,
        pauseHiddenYoutube,
        setActiveAudioSlot,
        stopOtherSources,
        volume,
      ]
    );

    const markYoutubeIdFailed = useCallback((videoId?: string) => {
      const cleaned = videoId?.trim();
      if (!isValidYoutubeVideoId(cleaned)) return;
      if (!failedYoutubeIdsRef.current.has(cleaned)) {
        failedYoutubeIdsRef.current.add(cleaned);
        setFailedYoutubeIds(Array.from(failedYoutubeIdsRef.current));
      }
    }, []);

    const startHiddenYoutubeAudioRef = useRef<
      (
        track: SonicTrackItem,
        videoId: string,
        autoPlay: boolean,
        preserveYouTubeTrack?: boolean,
        preserveLiveSong?: boolean,
        targetMode?: 'anibeats' | 'video'
      ) => void
    >(() => {});

    const reportDeadTrackAndReplace = useCallback(
      (liveSongSnapshot: LiveBeatsSong | null) => {
        if (!liveSongSnapshot || liveSongSnapshot.isFreeLibraryPocket) return;
        const failedIds = Array.from(failedYoutubeIdsRef.current).slice(-12);
        void resolveYoutubeIdInBrowser(
          liveSongSnapshot.title,
          liveSongSnapshot.artist,
          undefined,
          failedIds,
          liveSongSnapshot.durationSec
        )
          .then((resolved) => {
            if (!resolved?.videoId) return;
            const replacement: LiveBeatsSong = {
              ...liveSongSnapshot,
              youtube_id: resolved.videoId,
              youtube_id_alts: resolved.alts,
            };
            const nextQueue = liveSongQueueRef.current.map((item) =>
              item.id === liveSongSnapshot.id ? replacement : item
            );
            liveSongQueueRef.current = nextQueue;
            setLiveSongQueue(nextQueue);
          })
          .catch(() => {});
      },
      []
    );

    const startAudioStallTimer = useCallback(
      (expectedUrl: string, onStalled: () => void, timeoutMs = 15000) => {
        clearAudioStallTimer();
        // Patient wait on slow connections before trying next source (10s for podcasts, 15s for songs)
        audioStallTimerRef.current = window.setTimeout(() => {
          const audio = mp3AudioRef.current;
          if (!audio) return;
          const matchesUrl =
            audio.src === expectedUrl ||
            audio.currentSrc === expectedUrl ||
            audio.src.includes(expectedUrl);
          const notAdvancing =
            audio.currentTime < 0.1 || (!audio.paused && audio.readyState < 2);
          if (!audio.paused && matchesUrl && notAdvancing) {
            failedAudioUrlsRef.current.add(expectedUrl);
            onStalled();
          }
        }, timeoutMs);
      },
      [clearAudioStallTimer]
    );

    const fallbackAfterYoutubeRecovery = useCallback(
      (liveSongSnapshot: LiveBeatsSong | null, trackSnapshot: SonicTrackItem | null) => {
        clearAudioStallTimer();
        const rawPreview =
          liveSongSnapshot?.preview_url?.trim() || trackSnapshot?.previewUrl?.trim();
        const fallbackPreview =
          rawPreview && !failedAudioUrlsRef.current.has(rawPreview) ? rawPreview : '';
        const rawAudio =
          liveSongSnapshot?.audio_url?.trim() || trackSnapshot?.mp3Url?.trim();
        const fallbackAudio =
          rawAudio && !failedAudioUrlsRef.current.has(rawAudio) ? rawAudio : '';

        const handleAllSourcesFailed = () => {
          clearAudioStallTimer();
          clearAudioElement(mp3AudioRef.current);
          loadingStartMsRef.current = null;
          setIsBuffering(false);
          setStatusPhaseMessage(null);
          setPlaybackFailed(false);
          setManualStatusMessage('Trying full version...');
          reportDeadTrackAndReplace(liveSongSnapshot);

          if (handleNextRef.current) {
            handleNextRef.current(true);
          } else {
            setStatus('idle');
          }
        };

        const audio = mp3AudioRef.current;
        if (fallbackPreview && audio) {
          const songTitle = liveSongSnapshot?.title || trackSnapshot?.title || '';
          const songArtist = liveSongSnapshot?.artist || trackSnapshot?.artist || '';
          if (songTitle && songArtist) {
            markTrackResolvedExactPreview(songTitle, songArtist);
          }
          stopOtherSources('anibeats');
          activeModeRef.current = 'anibeats';
          setActiveMode('anibeats');
          anibeatsSourceRef.current = 'spotify-preview';
          setAnibeatsSource('spotify-preview');
          spotifyUsingPreviewRef.current = false;
          setSpotifyUsingPreview(false);
          setPlaybackFailed(false);
          setExactFullNotFound(true);
          setPlaybackSourceLabel('PREVIEW - 30S');
          setManualStatusMessage('Exact full version not found - playing preview');
          setAudioNotice(null);
          audio.volume = mutedRef.current ? 0 : volumeRef.current;
          if (audio.src !== fallbackPreview) {
            audio.src = fallbackPreview;
            audio.load();
            audio.currentTime = 0;
          }
          setPositionMs(0);
          setDurationMs(30000);
          setStatus('loading');
          startAudioStallTimer(fallbackPreview, () => {
            if (fallbackAudio && !failedAudioUrlsRef.current.has(fallbackAudio)) {
              fallbackAfterYoutubeRecovery(liveSongSnapshot, trackSnapshot);
            } else {
              handleAllSourcesFailed();
            }
          });
          void audio.play().catch((err: unknown) => {
            const errName = err instanceof Error ? err.name : '';
            if (errName === 'NotSupportedError') {
              failedAudioUrlsRef.current.add(fallbackPreview);
              if (fallbackAudio && !failedAudioUrlsRef.current.has(fallbackAudio)) {
                fallbackAfterYoutubeRecovery(liveSongSnapshot, trackSnapshot);
              } else {
                handleAllSourcesFailed();
              }
              return;
            }
            setIsBuffering(false);
            setStatus('paused');
          });
          return;
        }

        if (fallbackAudio && audio) {
          stopOtherSources('anibeats');
          activeModeRef.current = 'anibeats';
          setActiveMode('anibeats');
          anibeatsSourceRef.current = 'mp3';
          setAnibeatsSource('mp3');
          spotifyUsingPreviewRef.current = false;
          setSpotifyUsingPreview(false);
          setPlaybackFailed(false);
          setManualStatusMessage('Trying another source...');
          setAudioNotice(null);
          audio.volume = mutedRef.current ? 0 : volumeRef.current;
          if (audio.src !== fallbackAudio) {
            audio.src = fallbackAudio;
            audio.load();
            audio.currentTime = 0;
          }
          setPositionMs(0);
          const durMs = liveSongSnapshot?.durationSec
            ? liveSongSnapshot.durationSec * 1000
            : trackSnapshot?.durationMs ?? 0;
          setDurationMs(durMs);
          setStatus('loading');
          startAudioStallTimer(fallbackAudio, handleAllSourcesFailed);
          void audio.play().catch((err: unknown) => {
            const errName = err instanceof Error ? err.name : '';
            if (errName === 'NotSupportedError') {
              failedAudioUrlsRef.current.add(fallbackAudio);
              handleAllSourcesFailed();
              return;
            }
            setIsBuffering(false);
            setStatus('paused');
          });
          return;
        }

        const songTitle = liveSongSnapshot?.title || trackSnapshot?.title || 'Unknown Track';
        const songArtist = liveSongSnapshot?.artist || trackSnapshot?.artist || 'Unknown Artist';
        console.warn('[ANIBEATS] All 3 sources unavailable, replacing & auto-skipping:', songTitle, '-', songArtist);
        handleAllSourcesFailed();
      },
      [clearAudioStallTimer, queue.length, reportDeadTrackAndReplace, startAudioStallTimer, stopOtherSources]
    );

    const handleYoutubePlaybackFailed = useCallback(
      (failedVideoId?: string) => {
        clearYtStallTimer();
        clearAudioStallTimer();
        pauseHiddenYoutube();
        markYoutubeIdFailed(failedVideoId);

        const curLive = activeLiveSongRef.current;
        const curTrack = activeTrackRef.current;
        const targetMode: 'anibeats' | 'video' =
          activeModeRef.current === 'video' ? 'video' : 'anibeats';

        setManualStatusMessage('Trying another source...');

        // Source 2a: Try alternate pre-verified YouTube IDs attached to the live/vault song
        if (curLive && Array.isArray(curLive.youtube_id_alts)) {
          const nextAlt = curLive.youtube_id_alts.find(
            (id) => isValidYoutubeVideoId(id) && !failedYoutubeIdsRef.current.has(id.trim())
          );
          if (nextAlt) {
            const cleanAlt = nextAlt.trim();
            const altSong: LiveBeatsSong = {
              ...curLive,
              youtube_id: cleanAlt,
              cover_url: `https://i.ytimg.com/vi/${encodeURIComponent(cleanAlt)}/hqdefault.jpg`,
            };
            activeLiveSongRef.current = altSong;
            setActiveLiveSong(altSong);
            startHiddenYoutubeAudioRef.current(
              liveSongToSonicItem(altSong),
              cleanAlt,
              true,
              false,
              true,
              targetMode
            );
            return;
          }
        }

        // Source 2b: Live server or browser Piped re-resolution (also preserves Source 3 preview_url fallback)
        const targetTitle = curLive?.title || curTrack?.title || '';
        const targetArtist = curLive?.artist || curTrack?.artist || '';
        const targetTrackKey = curLive?.id || curTrack?.id || '';
        if (
          targetTitle &&
          targetTrackKey &&
          !curLive?.isFreeLibraryPocket &&
          !liveYtResolveAttemptedRef.current.has(targetTrackKey)
        ) {
          liveYtResolveAttemptedRef.current.add(targetTrackKey);
          setStatus('loading');
          const excludeArr = Array.from(failedYoutubeIdsRef.current).slice(-12);
          const expectedId = targetTrackKey;
          const targetDurSec =
            curLive?.durationSec ||
            (curTrack?.durationMs ? Math.round(curTrack.durationMs / 1000) : undefined);
          void resolveYoutubeIdInBrowser(
            targetTitle,
            targetArtist,
            undefined,
            excludeArr,
            targetDurSec
          )
            .then((browserRes) => {
              if (!browserRes?.videoId) return null;
              return {
                youtube_id: browserRes.videoId,
                youtube_id_alts: browserRes.alts,
              } as {
                youtube_id?: string;
                youtube_id_alts?: string[];
                preview_url?: string;
              };
            })
            .then((resolved) => {
              const currentId = activeLiveSongRef.current?.id || activeTrackRef.current?.id || '';
              if (currentId !== expectedId) return;
              const freshId = resolved?.youtube_id?.trim();
              if (curLive) {
                const patchedSong: LiveBeatsSong = {
                  ...curLive,
                  preview_url: curLive.preview_url || resolved?.preview_url || undefined,
                  youtube_id_alts: Array.isArray(resolved?.youtube_id_alts)
                    ? resolved.youtube_id_alts
                    : curLive.youtube_id_alts,
                };
                if (freshId && isValidYoutubeVideoId(freshId) && !failedYoutubeIdsRef.current.has(freshId)) {
                  const updatedSong: LiveBeatsSong = {
                    ...patchedSong,
                    youtube_id: freshId,
                    cover_url: `https://i.ytimg.com/vi/${encodeURIComponent(freshId)}/hqdefault.jpg`,
                  };
                  activeLiveSongRef.current = updatedSong;
                  setActiveLiveSong(updatedSong);
                  startHiddenYoutubeAudioRef.current(
                    liveSongToSonicItem(updatedSong),
                    freshId,
                    true,
                    false,
                    true,
                    activeModeRef.current === 'video' ? 'video' : 'anibeats'
                  );
                  return;
                }
                activeLiveSongRef.current = patchedSong;
                setActiveLiveSong(patchedSong);
                fallbackAfterYoutubeRecovery(patchedSong, activeTrackRef.current ?? null);
                return;
              }
              if (freshId && isValidYoutubeVideoId(freshId) && !failedYoutubeIdsRef.current.has(freshId) && curTrack) {
                startHiddenYoutubeAudioRef.current(
                  curTrack,
                  freshId,
                  true,
                  false,
                  false,
                  activeModeRef.current === 'video' ? 'video' : 'anibeats'
                );
                return;
              }
              fallbackAfterYoutubeRecovery(null, activeTrackRef.current ?? null);
            })
            .catch(() => {
              const currentId = activeLiveSongRef.current?.id || activeTrackRef.current?.id || '';
              if (currentId !== expectedId) return;
              fallbackAfterYoutubeRecovery(activeLiveSongRef.current, activeTrackRef.current ?? null);
            });
          return;
        }

        fallbackAfterYoutubeRecovery(curLive, curTrack ?? null);
      },
      [clearAudioStallTimer, clearYtStallTimer, fallbackAfterYoutubeRecovery, markYoutubeIdFailed, pauseHiddenYoutube]
    );

    const handleYoutubePlaybackFailedRef = useRef(handleYoutubePlaybackFailed);
    handleYoutubePlaybackFailedRef.current = handleYoutubePlaybackFailed;

    const startHiddenYoutubeAudio = useCallback(
      (
        track: SonicTrackItem,
        videoId: string,
        autoPlay: boolean,
        preserveYouTubeTrack = false,
        preserveLiveSong = false,
        targetMode: 'anibeats' | 'video' = 'anibeats'
      ) => {
        const cleanVideoId = videoId.trim();
        if (!isValidYoutubeVideoId(cleanVideoId) || failedYoutubeIdsRef.current.has(cleanVideoId)) {
          handleYoutubePlaybackFailedRef.current(cleanVideoId);
          return;
        }

        stopOtherSources(targetMode);
        pauseAllHtmlAudioDecks();
        clearYtStallTimer();
        clearAudioStallTimer();
        clearDeckCrossfade();
        clearGaplessFade();
        clearFastStartTimer();
        currentUnifiedMetaRef.current = null;
        gaplessTriggeredForIdRef.current = null;
        setFastStartActive(false);
        setActiveBitrateKbps(undefined);
        setIsBuffering(autoPlay);
        setPlaybackFailed(false);
        activeModeRef.current = targetMode;
        setActiveMode(targetMode);
        anibeatsSourceRef.current = 'youtube-audio';
        setAnibeatsSource('youtube-audio');
        spotifyUsingPreviewRef.current = false;
        setSpotifyUsingPreview(false);
        clearAudioElement(getAudioElForSlot(activeAudioSlotRef.current));
        activeJamendoTrackRef.current = null;
        setActiveJamendoTrack(null);
        activeRadarUploadRef.current = null;
        setActiveRadarUpload(null);
        if (!preserveYouTubeTrack) {
          activeYouTubeTrackRef.current = null;
          setActiveYouTubeTrack(null);
        }
        if (!preserveLiveSong) {
          activeLiveSongRef.current = null;
          setActiveLiveSong(null);
        }
        setIsUsingCustomMp3(false);
        setAudioNotice(null);
        setPositionMs(0);
        setDurationMs(track.durationMs ?? 0);
        trackEndedHandledRef.current = false;
        ytAudioPendingRef.current = { videoId: cleanVideoId, autoPlay };
        loadedYoutubeVideoIdRef.current = cleanVideoId;

        if (autoPlay) {
          loadingStartMsRef.current = Date.now();
          ytStallTimerRef.current = window.setTimeout(() => {
            if (
              (activeModeRef.current === 'anibeats' || activeModeRef.current === 'video') &&
              anibeatsSourceRef.current === 'youtube-audio' &&
              ytAudioPendingRef.current?.videoId === cleanVideoId
            ) {
              const cur = ytAudioPlayerRef.current?.getCurrentTime?.() ?? 0;
              if (cur < 0.15) {
                console.warn('[ANIBEATS] YouTube source stalled for 8s, switching source:', cleanVideoId, track.title);
                handleYoutubePlaybackFailedRef.current(cleanVideoId);
              }
            }
          }, 8000);
        }

        const player = ytAudioPlayerRef.current;
        if (player && ytAudioReadyRef.current) {
          try {
            if (mutedRef.current) {
              player.mute();
            } else {
              player.unMute();
              player.setVolume(Math.round((volumeRef.current ?? 1) * 100));
            }
            if (autoPlay) {
              setStatus('loading');
              player.loadVideoById?.(cleanVideoId);
              player.playVideo?.();
            } else {
              player.cueVideoById?.(cleanVideoId);
              setStatus('idle');
            }
          } catch {
            handleYoutubePlaybackFailedRef.current(cleanVideoId);
          }
          return;
        }

        if (autoPlay) {
          setStatus('loading');
        } else {
          setStatus('idle');
        }

        if (ytAudioCreatingRef.current || !youtubeAudioHostRef.current) return;
        ytAudioCreatingRef.current = true;

        void loadYouTubeIframeApi(20000)
          .then((YT) => {
            const host = youtubeAudioHostRef.current;
            if (!host) {
              ytAudioCreatingRef.current = false;
              return;
            }
            // Mount inside a fresh child node so YouTube's replaceChild never detaches React's host ref
            host.innerHTML = '';
            const mountEl = document.createElement('div');
            mountEl.style.width = '100%';
            mountEl.style.height = '100%';
            host.appendChild(mountEl);

            const initialPending = ytAudioPendingRef.current ?? { videoId: cleanVideoId, autoPlay };
            const instance = new YT.Player(mountEl, {
              width: '100%',
              height: '100%',
              videoId: initialPending.videoId,
              playerVars: {
                autoplay: initialPending.autoPlay ? 1 : 0,
                controls: 1,
                enablejsapi: 1,
                fs: 0,
                iv_load_policy: 3,
                modestbranding: 1,
                origin: typeof window !== 'undefined' ? window.location.origin : '',
                playsinline: 1,
                rel: 0,
              },
              events: {
                onReady: ({ target }) => {
                  ytAudioCreatingRef.current = false;
                  ytAudioPlayerRef.current = target;
                  ytAudioReadyRef.current = true;

                  if (mutedRef.current) {
                    target.mute();
                  } else {
                    target.unMute();
                    target.setVolume(Math.round((volumeRef.current ?? 1) * 100));
                  }

                  const pending = ytAudioPendingRef.current;
                  const modeUsingYt =
                    anibeatsSourceRef.current === 'youtube-audio' &&
                    (activeModeRef.current === 'anibeats' || activeModeRef.current === 'video');
                  if (!pending || !modeUsingYt) {
                    target.pauseVideo();
                    return;
                  }
                  if (pending.videoId !== initialPending.videoId) {
                    loadedYoutubeVideoIdRef.current = pending.videoId;
                    if (pending.autoPlay && isAuthenticatedNow()) {
                      target.loadVideoById?.(pending.videoId);
                      target.playVideo?.();
                    } else {
                      target.cueVideoById?.(pending.videoId);
                    }
                  } else if (pending.autoPlay && isAuthenticatedNow()) {
                    target.playVideo?.();
                  }
                },
                onStateChange: ({ target, data }) => {
                  const modeUsingYt =
                    anibeatsSourceRef.current === 'youtube-audio' &&
                    (activeModeRef.current === 'anibeats' || activeModeRef.current === 'video');
                  if (!modeUsingYt) {
                    if (data === 1 || data === 3) {
                      target.pauseVideo();
                    }
                    return;
                  }

                  const durSec = target?.getDuration?.() ?? 0;
                  if (Number.isFinite(durSec) && durSec > 0) {
                    setDurationMs(durSec * 1000);
                  }

                  if (data === 1) {
                    if (!isAuthenticatedNow() && !latestGateActionsRef.current?.isNonMusicActive()) {
                      target.pauseVideo?.();
                      setStatus('paused');
                      const info = latestGateActionsRef.current?.getCurrentMusicInfo() ?? {};
                      requestAuthenticatedPlayback(info, () => {
                        latestGateActionsRef.current?.togglePlay();
                      });
                      return;
                    }
                    clearYtStallTimer();
                    clearGaplessFade();
                    consecutiveAutoSkipsRef.current = 0;
                    trackEndedHandledRef.current = false;
                    setManualStatusMessage(null);
                    setPlaybackFailed(false);
                    if (mutedRef.current) {
                      target.mute?.();
                    } else {
                      target.unMute?.();
                      target.setVolume?.(Math.round((volumeRef.current ?? 1) * 100));
                    }
                    setStatus('playing');
                  } else if (data === 2) {
                    const curSec = target?.getCurrentTime?.() ?? 0;
                    setStatus(curSec > 0.2 ? 'paused' : 'idle');
                  } else if (data === 3) {
                    setStatus('loading');
                  } else if (data === 0) {
                    clearYtStallTimer();
                    clearGaplessFade();
                    if (!trackEndedHandledRef.current) {
                      trackEndedHandledRef.current = true;
                      if (repeatModeRef.current === 'track') {
                        target?.seekTo?.(0, true);
                        target?.playVideo?.();
                      } else if (repeatModeRef.current === 'queue') {
                        consecutiveAutoSkipsRef.current = 0;
                        handleNextRef.current(true);
                      } else {
                        setStatus('idle');
                      }
                    }
                  }
                },
                onError: () => {
                  const modeUsingYt =
                    anibeatsSourceRef.current === 'youtube-audio' &&
                    (activeModeRef.current === 'anibeats' || activeModeRef.current === 'video');
                  if (!modeUsingYt) {
                    return;
                  }
                  const activeVid = ytAudioPendingRef.current?.videoId || cleanVideoId;
                  handleYoutubePlaybackFailedRef.current(activeVid);
                },
              },
            });
            ytAudioPlayerRef.current = instance;
          })
          .catch(() => {
            ytAudioCreatingRef.current = false;
            handleYoutubePlaybackFailedRef.current(
              ytAudioPendingRef.current?.videoId || cleanVideoId
            );
          });
      },
      [
        clearAudioStallTimer,
        clearDeckCrossfade,
        clearFastStartTimer,
        clearGaplessFade,
        clearYtStallTimer,
        getAudioElForSlot,
        pauseAllHtmlAudioDecks,
        stopOtherSources,
        youtubeAudioHostRef,
      ]
    );
    startHiddenYoutubeAudioRef.current = startHiddenYoutubeAudio;

    const autoSwitchPreviewToYoutubeFull = useCallback(() => {
      if (exactFullNotFoundRef.current || currentUnifiedMetaRef.current?.res.exactFullNotFound) {
        return;
      }
      const curLive = activeLiveSongRef.current;
      const curTrack = activeTrackRef.current;
      const songTitle = curLive?.title || curTrack?.title;
      const songArtist = curLive?.artist || curTrack?.artist;
      const targetDurSec =
        curLive?.durationSec ||
        (curTrack?.durationMs ? Math.round(curTrack.durationMs / 1000) : undefined);
      if (!songTitle || !targetDurSec || targetDurSec <= 0) {
        return;
      }

      setManualStatusMessage('Checking exact full version...');
      void resolveYoutubeIdInBrowser(
        songTitle,
        songArtist || '',
        undefined,
        Array.from(failedYoutubeIdsRef.current),
        targetDurSec
      )
        .then((res) => {
          if (
            res?.videoId &&
            isValidYoutubeVideoId(res.videoId) &&
            !failedYoutubeIdsRef.current.has(res.videoId)
          ) {
            const item = curLive
              ? liveSongToSonicItem({
                  ...curLive,
                  youtube_id: res.videoId,
                  youtube_id_alts: res.alts,
                })
              : (curTrack || EMPTY_ORB_TRACK);
            setExactFullNotFound(false);
            startHiddenYoutubeAudio(item, res.videoId, true, false, Boolean(curLive), 'anibeats');
          } else {
            if (songArtist) {
              markTrackResolvedExactPreview(songTitle, songArtist);
            }
            setExactFullNotFound(true);
            setPlaybackSourceLabel('PREVIEW - 30S');
            setManualStatusMessage(null);
          }
        })
        .catch(() => {
          if (songArtist) {
            markTrackResolvedExactPreview(songTitle, songArtist);
          }
          setExactFullNotFound(true);
          setPlaybackSourceLabel('PREVIEW - 30S');
          setManualStatusMessage(null);
        });
    }, [startHiddenYoutubeAudio]);

    const startUnifiedAudioStream = useCallback(
      (params: {
        songKey: string;
        title: string;
        artist: string;
        room?: string;
        vibe?: string;
        youtubeId?: string;
        audioUrl?: string;
        previewUrl?: string;
        songId?: string;
        playlistId?: string;
        durationMsHint?: number;
        isFreeLibraryPocket?: boolean;
        autoPlay: boolean;
        excludeSources?: UnifiedClientSourceKey[];
        preserveLiveSong?: boolean;
        onFallback: () => void;
      }) => {
        const myNonce = ++playRequestNonceRef.current;
        const standby = standbyPreloadTargetRef.current;
        const qualityPref = audioQualityRef.current;

        clearAudioStallTimer();
        clearDeckCrossfade();
        clearFastStartTimer();
        setFastStartActive(false);

        // Instant 0ms swap if the next song was preloaded on the standby <audio> deck!
        if (
          standby &&
          standby.trackKey === params.songKey &&
          (!params.excludeSources || params.excludeSources.length === 0)
        ) {
          const standbyEl = getAudioElForSlot(standby.deck);
          if (standbyEl && standbyEl.src && standbyEl.readyState >= 2) {
            standbyPreloadTargetRef.current = null;
            pauseHiddenYoutube();
            pauseSpotifyController();
            pauseAllHtmlAudioDecks(standby.deck);
            setActiveAudioSlot(standby.deck);

            const target = adjustStreamUrlForQuality(standby.res, qualityPref);
            activeModeRef.current = 'anibeats';
            setActiveMode('anibeats');
            const srcKind = standby.res.isPreview ? 'spotify-preview' : 'mp3';
            anibeatsSourceRef.current = srcKind;
            setAnibeatsSource(srcKind);
            spotifyUsingPreviewRef.current = false;
            setSpotifyUsingPreview(false);
            setResolvedStreamUrl(target.streamUrl);
            setResolvedSourceKey(standby.res.source);
            setPlaybackSourceLabel(standby.res.sourceLabel);
            setExactFullNotFound(
              Boolean(standby.res.exactFullNotFound || standby.res.isPreview || standby.res.source === 'preview')
            );
            setActiveBitrateKbps(standby.bitrateKbps);
            setPlaybackFailed(false);
            setManualStatusMessage(null);
            setAudioNotice(null);
            setIsBuffering(false);

            loadingStartMsRef.current = Date.now();
            currentUnifiedMetaRef.current = {
              songKey: params.songKey,
              res: standby.res,
              activeBitrate: standby.bitrateKbps,
              upgraded: standby.bitrateKbps >= 256 || !standby.res.highUrl,
              upgrading: false,
              nonce: myNonce,
              measuredStartupMs: 80,
            };

            if (standby.res.durationSec && standby.res.durationSec > 0) {
              setDurationMs(standby.res.durationSec * 1000);
            } else if (params.durationMsHint) {
              setDurationMs(params.durationMsHint);
            }

            standbyEl.currentTime = 0;
            standbyEl.volume = mutedRef.current ? 0 : volumeRef.current;
            setPositionMs(0);

            if (params.autoPlay) {
              setStatus('playing');
              void standbyEl
                .play()
                .then(() => {
                  triggerFastStartBadge(`${myNonce}:preloaded`);
                })
                .catch(() => {
                  setStatus('paused');
                });
            } else {
              standbyEl.pause();
              setStatus('idle');
            }
            return;
          }
        }

        const targetDeckSlot: 'a' | 'b' =
          activeAudioSlotRef.current === 'a' ? 'b' : 'a';
        if (standbyPreloadTargetRef.current?.deck === targetDeckSlot) {
          standbyPreloadTargetRef.current = null;
        }
        const deckEl = setActiveAudioSlot(targetDeckSlot);
        if (!deckEl) {
          params.onFallback();
          return;
        }

        pauseAllHtmlAudioDecks(targetDeckSlot);
        pauseHiddenYoutube();
        pauseSpotifyController();

        activeModeRef.current = 'anibeats';
        setActiveMode('anibeats');
        anibeatsSourceRef.current = 'mp3';
        setAnibeatsSource('mp3');
        spotifyUsingPreviewRef.current = false;
        setSpotifyUsingPreview(false);
        setPlaybackFailed(false);
        setAudioNotice(null);
        setPositionMs(0);
        setDurationMs(params.durationMsHint ?? 0);
        setResolvedStreamUrl('');
        setResolvedSourceKey(undefined);
        setPlaybackSourceLabel(null);
        setExactFullNotFound(false);
        setActiveBitrateKbps(undefined);
        currentUnifiedMetaRef.current = null;
        loadingStartMsRef.current = params.autoPlay ? Date.now() : null;
        setIsBuffering(params.autoPlay);

        if (params.autoPlay) {
          setStatus('loading');
        } else {
          setStatus('idle');
        }

        const retryNextSourceOrFallback = (failedSource?: UnifiedClientSourceKey) => {
          if (playRequestNonceRef.current !== myNonce) return;
          if (failedSource) {
            triedSourcesForTrackRef.current.add(failedSource);
          }
          const excludedList = Array.from(triedSourcesForTrackRef.current);
          // Strict max 3 tries across fallback sources before cleanly reporting unavailable
          if (excludedList.length < 3) {
            setManualStatusMessage('Trying another source...');
            startUnifiedAudioStream({
              ...params,
              excludeSources: excludedList,
            });
            return;
          }
          loadingStartMsRef.current = null;
          setIsBuffering(false);
          setStatusPhaseMessage(null);
          params.onFallback();
        };

        void (async () => {
          // 1) Check encrypted in-app offline vault FIRST (instant 0ms offline playback)
          const offlineHit = await resolveOfflineAudioBlobUrl({
            id: params.songId,
            title: params.title,
            artist: params.artist,
          }).catch(() => null);
          if (playRequestNonceRef.current !== myNonce) {
            if (offlineHit) URL.revokeObjectURL(offlineHit.blobUrl);
            return;
          }

          const activeOfflineEl = getAudioElForSlot(targetDeckSlot);
          if (offlineHit && activeOfflineEl) {
            if (
              musicOfflineBlobUrlRef.current &&
              musicOfflineBlobUrlRef.current !== offlineHit.blobUrl
            ) {
              URL.revokeObjectURL(musicOfflineBlobUrlRef.current);
            }
            musicOfflineBlobUrlRef.current = offlineHit.blobUrl;

            anibeatsSourceRef.current = 'mp3';
            setAnibeatsSource('mp3');
            setResolvedStreamUrl(offlineHit.blobUrl);
            setResolvedSourceKey(offlineHit.record.ccSource === 'jamendo' ? 'jamendo' : 'audius');
            setPlaybackSourceLabel('Offline inside ANIBEATS');
            setActiveBitrateKbps(offlineHit.record.bitrateKbps);
            if (offlineHit.record.durationSec && offlineHit.record.durationSec > 0) {
              setDurationMs(offlineHit.record.durationSec * 1000);
            } else if (params.durationMsHint) {
              setDurationMs(params.durationMsHint);
            }
            setIsBuffering(false);
            activeOfflineEl.volume = mutedRef.current ? 0 : volumeRef.current;
            activeOfflineEl.src = offlineHit.blobUrl;
            activeOfflineEl.currentTime = 0;

            if (params.autoPlay) {
              setStatus('loading');
              void activeOfflineEl.play().catch(() => {
                if (playRequestNonceRef.current === myNonce) {
                  setIsBuffering(false);
                  setStatus('paused');
                }
              });
            } else {
              activeOfflineEl.pause();
              setStatus('idle');
            }
            return;
          }

          if (typeof navigator !== 'undefined' && !navigator.onLine) {
            setIsBuffering(false);
            setPlaybackFailed(true);
            setManualStatusMessage('You are offline — save CC songs to play offline');
            setStatus('idle');
            return;
          }

          const resolved = await resolveUnifiedPlayWithSessionCache({
            title: params.title,
            artist: params.artist,
            room: params.room,
            vibe: params.vibe,
            youtubeId: params.youtubeId,
            audioUrl: params.audioUrl,
            previewUrl: params.previewUrl,
            songId: params.songId,
            playlistId: params.playlistId,
            durationSec:
              params.durationMsHint && params.durationMsHint > 0
                ? Math.round(params.durationMsHint / 1000)
                : undefined,
            isFreeLibraryPocket: params.isFreeLibraryPocket,
            quality: qualityPref,
            excludeSources: params.excludeSources,
          });
          if (playRequestNonceRef.current !== myNonce) return;
          if (!resolved || !resolved.url) {
            params.onFallback();
            return;
          }

          // If resolved is YouTube Music full version, route directly to the unified YouTube audio engine!
          if (
            resolved.source === 'youtube-audio' ||
            resolved.url.startsWith('yt://') ||
            (resolved.videoId && !resolved.url.startsWith('http'))
          ) {
            const vid = (resolved.videoId || resolved.url.replace(/^yt:\/\//, '')).trim();
            if (vid && isValidYoutubeVideoId(vid) && !failedYoutubeIdsRef.current.has(vid)) {
              setResolvedSourceKey('youtube-audio');
              setPlaybackSourceLabel('YouTube Music · FULL');
              setActiveBitrateKbps(128);
              setResolvedStreamUrl(`yt://${vid}`);
              if (resolved.durationSec && resolved.durationSec > 0) {
                setDurationMs(resolved.durationSec * 1000);
              }

              if (
                params.preserveLiveSong &&
                activeLiveSongRef.current &&
                !activeLiveSongRef.current.youtube_id
              ) {
                const patched = {
                  ...activeLiveSongRef.current,
                  youtube_id: vid,
                };
                activeLiveSongRef.current = patched;
                setActiveLiveSong(patched);
              }

              const sonicItem: SonicTrackItem =
                params.preserveLiveSong && activeLiveSongRef.current
                  ? liveSongToSonicItem({
                      ...activeLiveSongRef.current,
                      youtube_id: vid,
                      youtube_id_alts: resolved.youtubeAlts ?? activeLiveSongRef.current.youtube_id_alts,
                    })
                  : {
                      id: params.songId || params.songKey,
                      title: params.title,
                      artist: params.artist,
                      collection: 'YouTube Music · FULL',
                      roomKey: (params.room as SonicTrackItem['roomKey']) || 'rnb',
                      roomLabel: params.room || 'BEATS',
                      platform: 'Spotify',
                      openLinkUrl: `https://music.youtube.com/watch?v=${encodeURIComponent(vid)}`,
                      youtubeVideoId: vid,
                      artworkUrl: `https://i.ytimg.com/vi/${encodeURIComponent(vid)}/hqdefault.jpg`,
                      durationMs:
                        (resolved.durationSec ? resolved.durationSec * 1000 : params.durationMsHint) ||
                        210000,
                      energyProfile: { bpm: 100, warmth: 0.7, depth: 0.8 },
                    };

              startHiddenYoutubeAudio(
                sonicItem,
                vid,
                params.autoPlay,
                false,
                Boolean(params.preserveLiveSong),
                activeModeRef.current === 'video' ? 'video' : 'anibeats'
              );
              return;
            }
          }

          const activeEl = getAudioElForSlot(targetDeckSlot);
          if (!activeEl) {
            params.onFallback();
            return;
          }

          const { streamUrl, bitrateKbps, isHigh } = adjustStreamUrlForQuality(
            resolved,
            audioQualityRef.current
          );

          if (
            failedAudioUrlsRef.current.has(streamUrl) ||
            triedSourcesForTrackRef.current.has(resolved.source)
          ) {
            retryNextSourceOrFallback(resolved.source);
            return;
          }

          const isPreview = Boolean(resolved.isPreview || resolved.source === 'preview');
          const srcKind = isPreview ? 'spotify-preview' : 'mp3';
          anibeatsSourceRef.current = srcKind;
          setAnibeatsSource(srcKind);
          setResolvedStreamUrl(streamUrl);
          setResolvedSourceKey(resolved.source);
          setPlaybackSourceLabel(isPreview ? 'PREVIEW - 30S' : resolved.sourceLabel);
          setExactFullNotFound(Boolean(resolved.exactFullNotFound || isPreview));
          setActiveBitrateKbps(bitrateKbps);
          if (resolved.durationSec && resolved.durationSec > 0) {
            setDurationMs(resolved.durationSec * 1000);
          } else if (isPreview) {
            setDurationMs(30000);
          }

          currentUnifiedMetaRef.current = {
            songKey: params.songKey,
            res: resolved,
            activeBitrate: bitrateKbps,
            upgraded: isHigh || !resolved.highUrl,
            upgrading: false,
            nonce: myNonce,
            measuredStartupMs: null,
          };

          if (
            resolved.videoId &&
            params.preserveLiveSong &&
            activeLiveSongRef.current &&
            !activeLiveSongRef.current.youtube_id
          ) {
            const patched = {
              ...activeLiveSongRef.current,
              youtube_id: resolved.videoId,
            };
            activeLiveSongRef.current = patched;
            setActiveLiveSong(patched);
          }

          activeEl.volume = mutedRef.current ? 0 : volumeRef.current;
          if (!activeEl.src || !activeEl.src.endsWith(streamUrl)) {
            activeEl.src = streamUrl;
            activeEl.load();
            activeEl.currentTime = 0;
          }

          if (params.autoPlay) {
            setStatus('loading');
            startAudioStallTimer(streamUrl, () => {
              retryNextSourceOrFallback(resolved.source);
            });
            void activeEl.play().catch((err: unknown) => {
              if (playRequestNonceRef.current !== myNonce) return;
              const errName = err instanceof Error ? err.name : '';
              if (errName === 'NotSupportedError') {
                failedAudioUrlsRef.current.add(streamUrl);
                retryNextSourceOrFallback(resolved.source);
                return;
              }
              setIsBuffering(false);
              setStatus('paused');
            });
          } else {
            activeEl.pause();
            setIsBuffering(false);
            setStatus('idle');
          }
        })();
      },
      [
        clearAudioStallTimer,
        clearDeckCrossfade,
        clearFastStartTimer,
        getAudioElForSlot,
        pauseAllHtmlAudioDecks,
        pauseHiddenYoutube,
        pauseSpotifyController,
        setActiveAudioSlot,
        startAudioStallTimer,
        triggerFastStartBadge,
      ]
    );

    const maybeTriggerSilentQualityUpgrade = useCallback(
      (activeEl: HTMLAudioElement) => {
        if (audioQualityRef.current !== 'auto') return;
        const meta = currentUnifiedMetaRef.current;
        if (!meta || meta.upgraded || meta.upgrading) return;
        if (meta.nonce !== playRequestNonceRef.current) return;
        if (!meta.res.highUrl || meta.activeBitrate >= 256) return;
        if (activeEl.paused || activeEl.currentTime < 10) return;
        if (!isLikelyGoodNetwork()) return;
        if (meta.measuredStartupMs !== null && meta.measuredStartupMs > 4500) {
          return;
        }

        const upEl = upgradeAudioRef.current;
        if (!upEl) return;

        meta.upgrading = true;
        const highUrl = meta.res.highUrl;
        const expectedNonce = meta.nonce;

        const cleanupUpgradeListeners = () => {
          upEl.removeEventListener('canplay', handleCanPlay);
          upEl.removeEventListener('error', handleError);
          window.clearTimeout(safetyTimer);
        };

        const handleError = () => {
          cleanupUpgradeListeners();
          clearAudioElement(upEl);
          meta.upgrading = false;
          meta.upgraded = true;
        };

        const safetyTimer = window.setTimeout(handleError, 12000);

        const handleCanPlay = () => {
          cleanupUpgradeListeners();
          if (
            playRequestNonceRef.current !== expectedNonce ||
            activeEl.paused ||
            activeModeRef.current !== 'anibeats'
          ) {
            clearAudioElement(upEl);
            meta.upgrading = false;
            return;
          }

          const syncTime = activeEl.currentTime + 0.04;
          try {
            upEl.currentTime = syncTime;
          } catch {
            // ignore seek clamp
          }
          upEl.playbackRate = activeAudiobookRef.current
            ? audiobookSpeedRef.current
            : activePodcastEpisodeRef.current
              ? playbackRateRef.current
              : 1;
          upEl.volume = 0;

          void upEl
            .play()
            .then(() => {
              if (playRequestNonceRef.current !== expectedNonce) {
                clearAudioElement(upEl);
                return;
              }
              clearDeckCrossfade();
              const targetVol = mutedRef.current ? 0 : volumeRef.current;
              let step = 0;
              const steps = 5;
              deckCrossfadeTimerRef.current = window.setInterval(() => {
                if (playRequestNonceRef.current !== expectedNonce) {
                  clearDeckCrossfade();
                  clearAudioElement(upEl);
                  return;
                }
                step += 1;
                const progress = Math.min(1, step / steps);
                upEl.volume = Math.max(0, Math.min(1, targetVol * progress));
                activeEl.volume = Math.max(0, Math.min(1, targetVol * (1 - progress)));
                if (step >= steps) {
                  clearDeckCrossfade();
                  setActiveAudioSlot('upgrade');
                  activeEl.pause();
                  upEl.playbackRate = activeAudiobookRef.current
                    ? audiobookSpeedRef.current
                    : activePodcastEpisodeRef.current
                      ? playbackRateRef.current
                      : 1;
                  upEl.volume = mutedRef.current ? 0 : volumeRef.current;
                  meta.upgrading = false;
                  meta.upgraded = true;
                  const upgradedBitrate = activeAudiobookRef.current ? 128 : 256;
                  meta.activeBitrate = upgradedBitrate;
                  setActiveBitrateKbps(upgradedBitrate);
                  setResolvedStreamUrl(highUrl);
                }
              }, 45);
            })
            .catch(() => {
              handleError();
            });
        };

        upEl.addEventListener('canplay', handleCanPlay, { once: true });
        upEl.addEventListener('error', handleError, { once: true });
        upEl.volume = 0;
        upEl.src = highUrl;
        upEl.load();
      },
      [clearDeckCrossfade, setActiveAudioSlot]
    );

    const startMp3Track = useCallback(
      (track: SonicTrackItem, autoPlay: boolean, overrideUrl?: string) => {
        const customOverrideUrl = overrideUrl?.trim() || customMp3Urls[track.id]?.trim();
        const rawYt = track.youtubeVideoId?.trim();
        let youtubeId =
          isValidYoutubeVideoId(rawYt) && !failedYoutubeIdsRef.current.has(rawYt)
            ? rawYt
            : '';
        if (!youtubeId && !track.collection?.includes('Free Library')) {
          const catMatch = findClientCatalogYoutubeId(track.title, track.artist);
          if (catMatch && !failedYoutubeIdsRef.current.has(catMatch)) {
            youtubeId = catMatch;
          }
        }
        const audioUrl = customOverrideUrl || track.mp3Url?.trim();
        const previewUrl = track.previewUrl?.trim();
        if (audioUrl) failedAudioUrlsRef.current.delete(audioUrl);
        if (previewUrl) failedAudioUrlsRef.current.delete(previewUrl);

        // 0. Custom user-supplied override MP3
        if (customOverrideUrl) {
          stopOtherSources('anibeats');
          pauseHiddenYoutube();
          const audio = setActiveAudioSlot('a');
          if (!audio) return;
          pauseAllHtmlAudioDecks('a');
          currentUnifiedMetaRef.current = null;
          clearFastStartTimer();
          setFastStartActive(false);
          setActiveBitrateKbps(undefined);

          activeModeRef.current = 'anibeats';
          setActiveMode('anibeats');
          anibeatsSourceRef.current = 'mp3';
          setAnibeatsSource('mp3');
          spotifyUsingPreviewRef.current = false;
          setSpotifyUsingPreview(false);
          activeJamendoTrackRef.current = null;
          setActiveJamendoTrack(null);
          activeRadarUploadRef.current = null;
          setActiveRadarUpload(null);
          activeYouTubeTrackRef.current = null;
          setActiveYouTubeTrack(null);
          activeLiveSongRef.current = null;
          setActiveLiveSong(null);
          activePodcastEpisodeRef.current = null;
          setActivePodcastEpisode(null);
          podcastClipRangeRef.current = null;
          setPodcastClipRange(null);
          activeAudiobookRef.current = null;
          setActiveAudiobook(null);
          audio.playbackRate = 1;
          setIsUsingCustomMp3(true);
          setAudioNotice(null);

          audio.volume = muted ? 0 : volume;
          if (audio.src !== customOverrideUrl) {
            audio.src = customOverrideUrl;
            audio.currentTime = 0;
            setPositionMs(0);
            setDurationMs(track.durationMs ?? 0);
          }

          if (autoPlay) {
            loadingStartMsRef.current = Date.now();
            setIsBuffering(true);
            setStatus('loading');
            void audio.play().catch(() => {
              setIsBuffering(false);
              setStatus('paused');
              setAudioNotice('Tap Play in the bottom bar to start MP3 playback.');
            });
          } else {
            audio.pause();
            setIsBuffering(false);
            setStatus('idle');
          }
          return;
        }

        // Primary Fast Unified Audio Engine (<2s light start + 10s silent upgrade)
        if (!track.collection?.includes('Free Library')) {
          activeJamendoTrackRef.current = null;
          setActiveJamendoTrack(null);
          activeRadarUploadRef.current = null;
          setActiveRadarUpload(null);
          activeYouTubeTrackRef.current = null;
          setActiveYouTubeTrack(null);
          activeLiveSongRef.current = null;
          setActiveLiveSong(null);
          activePodcastEpisodeRef.current = null;
          setActivePodcastEpisode(null);
          podcastClipRangeRef.current = null;
          setPodcastClipRange(null);
          activeAudiobookRef.current = null;
          setActiveAudiobook(null);
          if (mp3AudioRef.current) mp3AudioRef.current.playbackRate = 1;
          setIsUsingCustomMp3(false);
          triedSourcesForTrackRef.current.clear();

          const songKey = buildPlaySongCacheKey(track.title, track.artist, track.roomKey);
          startUnifiedAudioStream({
            songKey,
            title: track.title,
            artist: track.artist,
            room: track.roomKey,
            youtubeId: youtubeId || undefined,
            audioUrl: audioUrl || undefined,
            previewUrl: previewUrl || undefined,
            durationMsHint: track.durationMs ?? 0,
            autoPlay,
            onFallback: () => {
              if (youtubeId) {
                startHiddenYoutubeAudio(track, youtubeId, autoPlay, false);
                return;
              }
              const audio = setActiveAudioSlot('a');
              if (previewUrl && audio) {
                stopOtherSources('anibeats');
                pauseHiddenYoutube();
                activeModeRef.current = 'anibeats';
                setActiveMode('anibeats');
                anibeatsSourceRef.current = 'spotify-preview';
                setAnibeatsSource('spotify-preview');
                audio.volume = mutedRef.current ? 0 : volumeRef.current;
                audio.src = previewUrl;
                audio.currentTime = 0;
                setDurationMs(30000);
                if (autoPlay) {
                  setStatus('loading');
                  void audio.play().catch(() => setStatus('paused'));
                } else {
                  setStatus('idle');
                }
                return;
              }
              if (audioUrl && audio) {
                stopOtherSources('anibeats');
                pauseHiddenYoutube();
                activeModeRef.current = 'anibeats';
                setActiveMode('anibeats');
                anibeatsSourceRef.current = 'mp3';
                setAnibeatsSource('mp3');
                audio.volume = mutedRef.current ? 0 : volumeRef.current;
                audio.src = audioUrl;
                audio.currentTime = 0;
                setDurationMs(track.durationMs ?? 0);
                if (autoPlay) {
                  setStatus('loading');
                  void audio.play().catch(() => setStatus('paused'));
                } else {
                  setStatus('idle');
                }
                return;
              }
              setIsBuffering(false);
              setStatus('idle');
            },
          });
          return;
        }

        // Legacy fallback for Free Library inline items
        if (audioUrl) {
          stopOtherSources('anibeats');
          pauseHiddenYoutube();
          const audio = setActiveAudioSlot('a');
          if (!audio) return;
          pauseAllHtmlAudioDecks('a');
          activeModeRef.current = 'anibeats';
          setActiveMode('anibeats');
          anibeatsSourceRef.current = 'mp3';
          setAnibeatsSource('mp3');
          spotifyUsingPreviewRef.current = false;
          setSpotifyUsingPreview(false);
          activeJamendoTrackRef.current = null;
          setActiveJamendoTrack(null);
          activeRadarUploadRef.current = null;
          setActiveRadarUpload(null);
          activeYouTubeTrackRef.current = null;
          setActiveYouTubeTrack(null);
          activeLiveSongRef.current = null;
          setActiveLiveSong(null);
          setIsUsingCustomMp3(false);
          setAudioNotice(null);

          audio.volume = muted ? 0 : volume;
          if (audio.src !== audioUrl) {
            audio.src = audioUrl;
            audio.currentTime = 0;
            setPositionMs(0);
            setDurationMs(track.durationMs ?? 0);
          }

          if (autoPlay) {
            setStatus('loading');
            void audio.play().catch(() => {
              setStatus('paused');
              setAudioNotice('Tap Play in the bottom bar to start MP3 playback.');
            });
          } else {
            audio.pause();
            setStatus('idle');
          }
          return;
        }

        // 4. None available -> DO NOT PLAY any fallback/demo audio
        stopOtherSources('anibeats');
        pauseHiddenYoutube();
        activeModeRef.current = 'anibeats';
        setActiveMode('anibeats');
        anibeatsSourceRef.current = 'none';
        setAnibeatsSource('none');
        clearAudioElement(mp3AudioRef.current);
        spotifyUsingPreviewRef.current = false;
        setSpotifyUsingPreview(false);
        activeJamendoTrackRef.current = null;
        setActiveJamendoTrack(null);
        activeRadarUploadRef.current = null;
        setActiveRadarUpload(null);
        activeYouTubeTrackRef.current = null;
        setActiveYouTubeTrack(null);
        activeLiveSongRef.current = null;
        setActiveLiveSong(null);
        setIsUsingCustomMp3(false);
        setPositionMs(0);
        setDurationMs(track.durationMs ?? 0);
        setIsBuffering(false);
        setStatus('idle');
        setAudioNotice(null);
      },
      [
        clearFastStartTimer,
        customMp3Urls,
        muted,
        pauseAllHtmlAudioDecks,
        pauseHiddenYoutube,
        setActiveAudioSlot,
        startHiddenYoutubeAudio,
        startUnifiedAudioStream,
        stopOtherSources,
        volume,
      ]
    );

    const loadAndPlaySpotifyTrack = useCallback(
      (track: SonicTrackItem, autoPlay: boolean) => {
        pauseHiddenYoutube();
        const previewUrl = track.previewUrl?.trim();

        if (previewUrl) {
          pauseSpotifyController();
          spotifyUsingPreviewRef.current = true;
          setSpotifyUsingPreview(true);
          stopOtherSources('spotify');
          activeModeRef.current = 'spotify';
          setActiveMode('spotify');
          anibeatsSourceRef.current = 'spotify-preview';
          setAnibeatsSource('spotify-preview');
          activeJamendoTrackRef.current = null;
          setActiveJamendoTrack(null);
          activeRadarUploadRef.current = null;
          setActiveRadarUpload(null);
          activeYouTubeTrackRef.current = null;
          setActiveYouTubeTrack(null);
          setIsUsingCustomMp3(false);
          setAudioNotice(null);

          const audio = setActiveAudioSlot('a');
          if (audio) {
            pauseAllHtmlAudioDecks('a');
            audio.volume = muted ? 0 : volume;
            if (audio.src !== previewUrl) {
              audio.src = previewUrl;
              audio.currentTime = 0;
              setPositionMs(0);
              setDurationMs(30000);
            }
            if (autoPlay) {
              setStatus('loading');
              void audio.play().catch(() => {
                setStatus('paused');
              });
            } else {
              audio.pause();
              setStatus('idle');
            }
          }
          return;
        }

        spotifyUsingPreviewRef.current = false;
        setSpotifyUsingPreview(false);
        stopOtherSources('spotify');
        activeModeRef.current = 'spotify';
        setActiveMode('spotify');
        activeJamendoTrackRef.current = null;
        setActiveJamendoTrack(null);
        activeRadarUploadRef.current = null;
        setActiveRadarUpload(null);
        activeYouTubeTrackRef.current = null;
        setActiveYouTubeTrack(null);
        setAudioNotice(null);

        const uri = spotifyUrlToUri(track.spotifyUrl);
        if (!uri) {
          setSpotifyStatus('external-only');
          return;
        }

        setPositionMs(0);
        setDurationMs(track.durationMs ?? 0);

        if (controllerRef.current) {
          if (lastLoadedUriRef.current !== uri) {
            lastLoadedUriRef.current = uri;
            pendingAutoPlayRef.current = autoPlay;
            setStatus(autoPlay ? 'loading' : 'idle');
            safeSpotifyCall(() => controllerRef.current?.loadUri(uri));
            if (autoPlay) {
              if (spotifyReadyRef.current) {
                safeSpotifyCall(() => controllerRef.current?.play());
              }
              scheduleLoadingSafetyReset();
              window.setTimeout(() => {
                if (
                  activeModeRef.current === 'spotify' &&
                  pendingAutoPlayRef.current &&
                  controllerRef.current &&
                  spotifyReadyRef.current
                ) {
                  safeSpotifyCall(() => controllerRef.current?.play());
                }
              }, 220);
            }
          } else if (autoPlay) {
            pendingAutoPlayRef.current = true;
            setStatus('loading');
            if (spotifyReadyRef.current) {
              safeSpotifyCall(() => controllerRef.current?.play());
            }
            scheduleLoadingSafetyReset();
          } else {
            setStatus('idle');
          }
        } else {
          lastLoadedUriRef.current = uri;
          pendingAutoPlayRef.current = autoPlay;
          if (autoPlay) {
            setStatus('loading');
            scheduleLoadingSafetyReset();
          }
        }
      },
      [
        muted,
        pauseAllHtmlAudioDecks,
        pauseHiddenYoutube,
        pauseSpotifyController,
        scheduleLoadingSafetyReset,
        setActiveAudioSlot,
        stopOtherSources,
        volume,
      ]
    );

    const startVideoTrack = useCallback(
      (track: SonicTrackItem, autoPlay: boolean) => {
        const rawYt = track.youtubeVideoId?.trim();
        if (isValidYoutubeVideoId(rawYt) && !failedYoutubeIdsRef.current.has(rawYt)) {
          startHiddenYoutubeAudio(track, rawYt, autoPlay, false, false, 'video');
          return;
        }
        startMp3Track(track, autoPlay);
      },
      [startHiddenYoutubeAudio, startMp3Track]
    );

    const startYouTubeCatalogTrack = useCallback(
      (track: YouTubeCatalogTrackInput, nextQueue?: YouTubeCatalogTrackInput[], autoPlay = true) => {
        if (nextQueue && nextQueue.length > 0) {
          youtubeQueueRef.current = nextQueue;
          setYoutubeQueue(nextQueue);
        } else if (!youtubeQueueRef.current.some((t) => t.id === track.id)) {
          const updated = [track, ...youtubeQueueRef.current];
          youtubeQueueRef.current = updated;
          setYoutubeQueue(updated);
        }

        if (
          activeYouTubeTrackRef.current?.id === track.id &&
          activeYouTubeTrackRef.current?.youtubeVideoId === track.youtubeVideoId &&
          (activeModeRef.current === 'anibeats' || activeModeRef.current === 'video') &&
          anibeatsSourceRef.current === 'youtube-audio'
        ) {
          if (ytAudioPlayerRef.current && ytAudioReadyRef.current) {
            if (statusRef.current === 'playing' || statusRef.current === 'loading') {
              ytAudioPlayerRef.current.pauseVideo();
              setStatus('paused');
            } else {
              stopOtherSources(activeModeRef.current);
              setStatus('loading');
              ytAudioPlayerRef.current.playVideo();
            }
            return;
          }
        }

        onSelectTrack('');
        const targetMode: 'anibeats' | 'video' =
          activeModeRef.current === 'video' ? 'video' : 'anibeats';
        activeLiveSongRef.current = null;
        setActiveLiveSong(null);
        activeJamendoTrackRef.current = null;
        setActiveJamendoTrack(null);
        activeRadarUploadRef.current = null;
        setActiveRadarUpload(null);
        activePodcastEpisodeRef.current = null;
        setActivePodcastEpisode(null);
        podcastClipRangeRef.current = null;
        setPodcastClipRange(null);
        activeAudiobookRef.current = null;
        setActiveAudiobook(null);
        if (mp3AudioRef.current) mp3AudioRef.current.playbackRate = 1;
        activeYouTubeTrackRef.current = track;
        setActiveYouTubeTrack(track);
        setTrackChangeKey((k) => k + 1);
        startHiddenYoutubeAudio(
          youtubeCatalogToSonicItem(track),
          track.youtubeVideoId,
          autoPlay,
          true,
          false,
          targetMode
        );
      },
      [onSelectTrack, startHiddenYoutubeAudio, stopOtherSources]
    );

    // Unified LiveBeatsSong Playback: Instant <2s light stream via /api/play + 10s silent upgrade -> YT fallback
    const startLiveSong = useCallback(
      (song: LiveBeatsSong, nextQueue?: LiveBeatsSong[], autoPlay = true) => {
        if (nextQueue && nextQueue.length > 0) {
          const playable = nextQueue.filter((s) =>
            Boolean(
              s.audio_url?.trim() ||
                (!s.isFreeLibraryPocket &&
                  isValidYoutubeVideoId(s.youtube_id) &&
                  !failedYoutubeIdsRef.current.has(s.youtube_id.trim())) ||
                s.preview_url?.trim()
            )
          );
          const resolvedQueue = playable.length > 0 ? playable : nextQueue;
          liveSongQueueRef.current = resolvedQueue;
          if (JSON.stringify(liveSongQueue) !== JSON.stringify(resolvedQueue)) {
            setLiveSongQueue(resolvedQueue);
          }
        } else if (!liveSongQueueRef.current.some((s) => s.id === song.id)) {
          const updated = [song, ...liveSongQueueRef.current];
          liveSongQueueRef.current = updated;
          if (JSON.stringify(liveSongQueue) !== JSON.stringify(updated)) {
            setLiveSongQueue(updated);
          }
        }
        liveSongStartedAtMsRef.current = Date.now();
        {
          const currentQueueList = liveSongQueueRef.current;
          const idxInQueue = currentQueueList.findIndex((s) => s.id === song.id);
          if (idxInQueue >= 0) {
            const remainingAfter = currentQueueList.length - 1 - idxInQueue;
            if (remainingAfter <= 3) {
              onLiveQueueRunningLowRef.current?.(remainingAfter, song);
            }
          }
        }

        const audioUrl = song.audio_url?.trim();
        const rawYt = song.isFreeLibraryPocket ? '' : song.youtube_id?.trim();
        let youtubeId =
          isValidYoutubeVideoId(rawYt) && !failedYoutubeIdsRef.current.has(rawYt)
            ? rawYt
            : '';
        if (!youtubeId && !song.isFreeLibraryPocket) {
          const catMatch = findClientCatalogYoutubeId(song.title, song.artist);
          if (catMatch && !failedYoutubeIdsRef.current.has(catMatch)) {
            youtubeId = catMatch;
          }
        }
        const previewUrl = song.preview_url?.trim();
        if (audioUrl) failedAudioUrlsRef.current.delete(audioUrl);
        if (previewUrl) failedAudioUrlsRef.current.delete(previewUrl);

        // Toggle if clicking the exact active live song in anibeats or video mode
        if (
          activeLiveSongRef.current?.id === song.id &&
          (activeModeRef.current === 'anibeats' || activeModeRef.current === 'video') &&
          !isLocalAudioMode
        ) {
          if (anibeatsSourceRef.current === 'youtube-audio' && ytAudioPlayerRef.current && ytAudioReadyRef.current) {
            if (statusRef.current === 'playing' || statusRef.current === 'loading') {
              ytAudioPlayerRef.current.pauseVideo();
              setStatus('paused');
            } else {
              stopOtherSources(activeModeRef.current);
              setStatus('loading');
              ytAudioPlayerRef.current.playVideo();
            }
            return;
          }
          const audio = mp3AudioRef.current;
          if (audio && audio.src) {
            if (audio.paused) {
              stopOtherSources('anibeats');
              setStatus('loading');
              void audio.play().catch(() => setStatus('paused'));
            } else {
              audio.pause();
            }
            return;
          }
        }

        onSelectTrack('');
        clearGaplessFade();
        gaplessTriggeredForIdRef.current = null;
        setPlaybackFailed(false);
        setManualStatusMessage(null);
        setIsUsingCustomMp3(false);
        activeJamendoTrackRef.current = null;
        setActiveJamendoTrack(null);
        activeRadarUploadRef.current = null;
        setActiveRadarUpload(null);
        activeYouTubeTrackRef.current = null;
        setActiveYouTubeTrack(null);
        activePodcastEpisodeRef.current = null;
        setActivePodcastEpisode(null);
        podcastClipRangeRef.current = null;
        setPodcastClipRange(null);
        activeAudiobookRef.current = null;
        setActiveAudiobook(null);
        if (mp3AudioRef.current) mp3AudioRef.current.playbackRate = 1;
        activeLiveSongRef.current = song;
        setActiveLiveSong(song);
        setTrackChangeKey((k) => k + 1);
        setAudioNotice(null);

        // Video Watch mode keeps using YouTube IFrame video embed
        if (activeModeRef.current === 'video' && !song.isFreeLibraryPocket && youtubeId) {
          startHiddenYoutubeAudio(
            liveSongToSonicItem(song),
            youtubeId,
            autoPlay,
            false,
            true,
            'video'
          );
          return;
        }

        // Direct Free Library pockets play their verified open MP3 directly
        if (song.isFreeLibraryPocket && audioUrl) {
          const audio = setActiveAudioSlot('a');
          if (!audio) return;
          pauseAllHtmlAudioDecks('a');
          stopOtherSources('anibeats');
          pauseHiddenYoutube();
          currentUnifiedMetaRef.current = null;
          clearFastStartTimer();
          setFastStartActive(false);
          setActiveBitrateKbps(128);
          activeModeRef.current = 'anibeats';
          setActiveMode('anibeats');
          anibeatsSourceRef.current = 'mp3';
          setAnibeatsSource('mp3');
          spotifyUsingPreviewRef.current = false;
          setSpotifyUsingPreview(false);
          loadingStartMsRef.current = autoPlay ? Date.now() : null;
          setIsBuffering(autoPlay);

          audio.volume = mutedRef.current ? 0 : volumeRef.current;
          if (audio.src !== audioUrl) {
            audio.src = audioUrl;
            audio.currentTime = 0;
            setPositionMs(0);
            setDurationMs(song.durationSec ? song.durationSec * 1000 : 0);
          }
          if (autoPlay) {
            setStatus('loading');
            void audio.play().catch(() => {
              setIsBuffering(false);
              setStatus('paused');
            });
          } else {
            audio.pause();
            setIsBuffering(false);
            setStatus('idle');
          }
          return;
        }

        // Primary Fast Engine: /api/play -> 96kbps/128kbps light start (<2s) -> silent 256kbps upgrade at 10s
        triedSourcesForTrackRef.current.clear();
        const songKey = buildPlaySongCacheKey(song.title, song.artist, song.room);
        startUnifiedAudioStream({
          songKey,
          title: song.title,
          artist: song.artist,
          room: song.room,
          vibe: song.vibe,
          youtubeId: youtubeId || undefined,
          audioUrl: audioUrl || undefined,
          previewUrl: previewUrl || undefined,
          songId: song.id,
          playlistId: extractVaultPlaylistIdFromSongId(song.id),
          durationMsHint: song.durationSec ? song.durationSec * 1000 : 0,
          isFreeLibraryPocket: Boolean(song.isFreeLibraryPocket),
          autoPlay,
          preserveLiveSong: true,
          onFallback: () => {
            if (youtubeId) {
              const targetMode: 'anibeats' | 'video' =
                activeModeRef.current === 'video' ? 'video' : 'anibeats';
              startHiddenYoutubeAudio(
                liveSongToSonicItem(song),
                youtubeId,
                autoPlay,
                false,
                true,
                targetMode
              );
              return;
            }
            if (previewUrl || audioUrl) {
              fallbackAfterYoutubeRecovery(song, null);
              return;
            }
            stopOtherSources('anibeats');
            pauseHiddenYoutube();
            clearAudioElement(mp3AudioRef.current);
            setIsBuffering(false);
            setPlaybackFailed(false);
            setManualStatusMessage('Trying full version...');
            if (autoPlay && handleNextRef.current) {
              handleNextRef.current(true);
            } else {
              activeModeRef.current = 'anibeats';
              setActiveMode('anibeats');
              anibeatsSourceRef.current = 'none';
              setAnibeatsSource('none');
              setPositionMs(0);
              setDurationMs(0);
              setStatus('idle');
            }
          },
        });
      },
      [
        clearFastStartTimer,
        clearGaplessFade,
        fallbackAfterYoutubeRecovery,
        isLocalAudioMode,
        onSelectTrack,
        pauseAllHtmlAudioDecks,
        pauseHiddenYoutube,
        setActiveAudioSlot,
        startHiddenYoutubeAudio,
        startUnifiedAudioStream,
        stopOtherSources,
      ]
    );

    const buildPodcastStreamUrl = useCallback(
      (
        episode: PodcastEpisodeItem,
        _quality: '96' | 'high',
        _seekable = false,
        overrideAudioUrl?: string
      ): string => {
        const audioUrl =
          overrideAudioUrl ||
          (activePodcastEpisodeRef.current?.id === episode.id
            ? activePodcastResolvedRef.current?.audioUrl
            : undefined) ||
          episode.audioUrl;
        return audioUrl || '';
      },
      []
    );

    const persistCurrentPodcastProgress = useCallback(
      (forceRemote = false, overrideSec?: number) => {
        const ep = activePodcastEpisodeRef.current;
        if (!ep) return;
        const audio = mp3AudioRef.current;
        const posSec =
          typeof overrideSec === 'number'
            ? Math.max(0, Math.floor(overrideSec))
            : Math.max(0, Math.floor(audio?.currentTime ?? 0));
        if (posSec < 2 && !forceRemote) return;
        const durSec =
          audio && Number.isFinite(audio.duration) && audio.duration > 0
            ? Math.floor(audio.duration)
            : ep.durationSec || 0;
        const now = Date.now();
        if (!forceRemote && now - lastPodcastProgressSyncMsRef.current < 5000) {
          return;
        }
        lastPodcastProgressSyncMsRef.current = now;
        const nextList = saveLocalEpisodeProgress(ep, posSec, durSec);
        onPodcastProgressSavedRef.current?.(nextList);
        void syncPodcastProgressRemote(
          podcastUsernameRef.current || 'Baboucarr',
          ep,
          posSec,
          durSec
        );
      },
      []
    );

    const attemptPodcastFallback = useCallback(
      (
        el: HTMLAudioElement,
        ep: PodcastEpisodeItem,
        expectedNonce: number,
        resumeSec = 0
      ) => {
        if (playRequestNonceRef.current !== expectedNonce) return;
        if (activePodcastEpisodeRef.current?.id !== ep.id) return;
        if (activeModeRef.current !== 'anibeats') return;

        const failPodcastUi = (msg = 'Podcast RSS stream unavailable') => {
          clearAudioStallTimer();
          setIsBuffering(false);
          setPlaybackFailed(true);
          setManualStatusMessage(msg);
          setStatus('idle');
          setAudioNotice('Could not load podcast RSS stream. Tap Retry or try another episode.');
        };

        const attachUrlAndPlay = (nextUrl: string, bitrate: number) => {
          if (playRequestNonceRef.current !== expectedNonce) return;
          setPlaybackSourceLabel('Playing via RSS');
          setActiveBitrateKbps(bitrate);
          setResolvedStreamUrl(nextUrl);
          setManualStatusMessage('Retrying RSS audio source...');
          setIsBuffering(true);
          setStatus('loading');
          el.volume = mutedRef.current ? 0 : volumeRef.current;
          el.playbackRate = playbackRateRef.current;
          el.src = nextUrl;

          if (resumeSec > 0) {
            const ensureResume = () => {
              if (playRequestNonceRef.current !== expectedNonce) return;
              try {
                if (Math.abs(el.currentTime - resumeSec) > 2.5) {
                  el.currentTime = resumeSec;
                }
              } catch {
                // ignore seek before ready
              }
              el.playbackRate = playbackRateRef.current;
            };
            el.addEventListener('loadedmetadata', ensureResume, { once: true });
          }

          startAudioStallTimer(
            nextUrl,
            () => attemptPodcastFallback(el, ep, expectedNonce, resumeSec),
            10000
          );

          void el.play().catch((err) => {
            if (playRequestNonceRef.current !== expectedNonce) return;
            if (err && typeof err === 'object' && 'name' in err && err.name === 'NotAllowedError') {
              clearAudioStallTimer();
              setIsBuffering(false);
              setStatus('paused');
            }
          });
        };

        const stage = podcastRetryStageRef.current;
        const curResolved = activePodcastResolvedRef.current;
        const seekableHighUrl =
          curResolved?.highStreamUrl || buildPodcastStreamUrl(ep, 'high', true);

        // Stage 0 -> 1: Switch from 96k light pipe to seekable RSS audio stream
        if (
          stage < 1 &&
          seekableHighUrl &&
          !failedAudioUrlsRef.current.has(seekableHighUrl) &&
          !el.src.includes('seek=1')
        ) {
          podcastRetryStageRef.current = 1;
          attachUrlAndPlay(seekableHighUrl, 256);
          return;
        }

        // Stage 1 -> 2: Ask server /api/podcasts/play?refresh=1 to try next source (Podcast Index -> RSS -> iTunes)
        if (stage < 2) {
          podcastRetryStageRef.current = 2;
          setManualStatusMessage('Auto-switching podcast audio source...');
          setIsBuffering(true);
          void resolvePodcastPlayUrl(ep, true).then((fresh) => {
            if (playRequestNonceRef.current !== expectedNonce) return;
            if (activePodcastEpisodeRef.current?.id !== ep.id) return;
            if (!fresh) {
              const directUrl = curResolved?.audioUrl || ep.audioUrl;
              if (
                directUrl &&
                !/\.(html?|php|aspx?|jsp)(\?|#|$)/i.test(directUrl) &&
                !failedAudioUrlsRef.current.has(directUrl)
              ) {
                podcastRetryStageRef.current = 3;
                attachUrlAndPlay(directUrl, 128);
                return;
              }
              failPodcastUi();
              return;
            }
            activePodcastResolvedRef.current = fresh;
            const refreshedEp: PodcastEpisodeItem = {
              ...ep,
              audioUrl: fresh.audioUrl,
              durationSec: fresh.durationSec || ep.durationSec,
            };
            activePodcastEpisodeRef.current = refreshedEp;
            setActivePodcastEpisode(refreshedEp);

            const candidateUrl = !failedAudioUrlsRef.current.has(fresh.highStreamUrl)
              ? fresh.highStreamUrl
              : !failedAudioUrlsRef.current.has(fresh.audioUrl)
                ? fresh.audioUrl
                : '';

            if (!candidateUrl) {
              failPodcastUi();
              return;
            }
            if (candidateUrl === fresh.audioUrl) {
              podcastRetryStageRef.current = 3;
            }
            attachUrlAndPlay(candidateUrl, candidateUrl === fresh.audioUrl ? 128 : 256);
          });
          return;
        }

        // Stage 2 -> 3: Direct verified RSS enclosure fallback if stream proxy failed
        const directUrl = curResolved?.audioUrl || ep.audioUrl;
        if (
          stage < 3 &&
          directUrl &&
          !/\.(html?|php|aspx?|jsp)(\?|#|$)/i.test(directUrl) &&
          !failedAudioUrlsRef.current.has(directUrl)
        ) {
          podcastRetryStageRef.current = 3;
          attachUrlAndPlay(directUrl, 128);
          return;
        }

        failPodcastUi();
      },
      [buildPodcastStreamUrl, clearAudioStallTimer, startAudioStallTimer]
    );

    const startPodcastEpisode = useCallback(
      (
        episode: PodcastEpisodeItem,
        nextQueue?: PodcastEpisodeItem[],
        startSecOverride?: number,
        clipEndSec?: number
      ) => {
        if (!episode?.id || (!episode.audioUrl && !episode.feedUrl && !episode.podcastId)) return;
        persistCurrentPodcastProgress(true);

        if (nextQueue && nextQueue.length > 0) {
          const validQueue = nextQueue.filter(
            (item) => Boolean(item?.id && (item.audioUrl || item.feedUrl || item.podcastId))
          );
          const resolved = validQueue.some((i) => i.id === episode.id)
            ? validQueue
            : [episode, ...validQueue];
          podcastQueueRef.current = resolved;
          setPodcastQueue(resolved);
          setLocalPodcastQueue(resolved);
        } else if (!podcastQueueRef.current.some((item) => item.id === episode.id)) {
          const updated = [episode, ...podcastQueueRef.current].slice(0, 60);
          podcastQueueRef.current = updated;
          setPodcastQueue(updated);
          setLocalPodcastQueue(updated);
        }

        // Toggle pause/resume when clicking exact active podcast without explicit start override
        if (
          activePodcastEpisodeRef.current?.id === episode.id &&
          typeof startSecOverride !== 'number' &&
          activeModeRef.current === 'anibeats' &&
          !isLocalAudioMode &&
          mp3AudioRef.current?.src
        ) {
          const curAudio = mp3AudioRef.current;
          if (curAudio.paused) {
            stopOtherSources('anibeats');
            curAudio.playbackRate = playbackRateRef.current;
            setStatus('loading');
            void curAudio.play().catch(() => setStatus('paused'));
          } else {
            curAudio.pause();
            persistCurrentPodcastProgress(true);
          }
          return;
        }

        onSelectTrack('');
        clearAudioStallTimer();
        clearDeckCrossfade();
        clearFastStartTimer();
        clearGaplessFade();
        gaplessTriggeredForIdRef.current = null;
        podcastRetryStageRef.current = 0;
        activePodcastResolvedRef.current = null;
        setFastStartActive(false);
        setPlaybackFailed(false);
        setManualStatusMessage(null);
        setAudioNotice(null);
        setIsUsingCustomMp3(false);

        activeJamendoTrackRef.current = null;
        setActiveJamendoTrack(null);
        activeRadarUploadRef.current = null;
        setActiveRadarUpload(null);
        activeYouTubeTrackRef.current = null;
        setActiveYouTubeTrack(null);
        activeLiveSongRef.current = null;
        setActiveLiveSong(null);
        activeAudiobookRef.current = null;
        setActiveAudiobook(null);
        activePodcastEpisodeRef.current = episode;
        setActivePodcastEpisode(episode);

        const resumeSec =
          typeof startSecOverride === 'number'
            ? Math.max(0, Math.floor(startSecOverride))
            : getEpisodeResumeSeconds(getLocalContinueListening(), episode);

        if (typeof clipEndSec === 'number' && clipEndSec > resumeSec) {
          setPodcastClipRange({ startSec: resumeSec, endSec: clipEndSec });
          podcastClipRangeRef.current = { startSec: resumeSec, endSec: clipEndSec };
        } else {
          setPodcastClipRange(null);
          podcastClipRangeRef.current = null;
        }

        setTrackChangeKey((k) => k + 1);
        const targetSlot: 'a' | 'b' = activeAudioSlotRef.current === 'a' ? 'b' : 'a';
        const deckEl = setActiveAudioSlot(targetSlot);
        if (!deckEl) return;

        pauseAllHtmlAudioDecks(targetSlot);
        pauseHiddenYoutube();
        pauseSpotifyController();

        activeModeRef.current = 'anibeats';
        setActiveMode('anibeats');
        anibeatsSourceRef.current = 'mp3';
        setAnibeatsSource('mp3');
        spotifyUsingPreviewRef.current = false;
        setSpotifyUsingPreview(false);
        setPlaybackSourceLabel('Playing via RSS');
        setPositionMs(resumeSec * 1000);
        setDurationMs((episode.durationSec || 0) * 1000);
        loadingStartMsRef.current = Date.now();
        setIsBuffering(true);
        setStatus('loading');

        const myNonce = ++playRequestNonceRef.current;

        void resolveOfflineEpisodeObjectUrl(episode.id).then(async (offlineUrl) => {
          if (playRequestNonceRef.current !== myNonce) {
            if (offlineUrl) URL.revokeObjectURL(offlineUrl);
            return;
          }
          if (offlineBlobUrlRef.current) {
            URL.revokeObjectURL(offlineBlobUrlRef.current);
            offlineBlobUrlRef.current = null;
          }
          if (offlineUrl) {
            offlineBlobUrlRef.current = offlineUrl;
          }

          let resolvedPlay: ResolvedPodcastPlayUrl | null = null;
          if (!offlineUrl) {
            resolvedPlay = await resolvePodcastPlayUrl(episode);
            if (playRequestNonceRef.current !== myNonce) return;
          }

          const fallbackCandidateUrl =
            episode.audioUrl && !/\.(html?|php|aspx?|jsp)(\?|#|$)/i.test(episode.audioUrl)
              ? episode.audioUrl
              : '';

          if (!offlineUrl && !resolvedPlay && !fallbackCandidateUrl) {
            clearAudioStallTimer();
            setIsBuffering(false);
            setPlaybackFailed(true);
            setManualStatusMessage('Podcast RSS audio unavailable');
            setStatus('idle');
            setAudioNotice(
              'No valid audio enclosure found in this RSS episode. Try another episode.'
            );
            return;
          }

          if (resolvedPlay) {
            activePodcastResolvedRef.current = resolvedPlay;
          }

          const activeEp: PodcastEpisodeItem = resolvedPlay
            ? {
                ...episode,
                audioUrl: resolvedPlay.audioUrl,
                durationSec: resolvedPlay.durationSec || episode.durationSec,
              }
            : episode;
          activePodcastEpisodeRef.current = activeEp;
          setActivePodcastEpisode(activeEp);
          if (activeEp.durationSec > 0) {
            setDurationMs(activeEp.durationSec * 1000);
          }

          const preferHighOrSeekable =
            Boolean(offlineUrl) ||
            resumeSec > 2 ||
            typeof clipEndSec === 'number' ||
            audioQualityRef.current === 'high';

          const lightUrl =
            offlineUrl ||
            resolvedPlay?.lightStreamUrl ||
            buildPodcastStreamUrl(activeEp, '96', false, fallbackCandidateUrl);
          const highUrl =
            offlineUrl ||
            resolvedPlay?.highStreamUrl ||
            buildPodcastStreamUrl(activeEp, 'high', true, fallbackCandidateUrl);
          const chosenUrl = preferHighOrSeekable ? highUrl : lightUrl;
          const chosenBitrate = preferHighOrSeekable ? 256 : 96;
          const label = offlineUrl ? 'Offline Cache' : 'Playing via RSS';

          setPlaybackSourceLabel(label);
          setResolvedSourceKey('mp3');
          setResolvedStreamUrl(chosenUrl);
          setActiveBitrateKbps(chosenBitrate);

          currentUnifiedMetaRef.current = {
            songKey: `pod:${activeEp.id}`,
            res: {
              url: lightUrl,
              lightUrl,
              highUrl: offlineUrl ? undefined : highUrl,
              bitrateKbps: chosenBitrate,
              source: 'youtube-audio',
              sourceLabel: label,
              title: activeEp.title,
              artist: activeEp.podcastTitle,
              isPreview: false,
              cached: Boolean(offlineUrl || resolvedPlay?.cached),
              durationSec: activeEp.durationSec,
            },
            activeBitrate: chosenBitrate,
            upgraded: preferHighOrSeekable || audioQualityRef.current === 'data-saver',
            upgrading: false,
            nonce: myNonce,
            measuredStartupMs: null,
          };

          const el = getAudioElForSlot(targetSlot);
          if (!el) return;
          el.volume = mutedRef.current ? 0 : volumeRef.current;
          el.playbackRate = playbackRateRef.current;
          el.src = chosenUrl;

          if (resumeSec > 0) {
            const ensureResumeTime = () => {
              if (playRequestNonceRef.current !== myNonce) return;
              try {
                if (Math.abs(el.currentTime - resumeSec) > 2.5) {
                  el.currentTime = resumeSec;
                }
              } catch {
                // ignore seek error before ready
              }
              el.playbackRate = playbackRateRef.current;
            };
            el.addEventListener('loadedmetadata', ensureResumeTime, { once: true });
            el.addEventListener('canplay', ensureResumeTime, { once: true });
          }

          if (!offlineUrl) {
            startAudioStallTimer(
              chosenUrl,
              () => attemptPodcastFallback(el, activeEp, myNonce, resumeSec),
              10000
            );
          }

          void el.play().catch((err) => {
            if (playRequestNonceRef.current !== myNonce) return;
            if (err && typeof err === 'object' && 'name' in err && err.name === 'NotAllowedError') {
              clearAudioStallTimer();
              setIsBuffering(false);
              setStatus('paused');
            }
          });

          // Warm chapters/transcript metadata in background if available
          if (activeEp.chaptersUrl || activeEp.transcriptUrl) {
            void fetchPodcastChaptersTranscriptInBrowser(
              activeEp.chaptersUrl,
              activeEp.transcriptUrl
            ).catch(() => {});
          }
        });
      },
      [
        attemptPodcastFallback,
        buildPodcastStreamUrl,
        clearAudioStallTimer,
        clearDeckCrossfade,
        clearFastStartTimer,
        clearGaplessFade,
        getAudioElForSlot,
        isLocalAudioMode,
        onSelectTrack,
        pauseAllHtmlAudioDecks,
        pauseHiddenYoutube,
        pauseSpotifyController,
        persistCurrentPodcastProgress,
        setActiveAudioSlot,
        startAudioStallTimer,
        stopOtherSources,
      ]
    );

    const persistCurrentAudiobookProgress = useCallback(
      (force = false, explicitSec?: number) => {
        const book = activeAudiobookRef.current;
        if (!book || book.chapters.length === 0) return;
        const now = Date.now();
        if (!force && now - lastAudiobookProgressSyncMsRef.current < 5000) return;
        lastAudiobookProgressSyncMsRef.current = now;

        const chIdx = Math.max(
          0,
          Math.min(book.chapters.length - 1, activeAudiobookChapterIndexRef.current)
        );
        const chapter = book.chapters[chIdx];
        if (!chapter) return;

        const rawSec =
          typeof explicitSec === 'number'
            ? explicitSec
            : Number(mp3AudioRef.current?.currentTime ?? 0);
        const positionSec = Math.max(0, Math.floor(Number.isFinite(rawSec) ? rawSec : 0));
        const chapterDurationSec = Math.max(
          chapter.durationSec || 0,
          Math.floor(Number(mp3AudioRef.current?.duration ?? 0)) || 0,
          positionSec
        );
        const totalBookPositionSec = Math.max(0, (chapter.bookStartSec || 0) + positionSec);
        const totalBookDurationSec = Math.max(
          book.totalTimeSec || 1,
          totalBookPositionSec,
          chapterDurationSec || 1
        );
        const progressPct = Math.max(
          0,
          Math.min(100, Math.round((totalBookPositionSec / totalBookDurationSec) * 100))
        );
        const completed =
          chIdx >= book.chapters.length - 1 &&
          chapterDurationSec > 0 &&
          positionSec >= Math.max(0, chapterDurationSec - 5);

        onAudiobookProgressRef.current?.({
          bookId: book.id,
          title: book.title,
          author: book.author,
          coverUrl: book.coverUrl,
          chapterIndex: chIdx,
          chapterId: chapter.id,
          chapterTitle: chapter.title,
          positionSec,
          chapterDurationSec,
          totalBookPositionSec,
          totalBookDurationSec,
          progressPct,
          speed: audiobookSpeedRef.current,
          updatedAt: new Date(now).toISOString(),
          completed,
        });
      },
      []
    );

    const emitAudiobookPauseBookmark = useCallback((explicitSec?: number) => {
      const book = activeAudiobookRef.current;
      if (!book || book.chapters.length === 0) return;
      const chIdx = Math.max(
        0,
        Math.min(book.chapters.length - 1, activeAudiobookChapterIndexRef.current)
      );
      const chapter = book.chapters[chIdx];
      if (!chapter) return;
      const rawSec =
        typeof explicitSec === 'number'
          ? explicitSec
          : Number(mp3AudioRef.current?.currentTime ?? 0);
      const sec = Math.max(0, Math.floor(Number.isFinite(rawSec) ? rawSec : 0));
      if (sec < 2) return;
      onAudiobookPauseBookmarkRef.current?.({
        id: `auto-pause:${book.id}`,
        bookId: book.id,
        chapterIndex: chIdx,
        chapterTitle: chapter.title,
        positionSec: sec,
        totalBookPositionSec: Math.max(0, (chapter.bookStartSec || 0) + sec),
        note: 'Auto-saved on pause',
        isAutoPause: true,
        createdAt: new Date().toISOString(),
      });
    }, []);

    const preloadNextAudiobookChapter = useCallback(
      (book: AudiobookDetail, currentChapterIdx: number) => {
        const nextChapter = book.chapters[currentChapterIdx + 1];
        if (!nextChapter) return;
        const nextRawUrl = nextChapter.audioUrlLight || nextChapter.audioUrlHigh;
        if (!nextRawUrl) return;
        const nextProxyUrl = buildAudiobookStreamProxyUrl(nextRawUrl);
        warmAudioStreamRangeOnce(nextProxyUrl);
        if (typeof Audio !== 'undefined') {
          try {
            if (!audiobookPreloadElRef.current) {
              audiobookPreloadElRef.current = new Audio();
              audiobookPreloadElRef.current.preload = 'metadata';
            }
            if (audiobookPreloadElRef.current.src !== nextProxyUrl) {
              audiobookPreloadElRef.current.src = nextProxyUrl;
            }
          } catch {
            // ignore preload errors
          }
        }
      },
      []
    );

    const startAudiobookChapter = useCallback(
      (
        book: AudiobookDetail,
        chapterIndex: number,
        startSecOverride?: number,
        savedSpeed?: AudiobookSpeed
      ) => {
        if (!book?.id || !Array.isArray(book.chapters) || book.chapters.length === 0) return;
        const safeIdx = Math.max(0, Math.min(book.chapters.length - 1, chapterIndex));
        const chapter = book.chapters[safeIdx];
        if (!chapter || (!chapter.audioUrlLight && !chapter.audioUrlHigh)) return;

        // Persist current audiobook or podcast progress before switching
        if (activeAudiobookRef.current) {
          persistCurrentAudiobookProgress(true);
        }
        if (activePodcastEpisodeRef.current) {
          persistCurrentPodcastProgress(true);
        }

        const effectiveSpeed: AudiobookSpeed =
          savedSpeed && AUDIOBOOK_SPEEDS.includes(savedSpeed)
            ? savedSpeed
            : audiobookSpeedRef.current;
        audiobookSpeedRef.current = effectiveSpeed;
        setAudiobookSpeedState(effectiveSpeed);

        // Toggle play/pause if clicking same book & chapter without explicit jump override
        if (
          activeAudiobookRef.current?.id === book.id &&
          activeAudiobookChapterIndexRef.current === safeIdx &&
          typeof startSecOverride !== 'number' &&
          activeModeRef.current === 'anibeats' &&
          !isLocalAudioMode &&
          mp3AudioRef.current?.src
        ) {
          const curAudio = mp3AudioRef.current;
          if (curAudio.paused) {
            stopOtherSources('anibeats');
            curAudio.playbackRate = effectiveSpeed;
            setStatus('loading');
            void curAudio.play().catch(() => setStatus('paused'));
          } else {
            curAudio.pause();
            persistCurrentAudiobookProgress(true);
            emitAudiobookPauseBookmark();
          }
          return;
        }

        onSelectTrack('');
        clearAudioStallTimer();
        clearDeckCrossfade();
        clearFastStartTimer();
        clearGaplessFade();
        gaplessTriggeredForIdRef.current = null;
        audiobookFallbackTriedRef.current = false;
        setFastStartActive(false);
        setPlaybackFailed(false);
        setManualStatusMessage(null);
        setAudioNotice(null);
        setIsUsingCustomMp3(false);

        activeJamendoTrackRef.current = null;
        setActiveJamendoTrack(null);
        activeRadarUploadRef.current = null;
        setActiveRadarUpload(null);
        activeYouTubeTrackRef.current = null;
        setActiveYouTubeTrack(null);
        activeLiveSongRef.current = null;
        setActiveLiveSong(null);
        activePodcastEpisodeRef.current = null;
        setActivePodcastEpisode(null);
        podcastClipRangeRef.current = null;
        setPodcastClipRange(null);

        activeAudiobookRef.current = book;
        setActiveAudiobook(book);
        activeAudiobookChapterIndexRef.current = safeIdx;
        setActiveAudiobookChapterIndex(safeIdx);

        const resumeSec =
          typeof startSecOverride === 'number' ? Math.max(0, Math.floor(startSecOverride)) : 0;

        setTrackChangeKey((k) => k + 1);
        const targetSlot: 'a' | 'b' = activeAudioSlotRef.current === 'a' ? 'b' : 'a';
        const deckEl = setActiveAudioSlot(targetSlot);
        if (!deckEl) return;

        pauseAllHtmlAudioDecks(targetSlot);
        pauseHiddenYoutube();
        pauseSpotifyController();

        activeModeRef.current = 'anibeats';
        setActiveMode('anibeats');
        anibeatsSourceRef.current = 'mp3';
        setAnibeatsSource('mp3');
        spotifyUsingPreviewRef.current = false;
        setSpotifyUsingPreview(false);
        setPlaybackSourceLabel('LibriVox · Internet Archive');
        setPositionMs(resumeSec * 1000);
        setDurationMs((chapter.durationSec || 0) * 1000);
        loadingStartMsRef.current = Date.now();
        setIsBuffering(true);
        setStatus('loading');

        const myNonce = ++playRequestNonceRef.current;
        const offlineKey = getAudiobookOfflineTargetKey(chapter);

        void resolveOfflineAudioBlobUrl({ id: offlineKey }).then((offlineMatch) => {
          const offlineUrl = offlineMatch?.blobUrl || null;
          if (playRequestNonceRef.current !== myNonce) {
            if (offlineUrl) URL.revokeObjectURL(offlineUrl);
            return;
          }
          if (offlineBlobUrlRef.current) {
            URL.revokeObjectURL(offlineBlobUrlRef.current);
            offlineBlobUrlRef.current = null;
          }
          if (offlineUrl) {
            offlineBlobUrlRef.current = offlineUrl;
          }

          const rawLight = chapter.audioUrlLight || chapter.audioUrlHigh;
          const rawHigh = chapter.audioUrlHigh || chapter.audioUrlLight;
          const lightProxy = offlineUrl || buildAudiobookStreamProxyUrl(rawLight);
          const highProxy = offlineUrl || buildAudiobookStreamProxyUrl(rawHigh);

          const preferHighNow =
            Boolean(offlineUrl) || audioQualityRef.current === 'high' || lightProxy === highProxy;
          const chosenUrl = preferHighNow ? highProxy : lightProxy;
          const chosenBitrate = preferHighNow ? 128 : 64;
          const label = offlineUrl
            ? 'Offline Vault · Public Domain'
            : chosenBitrate === 64
              ? 'Archive 64k · Fast Start'
              : 'Archive 128k · Public Domain';

          setPlaybackSourceLabel(label);
          setResolvedSourceKey('mp3');
          setResolvedStreamUrl(chosenUrl);
          setActiveBitrateKbps(chosenBitrate);

          currentUnifiedMetaRef.current = {
            songKey: `ab:${book.id}:${chapter.id}`,
            res: {
              url: lightProxy,
              lightUrl: lightProxy,
              highUrl: !offlineUrl && highProxy !== lightProxy ? highProxy : undefined,
              bitrateKbps: chosenBitrate,
              source: 'youtube-audio',
              sourceLabel: label,
              title: `${book.title} · ${chapter.title}`,
              artist: book.author,
              isPreview: false,
              cached: Boolean(offlineUrl),
              durationSec: chapter.durationSec,
            },
            activeBitrate: chosenBitrate,
            upgraded:
              preferHighNow ||
              audioQualityRef.current === 'data-saver' ||
              highProxy === lightProxy,
            upgrading: false,
            nonce: myNonce,
            measuredStartupMs: null,
          };

          const el = getAudioElForSlot(targetSlot);
          if (!el) return;
          el.volume = mutedRef.current ? 0 : volumeRef.current;
          el.playbackRate = effectiveSpeed;
          el.src = chosenUrl;

          if (resumeSec > 0) {
            const ensureResumeTime = () => {
              if (playRequestNonceRef.current !== myNonce) return;
              try {
                if (Math.abs(el.currentTime - resumeSec) > 2) {
                  el.currentTime = resumeSec;
                }
              } catch {
                // ignore seek error before ready
              }
              el.playbackRate = audiobookSpeedRef.current;
            };
            el.addEventListener('loadedmetadata', ensureResumeTime, { once: true });
            el.addEventListener('canplay', ensureResumeTime, { once: true });
          }

          if (!offlineUrl && highProxy !== lightProxy) {
            startAudioStallTimer(
              chosenUrl,
              () => {
                if (playRequestNonceRef.current !== myNonce) return;
                if (audiobookFallbackTriedRef.current) return;
                audiobookFallbackTriedRef.current = true;
                el.src = highProxy;
                el.playbackRate = audiobookSpeedRef.current;
                setActiveBitrateKbps(128);
                setPlaybackSourceLabel('Archive 128k · Public Domain');
                void el.play().catch(() => setStatus('paused'));
              },
              10000
            );
          }

          void el.play().catch((err) => {
            if (playRequestNonceRef.current !== myNonce) return;
            if (err && typeof err === 'object' && 'name' in err && err.name === 'NotAllowedError') {
              clearAudioStallTimer();
              setIsBuffering(false);
              setStatus('paused');
            }
          });

          // Immediately sync initial position and preload next chapter in background
          persistCurrentAudiobookProgress(true, resumeSec);
          preloadNextAudiobookChapter(book, safeIdx);
        });
      },
      [
        clearAudioStallTimer,
        clearDeckCrossfade,
        clearFastStartTimer,
        clearGaplessFade,
        emitAudiobookPauseBookmark,
        getAudioElForSlot,
        isLocalAudioMode,
        onSelectTrack,
        pauseAllHtmlAudioDecks,
        pauseHiddenYoutube,
        pauseSpotifyController,
        persistCurrentAudiobookProgress,
        persistCurrentPodcastProgress,
        preloadNextAudiobookChapter,
        setActiveAudioSlot,
        startAudioStallTimer,
        stopOtherSources,
      ]
    );

    const applyAudiobookSpeed = useCallback((speed: AudiobookSpeed) => {
      if (!AUDIOBOOK_SPEEDS.includes(speed)) return;
      audiobookSpeedRef.current = speed;
      setAudiobookSpeedState(speed);
      if (mp3AudioRef.current && activeAudiobookRef.current) {
        mp3AudioRef.current.playbackRate = speed;
      }
      if (activeAudiobookRef.current) {
        onAudiobookSpeedChangedRef.current?.(activeAudiobookRef.current.id, speed);
      }
    }, []);

    const cycleAudiobookSpeed = useCallback(() => {
      const idx = AUDIOBOOK_SPEEDS.indexOf(audiobookSpeedRef.current);
      const next = AUDIOBOOK_SPEEDS[(idx + 1) % AUDIOBOOK_SPEEDS.length];
      applyAudiobookSpeed(next);
    }, [applyAudiobookSpeed]);

    const setAudiobookSleepTimer = useCallback((mode: AudiobookSleepTimerMode) => {
      audiobookSleepTimerModeRef.current = mode;
      setAudiobookSleepTimerModeState(mode);
      if (mode === 'off' || mode === 'end-of-chapter') {
        audiobookSleepDeadlineMsRef.current = null;
        setAudiobookSleepRemainingSec(null);
        return;
      }
      const minutes = mode === '15m' ? 15 : mode === '30m' ? 30 : 60;
      const deadline = Date.now() + minutes * 60 * 1000;
      audiobookSleepDeadlineMsRef.current = deadline;
      setAudiobookSleepRemainingSec(minutes * 60);
    }, []);

    useEffect(() => {
      if (
        audiobookSleepTimerMode === 'off' ||
        audiobookSleepTimerMode === 'end-of-chapter'
      ) {
        return;
      }
      const timer = window.setInterval(() => {
        const deadline = audiobookSleepDeadlineMsRef.current;
        if (!deadline) return;
        const leftSec = Math.max(0, Math.ceil((deadline - Date.now()) / 1000));
        setAudiobookSleepRemainingSec(leftSec);
        if (leftSec <= 0) {
          audiobookSleepDeadlineMsRef.current = null;
          audiobookSleepTimerModeRef.current = 'off';
          setAudiobookSleepTimerModeState('off');
          setAudiobookSleepRemainingSec(null);
          if (mp3AudioRef.current && !mp3AudioRef.current.paused) {
            mp3AudioRef.current.pause();
          }
          if (activeAudiobookRef.current) {
            persistCurrentAudiobookProgress(true);
            emitAudiobookPauseBookmark();
          }
          setStatus('paused');
        }
      }, 1000);
      return () => window.clearInterval(timer);
    }, [
      audiobookSleepTimerMode,
      emitAudiobookPauseBookmark,
      persistCurrentAudiobookProgress,
    ]);

    const launchTrackInMode = useCallback(
      (track: SonicTrackItem, mode: TrackPlayMode, autoPlay: boolean) => {
        if (mode === 'anibeats') {
          startMp3Track(track, autoPlay);
        } else if (mode === 'spotify') {
          loadAndPlaySpotifyTrack(track, autoPlay);
        } else {
          startVideoTrack(track, autoPlay);
        }
      },
      [loadAndPlaySpotifyTrack, startMp3Track, startVideoTrack]
    );

    // Queue navigation helpers
    const pickNextIndex = useCallback(
      (direction: 1 | -1) => {
        if (queue.length <= 1) return 0;
        if (shuffleEnabled && queue.length > 2) {
          let randomIdx = activeIndex;
          while (randomIdx === activeIndex) {
            randomIdx = Math.floor(Math.random() * queue.length);
          }
          return randomIdx;
        }
        return (activeIndex + direction + queue.length) % queue.length;
      },
      [activeIndex, queue.length, shuffleEnabled]
    );

    const pickNextJamendoTrack = useCallback(
      (direction: 1 | -1): JamendoTrack | null => {
        const list = jamendoQueueRef.current;
        if (list.length === 0) return activeJamendoTrackRef.current;
        if (list.length === 1) return list[0];
        const currentId = activeJamendoTrackRef.current?.id;
        const currentIdx = Math.max(
          0,
          list.findIndex((t) => t.id === currentId)
        );
        if (shuffleEnabled && list.length > 2) {
          let randomIdx = currentIdx;
          while (randomIdx === currentIdx) {
            randomIdx = Math.floor(Math.random() * list.length);
          }
          return list[randomIdx];
        }
        return list[(currentIdx + direction + list.length) % list.length];
      },
      [shuffleEnabled]
    );

    const pickNextRadarUpload = useCallback(
      (direction: 1 | -1): OnTheRadarUploadTrack | null => {
        const list = radarQueueRef.current;
        if (list.length === 0) return activeRadarUploadRef.current;
        if (list.length === 1) return list[0];
        const currentId = activeRadarUploadRef.current?.id;
        const currentIdx = Math.max(
          0,
          list.findIndex((t) => t.id === currentId)
        );
        if (shuffleEnabled && list.length > 2) {
          let randomIdx = currentIdx;
          while (randomIdx === currentIdx) {
            randomIdx = Math.floor(Math.random() * list.length);
          }
          return list[randomIdx];
        }
        return list[(currentIdx + direction + list.length) % list.length];
      },
      [shuffleEnabled]
    );

    const pickNextYouTubeCatalogTrack = useCallback(
      (direction: 1 | -1): YouTubeCatalogTrackInput | null => {
        const list = youtubeQueueRef.current;
        if (list.length === 0) return activeYouTubeTrackRef.current;
        if (list.length === 1) return list[0];
        const currentId = activeYouTubeTrackRef.current?.id;
        const currentIdx = Math.max(
          0,
          list.findIndex((t) => t.id === currentId)
        );
        if (shuffleEnabled && list.length > 2) {
          let randomIdx = currentIdx;
          while (randomIdx === currentIdx) {
            randomIdx = Math.floor(Math.random() * list.length);
          }
          return list[randomIdx];
        }
        return list[(currentIdx + direction + list.length) % list.length];
      },
      [shuffleEnabled]
    );

    const pickNextLiveSong = useCallback(
      (direction: 1 | -1): LiveBeatsSong | null => {
        const list = liveSongQueueRef.current;
        if (list.length === 0) return activeLiveSongRef.current;
        if (list.length === 1) return list[0];
        const currentId = activeLiveSongRef.current?.id;
        const currentIdx = Math.max(
          0,
          list.findIndex((s) => s.id === currentId)
        );
        if (shuffleEnabled && list.length > 2) {
          let randomIdx = currentIdx;
          while (randomIdx === currentIdx) {
            randomIdx = Math.floor(Math.random() * list.length);
          }
          return list[randomIdx];
        }
        return list[(currentIdx + direction + list.length) % list.length];
      },
      [shuffleEnabled]
    );

    const pickNextPodcastEpisode = useCallback(
      (direction: 1 | -1): PodcastEpisodeItem | null => {
        const list = podcastQueueRef.current;
        if (list.length === 0) return activePodcastEpisodeRef.current;
        if (list.length === 1) return list[0];
        const curId = activePodcastEpisodeRef.current?.id;
        const curIdx = Math.max(0, list.findIndex((item) => item.id === curId));
        return list[(curIdx + direction + list.length) % list.length];
      },
      []
    );

    const localAudioNameRef = useRef(localAudioName);
    localAudioNameRef.current = localAudioName;

    const isNonMusicActive = useCallback(
      () =>
        activeModeRef.current === 'anibeats' &&
        Boolean(activeAudiobookRef.current || activePodcastEpisodeRef.current),
      []
    );

    const getCurrentMusicInfo = useCallback((): PendingPlaybackInfo => {
      if (activeLiveSongRef.current) {
        return {
          title: activeLiveSongRef.current.title,
          artist: activeLiveSongRef.current.artist,
        };
      }
      if (activeYouTubeTrackRef.current) {
        return {
          title: activeYouTubeTrackRef.current.title,
          artist: activeYouTubeTrackRef.current.artist,
        };
      }
      if (activeRadarUploadRef.current) {
        return {
          title: activeRadarUploadRef.current.title,
          artist: activeRadarUploadRef.current.artistName,
        };
      }
      if (activeJamendoTrackRef.current) {
        return {
          title: activeJamendoTrackRef.current.title,
          artist: activeJamendoTrackRef.current.artistName,
        };
      }
      if (syncModeRef.current === 'web-audio-fft' && audioSourceKindRef.current === 'local-file') {
        return { title: localAudioNameRef.current || 'Local audio track', artist: 'Local file' };
      }
      if (activeTrackRef.current) {
        return {
          title: activeTrackRef.current.title,
          artist: activeTrackRef.current.artist,
        };
      }
      return {};
    }, []);

    const gateMusicNavigation = useCallback(
      (direction: 1 | -1, allowRestartIfPastSec: boolean): boolean => {
        if (isAuthenticatedNow()) return true;
        const mode = activeModeRef.current;

        if (activeLiveSongRef.current && (mode === 'anibeats' || mode === 'video')) {
          if (allowRestartIfPastSec) {
            const curSec =
              anibeatsSourceRef.current === 'youtube-audio' && ytAudioPlayerRef.current
                ? (ytAudioPlayerRef.current.getCurrentTime?.() ?? 0)
                : (mp3AudioRef.current?.currentTime ?? 0);
            if (curSec > 3) {
              requestAuthenticatedPlayback(
                { title: activeLiveSongRef.current.title, artist: activeLiveSongRef.current.artist },
                () => latestGateActionsRef.current?.restartAndPlayCurrent()
              );
              return false;
            }
          }
          const targetLive = pickNextLiveSong(direction);
          if (targetLive) {
            requestAuthenticatedPlayback(
              { title: targetLive.title, artist: targetLive.artist },
              () => latestGateActionsRef.current?.playExactLive(targetLive, mode)
            );
          }
          return false;
        }

        if (activeYouTubeTrackRef.current && (mode === 'video' || mode === 'anibeats')) {
          if (allowRestartIfPastSec) {
            const curSec =
              anibeatsSourceRef.current === 'youtube-audio' && ytAudioPlayerRef.current
                ? (ytAudioPlayerRef.current.getCurrentTime?.() ?? 0)
                : 0;
            if (curSec > 3) {
              requestAuthenticatedPlayback(
                {
                  title: activeYouTubeTrackRef.current.title,
                  artist: activeYouTubeTrackRef.current.artist,
                },
                () => latestGateActionsRef.current?.restartAndPlayCurrent()
              );
              return false;
            }
          }
          const targetYt = pickNextYouTubeCatalogTrack(direction);
          if (targetYt) {
            requestAuthenticatedPlayback(
              { title: targetYt.title, artist: targetYt.artist },
              () => latestGateActionsRef.current?.playYouTubeCatalogTrack(targetYt)
            );
          }
          return false;
        }

        if (
          allowRestartIfPastSec &&
          syncModeRef.current === 'web-audio-fft' &&
          audioSourceKindRef.current === 'local-file' &&
          localAudioRef.current &&
          localAudioRef.current.currentTime > 3
        ) {
          requestAuthenticatedPlayback(getCurrentMusicInfo(), () =>
            latestGateActionsRef.current?.restartAndPlayCurrent()
          );
          return false;
        }

        if (mode === 'anibeats' && syncModeRef.current !== 'web-audio-fft') {
          if (allowRestartIfPastSec) {
            const curSec =
              anibeatsSourceRef.current === 'youtube-audio' && ytAudioPlayerRef.current
                ? (ytAudioPlayerRef.current.getCurrentTime?.() ?? 0)
                : (mp3AudioRef.current?.currentTime ?? 0);
            if (curSec > 3) {
              requestAuthenticatedPlayback(getCurrentMusicInfo(), () =>
                latestGateActionsRef.current?.restartAndPlayCurrent()
              );
              return false;
            }
          }
          if (activeRadarUploadRef.current) {
            const targetRadar = pickNextRadarUpload(direction);
            if (targetRadar) {
              requestAuthenticatedPlayback(
                { title: targetRadar.title, artist: targetRadar.artistName },
                () => latestGateActionsRef.current?.playRadarUpload(targetRadar)
              );
            }
            return false;
          }
          if (activeJamendoTrackRef.current) {
            const targetJamendo = pickNextJamendoTrack(direction);
            if (targetJamendo) {
              requestAuthenticatedPlayback(
                { title: targetJamendo.title, artist: targetJamendo.artistName },
                () => latestGateActionsRef.current?.playJamendoTrack(targetJamendo)
              );
            }
            return false;
          }
        }

        if (queue.length > 0 && activeTrackRef.current) {
          const targetCurated = queue[pickNextIndex(direction)];
          if (targetCurated) {
            requestAuthenticatedPlayback(
              { title: targetCurated.title, artist: targetCurated.artist },
              () => latestGateActionsRef.current?.playExactCurated(targetCurated, mode)
            );
          }
        }
        return false;
      },
      [
        getCurrentMusicInfo,
        isAuthenticatedNow,
        pickNextIndex,
        pickNextJamendoTrack,
        pickNextLiveSong,
        pickNextRadarUpload,
        pickNextYouTubeCatalogTrack,
        queue,
        requestAuthenticatedPlayback,
      ]
    );

    const handleNextTrack = useCallback(
      (autoPlay = true, isManualSkip = false) => {
        if (activeAudiobookRef.current && activeModeRef.current === 'anibeats') {
          const book = activeAudiobookRef.current;
          const nextIdx = activeAudiobookChapterIndexRef.current + 1;
          if (nextIdx < book.chapters.length) {
            startAudiobookChapter(book, nextIdx, 0, audiobookSpeedRef.current);
            return;
          }
          setStatus('idle');
          return;
        }
        if (activePodcastEpisodeRef.current && activeModeRef.current === 'anibeats') {
          const nextEp = pickNextPodcastEpisode(1);
          if (nextEp) {
            startPodcastEpisode(nextEp, undefined, undefined);
            return;
          }
        }
        if (!isAuthenticatedNow()) {
          if (!isManualSkip) return;
          gateMusicNavigation(1, false);
          return;
        }
        if (activeLiveSongRef.current && (activeModeRef.current === 'anibeats' || activeModeRef.current === 'video')) {
          if (isManualSkip) {
            const skippedSong = activeLiveSongRef.current;
            const audioSec = Number(mp3AudioRef.current?.currentTime ?? 0);
            const wallSec =
              liveSongStartedAtMsRef.current > 0
                ? (Date.now() - liveSongStartedAtMsRef.current) / 1000
                : audioSec;
            const playedSec = audioSec > 0.25 ? audioSec : wallSec;
            if (playedSec < 10) {
              onLiveTrackSkippedEarlyRef.current?.(skippedSong, playedSec);
            }
          }
          const nextLive = pickNextLiveSong(1);
          if (nextLive) {
            if (
              activeModeRef.current === 'video' &&
              !nextLive.isFreeLibraryPocket &&
              isValidYoutubeVideoId(nextLive.youtube_id) &&
              !failedYoutubeIdsRef.current.has(nextLive.youtube_id.trim())
            ) {
              activeLiveSongRef.current = nextLive;
              setActiveLiveSong(nextLive);
              startHiddenYoutubeAudio(
                liveSongToSonicItem(nextLive),
                nextLive.youtube_id,
                autoPlay,
                false,
                true,
                'video'
              );
            } else {
              startLiveSong(nextLive, undefined, autoPlay);
            }
            return;
          }
        }
        if (activeYouTubeTrackRef.current && (activeModeRef.current === 'video' || activeModeRef.current === 'anibeats')) {
          const nextYt = pickNextYouTubeCatalogTrack(1);
          if (nextYt) {
            startYouTubeCatalogTrack(nextYt, undefined, autoPlay);
            return;
          }
        }
        if (activeModeRef.current === 'anibeats' && syncModeRef.current !== 'web-audio-fft') {
          if (activeRadarUploadRef.current) {
            const nextRadar = pickNextRadarUpload(1);
            if (nextRadar) {
              startRadarUpload(nextRadar, undefined, autoPlay);
              return;
            }
          }
          if (activeJamendoTrackRef.current) {
            const nextJamendo = pickNextJamendoTrack(1);
            if (nextJamendo) {
              startJamendoTrack(nextJamendo, undefined, autoPlay);
              return;
            }
          }
          if (queue.length === 0 || !activeTrackRef.current) return;
          const nextCurated = queue[pickNextIndex(1)];
          if (nextCurated) {
            onSelectTrack(nextCurated.id);
            startMp3Track(nextCurated, autoPlay);
          }
          return;
        }
        if (queue.length === 0 || !activeTrackRef.current) return;
        const next = queue[pickNextIndex(1)];
        if (!next) return;
        onSelectTrack(next.id);
        launchTrackInMode(next, activeModeRef.current, autoPlay);
      },
      [
        gateMusicNavigation,
        isAuthenticatedNow,
        launchTrackInMode,
        onSelectTrack,
        pickNextIndex,
        pickNextJamendoTrack,
        pickNextLiveSong,
        pickNextPodcastEpisode,
        pickNextRadarUpload,
        pickNextYouTubeCatalogTrack,
        queue,
        startHiddenYoutubeAudio,
        startAudiobookChapter,
        startJamendoTrack,
        startLiveSong,
        startMp3Track,
        startPodcastEpisode,
        startRadarUpload,
        startYouTubeCatalogTrack,
      ]
    );

    const handlePrevTrack = useCallback(() => {
      if (activeAudiobookRef.current && activeModeRef.current === 'anibeats') {
        if (mp3AudioRef.current && mp3AudioRef.current.currentTime > 4) {
          handleSeek(0);
          return;
        }
        const book = activeAudiobookRef.current;
        const prevIdx = Math.max(0, activeAudiobookChapterIndexRef.current - 1);
        startAudiobookChapter(book, prevIdx, 0, audiobookSpeedRef.current);
        return;
      }
      if (activePodcastEpisodeRef.current && activeModeRef.current === 'anibeats') {
        if (mp3AudioRef.current && mp3AudioRef.current.currentTime > 4) {
          handleSeek(0);
          return;
        }
        const prevEp = pickNextPodcastEpisode(-1);
        if (prevEp) {
          startPodcastEpisode(prevEp, undefined, undefined);
          return;
        }
      }
      if (!gateMusicNavigation(-1, true)) {
        return;
      }
      if (activeLiveSongRef.current && (activeModeRef.current === 'anibeats' || activeModeRef.current === 'video')) {
        if (
          (activeModeRef.current === 'anibeats' || activeModeRef.current === 'video') &&
          anibeatsSourceRef.current === 'youtube-audio' &&
          ytAudioPlayerRef.current
        ) {
          const curYt = ytAudioPlayerRef.current.getCurrentTime?.() ?? 0;
          if (curYt > 3) {
            ytAudioPlayerRef.current.seekTo?.(0, true);
            setPositionMs(0);
            return;
          }
        } else if (mp3AudioRef.current && mp3AudioRef.current.currentTime > 3) {
          mp3AudioRef.current.currentTime = 0;
          setPositionMs(0);
          return;
        }
        const prevLive = pickNextLiveSong(-1);
        if (prevLive) {
          const wasPlaying = status === 'playing';
          if (
            activeModeRef.current === 'video' &&
            !prevLive.isFreeLibraryPocket &&
            isValidYoutubeVideoId(prevLive.youtube_id) &&
            !failedYoutubeIdsRef.current.has(prevLive.youtube_id.trim())
          ) {
            activeLiveSongRef.current = prevLive;
            setActiveLiveSong(prevLive);
            startHiddenYoutubeAudio(
              liveSongToSonicItem(prevLive),
              prevLive.youtube_id,
              wasPlaying,
              false,
              true,
              'video'
            );
          } else {
            startLiveSong(prevLive, undefined, wasPlaying);
          }
          return;
        }
      }
      if (activeYouTubeTrackRef.current && (activeModeRef.current === 'video' || activeModeRef.current === 'anibeats')) {
        if (anibeatsSourceRef.current === 'youtube-audio' && ytAudioPlayerRef.current) {
          const curYt = ytAudioPlayerRef.current.getCurrentTime?.() ?? 0;
          if (curYt > 3) {
            ytAudioPlayerRef.current.seekTo?.(0, true);
            setPositionMs(0);
            return;
          }
        }
        const prevYt = pickNextYouTubeCatalogTrack(-1);
        if (prevYt) {
          startYouTubeCatalogTrack(prevYt, undefined, status === 'playing');
          return;
        }
      }
      if (syncMode === 'web-audio-fft' && audioSourceKind === 'local-file' && localAudioRef.current) {
        if (localAudioRef.current.currentTime > 3) {
          localAudioRef.current.currentTime = 0;
          setPositionMs(0);
          return;
        }
      } else if (activeModeRef.current === 'anibeats') {
        if (anibeatsSourceRef.current === 'youtube-audio' && ytAudioPlayerRef.current) {
          const curYt = ytAudioPlayerRef.current.getCurrentTime?.() ?? 0;
          if (curYt > 3) {
            ytAudioPlayerRef.current.seekTo?.(0, true);
            setPositionMs(0);
            return;
          }
        } else if (mp3AudioRef.current && mp3AudioRef.current.currentTime > 3) {
          mp3AudioRef.current.currentTime = 0;
          setPositionMs(0);
          return;
        }
        const wasPlaying = status === 'playing';
        if (activeRadarUploadRef.current) {
          const prevRadar = pickNextRadarUpload(-1);
          if (prevRadar) {
            startRadarUpload(prevRadar, undefined, wasPlaying);
            return;
          }
        }
        if (activeJamendoTrackRef.current) {
          const prevJamendo = pickNextJamendoTrack(-1);
          if (prevJamendo) {
            startJamendoTrack(prevJamendo, undefined, wasPlaying);
            return;
          }
        }
        if (queue.length === 0 || !activeTrackRef.current) return;
        const prevCurated = queue[pickNextIndex(-1)];
        if (prevCurated) {
          onSelectTrack(prevCurated.id);
          startMp3Track(prevCurated, wasPlaying);
        }
        return;
      } else if (activeModeRef.current === 'spotify') {
        if (spotifyUsingPreviewRef.current && mp3AudioRef.current) {
          if (mp3AudioRef.current.currentTime > 3) {
            mp3AudioRef.current.currentTime = 0;
            setPositionMs(0);
            return;
          }
        } else if (positionMs > 4000 && controllerRef.current && spotifyReadyRef.current) {
          safeSpotifyCall(() => controllerRef.current?.seek(0));
          setPositionMs(0);
          return;
        }
      }

      if (queue.length === 0 || !activeTrackRef.current) return;
      const prev = queue[pickNextIndex(-1)];
      if (!prev) return;
      const wasPlaying = status === 'playing';
      onSelectTrack(prev.id);
      launchTrackInMode(prev, activeModeRef.current, wasPlaying);
    }, [
      audioSourceKind,
      gateMusicNavigation,
      launchTrackInMode,
      onSelectTrack,
      pickNextIndex,
      pickNextJamendoTrack,
      pickNextLiveSong,
      pickNextPodcastEpisode,
      pickNextRadarUpload,
      pickNextYouTubeCatalogTrack,
      positionMs,
      queue,
      startHiddenYoutubeAudio,
      startJamendoTrack,
      startLiveSong,
      startMp3Track,
      startPodcastEpisode,
      startRadarUpload,
      startYouTubeCatalogTrack,
      status,
      syncMode,
    ]);

    handleNextRef.current = handleNextTrack;

    const targetSpotifyUri = useMemo(
      () =>
        activeYouTubeTrack || activeJamendoTrack || activeRadarUpload || activeLiveSong
          ? null
          : spotifyUrlToUri(activeTrack?.spotifyUrl),
      [activeJamendoTrack, activeLiveSong, activeRadarUpload, activeTrack?.spotifyUrl, activeYouTubeTrack]
    );

    // Destroy Spotify controller strictly on unmount
    useEffect(() => {
      return () => {
        spotifyReadyRef.current = false;
        spotifyPlayingRef.current = false;
        if (controllerRef.current) {
          const ctrl = controllerRef.current;
          controllerRef.current = null;
          safeSpotifyCall(() => ctrl.destroy());
        }
      };
    }, []);

    // Lazy-initialize Spotify Embed IFrame controller ONLY once Spotify mode without a preview URL is actually active
    useEffect(() => {
      const host = spotifyEmbedHostRef.current;
      if (activeMode !== 'spotify' || spotifyUsingPreview) {
        return;
      }
      if (!targetSpotifyUri) {
        if (!controllerRef.current) {
          setSpotifyStatus('external-only');
        }
        return;
      }

      if (controllerRef.current) {
        if (targetSpotifyUri !== lastLoadedUriRef.current) {
          lastLoadedUriRef.current = targetSpotifyUri;
          spotifyPlayingRef.current = false;
          safeSpotifyCall(() => controllerRef.current?.loadUri(targetSpotifyUri));
        }
        return;
      }

      if (!host || spotifyInitializingRef.current) return;
      spotifyInitializingRef.current = true;
      spotifyReadyRef.current = false;
      spotifyPlayingRef.current = false;
      lastLoadedUriRef.current = targetSpotifyUri;
      let cancelled = false;
      setSpotifyStatus('initializing');

      loadSpotifyIframeApi()
        .then((api) => {
          spotifyInitializingRef.current = false;
          if (cancelled || !spotifyEmbedHostRef.current) return;
          api.createController(
            spotifyEmbedHostRef.current,
            {
              uri: targetSpotifyUri,
              width: '100%',
              height: 80,
              theme: '0',
            },
            (controller) => {
              if (cancelled) {
                safeSpotifyCall(() => controller.destroy());
                return;
              }

              controllerRef.current = controller;

              if (lastLoadedUriRef.current && lastLoadedUriRef.current !== targetSpotifyUri) {
                safeSpotifyCall(() => controller.loadUri(lastLoadedUriRef.current!));
              }

              controller.addListener('ready', () => {
                spotifyReadyRef.current = true;
                setSpotifyStatus('ready');
                if (
                  activeModeRef.current === 'spotify' &&
                  pendingAutoPlayRef.current &&
                  isAuthenticatedNow()
                ) {
                  safeSpotifyCall(() => controller.play());
                }
              });

              controller.addListener('playback_started', () => {
                spotifyReadyRef.current = true;
                if (!isAuthenticatedNow() && !latestGateActionsRef.current?.isNonMusicActive()) {
                  spotifyPlayingRef.current = false;
                  pendingAutoPlayRef.current = false;
                  safeSpotifyCall(() => controller.pause());
                  const info = latestGateActionsRef.current?.getCurrentMusicInfo() ?? {};
                  requestAuthenticatedPlayback(info, () => {
                    latestGateActionsRef.current?.togglePlay();
                  });
                  return;
                }
                spotifyPlayingRef.current = true;
                pendingAutoPlayRef.current = false;
                if (loadingResetTimerRef.current !== null) {
                  window.clearTimeout(loadingResetTimerRef.current);
                  loadingResetTimerRef.current = null;
                }
                setSpotifyStatus('ready');

                if (mp3AudioRef.current && !mp3AudioRef.current.paused) {
                  mp3AudioRef.current.pause();
                }
                if (
                  syncModeRef.current === 'web-audio-fft' &&
                  audioSourceKindRef.current === 'local-file'
                ) {
                  localAudioRef.current?.pause();
                  setSyncMode('playback-sync');
                }
                if (activeModeRef.current !== 'spotify') {
                  activeModeRef.current = 'spotify';
                  setActiveMode('spotify');
                }
                setStatus('playing');
              });

              controller.addListener('playback_update', (ev) => {
                spotifyReadyRef.current = true;
                if (activeModeRef.current !== 'spotify') {
                  return;
                }
                if (
                  syncModeRef.current === 'web-audio-fft' &&
                  audioSourceKindRef.current === 'local-file'
                ) {
                  return;
                }
                const { isPaused, isBuffering, duration, position } = ev.data;
                spotifyPlayingRef.current = !isPaused;
                setSpotifyStatus('ready');
                setPositionMs(Math.max(0, position || 0));
                if (duration > 0) {
                  setDurationMs(duration);
                }

                if (!isPaused) {
                  pendingAutoPlayRef.current = false;
                  if (loadingResetTimerRef.current !== null) {
                    window.clearTimeout(loadingResetTimerRef.current);
                    loadingResetTimerRef.current = null;
                  }
                  setStatus('playing');
                } else if (isBuffering) {
                  setStatus('loading');
                } else if (!pendingAutoPlayRef.current) {
                  if ((position || 0) > 250) {
                    setStatus('paused');
                  } else {
                    setStatus('idle');
                  }
                }

                if (duration > 2000 && position >= duration - 750 && !isPaused) {
                  if (!trackEndedHandledRef.current) {
                    trackEndedHandledRef.current = true;
                    if (repeatModeRef.current === 'track') {
                      safeSpotifyCall(() => {
                        controller.seek(0);
                        controller.play();
                      });
                    } else if (repeatModeRef.current === 'queue') {
                      handleNextRef.current(true);
                    }
                  }
                } else if (duration > 0 && position < duration - 1500) {
                  trackEndedHandledRef.current = false;
                }
              });
            }
          );
        })
        .catch(() => {
          spotifyInitializingRef.current = false;
          if (!cancelled) {
            setSpotifyStatus('basic-embed');
          }
        });

      return () => {
        cancelled = true;
      };
    }, [activeMode, spotifyEmbedHostRef, spotifyUsingPreview, targetSpotifyUri]);

    // Keep active HTML <audio> deck, local <audio>, and hidden YouTube audio player volume synced
    useEffect(() => {
      const nextVol = muted ? 0 : volume;
      if (localAudioRef.current) {
        localAudioRef.current.volume = nextVol;
      }
      const activeHtmlEl = getAudioElForSlot(activeAudioSlotRef.current);
      if (activeHtmlEl) {
        activeHtmlEl.volume = nextVol;
      }
      if (ytAudioPlayerRef.current && ytAudioReadyRef.current) {
        try {
          if (muted) {
            ytAudioPlayerRef.current.mute();
          } else {
            ytAudioPlayerRef.current.unMute();
            ytAudioPlayerRef.current.setVolume(Math.round(volume * 100));
          }
        } catch {
          // ignore
        }
      }
    }, [getAudioElForSlot, muted, volume]);

    const triggerGaplessTransition = useCallback(
      (kind: 'youtube' | 'mp3', trackKey: string) => {
        if (gaplessTriggeredForIdRef.current === trackKey) return;
        gaplessTriggeredForIdRef.current = trackKey;
        clearGaplessFade();

        const startVol = mutedRef.current ? 0 : volumeRef.current ?? 1;
        let step = 0;
        const steps = 4;
        gaplessFadeTimerRef.current = window.setInterval(() => {
          step += 1;
          const factor = Math.max(0.15, 1 - step / steps);
          if (kind === 'youtube' && ytAudioPlayerRef.current && ytAudioReadyRef.current) {
            try {
              ytAudioPlayerRef.current.setVolume?.(Math.round(startVol * factor * 100));
            } catch {
              // ignore
            }
          } else if (kind === 'mp3') {
            const activeEl = getAudioElForSlot(activeAudioSlotRef.current);
            if (activeEl) {
              activeEl.volume = Math.max(0, Math.min(1, startVol * factor));
            }
          }
          if (step >= steps) {
            clearGaplessFade();
            if (!trackEndedHandledRef.current) {
              trackEndedHandledRef.current = true;
              consecutiveAutoSkipsRef.current = 0;
              handleNextRef.current(true);
            }
          }
        }, 120);
      },
      [clearGaplessFade, getAudioElForSlot]
    );

    // Poll unified YouTube IFrame audio/video time, duration, and gapless transition while playing
    useEffect(() => {
      if (
        (activeMode !== 'anibeats' && activeMode !== 'video') ||
        anibeatsSource !== 'youtube-audio' ||
        (status !== 'playing' && status !== 'loading')
      ) {
        return;
      }
      const timer = window.setInterval(() => {
        const player = ytAudioPlayerRef.current;
        if (!player || !ytAudioReadyRef.current) return;
        const curSec = player.getCurrentTime?.();
        const durSec = player.getDuration?.();

        if (typeof durSec === 'number' && Number.isFinite(durSec) && durSec > 0) {
          setDurationMs(durSec * 1000);
        }

        if (typeof curSec === 'number' && Number.isFinite(curSec)) {
          const curMs = Math.max(0, curSec * 1000);
          setPositionMs(curMs);
          if (curSec > 0.25) {
            clearYtStallTimer();
            setManualStatusMessage(null);
            setPlaybackFailed(false);
            consecutiveAutoSkipsRef.current = 0;
            if (statusRef.current !== 'playing') {
              if (!mutedRef.current) {
                try {
                  player.unMute?.();
                  player.setVolume?.(Math.round((volumeRef.current ?? 1) * 100));
                } catch {
                  // ignore
                }
              }
              setStatus('playing');
            }
          }
          if (
            typeof durSec === 'number' &&
            Number.isFinite(durSec) &&
            durSec > 10 &&
            curSec > 5 &&
            durSec - curSec <= 1.0 &&
            repeatModeRef.current === 'queue' &&
            !trackEndedHandledRef.current
          ) {
            const key =
              activeLiveSongRef.current?.id ||
              activeYouTubeTrackRef.current?.id ||
              activeTrackRef.current?.id ||
              'yt';
            triggerGaplessTransition('youtube', key);
          }
        }
        const ytState = player.getPlayerState?.();
        if (ytState === 1 && statusRef.current !== 'playing') {
          clearYtStallTimer();
          setManualStatusMessage(null);
          setPlaybackFailed(false);
          consecutiveAutoSkipsRef.current = 0;
          setStatus('playing');
        }
      }, 250);
      return () => window.clearInterval(timer);
    }, [activeMode, anibeatsSource, clearYtStallTimer, status, triggerGaplessTransition]);

    // Shared helper to pre-resolve audio stream + warm 32KB range + optionally buffer onto standby <audio> deck
    const warmTrackStreamForPreload = useCallback(
      (
        item: {
          songKey: string;
          title: string;
          artist: string;
          room?: string;
          vibe?: string;
          youtubeId?: string;
          audioUrl?: string;
          previewUrl?: string;
          songId?: string;
          playlistId?: string;
          durationSec?: number;
          isFreeLibraryPocket?: boolean;
          coverUrl?: string;
        },
        bufferOnStandbyDeck: boolean
      ): Promise<void> => {
        preloadLiveSongThumbnail({ cover_url: item.coverUrl }, 48);
        return resolveUnifiedPlayWithSessionCache({
          title: item.title,
          artist: item.artist,
          room: item.room,
          vibe: item.vibe,
          youtubeId: item.youtubeId,
          audioUrl: item.audioUrl,
          previewUrl: item.previewUrl,
          songId: item.songId,
          playlistId: item.playlistId,
          durationSec: item.durationSec,
          isFreeLibraryPocket: item.isFreeLibraryPocket,
          quality: audioQualityRef.current,
          preload: true,
        })
          .then((resolved) => {
            if (!resolved?.url) return;
            const target = adjustStreamUrlForQuality(resolved, audioQualityRef.current);
            warmAudioStreamRangeOnce(target.streamUrl);

            if (bufferOnStandbyDeck && !currentUnifiedMetaRef.current?.upgrading) {
              const standbySlot: 'a' | 'b' =
                activeAudioSlotRef.current === 'a' ? 'b' : 'a';
              const standbyEl = getAudioElForSlot(standbySlot);
              const curStandby = standbyPreloadTargetRef.current;
              if (
                standbyEl &&
                (!curStandby ||
                  curStandby.trackKey !== item.songKey ||
                  curStandby.streamUrl !== target.streamUrl)
              ) {
                standbyPreloadTargetRef.current = {
                  trackKey: item.songKey,
                  streamUrl: target.streamUrl,
                  res: resolved,
                  bitrateKbps: target.bitrateKbps,
                  deck: standbySlot,
                };
                try {
                  standbyEl.volume = 0;
                  standbyEl.preload = 'auto';
                  standbyEl.src = target.streamUrl;
                  standbyEl.load();
                } catch {
                  // ignore browser preload restrictions
                }
              }
            }
          })
          .catch(() => {});
      },
      [getAudioElForSlot]
    );

    // Prefetch next 2 queued tracks or next podcast episode for ZERO-gap transitions
    useEffect(() => {
      if (status !== 'playing' || isLocalAudioMode) return;

      if (activePodcastEpisode) {
        const list = podcastQueueRef.current;
        if (list.length <= 1) return;
        const curIdx = list.findIndex((ep) => ep.id === activePodcastEpisode.id);
        if (curIdx < 0) return;
        const nextEp = list[(curIdx + 1) % list.length];
        if (nextEp?.id && (nextEp.audioUrl || nextEp.feedUrl || nextEp.podcastId)) {
          void resolvePodcastPlayUrl(nextEp).then((resolved) => {
            if (resolved?.lightStreamUrl) {
              warmAudioStreamRangeOnce(resolved.lightStreamUrl);
            }
          });
        }
        return;
      }

      if (activeLiveSong) {
        const list = liveSongQueueRef.current;
        if (list.length <= 1) return;
        const curIdx = list.findIndex((s) => s.id === activeLiveSong.id);
        if (curIdx < 0) return;

        const count = Math.min(2, list.length - 1);
        for (let offset = 1; offset <= count; offset++) {
          const nextSong = list[(curIdx + offset) % list.length];
          if (!nextSong || nextSong.isFreeLibraryPocket) continue;
          const songKey = buildPlaySongCacheKey(nextSong.title, nextSong.artist, nextSong.room);
          void warmTrackStreamForPreload(
            {
              songKey,
              title: nextSong.title,
              artist: nextSong.artist,
              room: nextSong.room,
              vibe: nextSong.vibe,
              youtubeId: nextSong.youtube_id,
              audioUrl: nextSong.audio_url,
              previewUrl: nextSong.preview_url,
              songId: nextSong.id,
              playlistId: extractVaultPlaylistIdFromSongId(nextSong.id),
              durationSec: nextSong.durationSec,
              isFreeLibraryPocket: Boolean(nextSong.isFreeLibraryPocket),
              coverUrl: nextSong.cover_url,
            },
            offset === 1
          );
        }
        return;
      }

      if (
        activeTrack &&
        !activeJamendoTrack &&
        !activeRadarUpload &&
        !activeYouTubeTrack &&
        queue.length > 1
      ) {
        const curIdx = queue.findIndex((t) => t.id === activeTrack.id);
        if (curIdx < 0) return;
        const count = Math.min(2, queue.length - 1);
        for (let offset = 1; offset <= count; offset++) {
          const nextTrack = queue[(curIdx + offset) % queue.length];
          if (!nextTrack || nextTrack.collection?.includes('Free Library')) continue;
          const songKey = buildPlaySongCacheKey(
            nextTrack.title,
            nextTrack.artist,
            nextTrack.roomKey
          );
          void warmTrackStreamForPreload(
            {
              songKey,
              title: nextTrack.title,
              artist: nextTrack.artist,
              room: nextTrack.roomKey,
              youtubeId: nextTrack.youtubeVideoId,
              durationSec: nextTrack.durationMs ? Math.round(nextTrack.durationMs / 1000) : undefined,
              coverUrl: nextTrack.artworkUrl,
            },
            offset === 1
          );
        }
      }
    }, [
      activeJamendoTrack,
      activeLiveSong,
      activePodcastEpisode,
      activeRadarUpload,
      activeTrack,
      activeYouTubeTrack,
      audioQuality,
      isLocalAudioMode,
      queue,
      status,
      warmTrackStreamForPreload,
    ]);

    // Preload a single live track in background so first PLAY starts in <1s
    const preloadLiveSong = useCallback(
      (song: LiveBeatsSong) => {
        preloadLiveSongThumbnail(song, 48);
        if (song.isFreeLibraryPocket) return;

        const hasActiveSession = Boolean(
          activeLiveSongRef.current ||
            activeJamendoTrackRef.current ||
            activeRadarUploadRef.current ||
            activeYouTubeTrackRef.current ||
            activeTrackRef.current ||
            statusRef.current === 'playing' ||
            statusRef.current === 'loading'
        );

        const songKey = buildPlaySongCacheKey(song.title, song.artist, song.room);
        void warmTrackStreamForPreload(
          {
            songKey,
            title: song.title,
            artist: song.artist,
            room: song.room,
            vibe: song.vibe,
            youtubeId: song.youtube_id,
            audioUrl: song.audio_url,
            previewUrl: song.preview_url,
            songId: song.id,
            playlistId: extractVaultPlaylistIdFromSongId(song.id),
            durationSec: song.durationSec,
            coverUrl: song.cover_url,
          },
          !hasActiveSession
        );
      },
      [warmTrackStreamForPreload]
    );

    // Preload a batch of songs (lobby room starters or playlist top-3) with max 2 concurrent fetches
    const preloadSongsBatch = useCallback(
      (songs: LiveBeatsSong[]) => {
        const candidates = songs.filter((s) => s && !s.isFreeLibraryPocket && s.title && s.artist).slice(0, 2);
        if (candidates.length === 0) return;

        const hasActiveSession = Boolean(
          activeLiveSongRef.current ||
            activeJamendoTrackRef.current ||
            activeRadarUploadRef.current ||
            activeYouTubeTrackRef.current ||
            activeTrackRef.current ||
            statusRef.current === 'playing' ||
            statusRef.current === 'loading'
        );

        let cursor = 0;
        const concurrency = Math.min(2, candidates.length);
        const runWorker = async () => {
          while (cursor < candidates.length) {
            const idx = cursor++;
            const song = candidates[idx];
            if (!song) continue;
            const songKey = buildPlaySongCacheKey(song.title, song.artist, song.room);
            await warmTrackStreamForPreload(
              {
                songKey,
                title: song.title,
                artist: song.artist,
                room: song.room,
                vibe: song.vibe,
                youtubeId: song.youtube_id,
                audioUrl: song.audio_url,
                previewUrl: song.preview_url,
                songId: song.id,
                playlistId: extractVaultPlaylistIdFromSongId(song.id),
                durationSec: song.durationSec,
                coverUrl: song.cover_url,
              },
              idx === 0 && !hasActiveSession
            );
          }
        };

        for (let w = 0; w < concurrency; w++) {
          void runWorker();
        }
      },
      [warmTrackStreamForPreload]
    );

    // Switch quality mode ('auto' -> 'data-saver' -> 'high' -> 'auto') with instant live crossfade when playing
    const applyQualityChange = useCallback(
      (nextQuality: AudioQualityMode) => {
        audioQualityRef.current = nextQuality;
        setAudioQuality(nextQuality);
        saveAudioQuality(nextQuality);
        standbyPreloadTargetRef.current = null;

        const meta = currentUnifiedMetaRef.current;
        if (!meta || activeModeRef.current !== 'anibeats') return;

        const target = adjustStreamUrlForQuality(meta.res, nextQuality);
        meta.activeBitrate = target.bitrateKbps;
        meta.upgraded = target.isHigh || nextQuality === 'data-saver' || !meta.res.highUrl;
        setActiveBitrateKbps(target.bitrateKbps);

        const activeEl = getAudioElForSlot(activeAudioSlotRef.current);
        if (!activeEl || !target.streamUrl) return;
        if (activeEl.src.endsWith(target.streamUrl) || activeEl.src === target.streamUrl) {
          return;
        }

        setResolvedStreamUrl(target.streamUrl);

        if (activeEl.paused) {
          const curTime = activeEl.currentTime;
          activeEl.src = target.streamUrl;
          activeEl.load();
          try {
            activeEl.currentTime = curTime;
          } catch {
            // ignore seek clamp
          }
          return;
        }

        const upEl = upgradeAudioRef.current;
        if (!upEl) return;
        meta.upgrading = true;
        const expectedNonce = meta.nonce;
        const cleanup = () => {
          upEl.removeEventListener('canplay', onReady);
          upEl.removeEventListener('error', onErr);
          window.clearTimeout(guard);
        };
        const onErr = () => {
          cleanup();
          clearAudioElement(upEl);
          meta.upgrading = false;
        };
        const guard = window.setTimeout(onErr, 12000);
        const onReady = () => {
          cleanup();
          if (playRequestNonceRef.current !== expectedNonce || activeEl.paused) {
            clearAudioElement(upEl);
            meta.upgrading = false;
            return;
          }
          try {
            upEl.currentTime = activeEl.currentTime + 0.04;
          } catch {
            // ignore seek clamp
          }
          upEl.volume = 0;
          void upEl
            .play()
            .then(() => {
              if (playRequestNonceRef.current !== expectedNonce) {
                clearAudioElement(upEl);
                meta.upgrading = false;
                return;
              }
              clearDeckCrossfade();
              const targetVol = mutedRef.current ? 0 : volumeRef.current;
              let step = 0;
              const steps = 4;
              deckCrossfadeTimerRef.current = window.setInterval(() => {
                step += 1;
                const prog = Math.min(1, step / steps);
                upEl.volume = Math.max(0, Math.min(1, targetVol * prog));
                activeEl.volume = Math.max(0, Math.min(1, targetVol * (1 - prog)));
                if (step >= steps) {
                  clearDeckCrossfade();
                  activeEl.pause();
                  setActiveAudioSlot('upgrade');
                  upEl.volume = mutedRef.current ? 0 : volumeRef.current;
                  meta.upgrading = false;
                }
              }, 40);
            })
            .catch(() => {
              onErr();
            });
        };
        upEl.addEventListener('canplay', onReady, { once: true });
        upEl.addEventListener('error', onErr, { once: true });
        upEl.volume = 0;
        upEl.src = target.streamUrl;
        upEl.load();
      },
      [clearDeckCrossfade, getAudioElForSlot, setActiveAudioSlot]
    );

    const cycleAudioQuality = useCallback(() => {
      const cur = audioQualityRef.current;
      const next: AudioQualityMode =
        cur === 'auto' ? 'data-saver' : cur === 'data-saver' ? 'high' : 'auto';
      applyQualityChange(next);
    }, [applyQualityChange]);

    const handleTogglePlay = useCallback(() => {
      if (!isNonMusicActive() && !isAuthenticatedNow()) {
        const isCurrentlyPlayingMusic =
          statusRef.current === 'playing' ||
          (syncMode === 'web-audio-fft' &&
            audioSourceKind === 'local-file' &&
            Boolean(localAudioRef.current && !localAudioRef.current.paused));
        if (!isCurrentlyPlayingMusic) {
          const hasMusicTarget = Boolean(
            activeLiveSongRef.current ||
              activeYouTubeTrackRef.current ||
              activeRadarUploadRef.current ||
              activeJamendoTrackRef.current ||
              activeTrackRef.current ||
              (syncMode === 'web-audio-fft' &&
                audioSourceKind === 'local-file' &&
                localAudioRef.current)
          );
          if (hasMusicTarget) {
            requestAuthenticatedPlayback(getCurrentMusicInfo(), () => {
              latestGateActionsRef.current?.togglePlay();
            });
          }
          return;
        }
      }
      clearGaplessFade();
      setPlaybackFailed(false);
      if (syncMode === 'web-audio-fft' && audioSourceKind === 'local-file' && localAudioRef.current) {
        webAudioEngine.attachAudioElement(localAudioRef.current);
        webAudioEngine.resumeIfNeeded();
        if (localAudioRef.current.paused) {
          stopOtherSources('anibeats');
          void localAudioRef.current.play();
        } else {
          localAudioRef.current.pause();
        }
        return;
      }

      if (activeModeRef.current === 'anibeats') {
        if (activeAudiobookRef.current) {
          const book = activeAudiobookRef.current;
          const chIdx = activeAudiobookChapterIndexRef.current;
          const audio = mp3AudioRef.current;
          if (!audio || !audio.src) {
            startAudiobookChapter(book, chIdx, undefined, audiobookSpeedRef.current);
            return;
          }
          if (audio.paused) {
            stopOtherSources('anibeats');
            pauseHiddenYoutube();
            audio.playbackRate = audiobookSpeedRef.current;
            setStatus('loading');
            void audio.play().catch(() => setStatus('paused'));
          } else {
            audio.pause();
            persistCurrentAudiobookProgress(true);
            emitAudiobookPauseBookmark();
          }
          return;
        }
        if (activePodcastEpisodeRef.current) {
          const ep = activePodcastEpisodeRef.current;
          const audio = mp3AudioRef.current;
          if (!audio || !audio.src) {
            startPodcastEpisode(ep, undefined, undefined);
            return;
          }
          if (audio.paused) {
            stopOtherSources('anibeats');
            pauseHiddenYoutube();
            audio.playbackRate = playbackRateRef.current;
            setStatus('loading');
            void audio.play().catch(() => setStatus('paused'));
          } else {
            audio.pause();
            persistCurrentPodcastProgress(true);
          }
          return;
        }
        if (activeRadarUploadRef.current) {
          const audio = mp3AudioRef.current;
          if (!audio || !audio.src) {
            startRadarUpload(activeRadarUploadRef.current, undefined, true);
            return;
          }
          if (audio.paused) {
            stopOtherSources('anibeats');
            pauseHiddenYoutube();
            setStatus('loading');
            void audio.play().catch(() => setStatus('paused'));
          } else {
            audio.pause();
          }
          return;
        }
        if (activeJamendoTrackRef.current) {
          const audio = mp3AudioRef.current;
          if (!audio || !audio.src) {
            startJamendoTrack(activeJamendoTrackRef.current, undefined, true);
            return;
          }
          if (audio.paused) {
            stopOtherSources('anibeats');
            pauseHiddenYoutube();
            setStatus('loading');
            void audio.play().catch(() => setStatus('paused'));
          } else {
            audio.pause();
          }
          return;
        }

        if (activeLiveSongRef.current) {
          const song = activeLiveSongRef.current;
          if (anibeatsSourceRef.current === 'youtube-audio' && song.youtube_id) {
            if (!ytAudioPlayerRef.current || !ytAudioReadyRef.current) {
              startHiddenYoutubeAudio(liveSongToSonicItem(song), song.youtube_id, true, false, true);
              return;
            }
            if (status === 'playing' || status === 'loading') {
              ytAudioPlayerRef.current.pauseVideo();
              setStatus(positionMs > 200 ? 'paused' : 'idle');
            } else {
              stopOtherSources('anibeats');
              setStatus('loading');
              ytAudioPlayerRef.current.playVideo();
            }
            return;
          }
          const audio = mp3AudioRef.current;
          if (!audio || !audio.src) {
            startLiveSong(song, undefined, true);
            return;
          }
          if (audio.paused) {
            stopOtherSources('anibeats');
            pauseHiddenYoutube();
            setStatus('loading');
            void audio.play().catch(() => setStatus('paused'));
          } else {
            audio.pause();
          }
          return;
        }

        const ytCatalogTrack = activeYouTubeTrackRef.current;
        const ytSourceTrack = ytCatalogTrack
          ? youtubeCatalogToSonicItem(ytCatalogTrack)
          : activeTrack;
        const ytId = ytSourceTrack?.youtubeVideoId?.trim();

        if (ytSourceTrack && ytId && (anibeatsSourceRef.current === 'youtube-audio' || ytCatalogTrack)) {
          if (!ytAudioPlayerRef.current || !ytAudioReadyRef.current) {
            startHiddenYoutubeAudio(ytSourceTrack, ytId, true, Boolean(ytCatalogTrack));
            return;
          }
          if (status === 'playing' || status === 'loading') {
            ytAudioPlayerRef.current.pauseVideo();
            setStatus(positionMs > 200 ? 'paused' : 'idle');
          } else {
            stopOtherSources('anibeats');
            setStatus('loading');
            ytAudioPlayerRef.current.playVideo();
          }
          return;
        }

        if (!activeTrack) return;

        const audio = mp3AudioRef.current;
        if (!audio) return;
        const targetUrl =
          customMp3Urls[activeTrack.id]?.trim() ||
          activeTrack.mp3Url?.trim() ||
          (anibeatsSourceRef.current === 'spotify-preview' ? activeTrack.previewUrl?.trim() : '');
        if (!targetUrl) {
          startMp3Track(activeTrack, true);
          return;
        }
        if (!audio.src || (!audio.src.endsWith(targetUrl) && audio.src !== targetUrl)) {
          startMp3Track(activeTrack, true);
          return;
        }
        if (audio.paused) {
          stopOtherSources('anibeats');
          pauseHiddenYoutube();
          setStatus('loading');
          void audio.play().catch(() => {
            setStatus('paused');
          });
        } else {
          audio.pause();
        }
        return;
      }

      if (activeModeRef.current === 'video') {
        const ytCatalogTrack = activeYouTubeTrackRef.current;
        const liveSong = activeLiveSongRef.current;
        const ytSourceTrack = ytCatalogTrack
          ? youtubeCatalogToSonicItem(ytCatalogTrack)
          : liveSong
            ? liveSongToSonicItem(liveSong)
            : activeTrack;
        const ytId = ytSourceTrack?.youtubeVideoId?.trim();
        if (!ytSourceTrack || !ytId) {
          return;
        }
        if (
          !ytAudioPlayerRef.current ||
          !ytAudioReadyRef.current ||
          loadedYoutubeVideoIdRef.current !== ytId ||
          anibeatsSourceRef.current !== 'youtube-audio'
        ) {
          startHiddenYoutubeAudio(
            ytSourceTrack,
            ytId,
            true,
            Boolean(ytCatalogTrack),
            Boolean(liveSong),
            'video'
          );
          return;
        }
        if (status === 'playing' || status === 'loading') {
          ytAudioPlayerRef.current.pauseVideo();
          setStatus(positionMs > 200 ? 'paused' : 'idle');
        } else {
          stopOtherSources('video');
          setStatus('loading');
          ytAudioPlayerRef.current.playVideo();
        }
        return;
      }

      // Spotify mode
      if (!activeTrack) return;
      if (spotifyUsingPreviewRef.current && mp3AudioRef.current) {
        const audio = mp3AudioRef.current;
        if (audio.paused) {
          stopOtherSources('spotify');
          pauseSpotifyController();
          setStatus('loading');
          void audio.play().catch(() => setStatus('paused'));
        } else {
          audio.pause();
        }
        return;
      }

      stopOtherSources('spotify');
      if (controllerRef.current && spotifyStatus === 'ready') {
        if (status === 'playing') {
          pendingAutoPlayRef.current = false;
          safeSpotifyCall(() => controllerRef.current?.pause());
        } else {
          pendingAutoPlayRef.current = true;
          setStatus('loading');
          safeSpotifyCall(() => controllerRef.current?.togglePlay());
          scheduleLoadingSafetyReset();
        }
        return;
      }
    }, [
      activeTrack,
      audioSourceKind,
      clearGaplessFade,
      customMp3Urls,
      getCurrentMusicInfo,
      isAuthenticatedNow,
      isNonMusicActive,
      pauseHiddenYoutube,
      pauseSpotifyController,
      positionMs,
      requestAuthenticatedPlayback,
      scheduleLoadingSafetyReset,
      spotifyStatus,
      startHiddenYoutubeAudio,
      startJamendoTrack,
      startLiveSong,
      startMp3Track,
      startRadarUpload,
      status,
      stopOtherSources,
      syncMode,
      webAudioEngine,
    ]);

    const retryCurrentTrack = useCallback(() => {
      setPlaybackFailed(false);
      setManualStatusMessage('Trying another source...');
      setAudioNotice(null);
      failedAudioUrlsRef.current.clear();

      if (activeAudiobookRef.current) {
        const curSec = Math.floor(mp3AudioRef.current?.currentTime ?? 0);
        startAudiobookChapter(
          activeAudiobookRef.current,
          activeAudiobookChapterIndexRef.current,
          curSec,
          audiobookSpeedRef.current
        );
        return;
      }

      if (activePodcastEpisodeRef.current) {
        const curSec = Math.floor((mp3AudioRef.current?.currentTime ?? 0));
        startPodcastEpisode(activePodcastEpisodeRef.current, undefined, curSec);
        return;
      }

      if (
        !requestAuthenticatedPlayback(getCurrentMusicInfo(), () => {
          latestGateActionsRef.current?.retryCurrentTrack();
        })
      ) {
        return;
      }

      const curLive = activeLiveSongRef.current;
      if (curLive) {
        liveYtResolveAttemptedRef.current.delete(curLive.id);
        startLiveSong(curLive, undefined, true);
        return;
      }

      if (activeTrackRef.current) {
        startMp3Track(activeTrackRef.current, true);
        return;
      }
      handleTogglePlay();
    }, [
      getCurrentMusicInfo,
      handleTogglePlay,
      requestAuthenticatedPlayback,
      startAudiobookChapter,
      startLiveSong,
      startMp3Track,
      startPodcastEpisode,
    ]);

    const handleSeek = useCallback(
      (nextMs: number) => {
        const effectiveMax =
          durationMs > 0
            ? durationMs
            : activePodcastEpisodeRef.current || activeAudiobookRef.current
              ? Math.max(nextMs + 1000, positionMs + 60000)
              : 0;
        const clamped = Math.max(0, Math.min(effectiveMax, nextMs));
        if (syncMode === 'web-audio-fft' && audioSourceKind === 'local-file' && localAudioRef.current) {
          localAudioRef.current.currentTime = clamped / 1000;
          setPositionMs(clamped);
          return;
        }
        if (activeModeRef.current === 'anibeats' || activeModeRef.current === 'video') {
          if (anibeatsSourceRef.current === 'youtube-audio' && ytAudioPlayerRef.current?.seekTo) {
            ytAudioPlayerRef.current.seekTo(clamped / 1000, true);
            setPositionMs(clamped);
            return;
          }
          if (activeModeRef.current === 'anibeats' && mp3AudioRef.current) {
            const audio = mp3AudioRef.current;
            const ep = activePodcastEpisodeRef.current;
            const targetSec = clamped / 1000;
            audio.currentTime = targetSec;
            setPositionMs(clamped);
            if (ep) {
              persistCurrentPodcastProgress(true, targetSec);
            } else if (activeAudiobookRef.current) {
              persistCurrentAudiobookProgress(true, targetSec);
            }
            return;
          }
        }
        if (activeModeRef.current === 'spotify') {
          if (spotifyUsingPreviewRef.current && mp3AudioRef.current) {
            mp3AudioRef.current.currentTime = clamped / 1000;
            setPositionMs(clamped);
            return;
          }
          if (controllerRef.current && spotifyStatus === 'ready') {
            safeSpotifyCall(() => controllerRef.current?.seek(Math.floor(clamped / 1000)));
            setPositionMs(clamped);
          }
        }
      },
      [
        audioSourceKind,
        buildPodcastStreamUrl,
        durationMs,
        persistCurrentAudiobookProgress,
        persistCurrentPodcastProgress,
        spotifyStatus,
        syncMode,
      ]
    );

    const skipBySeconds = useCallback(
      (deltaSec: number) => {
        const curMs =
          mp3AudioRef.current &&
          (activePodcastEpisodeRef.current || activeAudiobookRef.current)
            ? mp3AudioRef.current.currentTime * 1000
            : positionMs;
        const maxMs = durationMs > 0 ? durationMs : curMs + Math.max(0, deltaSec * 1000) + 1000;
        const nextMs = Math.max(0, Math.min(maxMs, curMs + deltaSec * 1000));
        handleSeek(nextMs);
      },
      [durationMs, handleSeek, positionMs]
    );

    const cyclePlaybackRate = useCallback(() => {
      const idx = PODCAST_PLAYBACK_RATES.indexOf(playbackRateRef.current);
      const nextRate =
        PODCAST_PLAYBACK_RATES[(idx + 1) % PODCAST_PLAYBACK_RATES.length];
      playbackRateRef.current = nextRate;
      setPlaybackRate(nextRate);
      setStoredPodcastSpeed(nextRate);
      if (mp3AudioRef.current && activePodcastEpisodeRef.current) {
        mp3AudioRef.current.playbackRate = nextRate;
      }
    }, []);

    const enqueuePodcastEpisode = useCallback(
      (episode: PodcastEpisodeItem) => {
        if (!episode?.audioUrl) return;
        const cur = activePodcastEpisodeRef.current;
        const base = podcastQueueRef.current.filter((item) => item.id !== episode.id);
        const curIdx = cur ? base.findIndex((item) => item.id === cur.id) : -1;
        const next =
          curIdx >= 0
            ? [...base.slice(0, curIdx + 1), episode, ...base.slice(curIdx + 1)]
            : [...base, episode];
        podcastQueueRef.current = next;
        setPodcastQueue(next);
        setLocalPodcastQueue(next);
        if (!cur) {
          startPodcastEpisode(episode, next);
        }
      },
      [startPodcastEpisode]
    );

    const removePodcastQueueItem = useCallback((episodeId: string) => {
      const next = podcastQueueRef.current.filter((item) => item.id !== episodeId);
      podcastQueueRef.current = next;
      setPodcastQueue(next);
      setLocalPodcastQueue(next);
    }, []);

    const reorderPodcastQueue = useCallback((fromIndex: number, toIndex: number) => {
      const list = [...podcastQueueRef.current];
      if (
        fromIndex < 0 ||
        toIndex < 0 ||
        fromIndex >= list.length ||
        toIndex >= list.length ||
        fromIndex === toIndex
      ) {
        return;
      }
      const [moved] = list.splice(fromIndex, 1);
      list.splice(toIndex, 0, moved);
      podcastQueueRef.current = list;
      setPodcastQueue(list);
      setLocalPodcastQueue(list);
    }, []);

    const preloadPodcastEpisodes = useCallback((episodes: PodcastEpisodeItem[]) => {
      for (const ep of episodes.slice(0, 3)) {
        if (!ep?.id || (!ep.audioUrl && !ep.feedUrl && !ep.podcastId)) continue;
        void resolvePodcastPlayUrl(ep).then((resolved) => {
          if (resolved?.lightStreamUrl) {
            warmAudioStreamRangeOnce(resolved.lightStreamUrl);
          }
        });
      }
    }, []);

    const applyLocalAudioFile = (file: File) => {
      setAudioNotice(null);
      webAudioEngine.detachMediaStream();
      stopOtherSources('anibeats');
      activeModeRef.current = 'anibeats';
      setActiveMode('anibeats');
      activeJamendoTrackRef.current = null;
      setActiveJamendoTrack(null);
      activeRadarUploadRef.current = null;
      setActiveRadarUpload(null);
      activeYouTubeTrackRef.current = null;
      setActiveYouTubeTrack(null);
      activeLiveSongRef.current = null;
      setActiveLiveSong(null);
      activePodcastEpisodeRef.current = null;
      setActivePodcastEpisode(null);
      activeAudiobookRef.current = null;
      setActiveAudiobook(null);
      setPlaybackRate(1);
      onSelectTrack('');

      if (localAudioUrl) {
        URL.revokeObjectURL(localAudioUrl);
      }

      const objectUrl = URL.createObjectURL(file);
      setLocalAudioUrl(objectUrl);
      setLocalAudioName(file.name.replace(/\.[^/.]+$/, ''));
      setAudioSourceKind('local-file');
      setSyncMode('web-audio-fft');
      setPositionMs(0);
      setDurationMs(0);
      setStatus('loading');
      setTrackChangeKey((k) => k + 1);
    };

    const handleLocalFileUpload = (e: ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      if (!file) return;
      const cleanTitle = file.name.replace(/\.[^/.]+$/, '');
      if (
        !requestAuthenticatedPlayback({ title: cleanTitle, artist: 'Local file' }, () => {
          latestGateActionsRef.current?.applyLocalAudioFile(file);
        })
      ) {
        e.target.value = '';
        return;
      }
      applyLocalAudioFile(file);
    };

    const handleCaptureTabAudio = async () => {
      setAudioNotice(null);
      if (!navigator.mediaDevices || typeof navigator.mediaDevices.getDisplayMedia !== 'function') {
        setAudioNotice(
          'Live tab audio capture is unavailable in this browser context. Load a local audio file instead.'
        );
        return;
      }

      try {
        const stream = await navigator.mediaDevices.getDisplayMedia({
          video: true,
          audio: {
            echoCancellation: false,
            noiseSuppression: false,
            autoGainControl: false,
          } as MediaTrackConstraints,
        });

        for (const videoTrack of stream.getVideoTracks()) {
          videoTrack.stop();
          stream.removeTrack(videoTrack);
        }

        const audioTracks = stream.getAudioTracks();
        if (audioTracks.length === 0) {
          setAudioNotice(
            'No audio track was shared. Enable "Share tab audio" when selecting your browser tab.'
          );
          return;
        }

        const ok = webAudioEngine.attachMediaStream(stream);
        if (!ok) {
          setAudioNotice('Could not attach live Web Audio frequency analyzer to this stream.');
          return;
        }

        audioTracks[0].addEventListener('ended', () => {
          webAudioEngine.detachMediaStream();
          setSyncMode('playback-sync');
          setTrackChangeKey((k) => k + 1);
        });

        setAudioSourceKind('tab-audio');
        setSyncMode('web-audio-fft');
        if (status !== 'playing') {
          setStatus('playing');
        }
        setTrackChangeKey((k) => k + 1);
      } catch (err) {
        const name = err instanceof Error ? err.name : '';
        if (name === 'NotAllowedError') {
          setAudioNotice(
            'Tab audio capture was cancelled or blocked by iframe permissions. You can load a local audio file for live FFT.'
          );
        } else {
          setAudioNotice(
            'Live tab capture could not start here. Load an audio file for real-time Web Audio FFT.'
          );
        }
      }
    };

    const exitWebAudioMode = () => {
      localAudioRef.current?.pause();
      webAudioEngine.detachMediaStream();
      setSyncMode('playback-sync');
      setAudioNotice(null);
      if (audioSourceKind === 'local-file') {
        setStatus('idle');
        setPositionMs(0);
        setDurationMs(activeTrack?.durationMs ?? 0);
      }
      setTrackChangeKey((k) => k + 1);
    };

    const handleApplyCustomMp3 = () => {
      const trimmed = mp3InputDraft.trim();
      if (!trimmed || !activeTrack) return;
      const targetTrack = activeTrack;
      if (
        !requestAuthenticatedPlayback(
          { title: targetTrack.title, artist: targetTrack.artist },
          () => latestGateActionsRef.current?.applyCustomMp3(targetTrack, trimmed)
        )
      ) {
        return;
      }
      setCustomMp3Urls((prev) => ({ ...prev, [targetTrack.id]: trimmed }));
      startMp3Track(targetTrack, true, trimmed);
    };

    const cycleRepeatMode = useCallback(() => {
      setRepeatMode((prev) => (prev === 'off' ? 'queue' : prev === 'queue' ? 'track' : 'off'));
    }, []);

    const fallbackParsed = useMemo(
      () => (activeTrack?.spotifyUrl ? parseSpotifyUrl(activeTrack.spotifyUrl) : null),
      [activeTrack?.spotifyUrl]
    );

    const effectiveDuration = hasActiveSong ? durationMs || displayTrack?.durationMs || 0 : 0;
    const progressPct =
      effectiveDuration > 0 ? Math.min(100, Math.max(0, (positionMs / effectiveDuration) * 100)) : 0;
    const canSeek =
      hasActiveSong &&
      ((isLocalAudioMode && effectiveDuration > 0) ||
        (activeMode === 'anibeats' &&
          anibeatsSource !== 'none' &&
          (effectiveDuration > 0 || isPodcastMode || isAudiobookMode)) ||
        (activeMode === 'video' && anibeatsSource === 'youtube-audio' && effectiveDuration > 0) ||
        (activeMode === 'spotify' &&
          (spotifyUsingPreview || spotifyStatus === 'ready') &&
          effectiveDuration > 0));

    const isYoutubeIdUsable = useCallback(
      (rawId?: string | null): rawId is string =>
        isValidYoutubeVideoId(rawId) && !failedYoutubeIds.includes(rawId.trim()),
      [failedYoutubeIds]
    );

    const canPlayActiveAnibeats = Boolean(
      hasActiveSong &&
        (isLocalAudioMode ||
          isAudiobookMode ||
          isRadarUploadMode ||
          isJamendoMode ||
          (isYouTubeCatalogMode && isYoutubeIdUsable(activeYouTubeTrack?.youtubeVideoId)) ||
          (isLiveSongMode &&
            Boolean(
              activeLiveSong?.audio_url?.trim() ||
                (!activeLiveSong?.isFreeLibraryPocket &&
                  isYoutubeIdUsable(activeLiveSong?.youtube_id)) ||
                activeLiveSong?.preview_url?.trim()
            )) ||
          (activeTrackIdSafe ? customMp3Urls[activeTrackIdSafe]?.trim() : '') ||
          activeTrack?.mp3Url?.trim() ||
          isYoutubeIdUsable(activeTrack?.youtubeVideoId) ||
          activeTrack?.previewUrl?.trim())
    );

    useEffect(() => {
      const freeSource =
        isJamendoMode && activeJamendoTrack
          ? activeJamendoTrack.source === 'audius' ||
            activeJamendoTrack.id.startsWith('audius:')
            ? ('audius' as const)
            : ('jamendo' as const)
          : isLiveSongMode && activeLiveSong?.isFreeLibraryPocket
            ? activeLiveSong.sourceProvider === 'jamendo'
              ? ('jamendo' as const)
              : ('audius' as const)
            : undefined;
      const isExternalRedirectBlocked = freeSource === 'audius';
      const isAudioOnlyLibrary =
        isAudiobookMode ||
        isPodcastMode ||
        isJamendoMode ||
        isRadarUploadMode ||
        Boolean(isLiveSongMode && activeLiveSong?.isFreeLibraryPocket);

      const rawYoutubeId =
        !hasActiveSong || isAudioOnlyLibrary
          ? undefined
          : isYouTubeCatalogMode && activeYouTubeTrack
            ? activeYouTubeTrack.youtubeVideoId
            : isLiveSongMode && activeLiveSong
              ? activeLiveSong.youtube_id
              : activeTrack?.youtubeVideoId;
      const validYoutubeId = isYoutubeIdUsable(rawYoutubeId) ? rawYoutubeId.trim() : undefined;

      const nextSnapshot: BeatsPlayerSnapshot = {
        status: hasActiveSong ? status : 'idle',
        playbackMessage: hasActiveSong
          ? playbackFailed
            ? manualStatusMessage || 'Trying full version...'
            : status === 'loading' || isBuffering
              ? statusPhaseMessage || 'Loading...'
              : null
          : null,
        playbackSourceLabel: hasActiveSong ? playbackSourceLabel : null,
        exactFullNotFound: hasActiveSong ? exactFullNotFound : false,
        resolvedSourceKey: hasActiveSong ? resolvedSourceKey : undefined,
        playbackFailed: hasActiveSong ? playbackFailed : false,
        audioQuality,
        activeBitrateKbps: hasActiveSong ? activeBitrateKbps : undefined,
        fastStartActive: hasActiveSong ? fastStartActive : false,
        isBuffering: hasActiveSong ? isBuffering : false,
        activeMode,
        positionMs: hasActiveSong ? positionMs : 0,
        durationMs: effectiveDuration,
        shuffleEnabled,
        repeatMode,
        volume,
        muted,
        canSeek,
        artworkUrl: hasActiveSong ? displayTrack.artworkUrl || artworkMap[displayTrack.id] : undefined,
        displayTitle: hasActiveSong ? displayTrack.title : '',
        displayArtist: hasActiveSong ? displayTrack.artist : '',
        displayCollection: hasActiveSong ? displayTrack.collection : '',
        artistCredit:
          isRadarUploadMode && activeRadarUpload
            ? activeRadarUpload.artistCredit
            : isJamendoMode && activeJamendoTrack
              ? activeJamendoTrack.artistCredit
              : isLiveSongMode && activeLiveSong
                ? activeLiveSong.credit ||
                  `Music by ${activeLiveSong.artist} · via ${activeLiveSong.sourceProvider}`
                : undefined,
        creditUrl: isRadarUploadMode
          ? undefined
          : isJamendoMode && activeJamendoTrack
            ? isExternalRedirectBlocked
              ? undefined
              : activeJamendoTrack.shareUrl || undefined
            : undefined,
        jamendoTrackId: isJamendoMode && activeJamendoTrack ? activeJamendoTrack.id : undefined,
        freeLibrarySource: freeSource,
        radarUploadId: isRadarUploadMode && activeRadarUpload ? activeRadarUpload.id : undefined,
        youtubeTrackId:
          isYouTubeCatalogMode && activeYouTubeTrack ? activeYouTubeTrack.id : undefined,
        liveSongId: isLiveSongMode && activeLiveSong ? activeLiveSong.id : undefined,
        liveCredit: isLiveSongMode && activeLiveSong ? activeLiveSong.credit : undefined,
        liveRoomKey: isLiveSongMode && activeLiveSong ? activeLiveSong.room : undefined,
        downloadUrl:
          isJamendoMode && activeJamendoTrack && activeJamendoTrack.downloadAllowed
            ? isExternalRedirectBlocked
              ? activeJamendoTrack.downloadUrl
              : activeJamendoTrack.downloadUrl ||
                `https://prod-1.storage.jamendo.com/download/track/${encodeURIComponent(activeJamendoTrack.id)}/mp32/`
            : isLiveSongMode && activeLiveSong?.isFreeLibraryPocket && activeLiveSong.downloadAllowed
              ? activeLiveSong.downloadUrl || activeLiveSong.audio_url
              : undefined,
        licenseUrl:
          isJamendoMode && activeJamendoTrack && !isExternalRedirectBlocked
            ? activeJamendoTrack.licenseUrl || undefined
            : undefined,
        licenseLabel:
          isJamendoMode && activeJamendoTrack ? activeJamendoTrack.licenseLabel : undefined,
        spotifyUrl:
          !hasActiveSong || isAudioOnlyLibrary || isYouTubeCatalogMode
            ? undefined
            : isLiveSongMode && activeLiveSong
              ? activeLiveSong.spotify_url
              : activeTrack?.spotifyUrl,
        mp3Url: hasActiveSong ? effectiveMp3Url || undefined : undefined,
        previewUrl:
          !hasActiveSong || isAudioOnlyLibrary || isYouTubeCatalogMode
            ? undefined
            : isLiveSongMode && activeLiveSong
              ? activeLiveSong.preview_url
              : activeTrack?.previewUrl,
        youtubeVideoId: validYoutubeId,
        failedYoutubeIds,
        anibeatsSource: hasActiveSong ? anibeatsSource : 'none',
        canPlayAnibeats: canPlayActiveAnibeats || isPodcastMode || isAudiobookMode,
        spotifyStatus,
        isLocalAudioMode,
        trackIndex: activeIndex,
        queueLength: isAudiobookMode
          ? activeAudiobook?.chapters.length ?? 0
          : isPodcastMode
            ? podcastQueue.length
            : isLiveSongMode
              ? liveSongQueue.length
              : queue.length,
        isPodcast: isPodcastMode,
        podcastEpisode: isPodcastMode ? activePodcastEpisode : null,
        podcastQueue: isPodcastMode ? podcastQueue : undefined,
        playbackRate,
        podcastClipRange: isPodcastMode ? podcastClipRange : null,
        isAudiobook: isAudiobookMode,
        audiobookBook: isAudiobookMode ? activeAudiobook : null,
        audiobookChapterIndex: isAudiobookMode ? activeAudiobookChapterIndex : 0,
        audiobookChapter: isAudiobookMode ? activeAudiobookChapter : null,
        audiobookSpeed,
        audiobookSleepTimerMode,
        audiobookSleepRemainingSec,
      };
      if (areSnapshotsEqual(lastEmittedSnapshotRef.current, nextSnapshot)) {
        return;
      }
      lastEmittedSnapshotRef.current = nextSnapshot;
      onStateChange?.(nextSnapshot);
    }, [
      activeAudiobook,
      activeAudiobookChapter,
      activeAudiobookChapterIndex,
      activeBitrateKbps,
      activeIndex,
      activeJamendoTrack,
      activeLiveSong,
      activeMode,
      activePodcastEpisode,
      activeRadarUpload,
      activeTrack?.id,
      activeTrack?.previewUrl,
      activeTrack?.spotifyUrl,
      activeTrack?.youtubeVideoId,
      activeYouTubeTrack,
      anibeatsSource,
      artworkMap,
      audiobookSleepRemainingSec,
      audiobookSleepTimerMode,
      audiobookSpeed,
      audioQuality,
      canPlayActiveAnibeats,
      canSeek,
      displayTrack.artist,
      displayTrack.artworkUrl,
      displayTrack.collection,
      displayTrack.id,
      displayTrack.title,
      effectiveDuration,
      effectiveMp3Url,
      failedYoutubeIds,
      fastStartActive,
      hasActiveSong,
      isAudiobookMode,
      isBuffering,
      isJamendoMode,
      isLiveSongMode,
      isLocalAudioMode,
      isPodcastMode,
      isRadarUploadMode,
      isYouTubeCatalogMode,
      isYoutubeIdUsable,
      liveSongQueue.length,
      manualStatusMessage,
      muted,
      onStateChange,
      playbackFailed,
      playbackRate,
      exactFullNotFound,
      playbackSourceLabel,
      podcastClipRange,
      podcastQueue,
      positionMs,
      queue.length,
      repeatMode,
      resolvedSourceKey,
      shuffleEnabled,
      spotifyStatus,
      status,
      statusPhaseMessage,
      volume,
    ]);

    const applyTrackMode = useCallback(
      (mode: TrackPlayMode) => {
        // Free Library and Radar Uploads are strictly audio MP3-only (never switch to YouTube or Spotify)
        if (activeJamendoTrackRef.current || activeRadarUploadRef.current) {
          return;
        }

        const liveSong = activeLiveSongRef.current;
        if (liveSong) {
          if (liveSong.isFreeLibraryPocket) {
            return;
          }
          const cleanYt = liveSong.youtube_id?.trim();
          const hasValidYt =
            isValidYoutubeVideoId(cleanYt) && !failedYoutubeIdsRef.current.has(cleanYt);
          if (mode === 'video' && hasValidYt && cleanYt) {
            if (
              anibeatsSourceRef.current === 'youtube-audio' &&
              loadedYoutubeVideoIdRef.current === cleanYt &&
              ytAudioPlayerRef.current &&
              ytAudioReadyRef.current
            ) {
              activeModeRef.current = 'video';
              setActiveMode('video');
              if (statusRef.current !== 'playing' && statusRef.current !== 'loading') {
                setStatus('loading');
                ytAudioPlayerRef.current.playVideo();
              }
            } else {
              startHiddenYoutubeAudio(
                liveSongToSonicItem(liveSong),
                cleanYt,
                true,
                false,
                true,
                'video'
              );
            }
          } else if (mode === 'anibeats') {
            if (
              anibeatsSourceRef.current === 'youtube-audio' &&
              hasValidYt &&
              cleanYt &&
              loadedYoutubeVideoIdRef.current === cleanYt &&
              ytAudioPlayerRef.current &&
              ytAudioReadyRef.current
            ) {
              activeModeRef.current = 'anibeats';
              setActiveMode('anibeats');
            } else {
              activeModeRef.current = 'anibeats';
              startLiveSong(liveSong, undefined, true);
            }
          }
          return;
        }

        const ytTrack = activeYouTubeTrackRef.current;
        if (ytTrack) {
          const cleanYt = ytTrack.youtubeVideoId.trim();
          if (mode === 'video' || mode === 'anibeats') {
            if (
              anibeatsSourceRef.current === 'youtube-audio' &&
              loadedYoutubeVideoIdRef.current === cleanYt &&
              ytAudioPlayerRef.current &&
              ytAudioReadyRef.current
            ) {
              activeModeRef.current = mode;
              setActiveMode(mode);
              if (statusRef.current !== 'playing' && statusRef.current !== 'loading') {
                setStatus('loading');
                ytAudioPlayerRef.current.playVideo();
              }
            } else {
              startHiddenYoutubeAudio(
                youtubeCatalogToSonicItem(ytTrack),
                cleanYt,
                true,
                true,
                false,
                mode
              );
            }
          }
          return;
        }

        if (!activeTrack) return;
        const curatedYt = activeTrack.youtubeVideoId?.trim();
        const curatedHasYt =
          isValidYoutubeVideoId(curatedYt) && !failedYoutubeIdsRef.current.has(curatedYt);
        if (
          (mode === 'video' || mode === 'anibeats') &&
          curatedHasYt &&
          curatedYt &&
          anibeatsSourceRef.current === 'youtube-audio' &&
          loadedYoutubeVideoIdRef.current === curatedYt &&
          ytAudioPlayerRef.current &&
          ytAudioReadyRef.current
        ) {
          activeModeRef.current = mode;
          setActiveMode(mode);
          if (statusRef.current !== 'playing' && statusRef.current !== 'loading') {
            setStatus('loading');
            ytAudioPlayerRef.current.playVideo();
          }
          return;
        }
        if (mode === activeModeRef.current && status === 'playing') {
          return;
        }
        launchTrackInMode(activeTrack, mode, true);
      },
      [activeTrack, launchTrackInMode, startHiddenYoutubeAudio, startLiveSong, status]
    );

    const requestModeSwitch = useCallback(
      (mode: TrackPlayMode) => {
        if (activeJamendoTrackRef.current || activeRadarUploadRef.current) {
          return;
        }
        if (
          !isNonMusicActive() &&
          (activeLiveSongRef.current || activeYouTubeTrackRef.current || activeTrackRef.current) &&
          !(activeLiveSongRef.current?.isFreeLibraryPocket)
        ) {
          if (
            !requestAuthenticatedPlayback(getCurrentMusicInfo(), () => {
              latestGateActionsRef.current?.setMode(mode);
            })
          ) {
            return;
          }
        }
        applyTrackMode(mode);
      },
      [applyTrackMode, getCurrentMusicInfo, isNonMusicActive, requestAuthenticatedPlayback]
    );

    // Pause gated music if the user logs out while listening; leave podcasts & audiobooks playing.
    const wasAuthenticatedRef = useRef<boolean>(isAuthenticated);
    useEffect(() => {
      const wasAuthed = wasAuthenticatedRef.current;
      wasAuthenticatedRef.current = isAuthenticated;
      if (!wasAuthed || isAuthenticated || isNonMusicActive()) return;
      pendingAutoPlayRef.current = false;
      pauseHiddenYoutube();
      pauseAllHtmlAudioDecks();
      if (localAudioRef.current && !localAudioRef.current.paused) {
        localAudioRef.current.pause();
      }
      if (controllerRef.current && spotifyReadyRef.current && spotifyPlayingRef.current) {
        spotifyPlayingRef.current = false;
        safeSpotifyCall(() => controllerRef.current?.pause());
      }
      setStatus((prev) => (prev === 'playing' || prev === 'loading' ? 'paused' : prev));
    }, [isAuthenticated, isNonMusicActive, pauseAllHtmlAudioDecks, pauseHiddenYoutube]);

    latestGateActionsRef.current = {
      isNonMusicActive,
      getCurrentMusicInfo,
      togglePlay: handleTogglePlay,
      restartAndPlayCurrent: () => {
        if (
          syncModeRef.current === 'web-audio-fft' &&
          audioSourceKindRef.current === 'local-file' &&
          localAudioRef.current
        ) {
          localAudioRef.current.currentTime = 0;
          setPositionMs(0);
          handleTogglePlay();
          return;
        }
        if (anibeatsSourceRef.current === 'youtube-audio' && ytAudioPlayerRef.current) {
          ytAudioPlayerRef.current.seekTo?.(0, true);
          setPositionMs(0);
          handleTogglePlay();
          return;
        }
        if (mp3AudioRef.current) {
          mp3AudioRef.current.currentTime = 0;
          setPositionMs(0);
        }
        handleTogglePlay();
      },
      playExactLive: (song, mode, nextQueue) => {
        consecutiveAutoSkipsRef.current = 0;
        setPlaybackFailed(false);
        setManualStatusMessage(null);
        if (
          mode === 'video' &&
          !song.isFreeLibraryPocket &&
          isValidYoutubeVideoId(song.youtube_id) &&
          !failedYoutubeIdsRef.current.has(song.youtube_id.trim())
        ) {
          activeLiveSongRef.current = song;
          setActiveLiveSong(song);
          startHiddenYoutubeAudio(
            liveSongToSonicItem(song),
            song.youtube_id,
            true,
            false,
            true,
            'video'
          );
        } else {
          startLiveSong(song, nextQueue, true);
        }
      },
      playExactCurated: (track, mode) => {
        onSelectTrack(track.id);
        if (mode === 'anibeats') {
          startMp3Track(track, true);
        } else {
          launchTrackInMode(track, mode, true);
        }
      },
      playJamendoTrack: (track, nextQueue) => startJamendoTrack(track, nextQueue, true),
      playRadarUpload: (track, nextQueue) => startRadarUpload(track, nextQueue, true),
      playYouTubeCatalogTrack: (track, nextQueue) =>
        startYouTubeCatalogTrack(track, nextQueue, true),
      setMode: applyTrackMode,
      retryCurrentTrack,
      applyLocalAudioFile,
      applyCustomMp3: (track, url) => {
        setCustomMp3Urls((prev) => ({ ...prev, [track.id]: url }));
        startMp3Track(track, true, url);
      },
    };

    useImperativeHandle(
      ref,
      () => ({
        togglePlay: handleTogglePlay,
        playTrack: (trackId: string) => {
          const target = queue.find((t) => t.id === trackId);
          if (!target) return;
          const isSameCurated =
            target.id === activeTrack?.id &&
            activeModeRef.current === 'anibeats' &&
            !activeJamendoTrackRef.current &&
            !activeRadarUploadRef.current &&
            !activeYouTubeTrackRef.current;
          if (isSameCurated && status === 'playing') {
            handleTogglePlay();
            return;
          }
          if (
            !requestAuthenticatedPlayback({ title: target.title, artist: target.artist }, () => {
              latestGateActionsRef.current?.playExactCurated(target, 'anibeats');
            })
          ) {
            return;
          }
          if (isSameCurated) {
            handleTogglePlay();
            return;
          }
          onSelectTrack(target.id);
          startMp3Track(target, true);
        },
        ensurePlayTrack: (trackId: string) => {
          const target = queue.find((t) => t.id === trackId);
          if (!target) return;
          if (
            target.id === activeTrack?.id &&
            activeModeRef.current === 'anibeats' &&
            !activeJamendoTrackRef.current &&
            !activeRadarUploadRef.current &&
            !activeYouTubeTrackRef.current &&
            status === 'playing'
          ) {
            return;
          }
          if (
            !requestAuthenticatedPlayback({ title: target.title, artist: target.artist }, () => {
              latestGateActionsRef.current?.playExactCurated(target, 'anibeats');
            })
          ) {
            return;
          }
          onSelectTrack(target.id);
          startMp3Track(target, true);
        },
        playTrackWithMode: (trackId: string, mode: TrackPlayMode) => {
          const target = queue.find((t) => t.id === trackId);
          if (!target) return;
          const isSameInMode =
            target.id === activeTrack?.id &&
            activeModeRef.current === mode &&
            !activeJamendoTrackRef.current &&
            !activeRadarUploadRef.current &&
            !activeYouTubeTrackRef.current;
          if (isSameInMode && status === 'playing') {
            handleTogglePlay();
            return;
          }
          if (
            !requestAuthenticatedPlayback({ title: target.title, artist: target.artist }, () => {
              latestGateActionsRef.current?.playExactCurated(target, mode);
            })
          ) {
            return;
          }
          if (isSameInMode) {
            handleTogglePlay();
            return;
          }
          onSelectTrack(target.id);
          launchTrackInMode(target, mode, true);
        },
        playJamendoTrack: (track: JamendoTrack, nextQueue?: JamendoTrack[]) => {
          if (
            !requestAuthenticatedPlayback({ title: track.title, artist: track.artistName }, () => {
              latestGateActionsRef.current?.playJamendoTrack(track, nextQueue);
            })
          ) {
            return;
          }
          startJamendoTrack(track, nextQueue, true);
        },
        enqueueJamendoTrack: (track: JamendoTrack) => {
          if (!track.audioUrl?.trim()) return;
          const filtered = jamendoQueueRef.current.filter((t) => t.id !== track.id);
          const next = [track, ...filtered];
          jamendoQueueRef.current = next;
          setJamendoQueue(next);
        },
        playRadarUpload: (track: OnTheRadarUploadTrack, nextQueue?: OnTheRadarUploadTrack[]) => {
          if (
            !requestAuthenticatedPlayback({ title: track.title, artist: track.artistName }, () => {
              latestGateActionsRef.current?.playRadarUpload(track, nextQueue);
            })
          ) {
            return;
          }
          startRadarUpload(track, nextQueue, true);
        },
        enqueueRadarUpload: (track: OnTheRadarUploadTrack) => {
          if (track.status !== 'published' || !track.audioUrl?.trim()) return;
          const filtered = radarQueueRef.current.filter((t) => t.id !== track.id);
          const next = [track, ...filtered];
          radarQueueRef.current = next;
          setRadarQueue(next);
        },
        playYouTubeCatalogTrack: (
          track: YouTubeCatalogTrackInput,
          nextQueue?: YouTubeCatalogTrackInput[]
        ) => {
          if (
            !requestAuthenticatedPlayback({ title: track.title, artist: track.artist }, () => {
              latestGateActionsRef.current?.playYouTubeCatalogTrack(track, nextQueue);
            })
          ) {
            return;
          }
          startYouTubeCatalogTrack(track, nextQueue, true);
        },
        playLiveSong: (song: LiveBeatsSong, nextQueue?: LiveBeatsSong[]) => {
          if (
            !requestAuthenticatedPlayback({ title: song.title, artist: song.artist }, () => {
              latestGateActionsRef.current?.playExactLive(song, 'anibeats', nextQueue);
            })
          ) {
            return;
          }
          consecutiveAutoSkipsRef.current = 0;
          setPlaybackFailed(false);
          setManualStatusMessage(null);
          startLiveSong(song, nextQueue, true);
        },
        enqueueLiveSong: (song: LiveBeatsSong) => {
          const cur = activeLiveSongRef.current;
          if (!cur) {
            if (
              !requestAuthenticatedPlayback({ title: song.title, artist: song.artist }, () => {
                latestGateActionsRef.current?.playExactLive(song, 'anibeats', [song]);
              })
            ) {
              return;
            }
            startLiveSong(song, [song], true);
            return;
          }
          const base = liveSongQueueRef.current.filter((s) => s.id !== song.id);
          const curIdx = base.findIndex((s) => s.id === cur.id);
          const next =
            curIdx >= 0
              ? [...base.slice(0, curIdx + 1), song, ...base.slice(curIdx + 1)]
              : [song, ...base];
          liveSongQueueRef.current = next;
          setLiveSongQueue(next);
        },
        appendLiveSongs: (songsToAppend: LiveBeatsSong[]) => {
          if (!Array.isArray(songsToAppend) || songsToAppend.length === 0) return;
          const existingIds = new Set(liveSongQueueRef.current.map((s) => s.id));
          const fresh = songsToAppend.filter((s) => s && s.id && !existingIds.has(s.id));
          if (fresh.length === 0) return;
          const next = [...liveSongQueueRef.current, ...fresh];
          liveSongQueueRef.current = next;
          setLiveSongQueue(next);
          preloadSongsBatch(fresh.slice(0, 2));
        },
        playPodcastEpisode: startPodcastEpisode,
        enqueuePodcastEpisode,
        removePodcastQueueItem,
        reorderPodcastQueue,
        preloadPodcastEpisodes,
        playAudiobookChapter: startAudiobookChapter,
        setAudiobookSpeed: applyAudiobookSpeed,
        cycleAudiobookSpeed,
        setAudiobookSleepTimer,
        skipBySeconds,
        cyclePlaybackRate,
        preloadLiveSong,
        preloadSongsBatch,
        cycleQuality: cycleAudioQuality,
        setQuality: applyQualityChange,
        retryCurrentTrack,
        handleYoutubeError: (videoId?: string) => {
          handleYoutubePlaybackFailedRef.current(videoId);
        },
        setMode: requestModeSwitch,

        pauseAll: () => {
          pendingAutoPlayRef.current = false;
          pauseHiddenYoutube();
          pauseAllHtmlAudioDecks();
          if (localAudioRef.current && !localAudioRef.current.paused) {
            localAudioRef.current.pause();
          }
          if (controllerRef.current && spotifyReadyRef.current && spotifyPlayingRef.current) {
            spotifyPlayingRef.current = false;
            safeSpotifyCall(() => controllerRef.current?.pause());
          }
          if (
            activeModeRef.current === 'video' ||
            (activeModeRef.current === 'anibeats' && anibeatsSourceRef.current === 'youtube-audio')
          ) {
            setStatus((prev) => (prev === 'playing' || prev === 'loading' ? 'paused' : prev));
          }
        },
        nextTrack: () => handleNextTrack(true, true),
        prevTrack: handlePrevTrack,
        seekMs: handleSeek,
        toggleShuffle: () => setShuffleEnabled((v) => !v),
        cycleRepeat: cycleRepeatMode,
        setVolumeLevel: (nextVol: number) => {
          setMuted(false);
          setVolume(Math.max(0, Math.min(1, nextVol)));
        },
        toggleMute: () => setMuted((m) => !m),
        toggleQueueDrawer: () => {
          setQueueOpen((v) => !v);
          setVolumeOpen(false);
        },
        toggleSpotifyDock: () => {
          setDockExpanded((v) => !v);
          setQueueOpen(false);
        },
      }),
      [
        activeTrack,
        applyAudiobookSpeed,
        applyQualityChange,
        cycleAudioQuality,
        cycleAudiobookSpeed,
        cyclePlaybackRate,
        cycleRepeatMode,
        enqueuePodcastEpisode,
        handleNextTrack,
        handlePrevTrack,
        handleSeek,
        handleTogglePlay,
        launchTrackInMode,
        onSelectTrack,
        pauseAllHtmlAudioDecks,
        pauseHiddenYoutube,
        preloadLiveSong,
        preloadPodcastEpisodes,
        preloadSongsBatch,
        queue,
        removePodcastQueueItem,
        reorderPodcastQueue,
        requestAuthenticatedPlayback,
        requestModeSwitch,
        retryCurrentTrack,
        setAudiobookSleepTimer,
        skipBySeconds,
        startAudiobookChapter,
        startHiddenYoutubeAudio,
        startJamendoTrack,
        startLiveSong,
        startMp3Track,
        startPodcastEpisode,
        startRadarUpload,
        startYouTubeCatalogTrack,
        status,
        stopOtherSources,
      ]
    );

    const footerStatusText =
      syncMode === 'web-audio-fft'
        ? audioSourceKind === 'tab-audio'
          ? 'Live Tab Audio · Web Audio FFT'
          : 'Local Audio · Web Audio FFT'
        : isRadarUploadMode && activeRadarUpload
          ? `ON THE RADAR · ${activeRadarUpload.artistCredit}`
          : isJamendoMode && activeJamendoTrack
            ? `Free Library · ${activeJamendoTrack.artistCredit}`
            : activeMode === 'anibeats'
              ? anibeatsSource === 'youtube-audio'
                ? 'ANIBEATS Play · Bottom Player Audio'
                : anibeatsSource === 'spotify-preview'
                  ? 'PREVIEW - 30S · Exact full version not found - playing preview'
                  : anibeatsSource === 'mp3'
                    ? 'ANIBEATS Play · Track Audio'
                    : 'Track Audio Unavailable'
              : activeMode === 'video'
                ? 'Watch Video · YouTube Embed'
                : 'ANIBEATS Play · Bottom Player Audio';

    const isMp3ElementPlaybackAllowed = () => {
      if (isLocalAudioMode) return false;
      if (activeModeRef.current === 'anibeats') {
        return (
          anibeatsSourceRef.current === 'mp3' ||
          anibeatsSourceRef.current === 'spotify-preview'
        );
      }
      if (activeModeRef.current === 'spotify') {
        return spotifyUsingPreviewRef.current;
      }
      return false;
    };

    return (
      <section
        aria-label="BEATS 3D Sonic Orb Listening Atelier"
        className="w-full mb-12"
      >
        {/* Dual-Deck + Quality-Upgrade Audio Elements (zero-gap preloading & silent 256kbps upgrade) */}
        {(['a', 'b', 'upgrade'] as const).map((slot) => (
          <audio
            key={slot}
            ref={(el) => {
              if (slot === 'a') audioDeckARef.current = el;
              else if (slot === 'b') audioDeckBRef.current = el;
              else upgradeAudioRef.current = el;
              if (activeAudioSlotRef.current === slot) {
                mp3AudioRef.current = el;
              }
            }}
            preload="auto"
            controlsList="nodownload"
            onLoadedMetadata={(e) => {
              if (activeAudioSlotRef.current !== slot) return;
              if (!isMp3ElementPlaybackAllowed()) return;
              const audio = e.currentTarget;
              if (Number.isFinite(audio.duration) && audio.duration > 0) {
                setDurationMs(audio.duration * 1000);
              }
            }}
            onDurationChange={(e) => {
              if (activeAudioSlotRef.current !== slot) return;
              if (!isMp3ElementPlaybackAllowed()) return;
              const audio = e.currentTarget;
              if (Number.isFinite(audio.duration) && audio.duration > 0) {
                setDurationMs(audio.duration * 1000);
              }
            }}
            onWaiting={(e) => {
              if (activeAudioSlotRef.current !== slot) return;
              if (!isMp3ElementPlaybackAllowed()) return;
              if (!e.currentTarget.paused) {
                loadingStartMsRef.current = loadingStartMsRef.current ?? Date.now();
                setIsBuffering(true);
              }
            }}
            onCanPlay={() => {
              if (activeAudioSlotRef.current !== slot) return;
              if (!isMp3ElementPlaybackAllowed()) return;
              setIsBuffering(false);
            }}
            onPlay={(e) => {
              if (activeAudioSlotRef.current !== slot) return;
              if (isLocalAudioMode) return;
              clearAudioStallTimer();
              clearGaplessFade();
              setManualStatusMessage(null);
              setPlaybackFailed(false);
              consecutiveAutoSkipsRef.current = 0;
              trackEndedHandledRef.current = false;
              e.currentTarget.volume = mutedRef.current ? 0 : volumeRef.current;
              e.currentTarget.playbackRate = activeAudiobookRef.current
                ? audiobookSpeedRef.current
                : activePodcastEpisodeRef.current
                  ? playbackRateRef.current
                  : 1;
              if (activeModeRef.current === 'spotify' && spotifyUsingPreviewRef.current) {
                stopOtherSources('spotify');
                pauseSpotifyController();
                setStatus('playing');
                return;
              }
              stopOtherSources('anibeats');
              if (activeModeRef.current !== 'anibeats') {
                activeModeRef.current = 'anibeats';
                setActiveMode('anibeats');
              }
              setStatus('playing');
            }}
            onPlaying={() => {
              if (activeAudioSlotRef.current !== slot) return;
              if (isLocalAudioMode) return;
              clearAudioStallTimer();
              setIsBuffering(false);
              setManualStatusMessage(null);
              setPlaybackFailed(false);
              setStatus('playing');
              const activeKey = `${playRequestNonceRef.current}:${currentUnifiedMetaRef.current?.songKey || activeLiveSongRef.current?.id || activeTrackRef.current?.id || 'audio'}`;
              triggerFastStartBadge(activeKey);
            }}
            onPause={(e) => {
              if (activeAudioSlotRef.current !== slot) return;
              if (!isMp3ElementPlaybackAllowed()) return;
              clearAudioStallTimer();
              setIsBuffering(false);
              const cur = e.currentTarget.currentTime ?? 0;
              if (activePodcastEpisodeRef.current) {
                persistCurrentPodcastProgress(true, cur);
              } else if (activeAudiobookRef.current) {
                persistCurrentAudiobookProgress(true, cur);
                emitAudiobookPauseBookmark(cur);
              }
              setStatus(cur > 0.1 ? 'paused' : 'idle');
            }}
            onTimeUpdate={(e) => {
              if (activeAudioSlotRef.current !== slot) return;
              if (!isMp3ElementPlaybackAllowed()) return;
              const audio = e.currentTarget;
              const curMs = audio.currentTime * 1000;
              setPositionMs(curMs);

              if (activePodcastEpisodeRef.current) {
                persistCurrentPodcastProgress(false, audio.currentTime);
                const clipEnd = podcastClipRangeRef.current?.endSec;
                if (typeof clipEnd === 'number' && audio.currentTime >= clipEnd) {
                  audio.pause();
                  setPodcastClipRange(null);
                  podcastClipRangeRef.current = null;
                  setStatus('paused');
                  return;
                }
              } else if (activeAudiobookRef.current) {
                persistCurrentAudiobookProgress(false, audio.currentTime);
              }

              if (
                audio.currentTime > 0.15 ||
                ((activePodcastEpisodeRef.current || activeAudiobookRef.current) &&
                  !audio.paused &&
                  audio.readyState >= 2)
              ) {
                clearAudioStallTimer();
                setIsBuffering(false);
                maybeTriggerSilentQualityUpgrade(audio);
              }
              const durMs =
                Number.isFinite(audio.duration) && audio.duration > 0
                  ? audio.duration * 1000
                  : durationMs;
              const isPreviewTrack =
                anibeatsSourceRef.current === 'spotify-preview' ||
                Boolean(currentUnifiedMetaRef.current?.res.isPreview);

              if (
                isPreviewTrack &&
                !exactFullNotFoundRef.current &&
                !currentUnifiedMetaRef.current?.res.exactFullNotFound &&
                audio.currentTime >= 28 &&
                !trackEndedHandledRef.current &&
                !activeAudiobookRef.current &&
                !activePodcastEpisodeRef.current
              ) {
                trackEndedHandledRef.current = true;
                autoSwitchPreviewToYoutubeFull();
                return;
              }

              if (
                durMs > 10000 &&
                curMs > 5000 &&
                durMs - curMs <= 1000 &&
                repeatModeRef.current === 'queue' &&
                !activeAudiobookRef.current &&
                !trackEndedHandledRef.current
              ) {
                const key =
                  activePodcastEpisodeRef.current?.id ||
                  activeLiveSongRef.current?.id ||
                  activeJamendoTrackRef.current?.id ||
                  activeRadarUploadRef.current?.id ||
                  activeTrackRef.current?.id ||
                  'mp3';
                triggerGaplessTransition('mp3', key);
              }
            }}
            onEnded={(e) => {
              if (activeAudioSlotRef.current !== slot) return;
              if (!isMp3ElementPlaybackAllowed()) return;
              clearAudioStallTimer();
              clearGaplessFade();
              setIsBuffering(false);
              if (activePodcastEpisodeRef.current) {
                persistCurrentPodcastProgress(
                  true,
                  activePodcastEpisodeRef.current.durationSec || Math.floor(e.currentTarget.duration || 0)
                );
              } else if (activeAudiobookRef.current) {
                persistCurrentAudiobookProgress(
                  true,
                  Math.floor(e.currentTarget.duration || 0)
                );
                if (audiobookSleepTimerModeRef.current === 'end-of-chapter') {
                  audiobookSleepTimerModeRef.current = 'off';
                  setAudiobookSleepTimerModeState('off');
                  setAudiobookSleepRemainingSec(null);
                  setStatus('paused');
                  return;
                }
                if (!trackEndedHandledRef.current) {
                  trackEndedHandledRef.current = true;
                  handleNextRef.current(true);
                }
                return;
              }

              const isPreviewTrack =
                anibeatsSourceRef.current === 'spotify-preview' ||
                Boolean(currentUnifiedMetaRef.current?.res.isPreview);

              if (
                isPreviewTrack &&
                !exactFullNotFoundRef.current &&
                !currentUnifiedMetaRef.current?.res.exactFullNotFound &&
                !activeAudiobookRef.current &&
                !activePodcastEpisodeRef.current &&
                (activeLiveSongRef.current || activeTrackRef.current)
              ) {
                trackEndedHandledRef.current = true;
                autoSwitchPreviewToYoutubeFull();
                return;
              }

              if (trackEndedHandledRef.current) return;
              trackEndedHandledRef.current = true;
              if (repeatModeRef.current === 'track') {
                e.currentTarget.currentTime = 0;
                void e.currentTarget.play();
              } else if (repeatModeRef.current === 'queue') {
                handleNextRef.current(true);
              } else {
                setStatus('idle');
              }
            }}
            onError={(e) => {
              if (activeAudioSlotRef.current !== slot) {
                if (standbyPreloadTargetRef.current?.deck === slot) {
                  standbyPreloadTargetRef.current = null;
                }
                return;
              }
              const failedSrc =
                e.currentTarget.getAttribute('src')?.trim() || e.currentTarget.currentSrc?.trim();
              if (!failedSrc) return;
              if (!isMp3ElementPlaybackAllowed()) return;
              clearAudioStallTimer();
              setIsBuffering(false);
              failedAudioUrlsRef.current.add(failedSrc);

              const activeBook = activeAudiobookRef.current;
              if (activeBook && activeModeRef.current === 'anibeats') {
                const chapter = activeBook.chapters[activeAudiobookChapterIndexRef.current];
                if (chapter && !audiobookFallbackTriedRef.current) {
                  audiobookFallbackTriedRef.current = true;
                  const fallbackProxy = buildAudiobookStreamProxyUrl(
                    chapter.audioUrlHigh || chapter.audioUrlLight
                  );
                  if (fallbackProxy && fallbackProxy !== failedSrc) {
                    setActiveBitrateKbps(128);
                    setPlaybackSourceLabel('Archive 128k · Public Domain');
                    e.currentTarget.src = fallbackProxy;
                    e.currentTarget.playbackRate = audiobookSpeedRef.current;
                    void e.currentTarget.play().catch(() => setStatus('paused'));
                    return;
                  }
                }
                setPlaybackFailed(true);
                setManualStatusMessage('Chapter audio unavailable');
                setStatus('idle');
                return;
              }

              const podEp = activePodcastEpisodeRef.current;
              if (podEp && activeModeRef.current === 'anibeats') {
                attemptPodcastFallback(
                  e.currentTarget,
                  podEp,
                  playRequestNonceRef.current,
                  Math.floor(e.currentTarget.currentTime || 0)
                );
                return;
              }

              const curMeta = currentUnifiedMetaRef.current;
              if (
                curMeta &&
                activeModeRef.current === 'anibeats' &&
                !activeJamendoTrackRef.current &&
                !activeRadarUploadRef.current &&
                resolvedSourceKeyRef.current &&
                resolvedSourceKeyRef.current !== 'mp3'
              ) {
                triedSourcesForTrackRef.current.add(resolvedSourceKeyRef.current);
                const excludedList = Array.from(triedSourcesForTrackRef.current);
                const liveSong = activeLiveSongRef.current;
                const curatedTrack = activeTrackRef.current;
                if (excludedList.length < 4 && (liveSong || curatedTrack)) {
                  setManualStatusMessage('Trying another source...');
                  startUnifiedAudioStream({
                    songKey: curMeta.songKey,
                    title: liveSong?.title || curatedTrack?.title || '',
                    artist: liveSong?.artist || curatedTrack?.artist || '',
                    room: liveSong?.room || curatedTrack?.roomKey,
                    vibe: liveSong?.vibe,
                    youtubeId:
                      (liveSong?.youtube_id || curatedTrack?.youtubeVideoId)?.trim() || undefined,
                    audioUrl:
                      (liveSong?.audio_url || curatedTrack?.mp3Url)?.trim() || undefined,
                    previewUrl:
                      (liveSong?.preview_url || curatedTrack?.previewUrl)?.trim() || undefined,
                    songId: liveSong?.id,
                    playlistId: extractVaultPlaylistIdFromSongId(liveSong?.id),
                    durationMsHint: liveSong?.durationSec
                      ? liveSong.durationSec * 1000
                      : curatedTrack?.durationMs ?? 0,
                    autoPlay: true,
                    excludeSources: excludedList,
                    preserveLiveSong: Boolean(liveSong),
                    onFallback: () => {
                      const fallbackYt =
                        liveSong && !liveSong.isFreeLibraryPocket
                          ? liveSong.youtube_id?.trim()
                          : curatedTrack?.youtubeVideoId?.trim();
                      const fallbackTrack = liveSong
                        ? liveSongToSonicItem(liveSong)
                        : curatedTrack;
                      if (
                        fallbackTrack &&
                        isValidYoutubeVideoId(fallbackYt) &&
                        !failedYoutubeIdsRef.current.has(fallbackYt)
                      ) {
                        startHiddenYoutubeAudio(
                          fallbackTrack,
                          fallbackYt,
                          true,
                          false,
                          Boolean(liveSong)
                        );
                        return;
                      }
                      setPlaybackFailed(false);
                      setManualStatusMessage('Trying full version...');
                      setAudioNotice(null);
                      handleNextRef.current(true);
                    },
                  });
                  return;
                }
              }

              if (
                activeModeRef.current === 'anibeats' &&
                anibeatsSourceRef.current === 'mp3' &&
                !activeJamendoTrackRef.current &&
                !activeRadarUploadRef.current
              ) {
                const fallbackYt =
                  activeLiveSongRef.current && !activeLiveSongRef.current.isFreeLibraryPocket
                    ? activeLiveSongRef.current.youtube_id?.trim()
                    : activeTrackRef.current?.youtubeVideoId?.trim();
                const fallbackTrack = activeLiveSongRef.current
                  ? liveSongToSonicItem(activeLiveSongRef.current)
                  : activeTrackRef.current;
                if (
                  fallbackTrack &&
                  isValidYoutubeVideoId(fallbackYt) &&
                  !failedYoutubeIdsRef.current.has(fallbackYt)
                ) {
                  startHiddenYoutubeAudio(
                    fallbackTrack,
                    fallbackYt,
                    true,
                    false,
                    Boolean(activeLiveSongRef.current)
                  );
                  return;
                }
              }

              if (activeLiveSongRef.current && anibeatsSourceRef.current === 'spotify-preview') {
                fallbackAfterYoutubeRecovery(activeLiveSongRef.current, activeTrackRef.current ?? null);
                return;
              }

              if (!activeJamendoTrackRef.current && !activeRadarUploadRef.current) {
                setPlaybackFailed(false);
                setManualStatusMessage('Trying full version...');
                setAudioNotice(null);
                handleNextRef.current(true);
                return;
              }

              setPlaybackFailed(false);
              setManualStatusMessage('Trying full version...');
              setStatus('idle');
              setAudioNotice('Could not load this MP3 stream. Try another track from the library.');
            }}
          />
        ))}

        {/* Hidden non-DRM audio element for optional Local Audio FFT analysis */}
        {localAudioUrl && (
          <audio
            ref={localAudioRef}
            src={localAudioUrl}
            preload="metadata"
            controlsList="nodownload"
            onLoadedMetadata={(e) => {
              const audio = e.currentTarget;
              setDurationMs((audio.duration || 0) * 1000);
              webAudioEngine.attachAudioElement(audio);
              void audio.play().catch(() => {
                setStatus('paused');
              });
            }}
            onPlay={() => {
              stopOtherSources('anibeats');
              if (localAudioRef.current) {
                webAudioEngine.attachAudioElement(localAudioRef.current);
                webAudioEngine.resumeIfNeeded();
              }
              setStatus('playing');
            }}
            onPause={() => {
              if (localAudioRef.current && localAudioRef.current.currentTime > 0.1) {
                setStatus('paused');
              } else {
                setStatus('idle');
              }
            }}
            onTimeUpdate={(e) => {
              setPositionMs(e.currentTarget.currentTime * 1000);
            }}
            onEnded={() => {
              if (repeatMode === 'track' && localAudioRef.current) {
                localAudioRef.current.currentTime = 0;
                void localAudioRef.current.play();
              } else {
                setStatus('idle');
              }
            }}
          />
        )}

        <input
          ref={fileInputRef}
          type="file"
          accept="audio/*"
          onChange={handleLocalFileUpload}
          className="hidden"
          aria-label="Load local audio file for Web Audio FFT analysis"
        />

        {/* Rich-Black ANIBEATS Sonic Orb Plinth */}
        <div className="rounded-2xl bg-[#07070A] text-[#F4F2EE] border border-white/10 overflow-hidden shadow-[0_28px_72px_-26px_rgba(0,0,0,0.9)]">
          <div className="grid grid-cols-1 lg:grid-cols-12">
            {/* Left Aperture: 3D Acoustic Sonic Orb */}
            <div className="lg:col-span-5 bg-[#050507] border-b lg:border-b-0 lg:border-r border-white/10 p-5 sm:p-6 flex flex-col justify-between gap-4">
              <div className="flex items-center justify-between gap-3">
                <span className="font-data text-[10px] font-semibold uppercase tracking-[0.18em] text-[#EA843D]">
                  00 · Sonic Orb
                </span>
                <span className="font-data text-[10px] uppercase tracking-[0.14em] text-[#9A968E] tabular-nums">
                  {activeIndex >= 0 ? activeIndex + 1 : 0} / {queue.length}
                </span>
              </div>

              <div className="w-full max-w-[330px] mx-auto aspect-square rounded-xl overflow-hidden bg-[#040406] border border-white/10">
                <SonicOrbCanvas
                  status={status}
                  track={displayTrack}
                  syncMode={syncMode}
                  webAudioEngine={webAudioEngine}
                  positionMs={positionMs}
                  trackChangeKey={trackChangeKey}
                />
              </div>

              <p className="font-data text-[10px] uppercase tracking-[0.14em] text-[#8E8B84] text-center truncate">
                {activeTrack?.roomLabel || 'BEATS ROOM'} · {displayTrack.energyProfile.bpm} BPM
              </p>
            </div>

            {/* Right Console: Track Monograph, Mode Selector, Scrubber & Transport */}
            <div className="lg:col-span-7 p-6 sm:p-8 flex flex-col justify-between gap-6">
              {/* Header Bar + Mode Switch */}
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-4">
                <div>
                  <p className="font-data text-[10px] font-semibold uppercase tracking-[0.18em] text-[#EA843D]">
                    Now Playing ·{' '}
                    {activeMode === 'anibeats'
                      ? 'ANIBEATS Play'
                      : activeMode === 'spotify'
                        ? 'Spotify Stream'
                        : 'Watch Video'}
                  </p>
                </div>

                <div className="inline-flex items-center p-1 rounded-xl bg-[#0B0C10] border border-white/10">
                  {(
                    [
                      { id: 'anibeats', label: 'ANIBEATS Play', icon: Headphones },
                      ...(!isJamendoMode &&
                      !isRadarUploadMode &&
                      !activeLiveSong?.isFreeLibraryPocket &&
                      (isYoutubeIdUsable(activeYouTubeTrack?.youtubeVideoId) ||
                        isYoutubeIdUsable(activeLiveSong?.youtube_id) ||
                        isYoutubeIdUsable(activeTrack?.youtubeVideoId))
                        ? ([{ id: 'video', label: 'Watch Video', icon: Film }] as const)
                        : ([] as const)),
                    ] as const
                  ).map((m) => {
                    const Icon = m.icon;
                    const active = activeMode === m.id && !isLocalAudioMode;
                    return (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => {
                          if (
                            !isNonMusicActive() &&
                            (activeLiveSong || activeYouTubeTrack || activeTrack) &&
                            !activeLiveSong?.isFreeLibraryPocket
                          ) {
                            if (
                              !requestAuthenticatedPlayback(getCurrentMusicInfo(), () => {
                                latestGateActionsRef.current?.setMode(m.id);
                              })
                            ) {
                              return;
                            }
                          }
                          if (activeLiveSong) {
                            if (
                              m.id === 'video' &&
                              !activeLiveSong.isFreeLibraryPocket &&
                              isYoutubeIdUsable(activeLiveSong.youtube_id)
                            ) {
                              const cleanYt = activeLiveSong.youtube_id.trim();
                              if (
                                anibeatsSourceRef.current === 'youtube-audio' &&
                                loadedYoutubeVideoIdRef.current === cleanYt &&
                                ytAudioPlayerRef.current &&
                                ytAudioReadyRef.current
                              ) {
                                activeModeRef.current = 'video';
                                setActiveMode('video');
                              } else {
                                startHiddenYoutubeAudio(
                                  liveSongToSonicItem(activeLiveSong),
                                  cleanYt,
                                  true,
                                  false,
                                  true,
                                  'video'
                                );
                              }
                            } else if (m.id === 'anibeats') {
                              if (
                                anibeatsSourceRef.current === 'youtube-audio' &&
                                isYoutubeIdUsable(activeLiveSong.youtube_id) &&
                                loadedYoutubeVideoIdRef.current === activeLiveSong.youtube_id.trim() &&
                                ytAudioPlayerRef.current &&
                                ytAudioReadyRef.current
                              ) {
                                activeModeRef.current = 'anibeats';
                                setActiveMode('anibeats');
                                } else {
                                startLiveSong(activeLiveSong, undefined, true);
                              }
                            }
                            return;
                          }
                          if (activeYouTubeTrack) {
                            if (m.id === 'video' || m.id === 'anibeats') {
                              const cleanYt = activeYouTubeTrack.youtubeVideoId.trim();
                              if (
                                anibeatsSourceRef.current === 'youtube-audio' &&
                                loadedYoutubeVideoIdRef.current === cleanYt &&
                                ytAudioPlayerRef.current &&
                                ytAudioReadyRef.current
                              ) {
                                activeModeRef.current = m.id;
                                setActiveMode(m.id);
                              } else {
                                startHiddenYoutubeAudio(
                                  youtubeCatalogToSonicItem(activeYouTubeTrack),
                                  cleanYt,
                                  true,
                                  true,
                                  false,
                                  m.id
                                );
                              }
                            }
                            return;
                          }
                          if (activeTrack) {
                            launchTrackInMode(activeTrack, m.id, true);
                          }
                        }}
                        className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[11px] font-semibold whitespace-nowrap cursor-pointer transition-colors ${
                          active
                            ? m.id === 'video'
                              ? 'bg-white text-[#050507]'
                              : 'bg-[#EA843D] text-[#050507]'
                            : 'text-[#A09D95] hover:text-white'
                        }`}
                      >
                        <Icon className="w-3 h-3" />
                        <span>{m.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Bold Track Title & Credit */}
              <div className="space-y-3">
                <div>
                  <h4 className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight leading-tight truncate">
                    {displayTrack.title}
                  </h4>
                  <p className="text-sm text-[#B8B4AC] mt-1 truncate">
                    {displayTrack.artist} · {displayTrack.collection}
                  </p>
                </div>

                {isRadarUploadMode && activeRadarUpload && (
                  <div className="flex flex-wrap items-center gap-3 pt-1">
                    {activeRadarUpload.coverUrl && (
                      <img
                        src={activeRadarUpload.coverUrl}
                        alt={`${activeRadarUpload.title} cover art`}
                        referrerPolicy="no-referrer"
                        className="w-8 h-8 rounded object-cover border border-white/15 shrink-0"
                      />
                    )}
                    <span className="text-xs font-medium text-[#EA843D]">
                      {activeRadarUpload.artistCredit}
                    </span>
                  </div>
                )}

                {isJamendoMode && activeJamendoTrack && (() => {
                  const freeSource =
                    activeJamendoTrack.source === 'audius' ||
                    activeJamendoTrack.id.startsWith('audius:')
                      ? 'audius'
                      : 'jamendo';
                  const isExternalBlocked = freeSource === 'audius';
                  return (
                    <div className="flex flex-col gap-2 pt-1">
                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        <span
                          className={`font-data text-[10px] font-semibold uppercase tracking-[0.14em] ${
                            freeSource === 'audius' ? 'text-[#0EA5FF]' : 'text-[#EA843D]'
                          }`}
                        >
                          {freeSource === 'audius' ? 'Audius' : 'Jamendo'}
                        </span>
                        <span className="text-white/25">·</span>

                        {!isExternalBlocked && activeJamendoTrack.shareUrl ? (
                          <a
                            href={activeJamendoTrack.shareUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 font-medium text-white hover:text-[#EA843D] hover:underline"
                          >
                            <span>{activeJamendoTrack.artistCredit}</span>
                            <ExternalLink className="w-3 h-3" />
                          </a>
                        ) : (
                          <span className="font-medium text-white">
                            {activeJamendoTrack.artistCredit}
                          </span>
                        )}

                        {!isExternalBlocked && activeJamendoTrack.licenseUrl && (
                          <>
                            <span className="text-white/25">·</span>
                            <a
                              href={activeJamendoTrack.licenseUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="text-[#A09D95] hover:text-white hover:underline"
                            >
                              {activeJamendoTrack.licenseLabel}
                            </a>
                          </>
                        )}
                      </div>

                      {activeJamendoTrack.downloadAllowed && (
                        <div className="flex flex-wrap items-center gap-2">
                          <OfflineDownloadButton
                            target={{ kind: 'jamendo', track: activeJamendoTrack }}
                          />
                        </div>
                      )}
                    </div>
                  );
                })()}
              </div>

              {/* Scrubber & Transport */}
              <div className="space-y-4">
                <div className="flex flex-col gap-1.5">
                  <div className="flex items-center justify-between font-data text-[11px] text-[#9A968E] tabular-nums">
                    <span>{formatMs(positionMs)}</span>
                    <span>{effectiveDuration > 0 ? formatMs(effectiveDuration) : '--:--'}</span>
                  </div>

                  <div className="relative h-1 rounded-full bg-white/12">
                    <div
                      className="h-1 rounded-full bg-[#EA843D] transition-[width] duration-150"
                      style={{ width: `${progressPct}%` }}
                    />
                    <input
                      type="range"
                      min={0}
                      max={Math.max(1000, effectiveDuration)}
                      value={Math.min(Math.max(1000, effectiveDuration), positionMs)}
                      disabled={!canSeek}
                      onChange={(e) => handleSeek(Number(e.target.value))}
                      aria-label="Seek playback position"
                      className="absolute -top-2.5 inset-x-0 w-full h-6 opacity-0 cursor-pointer disabled:cursor-default"
                    />
                  </div>
                </div>

                <div className="flex items-center justify-between gap-4 pt-1">
                  <div className="flex items-center gap-2 sm:gap-3">
                    <button
                      type="button"
                      onClick={() => setShuffleEnabled((v) => !v)}
                      aria-pressed={shuffleEnabled}
                      aria-label="Toggle shuffle"
                      className={`min-h-[38px] min-w-[38px] rounded-full inline-flex items-center justify-center cursor-pointer transition-colors ${
                        shuffleEnabled ? 'text-[#EA843D]' : 'text-[#8E8B84] hover:text-white'
                      }`}
                    >
                      <Shuffle className="w-4 h-4" />
                    </button>

                    <button
                      type="button"
                      onClick={handlePrevTrack}
                      aria-label="Previous track"
                      className="min-h-[38px] min-w-[38px] rounded-full inline-flex items-center justify-center text-white hover:text-[#EA843D] cursor-pointer transition-colors"
                    >
                      <SkipBack className="w-4 h-4" />
                    </button>

                    <button
                      type="button"
                      onClick={handleTogglePlay}
                      aria-label={status === 'playing' ? 'Pause playback' : 'Play track'}
                      className="w-12 h-12 shrink-0 rounded-full bg-[#EA843D] hover:bg-[#F39652] text-[#050507] inline-flex items-center justify-center cursor-pointer transition-colors active:scale-95 shadow-lg shadow-[#EA843D]/20"
                    >
                      {status === 'loading' ? (
                        <Loader2 className="w-5 h-5 animate-spin" />
                      ) : status === 'playing' ? (
                        <Pause className="w-5 h-5 fill-current" />
                      ) : (
                        <Play className="w-5 h-5 fill-current translate-x-[1px]" />
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={() => handleNextTrack(true, true)}
                      aria-label="Next track"
                      className="min-h-[38px] min-w-[38px] rounded-full inline-flex items-center justify-center text-white hover:text-[#EA843D] cursor-pointer transition-colors"
                    >
                      <SkipForward className="w-4 h-4" />
                    </button>

                    <button
                      type="button"
                      onClick={cycleRepeatMode}
                      aria-label={`Repeat mode: ${repeatMode}`}
                      className={`min-h-[38px] min-w-[38px] rounded-full inline-flex items-center justify-center cursor-pointer transition-colors ${
                        repeatMode !== 'off' ? 'text-[#EA843D]' : 'text-[#8E8B84] hover:text-white'
                      }`}
                    >
                      {repeatMode === 'track' ? (
                        <Repeat1 className="w-4 h-4" />
                      ) : (
                        <Repeat className="w-4 h-4" />
                      )}
                    </button>
                  </div>

                  {/* Audio Input / Volume / Queue Triggers */}
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        setDockExpanded((v) => !v);
                        setQueueOpen(false);
                      }}
                      aria-expanded={dockExpanded}
                      className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-white/10 bg-[#0B0C10] text-[11px] font-medium text-[#C7C4BC] hover:text-white cursor-pointer transition-colors"
                    >
                      <Link2 className="w-3 h-3 text-[#EA843D]" />
                      <span>Audio Lab / FFT</span>
                    </button>

                    {(activeMode === 'anibeats' || activeMode === 'video' || isLocalAudioMode) && (
                      <button
                        type="button"
                        onClick={() => {
                          setVolumeOpen((v) => !v);
                          setQueueOpen(false);
                        }}
                        aria-label="Audio volume"
                        className={`min-h-[36px] min-w-[36px] rounded-lg inline-flex items-center justify-center cursor-pointer transition-colors ${
                          volumeOpen ? 'text-[#EA843D] bg-[#14151D]' : 'text-[#A09D95] hover:text-white'
                        }`}
                      >
                        {muted || volume === 0 ? (
                          <VolumeX className="w-4 h-4" />
                        ) : (
                          <Volume2 className="w-4 h-4" />
                        )}
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => {
                        setQueueOpen((v) => !v);
                        setVolumeOpen(false);
                      }}
                      aria-expanded={queueOpen}
                      aria-label={`Toggle queue (${queue.length} items)`}
                      className={`min-h-[36px] min-w-[36px] rounded-lg inline-flex items-center justify-center cursor-pointer transition-colors ${
                        queueOpen ? 'text-[#EA843D] bg-[#14151D]' : 'text-[#A09D95] hover:text-white'
                      }`}
                    >
                      <ListMusic className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {/* Footer status */}
                <div className="space-y-1 pt-2 border-t border-white/10">
                  <div className="flex items-center justify-between gap-3">
                    <button
                      type="button"
                      onClick={() => {
                        setDockExpanded((v) => !v);
                        setQueueOpen(false);
                      }}
                      className="font-data text-[11px] text-[#8E8B84] hover:text-white transition-colors cursor-pointer text-left truncate"
                    >
                      {footerStatusText}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setDockExpanded((v) => !v);
                        setQueueOpen(false);
                      }}
                      className="sm:hidden font-data text-[10px] uppercase tracking-wider text-[#EA843D] cursor-pointer"
                    >
                      Audio Lab
                    </button>
                  </div>
                  {anibeatsSource === 'spotify-preview' && !isPodcastMode && !isAudiobookMode && (
                    <p className="text-[10px] text-zinc-400">
                      Full version not found for exact match
                    </p>
                  )}
                </div>
              </div>

              {/* Audio Volume Control Popover */}
              {volumeOpen &&
                (activeMode === 'anibeats' || activeMode === 'video' || isLocalAudioMode) && (
                <div className="pt-3 border-t border-white/10 flex items-center justify-between gap-3">
                  <button
                    type="button"
                    onClick={() => setMuted((m) => !m)}
                    className="text-xs text-[#C7C4BC] hover:text-white cursor-pointer"
                  >
                    {muted ? 'Unmute' : 'Mute'}
                  </button>
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.02}
                    value={muted ? 0 : volume}
                    onChange={(e) => {
                      setMuted(false);
                      setVolume(Number(e.target.value));
                    }}
                    aria-label="Audio volume"
                    className="flex-1 h-1 rounded-full accent-[#EA843D] cursor-pointer"
                  />
                  <span className="font-data text-xs text-[#C7C4BC] tabular-nums w-9 text-right">
                    {Math.round((muted ? 0 : volume) * 100)}%
                  </span>
                </div>
              )}

              {/* Expandable Audio Input / Direct MP3 Link / FFT Drawer */}
              {dockExpanded && (
                <div className="pt-4 border-t border-white/10 space-y-3">
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5 min-w-0">
                      {(displayTrack.artworkUrl || artworkMap[displayTrack.id]) &&
                        syncMode !== 'web-audio-fft' && (
                          <img
                            src={displayTrack.artworkUrl || artworkMap[displayTrack.id]}
                            alt={`${displayTrack.title} artwork`}
                            referrerPolicy="no-referrer"
                            className="w-8 h-8 rounded object-cover shrink-0 border border-white/15"
                          />
                        )}
                      <span className="text-xs text-[#C7C4BC] truncate">
                        {syncMode === 'web-audio-fft'
                          ? audioSourceKind === 'tab-audio'
                            ? 'Live Tab Audio FFT active'
                            : 'Local File FFT active'
                          : activeTrack
                            ? `${activeTrack.title} · ${activeTrack.artist}`
                            : hasActiveSong
                              ? `${displayTrack.title} · ${displayTrack.artist}`
                              : 'Pick a song to play'}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setDockExpanded(false)}
                      aria-label="Close audio drawer"
                      className="text-xs text-[#A09D95] hover:text-white cursor-pointer inline-flex items-center gap-1 shrink-0"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  {/* Optional Direct MP3 Link Override */}
                  {activeTrack && (
                    <div className="flex items-center gap-2">
                      <div className="relative flex-1 min-w-0">
                        <Link2
                          aria-hidden="true"
                          className="w-3.5 h-3.5 text-[#8E8B84] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
                        />
                        <input
                          type="url"
                          value={mp3InputDraft}
                          onChange={(e) => setMp3InputDraft(e.target.value)}
                          placeholder="Direct MP3 link..."
                          aria-label="Direct MP3 link for current track"
                          className="w-full min-h-[34px] pl-8 pr-3 py-1 rounded-lg bg-[#0B0C10] border border-white/10 text-xs text-white placeholder:text-[#7C7971] focus:outline-none focus:border-[#EA843D]"
                        />
                      </div>
                      <button
                        type="button"
                        onClick={handleApplyCustomMp3}
                        className="min-h-[34px] px-3 rounded-lg bg-[#EA843D] hover:bg-[#F39652] text-[#050507] text-xs font-semibold cursor-pointer shrink-0 transition-colors"
                      >
                        Play MP3
                      </button>
                    </div>
                  )}

                  <div className="flex flex-wrap items-center gap-2">
                    {syncMode === 'web-audio-fft' ? (
                      <button
                        type="button"
                        onClick={exitWebAudioMode}
                        className="min-h-[34px] px-3 py-1.5 rounded-lg text-xs font-medium bg-[#12131A] hover:bg-[#191B24] text-white border border-white/10 cursor-pointer transition-colors"
                      >
                        {activeTrack ? `Return to ${activeTrack.title}` : 'Exit Local Audio'}
                      </button>
                    ) : (
                      <>
                        <button
                          type="button"
                          onClick={() => void handleCaptureTabAudio()}
                          className="inline-flex items-center gap-1.5 min-h-[34px] px-3 py-1.5 rounded-lg text-xs font-medium bg-[#12131A] hover:bg-[#191B24] text-white border border-white/10 cursor-pointer transition-colors"
                        >
                          <Radio className="w-3.5 h-3.5 text-[#EA843D]" />
                          <span>Capture Tab Audio (FFT)</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => fileInputRef.current?.click()}
                          className="inline-flex items-center gap-1.5 min-h-[34px] px-3 py-1.5 rounded-lg text-xs font-medium bg-[#12131A] hover:bg-[#191B24] text-white border border-white/10 cursor-pointer transition-colors"
                        >
                          <Upload className="w-3.5 h-3.5 text-[#EA843D]" />
                          <span>Local Audio File (FFT)</span>
                        </button>
                      </>
                    )}
                  </div>

                  {audioNotice && (
                    <p className="text-xs text-[#EA843D] leading-relaxed">{audioNotice}</p>
                  )}
                </div>
              )}

              {/* Expandable Queue Drawer */}
              {queueOpen && (
                <div className="pt-4 border-t border-white/10 space-y-2.5">
                  <div className="flex items-center justify-between gap-3">
                    <span className="font-data text-[11px] uppercase tracking-wider text-[#A09D95]">
                      BEATS Track Queue ({activeIndex >= 0 ? activeIndex + 1 : 0} / {queue.length})
                    </span>
                    <button
                      type="button"
                      onClick={() => setQueueOpen(false)}
                      className="text-xs text-[#A09D95] hover:text-white cursor-pointer"
                    >
                      Close
                    </button>
                  </div>

                  <div className="space-y-1.5 max-h-56 overflow-y-auto pr-1">
                    {queue.map((item, idx) => {
                      const isCurrent = item.id === activeTrack?.id && syncMode === 'playback-sync';
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => {
                            if (
                              !requestAuthenticatedPlayback(
                                { title: item.title, artist: item.artist },
                                () => {
                                  latestGateActionsRef.current?.playExactCurated(
                                    item,
                                    activeModeRef.current
                                  );
                                }
                              )
                            ) {
                              return;
                            }
                            onSelectTrack(item.id);
                            launchTrackInMode(item, activeModeRef.current, true);
                          }}
                          className={`w-full text-left rounded-lg px-3 py-2 border transition-colors cursor-pointer flex items-center justify-between gap-3 ${
                            isCurrent
                              ? 'bg-[#EA843D]/12 border-[#EA843D]/60 text-white'
                              : 'bg-[#0B0C10] border-white/10 hover:border-white/25 text-[#C7C4BC]'
                          }`}
                        >
                          <div className="min-w-0">
                            <p className="text-xs font-semibold text-white truncate">
                              <span className="font-data text-[11px] text-[#8E8B84] mr-2 tabular-nums">
                                {String(idx + 1).padStart(2, '0')}
                              </span>
                              {item.title}
                            </p>
                            <p className="text-[11px] text-[#9A968E] truncate mt-0.5">
                              {item.artist} · {item.collection}
                            </p>
                          </div>
                          {isCurrent && (
                            <span className="font-data text-[10px] uppercase tracking-wider text-[#EA843D] shrink-0">
                              {status === 'playing' ? 'Playing' : 'Loaded'}
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </section>
    );
  }
);

