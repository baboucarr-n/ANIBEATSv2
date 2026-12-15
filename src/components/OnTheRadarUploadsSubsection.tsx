import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type FormEvent,
} from 'react';
import {
  CheckCircle2,
  Clock,
  ExternalLink,
  Film,
  Flame,
  ImagePlus,
  Loader2,
  Lock,
  Music,
  Pause,
  Play,
  Plus,
  RefreshCw,
  Send,
  Shield,
  Sparkles,
  ThumbsUp,
  Trash2,
  Trophy,
  Upload,
  User,
  X,
} from 'lucide-react';
import { ON_THE_RADAR_EMERGING_VOICES } from '../data/beatsRoomsData';
import type { AudioPlaybackStatus } from '../types/jamendo';
import type { TrackPlayMode } from '../types/sonicOrb';
import type { ListenBrainzInsightsPayload } from '../types/beatsLive';
import { formatWeeklyListens, getArtistWeeklyStats } from '../utils/listenBrainzHelpers';
import type {
  OnTheRadarPopEvent,
  OnTheRadarUploadTrack,
  RadarAdminAuthStatus,
  RadarUploadsAdminResponse,
  RadarUploadsPublicResponse,
} from '../types/radarUpload';
import type { CuratedTrackPopInput } from './ElsewhereRoomSubsection';
import beatsRoomRadarImg from '../assets/images/beats_room_radar_1795805170659.jpg';
import dailyDropCoverImg from '../assets/images/daily_drop_rnb_cover_1795805405527.jpg';
import beatsRoomRnbImg from '../assets/images/modern_rnb_hero_studio_1795517065659.jpg';
import beatsRoomLofiImg from '../assets/images/modern_rnb_vinyl_mood_1795517065907.jpg';

export interface BeatsArtistSuggestion {
  id: string;
  artistName: string;
  origin: string;
  genre: string;
  sampleTrack: string;
  why: string;
  suggestedBy: string;
  coSigns: number;
  createdAt: string;
}

interface OnTheRadarUploadsSubsectionProps {
  activeRadarUploadId: string | null;
  activeSonicTrackId?: string;
  activeMode?: TrackPlayMode;
  sonicIsPlaying?: boolean;
  playbackStatus: AudioPlaybackStatus;
  beatsUsername?: string;
  onBeatsUsernameChange?: (nextName: string) => void;
  onRewardsUpdated?: () => void;
  onInspectUser?: (username: string) => void;
  openUploadRequestKey?: number;
  openAdminRequestKey?: number;
  viewSection?: 'all' | 'shelves' | 'voices' | 'playlists';
  roomPopCounts?: Record<string, number>;
  failedYoutubeIds?: string[];
  poppingTrackKey?: string | null;
  listenBrainzInsights?: ListenBrainzInsightsPayload | null;
  onPlaySonicTrackInMode?: (trackId: string, mode: TrackPlayMode) => void;
  onPopCuratedTrack?: (input: CuratedTrackPopInput) => void;
  onPlayTrack: (track: OnTheRadarUploadTrack, queue: OnTheRadarUploadTrack[]) => void;
  onEnqueueTrack?: (track: OnTheRadarUploadTrack) => void;
}

const POP_USERNAME_STORAGE_KEY = 'anibeats_pop_username_v1';
const MAX_MP3_SIZE_BYTES = 15 * 1024 * 1024;
const MAX_COVER_SIZE_BYTES = 4 * 1024 * 1024;

const RADAR_GENRES = [
  'R&B',
  'Hip-Hop',
  'Afrobeats',
  'Lo-Fi',
  'Soul',
  'Pop',
  'Electronic',
  'Jazz',
  'Acoustic',
  'Alternative',
  'Other',
];

const CURATED_COVER_PRESETS: { label: string; url: string }[] = [
  { label: 'Radar Stage', url: beatsRoomRadarImg },
  { label: 'Midnight R&B', url: dailyDropCoverImg },
  { label: 'Analog Studio', url: beatsRoomRnbImg },
  { label: 'Amber Vinyl', url: beatsRoomLofiImg },
];

function encodeUtf8Base64(jsonStr: string): string {
  const bytes = new TextEncoder().encode(jsonStr);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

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

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function parseSmartFilename(fileName: string): { artist?: string; title: string } {
  const base = fileName.replace(/\.[^/.]+$/, '').replace(/[_]+/g, ' ').trim();
  const dashSplit = base.split(/\s+[-–—]\s+/);
  if (dashSplit.length >= 2) {
    return {
      artist: dashSplit[0].trim(),
      title: dashSplit.slice(1).join(' - ').trim(),
    };
  }
  return { title: base };
}

function measureAudioDurationSec(file: File): Promise<number> {
  return new Promise((resolve) => {
    const objectUrl = URL.createObjectURL(file);
    const audio = new Audio();
    const cleanup = () => URL.revokeObjectURL(objectUrl);
    const timer = window.setTimeout(() => {
      cleanup();
      resolve(0);
    }, 3500);

    audio.preload = 'metadata';
    audio.onloadedmetadata = () => {
      window.clearTimeout(timer);
      const dur = Number.isFinite(audio.duration) ? Math.round(audio.duration) : 0;
      cleanup();
      resolve(dur);
    };
    audio.onerror = () => {
      window.clearTimeout(timer);
      cleanup();
      resolve(0);
    };
    audio.src = objectUrl;
  });
}

function RadarCoverThumb({
  src,
  alt,
  isCurrent,
  isPlaying,
  isLoading,
  sizeClass = 'w-16 h-16',
  onToggle,
}: {
  src: string;
  alt: string;
  isCurrent: boolean;
  isPlaying: boolean;
  isLoading: boolean;
  sizeClass?: string;
  onToggle: () => void;
}) {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [src]);

  return (
    <button
      type="button"
      onClick={onToggle}
      aria-label={isPlaying ? `Pause ${alt}` : `Play ${alt}`}
      className={`relative ${sizeClass} rounded-xl overflow-hidden bg-[#06070A] border border-white/10 shrink-0 cursor-pointer group`}
    >
      {src && !failed ? (
        <img
          src={src}
          alt={alt}
          loading="lazy"
          referrerPolicy="no-referrer"
          onError={() => setFailed(true)}
          className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
        />
      ) : (
        <div className="w-full h-full flex items-center justify-center">
          <Music className="w-5 h-5 text-[#EA843D]" />
        </div>
      )}

      <span
        className={`absolute inset-0 flex items-center justify-center transition-opacity ${
          isCurrent
            ? 'bg-black/60 opacity-100'
            : 'bg-black/55 opacity-0 group-hover:opacity-100'
        }`}
      >
        {isLoading && isCurrent ? (
          <Loader2 className="w-5 h-5 text-white animate-spin" />
        ) : isPlaying ? (
          <Pause className="w-5 h-5 text-[#EA843D] fill-current" />
        ) : (
          <Play className="w-5 h-5 text-white fill-current translate-x-[0.5px]" />
        )}
      </span>
    </button>
  );
}

