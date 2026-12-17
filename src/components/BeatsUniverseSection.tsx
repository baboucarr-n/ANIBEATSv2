import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  Activity,
  ArrowLeft,
  ArrowRight,
  Award,
  BookOpen,
  Camera,
  ChevronLeft,
  ChevronRight,
  Disc,
  Disc3,
  ExternalLink,
  Film,
  Flame,
  Heart,
  Home,
  Library,
  ListMusic,
  Loader2,
  Lock,
  LogOut,
  Menu,
  Mic,
  Music,
  Pause,
  Play,
  Radio,
  Search,
  Sparkles,
  Trophy,
  Upload,
  User,
  WifiOff,
  X,
} from 'lucide-react';
import {
  BEATS_ROOMS,
  CLASSIC_RNB_CRATES,
  DAILY_DROP_TRACK,
  ELSEWHERE_ARTISTS,
  MODERN_RNB_ARTISTS,
  ON_THE_RADAR_EMERGING_VOICES,
  OTHER_ROOMS_CONTENT,
  type BeatsRoomKey,
  type ModernRnbPlaylist,
  type OriginalStandardRoomKey,
} from '../data/beatsRoomsData';
import type { SonicTrackItem, TrackPlayMode } from '../types/sonicOrb';
import { buildBeatsSonicQueue } from '../utils/beatsQueueBuilder';
import { parseSpotifyUrl } from '../utils/spotify';
import {
  BeatsSonicPlayer,
  type BeatsPlayerSnapshot,
  type BeatsSonicPlayerHandle,
} from './player/BeatsSonicPlayer';
import { BeatsBottomPlayerBar } from './player/BeatsBottomPlayerBar';
import { FreeLibrarySubsection } from './FreeLibrarySubsection';
import { ModernRnbSubsection } from './ModernRnbSubsection';
import {
  ElsewhereRoomSubsection,
  type CuratedTrackPopInput,
} from './ElsewhereRoomSubsection';
import { OnTheRadarUploadsSubsection } from './OnTheRadarUploadsSubsection';
import { BeatsLeaderboardSection } from './BeatsLeaderboardSection';
import { BeatsUserProfileModal } from './BeatsUserProfileModal';
import { BeatsLegendCertificateModal } from './BeatsLegendCertificateModal';
import { BeatsStudyMode } from './BeatsStudyMode';
import { WatchOnYouTubeRoomTab } from './WatchOnYouTubeRoomTab';
import {
  BeatsVaultCategoryView,
  BeatsVaultHomeView,
  BeatsVaultPlaylistView,
  VaultCollageCover,
} from './BeatsVaultSection';
import {
  BeatsNewReleasesHugeListSection,
  BeatsSearchResultsPage,
} from './BeatsSearchAndNewMusic';
import { BeatsVibeLabSection } from './BeatsVibeLabSection';
import { AddToPlaylistButton } from './library/AddToPlaylistButton';
import { LikedSongsSection } from './library/LikedSongsSection';
import { MyPlaylistsSection } from './library/MyPlaylistsSection';
import { PopsFeedSection } from './library/PopsFeedSection';
import { useAnibeatsAuth } from '../context/AnibeatsAuthContext';
import { useAnibeatsLibrary } from '../context/AnibeatsLibraryContext';
import { AvatarPickerModal } from './auth/AvatarPickerModal';
import { UserAvatar } from './auth/UserAvatar';
import { formatUserHandle, normalizeSongKey, toSafeAvatarUrl, toSafeHttpUrl } from '../services/anibeatsBackendApi';
import type { PopDto, SongMetadataInput } from '../types/anibeatsBackend';
import {
  DEFAULT_VIBE_LEARNED_WEIGHTS,
  NIGHT_DRIVE_VIBE_SLIDERS,
  STUDY_MODE_VIBE_SLIDERS,
  type SavedVibePreset,
  type VibeBackgroundPresetId,
  type VibeLabRules,
  type VibeLabUserProfile,
  type VibeMixSong,
  type VibeSliders,
  type VibeStyleBucketKey,
} from '../types/vibeLab';
import {
  applyLocalLearningSignal,
  createSharedVibeLink,
  extractSharedVibeCodeFromLocation,
  fetchSharedVibeByCode,
  fetchVibeMixApi,
  fetchVibeProfileRemote,
  loadLocalVibeProfile,
  saveLocalVibeProfile,
  saveVibeProfileRemote,
  sendVibeLearnSignalRemote,
} from '../utils/vibeLabStorage';
import { YOUTUBE_ROOMS_CATALOG } from '../data/youtubeRoomsCatalog';
import { BeatsHeroGlobe3D } from './three/BeatsHeroGlobe3D';
import type {
  BeatsLeaderboardResponse,
  BeatsUserRewardProfile,
} from '../types/beatsRewards';
import type {
  ListenBrainzInsightsPayload,
  LiveBeatsSong,
  LivePaginatedSongsResponse,
  LiveSearchResponse,
  LiveTrendingPageResponse,
  NewReleasesPageResponse,
  PopBatchItem,
} from '../types/beatsLive';
import type {
  VaultCategorySummary,
  VaultHomeResponse,
  VaultPlatform,
  VaultPlaylistDetailResponse,
  VaultPlaylistSummary,
} from '../types/beatsVault';
import {
  PODCAST_CATEGORIES,
  type PodcastCategoryInfo,
  type PodcastCategoryKey,
  type PodcastClipItem,
  type PodcastContinueItem,
  type PodcastEpisodeItem,
  type PodcastHomePayload,
  type PodcastShowSummary,
} from '../types/beatsPodcasts';
import {
  BeatsPodcastCategoryView,
  BeatsPodcastDetailView,
  BeatsPodcastsHomeView,
} from './BeatsPodcastsSection';
import {
  downloadEpisodeForOffline,
  fetchPodcastClipById,
  fetchPodcastUserSync,
  getCachedPodcastCategory,
  getCachedPodcastEpisodes,
  getCachedPodcastHome,
  getCachedPodcastSearch,
  getLocalContinueListening,
  getLocalFollowedPodcasts,
  getPodcastAutoDownloadEnabled,
  isEpisodeOffline,
  isPodcastFollowed,
  mergePodcastUserSyncPayload,
  removeLocalEpisodeProgress,
  setCachedPodcastCategory,
  setCachedPodcastEpisodes,
  setCachedPodcastHome,
  setCachedPodcastSearch,
  setLocalFollowedPodcasts,
  syncPodcastFollowRemote,
} from '../utils/podcastStorage';
import type {
  AudiobookBookmark,
  AudiobookCategoryKey,
  AudiobookDetail,
  AudiobookHomeResponse,
  AudiobookProgressItem,
  AudiobookSpeed,
  AudiobookSummary,
  AudiobookUserSyncPayload,
  BestsellerBook,
  WantToReadItem,
} from '../types/audiobooks';
import {
  BeatsAudiobookCategoryView,
  BeatsAudiobookDetailView,
  BeatsAudiobooksHomeView,
} from './BeatsAudiobooksSection';
import { BeatsBestsellerDetailView } from './BeatsBestsellerViews';
import {
  fetchAudiobookCategoryApi,
  fetchAudiobookDetailApi,
  fetchAudiobookHomeApi,
  fetchAudiobookSyncRemote,
  fetchBestsellerDetailApi,
  getCachedAudiobookCategory,
  getCachedAudiobookDetail,
  getCachedAudiobookHome,
  getContinueListeningBooks,
  getSavedBookSpeed,
  getWantToReadList,
  loadLocalAudiobookSync,
  loadSavedAudiobookLanguage,
  removeLocalAudiobookBookmark,
  removeLocalAudiobookContinue,
  saveAudiobookSyncRemote,
  saveLocalAudiobookSync,
  searchAudiobooksApi,
  setLocalAudiobookLanguage,
  toggleLocalSummaryIdeaRead,
  toggleLocalWantToRead,
  upsertLocalAudiobookBookmark,
  upsertLocalAudiobookProgress,
} from '../utils/audiobookStorage';
import {
  BEATS_USERNAME_STORAGE_KEY,
  formatUtcDayKey,
  getBeatsRankInfo,
  getNextUtcMidnightIso,
  sanitizeBeatsUsername,
} from '../utils/beatsRanks';
import { findClientCatalogYoutubeId } from '../utils/beatsCatalogLookup';
import {
  getCachedGlobalSearch,
  getCachedLiveRoom,
  getCachedLiveTrending,
  getCachedNewReleases,
  getSavedAudioQuality,
  setCachedGlobalSearch,
  setCachedLiveRoom,
  setCachedLiveTrending,
  setCachedNewReleases,
  toThumbnailCoverUrl,
} from '../utils/beatsClientCache';
import {
  VAULT_APPLE_CATEGORIES,
  VAULT_SPOTIFY_CATEGORIES,
  getLocalVaultPlaylistDetail,
} from '../data/vaultData';
import {
  getLocalTrendingFallbackSongs,
  getNewReleasesInBrowser,
  getRoomSongsInBrowser,
  getSongPlaybackBadge,
  getTrendingSongsInBrowser,
  searchMusicInBrowser,
} from '../utils/browserMusicApi';
import {
  fetchPodcastCategoryInBrowser,
  fetchPodcastEpisodesInBrowser,
  fetchPodcastHomeInBrowser,
  searchPodcastsInBrowser,
} from '../utils/browserPodcastsApi';
import { formatWeeklyListens, getArtistWeeklyStats } from '../utils/listenBrainzHelpers';
import { useOnlineStatus } from '../utils/offlineMusicEngine';
import { BeatsOfflineDownloadsRow } from './BeatsOfflineDownloadsRow';
import { OfflineDownloadButton } from './OfflineDownloadButton';
import beatsRoomRapImg from '../assets/images/beats_room_rap_1795805170501.jpg';
import beatsRoomRnbImg from '../assets/images/modern_rnb_hero_studio_1795517065659.jpg';
import beatsRoomAfricanImg from '../assets/images/beats_room_african_1795805169725.jpg';
import beatsRoomPianoImg from '../assets/images/beats_room_piano_1795805169405.jpg';
import beatsRoomLofiImg from '../assets/images/modern_rnb_vinyl_mood_1795517065907.jpg';
import beatsRoomStudyImg from '../assets/images/beats_room_study_1795805170035.jpg';
import beatsRoomElsewhereImg from '../assets/images/beats_room_elsewhere_1795805170218.jpg';
import beatsRoomRadarImg from '../assets/images/beats_room_radar_1795805170659.jpg';
import dailyDropCoverImg from '../assets/images/daily_drop_rnb_cover_1795805405527.jpg';

const FAVORITE_TRACKS_STORAGE_KEY = 'anibeats_favorite_tracks_v1';

const BEATS_TOP_PATTERN_TILES = [
  '/assets/aistudio/image_a450befa.png',
  '/assets/aistudio/image_9b91b926.png',
  '/assets/aistudio/image_742341cc.png',
  '/assets/aistudio/Afrucan-design-patttern_a5bacfb5.jfif',
  '/assets/aistudio/Beautiful-ad-pattern_47c27c29.jfif',
  '/assets/aistudio/AD-pattern_e6824c29.jfif',
  '/assets/aistudio/image_7b768cce.png',
];

type CenterView =
  | 'lobby'
  | 'vibe'
  | 'room'
  | 'popping'
  | 'leaderboard'
  | 'search'
  | 'vault-home'
  | 'vault-category'
  | 'vault-playlist'
  | 'podcasts-home'
  | 'podcasts-category'
  | 'podcast-detail'
  | 'audiobooks-home'
  | 'audiobooks-category'
  | 'audiobook-detail'
  | 'bestseller-detail'
  | 'vibe-lab'
  | 'liked'
  | 'playlists';
type RoomTabKey = 'shelves' | 'voices' | 'playlists' | 'free-library' | 'youtube';
type RnbShelfFilter = 'separated' | 'modern' | 'classic';
type VibeKey = 'All' | 'Chill' | 'Hype' | 'Soul' | 'Night Drive' | 'Golden Hour';
type ActiveVibeKey = Exclude<VibeKey, 'All'>;

interface VibeConfig {
  key: ActiveVibeKey;
  heroTitle: string;
  heroSubtitle: string;
  rooms: BeatsRoomKey[];
  tintBg: string;
  orbGlow: string;
  pillDot: string;
  badgeText: string;
}

const VIBE_CONFIGS: Record<ActiveVibeKey, VibeConfig> = {
  Chill: {
    key: 'Chill',
    heroTitle: 'Chill — Warm keys, rainy focus & soft tape',
    heroSubtitle:
      'Lo-Fi vinyl haze, quiet study sessions, and intimate felt piano for unhurried listening.',
    rooms: ['lofi', 'study-music', 'classical-piano'],
    tintBg:
      'radial-gradient(circle at 82% 18%, rgba(56, 189, 248, 0.16), rgba(14, 165, 233, 0.05) 45%, transparent 72%)',
    orbGlow: 'rgba(56, 189, 248, 0.16)',
    pillDot: '#38BDF8',
    badgeText: 'Soft Blue · Lo-Fi + Study + Classical',
  },
  Hype: {
    key: 'Hype',
    heroTitle: 'Hype — Heavy drums, bold bars & live bounce',
    heroSubtitle:
      'Punchy Hip-Hop lyricism, high-energy Afrobeats, Amapiano log drums, and festival rhythm.',
    rooms: ['rap', 'african-music', 'on-the-radar'],
    tintBg:
      'radial-gradient(circle at 82% 18%, rgba(239, 68, 68, 0.17), rgba(234, 88, 12, 0.07) 48%, transparent 74%)',
    orbGlow: 'rgba(249, 115, 22, 0.18)',
    pillDot: '#F97316',
    badgeText: 'Warm Orange-Red · Rap + African Bounce',
  },
  Soul: {
    key: 'Soul',
    heroTitle: 'Soul — Silk harmonies & timeless slow jams',
    heroSubtitle:
      'Separated Modern R&B voices, 90s heritage slow jams, and expressive acoustic piano.',
    rooms: ['rnb', 'classical-piano'],
    tintBg:
      'radial-gradient(circle at 82% 18%, rgba(217, 155, 38, 0.19), rgba(245, 176, 65, 0.06) 46%, transparent 72%)',
    orbGlow: 'rgba(245, 176, 65, 0.18)',
    pillDot: '#F5B041',
    badgeText: 'Deep Gold · Modern & Classic R&B + Piano',
  },
  'Night Drive': {
    key: 'Night Drive',
    heroTitle: 'Night Drive — Slow lights, soft R&B',
    heroSubtitle:
      'Late-night R&B haze, dusty Lo-Fi loops, and moody global dispatches built for midnight streets.',
    rooms: ['rnb', 'lofi', 'elsewhere'],
    tintBg:
      'radial-gradient(circle at 82% 18%, rgba(37, 99, 235, 0.2), rgba(30, 58, 138, 0.08) 48%, transparent 74%)',
    orbGlow: 'rgba(59, 130, 246, 0.18)',
    pillDot: '#60A5FA',
    badgeText: 'Midnight Blue · Soft R&B + Lo-Fi + Midnight Cuts',
  },
  'Golden Hour': {
    key: 'Golden Hour',
    heroTitle: 'Golden Hour — Sunset grooves & warm horns',
    heroSubtitle:
      'Sunlit Afrobeats, velvety R&B harmonies, and warm global rhythms made for late-afternoon light.',
    rooms: ['african-music', 'rnb', 'elsewhere'],
    tintBg:
      'radial-gradient(circle at 82% 18%, rgba(245, 158, 11, 0.2), rgba(234, 132, 61, 0.07) 48%, transparent 74%)',
    orbGlow: 'rgba(245, 158, 11, 0.18)',
    pillDot: '#FBBF24',
    badgeText: 'Warm Amber · African + R&B + Global Warmth',
  },
};

const VIBE_ORDER: ActiveVibeKey[] = [
  'Chill',
  'Hype',
  'Soul',
  'Night Drive',
  'Golden Hour',
];

const ROOM_COVER_MAP: Record<BeatsRoomKey, string> = {
  rap: beatsRoomRapImg,
  rnb: beatsRoomRnbImg,
  'african-music': beatsRoomAfricanImg,
  'classical-piano': beatsRoomPianoImg,
  lofi: beatsRoomLofiImg,
  'study-music': beatsRoomStudyImg,
  elsewhere: beatsRoomElsewhereImg,
  'on-the-radar': beatsRoomRadarImg,
};

function getTrackVibe(track?: SonicTrackItem): ActiveVibeKey {
  if (!track) return 'Soul';
  const rk = toBeatsRoomKey(track.roomKey);
  const text = `${track.title} ${track.collection} ${track.artist}`.toLowerCase();
  if (rk === 'rap' || text.includes('hype') || text.includes('bounce') || text.includes('energy')) {
    return 'Hype';
  }
  if (rk === 'lofi' || rk === 'study-music' || text.includes('chill') || text.includes('study') || text.includes('rain')) {
    if (text.includes('night') || text.includes('midnight') || text.includes('dark') || text.includes('after hours')) {
      return 'Night Drive';
    }
    return 'Chill';
  }
  if (rk === 'african-music' || text.includes('sunset') || text.includes('golden') || text.includes('sun')) {
    return 'Golden Hour';
  }
  if (rk === 'elsewhere' || text.includes('night') || text.includes('snooze') || text.includes('midnight') || text.includes('drive')) {
    return 'Night Drive';
  }
  if (rk === 'classical-piano' && !text.includes('soul')) {
    return 'Chill';
  }
  return 'Soul';
}

function CoverEqualizerBars({
  playing,
  frozen = false,
}: {
  playing: boolean;
  frozen?: boolean;
}) {
  if (!playing && !frozen) return null;
  return (
    <span
      aria-hidden="true"
      className="inline-flex items-end gap-[2px] px-1.5 py-1 rounded bg-black/75 border border-[#EA843D]/45"
    >
      {[
        { dur: '0.58s', delay: '0s' },
        { dur: '0.44s', delay: '0.14s' },
        { dur: '0.64s', delay: '0.06s' },
      ].map((bar, idx) => (
        <span
          key={idx}
          className={`w-[2.5px] rounded-full ${
            playing
              ? 'h-3 bg-[#EA843D] anibeats-eq-bar'
              : 'h-[3px] bg-[#EA843D]/70'
          }`}
          style={
            playing
              ? { animationDuration: bar.dur, animationDelay: bar.delay }
              : undefined
          }
        />
      ))}
    </span>
  );
}

interface HeroMusicCard {
  id: string;
  number: string;
  title: string;
  tagline: string;
  image: string;
  imageAlt: string;
  roomKey: BeatsRoomKey;
  sonicTrackId?: string;
}

interface BeatsRoomPopEvent {
  id: string;
  trackKey: string;
  roomKey: string;
  roomTitle: string;
  title: string;
  artist: string;
  note?: string;
  spotifyUrl?: string;
  youtubeVideoId?: string;
  mp3Url?: string;
  coverImage?: string;
  username: string;
  poppedAt: string;
}

const HERO_MUSIC_CARDS: HeroMusicCard[] = [
  {
    id: 'rap',
    number: '01',
    title: 'Rap',
    tagline: 'Bars & heavy percussion',
    image: beatsRoomRapImg,
    imageAlt: 'Hip-hop MC with headphones performing under an urban concrete overpass',
    roomKey: 'rap',
    sonicTrackId: 'rap-from-the-back',
  },
  {
    id: 'rnb',
    number: '02',
    title: 'R&B',
    tagline: 'Modern & classic crates',
    image: beatsRoomRnbImg,
    imageAlt: 'Warm analog R&B vocal booth with studio condenser microphone',
    roomKey: 'rnb',
    sonicTrackId: DAILY_DROP_TRACK.id,
  },
  {
    id: 'african-music',
    number: '03',
    title: 'African Music',
    tagline: 'Afrobeats & Amapiano',
    image: beatsRoomAfricanImg,
    imageAlt: 'Hand-carved West African djembe drums and kora in warm studio light',
    roomKey: 'african-music',
    sonicTrackId: 'african-fresh',
  },
  {
    id: 'classical-piano',
    number: '04',
    title: 'Classical & Piano',
    tagline: 'Felt keys & strings',
    image: beatsRoomPianoImg,
    imageAlt: 'Concert grand piano bathed in warm golden stage spotlights',
    roomKey: 'classical-piano',
    sonicTrackId: 'piano-light-in-silence',
  },
  {
    id: 'lofi',
    number: '05',
    title: 'Lo-Fi',
    tagline: 'Tape warmth & chill',
    image: beatsRoomLofiImg,
    imageAlt: 'Close-up spinning vinyl record under warm amber glow',
    roomKey: 'lofi',
    sonicTrackId: 'lofi-fan-season',
  },
  {
    id: 'study-music',
    number: '06',
    title: 'Study Music',
    tagline: 'Deep focus & Study mode',
    image: beatsRoomStudyImg,
    imageAlt: 'Rainy evening desk setup with headphones, turntable, lamp, and notebook',
    roomKey: 'study-music',
    sonicTrackId: 'study-weightless',
  },
  {
    id: 'elsewhere',
    number: '07',
    title: 'ELSEWHERE',
    tagline: '15 global artists',
    image: beatsRoomElsewhereImg,
    imageAlt: 'Solo traveler standing on a mountain ridge overlooking sunlit valleys',
    roomKey: 'elsewhere',
    sonicTrackId: ELSEWHERE_ARTISTS[0]?.track.id,
  },
  {
    id: 'on-the-radar',
    number: '08',
    title: 'ON THE RADAR',
    tagline: 'Emerging & Uploads',
    image: beatsRoomRadarImg,
    imageAlt: 'Intimate live band performing under amber and cobalt club spotlights',
    roomKey: 'on-the-radar',
    sonicTrackId: ON_THE_RADAR_EMERGING_VOICES[0]?.track.id,
  },
];

function formatDurationMs(durationMs: number): string {
  const totalSec = Math.max(0, Math.floor(durationMs / 1000));
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return `${mins}:${String(secs).padStart(2, '0')}`;
}

function formatPopTime(isoString: string): string {
  const ts = Date.parse(isoString);
  if (!Number.isFinite(ts)) return 'Just now';
  const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diffSec < 45) return 'Just now';
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`;
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h ago`;
  return new Date(ts).toLocaleDateString([], { month: 'short', day: 'numeric' });
}

function formatUpdatedAgo(isoString: string | null): string {
  if (!isoString) return 'Updated just now';
  const ts = Date.parse(isoString);
  if (!Number.isFinite(ts)) return 'Updated just now';
  const diffMin = Math.max(0, Math.floor((Date.now() - ts) / 60000));
  if (diffMin < 1) return 'Updated just now';
  if (diffMin < 60) return `Updated ${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `Updated ${diffHr}h ago`;
  const diffDays = Math.floor(diffHr / 24);
  return `Updated ${diffDays}d ago`;
}

function isValidYtId(raw?: string | null): raw is string {
  return typeof raw === 'string' && /^[A-Za-z0-9_-]{11}$/.test(raw.trim());
}

function isLiveSongPlayable(song: LiveBeatsSong, failedYtSet?: Set<string>): boolean {
  if (song.audio_url?.trim()) return true;
  const yt =
    song.youtube_id ||
    (!song.isFreeLibraryPocket ? findClientCatalogYoutubeId(song.title, song.artist) : undefined);
  if (
    !song.isFreeLibraryPocket &&
    isValidYtId(yt) &&
    !failedYtSet?.has(yt.trim())
  ) {
    return true;
  }
  if (song.preview_url?.trim()) return true;
  return false;
}

function getLiveSongLengthKind(
  song: LiveBeatsSong,
  failedYtSet?: Set<string>
): 'full' | 'preview' | 'external' {
  if (getSongPlaybackBadge(song, failedYtSet) === 'FULL') {
    return 'full';
  }
  if (song.preview_url?.trim()) return 'preview';
  return 'external';
}

function toBeatsRoomKey(roomKey?: string): BeatsRoomKey {
  const matched = BEATS_ROOMS.find((r) => r.key === roomKey);
  return matched ? matched.key : 'rnb';
}

export function BeatsUniverseSection() {
  const auth = useAnibeatsAuth();
  const library = useAnibeatsLibrary();
  const [centerView, setCenterView] = useState<CenterView>('lobby');
  const [activeRoom, setActiveRoom] = useState<BeatsRoomKey>('rnb');
  const [roomTab, setRoomTab] = useState<RoomTabKey>('shelves');
  const [selectedVibe, setSelectedVibe] = useState<VibeKey>('All');
  const [rnbShelf, setRnbShelf] = useState<RnbShelfFilter>('separated');

  const [radarUploadRequestKey, setRadarUploadRequestKey] = useState(0);
  const [radarAdminRequestKey, setRadarAdminRequestKey] = useState(0);

  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [mobileLiveOpen, setMobileLiveOpen] = useState(false);
  const [sonicOrbModalOpen, setSonicOrbModalOpen] = useState(false);
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);
  const [avatarPickerOpen, setAvatarPickerOpen] = useState(false);
  const avatarFileInputRef = useRef<HTMLInputElement | null>(null);
  const [queueDrawerOpen, setQueueDrawerOpen] = useState(false);
  const [lyricsOpen, setLyricsOpen] = useState(false);
  const [podcastPanelOpen, setPodcastPanelOpen] = useState(false);
  const [audiobookPanelOpen, setAudiobookPanelOpen] = useState(false);

  // Audiobooks Hub, Languages, Categories, Search, Detail, Bookmarks & Progress Sync state
  const [activeAudiobookLanguage, setActiveAudiobookLanguage] = useState<string>(() =>
    loadSavedAudiobookLanguage()
  );
  const [audiobookHome, setAudiobookHome] = useState<AudiobookHomeResponse | null>(() =>
    getCachedAudiobookHome(loadSavedAudiobookLanguage())
  );
  const [audiobookHomeLoading, setAudiobookHomeLoading] = useState(false);
  const [audiobookSync, setAudiobookSync] = useState<AudiobookUserSyncPayload>(() =>
    loadLocalAudiobookSync('guest')
  );
  const [audiobookSearchQuery, setAudiobookSearchQuery] = useState('');
  const [audiobookSearchResults, setAudiobookSearchResults] = useState<AudiobookSummary[]>([]);
  const [audiobookSearchBestsellers, setAudiobookSearchBestsellers] = useState<BestsellerBook[]>(
    []
  );
  const [audiobookSearchLoading, setAudiobookSearchLoading] = useState(false);
  const [audiobookSearchPage, setAudiobookSearchPage] = useState(1);
  const [audiobookSearchHasMore, setAudiobookSearchHasMore] = useState(false);
  const [audiobookSearchLoadingMore, setAudiobookSearchLoadingMore] = useState(false);
  const [activeAudiobookCategoryKey, setActiveAudiobookCategoryKey] =
    useState<AudiobookCategoryKey>('classics');
  const [audiobookCategoryBooks, setAudiobookCategoryBooks] = useState<AudiobookSummary[]>([]);
  const [audiobookCategoryLoading, setAudiobookCategoryLoading] = useState(false);
  const [audiobookCategoryPage, setAudiobookCategoryPage] = useState(1);
  const [audiobookCategoryHasMore, setAudiobookCategoryHasMore] = useState(false);
  const [audiobookCategoryLoadingMore, setAudiobookCategoryLoadingMore] = useState(false);
  const [activeAudiobookSummary, setActiveAudiobookSummary] = useState<AudiobookSummary | null>(
    null
  );
  const [activeAudiobookDetail, setActiveAudiobookDetail] = useState<AudiobookDetail | null>(null);
  const [audiobookDetailLoading, setAudiobookDetailLoading] = useState(false);
  const [audiobookDetailBackTarget, setAudiobookDetailBackTarget] = useState<
    'audiobooks-home' | 'audiobooks-category'
  >('audiobooks-home');
  const [activeBestseller, setActiveBestseller] = useState<BestsellerBook | null>(null);
  const [bestsellerFocusSummary, setBestsellerFocusSummary] = useState(false);
  const [bestsellerPdLoading, setBestsellerPdLoading] = useState(false);
  const audiobookSyncTimerRef = useRef<number | null>(null);

  // Podcasts Hub, Categories, Show Details, Follow & Continue Listening state
  const [podcastHome, setPodcastHome] = useState<PodcastHomePayload | null>(() =>
    getCachedPodcastHome()
  );
  const [podcastHomeLoading, setPodcastHomeLoading] = useState(false);
  const [podcastFollowed, setPodcastFollowed] = useState<PodcastShowSummary[]>(() =>
    getLocalFollowedPodcasts()
  );
  const [podcastContinueList, setPodcastContinueList] = useState<PodcastContinueItem[]>(
    () => getLocalContinueListening()
  );
  const [podcastSearchQuery, setPodcastSearchQuery] = useState('');
  const [podcastSearchResults, setPodcastSearchResults] = useState<PodcastShowSummary[]>([]);
  const [podcastSearchLoading, setPodcastSearchLoading] = useState(false);
  const [podcastSearchPage, setPodcastSearchPage] = useState(1);
  const [podcastSearchHasMore, setPodcastSearchHasMore] = useState(false);
  const [podcastSearchLoadingMore, setPodcastSearchLoadingMore] = useState(false);
  const [activePodcastCategoryKey, setActivePodcastCategoryKey] =
    useState<PodcastCategoryKey>('music');
  const [podcastCategoryShows, setPodcastCategoryShows] = useState<PodcastShowSummary[]>(
    []
  );
  const [podcastCategoryLoading, setPodcastCategoryLoading] = useState(false);
  const [podcastCategoryPage, setPodcastCategoryPage] = useState(1);
  const [podcastCategoryHasMore, setPodcastCategoryHasMore] = useState(false);
  const [podcastCategoryLoadingMore, setPodcastCategoryLoadingMore] = useState(false);
  const [activePodcastShow, setActivePodcastShow] = useState<PodcastShowSummary | null>(
    null
  );
  const [podcastEpisodes, setPodcastEpisodes] = useState<PodcastEpisodeItem[]>([]);
  const [podcastEpisodesTotal, setPodcastEpisodesTotal] = useState(0);
  const [podcastEpisodesLoading, setPodcastEpisodesLoading] = useState(false);
  const [podcastEpisodesPage, setPodcastEpisodesPage] = useState(1);
  const [podcastEpisodesHasMore, setPodcastEpisodesHasMore] = useState(false);
  const [podcastEpisodesLoadingMore, setPodcastEpisodesLoadingMore] = useState(false);
  const [podcastDetailBackTarget, setPodcastDetailBackTarget] = useState<
    'podcasts-home' | 'podcasts-category'
  >('podcasts-home');
  const [sharedPodcastClip, setSharedPodcastClip] = useState<PodcastClipItem | null>(null);

  const [searchQuery, setSearchQuery] = useState('');
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchFilter, setSearchFilter] = useState<'all' | 'artists' | 'playlists'>('all');
  const [searchPage, setSearchPage] = useState(1);
  const [liveSearchData, setLiveSearchData] = useState<LiveSearchResponse | null>(null);
  const [liveSearchLoading, setLiveSearchLoading] = useState(false);
  const [submittedSearchQuery, setSubmittedSearchQuery] = useState('');
  const [searchResultsTab, setSearchResultsTab] = useState<'songs' | 'new-releases'>('songs');
  const [searchResultsSongs, setSearchResultsSongs] = useState<LiveBeatsSong[]>([]);
  const [searchResultsPage, setSearchResultsPage] = useState(1);
  const [searchResultsTotal, setSearchResultsTotal] = useState(0);
  const [searchResultsHasMore, setSearchResultsHasMore] = useState(false);
  const [searchResultsLoading, setSearchResultsLoading] = useState(false);
  const [searchResultsLoadingMore, setSearchResultsLoadingMore] = useState(false);

  const [newReleasesSongs, setNewReleasesSongs] = useState<LiveBeatsSong[]>(
    () => getCachedNewReleases(1)?.songs ?? []
  );
  const [newReleasesPage, setNewReleasesPage] = useState(1);
  const [newReleasesTotal, setNewReleasesTotal] = useState(
    () => getCachedNewReleases(1)?.total ?? 0
  );
  const [newReleasesHasMore, setNewReleasesHasMore] = useState(
    () => getCachedNewReleases(1)?.hasMore ?? true
  );
  const [newReleasesLoading, setNewReleasesLoading] = useState(
    () => !(getCachedNewReleases(1)?.songs?.length)
  );
  const [newReleasesLoadingMore, setNewReleasesLoadingMore] = useState(false);
  const [requestedArtistId, setRequestedArtistId] = useState<string | null>(null);
  const [studyModeOpen, setStudyModeOpen] = useState(false);

  // Live Trending & Room Feeds (20/page, hydrated synchronously from 24h browser cache or local fallback)
  const [trendingSongs, setTrendingSongs] = useState<LiveBeatsSong[]>(
    () => getCachedLiveTrending(1)?.songs ?? getLocalTrendingFallbackSongs(20)
  );
  const [trendingPage, setTrendingPage] = useState(1);
  const [trendingTotalPages, setTrendingTotalPages] = useState(
    () => Math.max(1, getCachedLiveTrending(1)?.totalPages || 2)
  );
  const [trendingTotal, setTrendingTotal] = useState(
    () => getCachedLiveTrending(1)?.total || 40
  );
  const [trendingUpdatedAt, setTrendingUpdatedAt] = useState<string | null>(
    () => getCachedLiveTrending(1)?.updatedAt || new Date().toISOString()
  );
  const [trendingLoading, setTrendingLoading] = useState(false);
  const [roomCoversByRoom, setRoomCoversByRoom] = useState<
    Partial<Record<BeatsRoomKey, string[]>>
  >(() => getCachedLiveTrending(1)?.roomCoversByRoom ?? {});

  const [roomLiveSongs, setRoomLiveSongs] = useState<LiveBeatsSong[]>([]);
  const [roomLivePage, setRoomLivePage] = useState(1);
  const [roomLiveTotalPages, setRoomLiveTotalPages] = useState(1);
  const [roomLiveTotal, setRoomLiveTotal] = useState(0);
  const [roomLiveLoading, setRoomLiveLoading] = useState(false);
  const [listenBrainzInsights, setListenBrainzInsights] =
    useState<ListenBrainzInsightsPayload | null>(null);

  // THE VAULT (3-level hierarchy: hydrated synchronously from bundled vaultData.ts)
  const [vaultPlatform, setVaultPlatform] = useState<VaultPlatform>('spotify');
  const [vaultSpotifyCategories, setVaultSpotifyCategories] = useState<VaultCategorySummary[]>(
    () => VAULT_SPOTIFY_CATEGORIES
  );
  const [vaultAppleCategories, setVaultAppleCategories] = useState<VaultCategorySummary[]>(
    () => VAULT_APPLE_CATEGORIES
  );
  const [vaultLoading, setVaultLoading] = useState(false);
  const [activeVaultCategoryId, setActiveVaultCategoryId] = useState<string | null>(null);
  const [activeVaultPlaylistSummary, setActiveVaultPlaylistSummary] =
    useState<VaultPlaylistSummary | null>(null);
  const [vaultPlaylistTracksById, setVaultPlaylistTracksById] = useState<
    Record<string, LiveBeatsSong[]>
  >({});
  const [vaultPlaylistLoadingId, setVaultPlaylistLoadingId] = useState<string | null>(null);

  // Curated Room POP feed, counts, per-user POP set & toast (backed by ANIBEATS backend when signed in)
  const [roomPopEvents, setRoomPopEvents] = useState<BeatsRoomPopEvent[]>([]);
  const [roomPopCounts, setRoomPopCounts] = useState<Record<string, number>>({});
  const [poppingTrackKey, setPoppingTrackKey] = useState<string | null>(null);
  const [userPoppedKeys, setUserPoppedKeys] = useState<Set<string>>(() => new Set<string>());
  const [popToast, setPopToast] = useState<{
    id: number;
    message: string;
    kind: 'pop' | 'unpop';
  } | null>(null);
  const popToastTimerRef = useRef<number | null>(null);
  const popQueueRef = useRef<PopBatchItem[]>([]);
  const popFlushTimerRef = useRef<number | null>(null);

  const sonicQueue = useMemo(() => buildBeatsSonicQueue(), []);
  const [activeTrackId, setActiveTrackId] = useState<string>('');
  const sonicPlayerRef = useRef<BeatsSonicPlayerHandle | null>(null);
  const spotifyEmbedHostRef = useRef<HTMLDivElement | null>(null);
  const youtubeAudioHostRef = useRef<HTMLDivElement | null>(null);
  const desktopNowPlayingMediaRef = useRef<HTMLDivElement | null>(null);
  const mobileNowPlayingMediaRef = useRef<HTMLDivElement | null>(null);
  const [videoHostRect, setVideoHostRect] = useState<{
    top: number;
    left: number;
    width: number;
    height: number;
  } | null>(null);
  const pendingPlayAfterQueueRef = useRef<{ id: string; mode: TrackPlayMode } | null>(null);
  const centerScrollRef = useRef<HTMLDivElement | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const searchContainerRef = useRef<HTMLDivElement | null>(null);
  const profileMenuRef = useRef<HTMLDivElement | null>(null);
  const isOnline = useOnlineStatus();

  // Play Creative Commons replacement tracks dispatched by OfflineDownloadButton
  useEffect(() => {
    const onPlayCc = (event: Event) => {
      const custom = event as CustomEvent<{ song?: LiveBeatsSong }>;
      const song = custom.detail?.song;
      if (song) {
        sonicPlayerRef.current?.playLiveSong(song, [song]);
      }
    };
    window.addEventListener('anibeats:play-live-song', onPlayCc);
    return () => window.removeEventListener('anibeats:play-live-song', onPlayCc);
  }, []);

  // Unified BEATS handle + Leaderboard / Rank / Certificate state
  const [beatsUsername, setBeatsUsername] = useState<string>(() => {
    if (typeof window === 'undefined') return 'Baboucarr';
    try {
      const saved = window.localStorage.getItem(BEATS_USERNAME_STORAGE_KEY);
      return saved && saved.trim() ? saved.trim().slice(0, 32) : 'Baboucarr';
    } catch {
      return 'Baboucarr';
    }
  });

  // Sync display handle and clear backend-derived POP badges when auth state changes.
  useEffect(() => {
    if (auth.user?.username) {
      setBeatsUsername(auth.user.username);
    } else {
      setRoomPopEvents([]);
      setRoomPopCounts({});
      setUserPoppedKeys(new Set<string>());
      setPoppingTrackKey(null);
      setProfileMenuOpen(false);
    }
  }, [auth.user]);

  const [leaderboardData, setLeaderboardData] = useState<BeatsLeaderboardResponse | null>(null);
  const [leaderboardLoading, setLeaderboardLoading] = useState(true);
  const [inspectedUserProfile, setInspectedUserProfile] =
    useState<BeatsUserRewardProfile | null>(null);
  const [profileModalOpen, setProfileModalOpen] = useState(false);
  const [certificateProfile, setCertificateProfile] =
    useState<BeatsUserRewardProfile | null>(null);

  // ============================================================================
  // VIBE LAB — Live 5-slider infinite mix, adaptive learning, rules & sharing
  // ============================================================================
  const [vibeProfile, setVibeProfile] = useState<VibeLabUserProfile>(() =>
    loadLocalVibeProfile(beatsUsername)
  );
  const [vibeSongs, setVibeSongs] = useState<VibeMixSong[]>([]);
  const [vibeDominantStyles, setVibeDominantStyles] = useState<VibeStyleBucketKey[]>([]);
  const [vibeFetching, setVibeFetching] = useState(false);
  const [vibeLoadingMore, setVibeLoadingMore] = useState(false);
  const [vibeElapsedMs, setVibeElapsedMs] = useState<number | null>(null);
  const [vibeStatusBanner, setVibeStatusBanner] = useState<string | null>(null);
  const [vibeMixActive, setVibeMixActive] = useState(false);
  const [vibeRefreshNonce, setVibeRefreshNonce] = useState(0);

  const vibeProfileRef = useRef<VibeLabUserProfile>(vibeProfile);
  vibeProfileRef.current = vibeProfile;
  const vibeMixActiveRef = useRef(false);
  vibeMixActiveRef.current = vibeMixActive;
  const vibeNextSeedRef = useRef<string>(`v${Date.now().toString(36)}`);
  const vibeSeenIdsRef = useRef<string[]>([]);
  const vibeSongStyleByIdRef = useRef<Map<string, VibeStyleBucketKey>>(new Map());
  const vibeAutoFetchLockRef = useRef(false);
  const vibeNightRuleAppliedRef = useRef(false);
  const vibeSharedLoadedRef = useRef(false);
  const vibeSaveTimerRef = useRef<number | null>(null);
  const vibeFetchAbortRef = useRef<AbortController | null>(null);

  const persistVibeProfile = useCallback((next: VibeLabUserProfile) => {
    setVibeProfile(next);
    saveLocalVibeProfile(next);
    if (vibeSaveTimerRef.current) {
      window.clearTimeout(vibeSaveTimerRef.current);
    }
    vibeSaveTimerRef.current = window.setTimeout(() => {
      void saveVibeProfileRemote(next);
    }, 500);
  }, []);

  // Hydrate saved Vibe Lab profile from DB for active username
  useEffect(() => {
    let cancelled = false;
    void fetchVibeProfileRemote(beatsUsername).then((remote) => {
      if (cancelled || !remote) return;
      setVibeProfile((local) => {
        const merged: VibeLabUserProfile = {
          ...local,
          ...remote,
          savedVibes: remote.savedVibes.length > 0 ? remote.savedVibes : local.savedVibes,
          skipCount: Math.max(local.skipCount, remote.skipCount),
          boostCount: Math.max(local.boostCount, remote.boostCount),
          username: beatsUsername || remote.username,
        };
        saveLocalVibeProfile(merged);
        return merged;
      });
    });
    return () => {
      cancelled = true;
    };
  }, [beatsUsername]);

  // Handle /vibe/:code or ?vibe=:code deep links on mount
  useEffect(() => {
    if (vibeSharedLoadedRef.current) return;
    const shareCode = extractSharedVibeCodeFromLocation();
    if (!shareCode) return;
    vibeSharedLoadedRef.current = true;
    void fetchSharedVibeByCode(shareCode).then((share) => {
      if (!share) return;
      const next: VibeLabUserProfile = {
        ...vibeProfileRef.current,
        activeName: share.name,
        activeSliders: share.sliders,
        activeBackground: share.background,
        updatedAt: new Date().toISOString(),
      };
      persistVibeProfile(next);
      setCenterView('vibe-lab');
      setVibeStatusBanner(`Loaded shared vibe "${share.name}" by ${share.createdBy}`);
    });
  }, [persistVibeProfile]);

  const registerVibeSongsMeta = useCallback((list: VibeMixSong[]) => {
    for (const s of list) {
      if (s?.id && s?.vibeStyle) {
        vibeSongStyleByIdRef.current.set(s.id, s.vibeStyle);
      }
    }
  }, []);

  // Fetch 20 songs live in <1s whenever sliders change in VIBE LAB
  useEffect(() => {
    if (centerView !== 'vibe-lab') return;

    // Evaluate Night Auto-Switch rule once when entering VIBE LAB (if not overridden by a shared link)
    if (
      !vibeNightRuleAppliedRef.current &&
      !vibeSharedLoadedRef.current &&
      vibeProfileRef.current.rules.nightAutoSwitchEnabled
    ) {
      const hour = new Date().getHours();
      const startHour = vibeProfileRef.current.rules.nightStartHour ?? 21;
      const isNightNow = hour >= startHour || hour < 5;
      if (isNightNow) {
        vibeNightRuleAppliedRef.current = true;
        const targetId = vibeProfileRef.current.rules.nightVibeId;
        const savedTarget = targetId
          ? vibeProfileRef.current.savedVibes.find((v) => v.id === targetId)
          : undefined;
        const nightSliders = savedTarget ? savedTarget.sliders : NIGHT_DRIVE_VIBE_SLIDERS;
        const nightName = savedTarget ? savedTarget.name : vibeProfileRef.current.rules.nightVibeName || 'My Night Drive';
        const nightBg: VibeBackgroundPresetId = savedTarget ? savedTarget.background : 'night-city';
        const cur = vibeProfileRef.current.activeSliders;
        const alreadyMatching =
          cur.energy === nightSliders.energy &&
          cur.chill === nightSliders.chill &&
          cur.hype === nightSliders.hype &&
          cur.focus === nightSliders.focus &&
          cur.mood === nightSliders.mood;
        if (!alreadyMatching) {
          persistVibeProfile({
            ...vibeProfileRef.current,
            activeName: nightName,
            activeSliders: { ...nightSliders },
            activeBackground: nightBg,
            updatedAt: new Date().toISOString(),
          });
          setVibeStatusBanner(`Night rule active · Auto-switched to ${nightName}`);
          return;
        }
      }
    }

    const sliders = vibeProfile.activeSliders;
    const timer = window.setTimeout(() => {
      vibeFetchAbortRef.current?.abort();
      const controller = new AbortController();
      vibeFetchAbortRef.current = controller;
      setVibeFetching(true);

      const seed = `live-${sliders.energy}-${sliders.chill}-${sliders.hype}-${sliders.focus}-${sliders.mood}-${vibeRefreshNonce}-${Date.now().toString(36).slice(-4)}`;
      const exclude = vibeRefreshNonce > 0 ? vibeSeenIdsRef.current.slice(-80) : [];

      void fetchVibeMixApi({
        sliders,
        seed,
        excludeIds: exclude,
        username: beatsUsername,
        limit: 20,
        signal: controller.signal,
      })
        .then((res) => {
          if (controller.signal.aborted) return;
          registerVibeSongsMeta(res.songs);
          setVibeSongs(res.songs);
          setVibeDominantStyles(res.dominantStyles);
          setVibeElapsedMs(res.elapsedMs);
          vibeNextSeedRef.current = res.nextSeed;
          vibeSeenIdsRef.current = Array.from(
            new Set([...vibeSeenIdsRef.current.slice(-80), ...res.songs.map((s) => s.id)])
          );
          if (res.songs.length > 0) {
            sonicPlayerRef.current?.preloadSongsBatch?.(res.songs.slice(0, 3));
          }
        })
        .catch(() => {
          // ignore aborted requests
        })
        .finally(() => {
          if (!controller.signal.aborted) {
            setVibeFetching(false);
          }
        });
    }, 150);

    return () => {
      window.clearTimeout(timer);
    };
  }, [
    beatsUsername,
    centerView,
    persistVibeProfile,
    registerVibeSongsMeta,
    vibeProfile.activeSliders,
    vibeRefreshNonce,
  ]);

  const handleFreshVibe20 = useCallback(() => {
    vibeFetchAbortRef.current?.abort();
    const controller = new AbortController();
    vibeFetchAbortRef.current = controller;
    setVibeFetching(true);

    const currentSliders = vibeProfileRef.current.activeSliders;
    const excludeIds = Array.from(
      new Set([
        ...vibeSongs.map((s) => s.id),
        ...vibeSeenIdsRef.current.slice(-60),
      ])
    ).slice(-100);
    const freshSeed = `fresh-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;

    void fetchVibeMixApi({
      sliders: currentSliders,
      seed: freshSeed,
      excludeIds,
      username: beatsUsername,
      limit: 20,
      signal: controller.signal,
    })
      .then((res) => {
        if (controller.signal.aborted) return;
        registerVibeSongsMeta(res.songs);
        setVibeSongs(res.songs);
        setVibeDominantStyles(res.dominantStyles);
        setVibeElapsedMs(res.elapsedMs);
        vibeNextSeedRef.current = res.nextSeed;
        vibeSeenIdsRef.current = Array.from(
          new Set([...excludeIds.slice(-60), ...res.songs.map((s) => s.id)])
        );
        if (res.songs.length > 0) {
          sonicPlayerRef.current?.preloadSongsBatch?.(res.songs.slice(0, 3));
        }
      })
      .catch(() => {
        // ignore aborted requests
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setVibeFetching(false);
        }
      });
  }, [beatsUsername, registerVibeSongsMeta, vibeSongs]);

  const handleLoadNextVibeBatch = useCallback(
    async (appendToPlayerQueue = true) => {
      if (vibeAutoFetchLockRef.current) return;
      vibeAutoFetchLockRef.current = true;
      setVibeLoadingMore(true);
      try {
        const res = await fetchVibeMixApi({
          sliders: vibeProfileRef.current.activeSliders,
          seed: vibeNextSeedRef.current,
          excludeIds: vibeSeenIdsRef.current.slice(-120),
          username: beatsUsername,
          limit: 20,
        });
        registerVibeSongsMeta(res.songs);
        vibeNextSeedRef.current = res.nextSeed;
        vibeSeenIdsRef.current = Array.from(
          new Set([...vibeSeenIdsRef.current.slice(-100), ...res.songs.map((s) => s.id)])
        );
        setVibeSongs((prev) => {
          const existing = new Set(prev.map((s) => s.id));
          const unique = res.songs.filter((s) => !existing.has(s.id));
          return [...prev, ...unique].slice(-80);
        });
        if (appendToPlayerQueue && vibeMixActiveRef.current) {
          sonicPlayerRef.current?.appendLiveSongs?.(res.songs);
        } else if (res.songs.length > 0) {
          sonicPlayerRef.current?.preloadSongsBatch?.(res.songs.slice(0, 2));
        }
      } catch {
        // non-fatal
      } finally {
        vibeAutoFetchLockRef.current = false;
        setVibeLoadingMore(false);
      }
    },
    [beatsUsername, registerVibeSongsMeta]
  );

  const handleLearnVibeStyle = useCallback(
    (style: VibeStyleBucketKey, signal: 'skip' | 'boost') => {
      const updatedLocal = applyLocalLearningSignal(vibeProfileRef.current, style, signal);
      setVibeProfile(updatedLocal);
      void sendVibeLearnSignalRemote({
        username: beatsUsername,
        style,
        signal,
      }).then((remote) => {
        if (!remote) return;
        setVibeProfile((prev) => {
          const synced: VibeLabUserProfile = {
            ...prev,
            learnedWeights: remote.learnedWeights,
            skipCount: Math.max(prev.skipCount, remote.skipCount),
            boostCount: Math.max(prev.boostCount, remote.boostCount),
          };
          saveLocalVibeProfile(synced);
          return synced;
        });
      });
    },
    [beatsUsername]
  );

  const handleVibeEarlySkip = useCallback(
    (song: LiveBeatsSong) => {
      const style = vibeSongStyleByIdRef.current.get(song.id);
      if (style) {
        handleLearnVibeStyle(style, 'skip');
      }
    },
    [handleLearnVibeStyle]
  );

  const handleVibeQueueRunningLow = useCallback(
    (_remainingCount: number, currentSong: LiveBeatsSong) => {
      if (!vibeMixActiveRef.current) return;
      if (!vibeSongStyleByIdRef.current.has(currentSong.id)) {
        setVibeMixActive(false);
        vibeMixActiveRef.current = false;
        return;
      }
      void handleLoadNextVibeBatch(true);
    },
    [handleLoadNextVibeBatch]
  );

  const handlePlayVibeSong = useCallback(
    (song: VibeMixSong) => {
      setVibeMixActive(true);
      vibeMixActiveRef.current = true;
      const queue = vibeSongs.length > 0 ? vibeSongs : [song];
      sonicPlayerRef.current?.playLiveSong(song, queue);
    },
    [vibeSongs]
  );

  const handlePlayVibeMixFromTop = useCallback(() => {
    if (vibeSongs.length === 0) return;
    setVibeMixActive(true);
    vibeMixActiveRef.current = true;
    sonicPlayerRef.current?.playLiveSong(vibeSongs[0], vibeSongs);
  }, [vibeSongs]);

  const handleSaveCurrentVibe = useCallback(() => {
    const cur = vibeProfileRef.current;
    const covers = vibeSongs
      .map((s) => s.cover_url)
      .filter(Boolean)
      .slice(0, 4);
    const cleanName = cur.activeName.trim().slice(0, 48) || `Vibe ${cur.savedVibes.length + 1}`;
    const nowIso = new Date().toISOString();
    const existingIdx = cur.savedVibes.findIndex(
      (v) => v.name.toLowerCase() === cleanName.toLowerCase()
    );
    let nextSaved: SavedVibePreset[];
    if (existingIdx >= 0) {
      nextSaved = cur.savedVibes.map((v, i) =>
        i === existingIdx
          ? {
              ...v,
              name: cleanName,
              sliders: { ...cur.activeSliders },
              background: cur.activeBackground,
              coverUrls: covers.length > 0 ? covers : v.coverUrls,
              updatedAt: nowIso,
            }
          : v
      );
    } else {
      const created: SavedVibePreset = {
        id: `vibe-${Date.now().toString(36)}`,
        name: cleanName,
        sliders: { ...cur.activeSliders },
        background: cur.activeBackground,
        coverUrls: covers,
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      nextSaved = [created, ...cur.savedVibes].slice(0, 10);
    }
    persistVibeProfile({
      ...cur,
      activeName: cleanName,
      savedVibes: nextSaved,
      updatedAt: nowIso,
    });
  }, [persistVibeProfile, vibeSongs]);

  const handleLoadSavedVibe = useCallback(
    (vibe: SavedVibePreset) => {
      persistVibeProfile({
        ...vibeProfileRef.current,
        activeName: vibe.name,
        activeSliders: { ...vibe.sliders },
        activeBackground: vibe.background,
        updatedAt: new Date().toISOString(),
      });
    },
    [persistVibeProfile]
  );

  const handleDeleteSavedVibe = useCallback(
    (id: string) => {
      const cur = vibeProfileRef.current;
      persistVibeProfile({
        ...cur,
        savedVibes: cur.savedVibes.filter((v) => v.id !== id),
        updatedAt: new Date().toISOString(),
      });
    },
    [persistVibeProfile]
  );

  const handleShareCurrentVibe = useCallback(async (): Promise<string | null> => {
    const cur = vibeProfileRef.current;
    const covers = vibeSongs
      .map((s) => s.cover_url)
      .filter(Boolean)
      .slice(0, 4);
    const created = await createSharedVibeLink({
      name: cur.activeName.trim() || 'My Vibe',
      sliders: cur.activeSliders,
      background: cur.activeBackground,
      coverUrls: covers,
      username: beatsUsername || 'Listener',
    });
    if (!created?.code) return null;
    const fullUrl =
      typeof window !== 'undefined' ? `${window.location.origin}/vibe/${created.code}` : `/vibe/${created.code}`;
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(fullUrl);
      }
    } catch {
      // clipboard fallback is fine; UI still displays code
    }
    return created.code;
  }, [beatsUsername, vibeSongs]);

  const handleResetVibeLearning = useCallback(() => {
    persistVibeProfile({
      ...vibeProfileRef.current,
      learnedWeights: { ...DEFAULT_VIBE_LEARNED_WEIGHTS },
      skipCount: 0,
      boostCount: 0,
      updatedAt: new Date().toISOString(),
    });
    setVibeRefreshNonce((n) => n + 1);
  }, [persistVibeProfile]);
  const [certificateModalOpen, setCertificateModalOpen] = useState(false);

  const lastRewardedListenKeyRef = useRef<string | null>(null);
  const lastRewardedVideoKeyRef = useRef<string | null>(null);

  useEffect(() => {
    try {
      const cleaned = beatsUsername.trim().slice(0, 32);
      if (cleaned) {
        window.localStorage.setItem(BEATS_USERNAME_STORAGE_KEY, cleaned);
      }
    } catch {
      // ignore storage errors
    }
  }, [beatsUsername]);

  const fetchBeatsLeaderboard = useCallback(
    async (usernameOverride?: string) => {
      const targetUser = sanitizeBeatsUsername(usernameOverride ?? beatsUsername);
      setLeaderboardLoading(true);
      try {
        const storedRaw =
          typeof window !== 'undefined'
            ? window.localStorage.getItem('anibeats_local_rewards_v1')
            : null;
        const parsed = storedRaw
          ? (JSON.parse(storedRaw) as Record<string, BeatsUserRewardProfile>)
          : {};
        const key = targetUser.toLowerCase();
        const existing = parsed[key] ?? {
          username: targetUser,
          normalizedUsername: key,
          points: 0,
          listensCount: 0,
          videosCount: 0,
          popsCount: 0,
          approvedUploadsCount: 0,
          rank: getBeatsRankInfo(0),
          certificateIssuedAt: null,
          certificateSerial: null,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        };
        const allProfiles = Object.values({ ...parsed, [key]: existing })
          .sort((a, b) => b.points - a.points)
          .slice(0, 10)
          .map((p, idx) => ({
            position: idx + 1,
            username: p.username,
            points: p.points,
            uploadsCount: p.approvedUploadsCount,
            listensCount: p.listensCount,
            videosCount: p.videosCount,
            popsCount: p.popsCount,
            rankTier: p.rank.tier,
            rankTitle: p.rank.title,
            rankBadge: p.rank.badge,
            isGoldName: p.rank.isGoldName,
            popsShowHigher: p.rank.popsShowHigher,
            hasCertificate: p.rank.hasCertificate,
            dailyDelta: null,
            isNewToday: false,
            updatedAt: p.updatedAt,
          }));
        setLeaderboardData({
          dateKey: formatUtcDayKey(),
          dailyUpdatedAt: new Date().toISOString(),
          nextDailyUpdateAt: getNextUtcMidnightIso(),
          totalTrackedUsers: Math.max(1, Object.keys(parsed).length),
          liveTop10: allProfiles,
          dailyTop10: allProfiles,
          currentUserProfile: existing,
        });
      } catch {
        // non-blocking
      } finally {
        setLeaderboardLoading(false);
      }
    },
    [beatsUsername]
  );

  const fetchRoomPops = useCallback(async () => {
    if (!auth.isAuthenticated) return;
    await library.refreshPops(0);
  }, [auth.isAuthenticated, library.refreshPops]);

  useEffect(() => {
    void fetchBeatsLeaderboard();
  }, [fetchBeatsLeaderboard]);

  // VAULT loads directly from bundled vaultData.ts (zero backend required)
  useEffect(() => {
    setVaultSpotifyCategories(VAULT_SPOTIFY_CATEGORIES);
    setVaultAppleCategories(VAULT_APPLE_CATEGORIES);
  }, []);

  const openVaultPlaylist = useCallback(
    async (playlist: VaultPlaylistSummary) => {
      setActiveVaultCategoryId(playlist.categoryId);
      setActiveVaultPlaylistSummary(playlist);
      setCenterView('vault-playlist');
      scrollCenterTop();

      const cachedInMem = vaultPlaylistTracksById[playlist.id];
      const localDetail = cachedInMem?.length ? null : getLocalVaultPlaylistDetail(playlist.id);

      if (localDetail?.tracks?.length) {
        // 0ms instant open directly from bundled vaultData.ts (works offline & on Vercel)
        setVaultPlaylistTracksById((prev) => ({
          ...prev,
          [playlist.id]: localDetail.tracks,
        }));
        setActiveVaultPlaylistSummary(localDetail.playlist);
      }
      setVaultPlaylistLoadingId(null);
    },
    [vaultPlaylistTracksById]
  );

  // Podcast Home fetch (100% browser via iTunes + Fyyd + RSS + 24h localStorage cache)
  const loadPodcastHome = useCallback(async (forceRefresh = false) => {
    const cached = getCachedPodcastHome();
    if (cached && !forceRefresh) {
      setPodcastHome(cached);
    } else if (!cached) {
      setPodcastHomeLoading(true);
    }
    try {
      const data = await fetchPodcastHomeInBrowser();
      if (data && (data.trendingPodcasts?.length || data.newEpisodes?.length)) {
        setPodcastHome(data);
        setCachedPodcastHome(data);
      }
    } catch {
      // keep cache cleanly
    } finally {
      setPodcastHomeLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadPodcastHome();
  }, [loadPodcastHome]);

  // Cross-device Podcast sync (Followed shows + Continue Listening)
  useEffect(() => {
    let active = true;
    const targetUser = beatsUsername.trim().slice(0, 32) || 'Baboucarr';
    void fetchPodcastUserSync(targetUser).then((remote) => {
      if (!active || !remote) return;
      const merged = mergePodcastUserSyncPayload(
        getLocalFollowedPodcasts(),
        getLocalContinueListening(),
        remote
      );
      setPodcastFollowed(merged.followedPodcasts);
      setPodcastContinueList(merged.continueListening);
    });
    return () => {
      active = false;
    };
  }, [beatsUsername]);

  // Hydrate Audiobook sync (language preference, Continue Listening, per-book speeds, bookmarks) from localStorage + DB
  useEffect(() => {
    let active = true;
    const targetUser = beatsUsername.trim().slice(0, 32) || 'guest';
    const localSync = loadLocalAudiobookSync(targetUser);
    setAudiobookSync(localSync);
    if (localSync.preferredLanguage) {
      setActiveAudiobookLanguage(localSync.preferredLanguage);
    }
    void fetchAudiobookSyncRemote(targetUser).then((remote) => {
      if (!active || !remote) return;
      const resolvedLang =
        remote.preferredLanguage &&
        remote.updatedAt &&
        (!localSync.updatedAt || remote.updatedAt > localSync.updatedAt)
          ? remote.preferredLanguage
          : localSync.preferredLanguage || remote.preferredLanguage || 'English';
      setActiveAudiobookLanguage(resolvedLang);
      setAudiobookSync((prev) => {
        const mergedProgress: Record<string, AudiobookProgressItem> = {
          ...remote.progressByBookId,
        };
        for (const [bookId, localItem] of Object.entries(prev.progressByBookId)) {
          const remoteItem = mergedProgress[bookId];
          if (!remoteItem || localItem.updatedAt >= remoteItem.updatedAt) {
            mergedProgress[bookId] = localItem;
          }
        }
        const mergedBookmarks: Record<string, AudiobookBookmark[]> = {
          ...remote.bookmarksByBookId,
        };
        for (const [bookId, localList] of Object.entries(prev.bookmarksByBookId)) {
          const remoteList = mergedBookmarks[bookId] ?? [];
          const seen = new Set<string>();
          const combined = [...localList, ...remoteList].filter((b) => {
            if (!b?.id || seen.has(b.id)) return false;
            seen.add(b.id);
            return true;
          });
          mergedBookmarks[bookId] = combined.slice(0, 20);
        }
        const merged: AudiobookUserSyncPayload = {
          username: targetUser,
          preferredLanguage: resolvedLang,
          progressByBookId: mergedProgress,
          speedByBookId: { ...remote.speedByBookId, ...prev.speedByBookId },
          bookmarksByBookId: mergedBookmarks,
          updatedAt: new Date().toISOString(),
        };
        saveLocalAudiobookSync(merged);
        return merged;
      });
    });
    return () => {
      active = false;
    };
  }, [beatsUsername]);

  const scheduleAudiobookRemoteSync = useCallback((nextSync: AudiobookUserSyncPayload) => {
    if (audiobookSyncTimerRef.current) {
      window.clearTimeout(audiobookSyncTimerRef.current);
    }
    audiobookSyncTimerRef.current = window.setTimeout(() => {
      void saveAudiobookSyncRemote(nextSync);
    }, 800);
  }, []);

  const loadAudiobookHome = useCallback(
    async (languageOverride?: string) => {
      const targetLang = languageOverride ?? activeAudiobookLanguage;
      const cached = getCachedAudiobookHome(targetLang);
      if (cached) {
        setAudiobookHome(cached);
      } else {
        setAudiobookHomeLoading(true);
      }
      try {
        const data = await fetchAudiobookHomeApi(targetLang);
        setAudiobookHome(data);
      } catch {
        // keep cached fallback
      } finally {
        setAudiobookHomeLoading(false);
      }
    },
    [activeAudiobookLanguage]
  );

  const runAudiobookSearch = useCallback(
    async (query: string, page = 1, languageOverride?: string) => {
      const trimmed = query.trim();
      const targetLang = languageOverride ?? activeAudiobookLanguage;
      if (!trimmed) {
        setAudiobookSearchResults([]);
        setAudiobookSearchBestsellers([]);
        setAudiobookSearchHasMore(false);
        setAudiobookSearchPage(1);
        setAudiobookSearchLoading(false);
        return;
      }
      if (page === 1) {
        setAudiobookSearchLoading(true);
      } else {
        setAudiobookSearchLoadingMore(true);
      }
      try {
        const res = await searchAudiobooksApi(trimmed, page, 20, targetLang);
        setAudiobookSearchPage(page);
        setAudiobookSearchHasMore(res.hasMore);
        if (page === 1) {
          setAudiobookSearchBestsellers(res.bestsellerMatches ?? []);
        }
        setAudiobookSearchResults((prev) => {
          if (page === 1) return res.books;
          const seen = new Set(prev.map((b) => b.id));
          return [...prev, ...res.books.filter((b) => !seen.has(b.id))];
        });
      } catch {
        if (page === 1) {
          setAudiobookSearchResults([]);
          setAudiobookSearchBestsellers([]);
        }
        setAudiobookSearchHasMore(false);
      } finally {
        setAudiobookSearchLoading(false);
        setAudiobookSearchLoadingMore(false);
      }
    },
    [activeAudiobookLanguage]
  );

  // 300ms debounced live LibriVox + Bestsellers search (scoped to active language)
  useEffect(() => {
    if (centerView !== 'audiobooks-home') return;
    const trimmed = audiobookSearchQuery.trim();
    if (!trimmed) {
      setAudiobookSearchResults([]);
      setAudiobookSearchBestsellers([]);
      setAudiobookSearchHasMore(false);
      setAudiobookSearchLoading(false);
      return;
    }
    const timer = window.setTimeout(() => {
      void runAudiobookSearch(trimmed, 1, activeAudiobookLanguage);
    }, 300);
    return () => window.clearTimeout(timer);
  }, [audiobookSearchQuery, activeAudiobookLanguage, centerView, runAudiobookSearch]);

  const openAudiobookCategory = useCallback(
    async (category: AudiobookCategoryKey, page = 1, languageOverride?: string) => {
      const targetLang = languageOverride ?? activeAudiobookLanguage;
      setActiveAudiobookCategoryKey(category);
      if (page === 1) {
        setCenterView('audiobooks-category');
        scrollCenterTop();
        const cached = getCachedAudiobookCategory(category, 1, targetLang);
        if (cached) {
          setAudiobookCategoryBooks(cached.books);
          setAudiobookCategoryHasMore(cached.hasMore);
          setAudiobookCategoryPage(1);
        } else {
          setAudiobookCategoryBooks([]);
          setAudiobookCategoryLoading(true);
        }
      } else {
        setAudiobookCategoryLoadingMore(true);
      }
      try {
        const res = await fetchAudiobookCategoryApi(category, page, 20, targetLang);
        setAudiobookCategoryPage(page);
        setAudiobookCategoryHasMore(res.hasMore);
        setAudiobookCategoryBooks((prev) => {
          if (page === 1) return res.books;
          const seen = new Set(prev.map((b) => b.id));
          return [...prev, ...res.books.filter((b) => !seen.has(b.id))];
        });
      } catch {
        setAudiobookCategoryHasMore(false);
      } finally {
        setAudiobookCategoryLoading(false);
        setAudiobookCategoryLoadingMore(false);
      }
    },
    [activeAudiobookLanguage]
  );

  const handleSelectAudiobookLanguage = useCallback(
    (language: string) => {
      const clean = language && language.trim() ? language.trim() : 'English';
      setActiveAudiobookLanguage(clean);
      setAudiobookSync((prev) => {
        const next = setLocalAudiobookLanguage(prev, clean);
        scheduleAudiobookRemoteSync(next);
        return next;
      });
      void loadAudiobookHome(clean);
      if (audiobookSearchQuery.trim().length >= 2) {
        void runAudiobookSearch(audiobookSearchQuery, 1, clean);
      }
      if (centerView === 'audiobooks-category') {
        void openAudiobookCategory(activeAudiobookCategoryKey, 1, clean);
      }
    },
    [
      activeAudiobookCategoryKey,
      audiobookSearchQuery,
      centerView,
      loadAudiobookHome,
      openAudiobookCategory,
      runAudiobookSearch,
      scheduleAudiobookRemoteSync,
    ]
  );

  const openAudiobookDetail = useCallback(
    async (
      summary: AudiobookSummary,
      backTarget: 'audiobooks-home' | 'audiobooks-category' = 'audiobooks-home'
    ) => {
      setActiveAudiobookSummary(summary);
      setAudiobookDetailBackTarget(backTarget);
      setCenterView('audiobook-detail');
      scrollCenterTop();
      const cached = getCachedAudiobookDetail(summary.id);
      if (cached) {
        setActiveAudiobookDetail(cached);
        setAudiobookDetailLoading(false);
      } else {
        setActiveAudiobookDetail(null);
        setAudiobookDetailLoading(true);
      }
      try {
        const detail = await fetchAudiobookDetailApi(summary.id);
        if (detail) {
          setActiveAudiobookDetail(detail);
        }
      } finally {
        setAudiobookDetailLoading(false);
      }
    },
    []
  );

  const handlePlayAudiobookChapter = useCallback(
    (book: AudiobookDetail, chapterIndex: number, startSec?: number) => {
      const savedSpeed = getSavedBookSpeed(audiobookSync, book.id);
      sonicPlayerRef.current?.playAudiobookChapter?.(book, chapterIndex, startSec, savedSpeed);
    },
    [audiobookSync]
  );

  const handleResumeAudiobookProgress = useCallback(
    async (item: AudiobookProgressItem) => {
      const cached = getCachedAudiobookDetail(item.bookId);
      const detail = cached || (await fetchAudiobookDetailApi(item.bookId));
      if (!detail) return;
      setActiveAudiobookSummary(detail);
      setActiveAudiobookDetail(detail);
      const savedSpeed = getSavedBookSpeed(audiobookSync, detail.id);
      sonicPlayerRef.current?.playAudiobookChapter?.(
        detail,
        item.chapterIndex,
        item.positionSec,
        savedSpeed
      );
    },
    [audiobookSync]
  );

  const wantToReadList = useMemo(() => getWantToReadList(audiobookSync), [audiobookSync]);
  const wantToReadIds = useMemo(
    () => new Set(wantToReadList.map((item) => item.bookId)),
    [wantToReadList]
  );

  const handleOpenBestseller = useCallback((book: BestsellerBook, focusSummary = false) => {
    setActiveBestseller(book);
    setBestsellerFocusSummary(focusSummary);
    setCenterView('bestseller-detail');
    scrollCenterTop();
  }, []);

  const handleOpenWantToReadItem = useCallback(
    async (item: WantToReadItem) => {
      const fromHome = audiobookHome?.bestsellers?.find((b) => b.id === item.bookId);
      if (fromHome) {
        handleOpenBestseller(fromHome, true);
        return;
      }
      const fromSearch = audiobookSearchBestsellers.find((b) => b.id === item.bookId);
      if (fromSearch) {
        handleOpenBestseller(fromSearch, true);
        return;
      }
      const fetched = await fetchBestsellerDetailApi(item.bookId);
      if (fetched) {
        handleOpenBestseller(fetched, true);
      } else {
        setCenterView('audiobooks-home');
        if (!audiobookHome) void loadAudiobookHome(activeAudiobookLanguage);
      }
    },
    [
      activeAudiobookLanguage,
      audiobookHome,
      audiobookSearchBestsellers,
      handleOpenBestseller,
      loadAudiobookHome,
    ]
  );

  const handleToggleWantToRead = useCallback(
    (book: BestsellerBook) => {
      setAudiobookSync((prev) => {
        const { sync } = toggleLocalWantToRead(prev, book);
        scheduleAudiobookRemoteSync(sync);
        return sync;
      });
    },
    [scheduleAudiobookRemoteSync]
  );

  const handleToggleSummaryIdeaRead = useCallback(
    (book: BestsellerBook, ideaIndex: number) => {
      setAudiobookSync((prev) => {
        const next = toggleLocalSummaryIdeaRead(prev, book, ideaIndex);
        scheduleAudiobookRemoteSync(next);
        return next;
      });
    },
    [scheduleAudiobookRemoteSync]
  );

  // ONLY permitted for verified pre-copyright public domain editions (e.g. Think and Grow Rich 1937)
  const handlePlayPublicDomain1937 = useCallback(
    async (book: BestsellerBook) => {
      if (!book.isPublicDomainEdition) return;
      setBestsellerPdLoading(true);
      try {
        let pdId = book.publicDomainBookId;
        if (!pdId) {
          const searchRes = await searchAudiobooksApi('Think and Grow Rich', 1, 10, 'English');
          pdId = searchRes.books[0]?.id;
        }
        if (!pdId) return;
        const detail = await fetchAudiobookDetailApi(pdId);
        if (!detail || detail.chapters.length === 0) return;
        const labeledDetail: AudiobookDetail = {
          ...detail,
          sourceLabel: 'Original 1937 Public Domain Edition · LibriVox / Internet Archive',
        };
        setActiveAudiobookSummary(labeledDetail);
        setActiveAudiobookDetail(labeledDetail);
        setAudiobookDetailBackTarget('audiobooks-home');
        setCenterView('audiobook-detail');
        scrollCenterTop();
        const savedSpeed = getSavedBookSpeed(audiobookSync, labeledDetail.id);
        sonicPlayerRef.current?.playAudiobookChapter?.(labeledDetail, 0, 0, savedSpeed);
      } finally {
        setBestsellerPdLoading(false);
      }
    },
    [audiobookSync]
  );

  const handleAudiobookProgressSaved = useCallback(
    (item: AudiobookProgressItem) => {
      setAudiobookSync((prev) => {
        const next = upsertLocalAudiobookProgress(prev, item);
        scheduleAudiobookRemoteSync(next);
        return next;
      });
    },
    [scheduleAudiobookRemoteSync]
  );

  const handleAudiobookPauseBookmark = useCallback(
    (bookmark: AudiobookBookmark) => {
      setAudiobookSync((prev) => {
        const next = upsertLocalAudiobookBookmark(prev, bookmark);
        scheduleAudiobookRemoteSync(next);
        return next;
      });
    },
    [scheduleAudiobookRemoteSync]
  );

  const handleAudiobookSpeedChanged = useCallback(
    (bookId: string, speed: AudiobookSpeed) => {
      setAudiobookSync((prev) => {
        const existingProgress = prev.progressByBookId[bookId];
        const next: AudiobookUserSyncPayload = {
          ...prev,
          speedByBookId: { ...prev.speedByBookId, [bookId]: speed },
          progressByBookId: existingProgress
            ? { ...prev.progressByBookId, [bookId]: { ...existingProgress, speed } }
            : prev.progressByBookId,
          updatedAt: new Date().toISOString(),
        };
        saveLocalAudiobookSync(next);
        scheduleAudiobookRemoteSync(next);
        return next;
      });
    },
    [scheduleAudiobookRemoteSync]
  );

  const handleAddManualAudiobookBookmark = useCallback(
    (
      book: AudiobookDetail,
      chapter: AudiobookDetail['chapters'][number],
      chIdx: number,
      positionMs: number,
      note: string
    ) => {
      const sec = Math.max(0, Math.floor(positionMs / 1000));
      const bookmark: AudiobookBookmark = {
        id: `bm:${book.id}:${Date.now()}`,
        bookId: book.id,
        chapterIndex: chIdx,
        chapterTitle: chapter.title,
        positionSec: sec,
        totalBookPositionSec: Math.max(0, (chapter.bookStartSec || 0) + sec),
        note: note.trim() || `Chapter ${chapter.sectionNumber} note`,
        isAutoPause: false,
        createdAt: new Date().toISOString(),
      };
      setAudiobookSync((prev) => {
        const next = upsertLocalAudiobookBookmark(prev, bookmark);
        scheduleAudiobookRemoteSync(next);
        return next;
      });
    },
    [scheduleAudiobookRemoteSync]
  );

  const handleDeleteAudiobookBookmark = useCallback(
    (bookId: string, bookmarkId: string) => {
      setAudiobookSync((prev) => {
        const next = removeLocalAudiobookBookmark(prev, bookId, bookmarkId);
        scheduleAudiobookRemoteSync(next);
        return next;
      });
    },
    [scheduleAudiobookRemoteSync]
  );

  const handleRemoveAudiobookContinue = useCallback(
    (bookId: string) => {
      setAudiobookSync((prev) => {
        const next = removeLocalAudiobookContinue(prev, bookId);
        scheduleAudiobookRemoteSync(next);
        return next;
      });
    },
    [scheduleAudiobookRemoteSync]
  );

  const audiobookContinueList = useMemo(
    () => getContinueListeningBooks(audiobookSync),
    [audiobookSync]
  );

  // Shared Podcast Clip deep link (?podcastClip=<id>)
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    const clipId = params.get('podcastClip')?.trim();
    if (!clipId) return;
    let active = true;
    void fetchPodcastClipById(clipId).then((clip) => {
      if (!active || !clip) return;
      setSharedPodcastClip(clip);
      setCenterView('podcasts-home');
    });
    return () => {
      active = false;
    };
  }, []);

  // Preload first 3 new podcast episodes when entering Podcasts hub
  useEffect(() => {
    if (centerView === 'podcasts-home' && podcastHome?.newEpisodes?.length) {
      sonicPlayerRef.current?.preloadPodcastEpisodes?.(
        podcastHome.newEpisodes.slice(0, 3)
      );
    }
  }, [centerView, podcastHome]);

  const runPodcastSearch = useCallback(async (rawQuery: string, page = 1) => {
    const clean = rawQuery.trim();
    if (!clean) {
      setPodcastSearchResults([]);
      setPodcastSearchHasMore(false);
      setPodcastSearchPage(1);
      return;
    }
    const cached = getCachedPodcastSearch(clean, page);
    if (cached && page === 1) {
      setPodcastSearchResults(cached.podcasts);
      setPodcastSearchHasMore(cached.hasMore);
      setPodcastSearchPage(1);
    } else if (page === 1) {
      setPodcastSearchLoading(true);
    } else {
      setPodcastSearchLoadingMore(true);
    }

    try {
      const data = await searchPodcastsInBrowser(clean, page, 20);
      const shows: PodcastShowSummary[] = Array.isArray(data.podcasts)
        ? data.podcasts
        : [];
      if (page === 1) {
        setPodcastSearchResults(shows);
        setPodcastSearchPage(1);
      } else {
        setPodcastSearchResults((prev) => {
          const seen = new Set(prev.map((s) => s.id));
          return [...prev, ...shows.filter((s) => !seen.has(s.id))];
        });
        setPodcastSearchPage(page);
      }
      setPodcastSearchHasMore(Boolean(data.hasMore));
      if (shows.length > 0) {
        setCachedPodcastSearch(clean, page, data);
      }
    } catch {
      // keep existing results visible
    } finally {
      setPodcastSearchLoading(false);
      setPodcastSearchLoadingMore(false);
    }
  }, []);

  useEffect(() => {
    if (centerView !== 'podcasts-home') return;
    const clean = podcastSearchQuery.trim();
    if (!clean) {
      setPodcastSearchResults([]);
      setPodcastSearchHasMore(false);
      setPodcastSearchPage(1);
      return;
    }
    if (clean.length < 2) return;
    const timer = window.setTimeout(() => {
      void runPodcastSearch(clean, 1);
    }, 300);
    return () => window.clearTimeout(timer);
  }, [centerView, podcastSearchQuery, runPodcastSearch]);

  const openPodcastCategory = useCallback(
    async (category: PodcastCategoryInfo, page = 1) => {
      setActivePodcastCategoryKey(category.key);
      setCenterView('podcasts-category');
      if (page === 1) {
        centerScrollRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
      }

      const cached = getCachedPodcastCategory(category.key, page);
      if (cached && page === 1) {
        setPodcastCategoryShows(cached.podcasts);
        setPodcastCategoryHasMore(cached.hasMore);
        setPodcastCategoryPage(1);
      } else if (page === 1) {
        setPodcastCategoryShows([]);
        setPodcastCategoryLoading(true);
      } else {
        setPodcastCategoryLoadingMore(true);
      }

      try {
        const data = await fetchPodcastCategoryInBrowser(category.key, page, 30);
        const shows: PodcastShowSummary[] = Array.isArray(data.podcasts)
          ? data.podcasts
          : [];
        if (page === 1) {
          setPodcastCategoryShows(shows);
          setPodcastCategoryPage(1);
        } else {
          setPodcastCategoryShows((prev) => {
            const seen = new Set(prev.map((s) => s.id));
            return [...prev, ...shows.filter((s) => !seen.has(s.id))];
          });
          setPodcastCategoryPage(page);
        }
        setPodcastCategoryHasMore(Boolean(data.hasMore));
        if (shows.length > 0) {
          setCachedPodcastCategory(category.key, page, data);
        }
      } catch {
        // non-blocking
      } finally {
        setPodcastCategoryLoading(false);
        setPodcastCategoryLoadingMore(false);
      }
    },
    []
  );

  const loadPodcastShowEpisodesPage = useCallback(
    async (show: PodcastShowSummary, page = 1) => {
      const cached = getCachedPodcastEpisodes(show.id, page);
      if (cached && page === 1) {
        setPodcastEpisodes(cached.episodes);
        setPodcastEpisodesTotal(cached.total || cached.episodes.length);
        setPodcastEpisodesHasMore(cached.hasMore);
        setPodcastEpisodesPage(1);
        sonicPlayerRef.current?.preloadPodcastEpisodes?.(cached.episodes.slice(0, 3));
      } else if (page === 1) {
        setPodcastEpisodes([]);
        setPodcastEpisodesTotal(show.totalEpisodes || 0);
        setPodcastEpisodesLoading(true);
      } else {
        setPodcastEpisodesLoadingMore(true);
      }

      try {
        const data = await fetchPodcastEpisodesInBrowser(show, page, 20);
        const eps: PodcastEpisodeItem[] = Array.isArray(data.episodes)
          ? data.episodes
          : [];
        if (data.podcast) {
          setActivePodcastShow((cur) =>
            cur && cur.id === show.id ? { ...cur, ...data.podcast } : cur
          );
        }
        if (page === 1) {
          setPodcastEpisodes(eps);
          setPodcastEpisodesPage(1);
          if (eps.length > 0) {
            sonicPlayerRef.current?.preloadPodcastEpisodes?.(eps.slice(0, 3));
            if (
              getPodcastAutoDownloadEnabled() &&
              isPodcastFollowed(getLocalFollowedPodcasts(), show)
            ) {
              const latestAllowed = eps.find(
                (ep) => ep.downloadAllowed && !isEpisodeOffline(ep.id)
              );
              if (latestAllowed) {
                void downloadEpisodeForOffline(latestAllowed);
              }
            }
          }
        } else {
          setPodcastEpisodes((prev) => {
            const seen = new Set(prev.map((e) => e.id));
            return [...prev, ...eps.filter((e) => !seen.has(e.id))];
          });
          setPodcastEpisodesPage(page);
        }
        setPodcastEpisodesTotal(data.total || eps.length);
        setPodcastEpisodesHasMore(Boolean(data.hasMore));
        if (eps.length > 0) {
          setCachedPodcastEpisodes(show.id, page, data);
        }
      } catch {
        // keep cached episodes visible
      } finally {
        setPodcastEpisodesLoading(false);
        setPodcastEpisodesLoadingMore(false);
      }
    },
    []
  );

  const openPodcastShow = useCallback(
    (
      show: PodcastShowSummary,
      backTarget: 'podcasts-home' | 'podcasts-category' = 'podcasts-home'
    ) => {
      setActivePodcastShow(show);
      setPodcastDetailBackTarget(backTarget);
      setCenterView('podcast-detail');
      centerScrollRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
      void loadPodcastShowEpisodesPage(show, 1);
    },
    [loadPodcastShowEpisodesPage]
  );

  const handleToggleFollowPodcast = useCallback(
    (show: PodcastShowSummary) => {
      const currentlyFollowed = isPodcastFollowed(podcastFollowed, show);
      const nextFollow = !currentlyFollowed;
      const nextList = nextFollow
        ? [
            show,
            ...podcastFollowed.filter(
              (item) => item.id !== show.id && item.feedUrl !== show.feedUrl
            ),
          ].slice(0, 120)
        : podcastFollowed.filter(
            (item) => item.id !== show.id && item.feedUrl !== show.feedUrl
          );
      setPodcastFollowed(nextList);
      setLocalFollowedPodcasts(nextList);

      const cleanUser = beatsUsername.trim().slice(0, 32) || 'Baboucarr';
      void syncPodcastFollowRemote(cleanUser, show, nextFollow);
    },
    [beatsUsername, podcastFollowed]
  );

  const handlePlayPodcastEpisode = useCallback(
    (episode: PodcastEpisodeItem, resumeAtSec?: number) => {
      const queueContext =
        podcastEpisodes.some((e) => e.id === episode.id)
          ? podcastEpisodes
          : podcastHome?.newEpisodes?.some((e) => e.id === episode.id)
            ? podcastHome.newEpisodes
            : [episode];
      sonicPlayerRef.current?.playPodcastEpisode?.(
        episode,
        queueContext,
        resumeAtSec
      );
    },
    [podcastEpisodes, podcastHome]
  );

  const handlePlaySharedPodcastClip = useCallback((clip: PodcastClipItem) => {
    const clipEpisode: PodcastEpisodeItem = {
      id: clip.episodeId,
      podcastId: clip.podcastId,
      podcastTitle: clip.podcastTitle,
      podcastAuthor: clip.podcastAuthor,
      podcastArtworkUrl: clip.artworkUrl,
      feedUrl: clip.feedUrl || '',
      title: clip.episodeTitle,
      description: `30s clip by ${clip.createdBy}`,
      pubDate: clip.createdAt,
      durationSec: Math.max(clip.endSec, 60),
      audioUrl: clip.audioUrl,
      artworkUrl: clip.artworkUrl,
      downloadAllowed: false,
    };
    sonicPlayerRef.current?.playPodcastEpisode?.(
      clipEpisode,
      [clipEpisode],
      clip.startSec,
      clip.endSec
    );
  }, []);

  // Fetch Live Lobby Trending (20/page, instant from cache/local + server or browser API refresh)
  useEffect(() => {
    const controller = new AbortController();
    const cachedPage = getCachedLiveTrending(trendingPage);
    if (cachedPage?.songs?.length) {
      setTrendingSongs(cachedPage.songs);
      setTrendingTotalPages(Math.max(1, cachedPage.totalPages || 1));
      setTrendingTotal(cachedPage.total || 0);
      setTrendingUpdatedAt(cachedPage.updatedAt || null);
      if (cachedPage.roomCoversByRoom) {
        setRoomCoversByRoom(cachedPage.roomCoversByRoom);
      }
      setTrendingLoading(false);
    } else if (trendingSongs.length === 0) {
      setTrendingLoading(true);
    }

    getTrendingSongsInBrowser(trendingPage, 20)
      .then((data) => {
        if (controller.signal.aborted || !data) return;
        const songs = Array.isArray(data.songs) ? data.songs : [];
        if (songs.length > 0) {
          setTrendingSongs(songs);
          setTrendingTotalPages(Math.max(1, data.totalPages || 1));
          setTrendingTotal(data.total || songs.length);
          setTrendingUpdatedAt(data.updatedAt || new Date().toISOString());
          if (data.roomCoversByRoom && typeof data.roomCoversByRoom === 'object') {
            setRoomCoversByRoom(data.roomCoversByRoom);
          }
          setCachedLiveTrending(trendingPage, data);
        }
      })
      .catch(() => {
        // fallback gracefully to cache/curated content
      })
      .finally(() => {
        if (!controller.signal.aborted) setTrendingLoading(false);
      });
    return () => controller.abort();
  }, [trendingPage]);

  // Preload first track of every Room on Lobby open, or top 3 tracks on Room / Playlist open
  useEffect(() => {
    if (centerView === 'vault-playlist' && activeVaultPlaylistSummary) {
      const top3 = (vaultPlaylistTracksById[activeVaultPlaylistSummary.id] ?? []).slice(0, 3);
      if (top3.length > 0) {
        sonicPlayerRef.current?.preloadSongsBatch?.(top3);
      }
      return;
    }

    if (centerView === 'room') {
      const top3 = roomLiveSongs.slice(0, 3);
      if (top3.length > 0) {
        sonicPlayerRef.current?.preloadSongsBatch?.(top3);
      }
      return;
    }

    if (centerView === 'search') {
      const targetList =
        searchResultsTab === 'songs' ? searchResultsSongs : newReleasesSongs;
      const top3 = targetList.slice(0, 3);
      if (top3.length > 0) {
        sonicPlayerRef.current?.preloadSongsBatch?.(top3);
      }
      return;
    }

    if (centerView === 'lobby') {
      const batch: LiveBeatsSong[] = [];
      const seenKeys = new Set<string>();
      const pushUnique = (song: LiveBeatsSong | undefined) => {
        if (!song || !song.title || !song.artist) return;
        const k = `${song.artist.toLowerCase()}::${song.title.toLowerCase()}`;
        if (seenKeys.has(k)) return;
        seenKeys.add(k);
        batch.push(song);
      };

      if (trendingSongs[0]) {
        pushUnique(trendingSongs[0]);
      }

      for (const s of newReleasesSongs.slice(0, 3)) {
        pushUnique(s);
      }

      for (const card of HERO_MUSIC_CARDS) {
        const trendingMatch = trendingSongs.find((s) => s.room === card.roomKey);
        if (trendingMatch) {
          pushUnique(trendingMatch);
          continue;
        }
        const curatedMatch = sonicQueue.find(
          (t) =>
            (card.sonicTrackId && t.id === card.sonicTrackId) ||
            t.roomKey === card.roomKey
        );
        if (curatedMatch && !curatedMatch.collection?.includes('Free Library')) {
          pushUnique({
            id: `room-starter-${card.roomKey}`,
            title: curatedMatch.title,
            artist: curatedMatch.artist,
            room: card.roomKey,
            vibe: 'Soul',
            cover_url: curatedMatch.artworkUrl || card.image,
            youtube_id: curatedMatch.youtubeVideoId,
            sourceProvider: 'curated',
            rankScore: 100,
          });
        }
      }

      if (batch.length > 0) {
        sonicPlayerRef.current?.preloadSongsBatch?.(batch.slice(0, 8));
      }
    }
  }, [
    activeVaultPlaylistSummary,
    centerView,
    newReleasesSongs,
    roomLiveSongs,
    searchResultsSongs,
    searchResultsTab,
    sonicQueue,
    trendingSongs,
    vaultPlaylistTracksById,
  ]);

  // Reset room live page when switching rooms
  useEffect(() => {
    setRoomLivePage(1);
  }, [activeRoom]);

  // Fetch Live Room Trending (20/page, instant from cache + server or browser API fallback)
  useEffect(() => {
    if (centerView !== 'room') return;
    const controller = new AbortController();
    const cachedRoom = getCachedLiveRoom(activeRoom, roomLivePage);
    if (cachedRoom?.songs?.length) {
      setRoomLiveSongs(cachedRoom.songs);
      setRoomLiveTotalPages(Math.max(1, cachedRoom.totalPages || 1));
      setRoomLiveTotal(cachedRoom.total || 0);
      setRoomLiveLoading(false);
    } else {
      setRoomLiveLoading(true);
    }

    getRoomSongsInBrowser(activeRoom, roomLivePage, 20)
      .then((data) => {
        if (controller.signal.aborted || !data) return;
        const songs = Array.isArray(data.songs) ? data.songs : [];
        setRoomLiveSongs(songs);
        setRoomLiveTotalPages(Math.max(1, data.totalPages || 1));
        setRoomLiveTotal(data.total || songs.length);
        if (songs.length > 0) {
          setCachedLiveRoom(activeRoom, roomLivePage, data);
        }
      })
      .catch(() => {
        // keep current cached/curated shelves visible
      })
      .finally(() => {
        if (!controller.signal.aborted) setRoomLiveLoading(false);
      });
    return () => controller.abort();
  }, [activeRoom, centerView, roomLivePage]);

  // Debounced live global search (300ms, 100% browser CORS-safe iTunes + Audius + Jamendo + Deezer + Piped + Catalog)
  useEffect(() => {
    setSearchPage(1);
  }, [searchQuery]);

  useEffect(() => {
    const cleanQ = searchQuery.trim();
    if (cleanQ.length < 2) {
      setLiveSearchData(null);
      setLiveSearchLoading(false);
      return;
    }

    const cached = getCachedGlobalSearch(cleanQ, searchPage);
    if (cached?.songs?.length) {
      setLiveSearchData(cached);
      setLiveSearchLoading(false);
      sonicPlayerRef.current?.preloadSongsBatch?.(cached.songs.slice(0, 2));
      return;
    }

    const controller = new AbortController();
    setLiveSearchLoading(true);
    const timer = window.setTimeout(() => {
      searchMusicInBrowser(cleanQ, searchPage, 20, controller.signal)
        .then((data) => {
          if (controller.signal.aborted || !data) return;
          setLiveSearchData(data);
          if (data.songs.length > 0) {
            setCachedGlobalSearch(cleanQ, searchPage, data);
            sonicPlayerRef.current?.preloadSongsBatch?.(data.songs.slice(0, 2));
          }
        })
        .catch(() => {
          // non-blocking
        })
        .finally(() => {
          if (!controller.signal.aborted) setLiveSearchLoading(false);
        });
    }, 300);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [searchPage, searchQuery]);

  // Daily "NEW THIS WEEK — HUGE LIST" initial load (24h cached + pure browser live update)
  useEffect(() => {
    const controller = new AbortController();
    const cachedPage1 = getCachedNewReleases(1);
    if (cachedPage1?.songs?.length) {
      setNewReleasesSongs((prev) => (prev.length === 0 ? cachedPage1.songs : prev));
      setNewReleasesTotal(cachedPage1.total || cachedPage1.songs.length);
      setNewReleasesHasMore(Boolean(cachedPage1.hasMore));
      setNewReleasesLoading(false);
    } else {
      setNewReleasesLoading(true);
    }

    getNewReleasesInBrowser(1, 20)
      .then((data) => {
        if (!data || controller.signal.aborted) return;
        const incoming = Array.isArray(data.songs) ? data.songs : [];
        if (incoming.length > 0) {
          setNewReleasesSongs((prev) => {
            if (prev.length > 20) return prev;
            return incoming;
          });
          setNewReleasesTotal(data.total || incoming.length);
          setNewReleasesHasMore(Boolean(data.hasMore));
          setCachedNewReleases(1, data);
        }
      })
      .catch(() => {
        // non-blocking
      })
      .finally(() => {
        if (!controller.signal.aborted) setNewReleasesLoading(false);
      });

    return () => controller.abort();
  }, []);

  const handleLoadMoreNewReleases = useCallback(async () => {
    if (newReleasesLoadingMore || !newReleasesHasMore) return;
    const nextPage = newReleasesPage + 1;
    setNewReleasesLoadingMore(true);

    try {
      let data = getCachedNewReleases(nextPage);
      if (!data?.songs?.length) {
        data = await getNewReleasesInBrowser(nextPage, 20);
        if (data?.songs?.length) {
          setCachedNewReleases(nextPage, data);
        }
      }
      if (data?.songs?.length) {
        setNewReleasesSongs((prev) => {
          const seen = new Set(prev.map((s) => s.id));
          const novel = data!.songs.filter((s) => !seen.has(s.id));
          return [...prev, ...novel];
        });
        setNewReleasesPage(nextPage);
        setNewReleasesTotal(data.total || 0);
        setNewReleasesHasMore(Boolean(data.hasMore));
      } else {
        setNewReleasesHasMore(false);
      }
    } catch {
      // ignore transient network error so user can retry
    } finally {
      setNewReleasesLoadingMore(false);
    }
  }, [newReleasesHasMore, newReleasesLoadingMore, newReleasesPage]);

  const openSearchResultsPage = useCallback(
    async (rawQuery: string, tabOverride: 'songs' | 'new-releases' = 'songs') => {
      const cleanQ = rawQuery.trim();
      setSearchOpen(false);
      setSearchResultsTab(tabOverride);
      setCenterView('search');
      centerScrollRef.current?.scrollTo({ top: 0, behavior: 'smooth' });

      if (!cleanQ) {
        setSubmittedSearchQuery('');
        setSearchResultsSongs([]);
        setSearchResultsPage(1);
        setSearchResultsTotal(0);
        setSearchResultsHasMore(false);
        return;
      }

      setSubmittedSearchQuery(cleanQ);
      setSearchResultsPage(1);

      const cached =
        (liveSearchData?.query.toLowerCase() === cleanQ.toLowerCase() &&
        liveSearchData.page === 1
          ? liveSearchData
          : null) || getCachedGlobalSearch(cleanQ, 1);

      if (cached?.songs?.length) {
        setSearchResultsSongs(cached.songs);
        setSearchResultsTotal(cached.total || cached.songs.length);
        setSearchResultsHasMore(
          typeof cached.hasMore === 'boolean'
            ? cached.hasMore
            : cached.page < cached.totalPages
        );
        setSearchResultsLoading(false);
        return;
      }

      setSearchResultsLoading(true);
      try {
        const data = await searchMusicInBrowser(cleanQ, 1, 20);
        const songs = Array.isArray(data.songs) ? data.songs : [];
        setSearchResultsSongs(songs);
        setSearchResultsTotal(data.total || songs.length);
        setSearchResultsHasMore(
          typeof data.hasMore === 'boolean'
            ? data.hasMore
            : data.page < data.totalPages
        );
        setLiveSearchData(data);
        if (songs.length > 0) {
          setCachedGlobalSearch(cleanQ, 1, data);
          sonicPlayerRef.current?.preloadSongsBatch?.(songs.slice(0, 3));
        }
      } catch {
        setSearchResultsSongs([]);
      } finally {
        setSearchResultsLoading(false);
      }
    },
    [liveSearchData]
  );

  const handleLoadMoreSearchResults = useCallback(async () => {
    const cleanQ = submittedSearchQuery.trim();
    if (!cleanQ || searchResultsLoadingMore || !searchResultsHasMore) return;
    const nextPage = searchResultsPage + 1;
    setSearchResultsLoadingMore(true);

    try {
      let data = getCachedGlobalSearch(cleanQ, nextPage);
      if (!data?.songs?.length) {
        data = await searchMusicInBrowser(cleanQ, nextPage, 20);
        if (data?.songs?.length) {
          setCachedGlobalSearch(cleanQ, nextPage, data);
        }
      }
      if (data?.songs?.length) {
        setSearchResultsSongs((prev) => {
          const seen = new Set(prev.map((s) => s.id));
          const novel = data!.songs.filter((s) => !seen.has(s.id));
          return [...prev, ...novel];
        });
        setSearchResultsPage(nextPage);
        setSearchResultsTotal(data.total || 0);
        setSearchResultsHasMore(
          typeof data.hasMore === 'boolean'
            ? data.hasMore
            : data.page < data.totalPages
        );
      } else {
        setSearchResultsHasMore(false);
      }
    } catch {
      // keep existing rows visible
    } finally {
      setSearchResultsLoadingMore(false);
    }
  }, [
    searchResultsHasMore,
    searchResultsLoadingMore,
    searchResultsPage,
    submittedSearchQuery,
  ]);

  const showPopToast = useCallback((message: string, kind: 'pop' | 'unpop') => {
    if (popToastTimerRef.current !== null) {
      window.clearTimeout(popToastTimerRef.current);
    }
    setPopToast({ id: Date.now(), message, kind });
    popToastTimerRef.current = window.setTimeout(() => {
      setPopToast(null);
      popToastTimerRef.current = null;
    }, 2600);
  }, []);

  const handlePopCuratedTrack = useCallback(
    async (
      input: CuratedTrackPopInput & { liveSong?: LiveBeatsSong; saveToDb?: boolean }
    ) => {
      if (!auth.isAuthenticated) {
        auth.openLogin('Log in to POP a song.');
        return;
      }
      if (library.popCooldownSeconds > 0) {
        showPopToast(
          `Slow down, try again in a bit (${library.popCooldownSeconds}s)`,
          'unpop'
        );
        return;
      }

      setPoppingTrackKey(input.trackKey);
      try {
        // Strictly send songTitle and artist via backend API (never userId or username).
        const res = await library.sendPop(input.title, input.artist);
        if (res.status === 'ok') {
          setRoomPopCounts((prev) => ({
            ...prev,
            [input.trackKey]: res.pop.popCount,
          }));
          setUserPoppedKeys((prev) => {
            const next = new Set(prev);
            next.add(input.trackKey);
            return next;
          });
          showPopToast(`POPPED · ${res.pop.popCount} total`, 'pop');
        } else if (res.status === 'duplicate') {
          setUserPoppedKeys((prev) => {
            const next = new Set(prev);
            next.add(input.trackKey);
            return next;
          });
          showPopToast(res.message, 'unpop');
        } else if (res.status === 'rate_limited') {
          showPopToast(res.message, 'unpop');
        } else if (res.status === 'error') {
          showPopToast(res.message, 'unpop');
        }
      } finally {
        setPoppingTrackKey((curr) => (curr === input.trackKey ? null : curr));
      }
    },
    [auth, library, showPopToast]
  );

  const handleInspectUser = useCallback(
    async (targetUsername: string) => {
      const cleanName = sanitizeBeatsUsername(targetUsername);
      if (
        leaderboardData?.currentUserProfile &&
        leaderboardData.currentUserProfile.username.toLowerCase() === cleanName.toLowerCase()
      ) {
        setInspectedUserProfile(leaderboardData.currentUserProfile);
        setProfileModalOpen(true);
        return;
      }
      try {
        const storedRaw =
          typeof window !== 'undefined'
            ? window.localStorage.getItem('anibeats_local_rewards_v1')
            : null;
        const parsed = storedRaw
          ? (JSON.parse(storedRaw) as Record<string, BeatsUserRewardProfile>)
          : {};
        const key = cleanName.toLowerCase();
        const prof: BeatsUserRewardProfile = parsed[key] ?? {
          username: cleanName,
          normalizedUsername: key,
          points: 0,
          listensCount: 0,
          videosCount: 0,
          popsCount: 0,
          approvedUploadsCount: 0,
          rank: getBeatsRankInfo(0),
          certificateIssuedAt: null,
          certificateSerial: null,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        };
        setInspectedUserProfile(prof);
        setProfileModalOpen(true);
      } catch {
        // ignore
      }
    },
    [leaderboardData]
  );

  const handleOpenCertificate = useCallback((prof: BeatsUserRewardProfile) => {
    setProfileModalOpen(false);
    setCertificateProfile(prof);
    setCertificateModalOpen(true);
  }, []);

  // Liked song IDs are derived from AnibeatsLibraryContext below once now-playing metadata is resolved.

  const canToggleGlobalPlaybackRef = useRef(false);
  const authModalOpenRef = useRef(auth.authModalMode !== null);
  authModalOpenRef.current = auth.authModalMode !== null;
  const studyModeOpenRef = useRef(studyModeOpen);
  studyModeOpenRef.current = studyModeOpen;

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setProfileMenuOpen(false);
        setSearchOpen(true);
        searchInputRef.current?.focus();
      } else if (e.key === 'Escape') {
        setSearchOpen(false);
        setProfileMenuOpen(false);
        setSonicOrbModalOpen(false);
        setMobileLiveOpen(false);
        searchInputRef.current?.blur();
      } else if (e.key === 'MediaPlayPause') {
        if (studyModeOpenRef.current || !canToggleGlobalPlaybackRef.current) return;
        e.preventDefault();
        sonicPlayerRef.current?.togglePlay();
      } else if (e.key === 'MediaTrackNext') {
        if (studyModeOpenRef.current || !canToggleGlobalPlaybackRef.current) return;
        e.preventDefault();
        sonicPlayerRef.current?.nextTrack();
      } else if (e.key === 'MediaTrackPrevious') {
        if (studyModeOpenRef.current || !canToggleGlobalPlaybackRef.current) return;
        e.preventDefault();
        sonicPlayerRef.current?.prevTrack();
      } else if (e.code === 'Space' || e.key === ' ') {
        if (
          authModalOpenRef.current ||
          studyModeOpenRef.current ||
          e.metaKey ||
          e.ctrlKey ||
          e.altKey ||
          e.repeat ||
          !canToggleGlobalPlaybackRef.current
        ) {
          return;
        }
        const target = e.target as HTMLElement | null;
        if (
          target &&
          (target.tagName === 'INPUT' ||
            target.tagName === 'TEXTAREA' ||
            target.tagName === 'SELECT' ||
            target.tagName === 'BUTTON' ||
            target.tagName === 'A' ||
            target.isContentEditable ||
            Boolean(target.closest('[contenteditable="true"], [role="textbox"], [role="button"]')))
        ) {
          return;
        }
        e.preventDefault();
        sonicPlayerRef.current?.togglePlay();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  useEffect(() => {
    const handlePointerDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (searchOpen && searchContainerRef.current && !searchContainerRef.current.contains(target)) {
        setSearchOpen(false);
      }
      if (profileMenuOpen && profileMenuRef.current && !profileMenuRef.current.contains(target)) {
        setProfileMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handlePointerDown);
    return () => document.removeEventListener('mousedown', handlePointerDown);
  }, [profileMenuOpen, searchOpen]);

  const scrollCenterTop = useCallback(() => {
    centerScrollRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const searchResults = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();

    const combinedArtists = [
      ...MODERN_RNB_ARTISTS.map((a) => ({
        id: a.id,
        name: a.name,
        subtitle: `${a.tierLabel} · ${a.soundProfile}`,
        roomKey: 'rnb' as BeatsRoomKey,
        modernArtistId: a.id,
        trackId: undefined as string | undefined,
      })),
      ...ELSEWHERE_ARTISTS.map((e) => ({
        id: e.id,
        name: e.name,
        subtitle: `${e.city}, ${e.country} · ${e.genre}`,
        roomKey: 'elsewhere' as BeatsRoomKey,
        modernArtistId: undefined as string | undefined,
        trackId: e.track.id,
      })),
      ...ON_THE_RADAR_EMERGING_VOICES.map((v) => ({
        id: v.id,
        name: v.artist,
        subtitle: `${v.origin} · ${v.genre}`,
        roomKey: 'on-the-radar' as BeatsRoomKey,
        modernArtistId: undefined as string | undefined,
        trackId: v.track.id,
      })),
    ];

    if (!q) {
      return {
        artists: combinedArtists.slice(0, 6),
        tracks: sonicQueue.slice(0, 6),
        rooms: HERO_MUSIC_CARDS,
      };
    }

    const artists = combinedArtists
      .filter((a) => `${a.name} ${a.subtitle}`.toLowerCase().includes(q))
      .slice(0, 12);

    const tracks = sonicQueue
      .filter((t) =>
        `${t.title} ${t.artist} ${t.roomLabel} ${t.collection}`
          .toLowerCase()
          .includes(q)
      )
      .slice(0, 12);

    const rooms = HERO_MUSIC_CARDS.filter((c) =>
      `${c.title} ${c.tagline} ${c.number}`.toLowerCase().includes(q)
    );

    return { artists, tracks, rooms };
  }, [searchQuery, sonicQueue]);

  const [playerSnapshot, setPlayerSnapshot] = useState<BeatsPlayerSnapshot>(() => ({
    status: 'idle',
    playbackMessage: null,
    playbackFailed: false,
    audioQuality: getSavedAudioQuality(),
    activeBitrateKbps: undefined,
    fastStartActive: false,
    isBuffering: false,
    activeMode: 'anibeats',
    positionMs: 0,
    durationMs: 0,
    shuffleEnabled: false,
    repeatMode: 'queue',
    volume: 0.85,
    muted: false,
    canSeek: false,
    artworkUrl: undefined,
    displayTitle: '',
    displayArtist: '',
    displayCollection: '',
    spotifyUrl: undefined,
    mp3Url: undefined,
    previewUrl: undefined,
    youtubeVideoId: undefined,
    failedYoutubeIds: [],
    anibeatsSource: 'none',
    canPlayAnibeats: false,
    spotifyStatus: 'external-only',
    isLocalAudioMode: false,
    trackIndex: -1,
    queueLength: sonicQueue.length,
  }));

  const failedYoutubeSet = useMemo(
    () => new Set(playerSnapshot.failedYoutubeIds),
    [playerSnapshot.failedYoutubeIds]
  );

  canToggleGlobalPlaybackRef.current = Boolean(
    activeTrackId ||
      playerSnapshot.liveSongId ||
      playerSnapshot.youtubeTrackId ||
      playerSnapshot.jamendoTrackId ||
      playerSnapshot.radarUploadId ||
      playerSnapshot.isLocalAudioMode ||
      playerSnapshot.isPodcast ||
      playerSnapshot.isAudiobook
  );

  const activeRoomMeta =
    BEATS_ROOMS.find((room) => room.key === activeRoom) ?? BEATS_ROOMS[1];

  const recordBeatsActivity = useCallback(
    async (type: 'listen' | 'video', _targetId: string) => {
      const activeUser = sanitizeBeatsUsername(beatsUsername);
      try {
        if (typeof window === 'undefined') return;
        const rawRewards = window.localStorage.getItem('anibeats_local_rewards_v1');
        const all = rawRewards
          ? (JSON.parse(rawRewards) as Record<string, BeatsUserRewardProfile>)
          : {};
        const key = activeUser.toLowerCase();
        const cur = all[key] ?? {
          username: activeUser,
          normalizedUsername: key,
          points: 0,
          listensCount: 0,
          videosCount: 0,
          popsCount: 0,
          approvedUploadsCount: 0,
          rank: getBeatsRankInfo(0),
          certificateIssuedAt: null,
          certificateSerial: null,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        };
        const nextPts = cur.points + 1;
        all[key] = {
          ...cur,
          points: nextPts,
          listensCount: cur.listensCount + (type === 'listen' ? 1 : 0),
          videosCount: cur.videosCount + (type === 'video' ? 1 : 0),
          rank: getBeatsRankInfo(nextPts),
          updatedAt: new Date().toISOString(),
        };
        window.localStorage.setItem('anibeats_local_rewards_v1', JSON.stringify(all));
        void fetchBeatsLeaderboard(activeUser);
      } catch {
        // ignore storage failure
      }
    },
    [beatsUsername, fetchBeatsLeaderboard]
  );

  useEffect(() => {
    const hasActiveSource = Boolean(
      activeTrackId ||
        playerSnapshot.liveSongId ||
        playerSnapshot.jamendoTrackId ||
        playerSnapshot.radarUploadId ||
        playerSnapshot.youtubeTrackId
    );
    if (
      hasActiveSource &&
      playerSnapshot.status === 'playing' &&
      (playerSnapshot.activeMode === 'anibeats' || playerSnapshot.activeMode === 'spotify')
    ) {
      const listenKey = playerSnapshot.liveSongId
        ? `live:${playerSnapshot.liveSongId}:${playerSnapshot.activeMode}`
        : playerSnapshot.jamendoTrackId
          ? `jamendo:${playerSnapshot.jamendoTrackId}`
          : playerSnapshot.radarUploadId
            ? `radar:${playerSnapshot.radarUploadId}`
            : playerSnapshot.youtubeTrackId
              ? `yt:${playerSnapshot.youtubeTrackId}:${playerSnapshot.activeMode}`
              : `${activeTrackId}:${playerSnapshot.activeMode}`;

      if (lastRewardedListenKeyRef.current !== listenKey) {
        lastRewardedListenKeyRef.current = listenKey;
        void recordBeatsActivity('listen', listenKey);
      }
    }
  }, [
    activeTrackId,
    playerSnapshot.activeMode,
    playerSnapshot.jamendoTrackId,
    playerSnapshot.liveSongId,
    playerSnapshot.radarUploadId,
    playerSnapshot.youtubeTrackId,
    playerSnapshot.status,
    recordBeatsActivity,
  ]);

  useEffect(() => {
    if (playerSnapshot.activeMode === 'video' && playerSnapshot.youtubeVideoId) {
      const trackKey = playerSnapshot.youtubeTrackId || activeTrackId;
      const videoKey = `video:${trackKey}:${playerSnapshot.youtubeVideoId}`;
      if (lastRewardedVideoKeyRef.current !== videoKey) {
        lastRewardedVideoKeyRef.current = videoKey;
        void recordBeatsActivity('video', videoKey);
      }
    }
  }, [
    activeTrackId,
    playerSnapshot.activeMode,
    playerSnapshot.youtubeTrackId,
    playerSnapshot.youtubeVideoId,
    recordBeatsActivity,
  ]);

  const activeUserProfile = leaderboardData?.currentUserProfile ?? null;

  // handleToggleFavorite is defined after nowPlaying metadata below.

  const handlePlayTrackId = useCallback((trackId: string) => {
    sonicPlayerRef.current?.playTrackWithMode(trackId, 'anibeats');
  }, []);

  const handlePlayTrackInMode = useCallback((trackId: string, mode: TrackPlayMode) => {
    sonicPlayerRef.current?.playTrackWithMode(trackId, mode);
  }, []);

  const handlePlayModernPlaylist = useCallback(
    (playlist: ModernRnbPlaylist) => {
      const currentInPlaylist = playlist.tracks.find((t) => t.id === activeTrackId);
      const targetTrack = currentInPlaylist ?? playlist.tracks[0];
      if (targetTrack) {
        sonicPlayerRef.current?.playTrack(targetTrack.id);
      }
    },
    [activeTrackId]
  );

  const handlePlayRoomItem = useCallback(
    (roomKey: OriginalStandardRoomKey, itemId: string) => {
      const item = OTHER_ROOMS_CONTENT[roomKey].find((entry) => entry.id === itemId);
      const currentInItem = item?.tracks.find((t) => t.id === activeTrackId);
      const targetTrack = currentInItem ?? item?.tracks[0];
      if (targetTrack) {
        sonicPlayerRef.current?.playTrack(targetTrack.id);
      }
    },
    [activeTrackId]
  );

  const activeVibeConfig =
    selectedVibe !== 'All' ? VIBE_CONFIGS[selectedVibe] : null;

  const vibeTracks = useMemo(() => {
    if (selectedVibe === 'All') return sonicQueue;
    const conf = VIBE_CONFIGS[selectedVibe];
    const primary = sonicQueue.filter((t) => getTrackVibe(t) === selectedVibe);
    const roomFallback = sonicQueue.filter(
      (t) =>
        getTrackVibe(t) !== selectedVibe &&
        conf.rooms.includes(toBeatsRoomKey(t.roomKey))
    );
    const combined = [...primary, ...roomFallback];
    return combined.length > 0 ? combined : sonicQueue.slice(0, 12);
  }, [selectedVibe, sonicQueue]);

  // Bottom player & Sonic Orb queue follows active vibe playlist when a vibe is active
  const activePlaylistQueue = useMemo(() => {
    if (selectedVibe === 'All') return sonicQueue;
    if (vibeTracks.some((t) => t.id === activeTrackId)) return vibeTracks;
    const active = sonicQueue.find((t) => t.id === activeTrackId);
    return active ? [active, ...vibeTracks] : vibeTracks;
  }, [activeTrackId, selectedVibe, sonicQueue, vibeTracks]);

  const vibeArtists = useMemo(() => {
    if (selectedVibe === 'All') return [];
    const allowedRooms = new Set(VIBE_CONFIGS[selectedVibe].rooms);
    const list: {
      id: string;
      name: string;
      subtitle: string;
      roomKey: BeatsRoomKey;
      modernArtistId?: string;
      trackId?: string;
    }[] = [];

    if (allowedRooms.has('rnb')) {
      MODERN_RNB_ARTISTS.slice(0, 8).forEach((a) => {
        list.push({
          id: `modern-${a.id}`,
          name: a.name,
          subtitle: `${a.tierLabel} · Modern R&B`,
          roomKey: 'rnb',
          modernArtistId: a.id,
        });
      });
    }
    if (allowedRooms.has('elsewhere')) {
      ELSEWHERE_ARTISTS.slice(0, 6).forEach((e) => {
        list.push({
          id: `elsewhere-${e.id}`,
          name: e.name,
          subtitle: `${e.city}, ${e.country} · ${e.genre}`,
          roomKey: 'elsewhere',
          trackId: e.track.id,
        });
      });
    }
    if (allowedRooms.has('on-the-radar')) {
      ON_THE_RADAR_EMERGING_VOICES.forEach((v) => {
        list.push({
          id: `radar-${v.id}`,
          name: v.artist,
          subtitle: `${v.origin} · ${v.genre}`,
          roomKey: 'on-the-radar',
          trackId: v.track.id,
        });
      });
    }
    // Standard room artists matching this vibe
    vibeTracks.slice(0, 10).forEach((t) => {
      if (!list.some((x) => x.name.toLowerCase() === t.artist.toLowerCase())) {
        list.push({
          id: `track-artist-${t.id}`,
          name: t.artist,
          subtitle: `${t.roomLabel} · ${t.title}`,
          roomKey: toBeatsRoomKey(t.roomKey),
          trackId: t.id,
        });
      }
    });
    return list.slice(0, 9);
  }, [selectedVibe, vibeTracks]);

  useEffect(() => {
    const pending = pendingPlayAfterQueueRef.current;
    if (!pending) return;
    if (activePlaylistQueue.some((t) => t.id === pending.id)) {
      pendingPlayAfterQueueRef.current = null;
      sonicPlayerRef.current?.playTrackWithMode(pending.id, pending.mode);
    }
  }, [activePlaylistQueue]);

  const enterRoom = useCallback(
    (roomKey: BeatsRoomKey, initialTab: RoomTabKey = 'shelves') => {
      setActiveRoom(roomKey);
      setRoomTab(initialTab);
      setCenterView('room');
      setMobileSidebarOpen(false);
      scrollCenterTop();
    },
    [scrollCenterTop]
  );

  const goToLobby = useCallback(() => {
    setSelectedVibe('All');
    setCenterView('lobby');
    setMobileSidebarOpen(false);
    scrollCenterTop();
  }, [scrollCenterTop]);

  const handleSelectVibe = useCallback(
    (vibeKey: ActiveVibeKey) => {
      if (selectedVibe === vibeKey) {
        // Clicking the active vibe again clears the filter back to Lobby
        setSelectedVibe('All');
        setCenterView('lobby');
        return;
      }

      const conf = VIBE_CONFIGS[vibeKey];
      const primary = sonicQueue.filter((t) => getTrackVibe(t) === vibeKey);
      const fallback = sonicQueue.filter(
        (t) =>
          getTrackVibe(t) !== vibeKey &&
          conf.rooms.includes(toBeatsRoomKey(t.roomKey))
      );
      const topTrack = primary[0] ?? fallback[0] ?? sonicQueue[0];

      setSelectedVibe(vibeKey);
      setCenterView('vibe');
      setMobileSidebarOpen(false);
      scrollCenterTop();

      if (topTrack) {
        if (playerSnapshot.status === 'playing') {
          pendingPlayAfterQueueRef.current = {
            id: topTrack.id,
            mode: playerSnapshot.activeMode,
          };
          setActiveTrackId(topTrack.id);
        } else {
          setActiveTrackId(topTrack.id);
        }
      }
    },
    [playerSnapshot.activeMode, playerSnapshot.status, scrollCenterTop, selectedVibe, sonicQueue]
  );

  const handleOpenStudyMode = useCallback(() => {
    setMobileSidebarOpen(false);
    setMobileLiveOpen(false);
    setProfileMenuOpen(false);
    sonicPlayerRef.current?.pauseAll();
    if (vibeProfileRef.current.rules.studyModeAutoSwitchEnabled) {
      persistVibeProfile({
        ...vibeProfileRef.current,
        activeName: 'My Study Rain',
        activeSliders: { ...STUDY_MODE_VIBE_SLIDERS },
        activeBackground: 'rainy-window',
        updatedAt: new Date().toISOString(),
      });
      setVibeStatusBanner('Study Mode rule active · Switched VIBE LAB to Focus 90 · Chill 80');
      void fetchVibeMixApi({
        sliders: STUDY_MODE_VIBE_SLIDERS,
        username: beatsUsername,
        limit: 20,
      })
        .then((res) => {
          registerVibeSongsMeta(res.songs);
          setVibeSongs(res.songs);
          setVibeDominantStyles(res.dominantStyles);
          vibeNextSeedRef.current = res.nextSeed;
        })
        .catch(() => {});
    }
    setStudyModeOpen(true);
  }, [beatsUsername, persistVibeProfile, registerVibeSongsMeta]);

  const handleDailyDropToggle = useCallback(() => {
    sonicPlayerRef.current?.playTrackWithMode(DAILY_DROP_TRACK.id, 'anibeats');
  }, []);

  const totalCuratedPopCount = auth.isAuthenticated ? library.popsTotalElements : 0;

  const isCurrentPlaying = playerSnapshot.status === 'playing';
  const isCurrentPaused = playerSnapshot.status === 'paused';
  const isTrackActiveState = (trackId: string) =>
    activeTrackId === trackId && (isCurrentPlaying || isCurrentPaused);
  const isDailyDropPlaying =
    activeTrackId === DAILY_DROP_TRACK.id && isCurrentPlaying;
  const isDailyDropHighlighted = isTrackActiveState(DAILY_DROP_TRACK.id);

  const currentTrackObj = useMemo<SonicTrackItem | undefined>(
    () => (activeTrackId ? sonicQueue.find((t) => t.id === activeTrackId) : undefined),
    [activeTrackId, sonicQueue]
  );

  const isCustomAudioActive = Boolean(
    playerSnapshot.liveSongId ||
      playerSnapshot.jamendoTrackId ||
      playerSnapshot.radarUploadId ||
      playerSnapshot.youtubeTrackId ||
      playerSnapshot.isPodcast ||
      playerSnapshot.isLocalAudioMode
  );
  const hasSelectedSong = Boolean(isCustomAudioActive || currentTrackObj);

  const nowPlayingTrackKey =
    playerSnapshot.podcastEpisode?.id ||
    playerSnapshot.liveSongId ||
    playerSnapshot.youtubeTrackId ||
    playerSnapshot.jamendoTrackId ||
    playerSnapshot.radarUploadId ||
    activeTrackId;
  const nowPlayingTitle = hasSelectedSong
    ? isCustomAudioActive
      ? playerSnapshot.displayTitle
      : currentTrackObj?.title ?? playerSnapshot.displayTitle
    : '';
  const nowPlayingArtist = hasSelectedSong
    ? isCustomAudioActive
      ? playerSnapshot.displayArtist
      : currentTrackObj?.artist ?? playerSnapshot.displayArtist
    : '';
  const nowPlayingCover = hasSelectedSong
    ? isCustomAudioActive
      ? playerSnapshot.artworkUrl || ''
      : currentTrackObj?.artworkUrl ||
        ROOM_COVER_MAP[toBeatsRoomKey(currentTrackObj?.roomKey)] ||
        playerSnapshot.artworkUrl ||
        ''
    : '';

  const isNowPlayingSong = Boolean(
    hasSelectedSong &&
      !playerSnapshot.isPodcast &&
      !playerSnapshot.isAudiobook &&
      nowPlayingTitle.trim() &&
      nowPlayingArtist.trim()
  );

  const currentSongMeta = useMemo<SongMetadataInput | null>(() => {
    if (!isNowPlayingSong) return null;
    return {
      songTitle: nowPlayingTitle,
      artist: nowPlayingArtist,
      coverUrl: nowPlayingCover || null,
      previewUrl: playerSnapshot.previewUrl || currentTrackObj?.previewUrl || null,
      fullUrl: playerSnapshot.mp3Url || currentTrackObj?.mp3Url || null,
    };
  }, [
    isNowPlayingSong,
    nowPlayingTitle,
    nowPlayingArtist,
    nowPlayingCover,
    playerSnapshot.previewUrl,
    playerSnapshot.mp3Url,
    currentTrackObj,
  ]);

  const favoriteIds = useMemo<string[]>(() => {
    if (!auth.isAuthenticated || library.likedKeySet.size === 0) return [];
    const matchedIds = new Set<string>();
    const check = (id: string | undefined, title: string | undefined, artist: string | undefined) => {
      if (!id || !title || !artist) return;
      if (library.likedKeySet.has(normalizeSongKey(title, artist))) {
        matchedIds.add(id);
      }
    };

    for (const t of sonicQueue) check(t.id, t.title, t.artist);
    for (const s of trendingSongs) check(s.id, s.title, s.artist);
    for (const s of searchResultsSongs) check(s.id, s.title, s.artist);
    for (const s of newReleasesSongs) check(s.id, s.title, s.artist);
    if (liveSearchData?.songs) {
      for (const s of liveSearchData.songs) check(s.id, s.title, s.artist);
    }
    for (const s of roomLiveSongs) check(s.id, s.title, s.artist);
    for (const s of vibeSongs) check(s.id, s.title, s.artist);
    for (const list of Object.values(vaultPlaylistTracksById)) {
      for (const s of list) check(s.id, s.title, s.artist);
    }
    for (const e of ELSEWHERE_ARTISTS) check(e.track.id, e.track.title, e.track.artist);
    for (const v of ON_THE_RADAR_EMERGING_VOICES) check(v.track.id, v.track.title, v.track.artist);
    if (isNowPlayingSong && nowPlayingTrackKey) {
      check(nowPlayingTrackKey, nowPlayingTitle, nowPlayingArtist);
    }
    if (isNowPlayingSong && activeTrackId) {
      check(activeTrackId, nowPlayingTitle, nowPlayingArtist);
    }
    return Array.from(matchedIds);
  }, [
    auth.isAuthenticated,
    library.likedKeySet,
    sonicQueue,
    trendingSongs,
    searchResultsSongs,
    newReleasesSongs,
    liveSearchData,
    roomLiveSongs,
    vibeSongs,
    vaultPlaylistTracksById,
    isNowPlayingSong,
    nowPlayingTrackKey,
    activeTrackId,
    nowPlayingTitle,
    nowPlayingArtist,
  ]);

  const resolveTrackMetaById = useCallback(
    (trackId: string): SongMetadataInput | null => {
      const id = trackId.trim();
      if (
        isNowPlayingSong &&
        (!id ||
          id === nowPlayingTrackKey ||
          id === activeTrackId ||
          id === playerSnapshot.liveSongId ||
          id === playerSnapshot.youtubeTrackId ||
          id === playerSnapshot.jamendoTrackId ||
          id === playerSnapshot.radarUploadId)
      ) {
        return currentSongMeta;
      }
      if (!id) return null;

      const fromQueue = sonicQueue.find((t) => t.id === id);
      if (fromQueue) {
        return {
          songTitle: fromQueue.title,
          artist: fromQueue.artist,
          coverUrl: fromQueue.artworkUrl || null,
          previewUrl: fromQueue.previewUrl || null,
          fullUrl: fromQueue.mp3Url || null,
        };
      }

      const livePools: LiveBeatsSong[][] = [
        trendingSongs,
        searchResultsSongs,
        newReleasesSongs,
        liveSearchData?.songs ?? [],
        roomLiveSongs,
        vibeSongs,
        ...Object.values(vaultPlaylistTracksById),
      ];
      for (const pool of livePools) {
        const found = pool.find((s) => s.id === id);
        if (found) {
          return {
            songTitle: found.title,
            artist: found.artist,
            coverUrl: found.cover_url || null,
            previewUrl: found.preview_url || null,
            fullUrl: found.audio_url || null,
          };
        }
      }

      const fromElsewhere = ELSEWHERE_ARTISTS.find((e) => e.track.id === id);
      if (fromElsewhere) {
        return {
          songTitle: fromElsewhere.track.title,
          artist: fromElsewhere.track.artist,
        };
      }
      const fromRadar = ON_THE_RADAR_EMERGING_VOICES.find((v) => v.track.id === id);
      if (fromRadar) {
        return {
          songTitle: fromRadar.track.title,
          artist: fromRadar.track.artist,
        };
      }
      const fromLiked = library.likedSongs.find((s) => s.id === id);
      if (fromLiked) {
        return {
          songTitle: fromLiked.songTitle,
          artist: fromLiked.artist,
          coverUrl: fromLiked.coverUrl,
          previewUrl: fromLiked.previewUrl,
          fullUrl: fromLiked.fullUrl,
        };
      }
      const fromPlaylist = library.activePlaylist?.songs.find((s) => s.id === id);
      if (fromPlaylist) {
        return {
          songTitle: fromPlaylist.songTitle,
          artist: fromPlaylist.artist,
          coverUrl: fromPlaylist.coverUrl,
        };
      }
      return null;
    },
    [
      isNowPlayingSong,
      nowPlayingTrackKey,
      activeTrackId,
      playerSnapshot.liveSongId,
      playerSnapshot.youtubeTrackId,
      playerSnapshot.jamendoTrackId,
      playerSnapshot.radarUploadId,
      currentSongMeta,
      sonicQueue,
      trendingSongs,
      searchResultsSongs,
      newReleasesSongs,
      liveSearchData,
      roomLiveSongs,
      vibeSongs,
      vaultPlaylistTracksById,
      library.likedSongs,
      library.activePlaylist,
    ]
  );

  const handleToggleFavorite = useCallback(
    (trackId: string, fallbackMeta?: SongMetadataInput) => {
      if (!auth.isAuthenticated) {
        auth.openLogin('Log in to like and save songs.');
        return;
      }
      const meta = resolveTrackMetaById(trackId) ?? fallbackMeta ?? null;
      if (!meta) return;
      void library.toggleLikeSong(meta).then((res) => {
        if (!res.ok && res.reason === 'error' && res.message) {
          showPopToast(res.message, 'unpop');
        }
      });
    },
    [auth, library, resolveTrackMetaById, showPopToast]
  );

  const playSongByMetadata = useCallback(
    (song: SongMetadataInput, queue?: SongMetadataInput[]) => {
      const toLiveSong = (item: SongMetadataInput, idx: number): LiveBeatsSong => {
        const key = normalizeSongKey(item.songTitle, item.artist);
        const match = sonicQueue.find((t) => normalizeSongKey(t.title, t.artist) === key);
        const safeCover = toSafeHttpUrl(item.coverUrl);
        const safeFull = toSafeHttpUrl(item.fullUrl);
        const safePreview = toSafeHttpUrl(item.previewUrl);
        return {
          id: match?.id || `lib:${key}:${idx}`,
          title: item.songTitle,
          artist: item.artist,
          cover_url:
            safeCover ||
            match?.artworkUrl ||
            (match ? ROOM_COVER_MAP[toBeatsRoomKey(match.roomKey)] : '') ||
            dailyDropCoverImg,
          room: match ? toBeatsRoomKey(match.roomKey) : 'rnb',
          vibe: match ? getTrackVibe(match) : 'Soul',
          audio_url: safeFull || match?.mp3Url,
          preview_url: safePreview || match?.previewUrl,
          youtube_id:
            match?.youtubeVideoId || findClientCatalogYoutubeId(item.songTitle, item.artist),
          spotify_url: match?.spotifyUrl,
          sourceProvider: match ? 'curated' : safeFull ? 'audius' : 'ytmusic',
          rankScore: 50,
          durationSec: match?.durationMs ? Math.round(match.durationMs / 1000) : undefined,
        };
      };

      const sourceList = queue && queue.length > 0 ? queue : [song];
      const liveQueue = sourceList.map((item, idx) => toLiveSong(item, idx));
      const targetKey = normalizeSongKey(song.songTitle, song.artist);
      const targetLive =
        liveQueue.find((item) => normalizeSongKey(item.title, item.artist) === targetKey) ??
        toLiveSong(song, 0);
      sonicPlayerRef.current?.playLiveSong(targetLive, liveQueue);
    },
    [sonicQueue]
  );

  const handlePlayPopDto = useCallback(
    (pop: PopDto) => {
      playSongByMetadata({
        songTitle: pop.songTitle,
        artist: pop.artist,
      });
    },
    [playSongByMetadata]
  );

  const triggerPopNowPlaying = useCallback(() => {
    if (!hasSelectedSong || !nowPlayingTitle || !nowPlayingArtist) return;
    const resolvedRoomKey = playerSnapshot.liveRoomKey
      ? toBeatsRoomKey(playerSnapshot.liveRoomKey)
      : currentTrackObj
        ? toBeatsRoomKey(currentTrackObj.roomKey)
        : activeRoom;
    const resolvedRoomLabel =
      BEATS_ROOMS.find((r) => r.key === resolvedRoomKey)?.label ?? activeRoomMeta.label;
    void handlePopCuratedTrack({
      trackKey: nowPlayingTrackKey,
      roomKey: resolvedRoomKey,
      roomTitle: resolvedRoomLabel,
      title: nowPlayingTitle,
      artist: nowPlayingArtist,
      spotifyUrl: playerSnapshot.spotifyUrl,
      youtubeVideoId: playerSnapshot.youtubeVideoId,
      mp3Url: playerSnapshot.mp3Url,
      coverImage: nowPlayingCover,
    });
  }, [
    hasSelectedSong,
    nowPlayingTitle,
    nowPlayingArtist,
    playerSnapshot.liveRoomKey,
    playerSnapshot.spotifyUrl,
    playerSnapshot.youtubeVideoId,
    playerSnapshot.mp3Url,
    currentTrackObj,
    activeRoom,
    activeRoomMeta.label,
    handlePopCuratedTrack,
    nowPlayingTrackKey,
    nowPlayingCover,
  ]);

  const isAudioOnlyNowPlaying = Boolean(
    playerSnapshot.jamendoTrackId ||
      playerSnapshot.radarUploadId ||
      playerSnapshot.isPodcast
  );
  const nowPlayingIsPreview = Boolean(
    hasSelectedSong &&
      !isAudioOnlyNowPlaying &&
      (playerSnapshot.exactFullNotFound ||
        playerSnapshot.anibeatsSource === 'spotify-preview' ||
        (playerSnapshot.activeMode === 'spotify' && Boolean(playerSnapshot.previewUrl)) ||
        (!playerSnapshot.mp3Url &&
          !playerSnapshot.youtubeVideoId &&
          Boolean(playerSnapshot.previewUrl || currentTrackObj?.previewUrl)))
  );
  const nowPlayingIsFull = Boolean(
    hasSelectedSong &&
      !nowPlayingIsPreview &&
      (isAudioOnlyNowPlaying ||
        playerSnapshot.isLocalAudioMode ||
        playerSnapshot.anibeatsSource === 'mp3' ||
        playerSnapshot.anibeatsSource === 'youtube-audio' ||
        playerSnapshot.activeMode === 'video' ||
        Boolean(
          playerSnapshot.mp3Url ||
            playerSnapshot.youtubeVideoId ||
            currentTrackObj?.mp3Url ||
            (isValidYtId(currentTrackObj?.youtubeVideoId) &&
              !failedYoutubeSet.has(currentTrackObj.youtubeVideoId.trim()))
        ))
  );
  const nowPlayingSpotifyUrl =
    (playerSnapshot.spotifyUrl && playerSnapshot.spotifyUrl.startsWith('https://')
      ? playerSnapshot.spotifyUrl
      : undefined) ||
    `https://open.spotify.com/search/${encodeURIComponent(
      `${nowPlayingArtist} ${nowPlayingTitle}`.trim()
    )}`;

  const isNowPlayingVideoExpanded = Boolean(
    hasSelectedSong &&
      !isAudioOnlyNowPlaying &&
      playerSnapshot.activeMode === 'video' &&
      playerSnapshot.youtubeVideoId &&
      !sonicOrbModalOpen &&
      !studyModeOpen
  );

  const prevModeForDrawerRef = useRef<TrackPlayMode>(playerSnapshot.activeMode);
  useEffect(() => {
    const prev = prevModeForDrawerRef.current;
    prevModeForDrawerRef.current = playerSnapshot.activeMode;
    if (
      prev !== 'video' &&
      playerSnapshot.activeMode === 'video' &&
      playerSnapshot.youtubeVideoId &&
      typeof window !== 'undefined' &&
      window.innerWidth < 1280
    ) {
      setMobileLiveOpen(true);
    }
  }, [playerSnapshot.activeMode, playerSnapshot.youtubeVideoId]);

  useEffect(() => {
    if (!isNowPlayingVideoExpanded) {
      setVideoHostRect(null);
      return;
    }

    let scheduledRafId: number | null = null;
    let prevWindowWidth = typeof window !== 'undefined' ? window.innerWidth : 1280;

    const measureNow = () => {
      scheduledRafId = null;
      const candidates = [mobileNowPlayingMediaRef.current, desktopNowPlayingMediaRef.current].filter(
        (el): el is HTMLDivElement => Boolean(el)
      );
      for (const el of candidates) {
        const rect = el.getBoundingClientRect();
        if (rect.width > 40 && rect.height > 40) {
          setVideoHostRect((prev) => {
            if (
              prev &&
              Math.abs(prev.top - rect.top) < 0.5 &&
              Math.abs(prev.left - rect.left) < 0.5 &&
              Math.abs(prev.width - rect.width) < 0.5 &&
              Math.abs(prev.height - rect.height) < 0.5
            ) {
              return prev;
            }
            return {
              top: rect.top,
              left: rect.left,
              width: rect.width,
              height: rect.height,
            };
          });
          return;
        }
      }
      setVideoHostRect((prev) => (prev === null ? prev : null));
    };

    const scheduleRectUpdate = () => {
      if (scheduledRafId !== null) return;
      scheduledRafId = window.requestAnimationFrame(measureNow);
    };

    const handleResize = () => {
      const nextWidth = window.innerWidth;
      if (prevWindowWidth >= 1280 && nextWidth < 1280) {
        setMobileLiveOpen(true);
      }
      prevWindowWidth = nextWidth;
      scheduleRectUpdate();
    };

    measureNow();
    const timerId = window.setTimeout(scheduleRectUpdate, 140);

    const observer =
      typeof ResizeObserver !== 'undefined' ? new ResizeObserver(scheduleRectUpdate) : null;
    if (observer) {
      if (desktopNowPlayingMediaRef.current) observer.observe(desktopNowPlayingMediaRef.current);
      if (mobileNowPlayingMediaRef.current) observer.observe(mobileNowPlayingMediaRef.current);
    }
    window.addEventListener('resize', handleResize);
    window.addEventListener('scroll', scheduleRectUpdate, true);

    return () => {
      if (scheduledRafId !== null) {
        window.cancelAnimationFrame(scheduledRafId);
      }
      window.clearTimeout(timerId);
      observer?.disconnect();
      window.removeEventListener('resize', handleResize);
      window.removeEventListener('scroll', scheduleRectUpdate, true);
    };
  }, [isNowPlayingVideoExpanded, mobileLiveOpen]);

  const playingSongVibe: ActiveVibeKey | null = useMemo(
    () => (currentTrackObj ? getTrackVibe(currentTrackObj) : null),
    [currentTrackObj]
  );

  // Subtle hero wash: when playing shifts to the playing song's vibe; otherwise follows selected vibe filter
  const activeHeroWashVibe: ActiveVibeKey | null =
    isCurrentPlaying && playingSongVibe
      ? playingSongVibe
      : selectedVibe !== 'All'
        ? selectedVibe
        : null;

  const currentPopCount =
    hasSelectedSong && nowPlayingTitle && nowPlayingArtist
      ? library.getPopCount(nowPlayingTitle, nowPlayingArtist)
      : 0;
  const nowPlayingNormalizedKey =
    nowPlayingTitle.trim() && nowPlayingArtist.trim()
      ? normalizeSongKey(nowPlayingTitle, nowPlayingArtist)
      : '';
  const nowPlayingIsPopped = Boolean(
    hasSelectedSong && library.isSongPopped(nowPlayingTitle, nowPlayingArtist)
  );
  const nowPlayingIsPopping = Boolean(
    nowPlayingNormalizedKey && library.poppingSongKey === nowPlayingNormalizedKey
  );

  // Lobby 3-song strip: reflects live What's Popping events OR starter curated spotlights
  const lobbyPopOrVibeTracks = useMemo(() => {
    if (roomPopEvents.length > 0) {
      return roomPopEvents.slice(0, 3).map((ev) => {
        const matched = sonicQueue.find((t) => t.id === ev.trackKey);
        const rk = toBeatsRoomKey(ev.roomKey);
        return {
          key: ev.id,
          trackKey: ev.trackKey,
          roomKey: rk,
          roomTitle: ev.roomTitle,
          title: ev.title,
          artist: ev.artist,
          artworkUrl: ev.coverImage || matched?.artworkUrl || ROOM_COVER_MAP[rk],
          sublabel: `${ev.username} POPPED · ${formatPopTime(ev.poppedAt)}`,
          spotifyUrl: ev.spotifyUrl,
          youtubeVideoId: ev.youtubeVideoId,
          mp3Url: ev.mp3Url,
          canPlayDirect: Boolean(
            matched && (matched.mp3Url || matched.youtubeVideoId || matched.previewUrl)
          ),
        };
      });
    }

    // Starter 3 curated spotlights across rooms when no POPs logged yet
    return [
      sonicQueue.find((t) => t.id === DAILY_DROP_TRACK.id),
      sonicQueue.find((t) => t.roomKey === 'rap'),
      sonicQueue.find((t) => t.roomKey === 'african-music'),
    ]
      .filter((t): t is SonicTrackItem => Boolean(t))
      .slice(0, 3)
      .map((t) => {
        const rk = toBeatsRoomKey(t.roomKey);
        return {
          key: t.id,
          trackKey: t.id,
          roomKey: rk,
          roomTitle: t.roomLabel,
          title: t.title,
          artist: t.artist,
          artworkUrl: t.artworkUrl || ROOM_COVER_MAP[rk],
          sublabel: `${t.roomLabel} · Ready to POP`,
          spotifyUrl: t.spotifyUrl,
          youtubeVideoId: t.youtubeVideoId,
          mp3Url: t.mp3Url,
          canPlayDirect: Boolean(t.mp3Url || t.youtubeVideoId || t.previewUrl),
        };
      });
  }, [roomPopEvents, sonicQueue]);

  // Standard Room Voices roster extracted cleanly from OTHER_ROOMS_CONTENT
  const standardRoomVoices = useMemo(() => {
    if (
      activeRoom === 'rnb' ||
      activeRoom === 'elsewhere' ||
      activeRoom === 'on-the-radar'
    ) {
      return [];
    }
    const items = OTHER_ROOMS_CONTENT[activeRoom as OriginalStandardRoomKey] ?? [];
    const entries: {
      trackId: string;
      artist: string;
      trackTitle: string;
      crateTitle: string;
      durationMs: number;
      spotifyUrl: string;
      youtubeVideoId?: string;
      mp3Url?: string;
      canPlayTrack: boolean;
    }[] = [];
    for (const item of items) {
      for (const track of item.tracks) {
        entries.push({
          trackId: track.id,
          artist: track.artist,
          trackTitle: track.title,
          crateTitle: item.title,
          durationMs: track.durationMs,
          spotifyUrl: track.spotifyUrl,
          youtubeVideoId: track.youtubeVideoId,
          mp3Url: track.mp3Url,
          canPlayTrack: Boolean(track.mp3Url || track.youtubeVideoId || track.previewUrl),
        });
      }
    }
    return entries;
  }, [activeRoom]);

  // LEFT SIDEBAR: BEATS WORLD (8 Rooms as doors, Community, Study Mode)
  const renderLeftSidebar = () => (
    <div className="flex flex-col justify-between h-full gap-4">
      <div className="space-y-5 min-h-0 overflow-y-auto pr-1">
        {/* Back to Lobby Home Row */}
        <button
          type="button"
          onClick={goToLobby}
          className={`w-full flex items-center justify-between gap-2.5 px-3 py-2.5 rounded-xl text-xs font-bold cursor-pointer transition-colors border ${
            centerView === 'lobby'
              ? 'bg-[#EA843D]/15 text-[#EA843D] border-[#EA843D]/40'
              : 'bg-white/[0.03] text-zinc-200 hover:text-white hover:bg-white/[0.06] border-white/[0.07]'
          }`}
        >
          <span className="flex items-center gap-2.5">
            <Home className="w-4 h-4 shrink-0" />
            <span>BEATS Lobby</span>
          </span>
          <span className="font-data text-[10px] uppercase tracking-wider opacity-80">
            Home
          </span>
        </button>

        {/* 8 Rooms as Doors */}
        <div>
          <p className="font-data text-[10px] font-semibold uppercase tracking-[0.16em] text-zinc-500 px-2 mb-2">
            8 Room Doors
          </p>
          <nav aria-label="8 BEATS Room Doors" className="space-y-1">
            {BEATS_ROOMS.map((room) => {
              const active = centerView === 'room' && activeRoom === room.key;
              return (
                <button
                  key={room.key}
                  type="button"
                  onClick={() => enterRoom(room.key, 'shelves')}
                  className={`w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl text-left text-xs font-semibold cursor-pointer transition-colors border ${
                    active
                      ? 'bg-[#EA843D] text-[#050507] border-[#EA843D] font-bold'
                      : 'text-zinc-300 hover:text-white hover:bg-white/[0.05] border-transparent'
                  }`}
                >
                  <span className="flex items-center gap-2 min-w-0">
                    <span
                      className={`font-data text-[10px] tabular-nums shrink-0 ${
                        active ? 'text-[#050507]' : 'text-[#EA843D]'
                      }`}
                    >
                      {room.number}
                    </span>
                    <span className="truncate">{room.label}</span>
                  </span>
                  {active && <ArrowRight className="w-3 h-3 shrink-0" />}
                </button>
              );
            })}
          </nav>
        </div>

        {/* My Library */}
        <div className="pt-3 border-t border-white/[0.08]">
          <p className="font-data text-[10px] font-semibold uppercase tracking-[0.16em] text-zinc-500 px-2 mb-2">
            My Library
          </p>
          <div className="space-y-1">
            <button
              type="button"
              onClick={() => {
                setCenterView('liked');
                setMobileSidebarOpen(false);
                scrollCenterTop();
              }}
              className={`w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl text-left text-xs font-semibold cursor-pointer transition-colors border ${
                centerView === 'liked'
                  ? 'bg-[#EA843D]/15 text-[#EA843D] border-[#EA843D]/40'
                  : 'text-zinc-300 hover:text-white hover:bg-white/[0.05] border-transparent'
              }`}
            >
              <span className="flex items-center gap-2 min-w-0">
                <Heart className="w-3.5 h-3.5 text-[#EA843D] shrink-0" />
                <span className="truncate">Liked Songs</span>
              </span>
              <span className="font-data text-[11px] font-bold text-zinc-400 tabular-nums">
                {auth.isAuthenticated ? library.likedTotalElements : 0}
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                library.closePlaylist();
                setCenterView('playlists');
                setMobileSidebarOpen(false);
                scrollCenterTop();
              }}
              className={`w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl text-left text-xs font-semibold cursor-pointer transition-colors border ${
                centerView === 'playlists'
                  ? 'bg-[#EA843D]/15 text-[#EA843D] border-[#EA843D]/40'
                  : 'text-zinc-300 hover:text-white hover:bg-white/[0.05] border-transparent'
              }`}
            >
              <span className="flex items-center gap-2 min-w-0">
                <ListMusic className="w-3.5 h-3.5 text-[#0EA5FF] shrink-0" />
                <span className="truncate">My Playlists</span>
              </span>
              <span className="font-data text-[11px] font-bold text-zinc-400 tabular-nums">
                {auth.isAuthenticated ? library.playlists.length : 0}
              </span>
            </button>
          </div>
        </div>

        {/* Community */}
        <div className="pt-3 border-t border-white/[0.08]">
          <p className="font-data text-[10px] font-semibold uppercase tracking-[0.16em] text-zinc-500 px-2 mb-2">
            Community
          </p>
          <div className="space-y-1">
            <button
              type="button"
              onClick={() => {
                setCenterView('popping');
                setMobileSidebarOpen(false);
                scrollCenterTop();
              }}
              className={`w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl text-left text-xs font-semibold cursor-pointer transition-colors border ${
                centerView === 'popping'
                  ? 'bg-white/[0.1] text-white border-white/15'
                  : 'text-zinc-300 hover:text-white hover:bg-white/[0.05] border-transparent'
              }`}
            >
              <span className="flex items-center gap-2 min-w-0">
                <Flame className="w-3.5 h-3.5 text-[#EA843D] shrink-0" />
                <span className="truncate">What&apos;s Popping</span>
              </span>
              <span className="font-data text-[11px] font-bold text-[#EA843D] tabular-nums">
                {totalCuratedPopCount}
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                setCenterView('leaderboard');
                setMobileSidebarOpen(false);
                scrollCenterTop();
              }}
              className={`w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl text-left text-xs font-semibold cursor-pointer transition-colors border ${
                centerView === 'leaderboard'
                  ? 'bg-white/[0.1] text-white border-white/15'
                  : 'text-zinc-300 hover:text-white hover:bg-white/[0.05] border-transparent'
              }`}
            >
              <span className="flex items-center gap-2 min-w-0">
                <Trophy className="w-3.5 h-3.5 text-[#F5B041] shrink-0" />
                <span className="truncate">Leaderboard</span>
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                setActiveRoom('on-the-radar');
                setRoomTab('playlists');
                setCenterView('room');
                setMobileSidebarOpen(false);
                scrollCenterTop();
              }}
              className={`w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl text-left text-xs font-semibold cursor-pointer transition-colors border ${
                centerView === 'room' &&
                activeRoom === 'on-the-radar' &&
                roomTab === 'playlists'
                  ? 'bg-white/[0.1] text-white border-white/15'
                  : 'text-zinc-300 hover:text-white hover:bg-white/[0.05] border-transparent'
              }`}
            >
              <span className="flex items-center gap-2 min-w-0">
                <Upload className="w-3.5 h-3.5 text-[#0EA5FF] shrink-0" />
                <span className="truncate">Uploads</span>
              </span>
            </button>
          </div>
        </div>
      </div>

      {/* Bottom: Study Mode Launch Card */}
      <div className="pt-3 border-t border-white/[0.08] shrink-0">
        <button
          type="button"
          onClick={handleOpenStudyMode}
          className="w-full rounded-xl bg-[#0D0E14] hover:bg-[#151722] border border-white/10 hover:border-[#EA843D]/60 p-3 text-left cursor-pointer transition-colors group"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs">
              <BookOpen className="w-3.5 h-3.5 text-[#FF7A00] shrink-0" />
              <span className="bg-gradient-to-r from-[#FF7A00] to-[#FFB347] bg-clip-text text-transparent font-extrabold">
                Study Mode
              </span>
            </span>
            <span className="font-data text-[9px] font-bold uppercase tracking-[0.14em] px-1.5 py-0.5 rounded border border-[#FF7A00]/60 text-[#FF7A00] bg-transparent shrink-0">
              FOCUS
            </span>
          </div>
          <p className="text-[11px] text-zinc-400 mt-1 leading-snug">
            Rainy window focus, Beatie &amp; Study Beats
          </p>
        </button>
      </div>
    </div>
  );

  // RIGHT PANEL: LIVE + NOW PLAYING
  const renderRightPanel = (isMobileDrawer = false) => (
    <div className="flex flex-col h-full gap-4">
      {/* TOP: What's Playing Now (Big Cover / Expanded Inside-ANIBEATS Video + Play + POP) */}
      <div className="rounded-2xl bg-[#07070A] border border-white/[0.08] p-3.5 space-y-3 shrink-0 shadow-[0_18px_44px_-20px_rgba(0,0,0,0.88)]">
        <div className="flex items-center justify-between gap-2">
          <p className="font-data text-[10px] font-bold uppercase tracking-[0.16em] text-[#EA843D]">
            Now Playing
          </p>
          <button
            type="button"
            onClick={() => setSonicOrbModalOpen(true)}
            className="inline-flex items-center gap-1 text-[10px] font-semibold text-zinc-300 hover:text-[#EA843D] cursor-pointer transition-colors"
          >
            <Disc3 className="w-3 h-3" />
            <span>3D Sonic Orb</span>
          </button>
        </div>

        <div
          ref={isMobileDrawer ? mobileNowPlayingMediaRef : desktopNowPlayingMediaRef}
          className={`relative w-full rounded-xl overflow-hidden bg-[#050507] border border-white/10 flex items-center justify-center ${
            isNowPlayingVideoExpanded ? 'aspect-video' : 'aspect-square max-h-[196px]'
          }`}
        >
          {!isNowPlayingVideoExpanded && (
            <>
              {hasSelectedSong && nowPlayingCover ? (
                <img
                  src={nowPlayingCover}
                  alt={`${nowPlayingTitle} cover`}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              ) : (
                <div className="flex flex-col items-center justify-center gap-2 text-zinc-500">
                  <Disc3 className="w-10 h-10 opacity-60" aria-hidden="true" />
                  <span className="font-data text-[10px] uppercase tracking-[0.16em]">
                    Pick a song to play
                  </span>
                </div>
              )}
              <div
                aria-hidden="true"
                className="absolute inset-0 bg-gradient-to-t from-black/75 via-transparent to-transparent pointer-events-none"
              />
              {hasSelectedSong && (
                <div className="absolute top-2.5 right-2.5">
                  <CoverEqualizerBars playing={isCurrentPlaying} frozen={isCurrentPaused} />
                </div>
              )}
              <div className="absolute bottom-2.5 left-2.5 right-2.5 flex items-center justify-between gap-2">
                <span className="font-data text-[10px] font-semibold uppercase tracking-wider text-zinc-200 bg-black/70 px-2 py-0.5 rounded border border-white/10 truncate">
                  {!hasSelectedSong
                    ? 'Ready'
                    : playerSnapshot.isPodcast
                      ? playerSnapshot.displayCollection || 'Podcast'
                      : playerSnapshot.liveSongId
                        ? BEATS_ROOMS.find((r) => r.key === playerSnapshot.liveRoomKey)?.label ||
                          'Live Beats'
                        : playerSnapshot.youtubeTrackId
                          ? playerSnapshot.displayCollection?.replace(/\s*·?\s*Watch on YouTube/i, ' · YouTube') ||
                            'YouTube'
                          : playerSnapshot.jamendoTrackId
                            ? 'Free Library'
                            : playerSnapshot.radarUploadId
                              ? 'ON THE RADAR'
                              : selectedVibe !== 'All'
                                ? `${selectedVibe} · ${currentTrackObj?.roomLabel ?? 'BEATS'}`
                                : currentTrackObj?.roomLabel ?? 'BEATS'}
                </span>
                {nowPlayingIsPreview ? (
                  <span className="font-data text-[9px] font-bold uppercase tracking-wider px-2 py-0.5 rounded bg-black/80 text-[#F5B041] border border-[#F5B041]/45 shrink-0">
                    PREVIEW - 30S
                  </span>
                ) : nowPlayingIsFull ? (
                  <span className="font-data text-[9px] font-bold uppercase tracking-wider px-2 py-0.5 rounded bg-black/80 text-emerald-300 border border-emerald-500/40 shrink-0">
                    FULL SONG
                  </span>
                ) : null}
              </div>
            </>
          )}
        </div>

        <div className="min-w-0">
          <h3
            className={`text-sm font-extrabold truncate leading-snug ${
              hasSelectedSong ? 'text-white' : 'text-zinc-400'
            }`}
          >
            {hasSelectedSong ? nowPlayingTitle : 'Pick a song to play'}
          </h3>
          <p className="text-xs text-zinc-400 truncate mt-0.5">
            {hasSelectedSong ? nowPlayingArtist : 'Choose a track from any room'}
          </p>
          {nowPlayingIsPreview && (
            <div className="mt-1 space-y-0.5">
              <p className="text-[10px] font-medium text-[#F5B041] truncate">
                Exact full version not found - playing preview
              </p>
              <p className="text-[10px] text-zinc-400 truncate">
                Full version not found for exact match
              </p>
            </div>
          )}
          {hasSelectedSong &&
            nowPlayingArtist &&
            (() => {
              const lbStats = getArtistWeeklyStats(nowPlayingArtist, listenBrainzInsights);
              const listensLabel = formatWeeklyListens(lbStats.listensThisWeek);
              if (!listensLabel && lbStats.similarArtists.length === 0) return null;
              return (
                <div className="mt-1 space-y-0.5">
                  {listensLabel && (
                    <p className="font-data text-[10px] font-semibold text-[#F5B041] truncate">
                      🔥 {listensLabel} listens this week
                    </p>
                  )}
                  {lbStats.similarArtists.length > 0 && (
                    <p className="text-[10px] text-zinc-400 truncate">
                      Listeners also play: {lbStats.similarArtists.join(', ')}
                    </p>
                  )}
                </div>
              );
            })()}
        </div>

        {hasSelectedSong && (
          <div className="flex items-center gap-2 pt-1">
            {(playerSnapshot.activeMode !== 'anibeats' ||
              playerSnapshot.canPlayAnibeats ||
              playerSnapshot.isLocalAudioMode) && (
              <button
                type="button"
                onClick={() => sonicPlayerRef.current?.togglePlay()}
                className="flex-1 inline-flex items-center justify-center gap-1.5 min-h-[36px] px-3 py-1.5 rounded-xl bg-[#EA843D] hover:bg-[#F59A55] text-[#050507] text-xs font-bold cursor-pointer transition-colors"
              >
                {isCurrentPlaying ? (
                  <Pause className="w-3.5 h-3.5 fill-current" />
                ) : (
                  <Play className="w-3.5 h-3.5 fill-current" />
                )}
                <span>{isCurrentPlaying ? 'Pause' : 'Play'}</span>
              </button>
            )}

            {!playerSnapshot.isPodcast && !playerSnapshot.isAudiobook && (
              <>
                <button
                  type="button"
                  disabled={nowPlayingIsPopping || library.popCooldownSeconds > 0}
                  aria-pressed={nowPlayingIsPopped}
                  onClick={triggerPopNowPlaying}
                  className={`inline-flex items-center gap-1 min-h-[36px] px-3 py-1.5 rounded-xl border text-xs font-bold cursor-pointer transition-colors disabled:opacity-50 disabled:cursor-not-allowed ${
                    nowPlayingIsPopped
                      ? 'bg-[#EA843D] border-[#EA843D] text-[#050507]'
                      : 'bg-white/[0.06] hover:bg-[#EA843D]/20 border-white/10 hover:border-[#EA843D]/50 text-[#EA843D]'
                  }`}
                >
                  {nowPlayingIsPopping ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Flame className={`w-3.5 h-3.5 ${nowPlayingIsPopped ? 'fill-current' : ''}`} />
                  )}
                  <span>
                    {library.popCooldownSeconds > 0 ? `${library.popCooldownSeconds}s` : 'POP'}
                  </span>
                  {library.popCooldownSeconds === 0 && (
                    <span className="font-data tabular-nums">{currentPopCount}</span>
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => handleToggleFavorite(nowPlayingTrackKey)}
                  aria-pressed={library.isSongLiked(nowPlayingTitle, nowPlayingArtist)}
                  aria-label={
                    library.isSongLiked(nowPlayingTitle, nowPlayingArtist)
                      ? 'Remove current track from liked songs'
                      : 'Save current track to liked songs'
                  }
                  className={`w-9 h-9 rounded-xl border inline-flex items-center justify-center shrink-0 cursor-pointer transition-colors ${
                    library.isSongLiked(nowPlayingTitle, nowPlayingArtist)
                      ? 'bg-[#EA843D]/15 border-[#EA843D] text-[#EA843D]'
                      : 'bg-white/[0.04] border-white/10 text-zinc-400 hover:text-white'
                  }`}
                >
                  <Heart
                    className={`w-3.5 h-3.5 ${
                      library.isSongLiked(nowPlayingTitle, nowPlayingArtist) ? 'fill-current' : ''
                    }`}
                  />
                </button>

                {currentSongMeta && (
                  <AddToPlaylistButton
                    song={currentSongMeta}
                    size="md"
                    variant="box"
                    className="rounded-xl"
                  />
                )}
              </>
            )}
          </div>
        )}

        {hasSelectedSong &&
          !isAudioOnlyNowPlaying &&
          Boolean(playerSnapshot.youtubeVideoId) && (
            <div className="flex flex-wrap items-center gap-1.5 pt-1 border-t border-white/[0.06]">
              <button
                type="button"
                onClick={() =>
                  sonicPlayerRef.current?.setMode(
                    playerSnapshot.activeMode === 'video' ? 'anibeats' : 'video'
                  )
                }
                aria-pressed={playerSnapshot.activeMode === 'video'}
                className={`flex-1 inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-[10px] font-semibold cursor-pointer whitespace-nowrap transition-colors ${
                  playerSnapshot.activeMode === 'video'
                    ? 'bg-white text-[#050507] border-white font-bold'
                    : 'bg-white/[0.06] hover:bg-white/12 border-white/10 text-[#EA843D]'
                }`}
              >
                <Film className="w-3 h-3" />
                <span>
                  {playerSnapshot.activeMode === 'video' ? 'Hide Video' : 'Watch Video'}
                </span>
              </button>
            </div>
          )}
      </div>

      {/* BOTTOM: LIVE Community POP Feed */}
      <div className="flex-1 min-h-0 rounded-2xl bg-[#07070A] border border-white/[0.08] p-3.5 flex flex-col gap-3">
        <div className="flex items-center justify-between gap-2 pb-2 border-b border-white/[0.08] shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <Activity className="w-3.5 h-3.5 text-[#EA843D] shrink-0" />
            <h3 className="text-xs font-extrabold uppercase tracking-[0.12em] text-white truncate">
              Live Community
            </h3>
          </div>
          <button
            type="button"
            onClick={() => {
              setCenterView('popping');
              setMobileLiveOpen(false);
              scrollCenterTop();
            }}
            className="text-[11px] font-semibold text-[#EA843D] hover:underline shrink-0 cursor-pointer"
          >
            All ({totalCuratedPopCount})
          </button>
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto pr-1">
          <PopsFeedSection
            variant="compact"
            hasSelectedSong={isNowPlayingSong}
            nowPlayingTitle={nowPlayingTitle}
            nowPlayingArtist={nowPlayingArtist}
            currentPopCount={currentPopCount}
            onPopNowPlaying={triggerPopNowPlaying}
            onPlayPop={handlePlayPopDto}
          />
        </div>
      </div>
    </div>
  );

  return (
    <section
      id="beats-universe"
      aria-labelledby="beats-universe-heading"
      className="min-h-screen lg:h-dvh overflow-x-hidden lg:overflow-hidden bg-[#050507] text-[#F4F2EE] flex flex-col pb-[76px] lg:pb-[84px]"
    >
      {/* =================================================================
          1. TOP: FULL-WIDTH AFRICAN WOVEN PATTERN MARQUEE STRIP (BREATHES ONLY WHILE PLAYING)
         ================================================================= */}
      <div
        className={`nav-bar-hover-pause w-full h-9 bg-[#08080A] border-b border-white/[0.08] overflow-hidden relative select-none shrink-0 transition-opacity duration-500 ${
          isCurrentPlaying ? 'anibeats-pattern-playing' : 'anibeats-pattern-paused opacity-90'
        }`}
      >
        <div className="nav-marquee-track flex items-center w-max h-full">
          {[0, 1, 2, 3].map((loopIdx) => (
            <div key={loopIdx} className="flex items-center h-full">
              {BEATS_TOP_PATTERN_TILES.map((src, tileIdx) => (
                <div
                  key={`${loopIdx}-${tileIdx}`}
                  className="h-9 w-14 sm:w-16 shrink-0 border-r border-black/40 overflow-hidden"
                >
                  <img
                    src={src}
                    alt=""
                    aria-hidden="true"
                    className="w-full h-full object-cover"
                    loading="eager"
                  />
                </div>
              ))}
            </div>
          ))}
        </div>
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-gradient-to-b from-black/10 via-transparent to-black/35"
        />
      </div>

      {/* =================================================================
          2. TOP: COMMAND + VIBE HEADER BAR
         ================================================================= */}
      <header className="shrink-0 z-30 bg-[#07070A]/95 backdrop-blur-md border-b border-white/[0.08] px-3 sm:px-5 lg:px-6 py-2.5 flex flex-col gap-2">
        <div className="flex flex-wrap xl:flex-nowrap items-center justify-between gap-2.5 sm:gap-3 min-w-0">
          {/* Brand + Mobile Menu */}
          <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => setMobileSidebarOpen(true)}
              aria-label="Open BEATS room doors menu"
              className="lg:hidden w-9 h-9 rounded-lg bg-[#0D0E14] border border-white/10 text-white inline-flex items-center justify-center cursor-pointer shrink-0"
            >
              <Menu className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={goToLobby}
              className="inline-flex items-center gap-2 text-left cursor-pointer group shrink-0"
            >
              <svg
                viewBox="0 0 28 24"
                fill="none"
                aria-hidden="true"
                className="w-6 h-5 shrink-0 text-white"
              >
                <rect x="2" y="9" width="2.5" height="6" rx="1" fill="currentColor" opacity="0.55" />
                <rect x="7" y="5" width="2.5" height="14" rx="1" fill="currentColor" opacity="0.85" />
                <rect x="12" y="2" width="2.5" height="20" rx="1" fill="#EA843D" />
                <rect x="17" y="6" width="2.5" height="12" rx="1" fill="#F5B041" opacity="0.9" />
                <rect x="22" y="10" width="2.5" height="4" rx="1" fill="currentColor" opacity="0.6" />
              </svg>
              <span className="text-base sm:text-lg font-extrabold tracking-tight text-white whitespace-nowrap">
                ANI<span className="text-[#EA843D]">BEATS</span>
              </span>
            </button>

            {!isOnline && (
              <span
                role="status"
                aria-label="You are offline"
                className="inline-flex items-center gap-1.5 px-2 py-1 rounded-full bg-amber-500/15 border border-amber-500/35 text-[10px] sm:text-[11px] font-bold text-amber-200 whitespace-nowrap shrink-0"
              >
                <WifiOff className="w-3 h-3 text-[#EA843D]" aria-hidden="true" />
                <span className="hidden sm:inline">You are offline</span>
                <span className="sm:hidden">Offline</span>
              </span>
            )}
          </div>

          {/* Center: Search Bar + Responsive Horizontal Nav Strip (zero overflow on 320px-1440px+) */}
          <div className="order-3 xl:order-2 w-full xl:flex-1 min-w-0 flex flex-col xl:flex-row xl:items-center gap-2 sm:gap-2.5 max-w-5xl">
            <div ref={searchContainerRef} className="relative w-full xl:flex-1 xl:min-w-[200px] min-w-0">
              <div className="flex items-center gap-2.5 h-10 sm:h-11 px-3.5 sm:px-4 rounded-2xl bg-[#0D0E14] border border-white/15 focus-within:border-[#EA843D] transition-colors">
                <Search className="w-4 h-4 text-[#EA843D] shrink-0" aria-hidden="true" />
                <input
                  ref={searchInputRef}
                  type="search"
                  value={searchQuery}
                  onFocus={() => {
                    setSearchOpen(true);
                    setProfileMenuOpen(false);
                  }}
                  onChange={(e) => {
                    setSearchQuery(e.target.value);
                    setSearchOpen(true);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      const cleanQ = searchQuery.trim();
                      if (cleanQ) {
                        void openSearchResultsPage(cleanQ, 'songs');
                      } else {
                        void openSearchResultsPage('', 'new-releases');
                      }
                    }
                  }}
                  placeholder="Search any song, artist, new music..."
                  aria-label="Search any song, artist, new music"
                  className="w-full min-w-0 bg-transparent text-xs sm:text-sm text-white placeholder:text-zinc-400 focus:outline-none [&::-webkit-search-cancel-button]:appearance-none"
                />
                {searchQuery ? (
                  <button
                    type="button"
                    onClick={() => {
                      setSearchQuery('');
                      setLiveSearchData(null);
                      searchInputRef.current?.focus();
                    }}
                    aria-label="Clear search"
                    className="w-6 h-6 rounded-full hover:bg-white/10 text-zinc-400 hover:text-white inline-flex items-center justify-center shrink-0 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      setSearchOpen(true);
                      searchInputRef.current?.focus();
                    }}
                    aria-label="Keyboard shortcut Command K"
                    className="hidden sm:inline-flex font-data text-[10px] font-semibold text-zinc-400 px-1.5 py-0.5 rounded bg-[#050507] border border-white/10 shrink-0 cursor-pointer"
                  >
                    ⌘K
                  </button>
                )}
              </div>

              {searchOpen && (
                <div className="absolute left-0 right-0 sm:min-w-[460px] top-12 rounded-2xl bg-[#0A0C12] border border-white/10 p-3.5 shadow-[0_24px_64px_-16px_rgba(0,0,0,0.92)] z-50 max-h-[500px] overflow-y-auto">
                  <div className="flex items-center justify-between gap-2 pb-2.5 mb-2.5 border-b border-white/[0.08]">
                    <div className="flex items-center gap-1.5">
                      {(
                        [
                          {
                            id: 'all',
                            label: `All (${(liveSearchData?.total ?? searchResults.tracks.length) + searchResults.artists.length})`,
                          },
                          {
                            id: 'playlists',
                            label: `Songs (${liveSearchData?.total ?? searchResults.tracks.length})`,
                          },
                          { id: 'artists', label: `Artists (${searchResults.artists.length})` },
                        ] as const
                      ).map((tab) => (
                        <button
                          key={tab.id}
                          type="button"
                          onClick={() => setSearchFilter(tab.id)}
                          className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold cursor-pointer transition-colors ${
                            searchFilter === tab.id
                              ? 'bg-[#EA843D] text-[#050507]'
                              : 'bg-white/[0.05] text-zinc-300 hover:text-white'
                          }`}
                        >
                          {tab.label}
                        </button>
                      ))}
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      {liveSearchLoading && (
                        <Loader2 className="w-3.5 h-3.5 text-[#EA843D] animate-spin shrink-0" />
                      )}
                      {searchQuery.trim().length > 0 && (
                        <button
                          type="button"
                          onClick={() => void openSearchResultsPage(searchQuery, 'songs')}
                          className="text-[11px] font-bold text-[#EA843D] hover:underline cursor-pointer whitespace-nowrap"
                        >
                          All results →
                        </button>
                      )}
                    </div>
                  </div>

                  {searchQuery.trim().length > 0 &&
                  !liveSearchLoading &&
                  (liveSearchData?.songs.length ?? 0) === 0 &&
                  searchResults.artists.length === 0 &&
                  searchResults.tracks.length === 0 &&
                  searchResults.rooms.length === 0 ? (
                    <p className="px-2 py-5 text-xs text-zinc-400 text-center">
                      No results, try another spelling
                    </p>
                  ) : (
                    <div className="space-y-4">
                      {/* Live global catalog suggestions (<1s) */}
                      {searchQuery.trim().length > 0 &&
                        (searchFilter === 'all' || searchFilter === 'playlists') &&
                        (liveSearchData?.songs.length ?? 0) > 0 && (
                          <div>
                            <div className="flex items-center justify-between gap-2 px-2 mb-1.5">
                              <p className="font-data text-[10px] font-semibold uppercase tracking-[0.14em] text-[#EA843D]">
                                Songs ({liveSearchData!.total})
                              </p>
                              <button
                                type="button"
                                onClick={() => void openSearchResultsPage(searchQuery, 'songs')}
                                className="text-[11px] font-semibold text-zinc-300 hover:text-white cursor-pointer"
                              >
                                Open full list
                              </button>
                            </div>

                            <div className="space-y-1">
                              {liveSearchData!.songs.map((song) => {
                                const popCount = roomPopCounts[song.id] ?? 0;
                                const isCurrent = playerSnapshot.liveSongId === song.id;
                                const isPlayingThis = isCurrent && isCurrentPlaying;
                                return (
                                  <div
                                    key={song.id}
                                    className={`flex items-center justify-between gap-2.5 px-2 py-1.5 rounded-xl transition-colors ${
                                      isCurrent
                                        ? 'bg-[#140E09] border border-[#EA843D]/70'
                                        : 'hover:bg-white/[0.05]'
                                    }`}
                                  >
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setSearchOpen(false);
                                        sonicPlayerRef.current?.playLiveSong(
                                          song,
                                          liveSearchData!.songs
                                        );
                                      }}
                                      className="flex items-center gap-3 min-w-0 flex-1 text-left cursor-pointer"
                                    >
                                      <img
                                        src={toThumbnailCoverUrl(song.cover_url, 48) || song.cover_url}
                                        alt={`${song.title} cover`}
                                        width={48}
                                        height={48}
                                        loading="lazy"
                                        decoding="async"
                                        referrerPolicy="no-referrer"
                                        onError={(e) => {
                                          if (song.youtube_id) {
                                            const mq = `https://i.ytimg.com/vi/${song.youtube_id}/mqdefault.jpg`;
                                            if (e.currentTarget.src !== mq) {
                                              e.currentTarget.src = mq;
                                            }
                                          }
                                        }}
                                        className="w-11 h-11 rounded-lg object-cover bg-[#12131A] shrink-0"
                                      />
                                      <div className="min-w-0 flex-1">
                                        <p className="text-xs font-bold text-white truncate">
                                          {song.title}
                                        </p>
                                        <div className="flex items-center gap-1.5 mt-0.5 min-w-0">
                                          <span
                                            className={`font-data text-[8px] font-extrabold uppercase tracking-wider px-1 py-0.5 rounded border shrink-0 ${
                                              getSongPlaybackBadge(song, failedYoutubeSet) === 'FULL'
                                                ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                                                : 'bg-[#F5B041]/15 text-[#F5B041] border-[#F5B041]/35'
                                            }`}
                                          >
                                            {getSongPlaybackBadge(song, failedYoutubeSet) === 'FULL'
                                              ? 'FULL'
                                              : 'PREVIEW - 30S'}
                                          </span>
                                          <p className="text-[11px] text-zinc-400 truncate">
                                            {song.artist}
                                            {song.durationSec
                                              ? ` · ${Math.floor(song.durationSec / 60)}:${String(song.durationSec % 60).padStart(2, '0')}`
                                              : ''}
                                          </p>
                                        </div>
                                        {getSongPlaybackBadge(song, failedYoutubeSet) === 'PREVIEW' && (
                                          <p className="text-[10px] font-medium text-[#F5B041]/90 truncate mt-0.5">
                                            Exact full version not found - playing preview
                                          </p>
                                        )}
                                      </div>
                                    </button>

                                    <div className="flex items-center gap-1.5 shrink-0">
                                      <button
                                        type="button"
                                        aria-pressed={userPoppedKeys.has(song.id)}
                                        onClick={() =>
                                          void handlePopCuratedTrack({
                                            trackKey: song.id,
                                            roomKey: song.room,
                                            roomTitle:
                                              BEATS_ROOMS.find((r) => r.key === song.room)?.label ||
                                              'BEATS',
                                            title: song.title,
                                            artist: song.artist,
                                            spotifyUrl: song.spotify_url,
                                            youtubeVideoId: song.youtube_id,
                                            mp3Url: song.audio_url || song.preview_url,
                                            coverImage: song.cover_url,
                                            saveToDb: true,
                                            liveSong: song,
                                          })
                                        }
                                        aria-label={
                                          userPoppedKeys.has(song.id)
                                            ? `Un-POP ${song.title}`
                                            : `POP ${song.title}`
                                        }
                                        className={`inline-flex items-center gap-1 h-7 px-2 rounded-lg text-[10px] font-bold cursor-pointer border transition-colors ${
                                          userPoppedKeys.has(song.id)
                                            ? 'bg-[#EA843D] text-[#050507] border-[#EA843D]'
                                            : 'bg-white/[0.05] hover:bg-white/[0.09] text-[#EA843D] border-white/10'
                                        }`}
                                      >
                                        <Flame className="w-2.5 h-2.5" />
                                        {popCount > 0 && (
                                          <span className="font-data tabular-nums">{popCount}</span>
                                        )}
                                      </button>

                                      <button
                                        type="button"
                                        onClick={() => handleToggleFavorite(song.id)}
                                        aria-pressed={favoriteIds.includes(song.id)}
                                        aria-label={
                                          favoriteIds.includes(song.id)
                                            ? `Remove ${song.title} from liked songs`
                                            : `Like ${song.title}`
                                        }
                                        className={`w-7 h-7 rounded-lg border inline-flex items-center justify-center cursor-pointer transition-colors ${
                                          favoriteIds.includes(song.id)
                                            ? 'bg-[#EA843D]/15 border-[#EA843D] text-[#EA843D]'
                                            : 'bg-white/[0.05] border-white/10 text-zinc-400 hover:text-white'
                                        }`}
                                      >
                                        <Heart
                                          className={`w-3 h-3 ${
                                            favoriteIds.includes(song.id) ? 'fill-current' : ''
                                          }`}
                                        />
                                      </button>

                                      <AddToPlaylistButton
                                        song={{
                                          songTitle: song.title,
                                          artist: song.artist,
                                          coverUrl: song.cover_url,
                                          previewUrl: song.preview_url,
                                          fullUrl: song.audio_url,
                                        }}
                                        size="xs"
                                        variant="box"
                                        className="rounded-lg"
                                      />

                                      <button
                                        type="button"
                                        onClick={() => {
                                          setSearchOpen(false);
                                          if (isPlayingThis) {
                                            sonicPlayerRef.current?.togglePlay();
                                          } else {
                                            sonicPlayerRef.current?.playLiveSong(
                                              song,
                                              liveSearchData!.songs
                                            );
                                          }
                                        }}
                                        aria-label={
                                          isPlayingThis ? `Pause ${song.title}` : `Play ${song.title}`
                                        }
                                        className="inline-flex items-center gap-1 h-7 px-2.5 rounded-lg bg-[#EA843D] hover:bg-[#F59A55] text-[#050507] text-[11px] font-extrabold cursor-pointer"
                                      >
                                        {isPlayingThis ? (
                                          <Pause className="w-3 h-3 fill-current" />
                                        ) : (
                                          <Play className="w-3 h-3 fill-current" />
                                        )}
                                        <span>{isPlayingThis ? 'Pause' : 'Play'}</span>
                                      </button>
                                    </div>
                                  </div>
                                );
                              })}
                            </div>

                            <div className="pt-2 mt-2 border-t border-white/[0.06] flex justify-center">
                              <button
                                type="button"
                                onClick={() => void openSearchResultsPage(searchQuery, 'songs')}
                                className="w-full py-2 rounded-xl bg-white/[0.05] hover:bg-white/[0.09] text-xs font-bold text-white cursor-pointer transition-colors"
                              >
                                View all search results for &ldquo;{searchQuery.trim()}&rdquo; →
                              </button>
                            </div>
                          </div>
                        )}

                      {(searchFilter === 'all' || searchFilter === 'artists') &&
                        searchResults.artists.length > 0 && (
                          <div>
                            <p className="font-data text-[10px] font-semibold uppercase tracking-[0.14em] text-[#EA843D] px-2 mb-1.5">
                              Artists ({searchResults.artists.length})
                            </p>
                            <div className="space-y-1">
                              {searchResults.artists.map((artist) => (
                                <button
                                  key={`${artist.roomKey}-${artist.id}`}
                                  type="button"
                                  onClick={() => {
                                    setSearchOpen(false);
                                    if (artist.modernArtistId) {
                                      setRequestedArtistId(artist.modernArtistId);
                                      enterRoom('rnb', 'voices');
                                    } else {
                                      enterRoom(artist.roomKey, 'shelves');
                                      if (artist.trackId) {
                                        sonicPlayerRef.current?.ensurePlayTrack(artist.trackId);
                                      }
                                    }
                                  }}
                                  className="w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg hover:bg-white/[0.05] text-left cursor-pointer transition-colors"
                                >
                                  <div className="min-w-0">
                                    <p className="text-xs font-semibold text-white truncate">
                                      {artist.name}
                                    </p>
                                    <p className="text-[11px] text-zinc-400 truncate">
                                      {artist.subtitle}
                                    </p>
                                  </div>
                                  <span className="font-data text-[10px] uppercase tracking-wider text-[#F5B041] shrink-0">
                                    {artist.roomKey}
                                  </span>
                                </button>
                              ))}
                            </div>
                          </div>
                        )}

                      {!searchQuery.trim() &&
                        (searchFilter === 'all' || searchFilter === 'playlists') &&
                        searchResults.tracks.length > 0 && (
                          <div>
                            <p className="font-data text-[10px] font-semibold uppercase tracking-[0.14em] text-[#EA843D] px-2 mb-1.5">
                              Featured Tracks ({searchResults.tracks.length})
                            </p>
                            <div className="space-y-1">
                              {searchResults.tracks.map((track) => {
                                const canPlay = Boolean(
                                  track.mp3Url || track.youtubeVideoId || track.previewUrl
                                );
                                return (
                                  <button
                                    key={track.id}
                                    type="button"
                                    onClick={() => {
                                      setSearchOpen(false);
                                      enterRoom(toBeatsRoomKey(track.roomKey), 'shelves');
                                      if (canPlay) {
                                        sonicPlayerRef.current?.ensurePlayTrack(track.id);
                                      } else {
                                        setActiveTrackId(track.id);
                                      }
                                    }}
                                    className="w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg hover:bg-white/[0.05] text-left cursor-pointer transition-colors"
                                  >
                                    <div className="min-w-0">
                                      <p className="text-xs font-semibold text-white truncate">
                                        {track.title}
                                      </p>
                                      <p className="text-[11px] text-zinc-400 truncate">
                                        {track.artist} · {track.collection}
                                      </p>
                                    </div>
                                    {canPlay && (
                                      <Play className="w-3.5 h-3.5 text-[#EA843D] fill-current shrink-0" />
                                    )}
                                  </button>
                                );
                              })}
                            </div>
                          </div>
                        )}

                      {searchFilter === 'all' && searchResults.rooms.length > 0 && (
                        <div>
                          <p className="font-data text-[10px] font-semibold uppercase tracking-[0.14em] text-[#EA843D] px-2 mb-1.5">
                            Rooms
                          </p>
                          <div className="grid grid-cols-2 gap-1.5">
                            {searchResults.rooms.map((room) => (
                              <button
                                key={room.id}
                                type="button"
                                onClick={() => {
                                  setSearchOpen(false);
                                  enterRoom(room.roomKey, 'shelves');
                                }}
                                className="flex items-center gap-2 px-2.5 py-1.5 rounded-lg bg-white/[0.04] hover:bg-white/[0.08] text-left cursor-pointer transition-colors"
                              >
                                <span className="font-data text-[10px] font-semibold text-[#EA843D]">
                                  {room.number}
                                </span>
                                <span className="text-xs font-semibold text-white truncate">
                                  {room.title}
                                </span>
                              </button>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Primary Section Tabs — scrollable on mobile/tablet, inline on wide desktop */}
            <nav
              aria-label="BEATS primary sections"
              className="flex items-center gap-1.5 sm:gap-2 overflow-x-auto no-scrollbar max-w-full shrink-0 pb-0.5 xl:pb-0"
            >
            <button
              type="button"
              onClick={goToLobby}
              aria-current={
                centerView === 'lobby' ||
                centerView === 'vibe' ||
                centerView === 'room' ||
                centerView === 'search' ||
                centerView === 'popping' ||
                centerView === 'leaderboard'
                  ? 'page'
                  : undefined
              }
              className={`inline-flex items-center gap-2 px-3 sm:px-3.5 py-2 rounded-full border text-white whitespace-nowrap shrink-0 cursor-pointer hover:-translate-y-0.5 transition-all duration-200 ${
                centerView === 'lobby' ||
                centerView === 'vibe' ||
                centerView === 'room' ||
                centerView === 'search' ||
                centerView === 'popping' ||
                centerView === 'leaderboard'
                  ? 'bg-[#1B1F2E] border-[#EA843D]/70'
                  : 'bg-[#141620] hover:bg-[#1B1F2E] border-transparent'
              }`}
            >
              <Disc3 className="w-3.5 h-3.5 text-[#EA843D] shrink-0" aria-hidden="true" />
              <span className="flex flex-col items-start leading-none">
                <span className="text-xs font-bold tracking-wide text-white">
                  MUSIC
                </span>
                <span className="hidden md:block text-[9px] font-normal text-zinc-400 mt-0.5">
                  8 Rooms &amp; Live
                </span>
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                setCenterView('vault-home');
                scrollCenterTop();
              }}
              aria-current={
                centerView === 'vault-home' ||
                centerView === 'vault-category' ||
                centerView === 'vault-playlist'
                  ? 'page'
                  : undefined
              }
              className={`inline-flex items-center gap-2 px-3 sm:px-3.5 py-2 rounded-full border text-white whitespace-nowrap shrink-0 cursor-pointer hover:-translate-y-0.5 transition-all duration-200 ${
                centerView === 'vault-home' ||
                centerView === 'vault-category' ||
                centerView === 'vault-playlist'
                  ? 'bg-[#1B1F2E] border-[#EA843D]/70'
                  : 'bg-[#141620] hover:bg-[#1B1F2E] border-transparent'
              }`}
            >
              <Lock className="w-3.5 h-3.5 text-[#EA843D] shrink-0" aria-hidden="true" />
              <span className="flex flex-col items-start leading-none">
                <span className="text-xs font-bold tracking-wide text-white">
                  THE VAULT
                </span>
                <span className="hidden md:block text-[9px] font-normal text-zinc-400 mt-0.5">
                  World&apos;s Best Playlists
                </span>
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                setCenterView('podcasts-home');
                scrollCenterTop();
                if (!podcastHome) {
                  void loadPodcastHome();
                }
              }}
              aria-current={
                centerView === 'podcasts-home' ||
                centerView === 'podcasts-category' ||
                centerView === 'podcast-detail'
                  ? 'page'
                  : undefined
              }
              className={`inline-flex items-center gap-2 px-3 sm:px-3.5 py-2 rounded-full border text-white whitespace-nowrap shrink-0 cursor-pointer hover:-translate-y-0.5 transition-all duration-200 ${
                centerView === 'podcasts-home' ||
                centerView === 'podcasts-category' ||
                centerView === 'podcast-detail'
                  ? 'bg-[#1B1F2E] border-[#EA843D]/70'
                  : 'bg-[#141620] hover:bg-[#1B1F2E] border-transparent'
              }`}
            >
              <Mic className="w-3.5 h-3.5 text-[#EA843D] shrink-0" aria-hidden="true" />
              <span className="flex flex-col items-start leading-none">
                <span className="text-xs font-bold tracking-wide text-white">
                  PODCASTS
                </span>
                <span className="hidden lg:block text-[9px] font-normal text-zinc-400 mt-0.5">
                  Shows &amp; Stories
                </span>
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                setCenterView('vibe-lab');
                scrollCenterTop();
              }}
              aria-current={centerView === 'vibe-lab' ? 'page' : undefined}
              className={`inline-flex items-center gap-2 px-3 sm:px-3.5 py-2 rounded-full border text-white whitespace-nowrap shrink-0 cursor-pointer hover:-translate-y-0.5 transition-all duration-200 ${
                centerView === 'vibe-lab'
                  ? 'bg-[#1B1F2E] border-[#EA843D]/70'
                  : 'bg-[#141620] hover:bg-[#1B1F2E] border-transparent'
              }`}
            >
              <Sparkles className="w-3.5 h-3.5 text-[#EA843D] shrink-0" aria-hidden="true" />
              <span className="flex flex-col items-start leading-none">
                <span className="text-xs font-bold tracking-wide text-white">
                  VIBE LAB
                </span>
                <span className="hidden lg:block text-[9px] font-normal text-zinc-400 mt-0.5">
                  Infinite Live Mix
                </span>
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                setCenterView('audiobooks-home');
                scrollCenterTop();
                if (!audiobookHome || audiobookHome.activeLanguage !== activeAudiobookLanguage) {
                  void loadAudiobookHome(activeAudiobookLanguage);
                }
              }}
              aria-current={
                centerView === 'audiobooks-home' ||
                centerView === 'audiobooks-category' ||
                centerView === 'audiobook-detail' ||
                centerView === 'bestseller-detail'
                  ? 'page'
                  : undefined
              }
              className={`inline-flex items-center gap-2 px-3 sm:px-3.5 py-2 rounded-full border text-white whitespace-nowrap shrink-0 cursor-pointer hover:-translate-y-0.5 transition-all duration-200 ${
                centerView === 'audiobooks-home' ||
                centerView === 'audiobooks-category' ||
                centerView === 'audiobook-detail' ||
                centerView === 'bestseller-detail'
                  ? 'bg-[#1B1F2E] border-[#EA843D]/70'
                  : 'bg-[#141620] hover:bg-[#1B1F2E] border-transparent'
              }`}
            >
              <BookOpen className="w-3.5 h-3.5 text-[#EA843D] shrink-0" aria-hidden="true" />
              <span className="flex flex-col items-start leading-none">
                <span className="text-xs font-bold tracking-wide text-white">
                  AUDIOBOOKS
                </span>
                <span className="hidden lg:block text-[9px] font-normal text-zinc-400 mt-0.5">
                  22,300+ Free Books
                </span>
              </span>
            </button>

            <button
              type="button"
              onClick={handleOpenStudyMode}
              className="sm:hidden inline-flex items-center gap-1.5 px-3 py-2 rounded-full bg-[#141620] hover:bg-[#1B1F2E] border border-white/10 text-xs whitespace-nowrap shrink-0 cursor-pointer transition-colors"
            >
              <BookOpen className="w-3.5 h-3.5 text-[#FF7A00] shrink-0" aria-hidden="true" />
              <span className="font-bold text-[#FFB347]">STUDY</span>
            </button>
            </nav>
          </div>

          {/* Right Controls: Mobile Live Trigger + Dark Study Mode Button + Profile */}
          <div className="order-2 xl:order-3 flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setMobileLiveOpen(true)}
              className="xl:hidden inline-flex items-center gap-1.5 min-h-[36px] px-2.5 py-1.5 rounded-xl bg-[#0D0E14] border border-white/10 text-xs font-semibold text-zinc-200 whitespace-nowrap cursor-pointer"
            >
              <Activity className="w-3.5 h-3.5 text-[#EA843D]" />
              <span>Live</span>
            </button>

            <button
              type="button"
              onClick={handleOpenStudyMode}
              className="hidden sm:inline-flex items-center gap-1.5 min-h-[36px] px-3 py-1.5 rounded-xl bg-[#0D0E14] hover:bg-[#151722] border border-white/10 hover:border-[#EA843D]/60 text-xs whitespace-nowrap shrink-0 cursor-pointer transition-colors"
            >
              <BookOpen className="w-3.5 h-3.5 text-[#FF7A00] shrink-0" aria-hidden="true" />
              <span className="bg-gradient-to-r from-[#FF7A00] to-[#FFB347] bg-clip-text text-transparent font-extrabold">
                Study Mode
              </span>
              <span className="font-data text-[9px] font-bold uppercase tracking-[0.12em] px-1.5 py-0.5 rounded border border-[#FF7A00]/60 text-[#FF7A00] bg-transparent">
                FOCUS
              </span>
            </button>

          {!auth.isAuthenticated || !auth.user ? (
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => auth.openLogin()}
                className="inline-flex items-center justify-center min-h-[36px] px-3 py-1.5 rounded-xl bg-[#0D0E14] border border-white/12 hover:border-[#EA843D]/50 text-zinc-100 hover:text-white text-xs font-semibold whitespace-nowrap cursor-pointer transition-colors"
              >
                Login
              </button>
              <button
                type="button"
                onClick={() => auth.openSignup()}
                className="inline-flex items-center justify-center min-h-[36px] px-3 py-1.5 rounded-xl bg-gradient-to-r from-[#EA843D] to-[#FF6B1A] hover:brightness-110 text-[#08080A] text-xs font-bold whitespace-nowrap cursor-pointer transition-all"
              >
                Sign Up
              </button>
            </div>
          ) : (
            <div className="flex items-center gap-1.5 shrink-0">
              <div ref={profileMenuRef} className="relative">
                <button
                  type="button"
                  onClick={() => setProfileMenuOpen((prev) => !prev)}
                  aria-expanded={profileMenuOpen}
                  className="inline-flex items-center gap-2 min-h-[36px] pl-1.5 pr-3 py-1 rounded-xl bg-[#0D0E14] border border-white/10 hover:border-[#EA843D]/45 text-white text-xs font-semibold whitespace-nowrap cursor-pointer"
                >
                  <UserAvatar
                    user={auth.user}
                    size="xs"
                    isLegend={activeUserProfile?.rank.tier === 'music_legend'}
                  />
                  <span
                    title={formatUserHandle(auth.user)}
                    className={`max-w-[130px] sm:max-w-[180px] truncate ${
                      activeUserProfile?.rank.isGoldName ? 'text-[#F5B041]' : ''
                    }`}
                  >
                    {formatUserHandle(auth.user)}
                  </span>
                </button>

                {profileMenuOpen && (
                  <div className="absolute right-0 top-11 w-64 rounded-2xl bg-[#0A0C12] border border-white/10 p-3 shadow-[0_24px_64px_-16px_rgba(0,0,0,0.92)] z-50 space-y-1">
                    <div className="flex items-center gap-2.5 px-1.5 pb-2.5 mb-1 border-b border-white/[0.08]">
                      <button
                        type="button"
                        onClick={() => {
                          setProfileMenuOpen(false);
                          setAvatarPickerOpen(true);
                          avatarFileInputRef.current?.click();
                        }}
                        title="Change profile picture"
                        aria-label="Change profile picture"
                        className="group relative rounded-full shrink-0 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#EA843D]"
                      >
                        <UserAvatar
                          user={auth.user}
                          size="md"
                          isLegend={activeUserProfile?.rank.tier === 'music_legend'}
                        />
                        <span className="absolute inset-0 rounded-full bg-black/55 opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100 flex items-center justify-center transition-opacity">
                          <Camera className="w-3.5 h-3.5 text-white" />
                        </span>
                      </button>
                      <div className="min-w-0 flex-1">
                        <p
                          title={formatUserHandle(auth.user)}
                          className={`text-sm font-bold truncate ${
                            activeUserProfile?.rank.isGoldName ? 'text-[#F5B041]' : 'text-white'
                          }`}
                        >
                          {formatUserHandle(auth.user)}
                        </p>
                        <p
                          title={auth.user.email}
                          className="text-[11px] text-zinc-400 truncate"
                        >
                          {auth.user.email}
                        </p>
                        <p className="font-data text-[10px] text-zinc-500 tabular-nums mt-0.5 truncate">
                          {activeUserProfile
                            ? `${activeUserProfile.rank.title} · ${activeUserProfile.points} pts`
                            : 'Listener Profile'}
                        </p>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        setProfileMenuOpen(false);
                        setAvatarPickerOpen(true);
                      }}
                      className="w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-xs font-medium text-zinc-200 hover:bg-white/[0.05] cursor-pointer text-left"
                    >
                      <Camera className="w-3.5 h-3.5 text-[#EA843D]" />
                      <span>
                        {toSafeAvatarUrl(auth.user.avatarUrl) ? 'Change Profile Picture' : 'Add Profile Picture'}
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setProfileMenuOpen(false);
                        void handleInspectUser(auth.user?.username || beatsUsername);
                      }}
                      className="w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-xs font-medium text-zinc-200 hover:bg-white/[0.05] cursor-pointer text-left"
                    >
                      <User className="w-3.5 h-3.5 text-[#EA843D]" />
                      <span>Open Listener Profile</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setProfileMenuOpen(false);
                        setCenterView('liked');
                        scrollCenterTop();
                      }}
                      className="w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg text-xs font-medium text-zinc-200 hover:bg-white/[0.05] cursor-pointer text-left"
                    >
                      <span className="flex items-center gap-2">
                        <Heart className="w-3.5 h-3.5 text-[#EA843D]" />
                        <span>Liked Songs</span>
                      </span>
                      <span className="font-data text-[11px] text-zinc-400 tabular-nums">
                        {library.likedTotalElements}
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setProfileMenuOpen(false);
                        library.closePlaylist();
                        setCenterView('playlists');
                        scrollCenterTop();
                      }}
                      className="w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg text-xs font-medium text-zinc-200 hover:bg-white/[0.05] cursor-pointer text-left"
                    >
                      <span className="flex items-center gap-2">
                        <ListMusic className="w-3.5 h-3.5 text-[#0EA5FF]" />
                        <span>My Playlists</span>
                      </span>
                      <span className="font-data text-[11px] text-zinc-400 tabular-nums">
                        {library.playlists.length}
                      </span>
                    </button>

                    {activeUserProfile?.rank.hasCertificate && (
                      <button
                        type="button"
                        onClick={() => {
                          setProfileMenuOpen(false);
                          handleOpenCertificate(activeUserProfile);
                        }}
                        className="w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-xs font-semibold text-[#F5B041] hover:bg-white/[0.05] cursor-pointer text-left"
                      >
                        <Award className="w-3.5 h-3.5" />
                        <span>Music Legend Certificate</span>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => {
                        setProfileMenuOpen(false);
                        setQueueDrawerOpen(true);
                      }}
                      className="w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg text-xs font-medium text-zinc-200 hover:bg-white/[0.05] cursor-pointer text-left"
                    >
                      <span className="flex items-center gap-2">
                        <ListMusic className="w-3.5 h-3.5 text-zinc-400" />
                        <span>Queue &amp; Saved</span>
                      </span>
                      <span className="font-data text-[11px] text-zinc-400 tabular-nums">
                        {library.likedTotalElements}
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setProfileMenuOpen(false);
                        setCenterView('leaderboard');
                        scrollCenterTop();
                      }}
                      className="w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-xs font-medium text-zinc-200 hover:bg-white/[0.05] cursor-pointer text-left"
                    >
                      <Trophy className="w-3.5 h-3.5 text-[#F5B041]" />
                      <span>View BEATS Leaderboard</span>
                    </button>

                    <div className="pt-1 mt-1 border-t border-white/[0.08]">
                      <button
                        type="button"
                        onClick={() => {
                          setProfileMenuOpen(false);
                          void auth.logout();
                        }}
                        className="w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-xs font-semibold text-red-300 hover:bg-red-500/10 cursor-pointer text-left"
                      >
                        <LogOut className="w-3.5 h-3.5" />
                        <span>Logout</span>
                      </button>
                    </div>
                  </div>
                )}
              </div>

              <button
                type="button"
                onClick={() => {
                  setProfileMenuOpen(false);
                  void auth.logout();
                }}
                aria-label="Logout"
                className="inline-flex items-center gap-1 min-h-[36px] px-2.5 py-1.5 rounded-xl bg-[#0D0E14] border border-white/10 hover:border-red-400/50 text-zinc-300 hover:text-red-200 text-xs font-semibold whitespace-nowrap cursor-pointer transition-colors"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Logout</span>
              </button>
            </div>
          )}
        </div>
        </div>

        {/* Interactive Vibe Pills: Chill / Hype / Soul / Night Drive / Golden Hour */}
        <div
          className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pt-0.5"
          role="group"
          aria-label="Filter by vibe"
        >
          {VIBE_ORDER.map((vibeKey) => {
            const vibeConf = VIBE_CONFIGS[vibeKey];
            const active = selectedVibe === vibeKey;
            return (
              <button
                key={vibeKey}
                type="button"
                aria-pressed={active}
                onClick={() => handleSelectVibe(vibeKey)}
                className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-semibold whitespace-nowrap shrink-0 border cursor-pointer transition-all ${
                  active
                    ? 'bg-[#EA843D] text-[#050507] border-[#EA843D] font-bold'
                    : 'bg-[#0D0E14] text-zinc-300 border-white/10 hover:border-[#F5B041]/55 hover:text-white'
                }`}
              >
                <span
                  aria-hidden="true"
                  className="w-1.5 h-1.5 rounded-full shrink-0"
                  style={{
                    backgroundColor: active ? '#050507' : vibeConf.pillDot,
                  }}
                />
                <span>{vibeKey}</span>
              </button>
            );
          })}
        </div>
      </header>

      {/* =================================================================
          3. THREE-PANEL BODY: LEFT FIXED | CENTER SHORT SCROLL | RIGHT FIXED
         ================================================================= */}
      <div className="flex-1 min-h-0 flex flex-col lg:flex-row overflow-hidden">
        {/* LEFT = BEATS WORLD (Fixed Sidebar) */}
        <aside
          aria-label="BEATS World room doors and community"
          className="hidden lg:flex lg:flex-col lg:w-[232px] lg:shrink-0 lg:h-full bg-[#09080A] border-r border-white/[0.08] p-3.5"
        >
          {renderLeftSidebar()}
        </aside>

        {/* Mobile Left Sidebar Drawer */}
        {mobileSidebarOpen && (
          <div className="lg:hidden fixed inset-0 z-50 flex">
            <div
              className="fixed inset-0 bg-black/75 backdrop-blur-sm"
              onClick={() => setMobileSidebarOpen(false)}
              aria-hidden="true"
            />
            <aside className="relative z-10 w-[272px] max-w-[82vw] h-full bg-[#09080A] border-r border-white/[0.08] p-4 overflow-y-auto">
              <div className="flex justify-end mb-2">
                <button
                  type="button"
                  onClick={() => setMobileSidebarOpen(false)}
                  aria-label="Close room doors menu"
                  className="w-8 h-8 rounded-lg inline-flex items-center justify-center text-zinc-400 hover:text-white cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              {renderLeftSidebar()}
            </aside>
          </div>
        )}

        {/* CENTER = LOBBY -> ROOM (ONLY PLACE THAT SCROLLS, STAYS SHORT) */}
        <div
          ref={centerScrollRef}
          className="flex-1 min-w-0 lg:h-full overflow-y-auto overflow-x-hidden bg-[#050507] px-3 sm:px-5 lg:px-7 py-5 pb-24 lg:pb-12"
        >
          <div className="max-w-[1380px] mx-auto">
            <AnimatePresence mode="wait">
              {centerView === 'lobby' || centerView === 'vibe' ? (
                <motion.div
                  key={centerView === 'vibe' ? `center-vibe-${selectedVibe}` : 'center-lobby'}
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -4 }}
                  transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
                  className="space-y-6 pb-4"
                >
                  {/* 1) Compact Hero: Transforms for Vibe View + Audio-Reactive Tint & Globe Pulse */}
                  <div className="relative rounded-2xl bg-[#07070A] border border-white/[0.08] p-5 sm:p-7 shadow-[0_24px_64px_-26px_rgba(0,0,0,0.92)] overflow-hidden transition-colors duration-700">
                    {/* Audio-Reactive & Vibe Hero Color Wash */}
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-0 transition-opacity duration-700"
                      style={{
                        backgroundImage: activeHeroWashVibe
                          ? VIBE_CONFIGS[activeHeroWashVibe].tintBg
                          : 'radial-gradient(circle at 85% 15%, rgba(234, 132, 61, 0.08), transparent 62%)',
                      }}
                    />
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute -top-24 -right-24 w-72 h-72 rounded-full blur-3xl transition-colors duration-700"
                      style={{
                        backgroundColor: activeHeroWashVibe
                          ? VIBE_CONFIGS[activeHeroWashVibe].orbGlow
                          : 'rgba(234, 132, 61, 0.08)',
                      }}
                    />

                    <div className="relative grid grid-cols-1 lg:grid-cols-12 gap-5 items-center">
                      {/* Hero Copy */}
                      <div className="lg:col-span-7 space-y-4">
                        <div className="flex flex-wrap items-center gap-2">
                          {centerView === 'vibe' && activeVibeConfig ? (
                            <>
                              <button
                                type="button"
                                onClick={goToLobby}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white/[0.06] hover:bg-white/[0.1] border border-white/10 text-[11px] font-semibold text-white cursor-pointer"
                              >
                                <ArrowLeft className="w-3 h-3 text-[#EA843D]" />
                                <span>Lobby</span>
                              </button>
                              <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-[#EA843D]">
                                ANIBEATS · {activeVibeConfig.key.toUpperCase()} VIBE
                              </p>
                            </>
                          ) : (
                            <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-[#EA843D]">
                              ANIBEATS · MORE THAN MUSIC
                            </p>
                          )}
                        </div>

                        <h1
                          id="beats-universe-heading"
                          className="text-3xl sm:text-4xl xl:text-[44px] font-extrabold tracking-tight text-white leading-[1.06]"
                        >
                          {centerView === 'vibe' && activeVibeConfig
                            ? activeVibeConfig.heroTitle
                            : 'BEATS — MORE THAN MUSIC. CULTURES UNITED'}
                        </h1>

                        <p className="text-xs sm:text-sm text-zinc-300 leading-relaxed max-w-xl">
                          {centerView === 'vibe' && activeVibeConfig
                            ? activeVibeConfig.heroSubtitle
                            : 'Eight curated doors uniting Hip-Hop, separated Modern & Classic R&B, African rhythms, piano, Lo-Fi, Study sessions, 15 global artists in ELSEWHERE, and independent music on ON THE RADAR.'}
                        </p>

                        <div className="flex flex-wrap items-center gap-2.5 pt-1">
                          {centerView === 'vibe' && activeVibeConfig ? (
                            <>
                              {vibeTracks.some((t) =>
                                Boolean(t.mp3Url || t.youtubeVideoId || t.previewUrl)
                              ) && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    const first = vibeTracks.find((t) =>
                                      Boolean(t.mp3Url || t.youtubeVideoId || t.previewUrl)
                                    );
                                    if (first) handlePlayTrackInMode(first.id, 'anibeats');
                                  }}
                                  className="inline-flex items-center gap-1.5 min-h-[40px] px-4 py-2 rounded-xl bg-[#EA843D] hover:bg-[#F59A55] text-[#050507] text-xs font-bold whitespace-nowrap cursor-pointer transition-colors"
                                >
                                  <Play className="w-3.5 h-3.5 fill-current" />
                                  <span>Play {activeVibeConfig.key}</span>
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={goToLobby}
                                className="inline-flex items-center gap-1.5 min-h-[40px] px-4 py-2 rounded-xl bg-white/[0.05] hover:bg-white/[0.09] border border-white/10 text-white text-xs font-semibold whitespace-nowrap cursor-pointer transition-colors"
                              >
                                <span>Clear Vibe Filter</span>
                              </button>
                            </>
                          ) : (
                            <>
                              <button
                                type="button"
                                onClick={() => enterRoom('rnb', 'shelves')}
                                className="inline-flex items-center gap-1.5 min-h-[40px] px-4 py-2 rounded-xl bg-[#EA843D] hover:bg-[#F59A55] text-[#050507] text-xs font-bold whitespace-nowrap cursor-pointer transition-colors"
                              >
                                <span>Enter Music Rooms</span>
                                <ArrowRight className="w-3.5 h-3.5" />
                              </button>

                              <button
                                type="button"
                                onClick={() => enterRoom('rnb', 'free-library')}
                                className="inline-flex items-center gap-1.5 min-h-[40px] px-4 py-2 rounded-xl bg-white/[0.05] hover:bg-white/[0.09] border border-white/10 text-white text-xs font-semibold whitespace-nowrap cursor-pointer transition-colors"
                              >
                                <Library className="w-3.5 h-3.5 text-[#F5B041]" />
                                <span>Free Library</span>
                              </button>
                            </>
                          )}
                        </div>
                      </div>

                      {/* Globe Wearing Headphones (Pulses gently 1.0 -> 1.03 ONLY while playing) + Featured Drop */}
                      <div className="lg:col-span-5 flex flex-col gap-3">
                        <div className="relative w-full h-[175px] rounded-xl bg-[#050507] border border-white/[0.08] overflow-hidden">
                          <div
                            className={`w-full h-full transition-transform duration-500 ${
                              isCurrentPlaying && !studyModeOpen
                                ? 'anibeats-globe-pulse'
                                : 'scale-100'
                            }`}
                          >
                            <BeatsHeroGlobe3D paused={studyModeOpen || !isCurrentPlaying} />
                          </div>
                        </div>

                        {(() => {
                          const featuredTrack =
                            centerView === 'vibe' && vibeTracks[0]
                              ? vibeTracks[0]
                              : DAILY_DROP_TRACK;
                          const featuredRoomKey =
                            'roomKey' in featuredTrack
                              ? toBeatsRoomKey(featuredTrack.roomKey)
                              : 'rnb';
                          const featuredCover =
                            ('artworkUrl' in featuredTrack && featuredTrack.artworkUrl) ||
                            ROOM_COVER_MAP[featuredRoomKey] ||
                            dailyDropCoverImg;
                          const featuredPlaying =
                            activeTrackId === featuredTrack.id && isCurrentPlaying;
                          const featuredHighlighted = isTrackActiveState(featuredTrack.id);

                          const featuredPlayable = Boolean(
                            featuredTrack.mp3Url ||
                              featuredTrack.youtubeVideoId ||
                              featuredTrack.previewUrl
                          );

                          return (
                            <div
                              className={`rounded-xl p-3 flex items-center justify-between gap-3 border transition-colors ${
                                featuredHighlighted || isDailyDropHighlighted
                                  ? 'bg-[#140E09] border-[#EA843D]/70'
                                  : 'bg-[#0A0C12] border-white/[0.08]'
                              }`}
                            >
                              <div className="flex items-center gap-3 min-w-0">
                                <div className="relative w-11 h-11 rounded-lg overflow-hidden border border-white/10 shrink-0">
                                  <img
                                    src={featuredCover}
                                    alt={`${featuredTrack.title} by ${featuredTrack.artist}`}
                                    className="w-full h-full object-cover"
                                  />
                                  {featuredHighlighted && (
                                    <span className="absolute inset-0 bg-black/40 flex items-center justify-center">
                                      <CoverEqualizerBars
                                        playing={featuredPlaying}
                                        frozen={!featuredPlaying}
                                      />
                                    </span>
                                  )}
                                </div>
                                <div className="min-w-0">
                                  <div className="flex items-center gap-1.5">
                                    <p className="font-data text-[9px] font-bold uppercase tracking-[0.14em] text-[#F5B041]">
                                      {centerView === 'vibe' && activeVibeConfig
                                        ? `${activeVibeConfig.key} Lead`
                                        : 'Daily Drop'}
                                    </p>
                                    {featuredHighlighted && (
                                      <span className="font-data text-[8px] font-bold uppercase tracking-[0.12em] px-1.5 py-0.5 rounded bg-[#EA843D] text-[#050507]">
                                        NOW PLAYING
                                      </span>
                                    )}
                                  </div>
                                  <p className="text-xs font-extrabold text-white truncate">
                                    {featuredTrack.title}
                                  </p>
                                  <p className="text-[11px] text-zinc-400 truncate">
                                    {featuredTrack.artist}
                                  </p>
                                </div>
                              </div>

                              <div className="flex items-center gap-1.5 shrink-0">
                                {featuredPlayable && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      featuredTrack.id === DAILY_DROP_TRACK.id
                                        ? handleDailyDropToggle()
                                        : handlePlayTrackInMode(featuredTrack.id, 'anibeats')
                                    }
                                    aria-label={
                                      featuredPlaying
                                        ? `Pause ${featuredTrack.title}`
                                        : `Play ${featuredTrack.title}`
                                    }
                                    className="w-8 h-8 rounded-lg bg-[#EA843D] hover:bg-[#F59A55] text-[#050507] inline-flex items-center justify-center cursor-pointer transition-colors"
                                  >
                                    {featuredPlaying ? (
                                      <Pause className="w-3.5 h-3.5 fill-current" />
                                    ) : (
                                      <Play className="w-3.5 h-3.5 fill-current" />
                                    )}
                                  </button>
                                )}
                                <button
                                  type="button"
                                  disabled={poppingTrackKey === featuredTrack.id}
                                  aria-pressed={userPoppedKeys.has(featuredTrack.id)}
                                  onClick={() =>
                                    void handlePopCuratedTrack({
                                      trackKey: featuredTrack.id,
                                      roomKey: featuredRoomKey,
                                      roomTitle:
                                        centerView === 'vibe' && activeVibeConfig
                                          ? `${activeVibeConfig.key} Vibe`
                                          : 'Daily Drop · R&B',
                                      title: featuredTrack.title,
                                      artist: featuredTrack.artist,
                                      spotifyUrl: featuredTrack.spotifyUrl,
                                      youtubeVideoId: featuredTrack.youtubeVideoId,
                                      mp3Url: featuredTrack.mp3Url,
                                    })
                                  }
                                  className={`inline-flex items-center gap-1 h-8 px-2 rounded-lg border text-[11px] font-bold cursor-pointer transition-colors ${
                                    userPoppedKeys.has(featuredTrack.id)
                                      ? 'bg-[#EA843D]/20 border-[#EA843D] text-[#EA843D]'
                                      : 'bg-white/[0.05] border-white/10 hover:border-[#EA843D]/50 text-[#EA843D]'
                                  }`}
                                >
                                  <Flame className={`w-3 h-3 ${userPoppedKeys.has(featuredTrack.id) ? 'fill-current' : ''}`} />
                                  <span className="font-data tabular-nums">
                                    {roomPopCounts[featuredTrack.id] ?? 0}
                                  </span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    handleToggleFavorite(featuredTrack.id, {
                                      songTitle: featuredTrack.title,
                                      artist: featuredTrack.artist,
                                      coverUrl:
                                        ('artworkUrl' in featuredTrack
                                          ? featuredTrack.artworkUrl
                                          : undefined) || ROOM_COVER_MAP[featuredRoomKey],
                                      previewUrl: featuredTrack.previewUrl,
                                      fullUrl: featuredTrack.mp3Url,
                                    })
                                  }
                                  aria-pressed={library.isSongLiked(featuredTrack.title, featuredTrack.artist)}
                                  aria-label={
                                    library.isSongLiked(featuredTrack.title, featuredTrack.artist)
                                      ? `Remove ${featuredTrack.title} from liked songs`
                                      : `Like ${featuredTrack.title}`
                                  }
                                  className={`w-8 h-8 rounded-lg border inline-flex items-center justify-center cursor-pointer transition-colors ${
                                    library.isSongLiked(featuredTrack.title, featuredTrack.artist)
                                      ? 'bg-[#EA843D]/15 border-[#EA843D] text-[#EA843D]'
                                      : 'bg-white/[0.05] border-white/10 text-zinc-400 hover:text-white'
                                  }`}
                                >
                                  <Heart
                                    className={`w-3.5 h-3.5 ${
                                      library.isSongLiked(featuredTrack.title, featuredTrack.artist)
                                        ? 'fill-current'
                                        : ''
                                    }`}
                                  />
                                </button>
                                <AddToPlaylistButton
                                  song={{
                                    songTitle: featuredTrack.title,
                                    artist: featuredTrack.artist,
                                    coverUrl:
                                      ('artworkUrl' in featuredTrack
                                        ? featuredTrack.artworkUrl
                                        : undefined) || ROOM_COVER_MAP[featuredRoomKey],
                                    previewUrl: featuredTrack.previewUrl,
                                    fullUrl: featuredTrack.mp3Url,
                                  }}
                                  size="sm"
                                  variant="box"
                                />
                              </div>
                            </div>
                          );
                        })()}
                      </div>
                    </div>
                  </div>

                  {centerView === 'vibe' && activeVibeConfig ? (
                    /* =================================================
                       VIBE VIEW: MATCHING ROOMS + SONGS + ARTISTS
                       ================================================= */
                    <div className="space-y-6">
                      {/* Matching Rooms Quick Doors */}
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-data text-[10px] font-bold uppercase tracking-[0.16em] text-zinc-400">
                            Rooms in {activeVibeConfig.key}:
                          </span>
                          {activeVibeConfig.rooms.map((rk) => {
                            const rm = BEATS_ROOMS.find((r) => r.key === rk);
                            if (!rm) return null;
                            return (
                              <button
                                key={rk}
                                type="button"
                                onClick={() => enterRoom(rk, 'shelves')}
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#0A0C12] hover:bg-[#141722] border border-white/10 hover:border-[#EA843D]/55 text-xs font-semibold text-white cursor-pointer transition-colors"
                              >
                                <span className="font-data text-[10px] text-[#EA843D]">
                                  {rm.number}
                                </span>
                                <span>{rm.label}</span>
                              </button>
                            );
                          })}
                        </div>
                        <span className="font-data text-[11px] text-zinc-400">
                          {activeVibeConfig.badgeText}
                        </span>
                      </div>

                      {/* Filtered Vibe Songs */}
                      <div className="space-y-3">
                        <div className="flex items-center justify-between gap-2">
                          <h2 className="text-lg font-extrabold text-white tracking-tight">
                            {activeVibeConfig.key} Picks · {vibeTracks.length} Songs
                          </h2>
                          <span className="font-data text-[11px] text-zinc-400">
                            Synced to Bottom Queue
                          </span>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4 gap-2.5 md:gap-3 lg:gap-4">
                          {vibeTracks.slice(0, 12).map((track) => {
                            const rk = toBeatsRoomKey(track.roomKey);
                            const coverImg = track.artworkUrl || ROOM_COVER_MAP[rk];
                            const isCurrent = activeTrackId === track.id;
                            const isPlayingThis = isCurrent && isCurrentPlaying;
                            const isHighlighted = isTrackActiveState(track.id);
                            const popCount = roomPopCounts[track.id] ?? 0;
                            const isPopped = userPoppedKeys.has(track.id);
                            const canPlayTrack = Boolean(
                              track.mp3Url || track.youtubeVideoId || track.previewUrl
                            );

                            return (
                              <article
                                key={track.id}
                                className={`h-full rounded-xl p-3 border flex items-center justify-between gap-2.5 transition-colors ${
                                  isHighlighted
                                    ? 'bg-[#140E09] border-[#EA843D]/70'
                                    : 'bg-[#0A0C12] border-white/[0.08] hover:border-white/20'
                                }`}
                              >
                                <div className="flex items-center gap-3 min-w-0 flex-1">
                                  {canPlayTrack ? (
                                    <button
                                      type="button"
                                      onClick={() => handlePlayTrackInMode(track.id, 'anibeats')}
                                      aria-label={
                                        isPlayingThis ? `Pause ${track.title}` : `Play ${track.title}`
                                      }
                                      className="relative w-12 h-12 rounded-lg overflow-hidden border border-white/10 shrink-0 cursor-pointer group"
                                    >
                                      <img
                                        src={toThumbnailCoverUrl(coverImg, 48) || coverImg}
                                        alt={`${track.title} cover`}
                                        width={48}
                                        height={48}
                                        loading="lazy"
                                        decoding="async"
                                        className="w-full h-full object-cover"
                                      />
                                      {isHighlighted && (
                                        <span className="absolute inset-0 bg-black/45 flex items-center justify-center">
                                          <CoverEqualizerBars
                                            playing={isPlayingThis}
                                            frozen={!isPlayingThis}
                                          />
                                        </span>
                                      )}
                                    </button>
                                  ) : (
                                    <div className="relative w-12 h-12 rounded-lg overflow-hidden border border-white/10 shrink-0">
                                      <img
                                        src={toThumbnailCoverUrl(coverImg, 48) || coverImg}
                                        alt={`${track.title} cover`}
                                        width={48}
                                        height={48}
                                        loading="lazy"
                                        decoding="async"
                                        className="w-full h-full object-cover"
                                      />
                                    </div>
                                  )}

                                  <div className="min-w-0 flex-1">
                                    <div className="flex items-center gap-1.5">
                                      <button
                                        type="button"
                                        onClick={() => enterRoom(rk, 'shelves')}
                                        className="font-data text-[10px] font-semibold uppercase tracking-wider text-[#F5B041] hover:underline truncate cursor-pointer"
                                      >
                                        {track.roomLabel}
                                      </button>
                                      {isHighlighted && (
                                        <span className="font-data text-[8px] font-bold uppercase tracking-[0.12em] px-1.5 py-0.5 rounded bg-[#EA843D] text-[#050507] shrink-0">
                                          NOW PLAYING
                                        </span>
                                      )}
                                    </div>
                                    <p className="text-xs font-bold text-white truncate mt-0.5">
                                      {track.title}
                                    </p>
                                    <p className="text-[11px] text-zinc-400 truncate">
                                      {track.artist}
                                    </p>
                                  </div>
                                </div>

                                <div className="flex items-center gap-1.5 shrink-0">
                                  <button
                                    type="button"
                                    disabled={poppingTrackKey === track.id}
                                    aria-pressed={isPopped}
                                    onClick={() =>
                                      void handlePopCuratedTrack({
                                        trackKey: track.id,
                                        roomKey: rk,
                                        roomTitle: `${activeVibeConfig.key} · ${track.roomLabel}`,
                                        title: track.title,
                                        artist: track.artist,
                                        spotifyUrl: track.spotifyUrl,
                                        youtubeVideoId: track.youtubeVideoId,
                                        mp3Url: track.mp3Url,
                                      })
                                    }
                                    aria-label={isPopped ? `Un-POP ${track.title}` : `POP ${track.title}`}
                                    className={`inline-flex items-center gap-1 h-8 px-2 rounded-lg border text-[11px] font-bold cursor-pointer transition-colors ${
                                      isPopped
                                        ? 'bg-[#EA843D]/20 border-[#EA843D] text-[#EA843D]'
                                        : 'bg-white/[0.05] border-white/10 hover:border-[#EA843D]/50 text-[#EA843D]'
                                    }`}
                                  >
                                    <Flame className={`w-3 h-3 ${isPopped ? 'fill-current' : ''}`} />
                                    <span className="font-data tabular-nums">{popCount}</span>
                                  </button>

                                  <button
                                    type="button"
                                    onClick={() => handleToggleFavorite(track.id)}
                                    aria-pressed={favoriteIds.includes(track.id)}
                                    aria-label={
                                      favoriteIds.includes(track.id)
                                        ? `Remove ${track.title} from liked songs`
                                        : `Like ${track.title}`
                                    }
                                    className={`w-8 h-8 rounded-lg border inline-flex items-center justify-center cursor-pointer transition-colors ${
                                      favoriteIds.includes(track.id)
                                        ? 'bg-[#EA843D]/15 border-[#EA843D] text-[#EA843D]'
                                        : 'bg-white/[0.05] border-white/10 text-zinc-400 hover:text-white'
                                    }`}
                                  >
                                    <Heart
                                      className={`w-3.5 h-3.5 ${
                                        favoriteIds.includes(track.id) ? 'fill-current' : ''
                                      }`}
                                    />
                                  </button>

                                  <AddToPlaylistButton
                                    song={{
                                      songTitle: track.title,
                                      artist: track.artist,
                                      coverUrl: coverImg,
                                      previewUrl: track.previewUrl,
                                      fullUrl: track.mp3Url,
                                    }}
                                    size="sm"
                                    variant="box"
                                  />

                                  {canPlayTrack && (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        isPlayingThis
                                          ? sonicPlayerRef.current?.togglePlay()
                                          : handlePlayTrackInMode(track.id, 'anibeats')
                                      }
                                      aria-label={
                                        isPlayingThis ? `Pause ${track.title}` : `Play ${track.title}`
                                      }
                                      className="w-8 h-8 rounded-lg bg-[#EA843D] hover:bg-[#F59A55] text-[#050507] inline-flex items-center justify-center cursor-pointer transition-colors"
                                    >
                                      {isPlayingThis ? (
                                        <Pause className="w-3.5 h-3.5 fill-current" />
                                      ) : (
                                        <Play className="w-3.5 h-3.5 fill-current" />
                                      )}
                                    </button>
                                  )}
                                </div>
                              </article>
                            );
                          })}
                        </div>
                      </div>

                      {/* Filtered Vibe Artists */}
                      {vibeArtists.length > 0 && (
                        <div className="space-y-3">
                          <h3 className="text-base font-extrabold text-white tracking-tight">
                            Artists for {activeVibeConfig.key}
                          </h3>
                          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                            {vibeArtists.map((artist) => (
                              <button
                                key={artist.id}
                                type="button"
                                onClick={() => {
                                  if (artist.modernArtistId) {
                                    setRequestedArtistId(artist.modernArtistId);
                                    enterRoom('rnb', 'voices');
                                  } else {
                                    enterRoom(artist.roomKey, 'voices');
                                    if (artist.trackId) {
                                      sonicPlayerRef.current?.ensurePlayTrack(artist.trackId);
                                    }
                                  }
                                }}
                                className="rounded-xl bg-[#0A0C12] border border-white/[0.08] hover:border-[#EA843D]/50 px-3.5 py-2.5 flex items-center justify-between gap-2 text-left cursor-pointer transition-colors"
                              >
                                <div className="min-w-0">
                                  <p className="text-xs font-bold text-white truncate">
                                    {artist.name}
                                  </p>
                                  <p className="text-[11px] text-zinc-400 truncate">
                                    {artist.subtitle}
                                  </p>
                                </div>
                                <ArrowRight className="w-3.5 h-3.5 text-[#EA843D] shrink-0" />
                              </button>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  ) : (
                    /* =================================================
                       LOBBY VIEW: OFFLINE DOWNLOADS (FIRST WHEN OFFLINE) + LIVE TRENDING + 8 ROOMS
                       ================================================= */
                    <>
                      {!isOnline && (
                        <BeatsOfflineDownloadsRow
                          isOnline={isOnline}
                          activeLiveSongId={playerSnapshot.liveSongId || playerSnapshot.jamendoTrackId}
                          activePodcastEpisodeId={playerSnapshot.podcastEpisode?.id}
                          isPlaying={isCurrentPlaying}
                          onTogglePlayPause={() => sonicPlayerRef.current?.togglePlay()}
                          onPlayOfflineSong={(song, queue) =>
                            sonicPlayerRef.current?.playLiveSong(song, queue)
                          }
                          onPlayOfflineJamendo={(track, queue) =>
                            sonicPlayerRef.current?.playJamendoTrack(track, queue)
                          }
                          onPlayOfflinePodcast={(episode, queue) => {
                            sonicPlayerRef.current?.playPodcastEpisode?.(episode, queue);
                          }}
                        />
                      )}

                      {/* 1b) Slim Live Trending Strip (20/page, Clean Cards: cover + title + artist + vibe) */}
                      {isOnline && (trendingLoading || trendingSongs.length > 0) && (
                        <div className="space-y-3">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex items-center gap-2 min-w-0">
                              <Radio className="w-4 h-4 text-[#EA843D] shrink-0" aria-hidden="true" />
                              <h2 className="text-base sm:text-lg font-extrabold text-white tracking-tight truncate">
                                Trending Right Now
                              </h2>
                              <span className="font-data text-[10px] font-semibold uppercase tracking-[0.12em] text-[#EA843D] shrink-0">
                                · Live
                              </span>
                              <span className="font-data text-[11px] text-zinc-400 truncate">
                                · {formatUpdatedAgo(trendingUpdatedAt)}
                              </span>
                            </div>

                            <div className="flex items-center gap-1.5 shrink-0">
                              {trendingSongs.some((s) => isLiveSongPlayable(s, failedYoutubeSet)) && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    const first = trendingSongs.find((s) =>
                                      isLiveSongPlayable(s, failedYoutubeSet)
                                    );
                                    if (first) {
                                      sonicPlayerRef.current?.playLiveSong(first, trendingSongs);
                                    }
                                  }}
                                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#EA843D] hover:bg-[#F59A55] text-[#050507] text-[11px] font-bold cursor-pointer transition-colors"
                                >
                                  <Play className="w-3 h-3 fill-current" />
                                  <span>Play All</span>
                                </button>
                              )}

                              {trendingTotalPages > 1 && (
                                <div className="inline-flex items-center gap-1 ml-1">
                                  <button
                                    type="button"
                                    disabled={trendingPage <= 1 || trendingLoading}
                                    onClick={() => setTrendingPage((p) => Math.max(1, p - 1))}
                                    aria-label="Previous trending page"
                                    className="w-7 h-7 rounded-lg bg-[#0A0C12] border border-white/10 text-zinc-300 hover:text-white disabled:opacity-35 inline-flex items-center justify-center cursor-pointer"
                                  >
                                    <ChevronLeft className="w-3.5 h-3.5" />
                                  </button>
                                  <span className="font-data text-[11px] text-zinc-400 tabular-nums px-1">
                                    {trendingPage}/{trendingTotalPages}
                                  </span>
                                  <button
                                    type="button"
                                    disabled={trendingPage >= trendingTotalPages || trendingLoading}
                                    onClick={() =>
                                      setTrendingPage((p) =>
                                        Math.min(trendingTotalPages, p + 1)
                                      )
                                    }
                                    aria-label="Next trending page"
                                    className="w-7 h-7 rounded-lg bg-[#0A0C12] border border-white/10 text-zinc-300 hover:text-white disabled:opacity-35 inline-flex items-center justify-center cursor-pointer"
                                  >
                                    <ChevronRight className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              )}
                            </div>
                          </div>

                          {trendingLoading && trendingSongs.length === 0 ? (
                            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4 gap-2.5 md:gap-3 lg:gap-4">
                              {Array.from({ length: 8 }).map((_, idx) => (
                                <div
                                  key={idx}
                                  className="h-[76px] rounded-xl bg-[#0A0C12] border border-white/[0.08] animate-pulse"
                                />
                              ))}
                            </div>
                          ) : (
                            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4 gap-2.5 md:gap-3 lg:gap-4">
                              {trendingSongs.map((song) => {
                                const lengthKind = getLiveSongLengthKind(song, failedYoutubeSet);
                                const isCurrent = playerSnapshot.liveSongId === song.id;
                                const isPlayingThis = isCurrent && isCurrentPlaying;
                                const popCount = roomPopCounts[song.id] ?? 0;
                                const isPopped = userPoppedKeys.has(song.id);
                                const fallbackStats = getArtistWeeklyStats(
                                  song.artist,
                                  listenBrainzInsights
                                );
                                const listensLabel = formatWeeklyListens(
                                  song.listensThisWeek ?? fallbackStats.listensThisWeek
                                );

                                return (
                                  <article
                                    key={song.id}
                                    className={`rounded-xl border p-3 h-full flex items-center justify-between gap-2.5 min-w-0 transition-colors ${
                                      isCurrent
                                        ? 'bg-[#140E09] border-[#EA843D]/70'
                                        : 'bg-[#0A0C12] border-white/[0.08] hover:border-white/20'
                                    }`}
                                  >
                                    <div className="flex items-center gap-2.5 min-w-0 flex-1">
                                      <div className="relative w-11 h-11 rounded-lg overflow-hidden border border-white/10 shrink-0 bg-[#12131A] flex items-center justify-center">
                                        <Music className="w-4 h-4 text-zinc-600 absolute" aria-hidden="true" />
                                        {song.cover_url && (
                                          <img
                                            src={toThumbnailCoverUrl(song.cover_url, 48) || song.cover_url}
                                            alt={`${song.title} by ${song.artist}`}
                                            width={44}
                                            height={44}
                                            loading="lazy"
                                            decoding="async"
                                            referrerPolicy="no-referrer"
                                            onError={(e) => {
                                              if (song.youtube_id && !e.currentTarget.src.includes('mqdefault.jpg')) {
                                                e.currentTarget.src = `https://i.ytimg.com/vi/${song.youtube_id}/mqdefault.jpg`;
                                              } else {
                                                e.currentTarget.style.display = 'none';
                                              }
                                            }}
                                            className="relative w-full h-full object-cover"
                                          />
                                        )}
                                        {isCurrent && (
                                          <span className="absolute inset-0 bg-black/45 flex items-center justify-center">
                                            <CoverEqualizerBars
                                              playing={isPlayingThis}
                                              frozen={!isPlayingThis}
                                            />
                                          </span>
                                        )}
                                      </div>
                                      <div className="min-w-0 flex-1">
                                        <p className="text-xs font-bold text-white truncate leading-snug">
                                          {song.title}
                                        </p>
                                        <p className="text-[11px] text-zinc-400 truncate mt-0.5">
                                          {song.artist}
                                        </p>
                                        <p className="font-data text-[10px] truncate mt-0.5">
                                          <span className="text-[#F5B041]">{song.vibe}</span>
                                          <span className="text-zinc-500"> · </span>
                                          <span
                                            className={
                                              lengthKind === 'preview'
                                                ? 'text-[#F5B041] font-semibold'
                                                : 'text-emerald-300 font-semibold'
                                            }
                                          >
                                            {lengthKind === 'preview' ? 'PREVIEW - 30S' : 'FULL'}
                                          </span>
                                          {listensLabel && (
                                            <span className="text-zinc-400"> · {listensLabel}</span>
                                          )}
                                        </p>
                                        {lengthKind === 'preview' && (
                                          <p className="text-[10px] font-medium text-[#F5B041]/90 truncate mt-0.5">
                                            Exact full version not found - playing preview
                                          </p>
                                        )}
                                      </div>
                                    </div>

                                    <div className="flex items-center gap-1 shrink-0">
                                      <button
                                        type="button"
                                        aria-pressed={isPopped}
                                        onClick={() =>
                                          void handlePopCuratedTrack({
                                            trackKey: song.id,
                                            roomKey: song.room,
                                            roomTitle:
                                              BEATS_ROOMS.find((r) => r.key === song.room)
                                                ?.label || 'BEATS',
                                            title: song.title,
                                            artist: song.artist,
                                            spotifyUrl: song.spotify_url,
                                            youtubeVideoId:
                                              song.youtube_id ||
                                              findClientCatalogYoutubeId(song.title, song.artist),
                                            mp3Url: song.audio_url || song.preview_url,
                                            coverImage: song.cover_url,
                                            saveToDb: true,
                                            liveSong: song,
                                          })
                                        }
                                        aria-label={
                                          isPopped ? `Un-POP ${song.title}` : `POP ${song.title}`
                                        }
                                        className={`inline-flex items-center gap-0.5 h-7 px-1.5 rounded-lg border text-[10px] font-bold cursor-pointer transition-colors ${
                                          isPopped
                                            ? 'bg-[#EA843D] border-[#EA843D] text-[#050507]'
                                            : 'bg-white/[0.05] border-white/10 hover:border-[#EA843D]/50 text-[#EA843D]'
                                        }`}
                                      >
                                        <Flame className="w-2.5 h-2.5" />
                                        {popCount > 0 && (
                                          <span className="font-data tabular-nums">
                                            {popCount}
                                          </span>
                                        )}
                                      </button>

                                      <button
                                        type="button"
                                        onClick={() => handleToggleFavorite(song.id)}
                                        aria-pressed={favoriteIds.includes(song.id)}
                                        aria-label={
                                          favoriteIds.includes(song.id)
                                            ? `Remove ${song.title} from liked songs`
                                            : `Like ${song.title}`
                                        }
                                        className={`w-7 h-7 rounded-lg border inline-flex items-center justify-center cursor-pointer transition-colors ${
                                          favoriteIds.includes(song.id)
                                            ? 'bg-[#EA843D]/15 border-[#EA843D] text-[#EA843D]'
                                            : 'bg-white/[0.05] border-white/10 text-zinc-400 hover:text-white'
                                        }`}
                                      >
                                        <Heart
                                          className={`w-3 h-3 ${
                                            favoriteIds.includes(song.id) ? 'fill-current' : ''
                                          }`}
                                        />
                                      </button>

                                      <AddToPlaylistButton
                                        song={{
                                          songTitle: song.title,
                                          artist: song.artist,
                                          coverUrl: song.cover_url,
                                          previewUrl: song.preview_url,
                                          fullUrl: song.audio_url,
                                        }}
                                        size="xs"
                                        variant="box"
                                        className="rounded-lg"
                                      />

                                      <OfflineDownloadButton
                                        target={{ kind: 'song', song }}
                                        compact
                                      />

                                      <button
                                        type="button"
                                        onClick={() => {
                                          if (isPlayingThis) {
                                            sonicPlayerRef.current?.togglePlay();
                                          } else {
                                            sonicPlayerRef.current?.playLiveSong(
                                              song,
                                              trendingSongs
                                            );
                                          }
                                        }}
                                        aria-label={
                                          isPlayingThis
                                            ? `Pause ${song.title}`
                                            : `Play ${song.title}`
                                        }
                                        className="w-7 h-7 rounded-lg bg-[#EA843D] hover:bg-[#F59A55] text-[#050507] inline-flex items-center justify-center cursor-pointer transition-colors"
                                      >
                                        {isPlayingThis ? (
                                          <Pause className="w-3 h-3 fill-current" />
                                        ) : (
                                          <Play className="w-3 h-3 fill-current" />
                                        )}
                                      </button>
                                    </div>
                                  </article>
                                );
                              })}
                            </div>
                          )}

                          {trendingTotal > 20 && (
                            <p className="font-data text-[10px] text-zinc-500 text-right tabular-nums">
                              Showing {(trendingPage - 1) * 20 + 1}–
                              {Math.min(trendingPage * 20, trendingTotal)} of {trendingTotal} live tracks
                            </p>
                          )}
                        </div>
                      )}

                      {isOnline && (
                        <BeatsOfflineDownloadsRow
                          isOnline={isOnline}
                          activeLiveSongId={playerSnapshot.liveSongId || playerSnapshot.jamendoTrackId}
                          activePodcastEpisodeId={playerSnapshot.podcastEpisode?.id}
                          isPlaying={isCurrentPlaying}
                          onTogglePlayPause={() => sonicPlayerRef.current?.togglePlay()}
                          onPlayOfflineSong={(song, queue) =>
                            sonicPlayerRef.current?.playLiveSong(song, queue)
                          }
                          onPlayOfflineJamendo={(track, queue) =>
                            sonicPlayerRef.current?.playJamendoTrack(track, queue)
                          }
                          onPlayOfflinePodcast={(episode, queue) => {
                            sonicPlayerRef.current?.playPodcastEpisode?.(episode, queue);
                          }}
                        />
                      )}

                      {/* 2) 8 Room Cards (2x2 Real Track Collages — Click to Enter ONE Room) */}
                      {isOnline && (
                      <div className="space-y-3">
                        <div className="flex items-center justify-between gap-2">
                          <h2 className="text-lg sm:text-xl font-extrabold text-white tracking-tight">
                            Explore Our Music Rooms
                          </h2>
                          <span className="font-data text-[11px] text-zinc-400">
                            Click a room to enter
                          </span>
                        </div>

                        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-2.5 md:gap-3 lg:gap-4">
                          {HERO_MUSIC_CARDS.map((card) => {
                            const liveCovers = roomCoversByRoom[card.roomKey];
                            const catalogFallback = (YOUTUBE_ROOMS_CATALOG[card.roomKey] ?? [])
                              .slice(0, 4)
                              .map(
                                (s) =>
                                  `https://i.ytimg.com/vi/${encodeURIComponent(s.youtubeVideoId)}/hqdefault.jpg`
                              );
                            const collageImages =
                              liveCovers && liveCovers.length > 0
                                ? liveCovers
                                : catalogFallback.length > 0
                                  ? catalogFallback
                                  : [card.image];

                            return (
                              <article
                                key={card.id}
                                className="group relative rounded-[20px] bg-white/[0.045] hover:bg-white/[0.075] p-3 h-full flex flex-col justify-between shadow-[0_14px_34px_-18px_rgba(0,0,0,0.85)] hover:-translate-y-0.5 transition-all duration-300 min-w-0"
                              >
                                <button
                                  type="button"
                                  onClick={() => enterRoom(card.roomKey, 'shelves')}
                                  className="block w-full text-left cursor-pointer focus:outline-none"
                                >
                                  <div className="relative aspect-square w-full rounded-[16px] overflow-hidden">
                                    <VaultCollageCover
                                      images={collageImages}
                                      alt={card.title}
                                      fallbackGradient="linear-gradient(135deg, #161822 0%, #262A3A 100%)"
                                    />

                                    <div className="absolute top-2 left-2 right-2 flex items-center justify-between gap-1 pointer-events-none">
                                      <span className="font-data text-[10px] font-bold px-2 py-0.5 rounded-full bg-white/95 text-[#0B0C10] shadow-sm">
                                        {card.number}
                                      </span>
                                      {card.sonicTrackId &&
                                        sonicQueue.some(
                                          (t) =>
                                            t.id === card.sonicTrackId &&
                                            Boolean(t.mp3Url || t.youtubeVideoId || t.previewUrl)
                                        ) && (
                                          <span
                                            role="button"
                                            tabIndex={0}
                                            aria-label={`Play ${card.title}`}
                                            onClick={(e) => {
                                              e.stopPropagation();
                                              handlePlayTrackInMode(card.sonicTrackId!, 'anibeats');
                                            }}
                                            onKeyDown={(e) => {
                                              if (e.key === 'Enter' || e.key === ' ') {
                                                e.preventDefault();
                                                e.stopPropagation();
                                                handlePlayTrackInMode(
                                                  card.sonicTrackId!,
                                                  'anibeats'
                                                );
                                              }
                                            }}
                                            className="pointer-events-auto w-7 h-7 rounded-full bg-[#EA843D] hover:bg-[#F59A55] text-[#050507] inline-flex items-center justify-center shadow-md opacity-95 group-hover:scale-105 transition-transform"
                                          >
                                            <Play className="w-3 h-3 fill-current" />
                                          </span>
                                        )}
                                    </div>
                                  </div>

                                  <div className="pt-2.5 px-0.5 min-w-0">
                                    <h3 className="text-sm font-extrabold text-white leading-tight truncate">
                                      {card.title}
                                    </h3>
                                    <p className="text-[11px] text-zinc-400 truncate mt-0.5">
                                      {card.tagline}
                                    </p>
                                  </div>
                                </button>
                              </article>
                            );
                          })}
                        </div>
                      </div>
                      )}

                      {/* 2.5) NEW THIS WEEK — HUGE LIST (100+ newest tracks, 20 per click) */}
                      {isOnline && (
                      <BeatsNewReleasesHugeListSection
                        songs={newReleasesSongs}
                        total={newReleasesTotal}
                        hasMore={newReleasesHasMore}
                        loadingInitial={newReleasesLoading}
                        loadingMore={newReleasesLoadingMore}
                        onLoadMore={() => void handleLoadMoreNewReleases()}
                        activeLiveSongId={playerSnapshot.liveSongId}
                        isPlaying={isCurrentPlaying}
                        favoriteIds={favoriteIds}
                        popCounts={roomPopCounts}
                        poppedSongIds={userPoppedKeys}
                        onPlaySong={(song, queue) =>
                          sonicPlayerRef.current?.playLiveSong(song, queue)
                        }
                        onTogglePlayPause={() => sonicPlayerRef.current?.togglePlay()}
                        onPlayNext={(song) =>
                          sonicPlayerRef.current?.enqueueLiveSong(song)
                        }
                        onToggleFavorite={handleToggleFavorite}
                        onPopTrack={(input) => void handlePopCuratedTrack(input)}
                      />
                      )}

                      {/* 3) What's Popping Strip (Strictly 3 Songs, then STOP) */}
                      {isOnline && (
                      <div className="space-y-3">
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2 min-w-0">
                            <Flame className="w-4 h-4 text-[#EA843D] shrink-0" />
                            <h2 className="text-lg font-extrabold text-white tracking-tight truncate">
                              What&apos;s Popping
                            </h2>
                          </div>

                          <button
                            type="button"
                            onClick={() => {
                              setCenterView('popping');
                              scrollCenterTop();
                            }}
                            className="text-xs font-semibold text-[#EA843D] hover:underline cursor-pointer shrink-0"
                          >
                            Show all →
                          </button>
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5 md:gap-3 lg:gap-4">
                          {lobbyPopOrVibeTracks.map((item) => {
                            const isPlayingThis =
                              (activeTrackId === item.trackKey ||
                                playerSnapshot.liveSongId === item.trackKey) &&
                              isCurrentPlaying;
                            const isHighlighted =
                              isTrackActiveState(item.trackKey) ||
                              playerSnapshot.liveSongId === item.trackKey;
                            const popCount = roomPopCounts[item.trackKey] ?? 0;
                            const isPopped = userPoppedKeys.has(item.trackKey);
                            return (
                              <div
                                key={item.key}
                                className={`rounded-xl border p-3 h-full flex items-center justify-between gap-2.5 min-w-0 transition-colors ${
                                  isHighlighted
                                    ? 'bg-[#140E09] border-[#EA843D]/70'
                                    : 'bg-[#0A0C12] border-white/[0.08] hover:border-[#EA843D]/45'
                                }`}
                              >
                                <div className="flex items-center gap-2.5 min-w-0 flex-1">
                                  <div className="relative w-11 h-11 rounded-lg overflow-hidden border border-white/10 shrink-0 bg-[#12131A] flex items-center justify-center">
                                    <Music className="w-4 h-4 text-zinc-600 absolute" aria-hidden="true" />
                                    {item.artworkUrl && (
                                      <img
                                        src={item.artworkUrl}
                                        alt={`${item.title} cover`}
                                        referrerPolicy="no-referrer"
                                        onError={(e) => {
                                          e.currentTarget.style.display = 'none';
                                        }}
                                        className="relative w-full h-full object-cover"
                                      />
                                    )}
                                    {isHighlighted && (
                                      <span className="absolute inset-0 bg-black/45 flex items-center justify-center">
                                        <CoverEqualizerBars
                                          playing={isPlayingThis}
                                          frozen={!isPlayingThis}
                                        />
                                      </span>
                                    )}
                                  </div>

                                  <div className="min-w-0 flex-1">
                                    <div className="flex items-center gap-1.5">
                                      <button
                                        type="button"
                                        onClick={() =>
                                          enterRoom(toBeatsRoomKey(item.roomKey), 'shelves')
                                        }
                                        className="font-data text-[10px] font-semibold uppercase tracking-wider text-[#F5B041] hover:underline truncate cursor-pointer"
                                      >
                                        {item.sublabel}
                                      </button>
                                      {isHighlighted && (
                                        <span className="font-data text-[8px] font-bold uppercase tracking-[0.12em] px-1.5 py-0.5 rounded bg-[#EA843D] text-[#050507] shrink-0">
                                          NOW PLAYING
                                        </span>
                                      )}
                                    </div>
                                    <p className="text-xs font-bold text-white truncate mt-0.5">
                                      {item.title}
                                    </p>
                                    <p className="text-[11px] text-zinc-400 truncate">
                                      {item.artist}
                                    </p>
                                  </div>
                                </div>

                                <div className="flex items-center gap-1.5 shrink-0">
                                  <button
                                    type="button"
                                    disabled={poppingTrackKey === item.trackKey}
                                    aria-pressed={isPopped}
                                    onClick={() =>
                                      void handlePopCuratedTrack({
                                        trackKey: item.trackKey,
                                        roomKey: toBeatsRoomKey(item.roomKey),
                                        roomTitle: item.roomTitle,
                                        title: item.title,
                                        artist: item.artist,
                                        spotifyUrl: item.spotifyUrl,
                                        youtubeVideoId: item.youtubeVideoId,
                                        mp3Url: item.mp3Url,
                                        coverImage: item.artworkUrl,
                                      })
                                    }
                                    aria-label={isPopped ? `Un-POP ${item.title}` : `POP ${item.title}`}
                                    className={`inline-flex items-center gap-1 h-8 px-2 rounded-lg border text-[11px] font-bold cursor-pointer transition-colors ${
                                      isPopped
                                        ? 'bg-[#EA843D] border-[#EA843D] text-[#050507]'
                                        : 'bg-white/[0.05] border-white/10 hover:border-[#EA843D]/50 text-[#EA843D]'
                                    }`}
                                  >
                                    <Flame className="w-3 h-3" />
                                    <span className="font-data tabular-nums">{popCount}</span>
                                  </button>

                                  <button
                                    type="button"
                                    onClick={() =>
                                      handleToggleFavorite(item.trackKey, {
                                        songTitle: item.title,
                                        artist: item.artist,
                                        coverUrl: item.artworkUrl,
                                        fullUrl: item.mp3Url,
                                      })
                                    }
                                    aria-pressed={library.isSongLiked(item.title, item.artist)}
                                    aria-label={
                                      library.isSongLiked(item.title, item.artist)
                                        ? `Remove ${item.title} from liked songs`
                                        : `Like ${item.title}`
                                    }
                                    className={`w-8 h-8 rounded-lg border inline-flex items-center justify-center cursor-pointer transition-colors ${
                                      library.isSongLiked(item.title, item.artist)
                                        ? 'bg-[#EA843D]/15 border-[#EA843D] text-[#EA843D]'
                                        : 'bg-white/[0.05] border-white/10 text-zinc-400 hover:text-white'
                                    }`}
                                  >
                                    <Heart
                                      className={`w-3.5 h-3.5 ${
                                        library.isSongLiked(item.title, item.artist)
                                          ? 'fill-current'
                                          : ''
                                      }`}
                                    />
                                  </button>

                                  <AddToPlaylistButton
                                    song={{
                                      songTitle: item.title,
                                      artist: item.artist,
                                      coverUrl: item.artworkUrl,
                                      fullUrl: item.mp3Url,
                                    }}
                                    size="sm"
                                    variant="box"
                                  />

                                  <button
                                    type="button"
                                    onClick={() => {
                                      if (isPlayingThis) {
                                        sonicPlayerRef.current?.togglePlay();
                                        return;
                                      }
                                      if (item.canPlayDirect && sonicQueue.some((t) => t.id === item.trackKey)) {
                                        handlePlayTrackInMode(item.trackKey, 'anibeats');
                                      } else {
                                        const fallbackLive: LiveBeatsSong = {
                                          id: item.trackKey,
                                          title: item.title,
                                          artist: item.artist,
                                          cover_url: item.artworkUrl,
                                          room: toBeatsRoomKey(item.roomKey),
                                          vibe: 'Soul',
                                          audio_url: item.mp3Url,
                                          youtube_id: item.youtubeVideoId,
                                          spotify_url: item.spotifyUrl,
                                          sourceProvider: 'curated',
                                          rankScore: 50,
                                        };
                                        sonicPlayerRef.current?.playLiveSong(fallbackLive, [fallbackLive]);
                                      }
                                    }}
                                    aria-label={isPlayingThis ? `Pause ${item.title}` : `Play ${item.title}`}
                                    className="w-8 h-8 rounded-lg bg-[#EA843D] hover:bg-[#F59A55] text-[#050507] inline-flex items-center justify-center cursor-pointer transition-colors"
                                  >
                                    {isPlayingThis ? (
                                      <Pause className="w-3.5 h-3.5 fill-current" />
                                    ) : (
                                      <Play className="w-3.5 h-3.5 fill-current" />
                                    )}
                                  </button>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                      )}
                    </>
                  )}
                </motion.div>
              ) : centerView === 'search' ? (
                <motion.div
                  key={`center-search-${submittedSearchQuery}-${searchResultsTab}`}
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -4 }}
                  transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
                  className="pb-6"
                >
                  <BeatsSearchResultsPage
                    query={submittedSearchQuery}
                    activeTab={searchResultsTab}
                    onChangeTab={setSearchResultsTab}
                    onBackToBeats={goToLobby}
                    searchSongs={searchResultsSongs}
                    searchTotal={searchResultsTotal}
                    searchHasMore={searchResultsHasMore}
                    searchLoading={searchResultsLoading}
                    searchLoadingMore={searchResultsLoadingMore}
                    onLoadMoreSearch={() => void handleLoadMoreSearchResults()}
                    newReleasesSongs={newReleasesSongs}
                    newReleasesTotal={newReleasesTotal}
                    newReleasesHasMore={newReleasesHasMore}
                    newReleasesLoading={newReleasesLoading}
                    newReleasesLoadingMore={newReleasesLoadingMore}
                    onLoadMoreNewReleases={() => void handleLoadMoreNewReleases()}
                    activeLiveSongId={playerSnapshot.liveSongId}
                    isPlaying={isCurrentPlaying}
                    favoriteIds={favoriteIds}
                    popCounts={roomPopCounts}
                    poppedSongIds={userPoppedKeys}
                    onPlaySong={(song, queue) =>
                      sonicPlayerRef.current?.playLiveSong(song, queue)
                    }
                    onTogglePlayPause={() => sonicPlayerRef.current?.togglePlay()}
                    onPlayNext={(song) =>
                      sonicPlayerRef.current?.enqueueLiveSong(song)
                    }
                    onToggleFavorite={handleToggleFavorite}
                    onPopTrack={(input) => void handlePopCuratedTrack(input)}
                  />
                </motion.div>
              ) : centerView === 'vault-home' ? (
                <motion.div
                  key={`center-vault-home-${vaultPlatform}`}
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -4 }}
                  transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
                  className="pb-6"
                >
                  <BeatsVaultHomeView
                    activePlatform={vaultPlatform}
                    onChangePlatform={setVaultPlatform}
                    spotifyCategories={vaultSpotifyCategories}
                    appleCategories={vaultAppleCategories}
                    loading={vaultLoading}
                    onBackToBeats={goToLobby}
                    onOpenCategory={(cat) => {
                      setActiveVaultCategoryId(cat.id);
                      setCenterView('vault-category');
                      scrollCenterTop();
                    }}
                  />
                </motion.div>
              ) : centerView === 'vault-category' ? (
                <motion.div
                  key={`center-vault-cat-${activeVaultCategoryId ?? 'none'}`}
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -4 }}
                  transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
                  className="pb-6"
                >
                  {(() => {
                    const allCats = [...vaultSpotifyCategories, ...vaultAppleCategories];
                    const selectedCat =
                      allCats.find((c) => c.id === activeVaultCategoryId) ??
                      (vaultPlatform === 'spotify'
                        ? vaultSpotifyCategories[0]
                        : vaultAppleCategories[0]);
                    if (!selectedCat) return null;
                    return (
                      <BeatsVaultCategoryView
                        category={selectedCat}
                        onBackToVault={() => {
                          setCenterView('vault-home');
                          scrollCenterTop();
                        }}
                        onBackToBeats={goToLobby}
                        onOpenPlaylist={(pl) => void openVaultPlaylist(pl)}
                      />
                    );
                  })()}
                </motion.div>
              ) : centerView === 'vault-playlist' ? (
                <motion.div
                  key={`center-vault-pl-${activeVaultPlaylistSummary?.id ?? 'none'}`}
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -4 }}
                  transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
                  className="pb-6"
                >
                  {activeVaultPlaylistSummary ? (
                    <BeatsVaultPlaylistView
                      playlist={activeVaultPlaylistSummary}
                      tracks={vaultPlaylistTracksById[activeVaultPlaylistSummary.id] ?? []}
                      loadingTracks={vaultPlaylistLoadingId === activeVaultPlaylistSummary.id}
                      activeLiveSongId={playerSnapshot.liveSongId}
                      isPlaying={isCurrentPlaying}
                      favoriteIds={favoriteIds}
                      popCounts={roomPopCounts}
                      poppedSongIds={userPoppedKeys}
                      onBackToCategory={() => {
                        setActiveVaultCategoryId(activeVaultPlaylistSummary.categoryId);
                        setCenterView('vault-category');
                        scrollCenterTop();
                      }}
                      onPlaySong={(song, playlistQueue) =>
                        sonicPlayerRef.current?.playLiveSong(song, playlistQueue)
                      }
                      onTogglePlayPause={() => sonicPlayerRef.current?.togglePlay()}
                      onPlayNext={(song) =>
                        sonicPlayerRef.current?.enqueueLiveSong(song)
                      }
                      onToggleFavorite={handleToggleFavorite}
                      onPopTrack={(input) => void handlePopCuratedTrack(input)}
                    />
                  ) : null}
                </motion.div>
              ) : centerView === 'vibe-lab' ? (
                <motion.div
                  key="center-vibe-lab"
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -4 }}
                  transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
                  className="pb-6"
                >
                  <BeatsVibeLabSection
                    profile={vibeProfile}
                    songs={vibeSongs}
                    dominantStyles={vibeDominantStyles}
                    isFetching={vibeFetching}
                    isLoadingMore={vibeLoadingMore}
                    elapsedMs={vibeElapsedMs}
                    statusBanner={vibeStatusBanner}
                    activePlayingSongId={playerSnapshot.liveSongId ?? null}
                    isAudioPlaying={isCurrentPlaying}
                    isVibeMixPlaying={vibeMixActive}
                    favoriteIds={new Set(favoriteIds)}
                    poppedSongIds={userPoppedKeys}
                    popCounts={roomPopCounts}
                    onChangeSliders={(nextSliders: VibeSliders) =>
                      persistVibeProfile({
                        ...vibeProfileRef.current,
                        activeSliders: nextSliders,
                        updatedAt: new Date().toISOString(),
                      })
                    }
                    onChangeName={(name: string) =>
                      persistVibeProfile({
                        ...vibeProfileRef.current,
                        activeName: name,
                        updatedAt: new Date().toISOString(),
                      })
                    }
                    onChangeBackground={(bg: VibeBackgroundPresetId) =>
                      persistVibeProfile({
                        ...vibeProfileRef.current,
                        activeBackground: bg,
                        updatedAt: new Date().toISOString(),
                      })
                    }
                    onChangeRules={(rules: VibeLabRules) =>
                      persistVibeProfile({
                        ...vibeProfileRef.current,
                        rules,
                        updatedAt: new Date().toISOString(),
                      })
                    }
                    onApplyStarter={(name, sliders, bg) =>
                      persistVibeProfile({
                        ...vibeProfileRef.current,
                        activeName: name,
                        activeSliders: { ...sliders },
                        activeBackground: bg,
                        updatedAt: new Date().toISOString(),
                      })
                    }
                    onSaveCurrentVibe={handleSaveCurrentVibe}
                    onLoadSavedVibe={handleLoadSavedVibe}
                    onDeleteSavedVibe={handleDeleteSavedVibe}
                    onRefreshMix={handleFreshVibe20}
                    onLoadNext20={() => void handleLoadNextVibeBatch(true)}
                    onPlaySong={handlePlayVibeSong}
                    onTogglePlayPause={() => sonicPlayerRef.current?.togglePlay()}
                    onPlayMixFromTop={handlePlayVibeMixFromTop}
                    onToggleFavoriteSong={(song) => {
                      const alreadyFav = library.isSongLiked(song.title, song.artist);
                      handleToggleFavorite(song.id, {
                        songTitle: song.title,
                        artist: song.artist,
                        coverUrl: song.cover_url,
                        previewUrl: song.preview_url,
                        fullUrl: song.audio_url,
                      });
                      if (auth.isAuthenticated && !alreadyFav && song.vibeStyle) {
                        handleLearnVibeStyle(song.vibeStyle, 'boost');
                      }
                    }}
                    onPopSong={(song) => {
                      if (song.vibeStyle) {
                        handleLearnVibeStyle(song.vibeStyle, 'boost');
                      }
                      void handlePopCuratedTrack({
                        trackKey: song.id,
                        roomKey: song.room,
                        roomTitle: `VIBE LAB · ${vibeProfile.activeName || 'My Vibe'}`,
                        title: song.title,
                        artist: song.artist,
                        youtubeVideoId: song.youtube_id,
                        mp3Url: song.audio_url || song.preview_url,
                        coverImage: song.cover_url,
                        liveSong: song,
                      });
                    }}
                    onShareVibe={handleShareCurrentVibe}
                    onResetLearning={handleResetVibeLearning}
                    onDismissBanner={() => setVibeStatusBanner(null)}
                    onPlayCcTrack={(ccSong) =>
                      sonicPlayerRef.current?.playLiveSong(ccSong, [ccSong])
                    }
                  />
                </motion.div>
              ) : centerView === 'podcasts-home' ? (
                <motion.div
                  key="center-podcasts-home"
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -4 }}
                  transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
                  className="pb-6"
                >
                  <BeatsPodcastsHomeView
                    homeData={podcastHome}
                    loading={podcastHomeLoading}
                    followedPodcasts={podcastFollowed}
                    continueListening={podcastContinueList}
                    searchQuery={podcastSearchQuery}
                    searchResults={podcastSearchResults}
                    searchLoading={podcastSearchLoading}
                    searchHasMore={podcastSearchHasMore}
                    searchLoadingMore={podcastSearchLoadingMore}
                    activeEpisodeId={playerSnapshot.podcastEpisode?.id}
                    isPlaying={isCurrentPlaying}
                    sharedClip={sharedPodcastClip}
                    onDismissSharedClip={() => setSharedPodcastClip(null)}
                    onPlaySharedClip={handlePlaySharedPodcastClip}
                    onBackToBeats={goToLobby}
                    onChangeSearchQuery={setPodcastSearchQuery}
                    onSubmitSearch={(q) => void runPodcastSearch(q, 1)}
                    onLoadMoreSearch={() =>
                      void runPodcastSearch(podcastSearchQuery, podcastSearchPage + 1)
                    }
                    onOpenShow={(show) => openPodcastShow(show, 'podcasts-home')}
                    onOpenCategory={(cat) => void openPodcastCategory(cat, 1)}
                    onToggleFollow={handleToggleFollowPodcast}
                    onPlayEpisode={handlePlayPodcastEpisode}
                    onEnqueueEpisode={(ep) =>
                      sonicPlayerRef.current?.enqueuePodcastEpisode?.(ep)
                    }
                    onRemoveContinueItem={(epId) => {
                      const next = removeLocalEpisodeProgress(epId);
                      setPodcastContinueList(next);
                    }}
                  />
                </motion.div>
              ) : centerView === 'podcasts-category' ? (
                <motion.div
                  key={`center-podcasts-cat-${activePodcastCategoryKey}`}
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -4 }}
                  transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
                  className="pb-6"
                >
                  <BeatsPodcastCategoryView
                    categoryKey={activePodcastCategoryKey}
                    podcasts={podcastCategoryShows}
                    loading={podcastCategoryLoading}
                    loadingMore={podcastCategoryLoadingMore}
                    hasMore={podcastCategoryHasMore}
                    followedPodcasts={podcastFollowed}
                    onBackToPodcasts={() => {
                      setCenterView('podcasts-home');
                      scrollCenterTop();
                    }}
                    onLoadMore={() => {
                      const cat =
                        PODCAST_CATEGORIES.find((c) => c.key === activePodcastCategoryKey) ??
                        PODCAST_CATEGORIES[0];
                      void openPodcastCategory(cat, podcastCategoryPage + 1);
                    }}
                    onOpenShow={(show) => openPodcastShow(show, 'podcasts-category')}
                    onToggleFollow={handleToggleFollowPodcast}
                  />
                </motion.div>
              ) : centerView === 'podcast-detail' && activePodcastShow ? (
                <motion.div
                  key={`center-podcast-detail-${activePodcastShow.id}`}
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -4 }}
                  transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
                  className="pb-6"
                >
                  <BeatsPodcastDetailView
                    podcast={activePodcastShow}
                    episodes={podcastEpisodes}
                    totalEpisodes={podcastEpisodesTotal}
                    loading={podcastEpisodesLoading}
                    loadingMore={podcastEpisodesLoadingMore}
                    hasMore={podcastEpisodesHasMore}
                    followed={isPodcastFollowed(podcastFollowed, activePodcastShow)}
                    continueListening={podcastContinueList}
                    activeEpisodeId={playerSnapshot.podcastEpisode?.id}
                    isPlaying={isCurrentPlaying}
                    onBack={() => {
                      setCenterView(podcastDetailBackTarget);
                      scrollCenterTop();
                    }}
                    onToggleFollow={handleToggleFollowPodcast}
                    onPlayEpisode={handlePlayPodcastEpisode}
                    onEnqueueEpisode={(ep) =>
                      sonicPlayerRef.current?.enqueuePodcastEpisode?.(ep)
                    }
                    onLoadMore={() =>
                      void loadPodcastShowEpisodesPage(
                        activePodcastShow,
                        podcastEpisodesPage + 1
                      )
                    }
                  />
                </motion.div>
              ) : centerView === 'audiobooks-home' ? (
                <motion.div
                  key="center-audiobooks-home"
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -4 }}
                  transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
                  className="pb-6"
                >
                  <BeatsAudiobooksHomeView
                    homeData={audiobookHome}
                    loading={audiobookHomeLoading}
                    activeLanguage={activeAudiobookLanguage}
                    onSelectLanguage={handleSelectAudiobookLanguage}
                    continueListening={audiobookContinueList}
                    wantToReadItems={wantToReadList}
                    wantToReadIds={wantToReadIds}
                    summaryProgressById={audiobookSync.summaryProgressById ?? {}}
                    searchQuery={audiobookSearchQuery}
                    searchResults={audiobookSearchResults}
                    searchBestsellerMatches={audiobookSearchBestsellers}
                    searchLoading={audiobookSearchLoading}
                    searchHasMore={audiobookSearchHasMore}
                    searchLoadingMore={audiobookSearchLoadingMore}
                    onChangeSearchQuery={setAudiobookSearchQuery}
                    onLoadMoreSearch={() =>
                      void runAudiobookSearch(
                        audiobookSearchQuery,
                        audiobookSearchPage + 1,
                        activeAudiobookLanguage
                      )
                    }
                    onOpenCategory={(cat) =>
                      void openAudiobookCategory(cat, 1, activeAudiobookLanguage)
                    }
                    onOpenBook={(book) => void openAudiobookDetail(book, 'audiobooks-home')}
                    onOpenBestseller={handleOpenBestseller}
                    onOpenWantToReadItem={(item) => void handleOpenWantToReadItem(item)}
                    onToggleWantToRead={handleToggleWantToRead}
                    onPlayPublicDomain1937={(book) => void handlePlayPublicDomain1937(book)}
                    onResumeProgress={(item) => void handleResumeAudiobookProgress(item)}
                    onRemoveContinue={handleRemoveAudiobookContinue}
                    onBackToBeats={goToLobby}
                  />
                </motion.div>
              ) : centerView === 'audiobooks-category' ? (
                <motion.div
                  key={`center-audiobooks-cat-${activeAudiobookCategoryKey}-${activeAudiobookLanguage}`}
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -4 }}
                  transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
                  className="pb-6"
                >
                  <BeatsAudiobookCategoryView
                    categoryKey={activeAudiobookCategoryKey}
                    activeLanguage={activeAudiobookLanguage}
                    books={audiobookCategoryBooks}
                    loading={audiobookCategoryLoading}
                    loadingMore={audiobookCategoryLoadingMore}
                    hasMore={audiobookCategoryHasMore}
                    onBack={() => {
                      setCenterView('audiobooks-home');
                      scrollCenterTop();
                    }}
                    onLoadMore={() =>
                      void openAudiobookCategory(
                        activeAudiobookCategoryKey,
                        audiobookCategoryPage + 1,
                        activeAudiobookLanguage
                      )
                    }
                    onOpenBook={(book) => void openAudiobookDetail(book, 'audiobooks-category')}
                  />
                </motion.div>
              ) : centerView === 'audiobook-detail' ? (
                <motion.div
                  key={`center-audiobook-detail-${activeAudiobookDetail?.id ?? activeAudiobookSummary?.id ?? 'loading'}`}
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -4 }}
                  transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
                  className="pb-6"
                >
                  <BeatsAudiobookDetailView
                    book={activeAudiobookDetail}
                    fallbackSummary={activeAudiobookSummary}
                    loading={audiobookDetailLoading}
                    userPreferredLanguage={activeAudiobookLanguage}
                    savedProgress={
                      activeAudiobookDetail
                        ? audiobookSync.progressByBookId[activeAudiobookDetail.id]
                        : activeAudiobookSummary
                          ? audiobookSync.progressByBookId[activeAudiobookSummary.id]
                          : undefined
                    }
                    savedSpeed={getSavedBookSpeed(
                      audiobookSync,
                      activeAudiobookDetail?.id ?? activeAudiobookSummary?.id ?? ''
                    )}
                    bookmarks={
                      audiobookSync.bookmarksByBookId[
                        activeAudiobookDetail?.id ?? activeAudiobookSummary?.id ?? ''
                      ] ?? []
                    }
                    activeBookId={playerSnapshot.audiobookBook?.id}
                    activeChapterId={playerSnapshot.audiobookChapter?.id}
                    activeChapterIndex={playerSnapshot.audiobookChapterIndex}
                    isPlaying={isCurrentPlaying}
                    onBack={() => {
                      setCenterView(audiobookDetailBackTarget);
                      scrollCenterTop();
                    }}
                    onPlayChapter={handlePlayAudiobookChapter}
                    onDeleteBookmark={handleDeleteAudiobookBookmark}
                  />
                </motion.div>
              ) : centerView === 'bestseller-detail' && activeBestseller ? (
                <motion.div
                  key={`center-bestseller-detail-${activeBestseller.id}`}
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -4 }}
                  transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
                  className="pb-6"
                >
                  <BeatsBestsellerDetailView
                    book={activeBestseller}
                    initialFocusSummary={bestsellerFocusSummary}
                    isSaved={wantToReadIds.has(activeBestseller.id)}
                    summaryProgress={audiobookSync.summaryProgressById?.[activeBestseller.id]}
                    publicDomainLoading={bestsellerPdLoading}
                    onBack={() => {
                      setCenterView('audiobooks-home');
                      scrollCenterTop();
                    }}
                    onToggleWantToRead={handleToggleWantToRead}
                    onToggleSummaryIdeaRead={handleToggleSummaryIdeaRead}
                    onPlayPublicDomain1937={(book) => void handlePlayPublicDomain1937(book)}
                  />
                </motion.div>
              ) : centerView === 'room' ? (
                <motion.div
                  key={`center-room-${activeRoom}-${roomTab}`}
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -4 }}
                  transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
                  className="space-y-5 pb-6"
                >
                  {/* Sticky/Top Room Header: Back to Lobby + Room Name + Tabs (Shelves / Voices / Playlists / Free Library) */}
                  <div className="rounded-2xl bg-[#0A0C12] border border-white/[0.08] p-4 sm:p-5 space-y-4 shadow-[0_20px_54px_-24px_rgba(0,0,0,0.88)]">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <button
                          type="button"
                          onClick={goToLobby}
                          className="inline-flex items-center gap-1.5 min-h-[36px] px-3 py-1.5 rounded-xl bg-white/[0.05] hover:bg-white/[0.1] border border-white/10 text-xs font-semibold text-white whitespace-nowrap cursor-pointer transition-colors"
                        >
                          <ArrowLeft className="w-3.5 h-3.5 text-[#EA843D]" />
                          <span>Back to Lobby</span>
                        </button>

                        <div className="min-w-0">
                          <p className="font-data text-[10px] font-bold uppercase tracking-[0.16em] text-[#EA843D]">
                            Room {activeRoomMeta.number} · {activeRoomMeta.accentNote}
                          </p>
                          <h2 className="text-xl sm:text-2xl font-extrabold text-white truncate leading-tight">
                            {activeRoomMeta.label}
                          </h2>
                        </div>
                      </div>

                      {activeRoom === 'study-music' && (
                        <button
                          type="button"
                          onClick={handleOpenStudyMode}
                          className="inline-flex items-center gap-1.5 min-h-[38px] px-3.5 py-1.5 rounded-xl bg-[#EA843D] hover:bg-[#F59A55] text-[#050507] text-xs font-bold whitespace-nowrap cursor-pointer transition-colors"
                        >
                          <BookOpen className="w-3.5 h-3.5" />
                          <span>Open Study Together</span>
                        </button>
                      )}
                    </div>

                    {/* Room Tabs: Shelves / Voices / Playlists / Free Library / Watch on YouTube */}
                    <div
                      className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-white/[0.08]"
                      role="tablist"
                      aria-label={`${activeRoomMeta.label} room sections`}
                    >
                      <div className="inline-flex flex-wrap items-center gap-1.5">
                        {(
                          [
                            { id: 'shelves', label: 'Shelves' },
                            { id: 'voices', label: 'Voices' },
                            { id: 'playlists', label: 'Playlists' },
                            { id: 'free-library', label: 'Free Library' },
                            { id: 'youtube', label: 'Watch on YouTube' },
                          ] as const
                        ).map((tab) => {
                          const active = roomTab === tab.id;
                          return (
                            <button
                              key={tab.id}
                              type="button"
                              role="tab"
                              aria-selected={active}
                              onClick={() => {
                                setRoomTab(tab.id);
                                scrollCenterTop();
                              }}
                              className={`min-h-[36px] px-3.5 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap cursor-pointer border transition-colors ${
                                active
                                  ? tab.id === 'free-library'
                                    ? 'bg-[#0EA5FF] text-[#050507] border-[#0EA5FF] font-bold'
                                    : 'bg-[#EA843D] text-[#050507] border-[#EA843D] font-bold'
                                  : 'bg-[#06070A] text-zinc-300 border-white/10 hover:border-white/25 hover:text-white'
                              }`}
                            >
                              {tab.label}
                            </button>
                          );
                        })}
                      </div>

                      {activeRoom === 'rnb' && roomTab === 'shelves' && (
                        <div className="inline-flex items-center p-1 rounded-xl bg-[#06070A] border border-white/10">
                          {(
                            [
                              { id: 'separated', label: 'Separated' },
                              { id: 'modern', label: 'Modern' },
                              { id: 'classic', label: '90s · Soul' },
                            ] as const
                          ).map((shelfOpt) => (
                            <button
                              key={shelfOpt.id}
                              type="button"
                              onClick={() => setRnbShelf(shelfOpt.id)}
                              className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold cursor-pointer transition-colors ${
                                rnbShelf === shelfOpt.id
                                  ? 'bg-white/12 text-white'
                                  : 'text-zinc-400 hover:text-white'
                              }`}
                            >
                              {shelfOpt.label}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>

                  {/* LIVE TRENDING IN THIS ROOM FIRST (before curated classics when on Shelves tab) */}
                  {roomTab === 'shelves' && (roomLiveLoading || roomLiveSongs.length > 0) && (
                    <section
                      aria-label={`Trending in ${activeRoomMeta.label}`}
                      className="rounded-2xl bg-[#0A0C12] border border-white/[0.08] p-4 sm:p-5 space-y-3"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <Radio className="w-4 h-4 text-[#EA843D] shrink-0" aria-hidden="true" />
                          <h3 className="text-base sm:text-lg font-extrabold text-white tracking-tight truncate">
                            Trending in {activeRoomMeta.label}
                          </h3>
                          <span className="font-data text-[10px] font-semibold uppercase tracking-[0.12em] text-[#EA843D] shrink-0">
                            · Live First
                          </span>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          {roomLiveSongs.some((s) => isLiveSongPlayable(s, failedYoutubeSet)) && (
                            <button
                              type="button"
                              onClick={() => {
                                const first = roomLiveSongs.find((s) =>
                                  isLiveSongPlayable(s, failedYoutubeSet)
                                );
                                if (first) {
                                  sonicPlayerRef.current?.playLiveSong(first, roomLiveSongs);
                                }
                              }}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#EA843D] hover:bg-[#F59A55] text-[#050507] text-[11px] font-bold cursor-pointer"
                            >
                              <Play className="w-3 h-3 fill-current" />
                              <span>Play Trending</span>
                            </button>
                          )}
                          {roomLiveTotalPages > 1 && (
                            <div className="inline-flex items-center gap-1 ml-1">
                              <button
                                type="button"
                                disabled={roomLivePage <= 1 || roomLiveLoading}
                                onClick={() => setRoomLivePage((p) => Math.max(1, p - 1))}
                                aria-label="Previous room trending page"
                                className="w-7 h-7 rounded-lg bg-[#06070A] border border-white/10 text-zinc-300 hover:text-white disabled:opacity-35 inline-flex items-center justify-center cursor-pointer"
                              >
                                <ChevronLeft className="w-3.5 h-3.5" />
                              </button>
                              <span className="font-data text-[11px] text-zinc-400 tabular-nums px-1">
                                {roomLivePage}/{roomLiveTotalPages}
                              </span>
                              <button
                                type="button"
                                disabled={roomLivePage >= roomLiveTotalPages || roomLiveLoading}
                                onClick={() =>
                                  setRoomLivePage((p) =>
                                    Math.min(roomLiveTotalPages, p + 1)
                                  )
                                }
                                aria-label="Next room trending page"
                                className="w-7 h-7 rounded-lg bg-[#06070A] border border-white/10 text-zinc-300 hover:text-white disabled:opacity-35 inline-flex items-center justify-center cursor-pointer"
                              >
                                <ChevronRight className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          )}
                        </div>
                      </div>

                      {roomLiveLoading && roomLiveSongs.length === 0 ? (
                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4 gap-2.5 md:gap-3 lg:gap-4">
                          {Array.from({ length: 4 }).map((_, idx) => (
                            <div
                              key={idx}
                              className="h-[76px] rounded-xl bg-[#06070A] border border-white/[0.07] animate-pulse"
                            />
                          ))}
                        </div>
                      ) : (
                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4 gap-2.5 md:gap-3 lg:gap-4">
                          {roomLiveSongs.map((song) => {
                            const lengthKind = getLiveSongLengthKind(song, failedYoutubeSet);
                            const isCurrent = playerSnapshot.liveSongId === song.id;
                            const isPlayingThis = isCurrent && isCurrentPlaying;
                            const popCount = roomPopCounts[song.id] ?? 0;
                            const isPopped = userPoppedKeys.has(song.id);
                            const fallbackStats = getArtistWeeklyStats(
                              song.artist,
                              listenBrainzInsights
                            );
                            const listensLabel = formatWeeklyListens(
                              song.listensThisWeek ?? fallbackStats.listensThisWeek
                            );

                            return (
                              <article
                                key={song.id}
                                className={`rounded-xl border p-3 h-full flex items-center justify-between gap-2.5 min-w-0 transition-colors ${
                                  isCurrent
                                    ? 'bg-[#140E09] border-[#EA843D]/70'
                                    : 'bg-[#06070A] border-white/[0.08] hover:border-white/20'
                                }`}
                              >
                                <div className="flex items-center gap-2.5 min-w-0 flex-1">
                                  <div className="relative w-11 h-11 rounded-lg overflow-hidden border border-white/10 shrink-0 bg-[#12131A] flex items-center justify-center">
                                    <Music className="w-4 h-4 text-zinc-600 absolute" aria-hidden="true" />
                                    {song.cover_url && (
                                      <img
                                        src={toThumbnailCoverUrl(song.cover_url, 48) || song.cover_url}
                                        alt={`${song.title} by ${song.artist}`}
                                        width={44}
                                        height={44}
                                        loading="lazy"
                                        decoding="async"
                                        referrerPolicy="no-referrer"
                                        onError={(e) => {
                                          if (song.youtube_id && !e.currentTarget.src.includes('mqdefault.jpg')) {
                                            e.currentTarget.src = `https://i.ytimg.com/vi/${song.youtube_id}/mqdefault.jpg`;
                                          } else {
                                            e.currentTarget.style.display = 'none';
                                          }
                                        }}
                                        className="relative w-full h-full object-cover"
                                      />
                                    )}
                                    {isCurrent && (
                                      <span className="absolute inset-0 bg-black/45 flex items-center justify-center">
                                        <CoverEqualizerBars
                                          playing={isPlayingThis}
                                          frozen={!isPlayingThis}
                                        />
                                      </span>
                                    )}
                                  </div>
                                  <div className="min-w-0 flex-1">
                                    <p className="text-xs font-bold text-white truncate leading-snug">
                                      {song.title}
                                    </p>
                                    <p className="text-[11px] text-zinc-400 truncate mt-0.5">
                                      {song.artist}
                                    </p>
                                    <p className="font-data text-[10px] truncate mt-0.5">
                                      <span className="text-[#F5B041]">{song.vibe}</span>
                                      <span className="text-zinc-500"> · </span>
                                      <span
                                        className={
                                          lengthKind === 'preview'
                                            ? 'text-[#F5B041] font-semibold'
                                            : 'text-emerald-300 font-semibold'
                                        }
                                      >
                                        {lengthKind === 'preview' ? 'PREVIEW - 30S' : 'FULL'}
                                      </span>
                                      {listensLabel && (
                                        <span className="text-zinc-400"> · {listensLabel}</span>
                                      )}
                                    </p>
                                    {lengthKind === 'preview' && (
                                      <p className="text-[10px] font-medium text-[#F5B041]/90 truncate mt-0.5">
                                        Exact full version not found - playing preview
                                      </p>
                                    )}
                                  </div>
                                </div>

                                <div className="flex items-center gap-1 shrink-0">
                                  <button
                                    type="button"
                                    aria-pressed={isPopped}
                                    onClick={() =>
                                      void handlePopCuratedTrack({
                                        trackKey: song.id,
                                        roomKey: activeRoom,
                                        roomTitle: activeRoomMeta.label,
                                        title: song.title,
                                        artist: song.artist,
                                        spotifyUrl: song.spotify_url,
                                        youtubeVideoId:
                                          song.youtube_id ||
                                          findClientCatalogYoutubeId(song.title, song.artist),
                                        mp3Url: song.audio_url || song.preview_url,
                                        coverImage: song.cover_url,
                                        saveToDb: true,
                                        liveSong: song,
                                      })
                                    }
                                    aria-label={isPopped ? `Un-POP ${song.title}` : `POP ${song.title}`}
                                    className={`inline-flex items-center gap-0.5 h-7 px-1.5 rounded-lg border text-[10px] font-bold cursor-pointer transition-colors ${
                                      isPopped
                                        ? 'bg-[#EA843D] border-[#EA843D] text-[#050507]'
                                        : 'bg-white/[0.05] border-white/10 hover:border-[#EA843D]/50 text-[#EA843D]'
                                    }`}
                                  >
                                    <Flame className="w-2.5 h-2.5" />
                                    {popCount > 0 && (
                                      <span className="font-data tabular-nums">{popCount}</span>
                                    )}
                                  </button>

                                  <button
                                    type="button"
                                    onClick={() => handleToggleFavorite(song.id)}
                                    aria-pressed={favoriteIds.includes(song.id)}
                                    aria-label={
                                      favoriteIds.includes(song.id)
                                        ? `Remove ${song.title} from liked songs`
                                        : `Like ${song.title}`
                                    }
                                    className={`w-7 h-7 rounded-lg border inline-flex items-center justify-center cursor-pointer transition-colors ${
                                      favoriteIds.includes(song.id)
                                        ? 'bg-[#EA843D]/15 border-[#EA843D] text-[#EA843D]'
                                        : 'bg-white/[0.05] border-white/10 text-zinc-400 hover:text-white'
                                    }`}
                                  >
                                    <Heart
                                      className={`w-3 h-3 ${
                                        favoriteIds.includes(song.id) ? 'fill-current' : ''
                                      }`}
                                    />
                                  </button>

                                  <AddToPlaylistButton
                                    song={{
                                      songTitle: song.title,
                                      artist: song.artist,
                                      coverUrl: song.cover_url,
                                      previewUrl: song.preview_url,
                                      fullUrl: song.audio_url,
                                    }}
                                    size="xs"
                                    variant="box"
                                    className="rounded-lg"
                                  />

                                  <OfflineDownloadButton
                                    target={{ kind: 'song', song }}
                                    compact
                                  />

                                  <button
                                    type="button"
                                    onClick={() => {
                                      if (isPlayingThis) {
                                        sonicPlayerRef.current?.togglePlay();
                                      } else {
                                        sonicPlayerRef.current?.playLiveSong(song, roomLiveSongs);
                                      }
                                    }}
                                    aria-label={
                                      isPlayingThis
                                        ? `Pause ${song.title}`
                                        : `Play ${song.title}`
                                    }
                                    className="w-7 h-7 rounded-lg bg-[#EA843D] hover:bg-[#F59A55] text-[#050507] inline-flex items-center justify-center cursor-pointer transition-colors"
                                  >
                                    {isPlayingThis ? (
                                      <Pause className="w-3 h-3 fill-current" />
                                    ) : (
                                      <Play className="w-3 h-3 fill-current" />
                                    )}
                                  </button>
                                </div>
                              </article>
                            );
                          })}
                        </div>
                      )}

                      {roomLiveTotal > 20 && (
                        <p className="font-data text-[10px] text-zinc-500 text-right tabular-nums">
                          Showing {(roomLivePage - 1) * 20 + 1}–
                          {Math.min(roomLivePage * 20, roomLiveTotal)} of {roomLiveTotal} room tracks
                        </p>
                      )}
                    </section>
                  )}

                  {/* ACTIVE ROOM TAB CONTENT */}
                  {roomTab === 'free-library' ? (
                    <FreeLibrarySubsection
                      activeJamendoTrackId={playerSnapshot.jamendoTrackId ?? null}
                      playbackStatus={playerSnapshot.status}
                      beatsUsername={beatsUsername}
                      onBeatsUsernameChange={setBeatsUsername}
                      onRewardsUpdated={() => void fetchBeatsLeaderboard()}
                      onInspectUser={(name) => void handleInspectUser(name)}
                      onPlayTrack={(track, queue) =>
                        sonicPlayerRef.current?.playJamendoTrack(track, queue)
                      }
                      onEnqueueTrack={(track) =>
                        sonicPlayerRef.current?.enqueueJamendoTrack(track)
                      }
                    />
                  ) : roomTab === 'youtube' ? (
                    <WatchOnYouTubeRoomTab
                      roomKey={activeRoom}
                      roomLabel={activeRoomMeta.label}
                      songs={YOUTUBE_ROOMS_CATALOG[activeRoom]}
                      activeVideoId={playerSnapshot.youtubeVideoId ?? null}
                      isVideoModeActive={Boolean(
                        playerSnapshot.youtubeTrackId || playerSnapshot.activeMode === 'video'
                      )}
                      isPlaying={isCurrentPlaying}
                      roomPopCounts={roomPopCounts}
                      poppingTrackKey={poppingTrackKey}
                      onPlayVideo={(song, queueSongs) => {
                        sonicPlayerRef.current?.playYouTubeCatalogTrack(
                          {
                            id: song.id,
                            title: song.title,
                            artist: song.artist,
                            youtubeVideoId: song.youtubeVideoId,
                            roomLabel: activeRoomMeta.label,
                            vibe: song.vibe,
                            year: song.year,
                          },
                          queueSongs.map((item) => ({
                            id: item.id,
                            title: item.title,
                            artist: item.artist,
                            youtubeVideoId: item.youtubeVideoId,
                            roomLabel: activeRoomMeta.label,
                            vibe: item.vibe,
                            year: item.year,
                          }))
                        );
                      }}
                      onPopSong={(song) => {
                        void handlePopCuratedTrack({
                          trackKey: song.id,
                          roomKey: activeRoom,
                          roomTitle: activeRoomMeta.label,
                          title: song.title,
                          artist: song.artist,
                          youtubeVideoId: song.youtubeVideoId,
                          coverImage: `https://i.ytimg.com/vi/${encodeURIComponent(song.youtubeVideoId)}/hqdefault.jpg`,
                        });
                      }}
                    />
                  ) : activeRoom === 'elsewhere' ? (
                    <ElsewhereRoomSubsection
                      activeSonicTrackId={activeTrackId}
                      activeMode={playerSnapshot.activeMode}
                      isPlaying={isCurrentPlaying}
                      favoriteIds={favoriteIds}
                      roomPopCounts={roomPopCounts}
                      failedYoutubeIds={playerSnapshot.failedYoutubeIds}
                      poppingTrackKey={poppingTrackKey}
                      listenBrainzInsights={listenBrainzInsights}
                      onPlayTrackInMode={handlePlayTrackInMode}
                      onToggleFavorite={handleToggleFavorite}
                      onPopTrack={(input) => void handlePopCuratedTrack(input)}
                    />
                  ) : activeRoom === 'on-the-radar' ? (
                    <OnTheRadarUploadsSubsection
                      activeRadarUploadId={playerSnapshot.radarUploadId ?? null}
                      activeSonicTrackId={activeTrackId}
                      activeMode={playerSnapshot.activeMode}
                      sonicIsPlaying={isCurrentPlaying}
                      playbackStatus={playerSnapshot.status}
                      beatsUsername={beatsUsername}
                      onBeatsUsernameChange={setBeatsUsername}
                      onRewardsUpdated={() => void fetchBeatsLeaderboard()}
                      onInspectUser={(name) => void handleInspectUser(name)}
                      openUploadRequestKey={radarUploadRequestKey}
                      openAdminRequestKey={radarAdminRequestKey}
                      viewSection={
                        roomTab === 'voices'
                          ? 'voices'
                          : roomTab === 'playlists'
                            ? 'playlists'
                            : 'shelves'
                      }
                      roomPopCounts={roomPopCounts}
                      failedYoutubeIds={playerSnapshot.failedYoutubeIds}
                      poppingTrackKey={poppingTrackKey}
                      listenBrainzInsights={listenBrainzInsights}
                      onPlaySonicTrackInMode={handlePlayTrackInMode}
                      onPopCuratedTrack={(input) => void handlePopCuratedTrack(input)}
                      onPlayTrack={(track, queue) =>
                        sonicPlayerRef.current?.playRadarUpload(track, queue)
                      }
                      onEnqueueTrack={(track) =>
                        sonicPlayerRef.current?.enqueueRadarUpload(track)
                      }
                    />
                  ) : activeRoom === 'rnb' ? (
                    roomTab === 'voices' ? (
                      <ModernRnbSubsection
                        viewSection="voices"
                        activeSonicTrackId={activeTrackId}
                        activeMode={playerSnapshot.activeMode}
                        isPlaying={isCurrentPlaying}
                        requestedArtistId={requestedArtistId}
                        roomPopCounts={roomPopCounts}
                        failedYoutubeIds={playerSnapshot.failedYoutubeIds}
                        poppingTrackKey={poppingTrackKey}
                        listenBrainzInsights={listenBrainzInsights}
                        onPlayPlaylistInOrb={handlePlayModernPlaylist}
                        onPlayTrackId={handlePlayTrackId}
                        onPlayTrackInMode={handlePlayTrackInMode}
                        onPopTrack={(input) => void handlePopCuratedTrack(input)}
                      />
                    ) : roomTab === 'playlists' ? (
                      <ModernRnbSubsection
                        viewSection="playlists"
                        activeSonicTrackId={activeTrackId}
                        activeMode={playerSnapshot.activeMode}
                        isPlaying={isCurrentPlaying}
                        requestedArtistId={requestedArtistId}
                        roomPopCounts={roomPopCounts}
                        failedYoutubeIds={playerSnapshot.failedYoutubeIds}
                        poppingTrackKey={poppingTrackKey}
                        listenBrainzInsights={listenBrainzInsights}
                        onPlayPlaylistInOrb={handlePlayModernPlaylist}
                        onPlayTrackId={handlePlayTrackId}
                        onPlayTrackInMode={handlePlayTrackInMode}
                        onPopTrack={(input) => void handlePopCuratedTrack(input)}
                      />
                    ) : (
                      <div className="space-y-6">
                        {(rnbShelf === 'separated' || rnbShelf === 'modern') && (
                          <ModernRnbSubsection
                            viewSection="shelves"
                            activeSonicTrackId={activeTrackId}
                            activeMode={playerSnapshot.activeMode}
                            isPlaying={isCurrentPlaying}
                            requestedArtistId={requestedArtistId}
                            roomPopCounts={roomPopCounts}
                            failedYoutubeIds={playerSnapshot.failedYoutubeIds}
                            poppingTrackKey={poppingTrackKey}
                            listenBrainzInsights={listenBrainzInsights}
                            onPlayPlaylistInOrb={handlePlayModernPlaylist}
                            onPlayTrackId={handlePlayTrackId}
                            onPlayTrackInMode={handlePlayTrackInMode}
                            onPopTrack={(input) => void handlePopCuratedTrack(input)}
                          />
                        )}

                        {(rnbShelf === 'separated' || rnbShelf === 'classic') && (
                          <div className="space-y-4">
                            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
                              <div>
                                <p className="font-data text-xs font-semibold uppercase tracking-[0.14em] text-[#EA843D]">
                                  Separated Classic Shelf · Heritage R&amp;B &amp; Soul
                                </p>
                                <h3 className="text-xl sm:text-2xl font-extrabold text-white mt-0.5">
                                  90s Classics, 2000s Slow Jams &amp; Traditional Soul
                                </h3>
                              </div>
                              <span className="text-xs text-zinc-400">
                                Kept separate from Modern R&amp;B
                              </span>
                            </div>

                            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                              {CLASSIC_RNB_CRATES.map((crate) => (
                                <article
                                  key={crate.id}
                                  className="rounded-2xl bg-[#0A0C12] border border-white/[0.08] p-5 flex flex-col justify-between hover:border-[#EA843D]/45 transition-colors"
                                >
                                  <div>
                                    <div className="flex items-center justify-between gap-2 text-xs text-zinc-400">
                                      <span className="font-data font-semibold text-[#EA843D]">
                                        {crate.era}
                                      </span>
                                      <Disc className="w-4 h-4 text-zinc-500" />
                                    </div>
                                    <h4 className="text-lg font-extrabold text-white mt-2">
                                      {crate.title}
                                    </h4>
                                    <p className="text-xs text-zinc-300 mt-1 leading-relaxed">
                                      {crate.sound}
                                    </p>

                                    <div className="mt-4 pt-3 border-t border-white/[0.08] space-y-2">
                                      {crate.tracks.map((track) => {
                                        const isCurrent = activeTrackId === track.id;
                                        const isPlayingThis = isCurrent && isCurrentPlaying;
                                        const isHighlighted = isTrackActiveState(track.id);
                                        const popCount = roomPopCounts[track.id] ?? 0;
                                        const canPlayTrack = Boolean(
                                          track.mp3Url || track.youtubeVideoId || track.previewUrl
                                        );
                                        return (
                                          <div
                                            key={track.id}
                                            className={`rounded-xl px-2.5 py-2 border transition-colors ${
                                              isHighlighted || isCurrent
                                                ? 'bg-[#140E09] border-[#EA843D]/70'
                                                : 'bg-[#06070A] border-white/[0.07]'
                                            }`}
                                          >
                                            <div className="flex items-center justify-between gap-2">
                                              {canPlayTrack ? (
                                                <button
                                                  type="button"
                                                  onClick={() =>
                                                    handlePlayTrackInMode(track.id, 'anibeats')
                                                  }
                                                  className="flex items-center gap-2 min-w-0 flex-1 text-left cursor-pointer"
                                                >
                                                  <div className="relative w-8 h-8 rounded-lg overflow-hidden border border-white/10 shrink-0">
                                                    <img
                                                      src={ROOM_COVER_MAP.rnb}
                                                      alt={`${track.title} cover`}
                                                      className="w-full h-full object-cover"
                                                    />
                                                    {isHighlighted ? (
                                                      <span className="absolute inset-0 bg-black/50 flex items-center justify-center">
                                                        <CoverEqualizerBars
                                                          playing={isPlayingThis}
                                                          frozen={!isPlayingThis}
                                                        />
                                                      </span>
                                                    ) : (
                                                      <span className="absolute inset-0 bg-black/35 flex items-center justify-center">
                                                        <Play className="w-3 h-3 text-white fill-current" />
                                                      </span>
                                                    )}
                                                  </div>
                                                  <div className="min-w-0">
                                                    <div className="flex items-center gap-1.5">
                                                      <p className="text-xs font-semibold text-white truncate">
                                                        {track.title}
                                                      </p>
                                                      {isHighlighted && (
                                                        <span className="font-data text-[8px] font-bold uppercase tracking-[0.12em] px-1 py-0.5 rounded bg-[#EA843D] text-[#050507] shrink-0">
                                                          NOW PLAYING
                                                        </span>
                                                      )}
                                                    </div>
                                                    <p className="text-[11px] text-zinc-400 truncate">
                                                      {track.artist}
                                                    </p>
                                                  </div>
                                                </button>
                                              ) : (
                                                <div className="flex items-center gap-2 min-w-0 flex-1">
                                                  <div className="relative w-8 h-8 rounded-lg overflow-hidden border border-white/10 shrink-0">
                                                    <img
                                                      src={ROOM_COVER_MAP.rnb}
                                                      alt={`${track.title} cover`}
                                                      className="w-full h-full object-cover"
                                                    />
                                                  </div>
                                                  <div className="min-w-0">
                                                    <p className="text-xs font-semibold text-white truncate">
                                                      {track.title}
                                                    </p>
                                                    <p className="text-[11px] text-zinc-400 truncate">
                                                      {track.artist}
                                                    </p>
                                                  </div>
                                                </div>
                                              )}
                                              <button
                                                type="button"
                                                disabled={poppingTrackKey === track.id}
                                                onClick={() =>
                                                  void handlePopCuratedTrack({
                                                    trackKey: track.id,
                                                    roomKey: 'rnb',
                                                    roomTitle: `R&B · ${crate.title}`,
                                                    title: track.title,
                                                    artist: track.artist,
                                                    spotifyUrl: track.spotifyUrl,
                                                    youtubeVideoId: track.youtubeVideoId,
                                                    mp3Url: track.mp3Url,
                                                  })
                                                }
                                                className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-white/[0.04] border border-white/10 hover:border-[#EA843D]/50 text-[10px] font-semibold text-[#EA843D] cursor-pointer shrink-0"
                                              >
                                                <Flame className="w-2.5 h-2.5" />
                                                <span className="font-data tabular-nums">
                                                  {popCount}
                                                </span>
                                              </button>
                                            </div>
                                          </div>
                                        );
                                      })}
                                    </div>
                                  </div>

                                  <div className="pt-3 mt-4 border-t border-white/[0.08] flex items-center justify-between gap-2 text-[11px] text-zinc-400">
                                    <span className="truncate">{crate.anchors.join(' · ')}</span>
                                    <span className="text-[10px] text-zinc-500 shrink-0">
                                      Plays inside ANIBEATS
                                    </span>
                                  </div>
                                </article>
                              ))}
                            </div>
                          </div>
                        )}
                      </div>
                    )
                  ) : roomTab === 'voices' ? (
                    /* Standard Room Voices View */
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      {standardRoomVoices.map((voice) => {
                        const isCurrent = activeTrackId === voice.trackId;
                        const isPlayingThis = isCurrent && isCurrentPlaying;
                        const isHighlighted = isTrackActiveState(voice.trackId);
                        const popCount = roomPopCounts[voice.trackId] ?? 0;
                        return (
                          <div
                            key={voice.trackId}
                            className={`rounded-xl p-3.5 border flex items-center justify-between gap-3 transition-colors ${
                              isHighlighted || isCurrent
                                ? 'bg-[#140E09] border-[#EA843D]/70'
                                : 'bg-[#0A0C12] border-white/[0.08] hover:border-white/20'
                            }`}
                          >
                            <div className="flex items-center gap-3 min-w-0 flex-1">
                              <div className="relative w-11 h-11 rounded-lg overflow-hidden border border-white/10 shrink-0">
                                <img
                                  src={ROOM_COVER_MAP[activeRoom]}
                                  alt={`${voice.trackTitle} cover`}
                                  className="w-full h-full object-cover"
                                />
                                {isHighlighted && (
                                  <span className="absolute inset-0 bg-black/45 flex items-center justify-center">
                                    <CoverEqualizerBars
                                      playing={isPlayingThis}
                                      frozen={!isPlayingThis}
                                    />
                                  </span>
                                )}
                              </div>
                              <div className="min-w-0 flex-1">
                                <div className="flex items-center gap-1.5">
                                  <p className="font-data text-[10px] uppercase tracking-wider text-[#EA843D] truncate">
                                    {voice.crateTitle}
                                  </p>
                                  {isHighlighted && (
                                    <span className="font-data text-[8px] font-bold uppercase tracking-[0.12em] px-1.5 py-0.5 rounded bg-[#EA843D] text-[#050507] shrink-0">
                                      NOW PLAYING
                                    </span>
                                  )}
                                </div>
                                <p className="text-sm font-bold text-white truncate mt-0.5">
                                  {voice.artist}
                                </p>
                                <p className="text-xs text-zinc-400 truncate">
                                  {voice.trackTitle} · {formatDurationMs(voice.durationMs)}
                                </p>
                                {(() => {
                                  const lbStats = getArtistWeeklyStats(
                                    voice.artist,
                                    listenBrainzInsights
                                  );
                                  const listensLabel = formatWeeklyListens(
                                    lbStats.listensThisWeek
                                  );
                                  if (!listensLabel && lbStats.similarArtists.length === 0) {
                                    return null;
                                  }
                                  return (
                                    <div className="mt-1 space-y-0.5">
                                      {listensLabel && (
                                        <p className="font-data text-[10px] font-semibold text-[#F5B041] truncate">
                                          🔥 {listensLabel} listens this week
                                        </p>
                                      )}
                                      {lbStats.similarArtists.length > 0 && (
                                        <p className="text-[10px] text-zinc-400 truncate">
                                          Listeners also play: {lbStats.similarArtists.join(', ')}
                                        </p>
                                      )}
                                    </div>
                                  );
                                })()}
                              </div>
                            </div>

                            <div className="flex items-center gap-1.5 shrink-0">
                              {voice.canPlayTrack && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    handlePlayTrackInMode(voice.trackId, 'anibeats')
                                  }
                                  aria-label={`Play ${voice.trackTitle}`}
                                  className="w-8 h-8 rounded-lg bg-[#EA843D] hover:bg-[#F59A55] text-[#050507] inline-flex items-center justify-center cursor-pointer"
                                >
                                  {isPlayingThis ? (
                                    <Pause className="w-3.5 h-3.5 fill-current" />
                                  ) : (
                                    <Play className="w-3.5 h-3.5 fill-current" />
                                  )}
                                </button>
                              )}
                              <button
                                type="button"
                                disabled={poppingTrackKey === voice.trackId}
                                onClick={() =>
                                  void handlePopCuratedTrack({
                                    trackKey: voice.trackId,
                                    roomKey: activeRoom,
                                    roomTitle: activeRoomMeta.label,
                                    title: voice.trackTitle,
                                    artist: voice.artist,
                                    note: voice.crateTitle,
                                    spotifyUrl: voice.spotifyUrl,
                                    youtubeVideoId: voice.youtubeVideoId,
                                    mp3Url: voice.mp3Url,
                                  })
                                }
                                className="inline-flex items-center gap-1 h-8 px-2.5 rounded-lg bg-white/[0.05] border border-white/10 text-[11px] font-bold text-[#EA843D] cursor-pointer"
                              >
                                <Flame className="w-3 h-3" />
                                <span className="font-data tabular-nums">{popCount}</span>
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  ) : (
                    /* Standard Room Shelves & Playlists */
                    (() => {
                      const standardRoomKey = activeRoom as OriginalStandardRoomKey;
                      const roomItems = OTHER_ROOMS_CONTENT[standardRoomKey] ?? [];
                      return (
                        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                          {roomItems.map((item) => {
                            const parsedSpotify = parseSpotifyUrl(item.spotifyUrl);
                            const itemPlaying = item.tracks.some(
                              (t) => t.id === activeTrackId && isCurrentPlaying
                            );
                            return (
                              <article
                                key={item.id}
                                className="rounded-2xl bg-[#0A0C12] border border-white/[0.08] p-5 flex flex-col justify-between gap-4"
                              >
                                <div className="space-y-3">
                                  <div className="flex flex-wrap items-start justify-between gap-3">
                                    <div>
                                      <p className="font-data text-[10px] font-semibold uppercase tracking-[0.14em] text-[#EA843D]">
                                        {item.subtitle}
                                      </p>
                                      <h3 className="text-lg sm:text-xl font-extrabold text-white mt-0.5">
                                        {item.title}
                                      </h3>
                                    </div>

                                    {item.tracks.some((t) =>
                                      Boolean(t.mp3Url || t.youtubeVideoId || t.previewUrl)
                                    ) && (
                                      <button
                                        type="button"
                                        onClick={() =>
                                          handlePlayRoomItem(standardRoomKey, item.id)
                                        }
                                        className="inline-flex items-center gap-1.5 min-h-[34px] px-3 py-1.5 rounded-xl bg-[#EA843D] hover:bg-[#F59A55] text-[#050507] text-xs font-bold whitespace-nowrap cursor-pointer transition-colors"
                                      >
                                        {itemPlaying ? (
                                          <Pause className="w-3.5 h-3.5 fill-current" />
                                        ) : (
                                          <Play className="w-3.5 h-3.5 fill-current" />
                                        )}
                                        <span>{itemPlaying ? 'Playing' : 'Play Playlist'}</span>
                                      </button>
                                    )}
                                  </div>

                                  <p className="text-xs text-zinc-400 leading-relaxed">
                                    {item.description}
                                  </p>

                                  <div className="space-y-2 pt-2 border-t border-white/[0.08]">
                                    {item.tracks.map((track) => {
                                      const isCurrent = activeTrackId === track.id;
                                      const isPlayingThis = isCurrent && isCurrentPlaying;
                                      const isHighlighted = isTrackActiveState(track.id);
                                      const isSaved = favoriteIds.includes(track.id);
                                      const popCount = roomPopCounts[track.id] ?? 0;
                                      const hasValidYt =
                                        isValidYtId(track.youtubeVideoId) &&
                                        !failedYoutubeSet.has(track.youtubeVideoId.trim());
                                      const canPlayTrack = Boolean(
                                        track.mp3Url || hasValidYt || track.previewUrl
                                      );

                                      return (
                                        <div
                                          key={track.id}
                                          className={`rounded-xl p-2.5 border transition-colors ${
                                            isHighlighted || isCurrent
                                              ? 'bg-[#140E09] border-[#EA843D]/70'
                                              : 'bg-[#06070A] border-white/[0.07] hover:border-white/20'
                                          }`}
                                        >
                                          <div className="flex flex-wrap sm:flex-nowrap items-center justify-between gap-2">
                                            {canPlayTrack ? (
                                              <button
                                                type="button"
                                                onClick={() =>
                                                  handlePlayTrackInMode(track.id, 'anibeats')
                                                }
                                                className="flex items-center gap-2.5 min-w-0 flex-1 text-left cursor-pointer"
                                              >
                                                <div className="relative w-9 h-9 rounded-lg overflow-hidden border border-white/10 shrink-0">
                                                  <img
                                                    src={ROOM_COVER_MAP[standardRoomKey]}
                                                    alt={`${track.title} cover`}
                                                    className="w-full h-full object-cover"
                                                  />
                                                  {isHighlighted ? (
                                                    <span className="absolute inset-0 bg-black/50 flex items-center justify-center">
                                                      <CoverEqualizerBars
                                                        playing={
                                                          isPlayingThis &&
                                                          playerSnapshot.activeMode === 'anibeats'
                                                        }
                                                        frozen={
                                                          !(
                                                            isPlayingThis &&
                                                            playerSnapshot.activeMode === 'anibeats'
                                                          )
                                                        }
                                                      />
                                                    </span>
                                                  ) : (
                                                    <span className="absolute inset-0 bg-black/35 flex items-center justify-center">
                                                      <Play className="w-3 h-3 text-white fill-current" />
                                                    </span>
                                                  )}
                                                </div>
                                                <div className="min-w-0">
                                                  <div className="flex items-center gap-1.5">
                                                    <p className="text-xs font-semibold text-white truncate">
                                                      {track.title}
                                                    </p>
                                                    {isHighlighted && (
                                                      <span className="font-data text-[8px] font-bold uppercase tracking-[0.12em] px-1.5 py-0.5 rounded bg-[#EA843D] text-[#050507] shrink-0">
                                                        NOW PLAYING
                                                      </span>
                                                    )}
                                                  </div>
                                                  <p className="font-data text-[10px] text-zinc-400 truncate tabular-nums">
                                                    {track.artist} · {formatDurationMs(track.durationMs)}
                                                  </p>
                                                </div>
                                              </button>
                                            ) : (
                                              <div className="flex items-center gap-2.5 min-w-0 flex-1">
                                                <div className="relative w-9 h-9 rounded-lg overflow-hidden border border-white/10 shrink-0">
                                                  <img
                                                    src={ROOM_COVER_MAP[standardRoomKey]}
                                                    alt={`${track.title} cover`}
                                                    className="w-full h-full object-cover"
                                                  />
                                                </div>
                                                <div className="min-w-0">
                                                  <p className="text-xs font-semibold text-white truncate">
                                                    {track.title}
                                                  </p>
                                                  <p className="font-data text-[10px] text-zinc-400 truncate tabular-nums">
                                                    {track.artist} · {formatDurationMs(track.durationMs)}
                                                  </p>
                                                </div>
                                              </div>
                                            )}

                                            <div className="flex items-center gap-1 shrink-0">
                                              {hasValidYt && (
                                                <button
                                                  type="button"
                                                  onClick={() =>
                                                    handlePlayTrackInMode(track.id, 'video')
                                                  }
                                                  className={`inline-flex items-center gap-1 px-2 py-1 rounded-md text-[10px] font-semibold border cursor-pointer ${
                                                    isCurrent &&
                                                    playerSnapshot.activeMode === 'video'
                                                      ? 'bg-white text-[#050507] border-white'
                                                      : 'bg-white/[0.04] text-zinc-200 border-white/10'
                                                  }`}
                                                >
                                                  <Film className="w-2.5 h-2.5" />
                                                  <span>Video</span>
                                                </button>
                                              )}

                                              <button
                                                type="button"
                                                disabled={poppingTrackKey === track.id}
                                                onClick={() =>
                                                  void handlePopCuratedTrack({
                                                    trackKey: track.id,
                                                    roomKey: standardRoomKey,
                                                    roomTitle: activeRoomMeta.label,
                                                    title: track.title,
                                                    artist: track.artist,
                                                    note: item.title,
                                                    spotifyUrl: track.spotifyUrl,
                                                    youtubeVideoId: track.youtubeVideoId,
                                                    mp3Url: track.mp3Url,
                                                  })
                                                }
                                                className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-white/[0.04] border border-white/10 hover:border-[#EA843D]/50 text-[10px] font-semibold text-[#EA843D] cursor-pointer"
                                              >
                                                <Flame className="w-2.5 h-2.5" />
                                                <span className="font-data tabular-nums">
                                                  {popCount}
                                                </span>
                                              </button>

                                              <button
                                                type="button"
                                                onClick={() => handleToggleFavorite(track.id)}
                                                aria-label={isSaved ? 'Remove saved' : 'Save track'}
                                                className={`w-6 h-6 rounded inline-flex items-center justify-center cursor-pointer ${
                                                  isSaved
                                                    ? 'text-[#EA843D]'
                                                    : 'text-zinc-500 hover:text-white'
                                                }`}
                                              >
                                                <Heart
                                                  className={`w-3 h-3 ${
                                                    isSaved ? 'fill-current' : ''
                                                  }`}
                                                />
                                              </button>

                                              <AddToPlaylistButton
                                                song={{
                                                  songTitle: track.title,
                                                  artist: track.artist,
                                                  coverUrl: ROOM_COVER_MAP[standardRoomKey],
                                                  previewUrl: track.previewUrl,
                                                  fullUrl: track.mp3Url,
                                                }}
                                                size="xs"
                                              />
                                            </div>
                                          </div>
                                        </div>
                                      );
                                    })}
                                  </div>
                                </div>
                              </article>
                            );
                          })}
                        </div>
                      );
                    })()
                  )}
                </motion.div>
              ) : centerView === 'liked' ? (
                /* MY LIBRARY: LIKED SONGS */
                <motion.div
                  key="center-liked"
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -4 }}
                  transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
                  className="pb-6"
                >
                  <LikedSongsSection
                    onBackToLobby={goToLobby}
                    activeTitle={nowPlayingTitle}
                    activeArtist={nowPlayingArtist}
                    isPlaying={isCurrentPlaying}
                    onPlaySong={playSongByMetadata}
                    onTogglePlayPause={() => sonicPlayerRef.current?.togglePlay()}
                    fallbackCover={dailyDropCoverImg}
                    onNotify={showPopToast}
                  />
                </motion.div>
              ) : centerView === 'playlists' ? (
                /* MY LIBRARY: PLAYLISTS */
                <motion.div
                  key="center-playlists"
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -4 }}
                  transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
                  className="pb-6"
                >
                  <MyPlaylistsSection
                    onBackToLobby={goToLobby}
                    currentSong={currentSongMeta}
                    activeTitle={nowPlayingTitle}
                    activeArtist={nowPlayingArtist}
                    isPlaying={isCurrentPlaying}
                    onPlaySong={playSongByMetadata}
                    onTogglePlayPause={() => sonicPlayerRef.current?.togglePlay()}
                    fallbackCover={dailyDropCoverImg}
                    onNotify={showPopToast}
                  />
                </motion.div>
              ) : centerView === 'popping' ? (
                /* COMMUNITY: WHAT'S POPPING VIEW */
                <motion.div
                  key="center-popping"
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -4 }}
                  transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
                  className="pb-6"
                >
                  <PopsFeedSection
                    variant="full"
                    onBackToLobby={goToLobby}
                    hasSelectedSong={isNowPlayingSong}
                    nowPlayingTitle={nowPlayingTitle}
                    nowPlayingArtist={nowPlayingArtist}
                    currentPopCount={currentPopCount}
                    onPopNowPlaying={triggerPopNowPlaying}
                    onPlayPop={handlePlayPopDto}
                  />
                </motion.div>
              ) : (
                /* COMMUNITY: BEATS LEADERBOARD VIEW */
                <motion.div
                  key="center-leaderboard"
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -4 }}
                  transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
                  className="space-y-4 pb-6"
                >
                  <div className="flex items-center justify-between gap-3">
                    <button
                      type="button"
                      onClick={goToLobby}
                      className="inline-flex items-center gap-1.5 min-h-[36px] px-3 py-1.5 rounded-xl bg-[#0A0C12] hover:bg-white/[0.08] border border-white/10 text-xs font-semibold text-white cursor-pointer"
                    >
                      <ArrowLeft className="w-3.5 h-3.5 text-[#EA843D]" />
                      <span>Back to Lobby</span>
                    </button>
                  </div>

                  <BeatsLeaderboardSection
                    data={leaderboardData}
                    loading={leaderboardLoading}
                    username={beatsUsername}
                    onChangeUsername={setBeatsUsername}
                    onRefresh={() => void fetchBeatsLeaderboard()}
                    onInspectUser={(name) => void handleInspectUser(name)}
                    onOpenCertificate={handleOpenCertificate}
                  />
                </motion.div>
              )}
            </AnimatePresence>

            <footer className="mt-6 pt-4 border-t border-white/[0.06] pb-3 text-center space-y-1">
              {playerSnapshot.isPodcast && playerSnapshot.podcastEpisode && (
                <p className="text-[11px] font-medium text-zinc-300 leading-relaxed">
                  Now playing podcast: {playerSnapshot.podcastEpisode.podcastTitle} · Creator:{' '}
                  {playerSnapshot.podcastEpisode.podcastAuthor} · Streamed via creator RSS feed
                </p>
              )}
              <p className="text-[11px] text-zinc-500 leading-relaxed">
                THE VAULT curated lists originally from Spotify &amp; Apple Music · Podcasts via Podcast Index, iTunes &amp; creator RSS feeds.
              </p>
              <p className="text-[11px] text-zinc-500 leading-relaxed">
                Lyrics via lrclib / YouTube Music / Genius. Patterns from ytmusicapi, Opentune, Musix, Auralis, Stretto, Podverse, AntennaPod, Castopod, gPodder.
              </p>
            </footer>
          </div>
        </div>

        {/* RIGHT = LIVE + NOW PLAYING (Fixed Panel) */}
        <aside
          aria-label="Now Playing and Live Community POP feed"
          className="hidden xl:flex xl:flex-col xl:w-[312px] 2xl:w-[336px] xl:shrink-0 xl:h-full bg-[#09080A] border-l border-white/[0.08] p-3.5"
        >
          {renderRightPanel(false)}
        </aside>

        {/* Mobile/Tablet Right Live Drawer */}
        {mobileLiveOpen && (
          <div className="xl:hidden fixed inset-0 z-50 flex justify-end">
            <div
              className="fixed inset-0 bg-black/75 backdrop-blur-sm"
              onClick={() => setMobileLiveOpen(false)}
              aria-hidden="true"
            />
            <aside className="relative z-10 w-[330px] max-w-[90vw] h-full bg-[#09080A] border-l border-white/[0.08] p-4 flex flex-col">
              <div className="flex justify-end mb-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setMobileLiveOpen(false)}
                  aria-label="Close Live panel"
                  className="w-8 h-8 rounded-lg inline-flex items-center justify-center text-zinc-400 hover:text-white cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="flex-1 min-h-0">{renderRightPanel(true)}</div>
            </aside>
          </div>
        )}
      </div>

      {/* =================================================================
          PERSISTENT 3D SONIC ORB ENGINE (ALWAYS MOUNTED FOR AUDIO, MODAL WHEN OPENED)
         ================================================================= */}
      <div
        role={sonicOrbModalOpen ? 'dialog' : undefined}
        aria-modal={sonicOrbModalOpen ? true : undefined}
        aria-label={sonicOrbModalOpen ? '3D Sonic Orb Player' : undefined}
        className={
          sonicOrbModalOpen
            ? 'fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto'
            : 'fixed -left-[9999px] top-0 w-[860px] opacity-0 pointer-events-none -z-50'
        }
        onClick={() => {
          if (sonicOrbModalOpen) setSonicOrbModalOpen(false);
        }}
      >
        <div
          onClick={(e) => e.stopPropagation()}
          className={sonicOrbModalOpen ? 'w-full max-w-5xl relative' : 'w-full'}
        >
          {sonicOrbModalOpen && (
            <button
              type="button"
              onClick={() => setSonicOrbModalOpen(false)}
              aria-label="Close 3D Sonic Orb modal"
              className="absolute -top-3 -right-3 z-20 w-9 h-9 rounded-full bg-[#0A0C12] border border-white/15 text-white hover:border-[#EA843D] inline-flex items-center justify-center cursor-pointer shadow-lg"
            >
              <X className="w-4 h-4" />
            </button>
          )}
          <BeatsSonicPlayer
            ref={sonicPlayerRef}
            queue={activePlaylistQueue}
            activeTrackId={activeTrackId}
            podcastUsername={beatsUsername}
            spotifyEmbedHostRef={spotifyEmbedHostRef}
            youtubeAudioHostRef={youtubeAudioHostRef}
            onSelectTrack={setActiveTrackId}
            onStateChange={setPlayerSnapshot}
            onPodcastProgressSaved={setPodcastContinueList}
            onAudiobookProgress={handleAudiobookProgressSaved}
            onAudiobookPauseBookmark={handleAudiobookPauseBookmark}
            onAudiobookSpeedChanged={handleAudiobookSpeedChanged}
            onLiveTrackSkippedEarly={handleVibeEarlySkip}
            onLiveQueueRunningLow={handleVibeQueueRunningLow}
          />
        </div>
      </div>

      {/* Listener Profile & Music Legend Certificate Modals */}
      <BeatsUserProfileModal
        profile={inspectedUserProfile}
        open={profileModalOpen}
        onClose={() => setProfileModalOpen(false)}
        onOpenCertificate={handleOpenCertificate}
      />

      <BeatsLegendCertificateModal
        profile={certificateProfile}
        open={certificateModalOpen}
        onClose={() => setCertificateModalOpen(false)}
      />

      {/* =================================================================
          SINGLE PERSISTENT YOUTUBE IFRAME HOST:
          - Hidden audio-only in fixed bottom bar by default
          - Seamlessly expands inside Right Panel "NOW PLAYING" when Watch Video is clicked (no reload/interrupt)
         ================================================================= */}
      <div
        aria-hidden={!isNowPlayingVideoExpanded || !videoHostRect}
        style={
          isNowPlayingVideoExpanded && videoHostRect
            ? {
                position: 'fixed',
                top: videoHostRect.top,
                left: videoHostRect.left,
                width: videoHostRect.width,
                height: videoHostRect.height,
                zIndex: 55,
                opacity: 1,
                pointerEvents: 'auto',
              }
            : {
                position: 'fixed',
                bottom: 0,
                left: 0,
                width: 200,
                height: 200,
                opacity: 0.001,
                pointerEvents: 'none',
                zIndex: 1,
              }
        }
        className={
          isNowPlayingVideoExpanded && videoHostRect
            ? 'rounded-xl overflow-hidden bg-black border border-[#EA843D]/45 shadow-lg'
            : ''
        }
      >
        <div ref={youtubeAudioHostRef} className="w-full h-full" />
      </div>

      {/* =================================================================
          4. BOTTOM: FIXED PLAYER BAR
         ================================================================= */}
      <div className="shrink-0">
        <BeatsBottomPlayerBar
          snapshot={playerSnapshot}
          activeTrackId={activeTrackId}
          queue={activePlaylistQueue}
          fallbackArtwork={dailyDropCoverImg}
          titleOverride={nowPlayingTitle}
          artistOverride={nowPlayingArtist}
          artworkOverride={nowPlayingCover}
          queueLabel={selectedVibe !== 'All' ? selectedVibe : undefined}
          isFavorite={isNowPlayingSong && library.isSongLiked(nowPlayingTitle, nowPlayingArtist)}
          favoriteIds={favoriteIds}
          queueDrawerOpen={queueDrawerOpen}
          wantToReadItems={wantToReadList}
          summaryProgressById={audiobookSync.summaryProgressById ?? {}}
          onOpenWantToReadItem={(item) => void handleOpenWantToReadItem(item)}
          lyricsOpen={lyricsOpen}
          podcastPanelOpen={podcastPanelOpen}
          podcastUsername={beatsUsername}
          audiobookPanelOpen={audiobookPanelOpen}
          audiobookBookmarks={
            playerSnapshot.audiobookBook
              ? audiobookSync.bookmarksByBookId[playerSnapshot.audiobookBook.id] ?? []
              : []
          }
          popCount={currentPopCount}
          isPoppedCurrent={nowPlayingIsPopped}
          isPoppingCurrent={nowPlayingIsPopping}
          popCooldownSeconds={library.popCooldownSeconds}
          showPopCount={auth.isAuthenticated}
          spotifyEmbedHostRef={spotifyEmbedHostRef}
          onSelectMode={(mode) => sonicPlayerRef.current?.setMode(mode)}
          onToggleFavorite={(id) => handleToggleFavorite(id || nowPlayingTrackKey)}
          onTogglePlay={() => sonicPlayerRef.current?.togglePlay()}
          onPrev={() => sonicPlayerRef.current?.prevTrack()}
          onNext={() => sonicPlayerRef.current?.nextTrack()}
          onSkipSeconds={(deltaSec) => sonicPlayerRef.current?.skipBySeconds?.(deltaSec)}
          onCyclePlaybackRate={() => sonicPlayerRef.current?.cyclePlaybackRate?.()}
          onPlayPodcastFromQueue={(episode) =>
            sonicPlayerRef.current?.playPodcastEpisode?.(episode)
          }
          onReorderPodcastQueue={(fromIdx, toIdx) =>
            sonicPlayerRef.current?.reorderPodcastQueue?.(fromIdx, toIdx)
          }
          onRemovePodcastQueueItem={(episodeId) =>
            sonicPlayerRef.current?.removePodcastQueueItem?.(episodeId)
          }
          onTogglePodcastPanel={() => {
            setQueueDrawerOpen(false);
            setLyricsOpen(false);
            setAudiobookPanelOpen(false);
            setPodcastPanelOpen((v) => !v);
          }}
          onToggleAudiobookPanel={() => {
            setQueueDrawerOpen(false);
            setLyricsOpen(false);
            setPodcastPanelOpen(false);
            setAudiobookPanelOpen((v) => !v);
          }}
          onSelectAudiobookChapter={(chapterIdx) => {
            const book = playerSnapshot.audiobookBook;
            if (!book) return;
            handlePlayAudiobookChapter(book, chapterIdx, 0);
          }}
          onJumpToAudiobookBookmark={(bookmark) => {
            const book = playerSnapshot.audiobookBook;
            if (!book) return;
            handlePlayAudiobookChapter(book, bookmark.chapterIndex, bookmark.positionSec);
          }}
          onAddManualAudiobookBookmark={(note) => {
            const book = playerSnapshot.audiobookBook;
            const chapter = playerSnapshot.audiobookChapter;
            if (!book || !chapter) return;
            handleAddManualAudiobookBookmark(
              book,
              chapter,
              playerSnapshot.audiobookChapterIndex ?? 0,
              playerSnapshot.positionMs,
              note
            );
          }}
          onDeleteAudiobookBookmark={(bookmarkId) => {
            const book = playerSnapshot.audiobookBook;
            if (!book) return;
            handleDeleteAudiobookBookmark(book.id, bookmarkId);
          }}
          onChangeAudiobookSpeed={(speed) => sonicPlayerRef.current?.setAudiobookSpeed?.(speed)}
          onCycleAudiobookSpeed={() => sonicPlayerRef.current?.cycleAudiobookSpeed?.()}
          onChangeAudiobookSleepTimer={(mode) =>
            sonicPlayerRef.current?.setAudiobookSleepTimer?.(mode)
          }
          onToggleShuffle={() => sonicPlayerRef.current?.toggleShuffle()}
          onCycleRepeat={() => sonicPlayerRef.current?.cycleRepeat()}
          onSeekMs={(ms) => sonicPlayerRef.current?.seekMs(ms)}
          onVolumeChange={(vol) => sonicPlayerRef.current?.setVolumeLevel(vol)}
          onToggleMute={() => sonicPlayerRef.current?.toggleMute()}
          onToggleQueueDrawer={() => {
            setLyricsOpen(false);
            setPodcastPanelOpen(false);
            setAudiobookPanelOpen(false);
            setQueueDrawerOpen((v) => !v);
          }}
          onToggleLyrics={() => {
            setQueueDrawerOpen(false);
            setPodcastPanelOpen(false);
            setAudiobookPanelOpen(false);
            setLyricsOpen((v) => !v);
          }}
          onPopCurrent={() => {
            if (!hasSelectedSong) return;
            const resolvedRoomKey = playerSnapshot.liveRoomKey
              ? toBeatsRoomKey(playerSnapshot.liveRoomKey)
              : currentTrackObj
                ? toBeatsRoomKey(currentTrackObj.roomKey)
                : activeRoom;
            const resolvedRoomLabel =
              BEATS_ROOMS.find((r) => r.key === resolvedRoomKey)?.label ?? activeRoomMeta.label;
            void handlePopCuratedTrack({
              trackKey: nowPlayingTrackKey,
              roomKey: resolvedRoomKey,
              roomTitle: resolvedRoomLabel,
              title: nowPlayingTitle,
              artist: nowPlayingArtist,
              spotifyUrl: playerSnapshot.spotifyUrl,
              youtubeVideoId: playerSnapshot.youtubeVideoId,
              mp3Url: playerSnapshot.mp3Url,
              coverImage: nowPlayingCover,
            });
          }}
          onRetry={() => sonicPlayerRef.current?.retryCurrentTrack?.()}
          onCycleQuality={() => sonicPlayerRef.current?.cycleQuality?.()}
          onSelectTrack={(trackId) => handlePlayTrackId(trackId)}
          onJumpToOrb={() => setSonicOrbModalOpen(true)}
        />
      </div>

      {/* Untouched Study Together Fullscreen Workspace */}
      {studyModeOpen && (
        <BeatsStudyMode
          username={beatsUsername}
          anibeatsTracks={sonicQueue}
          currentAnibeatsTrack={
            hasSelectedSong
              ? {
                  id: activeTrackId || nowPlayingTrackKey,
                  title: nowPlayingTitle,
                  artist: nowPlayingArtist,
                  artworkUrl: nowPlayingCover,
                  mp3Url: playerSnapshot.mp3Url,
                  spotifyUrl: playerSnapshot.spotifyUrl,
                  youtubeVideoId: playerSnapshot.youtubeVideoId,
                }
              : null
          }
          onExit={() => setStudyModeOpen(false)}
        />
      )}
      {/* Unified POP Feedback Toast & Live 429 Cooldown Banner */}
      {(popToast || library.popCooldownSeconds > 0) && (
        <div
          key={popToast ? popToast.id : 'pop-cooldown'}
          role="status"
          aria-live="polite"
          className="fixed bottom-24 sm:bottom-24 right-4 sm:right-6 z-50 pointer-events-none flex flex-col items-end gap-2"
        >
          {library.popCooldownSeconds > 0 && (
            <div className="inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-[#F5B041]/50 bg-[#141008] text-[#F5B041] text-xs font-bold tracking-wide shadow-[0_14px_34px_-12px_rgba(0,0,0,0.92)]">
              <Flame className="w-3.5 h-3.5 shrink-0" />
              <span className="font-data tabular-nums">
                Slow down, try again in a bit · {library.popCooldownSeconds}s
              </span>
            </div>
          )}
          {popToast && (
            <div
              className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl border text-xs font-extrabold tracking-wide shadow-[0_14px_34px_-12px_rgba(0,0,0,0.92)] ${
                popToast.kind === 'pop'
                  ? 'bg-[#140E09] border-[#EA843D] text-white'
                  : 'bg-[#0A0C12] border-white/15 text-zinc-300'
              }`}
            >
              <Flame className="w-3.5 h-3.5 text-[#EA843D] shrink-0" />
              <span>{popToast.message}</span>
            </div>
          )}
        </div>
      )}

      {auth.isAuthenticated && auth.user && (
        <AvatarPickerModal
          open={avatarPickerOpen}
          onClose={() => setAvatarPickerOpen(false)}
          fileInputRef={avatarFileInputRef}
          isLegend={activeUserProfile?.rank.tier === 'music_legend'}
        />
      )}
    </section>
  );
}