export function OnTheRadarUploadsSubsection({
  activeRadarUploadId,
  activeSonicTrackId,
  activeMode = 'anibeats',
  sonicIsPlaying = false,
  playbackStatus,
  beatsUsername,
  onBeatsUsernameChange,
  onRewardsUpdated,
  onInspectUser,
  openUploadRequestKey = 0,
  openAdminRequestKey = 0,
  viewSection = 'all',
  roomPopCounts = {},
  failedYoutubeIds = [],
  poppingTrackKey,
  listenBrainzInsights = null,
  onPlaySonicTrackInMode,
  onPopCuratedTrack,
  onPlayTrack,
  onEnqueueTrack,
}: OnTheRadarUploadsSubsectionProps) {
  // Public published uploads + POP state
  const [uploads, setUploads] = useState<OnTheRadarUploadTrack[]>([]);
  const [popEvents, setPopEvents] = useState<OnTheRadarPopEvent[]>([]);
  const [top10, setTop10] = useState<OnTheRadarUploadTrack[]>([]);
  const [popCounts, setPopCounts] = useState<Record<string, number>>({});
  const [loadingPublic, setLoadingPublic] = useState(false);
  const [publicError, setPublicError] = useState<string | null>(null);
  const [poppingId, setPoppingId] = useState<string | null>(null);
  const [popNotice, setPopNotice] = useState<string | null>(null);

  // Emerging Artists Community Suggestion Directory state
  const [suggestions, setSuggestions] = useState<BeatsArtistSuggestion[]>([]);
  const [suggestLoading, setSuggestLoading] = useState(false);
  const [suggestArtistName, setSuggestArtistName] = useState('');
  const [suggestOrigin, setSuggestOrigin] = useState('');
  const [suggestGenre, setSuggestGenre] = useState('R&B');
  const [suggestTrack, setSuggestTrack] = useState('');
  const [suggestWhy, setSuggestWhy] = useState('');
  const [submittingSuggest, setSubmittingSuggest] = useState(false);
  const [suggestFeedback, setSuggestFeedback] = useState<string | null>(null);
  const [cosigningId, setCosigningId] = useState<string | null>(null);

  const [localPopUsername, setLocalPopUsername] = useState<string>(() => {
    if (typeof window === 'undefined') return 'Baboucarr';
    try {
      return window.localStorage.getItem(POP_USERNAME_STORAGE_KEY) || 'Baboucarr';
    } catch {
      return 'Baboucarr';
    }
  });
  const popUsername = beatsUsername !== undefined ? beatsUsername : localPopUsername;
  const setPopUsername = (nextVal: string) => {
    if (onBeatsUsernameChange) {
      onBeatsUsernameChange(nextVal);
    } else {
      setLocalPopUsername(nextVal);
    }
  };

  useEffect(() => {
    if (beatsUsername !== undefined) return;
    try {
      window.localStorage.setItem(POP_USERNAME_STORAGE_KEY, localPopUsername);
    } catch {
      // ignore storage errors
    }
  }, [beatsUsername, localPopUsername]);

  // Upload Modal state
  const [uploadModalOpen, setUploadModalOpen] = useState(false);
  const [uploadTitle, setUploadTitle] = useState('');
  const [uploadArtist, setUploadArtist] = useState('');
  const [uploadGenre, setUploadGenre] = useState('R&B');
  const [uploadFile, setUploadFile] = useState<File | null>(null);
  const [uploadDurationSec, setUploadDurationSec] = useState(0);
  const [originalMusicConfirmed, setOriginalMusicConfirmed] = useState(false);
  const [submittingUpload, setSubmittingUpload] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [uploadSuccessBanner, setUploadSuccessBanner] = useState<string | null>(null);
  const mp3FileInputRef = useRef<HTMLInputElement | null>(null);

  // Admin Approval Queue state
  const [adminDrawerOpen, setAdminDrawerOpen] = useState(false);
  const [adminToken, setAdminToken] = useState<string | null>(null);
  const [adminAuthStatus, setAdminAuthStatus] = useState<RadarAdminAuthStatus | null>(null);
  const [adminPasscodeInput, setAdminPasscodeInput] = useState('');
  const [adminConfirmPasscodeInput, setAdminConfirmPasscodeInput] = useState('');
  const [adminAuthBusy, setAdminAuthBusy] = useState(false);
  const [adminAuthError, setAdminAuthError] = useState<string | null>(null);

  const [adminPending, setAdminPending] = useState<OnTheRadarUploadTrack[]>([]);
  const [adminPublished, setAdminPublished] = useState<OnTheRadarUploadTrack[]>([]);
  const [loadingAdminQueue, setLoadingAdminQueue] = useState(false);
  const [adminActionError, setAdminActionError] = useState<string | null>(null);
  const [adminActionSuccess, setAdminActionSuccess] = useState<string | null>(null);
  const [coverUrlDrafts, setCoverUrlDrafts] = useState<Record<string, string>>({});
  const [busyUploadActionId, setBusyUploadActionId] = useState<string | null>(null);

  const [previewTrackId, setPreviewTrackId] = useState<string | null>(null);
  const [previewBlobUrl, setPreviewBlobUrl] = useState<string | null>(null);
  const [previewLoadingId, setPreviewLoadingId] = useState<string | null>(null);

  const fetchPublicUploads = useCallback(async () => {
    setLoadingPublic(true);
    setPublicError(null);
    try {
      const res = await fetch('/api/radar-uploads');
      const ct = res.headers.get('content-type') || '';
      if (!ct.toLowerCase().includes('application/json')) {
        setUploads([]);
        setPopEvents([]);
        setTop10([]);
        setPopCounts({});
        return;
      }
      const data = (await res.json()) as RadarUploadsPublicResponse & { error?: string };
      if (!res.ok) {
        throw new Error(data.error || 'Failed to load ON THE RADAR uploads.');
      }
      setUploads(Array.isArray(data.uploads) ? data.uploads : []);
      setPopEvents(Array.isArray(data.popEvents) ? data.popEvents : []);
      setTop10(Array.isArray(data.top10) ? data.top10 : []);
      setPopCounts(data.counts ?? {});
    } catch {
      setUploads([]);
      setPopEvents([]);
      setTop10([]);
      setPopCounts({});
    } finally {
      setLoadingPublic(false);
    }
  }, []);

  const fetchSuggestions = useCallback(async () => {
    setSuggestLoading(true);
    try {
      const res = await fetch('/api/beats/artist-suggestions');
      const ct = res.headers.get('content-type') || '';
      if (!res.ok || !ct.toLowerCase().includes('application/json')) return;
      const data = (await res.json()) as { suggestions?: BeatsArtistSuggestion[] };
      if (Array.isArray(data.suggestions)) {
        setSuggestions(data.suggestions);
      }
    } catch {
      // non-blocking
    } finally {
      setSuggestLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchPublicUploads();
    void fetchSuggestions();
  }, [fetchPublicUploads, fetchSuggestions]);

  useEffect(() => {
    if (openUploadRequestKey > 0) {
      setUploadError(null);
      setUploadModalOpen(true);
    }
  }, [openUploadRequestKey]);

  useEffect(() => {
    if (openAdminRequestKey > 0) {
      setAdminDrawerOpen(true);
    }
  }, [openAdminRequestKey]);

  useEffect(() => {
    return () => {
      if (previewBlobUrl) {
        URL.revokeObjectURL(previewBlobUrl);
      }
    };
  }, [previewBlobUrl]);

  const handleSubmitSuggestion = async (e: FormEvent) => {
    e.preventDefault();
    if (submittingSuggest) return;
    setSuggestFeedback(null);

    const artistName = suggestArtistName.trim();
    const sampleTrack = suggestTrack.trim();
    const why = suggestWhy.trim();
    if (!artistName || !sampleTrack || !why) {
      setSuggestFeedback('Please add Artist Name, Standout Track, and Why they belong On The Radar.');
      return;
    }

    setSubmittingSuggest(true);
    try {
      const res = await fetch('/api/beats/artist-suggestions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          artistName,
          origin: suggestOrigin.trim() || 'Independent',
          genre: suggestGenre,
          sampleTrack,
          why,
          suggestedBy: popUsername.trim().slice(0, 32) || 'Baboucarr',
        }),
      });
      const data = (await res.json()) as {
        suggestions?: BeatsArtistSuggestion[];
        error?: string;
      };
      if (!res.ok) {
        throw new Error(data.error || 'Could not submit artist suggestion.');
      }
      if (Array.isArray(data.suggestions)) {
        setSuggestions(data.suggestions);
      }
      setSuggestArtistName('');
      setSuggestOrigin('');
      setSuggestTrack('');
      setSuggestWhy('');
      setSuggestFeedback(`Added ${artistName} to the On The Radar community board.`);
    } catch (err) {
      setSuggestFeedback(err instanceof Error ? err.message : 'Unable to submit suggestion.');
    } finally {
      setSubmittingSuggest(false);
    }
  };

  const handleCosignSuggestion = async (id: string) => {
    if (cosigningId === id) return;
    setCosigningId(id);
    try {
      const res = await fetch(`/api/beats/artist-suggestions/${encodeURIComponent(id)}/cosign`, {
        method: 'POST',
      });
      if (!res.ok) return;
      const data = (await res.json()) as { suggestions?: BeatsArtistSuggestion[] };
      if (Array.isArray(data.suggestions)) {
        setSuggestions(data.suggestions);
      }
    } catch {
      // ignore
    } finally {
      setCosigningId(null);
    }
  };

  const fetchAdminAuthStatus = useCallback(async (tokenOverride?: string | null) => {
    try {
      const tokenToSend = tokenOverride ?? adminToken;
      const res = await fetch('/api/admin/auth/status', {
        headers: tokenToSend ? { Authorization: `Bearer ${tokenToSend}` } : {},
      });
      if (!res.ok) return;
      const data = (await res.json()) as RadarAdminAuthStatus;
      setAdminAuthStatus(data);
    } catch {
      // ignore
    }
  }, [adminToken]);

  const fetchAdminQueue = useCallback(async (token: string) => {
    setLoadingAdminQueue(true);
    setAdminActionError(null);
    try {
      const res = await fetch('/api/admin/radar-uploads', {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.status === 401) {
        setAdminToken(null);
        setAdminAuthStatus((prev) => (prev ? { ...prev, authenticated: false } : prev));
        throw new Error('Admin session expired. Please sign in again.');
      }
      const data = (await res.json()) as RadarUploadsAdminResponse & { error?: string };
      if (!res.ok) {
        throw new Error(data.error || 'Failed to load Admin Approval Queue.');
      }
      const pendingList = Array.isArray(data.pending) ? data.pending : [];
      const publishedList = Array.isArray(data.published) ? data.published : [];
      setAdminPending(pendingList);
      setAdminPublished(publishedList);
      setCoverUrlDrafts((prev) => {
        const next = { ...prev };
        for (const item of [...pendingList, ...publishedList]) {
          if (next[item.id] === undefined) {
            next[item.id] = item.coverUrl || '';
          }
        }
        return next;
      });
    } catch (err) {
      setAdminActionError(
        err instanceof Error ? err.message : 'Unable to load Admin Approval Queue.'
      );
    } finally {
      setLoadingAdminQueue(false);
    }
  }, []);

  useEffect(() => {
    if (!adminDrawerOpen) return;
    void fetchAdminAuthStatus();
    if (adminToken) {
      void fetchAdminQueue(adminToken);
    }
  }, [adminDrawerOpen, adminToken, fetchAdminAuthStatus, fetchAdminQueue]);

  const handleSelectMp3File = async (e: ChangeEvent<HTMLInputElement>) => {
    setUploadError(null);
    const file = e.target.files?.[0] ?? null;
    if (!file) {
      setUploadFile(null);
      setUploadDurationSec(0);
      return;
    }

    const lowerName = file.name.toLowerCase();
    if (!lowerName.endsWith('.mp3') && file.type !== 'audio/mpeg' && file.type !== 'audio/mp3') {
      setUploadError('Please select a valid .mp3 audio file.');
      setUploadFile(null);
      e.target.value = '';
      return;
    }
    if (file.size > MAX_MP3_SIZE_BYTES) {
      setUploadError('MP3 file must be 15 MB or smaller.');
      setUploadFile(null);
      e.target.value = '';
      return;
    }

    setUploadFile(file);
    const parsed = parseSmartFilename(file.name);
    if (!uploadTitle.trim() && parsed.title) {
      setUploadTitle(parsed.title);
    }
    if (!uploadArtist.trim() && parsed.artist) {
      setUploadArtist(parsed.artist);
    }
    const dur = await measureAudioDurationSec(file);
    setUploadDurationSec(dur);
  };

  const handleSubmitUpload = async (e: FormEvent) => {
    e.preventDefault();
    setUploadError(null);

    const title = uploadTitle.trim();
    const artistName = uploadArtist.trim();
    const genre = uploadGenre.trim();

    if (!title || !artistName || !genre) {
      setUploadError('Please fill in Song Title, Artist Name, and Genre.');
      return;
    }
    if (!uploadFile) {
      setUploadError('Please select an MP3 file.');
      return;
    }
    if (!originalMusicConfirmed) {
      setUploadError('Please tick "This is my original music" to continue.');
      return;
    }

    setSubmittingUpload(true);
    try {
      const metaHeader = encodeUtf8Base64(
        JSON.stringify({
          title,
          artistName,
          submittedByUsername: popUsername.trim().slice(0, 32) || artistName,
          genre,
          durationSec: uploadDurationSec,
          originalMusicConfirmed: true,
          fileName: uploadFile.name,
        })
      );

      const res = await fetch('/api/radar-uploads', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/octet-stream',
          'X-Upload-Meta': metaHeader,
        },
        body: uploadFile,
      });

      const data = (await res.json()) as { id?: string; status?: string; message?: string; error?: string };
      if (!res.ok) {
        throw new Error(data.error || 'Upload failed.');
      }

      setUploadTitle('');
      setUploadArtist('');
      setUploadGenre('R&B');
      setUploadFile(null);
      setUploadDurationSec(0);
      setOriginalMusicConfirmed(false);
      if (mp3FileInputRef.current) mp3FileInputRef.current.value = '';
      setUploadModalOpen(false);
      setUploadSuccessBanner(
        `"${title}" was sent to the Admin Approval Queue. It stays private until an admin adds cover art and clicks Publish.`
      );

      if (adminToken) {
        void fetchAdminQueue(adminToken);
      }
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'Unable to submit song.');
    } finally {
      setSubmittingUpload(false);
    }
  };

  const handleClaimAdminPassword = async (e: FormEvent) => {
    e.preventDefault();
    setAdminAuthError(null);
    if (adminPasscodeInput.length < 6) {
      setAdminAuthError('Passcode must be at least 6 characters.');
      return;
    }
    if (adminPasscodeInput !== adminConfirmPasscodeInput) {
      setAdminAuthError('Passcodes do not match.');
      return;
    }
    setAdminAuthBusy(true);
    try {
      const res = await fetch('/api/admin/auth/claim', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password: adminPasscodeInput }),
      });
      const data = (await res.json()) as { token?: string; error?: string };
      if (!res.ok || !data.token) {
        throw new Error(data.error || 'Could not configure admin passcode.');
      }
      setAdminPasscodeInput('');
      setAdminConfirmPasscodeInput('');
      setAdminToken(data.token);
      setAdminAuthStatus({ configured: true, mode: 'local-hash', authenticated: true });
      void fetchAdminQueue(data.token);
    } catch (err) {
      setAdminAuthError(err instanceof Error ? err.message : 'Failed to set passcode.');
    } finally {
      setAdminAuthBusy(false);
    }
  };

  const handleLoginAdmin = async (e: FormEvent) => {
    e.preventDefault();
    setAdminAuthError(null);
    if (!adminPasscodeInput) {
      setAdminAuthError('Enter your admin passcode.');
      return;
    }
    setAdminAuthBusy(true);
    try {
      const res = await fetch('/api/admin/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password: adminPasscodeInput }),
      });
      const data = (await res.json()) as { token?: string; mode?: 'env' | 'local-hash'; error?: string };
      if (!res.ok || !data.token) {
        throw new Error(data.error || 'Invalid passcode.');
      }
      setAdminPasscodeInput('');
      setAdminToken(data.token);
      setAdminAuthStatus({
        configured: true,
        mode: data.mode || 'local-hash',
        authenticated: true,
      });
      void fetchAdminQueue(data.token);
    } catch (err) {
      setAdminAuthError(err instanceof Error ? err.message : 'Sign in failed.');
    } finally {
      setAdminAuthBusy(false);
    }
  };

  const handleSignOutAdmin = () => {
    setAdminToken(null);
    setAdminPending([]);
    setAdminPublished([]);
    setPreviewTrackId(null);
    if (previewBlobUrl) {
      URL.revokeObjectURL(previewBlobUrl);
      setPreviewBlobUrl(null);
    }
    setAdminAuthStatus((prev) => (prev ? { ...prev, authenticated: false } : prev));
  };

  const handleAdminPreviewAudio = async (track: OnTheRadarUploadTrack) => {
    if (!adminToken) return;
    if (previewTrackId === track.id && previewBlobUrl) {
      URL.revokeObjectURL(previewBlobUrl);
      setPreviewBlobUrl(null);
      setPreviewTrackId(null);
      return;
    }
    setPreviewLoadingId(track.id);
    setAdminActionError(null);
    try {
      const res = await fetch(track.audioUrl, {
        headers: { Authorization: `Bearer ${adminToken}` },
      });
      if (!res.ok) {
        throw new Error('Could not load audio preview.');
      }
      const blob = await res.blob();
      if (previewBlobUrl) URL.revokeObjectURL(previewBlobUrl);
      const nextUrl = URL.createObjectURL(blob);
      setPreviewBlobUrl(nextUrl);
      setPreviewTrackId(track.id);
    } catch (err) {
      setAdminActionError(err instanceof Error ? err.message : 'Preview failed.');
    } finally {
      setPreviewLoadingId(null);
    }
  };

  const handleAdminSaveCoverUrl = async (uploadId: string, overrideUrl?: string) => {
    if (!adminToken) return;
    const urlToSave = (overrideUrl ?? coverUrlDrafts[uploadId] ?? '').trim();
    if (!urlToSave) {
      setAdminActionError('Enter a cover image URL or upload an image file first.');
      return;
    }
    setBusyUploadActionId(uploadId);
    setAdminActionError(null);
    setAdminActionSuccess(null);
    try {
      const res = await fetch(`/api/admin/radar-uploads/${encodeURIComponent(uploadId)}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify({ coverUrl: urlToSave }),
      });
      const data = (await res.json()) as OnTheRadarUploadTrack & { error?: string };
      if (!res.ok) {
        throw new Error(data.error || 'Could not save cover image URL.');
      }
      setCoverUrlDrafts((prev) => ({ ...prev, [uploadId]: data.coverUrl }));
      setAdminActionSuccess(`Cover image attached to "${data.title}". Ready to publish.`);
      await fetchAdminQueue(adminToken);
      if (data.status === 'published') {
        await fetchPublicUploads();
      }
    } catch (err) {
      setAdminActionError(err instanceof Error ? err.message : 'Failed to save cover.');
    } finally {
      setBusyUploadActionId(null);
    }
  };

  const handleAdminUploadCoverFile = async (uploadId: string, file: File | null) => {
    if (!adminToken || !file) return;
    if (file.size > MAX_COVER_SIZE_BYTES) {
      setAdminActionError('Cover image file must be 4 MB or smaller.');
      return;
    }
    setBusyUploadActionId(uploadId);
    setAdminActionError(null);
    setAdminActionSuccess(null);
    try {
      const res = await fetch(`/api/admin/radar-uploads/${encodeURIComponent(uploadId)}/cover-file`, {
        method: 'POST',
        headers: {
          'Content-Type': file.type || 'application/octet-stream',
          Authorization: `Bearer ${adminToken}`,
        },
        body: file,
      });
      const data = (await res.json()) as OnTheRadarUploadTrack & { error?: string };
      if (!res.ok) {
        throw new Error(data.error || 'Cover image upload failed.');
      }
      setCoverUrlDrafts((prev) => ({ ...prev, [uploadId]: data.coverUrl }));
      setAdminActionSuccess(`Cover image uploaded for "${data.title}". Ready to publish.`);
      await fetchAdminQueue(adminToken);
      if (data.status === 'published') {
        await fetchPublicUploads();
      }
    } catch (err) {
      setAdminActionError(err instanceof Error ? err.message : 'Cover upload failed.');
    } finally {
      setBusyUploadActionId(null);
    }
  };

  const handleAdminPublishTrack = async (track: OnTheRadarUploadTrack) => {
    if (!adminToken) return;
    const draftUrl = (coverUrlDrafts[track.id] ?? track.coverUrl ?? '').trim();
    if (!draftUrl) {
      setAdminActionError('Add a cover image before clicking Publish.');
      return;
    }
    setBusyUploadActionId(track.id);
    setAdminActionError(null);
    setAdminActionSuccess(null);
    try {
      const res = await fetch(
        `/api/admin/radar-uploads/${encodeURIComponent(track.id)}/publish`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${adminToken}`,
          },
          body: JSON.stringify({ coverUrl: draftUrl }),
        }
      );
      const data = (await res.json()) as OnTheRadarUploadTrack & { error?: string };
      if (!res.ok) {
        throw new Error(data.error || 'Could not publish song.');
      }
      setAdminActionSuccess(
        `"${data.title}" by ${data.artistName} is now PUBLISHED in ON THE RADAR (+10 pts awarded)`
      );
      await Promise.all([fetchAdminQueue(adminToken), fetchPublicUploads()]);
      onRewardsUpdated?.();
    } catch (err) {
      setAdminActionError(err instanceof Error ? err.message : 'Publish failed.');
    } finally {
      setBusyUploadActionId(null);
    }
  };

  const handleAdminDeleteTrack = async (track: OnTheRadarUploadTrack) => {
    if (!adminToken) return;
    setBusyUploadActionId(track.id);
    setAdminActionError(null);
    setAdminActionSuccess(null);
    try {
      const res = await fetch(`/api/admin/radar-uploads/${encodeURIComponent(track.id)}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${adminToken}` },
      });
      if (!res.ok) {
        const data = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(data.error || 'Delete failed.');
      }
      if (previewTrackId === track.id) {
        setPreviewTrackId(null);
        if (previewBlobUrl) {
          URL.revokeObjectURL(previewBlobUrl);
          setPreviewBlobUrl(null);
        }
      }
      setAdminActionSuccess(`Removed "${track.title}".`);
      await Promise.all([fetchAdminQueue(adminToken), fetchPublicUploads()]);
    } catch (err) {
      setAdminActionError(err instanceof Error ? err.message : 'Unable to delete track.');
    } finally {
      setBusyUploadActionId(null);
    }
  };

  const handlePopTrack = useCallback(
    async (track: OnTheRadarUploadTrack) => {
      if (poppingId === track.id || track.status !== 'published') return;
      const cleanUser = popUsername.trim().slice(0, 32) || 'Baboucarr';
      setPoppingId(track.id);
      setPopNotice(null);

      try {
        const res = await fetch(`/api/radar-uploads/${encodeURIComponent(track.id)}/pop`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ username: cleanUser }),
        });
        const data = (await res.json()) as RadarUploadsPublicResponse & { error?: string };
        if (!res.ok) {
          throw new Error(data.error || 'Could not POP this song.');
        }

        setUploads(Array.isArray(data.uploads) ? data.uploads : []);
        setPopEvents(Array.isArray(data.popEvents) ? data.popEvents : []);
        setTop10(Array.isArray(data.top10) ? data.top10 : []);
        setPopCounts(data.counts ?? {});
        onEnqueueTrack?.(track);
        onRewardsUpdated?.();
        setPopNotice(`${cleanUser} popped "${track.title}" (+2 pts)`);
      } catch (err) {
        setPopNotice(err instanceof Error ? err.message : 'Unable to POP song.');
      } finally {
        setPoppingId(null);
      }
    },
    [onEnqueueTrack, onRewardsUpdated, popUsername, poppingId]
  );

  const eventToTrack = (ev: OnTheRadarPopEvent): OnTheRadarUploadTrack => {
    const matched = uploads.find((u) => u.id === ev.uploadId);
    if (matched) return matched;
    return {
      id: ev.uploadId,
      title: ev.title,
      artistName: ev.artistName,
      genre: ev.genre,
      durationSec: ev.durationSec,
      originalMusicConfirmed: true,
      status: 'published',
      coverUrl: ev.coverUrl,
      audioUrl: ev.audioUrl,
      artistCredit: ev.artistCredit,
      createdAt: ev.poppedAt,
      publishedAt: ev.poppedAt,
      popCount: popCounts[ev.uploadId] ?? 1,
    };
  };

  const totalPopCount = useMemo(
    () => Object.values(popCounts).reduce((sum, val) => sum + val, 0),
    [popCounts]
  );

  return (
    <div className="space-y-8">
      {/* Room 08 Header + Upload & Admin Queue Actions */}
      <div className="rounded-2xl bg-[#0A0C12] border border-white/10 p-6 sm:p-8 shadow-[0_20px_54px_-24px_rgba(0,0,0,0.86)]">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-5">
          <div className="max-w-2xl">
            <div className="flex flex-wrap items-center gap-2 text-xs font-bold uppercase tracking-[0.12em] text-[#EA843D]">
              <span>08 · ON THE RADAR</span>
              <span aria-hidden="true">/</span>
              <span className="text-[#0EA5FF]">Emerging · Suggest · Uploads</span>
            </div>
            <h3 className="text-3xl sm:text-4xl font-extrabold text-white mt-2 leading-tight tracking-tight">
              Emerging Voices, Artist Suggestions &amp; Original MP3 Uploads
            </h3>
            <p className="text-sm text-[#9E9B92] mt-2 leading-relaxed">
              Discover rising independent voices, suggest an emerging artist for community co-signs, or upload your original MP3 to the Admin Approval Queue.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => {
                setUploadError(null);
                setUploadModalOpen(true);
              }}
              className="inline-flex items-center gap-1.5 min-h-[40px] px-4 py-2 rounded-xl bg-[#EA843D] hover:bg-[#F39652] text-[#050507] text-xs font-semibold whitespace-nowrap cursor-pointer transition-colors"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Upload Your Song</span>
            </button>

            <button
              type="button"
              onClick={() => setAdminDrawerOpen((prev) => !prev)}
              className={`inline-flex items-center gap-1.5 min-h-[40px] px-4 py-2 rounded-xl text-xs font-semibold border whitespace-nowrap cursor-pointer transition-colors ${
                adminDrawerOpen
                  ? 'bg-white text-[#050507] border-white'
                  : 'bg-[#06070A] text-white hover:border-[#EA843D]/60 border-white/15'
              }`}
            >
              <Shield className="w-3.5 h-3.5" />
              <span>Admin Queue</span>
              {adminToken && adminPending.length > 0 && (
                <span className="ml-0.5 px-1.5 py-0.5 rounded bg-[#EA843D] text-[#050507] font-data text-[10px] font-bold tabular-nums">
                  {adminPending.length}
                </span>
              )}
            </button>
          </div>
        </div>

        {/* Listener Handle for POP & Suggestions attribution */}
        <div className="mt-5 pt-4 border-t border-white/10 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <User className="w-3.5 h-3.5 text-[#EA843D] shrink-0" />
            <label htmlFor="radar-pop-username" className="text-xs font-semibold text-[#B8B4AC]">
              Active Handle:
            </label>
            <input
              id="radar-pop-username"
              type="text"
              value={popUsername}
              maxLength={32}
              onChange={(e) => setPopUsername(e.target.value)}
              placeholder="Baboucarr"
              className="w-36 px-2.5 py-1.5 rounded-lg bg-[#06070A] border border-white/10 text-xs font-semibold text-white focus:outline-none focus:border-[#EA843D]"
            />
          </div>

          <div className="flex items-center gap-3 text-[11px] text-[#8E8B84]">
            <span className="font-data tabular-nums">
              {uploads.length} Published {uploads.length === 1 ? 'Upload' : 'Uploads'}
            </span>
            <span aria-hidden="true">·</span>
            <span className="font-data tabular-nums text-[#EA843D] font-semibold">
              {totalPopCount} Upload POPs
            </span>
            <button
              type="button"
              onClick={() => void fetchPublicUploads()}
              aria-label="Refresh ON THE RADAR uploads"
              className="w-7 h-7 rounded-lg bg-[#06070A] hover:bg-white/10 text-[#9E9B92] hover:text-white border border-white/10 inline-flex items-center justify-center cursor-pointer transition-colors"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loadingPublic ? 'animate-spin' : ''}`} />
            </button>
          </div>
        </div>
      </div>

      {/* Curated Section 1: Emerging Radar Voices */}
      {(viewSection === 'all' || viewSection === 'shelves' || viewSection === 'voices') && (
        <section aria-labelledby="radar-emerging-heading" className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.12em] text-[#EA843D]">
              Curated Watchlist
            </p>
            <h4
              id="radar-emerging-heading"
              className="text-2xl sm:text-3xl font-extrabold text-white mt-0.5 tracking-tight"
            >
              Emerging Radar Voices
            </h4>
          </div>
          <span className="text-xs text-[#8E8B84]">
            4 Independent Releases · Audio, Spotify, Video &amp; POP
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {ON_THE_RADAR_EMERGING_VOICES.map((voice) => {
            const isCurrent = activeSonicTrackId === voice.track.id;
            const isPlayingThis = isCurrent && sonicIsPlaying;
            const popCount = roomPopCounts[voice.track.id] ?? 0;
            const rawYt = voice.track.youtubeVideoId?.trim();
            const hasValidYt = Boolean(
              rawYt && /^[A-Za-z0-9_-]{11}$/.test(rawYt) && !failedYoutubeIds.includes(rawYt)
            );
            const canPlayVoice = Boolean(
              voice.track.mp3Url || hasValidYt || voice.track.previewUrl
            );

            return (
              <article
                key={voice.id}
                className={`rounded-2xl p-5 border flex flex-col justify-between gap-4 transition-colors shadow-[0_14px_38px_-22px_rgba(0,0,0,0.8)] ${
                  isCurrent
                    ? 'bg-[#0C1018] border-[#EA843D]/70'
                    : 'bg-[#0A0C12] border-white/10 hover:border-white/25'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between gap-2 text-[11px] text-[#8E8B84]">
                    <span className="font-data font-semibold text-[#EA843D] tabular-nums">
                      {voice.index} · {voice.origin}
                    </span>
                    <span className="text-[#0EA5FF] font-semibold truncate">{voice.genre}</span>
                  </div>

                  <h5 className="text-xl sm:text-2xl font-extrabold text-white mt-1.5 tracking-tight">
                    {voice.artist}
                  </h5>
                  <p className="text-xs text-[#9E9B92] mt-1.5 leading-relaxed">
                    {voice.signalNote}
                  </p>
                  {(() => {
                    const lbStats = getArtistWeeklyStats(
                      voice.artist,
                      listenBrainzInsights,
                      voice.id
                    );
                    const listensLabel = formatWeeklyListens(lbStats.listensThisWeek);
                    if (!listensLabel && lbStats.similarArtists.length === 0) return null;
                    return (
                      <div className="mt-2 space-y-0.5">
                        {listensLabel && (
                          <p className="font-data text-[11px] font-semibold text-[#F5B041] truncate">
                            🔥 {listensLabel} listens this week
                          </p>
                        )}
                        {lbStats.similarArtists.length > 0 && (
                          <p className="text-[11px] text-[#9E9B92] truncate">
                            Listeners also play: {lbStats.similarArtists.join(', ')}
                          </p>
                        )}
                      </div>
                    );
                  })()}
                </div>

                <div className="pt-3 border-t border-white/10 flex flex-wrap items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-white truncate">
                      {voice.track.title}
                    </p>
                    <p className="font-data text-[11px] text-[#8E8B84] tabular-nums">
                      {formatDurationSec(Math.floor(voice.track.durationMs / 1000))}
                    </p>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    {canPlayVoice && (
                      <button
                        type="button"
                        onClick={() => onPlaySonicTrackInMode?.(voice.track.id, 'anibeats')}
                        className={`inline-flex items-center gap-1.5 min-h-[34px] px-3 py-1 rounded-lg text-[11px] font-semibold cursor-pointer transition-colors ${
                          isPlayingThis && activeMode === 'anibeats'
                            ? 'bg-[#EA843D] text-[#050507]'
                            : 'bg-white/10 hover:bg-[#EA843D] text-white hover:text-[#050507]'
                        }`}
                      >
                        {isPlayingThis && activeMode === 'anibeats' ? (
                          <Pause className="w-3 h-3 fill-current" />
                        ) : (
                          <Play className="w-3 h-3 fill-current" />
                        )}
                        <span>{isPlayingThis && activeMode === 'anibeats' ? 'Pause' : 'Play'}</span>
                      </button>
                    )}

                    {voice.track.spotifyUrl && (
                      <button
                        type="button"
                        onClick={() => onPlaySonicTrackInMode?.(voice.track.id, 'spotify')}
                        className={`min-h-[34px] px-2.5 py-1 rounded-lg text-[11px] font-semibold border cursor-pointer transition-colors ${
                          isCurrent && activeMode === 'spotify'
                            ? 'bg-[#1DB954] text-[#050507] border-[#1DB954]'
                            : 'bg-[#06070A] text-[#D4D1C8] border-white/10 hover:border-white/30'
                        }`}
                      >
                        Spotify
                      </button>
                    )}

                    {hasValidYt && (
                      <button
                        type="button"
                        onClick={() => onPlaySonicTrackInMode?.(voice.track.id, 'video')}
                        className={`inline-flex items-center gap-1 min-h-[34px] px-2.5 py-1 rounded-lg text-[11px] font-semibold border cursor-pointer transition-colors ${
                          isCurrent && activeMode === 'video'
                            ? 'bg-white text-[#050507] border-white'
                            : 'bg-[#06070A] text-[#D4D1C8] border-white/10 hover:border-white/30'
                        }`}
                      >
                        <Film className="w-3 h-3" />
                        <span>Video</span>
                      </button>
                    )}

                    {onPopCuratedTrack && (
                      <button
                        type="button"
                        disabled={poppingTrackKey === voice.track.id}
                        onClick={() =>
                          onPopCuratedTrack({
                            trackKey: voice.track.id,
                            roomKey: 'on-the-radar',
                            roomTitle: 'ON THE RADAR',
                            title: voice.track.title,
                            artist: voice.track.artist,
                            note: voice.origin,
                            spotifyUrl: voice.track.spotifyUrl,
                            youtubeVideoId: voice.track.youtubeVideoId,
                            mp3Url: voice.track.mp3Url,
                          })
                        }
                        className={`inline-flex items-center gap-1 min-h-[34px] px-2.5 py-1 rounded-lg text-[11px] font-semibold border cursor-pointer transition-colors ${
                          popCount > 0
                            ? 'bg-[#EA843D]/15 border-[#EA843D]/50 text-[#EA843D] hover:bg-[#EA843D] hover:text-[#050507]'
                            : 'bg-[#06070A] border-white/10 text-[#B8B4AC] hover:border-[#EA843D]/50 hover:text-[#EA843D]'
                        }`}
                      >
                        <Flame className="w-3 h-3" />
                        <span className="font-data tabular-nums">{popCount}</span>
                      </button>
                    )}

                    <a
                      href={voice.track.spotifyUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-label={`Open ${voice.track.title} on Spotify`}
                      className="w-8 h-8 rounded-lg inline-flex items-center justify-center text-[#8E8B84] hover:text-white hover:bg-white/[0.06]"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
        </section>
      )}

      {/* Curated Section 2: Suggest An Artist + Community Co-Signs */}
      {(viewSection === 'all' || viewSection === 'voices') && (
        <section
          aria-labelledby="suggest-artist-heading"
          className="rounded-2xl bg-[#0A0C12] border border-white/10 p-6 sm:p-7 grid grid-cols-1 lg:grid-cols-12 gap-6 shadow-[0_18px_48px_-22px_rgba(0,0,0,0.85)]"
        >
        <div className="lg:col-span-5">
          <p className="text-xs font-bold uppercase tracking-[0.12em] text-[#EA843D]">
            Community Curation
          </p>
          <h4
            id="suggest-artist-heading"
            className="text-2xl sm:text-3xl font-extrabold text-white mt-1 tracking-tight"
          >
            Suggest An Artist
          </h4>
          <p className="text-xs sm:text-sm text-[#9E9B92] mt-1.5 leading-relaxed">
            Spotlight an emerging artist shaping your headphones right now. Listeners can co-sign nominations directly.
          </p>

          <form onSubmit={handleSubmitSuggestion} className="mt-4 space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <input
                type="text"
                required
                maxLength={90}
                value={suggestArtistName}
                onChange={(e) => setSuggestArtistName(e.target.value)}
                placeholder="Artist name"
                aria-label="Suggested artist name"
                className="w-full px-3 py-2 rounded-xl bg-[#06070A] border border-white/10 text-xs text-white placeholder:text-[#7C7971] focus:outline-none focus:border-[#EA843D]"
              />
              <input
                type="text"
                maxLength={80}
                value={suggestOrigin}
                onChange={(e) => setSuggestOrigin(e.target.value)}
                placeholder="City / Country (e.g. Accra)"
                aria-label="Artist city or country"
                className="w-full px-3 py-2 rounded-xl bg-[#06070A] border border-white/10 text-xs text-white placeholder:text-[#7C7971] focus:outline-none focus:border-[#EA843D]"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <select
                value={suggestGenre}
                onChange={(e) => setSuggestGenre(e.target.value)}
                aria-label="Suggested artist genre"
                className="w-full px-3 py-2 rounded-xl bg-[#06070A] border border-white/10 text-xs text-white focus:outline-none focus:border-[#EA843D]"
              >
                {RADAR_GENRES.map((g) => (
                  <option key={g} value={g} className="bg-[#0A0C12] text-white">
                    {g}
                  </option>
                ))}
              </select>
              <input
                type="text"
                required
                maxLength={120}
                value={suggestTrack}
                onChange={(e) => setSuggestTrack(e.target.value)}
                placeholder="Standout track title"
                aria-label="Standout track title"
                className="w-full px-3 py-2 rounded-xl bg-[#06070A] border border-white/10 text-xs text-white placeholder:text-[#7C7971] focus:outline-none focus:border-[#EA843D]"
              />
            </div>

            <textarea
              required
              rows={2}
              maxLength={240}
              value={suggestWhy}
              onChange={(e) => setSuggestWhy(e.target.value)}
              placeholder="Why should people listen right now?"
              aria-label="Why they belong On The Radar"
              className="w-full px-3 py-2 rounded-xl bg-[#06070A] border border-white/10 text-xs text-white placeholder:text-[#7C7971] focus:outline-none focus:border-[#EA843D] resize-none"
            />

            {suggestFeedback && (
              <p className="text-xs font-medium text-[#0EA5FF]">{suggestFeedback}</p>
            )}

            <button
              type="submit"
              disabled={submittingSuggest}
              className="inline-flex items-center justify-center gap-2 min-h-[40px] px-4 py-2 rounded-xl bg-[#EA843D] hover:bg-[#F39652] text-[#050507] text-xs font-semibold cursor-pointer transition-colors disabled:opacity-50"
            >
              {submittingSuggest ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Send className="w-3.5 h-3.5" />
              )}
              <span>Submit Artist Suggestion</span>
            </button>
          </form>
        </div>

        <div className="lg:col-span-7 lg:border-l lg:border-white/10 lg:pl-6 flex flex-col justify-between gap-3">
          <div className="flex items-center justify-between gap-2 pb-2 border-b border-white/10">
            <h5 className="text-sm font-bold text-white">
              Community Radar Board ({suggestions.length})
            </h5>
            <span className="font-data text-[11px] text-[#8E8B84]">
              Co-sign voices to boost discovery
            </span>
          </div>

          {suggestLoading && suggestions.length === 0 ? (
            <div className="space-y-2.5">
              {[0, 1].map((idx) => (
                <div key={idx} className="h-16 rounded-xl bg-white/[0.04] animate-pulse" />
              ))}
            </div>
          ) : suggestions.length === 0 ? (
            <div className="rounded-xl bg-[#06070A] border border-white/10 p-6 text-center text-xs text-[#8E8B84]">
              No community suggestions yet — nominate the first emerging artist on the left.
            </div>
          ) : (
            <div className="space-y-2.5 max-h-[300px] overflow-y-auto pr-1">
              {suggestions.map((sug) => (
                <div
                  key={sug.id}
                  className="rounded-xl bg-[#06070A] border border-white/10 p-3.5 flex items-start justify-between gap-3"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="text-sm font-bold text-white">{sug.artistName}</p>
                      <span className="text-[11px] text-[#8E8B84]">
                        {sug.origin} · {sug.genre}
                      </span>
                    </div>
                    <p className="text-xs font-medium text-[#0EA5FF] mt-0.5">
                      Track: {sug.sampleTrack}
                    </p>
                    <p className="text-xs text-[#B8B4AC] mt-1 leading-relaxed">
                      {sug.why}
                    </p>
                    <p className="font-data text-[10px] text-[#8E8B84] mt-1.5">
                      Suggested by {sug.suggestedBy}
                    </p>
                  </div>

                  <button
                    type="button"
                    disabled={cosigningId === sug.id}
                    onClick={() => void handleCosignSuggestion(sug.id)}
                    className="inline-flex items-center gap-1.5 min-h-[34px] px-3 py-1.5 rounded-lg bg-white/[0.06] hover:bg-[#EA843D] text-white hover:text-[#050507] border border-white/10 text-[11px] font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors disabled:opacity-50"
                  >
                    <ThumbsUp className="w-3 h-3" />
                    <span className="font-data tabular-nums">{sug.coSigns}</span>
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
        </section>
      )}

      {/* Submission Confirmation Banner */}
      {uploadSuccessBanner && (
        <div className="rounded-xl bg-[#0A0C12] border border-emerald-500/40 px-4 py-3 flex items-center justify-between gap-3 text-xs text-emerald-300">
          <div className="flex items-center gap-2.5 min-w-0">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{uploadSuccessBanner}</span>
          </div>
          <button
            type="button"
            onClick={() => setUploadSuccessBanner(null)}
            aria-label="Dismiss upload message"
            className="text-[#8E8B84] hover:text-white cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Admin Approval Queue Panel */}
      {adminDrawerOpen && (
        <section
          aria-label="ON THE RADAR Admin Approval Queue"
          className="rounded-2xl bg-[#0A0C12] text-[#F4F2EE] border border-white/10 p-5 sm:p-6 space-y-5 shadow-[0_22px_58px_-24px_rgba(0,0,0,0.88)]"
        >
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-4">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-lg bg-[#EA843D]/15 text-[#EA843D] inline-flex items-center justify-center">
                <Shield className="w-4 h-4" />
              </div>
              <div>
                <h4 className="text-sm font-bold text-white">
                  Admin Approval Queue · ON THE RADAR
                </h4>
                <p className="text-[11px] text-[#9E9B92]">
                  Review submitted MP3s, attach cover artwork, and click Publish (+10 pts for uploader).
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              {adminToken && (
                <>
                  <button
                    type="button"
                    onClick={() => void fetchAdminQueue(adminToken)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white/[0.06] hover:bg-white/10 text-[11px] font-semibold text-[#D4D1C8] cursor-pointer"
                  >
                    <RefreshCw className={`w-3 h-3 ${loadingAdminQueue ? 'animate-spin' : ''}`} />
                    <span>Refresh</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleSignOutAdmin}
                    className="px-2.5 py-1.5 rounded-lg bg-white/[0.06] hover:bg-white/10 text-[11px] font-semibold text-[#B8B4AC] cursor-pointer"
                  >
                    Lock Admin
                  </button>
                </>
              )}
              <button
                type="button"
                onClick={() => setAdminDrawerOpen(false)}
                aria-label="Close Admin Queue"
                className="w-8 h-8 rounded-lg bg-white/[0.06] hover:bg-white/10 text-[#B8B4AC] inline-flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {!adminToken ? (
            adminAuthStatus?.mode === 'unconfigured' ? (
              <form onSubmit={handleClaimAdminPassword} className="max-w-md space-y-3">
                <div className="flex items-center gap-2 text-xs font-semibold text-[#EA843D]">
                  <Lock className="w-3.5 h-3.5" />
                  <span>First-Run Setup: Create Your Admin Passcode</span>
                </div>
                <p className="text-xs text-[#9E9B92] leading-relaxed">
                  Set an admin passcode to protect your Approval Queue. Your passcode is hashed on the server and never exposed publicly.
                </p>
                <input
                  type="password"
                  value={adminPasscodeInput}
                  onChange={(e) => setAdminPasscodeInput(e.target.value)}
                  placeholder="Create passcode (min 6 chars)"
                  className="w-full px-3 py-2 rounded-lg bg-[#06070A] border border-white/10 text-xs text-white focus:outline-none focus:border-[#EA843D]"
                />
                <input
                  type="password"
                  value={adminConfirmPasscodeInput}
                  onChange={(e) => setAdminConfirmPasscodeInput(e.target.value)}
                  placeholder="Confirm admin passcode"
                  className="w-full px-3 py-2 rounded-lg bg-[#06070A] border border-white/10 text-xs text-white focus:outline-none focus:border-[#EA843D]"
                />
                {adminAuthError && <p className="text-xs text-red-400">{adminAuthError}</p>}
                <button
                  type="submit"
                  disabled={adminAuthBusy}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#EA843D] hover:bg-[#F39652] text-[#050507] text-xs font-bold cursor-pointer disabled:opacity-60"
                >
                  {adminAuthBusy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Lock className="w-3.5 h-3.5" />}
                  <span>Save &amp; Unlock Admin Queue</span>
                </button>
              </form>
            ) : (
              <form onSubmit={handleLoginAdmin} className="max-w-sm space-y-3">
                <div className="flex items-center gap-2 text-xs font-semibold text-white">
                  <Lock className="w-3.5 h-3.5 text-[#EA843D]" />
                  <span>Sign in to Admin Approval Queue</span>
                </div>
                <input
                  type="password"
                  value={adminPasscodeInput}
                  onChange={(e) => setAdminPasscodeInput(e.target.value)}
                  placeholder="Enter admin passcode"
                  className="w-full px-3 py-2 rounded-lg bg-[#06070A] border border-white/10 text-xs text-white focus:outline-none focus:border-[#EA843D]"
                />
                {adminAuthError && <p className="text-xs text-red-400">{adminAuthError}</p>}
                <button
                  type="submit"
                  disabled={adminAuthBusy}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#EA843D] hover:bg-[#F39652] text-[#050507] text-xs font-bold cursor-pointer disabled:opacity-60"
                >
                  {adminAuthBusy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Shield className="w-3.5 h-3.5" />}
                  <span>Unlock Admin Queue</span>
                </button>
              </form>
            )
          ) : (
            <div className="space-y-5">
              {adminActionError && (
                <div className="rounded-lg bg-red-500/10 border border-red-500/35 px-3 py-2 text-xs text-red-300">
                  {adminActionError}
                </div>
              )}
              {adminActionSuccess && (
                <div className="rounded-lg bg-emerald-500/10 border border-emerald-500/35 px-3 py-2 text-xs text-emerald-200">
                  {adminActionSuccess}
                </div>
              )}

              {previewTrackId && previewBlobUrl && (
                <div className="rounded-xl bg-[#06070A] border border-[#EA843D]/40 p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <span className="text-xs font-semibold text-[#EA843D]">
                    Admin MP3 Preview ({adminPending.find((p) => p.id === previewTrackId)?.title || 'Track'})
                  </span>
                  <audio controls autoPlay src={previewBlobUrl} className="h-8 w-full sm:w-80" />
                </div>
              )}

              <div>
                <div className="flex items-center justify-between mb-3">
                  <h5 className="font-data text-xs font-bold uppercase tracking-wider text-[#EA843D]">
                    Pending Approval ({adminPending.length})
                  </h5>
                  <span className="text-[11px] text-[#9E9B92]">
                    Cover image required before Publish
                  </span>
                </div>

                {adminPending.length === 0 ? (
                  <div className="rounded-xl bg-[#06070A] border border-white/10 p-5 text-center text-xs text-[#9E9B92]">
                    No pending songs in the approval queue.
                  </div>
                ) : (
                  <div className="space-y-3">
                    {adminPending.map((item) => {
                      const draftUrl = coverUrlDrafts[item.id] ?? item.coverUrl ?? '';
                      const hasCover = Boolean(draftUrl.trim());
                      const isBusy = busyUploadActionId === item.id;
                      const isPreviewing = previewTrackId === item.id;

                      return (
                        <div
                          key={item.id}
                          className="rounded-xl bg-[#06070A] border border-white/10 p-4 space-y-3"
                        >
                          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                            <div className="flex items-start gap-3 min-w-0">
                              <div className="w-14 h-14 rounded-lg overflow-hidden bg-[#12131A] border border-white/10 shrink-0 flex items-center justify-center">
                                {draftUrl.trim() ? (
                                  <img
                                    src={draftUrl.trim()}
                                    alt={`${item.title} cover preview`}
                                    referrerPolicy="no-referrer"
                                    className="w-full h-full object-cover"
                                  />
                                ) : (
                                  <ImagePlus className="w-5 h-5 text-[#8E8B84]" />
                                )}
                              </div>

                              <div className="min-w-0">
                                <div className="flex flex-wrap items-center gap-2">
                                  <p className="text-sm font-bold text-white truncate">{item.title}</p>
                                  <span className="font-data text-[10px] text-[#EA843D]">
                                    PENDING
                                  </span>
                                </div>
                                <p className="text-xs text-[#B8B4AC] mt-0.5">
                                  {item.artistName} · {item.genre}
                                  {item.durationSec > 0 && ` · ${formatDurationSec(item.durationSec)}`}
                                </p>
                                <p className="text-[11px] text-emerald-400/90 mt-1">
                                  Original music confirmed · Submitted {formatPopTimestamp(item.createdAt)}
                                </p>
                              </div>
                            </div>

                            <div className="flex items-center gap-2 shrink-0">
                              <button
                                type="button"
                                onClick={() => void handleAdminPreviewAudio(item)}
                                disabled={previewLoadingId === item.id}
                                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[11px] font-semibold border cursor-pointer transition-colors ${
                                  isPreviewing
                                    ? 'bg-[#EA843D] text-[#050507] border-[#EA843D]'
                                    : 'bg-white/[0.05] text-[#D4D1C8] border-white/10 hover:border-white/25'
                                }`}
                              >
                                {previewLoadingId === item.id ? (
                                  <Loader2 className="w-3 h-3 animate-spin" />
                                ) : isPreviewing ? (
                                  <Pause className="w-3 h-3 fill-current" />
                                ) : (
                                  <Play className="w-3 h-3 fill-current" />
                                )}
                                <span>{isPreviewing ? 'Stop Preview' : 'Preview MP3'}</span>
                              </button>

                              <button
                                type="button"
                                onClick={() => void handleAdminDeleteTrack(item)}
                                disabled={isBusy}
                                aria-label={`Delete ${item.title}`}
                                className="p-1.5 rounded-lg bg-white/[0.04] hover:bg-red-500/20 text-[#9E9B92] hover:text-red-300 border border-white/10 cursor-pointer transition-colors"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>

                          <div className="pt-3 border-t border-white/10 space-y-2.5">
                            <div className="flex flex-col sm:flex-row gap-2">
                              <input
                                type="url"
                                value={draftUrl}
                                onChange={(e) =>
                                  setCoverUrlDrafts((prev) => ({ ...prev, [item.id]: e.target.value }))
                                }
                                placeholder="Paste Cover Image URL or pick preset below"
                                className="flex-1 px-3 py-1.5 rounded-lg bg-[#0A0C12] border border-white/10 text-xs text-white placeholder:text-[#7C7971] focus:outline-none focus:border-[#EA843D]"
                              />

                              <label className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/[0.06] hover:bg-white/10 text-xs font-semibold text-[#D4D1C8] border border-white/10 cursor-pointer shrink-0">
                                <Upload className="w-3.5 h-3.5 text-[#EA843D]" />
                                <span>Upload Cover</span>
                                <input
                                  type="file"
                                  accept="image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp"
                                  className="hidden"
                                  onChange={(e) => {
                                    const f = e.target.files?.[0] ?? null;
                                    e.target.value = '';
                                    void handleAdminUploadCoverFile(item.id, f);
                                  }}
                                />
                              </label>

                              <button
                                type="button"
                                onClick={() => void handleAdminSaveCoverUrl(item.id)}
                                disabled={isBusy || !hasCover}
                                className="px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/15 text-xs font-semibold text-white cursor-pointer disabled:opacity-45 shrink-0"
                              >
                                Save Cover
                              </button>

                              <button
                                type="button"
                                onClick={() => void handleAdminPublishTrack(item)}
                                disabled={isBusy || !hasCover}
                                className="inline-flex items-center justify-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#EA843D] hover:bg-[#F39652] text-[#050507] text-xs font-bold cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed shrink-0"
                              >
                                {isBusy ? (
                                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                ) : (
                                  <CheckCircle2 className="w-3.5 h-3.5" />
                                )}
                                <span>Publish</span>
                              </button>
                            </div>

                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="text-[11px] text-[#8E8B84] mr-1">Quick covers:</span>
                              {CURATED_COVER_PRESETS.map((preset) => (
                                <button
                                  key={preset.label}
                                  type="button"
                                  onClick={() =>
                                    setCoverUrlDrafts((prev) => ({
                                      ...prev,
                                      [item.id]: preset.url,
                                    }))
                                  }
                                  className={`px-2 py-0.5 rounded text-[11px] border cursor-pointer transition-colors ${
                                    draftUrl === preset.url
                                      ? 'bg-[#EA843D]/20 border-[#EA843D] text-white'
                                      : 'bg-[#0A0C12] border-white/10 text-[#9E9B92] hover:text-white'
                                  }`}
                                >
                                  {preset.label}
                                </button>
                              ))}
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {adminPublished.length > 0 && (
                <div className="pt-3 border-t border-white/10">
                  <h5 className="font-data text-xs font-bold uppercase tracking-wider text-[#9E9B92] mb-2.5">
                    Published in ON THE RADAR ({adminPublished.length})
                  </h5>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {adminPublished.map((pub) => (
                      <div
                        key={pub.id}
                        className="rounded-xl bg-[#06070A] border border-white/10 p-3 flex items-center justify-between gap-3"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          {pub.coverUrl && (
                            <img
                              src={pub.coverUrl}
                              alt={`${pub.title} cover`}
                              className="w-10 h-10 rounded-lg object-cover border border-white/10 shrink-0"
                            />
                          )}
                          <div className="min-w-0">
                            <p className="text-xs font-bold text-white truncate">{pub.title}</p>
                            <p className="text-[11px] text-[#9E9B92] truncate">
                              {pub.artistName} · {pub.popCount} POPs
                            </p>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => void handleAdminDeleteTrack(pub)}
                          disabled={busyUploadActionId === pub.id}
                          aria-label={`Remove published song ${pub.title}`}
                          className="p-1.5 rounded-lg bg-white/[0.04] hover:bg-red-500/20 text-[#9E9B92] hover:text-red-300 cursor-pointer shrink-0"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </section>
      )}

      {publicError && (
        <div className="rounded-xl bg-[#0A0C12] border border-rose-500/35 px-4 py-3 text-xs text-rose-300">
          {publicError}
        </div>
      )}

      {popNotice && (
        <div className="rounded-xl bg-[#0A0C12] border border-[#EA843D]/45 px-4 py-2.5 flex items-center justify-between gap-3 text-xs text-white">
          <div className="flex items-center gap-2 min-w-0">
            <Flame className="w-4 h-4 text-[#EA843D] shrink-0" />
            <span className="truncate">{popNotice}</span>
          </div>
          <button
            type="button"
            onClick={() => setPopNotice(null)}
            className="text-[#8E8B84] hover:text-white cursor-pointer shrink-0"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Published ANIBEATS Uploads Grid */}
      {(viewSection === 'all' || viewSection === 'playlists' || adminDrawerOpen) && (
        <div className="space-y-8">
          <div>
        <div className="flex items-center justify-between gap-3 mb-3.5">
          <h4 className="font-data text-xs font-bold uppercase tracking-wider text-white">
            Published ON THE RADAR Uploads ({uploads.length})
          </h4>
          {uploads.length > 0 && (
            <span className="text-[11px] text-[#8E8B84]">
              Plays full in ANIBEATS Play with artist credit
            </span>
          )}
        </div>

        {loadingPublic && uploads.length === 0 ? (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {[0, 1].map((idx) => (
              <div
                key={idx}
                className="h-32 rounded-2xl bg-[#0A0C12] border border-white/10 animate-pulse"
              />
            ))}
          </div>
        ) : uploads.length === 0 ? (
          <div className="rounded-2xl bg-[#0A0C12] border border-white/10 p-8 text-center space-y-3">
            <Music className="w-8 h-8 text-[#EA843D] mx-auto" />
            <div>
              <p className="text-sm font-semibold text-white">
                No published ANIBEATS Uploads yet
              </p>
              <p className="text-xs text-[#8E8B84] mt-1 max-w-md mx-auto">
                Click &ldquo;Upload Your Song&rdquo; to submit an original MP3. Uploads wait in the Admin Approval Queue until cover artwork is added and published.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setUploadModalOpen(true)}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#EA843D] hover:bg-[#F39652] text-[#050507] text-xs font-semibold cursor-pointer transition-colors"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Upload Your Song</span>
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {uploads.map((track) => {
              const canPlayAudio = Boolean(track.audioUrl?.trim());
              const playableUploads = uploads.filter((u) => Boolean(u.audioUrl?.trim()));
              const isCurrent = activeRadarUploadId === track.id;
              const isPlayingThis = isCurrent && playbackStatus === 'playing';
              const isLoadingThis = isCurrent && playbackStatus === 'loading';
              const count = popCounts[track.id] ?? track.popCount ?? 0;

              return (
                <article
                  key={track.id}
                  className={`rounded-2xl p-4 sm:p-5 border transition-colors flex flex-col justify-between gap-4 shadow-[0_14px_38px_-22px_rgba(0,0,0,0.8)] ${
                    isCurrent
                      ? 'bg-[#0C1018] border-[#EA843D]/70'
                      : 'bg-[#0A0C12] border-white/10 hover:border-white/25'
                  }`}
                >
                  <div className="flex items-start gap-3.5">
                    <RadarCoverThumb
                      src={track.coverUrl}
                      alt={`${track.title} by ${track.artistName}`}
                      isCurrent={isCurrent}
                      isPlaying={isPlayingThis}
                      isLoading={isLoadingThis}
                      sizeClass="w-16 h-16 sm:w-20 sm:h-20"
                      onToggle={() => {
                        if (canPlayAudio) onPlayTrack(track, playableUploads);
                      }}
                    />

                    <div className="min-w-0 flex-1">
                      <div className="flex items-start justify-between gap-2">
                        <h4 className="text-sm sm:text-base font-bold text-white leading-snug line-clamp-1">
                          {track.title}
                        </h4>
                        <span className="font-data text-[11px] text-[#8E8B84] tabular-nums shrink-0">
                          {track.durationSec > 0 ? formatDurationSec(track.durationSec) : 'MP3'}
                        </span>
                      </div>

                      <p className="text-xs font-medium text-[#B8B4AC] truncate mt-0.5">
                        {track.artistName}
                      </p>

                      <p className="text-[11px] text-[#8E8B84] truncate mt-0.5">
                        {track.genre} · ON THE RADAR
                      </p>

                      <p className="text-[11px] font-medium text-[#EA843D] truncate mt-1.5">
                        {track.artistCredit}
                      </p>
                    </div>
                  </div>

                  <div className="pt-3 border-t border-white/10 flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5">
                      {canPlayAudio && (
                        <button
                          type="button"
                          onClick={() => onPlayTrack(track, playableUploads)}
                          className={`inline-flex items-center gap-1.5 min-h-[34px] px-3 py-1.5 rounded-xl text-xs font-semibold cursor-pointer transition-colors ${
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
                          <span>{isPlayingThis ? 'Pause' : 'ANIBEATS Play'}</span>
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => void handlePopTrack(track)}
                        disabled={poppingId === track.id}
                        aria-label={`POP ${track.title} (${count} POPs)`}
                        className={`inline-flex items-center gap-1.5 min-h-[34px] px-3 py-1.5 rounded-xl text-xs font-semibold border cursor-pointer transition-colors ${
                          count > 0
                            ? 'bg-[#EA843D]/15 border-[#EA843D]/50 text-[#EA843D] hover:bg-[#EA843D] hover:text-[#050507]'
                            : 'bg-[#06070A] border-white/10 text-[#B8B4AC] hover:border-[#EA843D]/50 hover:text-[#EA843D]'
                        }`}
                      >
                        {poppingId === track.id ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Flame className="w-3.5 h-3.5 fill-current" />
                        )}
                        <span>POP</span>
                        <span className="font-data text-[11px] tabular-nums">{count}</span>
                      </button>
                    </div>

                    <span className="font-data text-[10px] text-[#8E8B84]">
                      Original Upload
                    </span>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>

      {/* ON THE RADAR POP Feed & Top 10 Ranking */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section
          aria-label="ON THE RADAR What's Popping feed"
          className="rounded-2xl bg-[#0A0C12] border border-white/10 p-5 sm:p-6 flex flex-col gap-4 shadow-[0_18px_46px_-22px_rgba(0,0,0,0.85)]"
        >
          <div className="flex items-center justify-between gap-3 pb-3 border-b border-white/10">
            <div className="flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-[#EA843D]" />
              <h4 className="text-sm sm:text-base font-extrabold text-white">
                What&apos;s Popping · ON THE RADAR
              </h4>
            </div>
            <span className="font-data text-[11px] text-[#8E8B84] tabular-nums">
              {popEvents.length} {popEvents.length === 1 ? 'POP' : 'POPs'}
            </span>
          </div>

          {popEvents.length === 0 ? (
            <div className="rounded-xl bg-[#06070A] border border-white/10 p-6 text-center text-xs text-[#8E8B84]">
              No upload POPs yet. Once an upload is published, hit POP on a song to feature it here.
            </div>
          ) : (
            <div className="space-y-2 max-h-80 overflow-y-auto pr-1">
              {popEvents.slice(0, 25).map((ev) => {
                const track = eventToTrack(ev);
                const playableUploads = uploads.filter((u) => Boolean(u.audioUrl?.trim()));
                const canPlayEvent = Boolean(track.audioUrl?.trim());
                const isCurrent = activeRadarUploadId === ev.uploadId;
                const isPlayingThis = isCurrent && playbackStatus === 'playing';
                return (
                  <div
                    key={ev.id}
                    className={`rounded-xl px-3 py-2.5 border flex items-center justify-between gap-3 transition-colors ${
                      isCurrent
                        ? 'bg-[#EA843D]/12 border-[#EA843D]/70'
                        : 'bg-[#06070A] border-white/10 hover:border-white/25'
                    }`}
                  >
                    <button
                      type="button"
                      disabled={!canPlayEvent}
                      onClick={() => {
                        if (canPlayEvent) onPlayTrack(track, playableUploads);
                      }}
                      className={`flex items-center gap-2.5 min-w-0 flex-1 text-left ${
                        canPlayEvent ? 'cursor-pointer' : 'cursor-default opacity-80'
                      }`}
                    >
                      {canPlayEvent && (
                        <span
                          className={`w-8 h-8 rounded-lg inline-flex items-center justify-center shrink-0 ${
                            isPlayingThis
                              ? 'bg-[#EA843D] text-[#050507]'
                              : 'bg-white/10 text-white'
                          }`}
                        >
                          {isPlayingThis ? (
                            <Pause className="w-3.5 h-3.5 fill-current" />
                          ) : (
                            <Play className="w-3.5 h-3.5 fill-current translate-x-[0.5px]" />
                          )}
                        </span>
                      )}

                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-white truncate">{ev.title}</p>
                        <p className="text-[11px] text-[#9E9B92] truncate">{ev.artistName}</p>
                        <p className="text-[10px] text-[#8E8B84] mt-0.5 flex flex-wrap items-center gap-1.5">
                          <span
                            role="button"
                            tabIndex={0}
                            onClick={(e) => {
                              e.stopPropagation();
                              onInspectUser?.(ev.username);
                            }}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter' || e.key === ' ') {
                                e.preventDefault();
                                e.stopPropagation();
                                onInspectUser?.(ev.username);
                              }
                            }}
                            className={`font-bold hover:underline ${
                              ev.isGoldName ? 'text-amber-300' : 'text-[#EA843D]'
                            }`}
                          >
                            {ev.username}
                          </span>
                          {ev.rankBadge && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="text-[#B8B4AC]">{ev.rankBadge}</span>
                            </>
                          )}
                          {ev.isBoostedInPopping && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="text-[#0EA5FF] font-semibold">Boosted</span>
                            </>
                          )}
                          <span aria-hidden="true">·</span>
                          <Clock className="w-2.5 h-2.5 inline" />
                          <span>{formatPopTimestamp(ev.poppedAt)}</span>
                        </p>
                      </div>
                    </button>

                    <span className="font-data text-[11px] font-bold text-[#EA843D] tabular-nums shrink-0">
                      {popCounts[ev.uploadId] ?? 1} POP
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        <section
          aria-label="ON THE RADAR POP Ranking Top 10"
          className="rounded-2xl bg-[#0A0C12] border border-white/10 p-5 sm:p-6 flex flex-col gap-4 shadow-[0_18px_46px_-22px_rgba(0,0,0,0.85)]"
        >
          <div className="flex items-center justify-between gap-3 pb-3 border-b border-white/10">
            <div className="flex items-center gap-2">
              <Trophy className="w-4 h-4 text-[#EA843D]" />
              <h4 className="text-sm sm:text-base font-extrabold text-white">
                POP Ranking · Top 10
              </h4>
            </div>
            <span className="font-data text-[11px] text-[#8E8B84]">
              Published Songs
            </span>
          </div>

          {top10.length === 0 ? (
            <div className="rounded-xl bg-[#06070A] border border-white/10 p-6 text-center text-xs text-[#8E8B84]">
              Top 10 ranking builds as published ON THE RADAR tracks receive POPs.
            </div>
          ) : (
            <div className="space-y-2 max-h-80 overflow-y-auto pr-1">
              {top10.map((item, idx) => {
                const playableTop10 = top10.filter((u) => Boolean(u.audioUrl?.trim()));
                const canPlayItem = Boolean(item.audioUrl?.trim());
                const isCurrent = activeRadarUploadId === item.id;
                const isPlayingThis = isCurrent && playbackStatus === 'playing';
                return (
                  <div
                    key={item.id}
                    className={`rounded-xl px-3 py-2.5 border flex items-center justify-between gap-3 transition-colors ${
                      isCurrent
                        ? 'bg-[#EA843D]/12 border-[#EA843D]/70'
                        : 'bg-[#06070A] border-white/10 hover:border-white/25'
                    }`}
                  >
                    <button
                      type="button"
                      disabled={!canPlayItem}
                      onClick={() => {
                        if (canPlayItem) onPlayTrack(item, playableTop10);
                      }}
                      className={`flex items-center gap-3 min-w-0 flex-1 text-left ${
                        canPlayItem ? 'cursor-pointer' : 'cursor-default'
                      }`}
                    >
                      <span
                        className={`font-data text-xs font-extrabold w-6 text-center tabular-nums shrink-0 ${
                          idx === 0
                            ? 'text-[#EA843D]'
                            : idx < 3
                              ? 'text-[#0EA5FF]'
                              : 'text-[#8E8B84]'
                        }`}
                      >
                        #{idx + 1}
                      </span>

                      {item.coverUrl && (
                        <img
                          src={item.coverUrl}
                          alt={`${item.title} cover`}
                          className="w-9 h-9 rounded-lg object-cover border border-white/10 shrink-0"
                        />
                      )}

                      <div className="min-w-0">
                        <p className="text-xs font-bold text-white truncate">{item.title}</p>
                        <p className="text-[11px] text-[#9E9B92] truncate">
                          {item.artistName} · {item.genre}
                        </p>
                      </div>
                    </button>

                    <div className="flex items-center gap-2 shrink-0">
                      <span className="inline-flex items-center gap-1 font-data text-[11px] font-bold text-[#EA843D] tabular-nums">
                        <Flame className="w-3 h-3 fill-current" />
                        <span>{item.popCount}</span>
                      </span>
                      {canPlayItem && (
                        <button
                          type="button"
                          onClick={() => onPlayTrack(item, playableTop10)}
                          aria-label={isPlayingThis ? `Pause ${item.title}` : `Play ${item.title}`}
                          className={`w-7 h-7 rounded-full inline-flex items-center justify-center cursor-pointer ${
                            isPlayingThis
                              ? 'bg-[#EA843D] text-[#050507]'
                              : 'bg-white/10 text-white hover:bg-[#EA843D] hover:text-[#050507]'
                          }`}
                        >
                          {isPlayingThis ? (
                            <Pause className="w-3 h-3 fill-current" />
                          ) : (
                            <Play className="w-3 h-3 fill-current translate-x-[0.5px]" />
                          )}
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>
        </div>
      )}

      {/* Upload Your Song Modal */}
      {uploadModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="radar-upload-dialog-title"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm"
          onClick={() => !submittingUpload && setUploadModalOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-2xl bg-[#0A0C12] text-white border border-white/15 shadow-[0_28px_72px_-20px_rgba(0,0,0,0.95)] overflow-hidden"
          >
            <div className="px-5 py-4 border-b border-white/10 flex items-center justify-between gap-3">
              <div>
                <p className="font-data text-[10px] font-bold uppercase tracking-[0.14em] text-[#EA843D]">
                  ON THE RADAR · ANIBEATS Uploads
                </p>
                <h4 id="radar-upload-dialog-title" className="text-xl font-extrabold text-white mt-0.5 tracking-tight">
                  Upload Your Song
                </h4>
              </div>
              <button
                type="button"
                onClick={() => !submittingUpload && setUploadModalOpen(false)}
                aria-label="Close upload form"
                className="w-8 h-8 rounded-lg bg-white/[0.06] hover:bg-white/10 text-[#9E9B92] hover:text-white inline-flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSubmitUpload} className="p-5 space-y-3.5">
              <div>
                <label htmlFor="radar-song-title" className="block text-xs font-semibold text-[#B8B4AC] mb-1">
                  Song Title
                </label>
                <input
                  id="radar-song-title"
                  type="text"
                  required
                  maxLength={120}
                  value={uploadTitle}
                  onChange={(e) => setUploadTitle(e.target.value)}
                  placeholder="Enter your song title"
                  className="w-full px-3 py-2 rounded-xl bg-[#06070A] border border-white/10 text-xs text-white placeholder:text-[#7C7971] focus:outline-none focus:border-[#EA843D]"
                />
              </div>

              <div>
                <label htmlFor="radar-artist-name" className="block text-xs font-semibold text-[#B8B4AC] mb-1">
                  Artist Name
                </label>
                <input
                  id="radar-artist-name"
                  type="text"
                  required
                  maxLength={80}
                  value={uploadArtist}
                  onChange={(e) => setUploadArtist(e.target.value)}
                  placeholder="Your artist name"
                  className="w-full px-3 py-2 rounded-xl bg-[#06070A] border border-white/10 text-xs text-white placeholder:text-[#7C7971] focus:outline-none focus:border-[#EA843D]"
                />
              </div>

              <div>
                <label htmlFor="radar-song-genre" className="block text-xs font-semibold text-[#B8B4AC] mb-1">
                  Genre
                </label>
                <select
                  id="radar-song-genre"
                  value={uploadGenre}
                  onChange={(e) => setUploadGenre(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-[#06070A] border border-white/10 text-xs text-white focus:outline-none focus:border-[#EA843D]"
                >
                  {RADAR_GENRES.map((g) => (
                    <option key={g} value={g} className="bg-[#0A0C12] text-white">
                      {g}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="radar-mp3-file" className="block text-xs font-semibold text-[#B8B4AC] mb-1">
                  MP3 File
                </label>
                <label
                  htmlFor="radar-mp3-file"
                  className="flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl bg-[#06070A] border border-dashed border-white/20 hover:border-[#EA843D] text-xs cursor-pointer transition-colors"
                >
                  <span className="truncate text-[#B8B4AC]">
                    {uploadFile
                      ? `${uploadFile.name} (${formatBytes(uploadFile.size)}${
                          uploadDurationSec > 0 ? ` · ${formatDurationSec(uploadDurationSec)}` : ''
                        })`
                      : 'Choose .mp3 audio file (max 15 MB)'}
                  </span>
                  <Upload className="w-4 h-4 text-[#EA843D] shrink-0" />
                </label>
                <input
                  ref={mp3FileInputRef}
                  id="radar-mp3-file"
                  type="file"
                  accept=".mp3,audio/mpeg"
                  onChange={(e) => void handleSelectMp3File(e)}
                  className="hidden"
                />
              </div>

              <label className="flex items-start gap-2.5 pt-1 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={originalMusicConfirmed}
                  onChange={(e) => setOriginalMusicConfirmed(e.target.checked)}
                  className="mt-0.5 w-4 h-4 rounded accent-[#EA843D] cursor-pointer shrink-0"
                />
                <span className="text-xs text-[#D4D1C8] leading-snug">
                  This is my original music
                </span>
              </label>

              {uploadError && (
                <p className="text-xs text-rose-400 leading-snug">{uploadError}</p>
              )}

              <div className="pt-2 flex items-center justify-end gap-2">
                <button
                  type="button"
                  disabled={submittingUpload}
                  onClick={() => setUploadModalOpen(false)}
                  className="px-3.5 py-2 rounded-xl bg-[#06070A] hover:bg-white/10 border border-white/10 text-xs font-semibold text-[#B8B4AC] hover:text-white cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={
                    submittingUpload ||
                    !uploadTitle.trim() ||
                    !uploadArtist.trim() ||
                    !uploadFile ||
                    !originalMusicConfirmed
                  }
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#EA843D] hover:bg-[#F39652] text-[#050507] text-xs font-semibold cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
                >
                  {submittingUpload ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Upload className="w-3.5 h-3.5" />
                  )}
                  <span>{submittingUpload ? 'Uploading...' : 'Submit for Approval'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
