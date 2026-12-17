import 'dotenv/config';
import crypto from 'node:crypto';
import { createReadStream, statSync } from 'node:fs';
import fs from 'node:fs/promises';
import path from 'node:path';
import { Readable } from 'node:stream';
import type { ReadableStream as NodeWebReadableStream } from 'node:stream/web';
import express, { type NextFunction, type Request, type Response } from 'express';
import { createServer as createViteServer } from 'vite';
import {
  DEFAULT_ANIME_WALL,
  DEFAULT_CURRENTLY_WATCHING,
  DEFAULT_GARAGE,
  DEFAULT_JOURNAL_ENTRIES,
  DEFAULT_PLAYLISTS,
  DEFAULT_SONG_OF_THE_WEEK,
  DEFAULT_TRAVEL_TRIPS,
  type AnimeEntry,
  type CarEntry,
  type CurrentlyWatchingState,
  type JournalEntry,
  type PlaylistEntry,
  type SongOfTheWeek,
  type TravelDestination,
} from './src/data/anibeatsData.ts';
import {
  parseYouTubeUrl,
  type WeeklyMustItem,
  type WeeklyMustMood,
  type WeeklyMustTag,
} from './src/utils/youtube.ts';
import {
  ALL_ANIME_DEMOGRAPHICS,
  ALL_ANIME_GENRES,
  DEFAULT_ANIME_UNIVERSE_STATE,
  DISCOVERY_CATEGORIES,
  type AnimeCommentItem,
  type AnimeDemographic,
  type AnimeGenreName,
  type AnimeUniverseState,
  type CompletedAnimeItem,
  type CommunityRankSnapshots,
  type CommunityVoteRecord,
  type CurrentlyWatchingItem,
  type DiscoveryAnimeItem,
  type DiscoveryCategory,
  type PendingAnimeSuggestion,
  type RankingPeriod,
  type RewardUserProfile,
  type StickerChatMessage,
} from './src/data/animeUniverseData.ts';
import { VALID_STICKER_ID_SET } from './src/data/stickerPack.ts';
import {
  calculateStreakEndingAt,
  createEmptyRewardProfile,
  DAILY_QUEST_CHAT_TARGET,
  DAILY_QUEST_STICKER_TARGET,
  DAILY_QUEST_VOTE_TARGET,
  getEffectiveBadges,
  getMaxCommunityVoteCount,
  normalizeDayKey,
  REWARD_XP_VALUES,
} from './src/utils/rewardSystem.ts';
import {
  createEmptyRankSnapshots,
  extractPeriodRankMap,
  RANKING_PERIODS,
} from './src/utils/communityRankings.ts';
import type {
  BeatsActivityType,
  BeatsLeaderboardEntry,
  BeatsLeaderboardResponse,
  BeatsUserRewardProfile,
} from './src/types/beatsRewards.ts';
import {
  BEATS_POINT_VALUES,
  formatUtcDayKey,
  getBeatsRankInfo,
  getNextUtcMidnightIso,
  getPoppingTierPriority,
  normalizeBeatsUsernameKey,
  sanitizeBeatsUsername,
} from './src/utils/beatsRanks.ts';
import type { BeatsRoomKey } from './src/data/beatsRoomsData.ts';
import {
  getLiveFreeLibraryPocketSongs,
  getLiveRoomSongsPage,
  getLiveTrendingPage,
  replaceDeadTrackInLiveCache,
  resolveLiveSongYouTubeId,
  startLiveTrendingScheduler,
  upsertSongIntoLiveDb,
} from './server/beatsLiveEngine.ts';
import { testTrendingRedisWrite } from './server/redisCache.ts';
import {
  getNewReleasesCatalog,
  searchGlobalCatalog,
  startNewReleasesDailyScheduler,
} from './server/beatsSearchCatalog.ts';
import { resolveVerifiedLyrics } from './server/beatsLyricsEngine.ts';
import type {
  SharedVibeSnapshot,
  VibeLabUserProfile,
} from './src/types/vibeLab.ts';
import {
  applyLearningSignal,
  clampVibeSliders,
  createShareCode,
  generateVibeMix,
  isValidShareCode,
  sanitizeSharedVibeSnapshot,
  sanitizeStyleBucketKey,
  sanitizeVibeLabProfile,
  warmVibeLabPoolsInBackground,
} from './server/vibeLabEngine.ts';
import {
  AUDIOBOOK_ALL_LANGUAGES,
  AUDIOBOOK_TOP_LANGUAGES,
  type AudiobookUserSyncPayload,
} from './src/types/audiobooks.ts';
import {
  getAudiobookDetail,
  getAudiobookHome,
  getAudiobookLanguageCounts,
  getAudiobookLearnText,
  getAudiobooksByCategory,
  isAllowedAudiobookStreamUrl,
  isValidAudiobookCategory,
  isValidAudiobookId,
  normalizeAudiobookLanguage,
  sanitizeAudiobookSyncPayload,
  searchAudiobooks,
  translateAudiobookWord,
} from './server/audiobookEngine.ts';
import {
  getBestsellerById,
  getTrendingBestsellers,
} from './server/bestsellersEngine.ts';
import {
  getListenBrainzPublicPayload,
  startListenBrainzNightlyScheduler,
} from './server/listenBrainzEngine.ts';
import {
  getVaultHomePayload,
  getVaultPlaylistDetail,
  replaceDeadVaultTrack,
  startVaultScheduler,
} from './server/vaultEngine.ts';
import {
  handlePlayStreamRequest,
  resolveOfflineCcCandidate,
  resolveUnifiedPlayableAudio,
  type UnifiedAudioSourceKey,
} from './server/unifiedAudioEngine.ts';
import {
  getPodcastCategoryCatalog,
  getPodcastChaptersAndTranscript,
  getPodcastEpisodesPage,
  getPodcastHomeCatalog,
  getTrendingPodcastsCatalog,
  handlePodcastAudioStreamRequest,
  isSafePublicPodcastUrl,
  resolvePodcastCategory,
  resolvePodcastEpisodePlayUrl,
  searchPodcastsCatalog,
  startPodcastDailyScheduler,
} from './server/podcastEngine.ts';
import {
  PODCAST_CATEGORIES,
  type PodcastCategoryKey,
  type PodcastClipItem,
  type PodcastContinueItem,
  type PodcastEpisodeItem,
  type PodcastShowSummary,
  type PodcastUserSyncPayload,
} from './src/types/beatsPodcasts.ts';

export interface PollStatePayload {
  votes: number[];
  userChoice: number | null;
}

export interface CommunityPlaylistPayload {
  id: string;
  name: string;
  link: string;
  why: string;
}

export interface FanSuggestionPayload {
  id: string;
  category: string;
  title: string;
  link?: string;
  why: string;
}

export interface FreeLibraryPopEventPayload {
  id: string;
  trackId: string;
  source?: 'jamendo' | 'audius';
  title: string;
  artistName: string;
  albumName: string;
  imageUrl: string;
  audioUrl: string;
  downloadAllowed: boolean;
  shareUrl: string;
  licenseUrl: string;
  licenseLabel: string;
  artistCredit: string;
  durationSec: number;
  username: string;
  poppedAt: string;
}

export interface FreeLibraryPopTrackStatsPayload {
  trackId: string;
  source?: 'jamendo' | 'audius';
  title: string;
  artistName: string;
  albumName: string;
  imageUrl: string;
  audioUrl: string;
  downloadAllowed: boolean;
  shareUrl: string;
  licenseUrl: string;
  licenseLabel: string;
  artistCredit: string;
  durationSec: number;
  popCount: number;
  lastPoppedAt: string;
  lastPoppedBy: string;
}

export interface FreeLibraryPopsStatePayload {
  events: FreeLibraryPopEventPayload[];
  trackStats: Record<string, FreeLibraryPopTrackStatsPayload>;
}

export interface RadarUploadRecord {
  id: string;
  title: string;
  artistName: string;
  submittedByUsername?: string;
  rewardGranted?: boolean;
  genre: string;
  durationSec: number;
  originalMusicConfirmed: boolean;
  status: 'pending' | 'published';
  coverUrl: string;
  audioFileName: string;
  coverFileName?: string;
  coverMimeType?: string;
  artistCredit: string;
  createdAt: string;
  publishedAt?: string;
  popCount: number;
  lastPoppedAt?: string;
  lastPoppedBy?: string;
}

export interface OnTheRadarPopEventPayload {
  id: string;
  uploadId: string;
  title: string;
  artistName: string;
  genre: string;
  coverUrl: string;
  audioUrl: string;
  artistCredit: string;
  durationSec: number;
  username: string;
  poppedAt: string;
}

export interface OnTheRadarUploadsStatePayload {
  uploads: RadarUploadRecord[];
  popEvents: OnTheRadarPopEventPayload[];
}

export interface ServerBeatsUserProfile {
  username: string;
  normalizedUsername: string;
  points: number;
  listensCount: number;
  videosCount: number;
  popsCount: number;
  approvedUploadsCount: number;
  certificateIssuedAt: string | null;
  certificateSerial: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface BeatsDailyLeaderboardSnapshot {
  dateKey: string;
  updatedAt: string;
  previousRanks: Record<string, number>;
  entries: BeatsLeaderboardEntry[];
}

export interface BeatsRewardsStatePayload {
  profiles: Record<string, ServerBeatsUserProfile>;
  dailyLeaderboard: BeatsDailyLeaderboardSnapshot;
  recentActivityTimestamps: Record<string, number>;
}

export interface BeatsRoomPopEventPayload {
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

export interface BeatsRoomPopsStatePayload {
  events: BeatsRoomPopEventPayload[];
  countsByKey: Record<string, number>;
}

export interface BeatsArtistSuggestionPayload {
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

export interface AnibeatsStatePayload {
  animeWall: AnimeEntry[];
  currentlyWatching: CurrentlyWatchingState;
  songOfTheWeek: SongOfTheWeek;
  playlists: PlaylistEntry[];
  cars: CarEntry[];
  travelTrips: TravelDestination[];
  visitedTravelIds: string[];
  storyPersonalNote: string;
  journalEntries: JournalEntry[];
  pollState: PollStatePayload;
  communityPlaylists: CommunityPlaylistPayload[];
  suggestions: FanSuggestionPayload[];
  weeklyMusts: WeeklyMustItem[];
  animeUniverse: AnimeUniverseState;
  freeLibraryPops: FreeLibraryPopsStatePayload;
  onTheRadarUploads: OnTheRadarUploadsStatePayload;
  beatsRewards: BeatsRewardsStatePayload;
  beatsRoomPops: BeatsRoomPopsStatePayload;
  beatsArtistSuggestions: BeatsArtistSuggestionPayload[];
  podcastSyncByUser: Record<string, PodcastUserSyncPayload>;
  podcastClips: Record<string, PodcastClipItem>;
  vibeProfilesByUser: Record<string, VibeLabUserProfile>;
  sharedVibes: Record<string, SharedVibeSnapshot>;
  audiobookSyncByUser: Record<string, AudiobookUserSyncPayload>;
}

const DEFAULT_STORY_NOTE =
  'This isn’t a portfolio, a CV, or a page trying to sound corporate. It’s simply my personal corner on the internet — a vision board of what moves me and where I want to go in life.';

const DATA_DIR = path.resolve(process.cwd(), 'data');
const DB_FILE = path.join(DATA_DIR, 'anibeats-db.json');
const UPLOADS_DIR = path.resolve(DATA_DIR, 'uploads');
const ADMIN_AUTH_FILE = path.join(DATA_DIR, 'admin-auth.json');

function createSeededWeeklyMust(): WeeklyMustItem[] {
  return [
    {
      id: 1,
      title: 'To be filled — Weekly MUST coming soon',
      creator: 'To be filled by me',
      youtubeUrl: '',
      youtubeVideoId: '',
      whyThisWeek:
        'To be filled by me — my own words on why this is the one video you have to watch this week.',
      tag: 'ANIME',
      moodTag: '',
      weekLabel: 'Week 48 — 2026',
      isCurrent: true,
      createdAt: new Date().toISOString(),
    },
  ];
}

function createDefaultBeatsRewardsState(): BeatsRewardsStatePayload {
  const now = new Date().toISOString();
  const dateKey = formatUtcDayKey();
  return {
    profiles: {
      baboucarr: {
        username: 'Baboucarr',
        normalizedUsername: 'baboucarr',
        points: 0,
        listensCount: 0,
        videosCount: 0,
        popsCount: 0,
        approvedUploadsCount: 0,
        certificateIssuedAt: null,
        certificateSerial: null,
        createdAt: now,
        updatedAt: now,
      },
    },
    dailyLeaderboard: {
      dateKey,
      updatedAt: now,
      previousRanks: {},
      entries: [],
    },
    recentActivityTimestamps: {},
  };
}

function createDefaultState(): AnibeatsStatePayload {
  return {
    animeWall: structuredClone(DEFAULT_ANIME_WALL),
    currentlyWatching: structuredClone(DEFAULT_CURRENTLY_WATCHING),
    songOfTheWeek: structuredClone(DEFAULT_SONG_OF_THE_WEEK),
    playlists: structuredClone(DEFAULT_PLAYLISTS),
    cars: structuredClone(DEFAULT_GARAGE),
    travelTrips: structuredClone(DEFAULT_TRAVEL_TRIPS),
    visitedTravelIds: [],
    storyPersonalNote: DEFAULT_STORY_NOTE,
    journalEntries: structuredClone(DEFAULT_JOURNAL_ENTRIES),
    pollState: { votes: [0, 0, 0], userChoice: null },
    communityPlaylists: [],
    suggestions: [],
    weeklyMusts: createSeededWeeklyMust(),
    animeUniverse: structuredClone(DEFAULT_ANIME_UNIVERSE_STATE),
    freeLibraryPops: { events: [], trackStats: {} },
    onTheRadarUploads: { uploads: [], popEvents: [] },
    beatsRewards: createDefaultBeatsRewardsState(),
    beatsRoomPops: { events: [], countsByKey: {} },
    beatsArtistSuggestions: [],
    podcastSyncByUser: {},
    podcastClips: {},
    vibeProfilesByUser: {},
    sharedVibes: {},
    audiobookSyncByUser: {},
  };
}

let stateCache: AnibeatsStatePayload | null = null;
let writeQueue: Promise<void> = Promise.resolve();

async function ensureStateLoaded(): Promise<AnibeatsStatePayload> {
  if (stateCache) return stateCache;
  try {
    const raw = await fs.readFile(DB_FILE, 'utf-8');
    const parsed = JSON.parse(raw) as Partial<AnibeatsStatePayload>;
    const defaults = createDefaultState();
    stateCache = {
      ...defaults,
      ...parsed,
      animeWall: Array.isArray(parsed.animeWall) && parsed.animeWall.length > 0 ? parsed.animeWall : defaults.animeWall,
      playlists: Array.isArray(parsed.playlists) && parsed.playlists.length > 0 ? parsed.playlists : defaults.playlists,
      cars: Array.isArray(parsed.cars) && parsed.cars.length > 0 ? parsed.cars : defaults.cars,
      travelTrips: Array.isArray(parsed.travelTrips) && parsed.travelTrips.length > 0 ? parsed.travelTrips : defaults.travelTrips,
      journalEntries: Array.isArray(parsed.journalEntries) && parsed.journalEntries.length > 0 ? parsed.journalEntries : defaults.journalEntries,
      visitedTravelIds: Array.isArray(parsed.visitedTravelIds) ? parsed.visitedTravelIds : [],
      communityPlaylists: Array.isArray(parsed.communityPlaylists) ? parsed.communityPlaylists : [],
      suggestions: Array.isArray(parsed.suggestions) ? parsed.suggestions : [],
      pollState: parsed.pollState && Array.isArray(parsed.pollState.votes) ? parsed.pollState : defaults.pollState,
      weeklyMusts: Array.isArray(parsed.weeklyMusts) && parsed.weeklyMusts.length > 0 ? parsed.weeklyMusts : defaults.weeklyMusts,
      animeUniverse:
        parsed.animeUniverse &&
        Array.isArray(parsed.animeUniverse.collection) &&
        parsed.animeUniverse.collection.length > 0
          ? {
              collection: parsed.animeUniverse.collection,
              watching: Array.isArray(parsed.animeUniverse.watching)
                ? parsed.animeUniverse.watching
                : defaults.animeUniverse.watching,
              discovery: Array.isArray(parsed.animeUniverse.discovery)
                ? parsed.animeUniverse.discovery
                : defaults.animeUniverse.discovery,
              pendingSuggestions: Array.isArray(parsed.animeUniverse.pendingSuggestions)
                ? parsed.animeUniverse.pendingSuggestions
                : [],
              communityVotes: Array.isArray(parsed.animeUniverse.communityVotes)
                ? parsed.animeUniverse.communityVotes
                : [],
              communityRankSnapshots: parsed.animeUniverse.communityRankSnapshots ?? createEmptyRankSnapshots(),
              stickerChatMessages: Array.isArray(parsed.animeUniverse.stickerChatMessages)
                ? parsed.animeUniverse.stickerChatMessages
                : [],
              animeComments: Array.isArray(parsed.animeUniverse.animeComments)
                ? parsed.animeUniverse.animeComments
                : [],
              rewardProfiles:
                parsed.animeUniverse.rewardProfiles &&
                typeof parsed.animeUniverse.rewardProfiles === 'object'
                  ? parsed.animeUniverse.rewardProfiles
                  : {},
            }
          : defaults.animeUniverse,
      freeLibraryPops:
        parsed.freeLibraryPops && typeof parsed.freeLibraryPops === 'object'
          ? {
              events: Array.isArray(parsed.freeLibraryPops.events)
                ? parsed.freeLibraryPops.events
                : [],
              trackStats:
                parsed.freeLibraryPops.trackStats &&
                typeof parsed.freeLibraryPops.trackStats === 'object'
                  ? parsed.freeLibraryPops.trackStats
                  : {},
            }
          : defaults.freeLibraryPops,
      onTheRadarUploads:
        parsed.onTheRadarUploads && typeof parsed.onTheRadarUploads === 'object'
          ? {
              uploads: Array.isArray(parsed.onTheRadarUploads.uploads)
                ? parsed.onTheRadarUploads.uploads
                : [],
              popEvents: Array.isArray(parsed.onTheRadarUploads.popEvents)
                ? parsed.onTheRadarUploads.popEvents
                : [],
            }
          : defaults.onTheRadarUploads,
      beatsRewards:
        parsed.beatsRewards && typeof parsed.beatsRewards === 'object'
          ? {
              profiles:
                parsed.beatsRewards.profiles &&
                typeof parsed.beatsRewards.profiles === 'object' &&
                Object.keys(parsed.beatsRewards.profiles).length > 0
                  ? parsed.beatsRewards.profiles
                  : defaults.beatsRewards.profiles,
              dailyLeaderboard:
                parsed.beatsRewards.dailyLeaderboard &&
                typeof parsed.beatsRewards.dailyLeaderboard === 'object'
                  ? {
                      dateKey:
                        typeof parsed.beatsRewards.dailyLeaderboard.dateKey === 'string' &&
                        parsed.beatsRewards.dailyLeaderboard.dateKey
                          ? parsed.beatsRewards.dailyLeaderboard.dateKey
                          : defaults.beatsRewards.dailyLeaderboard.dateKey,
                      updatedAt:
                        typeof parsed.beatsRewards.dailyLeaderboard.updatedAt === 'string' &&
                        parsed.beatsRewards.dailyLeaderboard.updatedAt
                          ? parsed.beatsRewards.dailyLeaderboard.updatedAt
                          : defaults.beatsRewards.dailyLeaderboard.updatedAt,
                      previousRanks:
                        parsed.beatsRewards.dailyLeaderboard.previousRanks &&
                        typeof parsed.beatsRewards.dailyLeaderboard.previousRanks === 'object'
                          ? parsed.beatsRewards.dailyLeaderboard.previousRanks
                          : {},
                      entries: Array.isArray(parsed.beatsRewards.dailyLeaderboard.entries)
                        ? parsed.beatsRewards.dailyLeaderboard.entries
                        : [],
                    }
                  : defaults.beatsRewards.dailyLeaderboard,
              recentActivityTimestamps:
                parsed.beatsRewards.recentActivityTimestamps &&
                typeof parsed.beatsRewards.recentActivityTimestamps === 'object'
                  ? parsed.beatsRewards.recentActivityTimestamps
                  : {},
            }
          : defaults.beatsRewards,
      beatsRoomPops:
        parsed.beatsRoomPops && typeof parsed.beatsRoomPops === 'object'
          ? {
              events: Array.isArray(parsed.beatsRoomPops.events)
                ? parsed.beatsRoomPops.events
                : [],
              countsByKey:
                parsed.beatsRoomPops.countsByKey &&
                typeof parsed.beatsRoomPops.countsByKey === 'object'
                  ? parsed.beatsRoomPops.countsByKey
                  : {},
            }
          : defaults.beatsRoomPops,
      beatsArtistSuggestions: Array.isArray(parsed.beatsArtistSuggestions)
        ? parsed.beatsArtistSuggestions
        : defaults.beatsArtistSuggestions,
      podcastSyncByUser:
        parsed.podcastSyncByUser && typeof parsed.podcastSyncByUser === 'object'
          ? parsed.podcastSyncByUser
          : {},
      podcastClips:
        parsed.podcastClips && typeof parsed.podcastClips === 'object'
          ? parsed.podcastClips
          : {},
      vibeProfilesByUser:
        parsed.vibeProfilesByUser && typeof parsed.vibeProfilesByUser === 'object'
          ? parsed.vibeProfilesByUser
          : {},
      sharedVibes:
        parsed.sharedVibes && typeof parsed.sharedVibes === 'object'
          ? parsed.sharedVibes
          : {},
      audiobookSyncByUser:
        parsed.audiobookSyncByUser && typeof parsed.audiobookSyncByUser === 'object'
          ? parsed.audiobookSyncByUser
          : {},
    };
  } catch {
    stateCache = createDefaultState();
    await persistState(stateCache);
  }
  return stateCache;
}

async function persistState(next: AnibeatsStatePayload): Promise<void> {
  stateCache = next;
  writeQueue = writeQueue.then(async () => {
    await fs.mkdir(DATA_DIR, { recursive: true });
    await fs.writeFile(DB_FILE, JSON.stringify(next, null, 2), 'utf-8');
  });
  await writeQueue;
}

async function startServer() {
  const app = express();
  const port = Number(process.env.PORT) || 3000;

  app.use(express.json({ limit: '2mb' }));
  startLiveTrendingScheduler();
  startNewReleasesDailyScheduler();
  startListenBrainzNightlyScheduler();
  startVaultScheduler();
  startPodcastDailyScheduler();

  // Health endpoint matching Spring Boot AnibeatsController
  app.get('/api/anibeats/health', (_req: Request, res: Response) => {
    res.json({ status: 'ok', engine: 'express-mirror', springBootDir: 'backend-springboot' });
  });

  app.get('/api/anibeats/state', async (_req: Request, res: Response) => {
    const state = await ensureStateLoaded();
    res.json({
      ...state,
      onTheRadarUploads: {
        uploads: state.onTheRadarUploads.uploads.filter((u) => u.status === 'published'),
        popEvents: state.onTheRadarUploads.popEvents,
      },
    });
  });

  app.put('/api/anibeats/state', async (req: Request, res: Response) => {
    if (!req.body || typeof req.body !== 'object') {
      res.status(400).json({ error: 'Invalid state payload' });
      return;
    }
    const current = await ensureStateLoaded();
    const next: AnibeatsStatePayload = { ...current, ...req.body };
    await persistState(next);
    res.json(next);
  });

  app.put('/api/anibeats/song', async (req: Request, res: Response) => {
    const body = req.body as Partial<SongOfTheWeek>;
    if (!body || typeof body.title !== 'string') {
      res.status(400).json({ error: 'Invalid song payload' });
      return;
    }
    const current = await ensureStateLoaded();
    const next: AnibeatsStatePayload = {
      ...current,
      songOfTheWeek: {
        title: body.title,
        artist: String(body.artist ?? ''),
        spotifyUrl: String(body.spotifyUrl ?? ''),
        why: String(body.why ?? ''),
      },
    };
    await persistState(next);
    res.json(next);
  });

  app.put('/api/anibeats/playlists', async (req: Request, res: Response) => {
    if (!Array.isArray(req.body)) {
      res.status(400).json({ error: 'Expected playlist array' });
      return;
    }
    const current = await ensureStateLoaded();
    const next: AnibeatsStatePayload = { ...current, playlists: req.body as PlaylistEntry[] };
    await persistState(next);
    res.json(next);
  });

  app.put('/api/anibeats/anime', async (req: Request, res: Response) => {
    if (!Array.isArray(req.body)) {
      res.status(400).json({ error: 'Expected anime array' });
      return;
    }
    const current = await ensureStateLoaded();
    const next: AnibeatsStatePayload = { ...current, animeWall: req.body as AnimeEntry[] };
    await persistState(next);
    res.json(next);
  });

  app.put('/api/anibeats/watching', async (req: Request, res: Response) => {
    const body = req.body as Partial<CurrentlyWatchingState>;
    if (!body || typeof body.title !== 'string') {
      res.status(400).json({ error: 'Invalid watching payload' });
      return;
    }
    const current = await ensureStateLoaded();
    const next: AnibeatsStatePayload = {
      ...current,
      currentlyWatching: {
        title: body.title,
        currentEp: Number(body.currentEp ?? 0),
        totalEp: Math.max(1, Number(body.totalEp ?? 1)),
        note: String(body.note ?? ''),
      },
    };
    await persistState(next);
    res.json(next);
  });

  app.put('/api/anibeats/cars', async (req: Request, res: Response) => {
    if (!Array.isArray(req.body)) {
      res.status(400).json({ error: 'Expected cars array' });
      return;
    }
    const current = await ensureStateLoaded();
    const next: AnibeatsStatePayload = { ...current, cars: req.body as CarEntry[] };
    await persistState(next);
    res.json(next);
  });

  app.put('/api/anibeats/travel', async (req: Request, res: Response) => {
    const body = req.body as {
      travelTrips?: TravelDestination[];
      visitedTravelIds?: string[];
    };
    if (!body || typeof body !== 'object') {
      res.status(400).json({ error: 'Invalid travel payload' });
      return;
    }
    const current = await ensureStateLoaded();
    const next: AnibeatsStatePayload = {
      ...current,
      travelTrips: Array.isArray(body.travelTrips) ? body.travelTrips : current.travelTrips,
      visitedTravelIds: Array.isArray(body.visitedTravelIds)
        ? body.visitedTravelIds
        : current.visitedTravelIds,
    };
    await persistState(next);
    res.json(next);
  });

  app.post('/api/anibeats/poll/vote', async (req: Request, res: Response) => {
    const optionIndex = Number(req.body?.optionIndex ?? -1);
    if (!Number.isInteger(optionIndex) || optionIndex < 0 || optionIndex > 2) {
      res.status(400).json({ error: 'Invalid poll optionIndex' });
      return;
    }
    const current = await ensureStateLoaded();
    const votes = [...(current.pollState?.votes ?? [0, 0, 0])];
    while (votes.length < 3) votes.push(0);
    const prevChoice = current.pollState?.userChoice ?? null;
    if (prevChoice !== null && prevChoice >= 0 && prevChoice < votes.length) {
      votes[prevChoice] = Math.max(0, votes[prevChoice] - 1);
    }
    votes[optionIndex] = (votes[optionIndex] ?? 0) + 1;
    const next: AnibeatsStatePayload = {
      ...current,
      pollState: { votes, userChoice: optionIndex },
    };
    await persistState(next);
    res.json(next);
  });

  app.post('/api/anibeats/community-playlists', async (req: Request, res: Response) => {
    const pick = req.body as Partial<CommunityPlaylistPayload>;
    if (!pick?.name?.trim() || !pick?.link?.trim()) {
      res.status(400).json({ error: 'Name and Spotify link are required' });
      return;
    }
    const current = await ensureStateLoaded();
    const item: CommunityPlaylistPayload = {
      id: pick.id || `pl-pick-${Date.now()}`,
      name: pick.name.trim(),
      link: pick.link.trim(),
      why: String(pick.why ?? '').trim(),
    };
    const next: AnibeatsStatePayload = {
      ...current,
      communityPlaylists: [item, ...current.communityPlaylists],
    };
    await persistState(next);
    res.json(next);
  });

  app.post('/api/anibeats/suggestions', async (req: Request, res: Response) => {
    const sug = req.body as Partial<FanSuggestionPayload>;
    if (!sug?.category?.trim() || !sug?.title?.trim()) {
      res.status(400).json({ error: 'Category and title are required' });
      return;
    }
    const current = await ensureStateLoaded();
    const item: FanSuggestionPayload = {
      id: sug.id || `sug-${Date.now()}`,
      category: sug.category.trim(),
      title: sug.title.trim(),
      link: sug.link?.trim() || undefined,
      why: String(sug.why ?? '').trim(),
    };
    const next: AnibeatsStatePayload = {
      ...current,
      suggestions: [item, ...current.suggestions],
    };
    await persistState(next);
    res.json(next);
  });

  app.put('/api/anibeats/story-journal', async (req: Request, res: Response) => {
    const body = req.body as {
      storyPersonalNote?: string;
      journalEntries?: JournalEntry[];
    };
    if (!body || typeof body !== 'object') {
      res.status(400).json({ error: 'Invalid story-journal payload' });
      return;
    }
    const current = await ensureStateLoaded();
    const next: AnibeatsStatePayload = {
      ...current,
      storyPersonalNote:
        typeof body.storyPersonalNote === 'string'
          ? body.storyPersonalNote
          : current.storyPersonalNote,
      journalEntries: Array.isArray(body.journalEntries)
        ? body.journalEntries
        : current.journalEntries,
    };
    await persistState(next);
    res.json(next);
  });

  app.post('/api/anibeats/reset', async (_req: Request, res: Response) => {
    const fresh = createDefaultState();
    await persistState(fresh);
    res.json(fresh);
  });

  // ── WEEKLY MUST — YOUTUBE REST ENDPOINTS (matches Spring Boot WeeklyMustController) ──
  const VALID_WEEKLY_TAGS = new Set<WeeklyMustTag>(['ANIME', 'RAP', 'CAR', 'TRAVEL']);
  const VALID_WEEKLY_MOOD_MAP: Record<string, WeeklyMustMood> = {
    '': '',
    hype: 'Hype',
    chill: 'Chill',
    'late night': 'Late Night',
    late_night: 'Late Night',
    sad: 'Sad',
    workout: 'Workout',
  };

  const normalizeTag = (raw: unknown): WeeklyMustTag | null => {
    const upper = String(raw ?? '').trim().toUpperCase() as WeeklyMustTag;
    return VALID_WEEKLY_TAGS.has(upper) ? upper : null;
  };

  const normalizeMood = (raw: unknown): WeeklyMustMood => {
    const key = String(raw ?? '').trim().toLowerCase();
    return VALID_WEEKLY_MOOD_MAP[key] ?? '';
  };

  app.get('/api/weekly-must/current', async (_req: Request, res: Response) => {
    const state = await ensureStateLoaded();
    const current = state.weeklyMusts.find((m) => m.isCurrent) ?? null;
    res.json(current);
  });

  app.get('/api/weekly-must/archive', async (_req: Request, res: Response) => {
    const state = await ensureStateLoaded();
    const archive = state.weeklyMusts
      .filter((m) => !m.isCurrent)
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
    res.json(archive);
  });

  app.get('/api/weekly-must/:id', async (req: Request, res: Response) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) {
      res.status(400).json({ error: 'Invalid Weekly MUST id' });
      return;
    }
    const state = await ensureStateLoaded();
    const found = state.weeklyMusts.find((m) => m.id === id);
    if (!found) {
      res.status(404).json({ error: 'Weekly MUST not found' });
      return;
    }
    res.json(found);
  });

  app.post('/api/admin/weekly-must', async (req: Request, res: Response) => {
    const body = req.body as Partial<WeeklyMustItem> & { isCurrent?: boolean };
    const title = String(body?.title ?? '').trim();
    const creator = String(body?.creator ?? '').trim();
    const youtubeUrl = String(body?.youtubeUrl ?? '').trim();
    const weekLabel = String(body?.weekLabel ?? '').trim();
    const whyThisWeek = String(body?.whyThisWeek ?? '').trim();
    const tag = normalizeTag(body?.tag);
    const moodTag = normalizeMood(body?.moodTag);
    const isCurrent = Boolean(body?.isCurrent);

    if (!title || !creator || !weekLabel) {
      res.status(400).json({ error: 'Title, creator, and week label are required' });
      return;
    }
    if (!tag) {
      res.status(400).json({ error: 'Tag must be ANIME, RAP, CAR, or TRAVEL' });
      return;
    }

    const parsedYt = parseYouTubeUrl(youtubeUrl);
    if (!parsedYt.valid || !parsedYt.videoId) {
      res.status(400).json({ error: 'Please provide a valid youtube.com/watch?v= or youtu.be/ link' });
      return;
    }

    const state = await ensureStateLoaded();
    const nextId = state.weeklyMusts.reduce((max, item) => Math.max(max, item.id), 0) + 1;

    const existingCleared = isCurrent
      ? state.weeklyMusts.map((m) => ({ ...m, isCurrent: false }))
      : [...state.weeklyMusts];

    const created: WeeklyMustItem = {
      id: nextId,
      title,
      creator,
      youtubeUrl,
      youtubeVideoId: parsedYt.videoId,
      whyThisWeek,
      tag,
      moodTag,
      weekLabel,
      isCurrent,
      createdAt: new Date().toISOString(),
    };

    await persistState({ ...state, weeklyMusts: [created, ...existingCleared] });
    res.status(201).json(created);
  });

  app.put('/api/admin/weekly-must/:id', async (req: Request, res: Response) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) {
      res.status(400).json({ error: 'Invalid Weekly MUST id' });
      return;
    }
    const state = await ensureStateLoaded();
    const existing = state.weeklyMusts.find((m) => m.id === id);
    if (!existing) {
      res.status(404).json({ error: 'Weekly MUST not found' });
      return;
    }

    const body = req.body as Partial<WeeklyMustItem>;
    const title = String(body?.title ?? '').trim();
    const creator = String(body?.creator ?? '').trim();
    const youtubeUrl = String(body?.youtubeUrl ?? '').trim();
    const weekLabel = String(body?.weekLabel ?? '').trim();
    const whyThisWeek = String(body?.whyThisWeek ?? '').trim();
    const tag = normalizeTag(body?.tag);
    const moodTag = normalizeMood(body?.moodTag);
    const isCurrent = Boolean(body?.isCurrent);

    if (!title || !creator || !weekLabel) {
      res.status(400).json({ error: 'Title, creator, and week label are required' });
      return;
    }
    if (!tag) {
      res.status(400).json({ error: 'Tag must be ANIME, RAP, CAR, or TRAVEL' });
      return;
    }

    let videoId = '';
    if (youtubeUrl) {
      const parsedYt = parseYouTubeUrl(youtubeUrl);
      if (!parsedYt.valid || !parsedYt.videoId) {
        res.status(400).json({ error: 'Please provide a valid youtube.com/watch?v= or youtu.be/ link' });
        return;
      }
      videoId = parsedYt.videoId;
    }

    const updated: WeeklyMustItem = {
      ...existing,
      title,
      creator,
      youtubeUrl,
      youtubeVideoId: videoId,
      whyThisWeek,
      tag,
      moodTag,
      weekLabel,
      isCurrent,
    };

    const nextList = state.weeklyMusts.map((m) => {
      if (m.id === id) return updated;
      return isCurrent ? { ...m, isCurrent: false } : m;
    });

    await persistState({ ...state, weeklyMusts: nextList });
    res.json(updated);
  });

  app.delete('/api/admin/weekly-must/:id', async (req: Request, res: Response) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) {
      res.status(400).json({ error: 'Invalid Weekly MUST id' });
      return;
    }
    const state = await ensureStateLoaded();
    const exists = state.weeklyMusts.some((m) => m.id === id);
    if (!exists) {
      res.status(404).json({ error: 'Weekly MUST not found' });
      return;
    }
    const nextList = state.weeklyMusts.filter((m) => m.id !== id);
    await persistState({ ...state, weeklyMusts: nextList });
    res.status(204).send();
  });

  app.post('/api/admin/weekly-must/:id/set-current', async (req: Request, res: Response) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) {
      res.status(400).json({ error: 'Invalid Weekly MUST id' });
      return;
    }
    const state = await ensureStateLoaded();
    const target = state.weeklyMusts.find((m) => m.id === id);
    if (!target) {
      res.status(404).json({ error: 'Weekly MUST not found' });
      return;
    }

    const nextList = state.weeklyMusts.map((m) => ({
      ...m,
      isCurrent: m.id === id,
    }));
    const updatedTarget = nextList.find((m) => m.id === id)!;
    await persistState({ ...state, weeklyMusts: nextList });
    res.json(updatedTarget);
  });

  // ── ANIME UNIVERSE ENDPOINTS (matches Spring Boot AnimeUniverseController) ──
  const VALID_GENRE_SET = new Set<string>(ALL_ANIME_GENRES);
  const VALID_DEMO_SET = new Set<string>(ALL_ANIME_DEMOGRAPHICS);
  const VALID_CAT_SET = new Set<string>(DISCOVERY_CATEGORIES);

  const sanitizePoster = (raw: unknown): string | null => {
    const str = String(raw ?? '').trim();
    if (!str) return '/assets/anime/aot.jpg';
    if (str.startsWith('/assets/') || str.startsWith('https://') || str.startsWith('http://')) {
      return str;
    }
    return null;
  };

  const sanitizeAnimeGenres = (raw: unknown): AnimeGenreName[] => {
    if (!Array.isArray(raw)) return ['Action'];
    const filtered = raw
      .map((g) => String(g).trim())
      .filter((g): g is AnimeGenreName => VALID_GENRE_SET.has(g));
    return filtered.length > 0 ? Array.from(new Set(filtered)) : ['Action'];
  };

  const sanitizeDemo = (raw: unknown): AnimeDemographic => {
    const val = String(raw ?? '').trim();
    return VALID_DEMO_SET.has(val) ? (val as AnimeDemographic) : 'Shonen';
  };

  const sanitizeCat = (raw: unknown): DiscoveryCategory => {
    const val = String(raw ?? '').trim();
    return VALID_CAT_SET.has(val) ? (val as DiscoveryCategory) : 'Dark Fantasy';
  };

  const reindexCollection = (items: CompletedAnimeItem[]): CompletedAnimeItem[] =>
    items.map((item, idx) => ({ ...item, rank: idx + 1 }));

  const clampRank = (rank: unknown, max: number): number => {
    const num = Number(rank);
    if (!Number.isFinite(num) || num < 1) return 1;
    return Math.min(Math.floor(num), Math.max(1, max));
  };

  app.get('/api/anime-universe', async (_req: Request, res: Response) => {
    const state = await ensureStateLoaded();
    res.json(state.animeUniverse);
  });

  app.post('/api/anime-universe/collection', async (req: Request, res: Response) => {
    const title = String(req.body?.title ?? '').trim();
    if (!title) {
      res.status(400).json({ error: 'Title is required' });
      return;
    }
    const posterUrl = sanitizePoster(req.body?.posterUrl);
    if (!posterUrl) {
      res.status(400).json({ error: 'Poster URL must start with /assets/, http://, or https://' });
      return;
    }
    const state = await ensureStateLoaded();
    const list = [...state.animeUniverse.collection];
    const targetRank = clampRank(req.body?.rank ?? list.length + 1, list.length + 1);
    const created: CompletedAnimeItem = {
      id: `col-${Date.now()}`,
      rank: targetRank,
      title,
      posterUrl,
      genres: sanitizeAnimeGenres(req.body?.genres),
      demographic: sanitizeDemo(req.body?.demographic),
      frontNote: String(req.body?.frontNote ?? '').trim(),
      lifeLesson: String(req.body?.lifeLesson ?? '').trim(),
    };
    list.splice(targetRank - 1, 0, created);
    const nextUniverse: AnimeUniverseState = {
      ...state.animeUniverse,
      collection: reindexCollection(list),
    };
    await persistState({ ...state, animeUniverse: nextUniverse });
    res.json(nextUniverse);
  });

  app.put('/api/anime-universe/collection/:id', async (req: Request, res: Response) => {
    const title = String(req.body?.title ?? '').trim();
    if (!title) {
      res.status(400).json({ error: 'Title is required' });
      return;
    }
    const posterUrl = sanitizePoster(req.body?.posterUrl);
    if (!posterUrl) {
      res.status(400).json({ error: 'Poster URL must start with /assets/, http://, or https://' });
      return;
    }
    const state = await ensureStateLoaded();
    const list = [...state.animeUniverse.collection];
    const idx = list.findIndex((i) => i.id === req.params.id);
    if (idx < 0) {
      res.status(404).json({ error: 'Anime collection entry not found' });
      return;
    }
    const [existing] = list.splice(idx, 1);
    const targetRank = clampRank(req.body?.rank ?? existing.rank, list.length + 1);
    const updated: CompletedAnimeItem = {
      ...existing,
      rank: targetRank,
      title,
      posterUrl,
      genres: sanitizeAnimeGenres(req.body?.genres),
      demographic: sanitizeDemo(req.body?.demographic),
      frontNote: String(req.body?.frontNote ?? '').trim(),
      lifeLesson: String(req.body?.lifeLesson ?? '').trim(),
    };
    list.splice(targetRank - 1, 0, updated);
    const nextUniverse: AnimeUniverseState = {
      ...state.animeUniverse,
      collection: reindexCollection(list),
    };
    await persistState({ ...state, animeUniverse: nextUniverse });
    res.json(nextUniverse);
  });

  app.delete('/api/anime-universe/collection/:id', async (req: Request, res: Response) => {
    const state = await ensureStateLoaded();
    const filtered = state.animeUniverse.collection.filter((i) => i.id !== req.params.id);
    if (filtered.length === state.animeUniverse.collection.length) {
      res.status(404).json({ error: 'Anime collection entry not found' });
      return;
    }
    const nextUniverse: AnimeUniverseState = {
      ...state.animeUniverse,
      collection: reindexCollection(filtered),
    };
    await persistState({ ...state, animeUniverse: nextUniverse });
    res.json(nextUniverse);
  });

  app.post('/api/anime-universe/collection/reorder', async (req: Request, res: Response) => {
    const orderedIds = req.body?.orderedIds;
    if (!Array.isArray(orderedIds) || orderedIds.length === 0) {
      res.status(400).json({ error: 'orderedIds array is required' });
      return;
    }
    const state = await ensureStateLoaded();
    const byId = new Map(state.animeUniverse.collection.map((i) => [i.id, i]));
    const reordered: CompletedAnimeItem[] = [];
    for (const id of orderedIds) {
      const found = byId.get(String(id));
      if (found) {
        reordered.push(found);
        byId.delete(String(id));
      }
    }
    for (const leftover of byId.values()) reordered.push(leftover);
    const nextUniverse: AnimeUniverseState = {
      ...state.animeUniverse,
      collection: reindexCollection(reordered),
    };
    await persistState({ ...state, animeUniverse: nextUniverse });
    res.json(nextUniverse);
  });

  app.post('/api/anime-universe/watching', async (req: Request, res: Response) => {
    const title = String(req.body?.title ?? '').trim();
    if (!title) {
      res.status(400).json({ error: 'Title is required' });
      return;
    }
    const posterUrl = sanitizePoster(req.body?.posterUrl);
    if (!posterUrl) {
      res.status(400).json({ error: 'Poster URL must start with /assets/, http://, or https://' });
      return;
    }
    const state = await ensureStateLoaded();
    const created: CurrentlyWatchingItem = {
      id: `watch-${Date.now()}`,
      title,
      posterUrl,
      genres: sanitizeAnimeGenres(req.body?.genres),
      demographic: sanitizeDemo(req.body?.demographic),
      note: String(req.body?.note ?? '').trim(),
      statusLabel:
        String(req.body?.statusLabel ?? '').trim() || 'Currently Watching. No final rating.',
      currentEp: Math.max(0, Math.floor(Number(req.body?.currentEp ?? 1))),
      totalEp: Math.max(1, Math.floor(Number(req.body?.totalEp ?? 24))),
    };
    const nextUniverse: AnimeUniverseState = {
      ...state.animeUniverse,
      watching: [...state.animeUniverse.watching, created],
    };
    await persistState({ ...state, animeUniverse: nextUniverse });
    res.json(nextUniverse);
  });

  app.put('/api/anime-universe/watching/:id', async (req: Request, res: Response) => {
    const title = String(req.body?.title ?? '').trim();
    if (!title) {
      res.status(400).json({ error: 'Title is required' });
      return;
    }
    const posterUrl = sanitizePoster(req.body?.posterUrl);
    if (!posterUrl) {
      res.status(400).json({ error: 'Poster URL must start with /assets/, http://, or https://' });
      return;
    }
    const state = await ensureStateLoaded();
    const idx = state.animeUniverse.watching.findIndex((w) => w.id === req.params.id);
    if (idx < 0) {
      res.status(404).json({ error: 'Watching entry not found' });
      return;
    }
    const updated: CurrentlyWatchingItem = {
      ...state.animeUniverse.watching[idx],
      title,
      posterUrl,
      genres: sanitizeAnimeGenres(req.body?.genres),
      demographic: sanitizeDemo(req.body?.demographic),
      note: String(req.body?.note ?? '').trim(),
      statusLabel:
        String(req.body?.statusLabel ?? '').trim() || 'Currently Watching. No final rating.',
      currentEp: Math.max(0, Math.floor(Number(req.body?.currentEp ?? 0))),
      totalEp: Math.max(1, Math.floor(Number(req.body?.totalEp ?? 1))),
    };
    const nextWatching = [...state.animeUniverse.watching];
    nextWatching[idx] = updated;
    const nextUniverse: AnimeUniverseState = {
      ...state.animeUniverse,
      watching: nextWatching,
    };
    await persistState({ ...state, animeUniverse: nextUniverse });
    res.json(nextUniverse);
  });

  app.delete('/api/anime-universe/watching/:id', async (req: Request, res: Response) => {
    const state = await ensureStateLoaded();
    const nextWatching = state.animeUniverse.watching.filter((w) => w.id !== req.params.id);
    if (nextWatching.length === state.animeUniverse.watching.length) {
      res.status(404).json({ error: 'Watching entry not found' });
      return;
    }
    const nextUniverse: AnimeUniverseState = {
      ...state.animeUniverse,
      watching: nextWatching,
    };
    await persistState({ ...state, animeUniverse: nextUniverse });
    res.json(nextUniverse);
  });

  app.post('/api/anime-universe/discovery', async (req: Request, res: Response) => {
    const title = String(req.body?.title ?? '').trim();
    if (!title) {
      res.status(400).json({ error: 'Title is required' });
      return;
    }
    const posterUrl = sanitizePoster(req.body?.posterUrl);
    if (!posterUrl) {
      res.status(400).json({ error: 'Poster URL must start with /assets/, http://, or https://' });
      return;
    }
    const state = await ensureStateLoaded();
    const created: DiscoveryAnimeItem = {
      id: `disc-${Date.now()}`,
      title,
      posterUrl,
      category: sanitizeCat(req.body?.category),
      genres: sanitizeAnimeGenres(req.body?.genres),
      demographic: sanitizeDemo(req.body?.demographic),
      synopsis: String(req.body?.synopsis ?? '').trim(),
      whyOnList: String(req.body?.whyOnList ?? '').trim(),
      watchlistStatus:
        String(req.body?.watchlistStatus ?? '').trim() || 'Candidate · Pending Confirmation',
    };
    const nextUniverse: AnimeUniverseState = {
      ...state.animeUniverse,
      discovery: [...state.animeUniverse.discovery, created],
    };
    await persistState({ ...state, animeUniverse: nextUniverse });
    res.json(nextUniverse);
  });

  app.put('/api/anime-universe/discovery/:id', async (req: Request, res: Response) => {
    const title = String(req.body?.title ?? '').trim();
    if (!title) {
      res.status(400).json({ error: 'Title is required' });
      return;
    }
    const posterUrl = sanitizePoster(req.body?.posterUrl);
    if (!posterUrl) {
      res.status(400).json({ error: 'Poster URL must start with /assets/, http://, or https://' });
      return;
    }
    const state = await ensureStateLoaded();
    const idx = state.animeUniverse.discovery.findIndex((d) => d.id === req.params.id);
    if (idx < 0) {
      res.status(404).json({ error: 'Discovery candidate not found' });
      return;
    }
    const nextDiscovery = [...state.animeUniverse.discovery];
    nextDiscovery[idx] = {
      ...nextDiscovery[idx],
      title,
      posterUrl,
      category: sanitizeCat(req.body?.category),
      genres: sanitizeAnimeGenres(req.body?.genres),
      demographic: sanitizeDemo(req.body?.demographic),
      synopsis: String(req.body?.synopsis ?? '').trim(),
      whyOnList: String(req.body?.whyOnList ?? '').trim(),
      watchlistStatus:
        String(req.body?.watchlistStatus ?? '').trim() || 'Candidate · Pending Confirmation',
    };
    const nextUniverse: AnimeUniverseState = {
      ...state.animeUniverse,
      discovery: nextDiscovery,
    };
    await persistState({ ...state, animeUniverse: nextUniverse });
    res.json(nextUniverse);
  });

  app.delete('/api/anime-universe/discovery/:id', async (req: Request, res: Response) => {
    const state = await ensureStateLoaded();
    const nextDiscovery = state.animeUniverse.discovery.filter((d) => d.id !== req.params.id);
    if (nextDiscovery.length === state.animeUniverse.discovery.length) {
      res.status(404).json({ error: 'Discovery candidate not found' });
      return;
    }
    const nextUniverse: AnimeUniverseState = {
      ...state.animeUniverse,
      discovery: nextDiscovery,
    };
    await persistState({ ...state, animeUniverse: nextUniverse });
    res.json(nextUniverse);
  });

  app.post('/api/anime-universe/discovery/:id/promote', async (req: Request, res: Response) => {
    if (req.body?.confirmedWatched !== true) {
      res.status(400).json({
        error: 'Explicit watched confirmation is required before moving Discovery to Collection',
      });
      return;
    }
    const state = await ensureStateLoaded();
    const candidate = state.animeUniverse.discovery.find((d) => d.id === req.params.id);
    if (!candidate) {
      res.status(404).json({ error: 'Discovery candidate not found' });
      return;
    }
    const nextDiscovery = state.animeUniverse.discovery.filter((d) => d.id !== req.params.id);
    const list = [...state.animeUniverse.collection];
    const targetRank = clampRank(req.body?.rank ?? list.length + 1, list.length + 1);
    const promoted: CompletedAnimeItem = {
      id: `col-${Date.now()}`,
      rank: targetRank,
      title: candidate.title,
      posterUrl: candidate.posterUrl,
      genres: candidate.genres,
      demographic: candidate.demographic,
      frontNote: String(req.body?.frontNote ?? '').trim() || candidate.whyOnList,
      lifeLesson: String(req.body?.lifeLesson ?? '').trim(),
    };
    list.splice(targetRank - 1, 0, promoted);
    const nextUniverse: AnimeUniverseState = {
      ...state.animeUniverse,
      collection: reindexCollection(list),
      discovery: nextDiscovery,
    };
    await persistState({ ...state, animeUniverse: nextUniverse });
    res.json(nextUniverse);
  });

  const sanitizeExternalUrl = (raw: unknown): string | null => {
    const str = String(raw ?? '').trim();
    if (!str) return null;
    try {
      const parsed = new URL(str);
      if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
        return parsed.toString();
      }
    } catch {
      // Invalid URL
    }
    return null;
  };

  const applyRewardAction = (
    universe: AnimeUniverseState,
    opts: {
      voterId?: string;
      displayName?: string;
      source: 'chat' | 'comment' | 'suggest' | 'vote';
      animeIdForVote?: string;
      stickerIdForChat?: string;
      dayKey?: string;
    }
  ): Record<string, RewardUserProfile> => {
    const baseProfiles = { ...(universe.rewardProfiles ?? {}) };
    const voterId = String(opts.voterId ?? '').trim().slice(0, 120);
    if (!voterId) return baseProfiles;

    const nowMs = Date.now();
    const nowIso = new Date(nowMs).toISOString();
    const existing = baseProfiles[voterId] ?? createEmptyRewardProfile(voterId, opts.displayName);
    const cleanedName = String(opts.displayName ?? '')
      .replace(/[\r\n\t]+/g, ' ')
      .trim()
      .slice(0, 32);

    const nextDisplayName =
      cleanedName && cleanedName !== 'Community Member'
        ? cleanedName
        : existing.displayName || (cleanedName || undefined);

    const profile: RewardUserProfile = {
      ...existing,
      displayName: nextDisplayName,
      votedAnimeIds: Array.isArray(existing.votedAnimeIds) ? [...existing.votedAnimeIds] : [],
      chatDays: Array.isArray(existing.chatDays) ? [...existing.chatDays] : [],
      badges: Array.isArray(existing.badges) ? [...existing.badges] : [],
      xpEvents: Array.isArray(existing.xpEvents) ? [...existing.xpEvents] : [],
      updatedAt: nowIso,
    };

    const cutoffMs = nowMs - 14 * 24 * 60 * 60 * 1000;
    profile.xpEvents = profile.xpEvents.filter((ev) => {
      const ts = Date.parse(ev.at);
      return Number.isFinite(ts) && ts >= cutoffMs;
    });

    if (opts.source === 'chat') {
      profile.totalXp += REWARD_XP_VALUES.chat;
      profile.chatCount += 1;
      profile.xpEvents.push({ amount: REWARD_XP_VALUES.chat, source: 'chat', at: nowIso });

      const dayKey = normalizeDayKey(opts.dayKey, nowMs);
      if (!profile.chatDays.includes(dayKey)) {
        profile.chatDays = [...profile.chatDays, dayKey].sort().slice(-45);
      }
      const streak = calculateStreakEndingAt(profile.chatDays, dayKey);
      profile.currentStreak = streak;
      profile.longestStreak = Math.max(profile.longestStreak || 0, streak);

      if (streak >= 2 && profile.lastStreakBonusDate !== dayKey) {
        profile.totalXp += REWARD_XP_VALUES.streakBonus;
        profile.lastStreakBonusDate = dayKey;
        profile.xpEvents.push({
          amount: REWARD_XP_VALUES.streakBonus,
          source: 'streak',
          at: nowIso,
        });
      }

      // Daily Quests: Chat 2 times (+50 XP) & Send 5 stickers (+30 XP), auto-reset per dayKey
      const prevQuest =
        profile.dailyQuestProgress && profile.dailyQuestProgress.dayKey === dayKey
          ? profile.dailyQuestProgress
          : {
              dayKey,
              chatCount: 0,
              completed: false,
              stickerCount: 0,
              stickerCompleted: false,
              voteCount: 0,
              voteCompleted: false,
            };

      const nextChatCount = prevQuest.chatCount + 1;
      const chatNewlyDone = !prevQuest.completed && nextChatCount >= DAILY_QUEST_CHAT_TARGET;

      const prevStickerCount = prevQuest.stickerCount ?? 0;
      const nextStickerCount = prevStickerCount + (opts.stickerIdForChat ? 1 : 0);
      const stickerNewlyDone =
        !prevQuest.stickerCompleted && nextStickerCount >= DAILY_QUEST_STICKER_TARGET;

      profile.dailyQuestProgress = {
        ...prevQuest,
        dayKey,
        chatCount: nextChatCount,
        completed: prevQuest.completed || chatNewlyDone,
        completedAt: prevQuest.completed
          ? prevQuest.completedAt
          : chatNewlyDone
            ? nowIso
            : undefined,
        stickerCount: nextStickerCount,
        stickerCompleted: Boolean(prevQuest.stickerCompleted) || stickerNewlyDone,
        stickerCompletedAt: prevQuest.stickerCompleted
          ? prevQuest.stickerCompletedAt
          : stickerNewlyDone
            ? nowIso
            : undefined,
      };

      if (chatNewlyDone) {
        profile.totalXp += REWARD_XP_VALUES.dailyQuestChat;
        profile.xpEvents.push({
          amount: REWARD_XP_VALUES.dailyQuestChat,
          source: 'daily_quest',
          at: nowIso,
        });
      }

      if (stickerNewlyDone) {
        profile.totalXp += REWARD_XP_VALUES.dailyQuestSticker;
        profile.xpEvents.push({
          amount: REWARD_XP_VALUES.dailyQuestSticker,
          source: 'daily_quest',
          at: nowIso,
        });
      }
    } else if (opts.source === 'comment') {
      profile.totalXp += REWARD_XP_VALUES.comment;
      profile.commentCount += 1;
      profile.xpEvents.push({ amount: REWARD_XP_VALUES.comment, source: 'comment', at: nowIso });
    } else if (opts.source === 'suggest') {
      profile.totalXp += REWARD_XP_VALUES.suggest;
      profile.suggestCount += 1;
      profile.xpEvents.push({ amount: REWARD_XP_VALUES.suggest, source: 'suggest', at: nowIso });
    } else if (opts.source === 'vote' && opts.animeIdForVote) {
      if (!profile.votedAnimeIds.includes(opts.animeIdForVote)) {
        profile.votedAnimeIds.push(opts.animeIdForVote);
        profile.totalXp += REWARD_XP_VALUES.vote;
        profile.voteCount += 1;
        profile.xpEvents.push({ amount: REWARD_XP_VALUES.vote, source: 'vote', at: nowIso });
      }

      // Daily Quest: Vote 1 Anime = +20 XP (auto-resets per dayKey)
      const dayKey = normalizeDayKey(opts.dayKey, nowMs);
      const prevQuest =
        profile.dailyQuestProgress && profile.dailyQuestProgress.dayKey === dayKey
          ? profile.dailyQuestProgress
          : {
              dayKey,
              chatCount: 0,
              completed: false,
              stickerCount: 0,
              stickerCompleted: false,
              voteCount: 0,
              voteCompleted: false,
            };
      const nextVoteCount = (prevQuest.voteCount ?? 0) + 1;
      const voteNewlyDone = !prevQuest.voteCompleted && nextVoteCount >= DAILY_QUEST_VOTE_TARGET;

      profile.dailyQuestProgress = {
        ...prevQuest,
        dayKey,
        voteCount: nextVoteCount,
        voteCompleted: Boolean(prevQuest.voteCompleted) || voteNewlyDone,
        voteCompletedAt: prevQuest.voteCompleted
          ? prevQuest.voteCompletedAt
          : voteNewlyDone
            ? nowIso
            : undefined,
      };

      if (voteNewlyDone) {
        profile.totalXp += REWARD_XP_VALUES.dailyQuestVote;
        profile.xpEvents.push({
          amount: REWARD_XP_VALUES.dailyQuestVote,
          source: 'daily_quest',
          at: nowIso,
        });
      }
    }

    baseProfiles[voterId] = profile;
    const maxVotes = getMaxCommunityVoteCount(baseProfiles);
    for (const [id, p] of Object.entries(baseProfiles)) {
      baseProfiles[id] = {
        ...p,
        badges: getEffectiveBadges(p, maxVotes),
      };
    }

    return baseProfiles;
  };

  app.post('/api/anime-universe/suggestions', async (req: Request, res: Response) => {
    const title = String(req.body?.title ?? '').trim().slice(0, 140);
    const why = String(req.body?.why ?? '').trim().slice(0, 500);
    const submittedBy = String(req.body?.submittedBy ?? '').trim().slice(0, 80) || 'Community Member';
    const voterId = String(req.body?.voterId ?? '').trim().slice(0, 120);
    const link = sanitizeExternalUrl(req.body?.link);

    if (!title) {
      res.status(400).json({ error: 'Anime title is required' });
      return;
    }
    if (!link) {
      res.status(400).json({ error: 'Please enter a valid http:// or https:// streaming link' });
      return;
    }
    if (!why) {
      res.status(400).json({ error: 'Please share why you love this anime' });
      return;
    }

    const state = await ensureStateLoaded();
    const pendingList = Array.isArray(state.animeUniverse.pendingSuggestions)
      ? state.animeUniverse.pendingSuggestions
      : [];

    const created: PendingAnimeSuggestion = {
      id: `sug-anime-${Date.now()}`,
      title,
      link,
      why,
      submittedBy,
      submittedAt: new Date().toISOString(),
    };

    const nextRewardProfiles = applyRewardAction(state.animeUniverse, {
      voterId,
      displayName: submittedBy,
      source: 'suggest',
    });

    const nextUniverse: AnimeUniverseState = {
      ...state.animeUniverse,
      pendingSuggestions: [created, ...pendingList],
      rewardProfiles: nextRewardProfiles,
    };
    await persistState({ ...state, animeUniverse: nextUniverse });
    res.status(201).json(nextUniverse);
  });

  app.post('/api/anime-universe/suggestions/:id/approve', async (req: Request, res: Response) => {
    const state = await ensureStateLoaded();
    const pendingList = Array.isArray(state.animeUniverse.pendingSuggestions)
      ? state.animeUniverse.pendingSuggestions
      : [];
    const suggestion = pendingList.find((s) => s.id === req.params.id);
    if (!suggestion) {
      res.status(404).json({ error: 'Pending suggestion not found' });
      return;
    }

    const posterUrl = sanitizePoster(req.body?.posterUrl ?? '/assets/anime/frieren.jpg');
    if (!posterUrl) {
      res.status(400).json({ error: 'Poster URL must start with /assets/, http://, or https://' });
      return;
    }

    const approvedItem: DiscoveryAnimeItem = {
      id: `disc-${Date.now()}`,
      title: suggestion.title,
      posterUrl,
      category: sanitizeCat(req.body?.category ?? 'Drama / Emotional'),
      genres: sanitizeAnimeGenres(req.body?.genres ?? ['Action', 'Drama']),
      demographic: sanitizeDemo(req.body?.demographic ?? 'Shonen'),
      synopsis:
        String(req.body?.synopsis ?? '').trim() ||
        `Community pick suggested by ${suggestion.submittedBy}.`,
      whyOnList: suggestion.why,
      watchlistStatus: `Approved Suggestion · Suggested by ${suggestion.submittedBy}`,
      streamingUrl: suggestion.link,
      suggestedBy: suggestion.submittedBy,
    };

    const nextUniverse: AnimeUniverseState = {
      ...state.animeUniverse,
      pendingSuggestions: pendingList.filter((s) => s.id !== req.params.id),
      discovery: [...state.animeUniverse.discovery, approvedItem],
    };
    await persistState({ ...state, animeUniverse: nextUniverse });
    res.json(nextUniverse);
  });

  app.delete('/api/anime-universe/suggestions/:id', async (req: Request, res: Response) => {
    const state = await ensureStateLoaded();
    const pendingList = Array.isArray(state.animeUniverse.pendingSuggestions)
      ? state.animeUniverse.pendingSuggestions
      : [];
    const nextPending = pendingList.filter((s) => s.id !== req.params.id);
    if (nextPending.length === pendingList.length) {
      res.status(404).json({ error: 'Pending suggestion not found' });
      return;
    }
    const nextUniverse: AnimeUniverseState = {
      ...state.animeUniverse,
      pendingSuggestions: nextPending,
    };
    await persistState({ ...state, animeUniverse: nextUniverse });
    res.json(nextUniverse);
  });

  app.post('/api/anime-universe/vote', async (req: Request, res: Response) => {
    const animeId = String(req.body?.animeId ?? '').trim();
    const voterId = String(req.body?.voterId ?? '').trim().slice(0, 120);
    const voterName = String(req.body?.voterName ?? '').trim().slice(0, 80);
    const upvoted = Boolean(req.body?.upvoted);
    const rawStars = Number(req.body?.stars ?? 0);
    const stars = Number.isInteger(rawStars) && rawStars >= 0 && rawStars <= 5 ? rawStars : -1;

    if (!animeId || !voterId) {
      res.status(400).json({ error: 'animeId and voterId are required' });
      return;
    }
    if (stars < 0) {
      res.status(400).json({ error: 'Stars rating must be an integer between 0 and 5' });
      return;
    }

    const state = await ensureStateLoaded();
    const validIds = new Set<string>([
      ...state.animeUniverse.collection.map((c) => c.id),
      ...state.animeUniverse.watching.map((w) => w.id),
      ...state.animeUniverse.discovery.map((d) => d.id),
    ]);

    if (!validIds.has(animeId)) {
      res.status(404).json({ error: 'Anime card not found' });
      return;
    }

    const nowMs = Date.now();
    const nowIso = new Date(nowMs).toISOString();
    const currentUniverse = state.animeUniverse;
    const existingVotes: CommunityVoteRecord[] = Array.isArray(currentUniverse.communityVotes)
      ? currentUniverse.communityVotes
      : [];

    const preRankMaps: Record<RankingPeriod, Record<string, number>> = {
      week: extractPeriodRankMap(currentUniverse, 'week', nowMs),
      month: extractPeriodRankMap(currentUniverse, 'month', nowMs),
      year: extractPeriodRankMap(currentUniverse, 'year', nowMs),
      all_time: extractPeriodRankMap(currentUniverse, 'all_time', nowMs),
    };

    const filteredVotes = existingVotes.filter(
      (v) => !(v.animeId === animeId && v.voterId === voterId)
    );
    const nextVotes: CommunityVoteRecord[] =
      upvoted || stars > 0
        ? [
            ...filteredVotes,
            {
              animeId,
              voterId,
              voterName: voterName || undefined,
              upvoted,
              stars,
              updatedAt: nowIso,
            },
          ]
        : filteredVotes;

    const tentativeUniverse: AnimeUniverseState = {
      ...currentUniverse,
      communityVotes: nextVotes,
    };

    const nextSnapshots: CommunityRankSnapshots = {
      ...(currentUniverse.communityRankSnapshots ?? createEmptyRankSnapshots()),
    };

    for (const p of RANKING_PERIODS) {
      const preMap = preRankMaps[p.key];
      const postMap = extractPeriodRankMap(tentativeUniverse, p.key, nowMs);
      const preOrder = Object.entries(preMap)
        .sort((a, b) => a[1] - b[1])
        .map(([id]) => id)
        .join(',');
      const postOrder = Object.entries(postMap)
        .sort((a, b) => a[1] - b[1])
        .map(([id]) => id)
        .join(',');
      if (preOrder !== postOrder) {
        nextSnapshots[p.key] = preMap;
      }
    }

    const nextRewardProfiles =
      upvoted || stars > 0
        ? applyRewardAction(tentativeUniverse, {
            voterId,
            displayName: voterName,
            source: 'vote',
            animeIdForVote: animeId,
            dayKey: req.body?.dayKey,
          })
        : tentativeUniverse.rewardProfiles ?? {};

    const nextUniverse: AnimeUniverseState = {
      ...tentativeUniverse,
      communityRankSnapshots: nextSnapshots,
      rewardProfiles: nextRewardProfiles,
    };
    await persistState({ ...state, animeUniverse: nextUniverse });
    res.json(nextUniverse);
  });

  app.get('/api/anime-universe/sticker-chat', async (_req: Request, res: Response) => {
    const state = await ensureStateLoaded();
    const list = Array.isArray(state.animeUniverse.stickerChatMessages)
      ? state.animeUniverse.stickerChatMessages
      : [];
    res.json(list);
  });

  app.post('/api/anime-universe/sticker-chat', async (req: Request, res: Response) => {
    const rawText = String(req.body?.text ?? '')
      .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
      .trim()
      .slice(0, 500);
    const rawStickerId = typeof req.body?.stickerId === 'string' ? req.body.stickerId.trim() : '';
    const rawSender = String(req.body?.senderName ?? '')
      .replace(/[\r\n\t]+/g, ' ')
      .trim()
      .slice(0, 32);

    const rawVoterId = String(req.body?.voterId ?? '').trim().slice(0, 120);
    const dayKey = req.body?.dayKey;

    if (Array.isArray(req.body?.stickerId) || Array.isArray(req.body?.stickers)) {
      res.status(400).json({ error: 'Max 1 sticker per message' });
      return;
    }

    if (rawStickerId && !VALID_STICKER_ID_SET.has(rawStickerId)) {
      res.status(400).json({ error: 'Invalid sticker selection' });
      return;
    }

    if (!rawText && !rawStickerId) {
      res.status(400).json({ error: 'Type a message or pick a sticker to send' });
      return;
    }

    const state = await ensureStateLoaded();
    const currentMessages = Array.isArray(state.animeUniverse.stickerChatMessages)
      ? state.animeUniverse.stickerChatMessages
      : [];

    const created: StickerChatMessage = {
      id: `stk-msg-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      text: rawText || undefined,
      stickerId: rawStickerId || undefined,
      senderName: rawSender || undefined,
      voterId: rawVoterId || undefined,
      createdAt: new Date().toISOString(),
      hearts: 0,
      heartedBy: [],
    };

    const nextRewardProfiles = applyRewardAction(state.animeUniverse, {
      voterId: rawVoterId,
      displayName: rawSender,
      source: 'chat',
      stickerIdForChat: rawStickerId || undefined,
      dayKey,
    });

    const nextUniverse: AnimeUniverseState = {
      ...state.animeUniverse,
      stickerChatMessages: [...currentMessages, created].slice(-250),
      rewardProfiles: nextRewardProfiles,
    };
    await persistState({ ...state, animeUniverse: nextUniverse });
    res.status(201).json(nextUniverse);
  });

  app.post('/api/anime-universe/comments', async (req: Request, res: Response) => {
    const animeId = String(req.body?.animeId ?? '').trim();
    const voterId = String(req.body?.voterId ?? '').trim().slice(0, 120);
    const authorName = String(req.body?.authorName ?? '')
      .replace(/[\r\n\t]+/g, ' ')
      .trim()
      .slice(0, 32);
    const text = String(req.body?.text ?? '')
      .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
      .trim()
      .slice(0, 500);

    if (!animeId || !voterId) {
      res.status(400).json({ error: 'animeId and voterId are required' });
      return;
    }
    if (!text) {
      res.status(400).json({ error: 'Comment text is required' });
      return;
    }

    const state = await ensureStateLoaded();
    const validIds = new Set<string>([
      ...state.animeUniverse.collection.map((c) => c.id),
      ...state.animeUniverse.watching.map((w) => w.id),
      ...state.animeUniverse.discovery.map((d) => d.id),
    ]);
    if (!validIds.has(animeId)) {
      res.status(404).json({ error: 'Anime card not found' });
      return;
    }

    const currentComments = Array.isArray(state.animeUniverse.animeComments)
      ? state.animeUniverse.animeComments
      : [];

    const created: AnimeCommentItem = {
      id: `cmt-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      animeId,
      voterId,
      authorName: authorName || undefined,
      text,
      createdAt: new Date().toISOString(),
    };

    const nextRewardProfiles = applyRewardAction(state.animeUniverse, {
      voterId,
      displayName: authorName,
      source: 'comment',
    });

    const nextUniverse: AnimeUniverseState = {
      ...state.animeUniverse,
      animeComments: [...currentComments, created],
      rewardProfiles: nextRewardProfiles,
    };
    await persistState({ ...state, animeUniverse: nextUniverse });
    res.status(201).json(nextUniverse);
  });

  app.delete('/api/anime-universe/comments/:id', async (req: Request, res: Response) => {
    const state = await ensureStateLoaded();
    const currentComments = Array.isArray(state.animeUniverse.animeComments)
      ? state.animeUniverse.animeComments
      : [];
    const nextComments = currentComments.filter((c) => c.id !== req.params.id);
    if (nextComments.length === currentComments.length) {
      res.status(404).json({ error: 'Comment not found' });
      return;
    }
    const nextUniverse: AnimeUniverseState = {
      ...state.animeUniverse,
      animeComments: nextComments,
    };
    await persistState({ ...state, animeUniverse: nextUniverse });
    res.json(nextUniverse);
  });

  app.post('/api/anime-universe/rewards/profile', async (req: Request, res: Response) => {
    const voterId = String(req.body?.voterId ?? '').trim().slice(0, 120);
    const displayName = String(req.body?.displayName ?? '')
      .replace(/[\r\n\t]+/g, ' ')
      .trim()
      .slice(0, 32);
    if (!voterId) {
      res.status(400).json({ error: 'voterId is required' });
      return;
    }
    const state = await ensureStateLoaded();
    const profiles = { ...(state.animeUniverse.rewardProfiles ?? {}) };
    const existing = profiles[voterId] ?? createEmptyRewardProfile(voterId, displayName);
    profiles[voterId] = {
      ...existing,
      displayName: displayName || undefined,
      updatedAt: new Date().toISOString(),
    };
    const nextUniverse: AnimeUniverseState = {
      ...state.animeUniverse,
      rewardProfiles: profiles,
    };
    await persistState({ ...state, animeUniverse: nextUniverse });
    res.json(nextUniverse);
  });

  app.post('/api/anime-universe/sticker-chat/:id/heart', async (req: Request, res: Response) => {
    const voterId = String(req.body?.voterId ?? '').trim().slice(0, 120);
    if (!voterId) {
      res.status(400).json({ error: 'voterId is required' });
      return;
    }

    const state = await ensureStateLoaded();
    const currentMessages = Array.isArray(state.animeUniverse.stickerChatMessages)
      ? state.animeUniverse.stickerChatMessages
      : [];

    const idx = currentMessages.findIndex((m) => m.id === req.params.id);
    if (idx < 0) {
      res.status(404).json({ error: 'Sticker message not found' });
      return;
    }

    const target = currentMessages[idx];
    const heartedSet = new Set(Array.isArray(target.heartedBy) ? target.heartedBy : []);
    if (heartedSet.has(voterId)) {
      heartedSet.delete(voterId);
    } else {
      heartedSet.add(voterId);
    }
    const nextHeartedBy = Array.from(heartedSet);

    const nextMessages = [...currentMessages];
    nextMessages[idx] = {
      ...target,
      heartedBy: nextHeartedBy,
      hearts: nextHeartedBy.length,
    };

    const nextUniverse: AnimeUniverseState = {
      ...state.animeUniverse,
      stickerChatMessages: nextMessages,
    };
    await persistState({ ...state, animeUniverse: nextUniverse });
    res.json(nextUniverse);
  });

  app.delete('/api/anime-universe/sticker-chat/:id', async (req: Request, res: Response) => {
    const state = await ensureStateLoaded();
    const currentMessages = Array.isArray(state.animeUniverse.stickerChatMessages)
      ? state.animeUniverse.stickerChatMessages
      : [];
    const nextMessages = currentMessages.filter((m) => m.id !== req.params.id);
    if (nextMessages.length === currentMessages.length) {
      res.status(404).json({ error: 'Sticker message not found' });
      return;
    }
    const nextUniverse: AnimeUniverseState = {
      ...state.animeUniverse,
      stickerChatMessages: nextMessages,
    };
    await persistState({ ...state, animeUniverse: nextUniverse });
    res.json(nextUniverse);
  });

  app.post('/api/anime-universe/reset', async (_req: Request, res: Response) => {
    const state = await ensureStateLoaded();
    const nextUniverse = structuredClone(DEFAULT_ANIME_UNIVERSE_STATE);
    await persistState({ ...state, animeUniverse: nextUniverse });
    res.json(nextUniverse);
  });

  // ── JAMENDO FREE MUSIC LIBRARY PROXY ROUTES ──
  const ALLOWED_JAMENDO_ORDERS = new Set([
    'popularity_week',
    'popularity_total',
    'releasedate_desc',
    'relevance',
  ]);

  interface CachedJamendoTrackMeta {
    artistName: string;
    title: string;
    downloadUrl: string;
    audioUrl: string;
    downloadAllowed: boolean;
  }

  const jamendoTrackCache = new Map<string, CachedJamendoTrackMeta>();

  const formatCreativeCommonsLicense = (licenseUrl: string): string => {
    const lower = licenseUrl.toLowerCase();
    if (!lower) return 'Free License';
    const match = lower.match(/creativecommons\.org\/licenses\/([a-z-]+)\/([0-9.]+)/);
    if (match) {
      return `CC ${match[1].toUpperCase()} ${match[2]}`;
    }
    if (lower.includes('publicdomain')) return 'Public Domain';
    return 'Creative Commons';
  };

  const sanitizeJamendoHttpUrl = (raw: unknown): string => {
    const str = String(raw ?? '').trim();
    if (!str) return '';
    try {
      const parsed = new URL(str);
      if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
        return parsed.toString();
      }
    } catch {
      // ignore invalid url
    }
    return '';
  };

  const isAllowedJamendoMediaHost = (urlStr: string): boolean => {
    try {
      const parsed = new URL(urlStr);
      return (
        parsed.protocol === 'https:' &&
        (parsed.hostname === 'jamendo.com' || parsed.hostname.endsWith('.jamendo.com'))
      );
    } catch {
      return false;
    }
  };

  const mapJamendoTrackItem = (item: Record<string, unknown>) => {
    const id = String(item.id ?? '').trim();
    const title = String(item.name ?? 'Untitled Track').trim();
    const artistName = String(item.artist_name ?? 'Independent Artist').trim();
    const licenseUrl = sanitizeJamendoHttpUrl(item.license_ccurl);
    const licenseLabel = formatCreativeCommonsLicense(licenseUrl);
    const audioUrl = sanitizeJamendoHttpUrl(item.audio);
    const downloadUrl = sanitizeJamendoHttpUrl(item.audiodownload) || audioUrl;
    const downloadAllowed = item.audiodownload_allowed !== false && Boolean(downloadUrl);
    const musicInfo = (item.musicinfo ?? {}) as {
      speed?: string;
      vocalinstrumental?: string;
      tags?: { genres?: unknown };
    };
    const genres = Array.isArray(musicInfo?.tags?.genres)
      ? musicInfo.tags.genres.map((g) => String(g).trim()).filter(Boolean).slice(0, 4)
      : [];

    if (id && audioUrl) {
      if (jamendoTrackCache.size > 1000) {
        const firstKey = jamendoTrackCache.keys().next().value;
        if (firstKey) jamendoTrackCache.delete(firstKey);
      }
      jamendoTrackCache.set(id, {
        artistName,
        title,
        downloadUrl,
        audioUrl,
        downloadAllowed,
      });
    }

    return {
      id,
      source: 'jamendo' as 'jamendo' | 'audius',
      sourceTrackId: id,
      title,
      artistId: String(item.artist_id ?? '').trim(),
      artistName,
      albumName: String(item.album_name ?? 'Single').trim(),
      albumId: String(item.album_id ?? '').trim(),
      durationSec: Math.max(0, Number(item.duration ?? 0) || 0),
      releasedate: String(item.releasedate ?? '').trim(),
      imageUrl: sanitizeJamendoHttpUrl(item.image || item.album_image),
      audioUrl,
      downloadUrl,
      downloadAllowed,
      shareUrl:
        sanitizeJamendoHttpUrl(item.shareurl) ||
        (id ? `https://www.jamendo.com/track/${id}` : ''),
      licenseUrl,
      licenseLabel,
      artistCredit: `Music by ${artistName} · ${licenseLabel} via Jamendo`,
      genres,
      speed: typeof musicInfo?.speed === 'string' ? musicInfo.speed : undefined,
      vocalInstrumental:
        typeof musicInfo?.vocalinstrumental === 'string'
          ? musicInfo.vocalinstrumental
          : undefined,
    };
  };

  type MappedFreeLibraryTrack = ReturnType<typeof mapJamendoTrackItem>;

  interface FreeLibraryQueryParams {
    q: string;
    rawTag: string;
    order: string;
    limit: number;
    offset: number;
  }

  const fetchJamendoCatalogTracks = async ({
    q,
    rawTag,
    order,
    limit,
    offset,
  }: FreeLibraryQueryParams): Promise<{
    tracks: MappedFreeLibraryTrack[];
    hasMore: boolean;
    ok: boolean;
    error?: string;
  }> => {
    const clientId = process.env.JAMENDO_CLIENT_ID?.trim();
    if (!clientId) {
      return {
        tracks: [],
        hasMore: false,
        ok: false,
        error: 'Jamendo API key is not configured on the server.',
      };
    }

    const tagKeywordMap: Record<string, string> = {
      hiphop: 'hip',
      rnb: 'rnb',
      soul: 'soul',
      chillout: 'chill',
      study: 'instrumental',
      electronic: 'electro',
      jazz: 'jazz',
      classical: 'piano',
      world: 'world',
      rock: 'rock',
      pop: 'pop',
    };

    const albumOrder =
      order === 'popularity_total'
        ? 'popularity_total'
        : order === 'releasedate_desc'
          ? 'popularity_month'
          : order === 'popularity_week'
            ? 'popularity_week'
            : '';

    const buildTrackParams = (extra: Record<string, string>, includeOrder = true) => {
      const p = new URLSearchParams({
        client_id: clientId,
        format: 'json',
        audioformat: 'mp32',
        imagesize: '300',
        include: 'musicinfo+licenses',
        limit: String(limit),
        offset: String(offset),
        ...extra,
      });
      if (includeOrder && (order === 'popularity_week' || order === 'popularity_total')) {
        p.set('order', order);
      }
      if (rawTag && rawTag !== 'all') {
        p.set('tags', rawTag);
      }
      return p;
    };

    const buildAlbumTrackParams = (extra: Record<string, string>) => {
      const p = new URLSearchParams({
        client_id: clientId,
        format: 'json',
        audioformat: 'mp32',
        imagesize: '300',
        limit: String(Math.min(30, Math.max(12, limit))),
        offset: String(offset),
        ...extra,
      });
      if (albumOrder && !extra.namesearch) {
        p.set('order', albumOrder);
      }
      return p;
    };

    const safeFetchJamendoJson = async (
      endpoint: '/v3.0/tracks/' | '/v3.0/albums/tracks/' | '/v3.0/artists/tracks/',
      params: URLSearchParams
    ): Promise<{ results: Array<Record<string, unknown>>; hasNext: boolean; ok: boolean }> => {
      try {
        const upstream = await fetch(`https://api.jamendo.com${endpoint}?${params.toString()}`, {
          headers: { Accept: 'application/json' },
          signal: AbortSignal.timeout(9000),
        });
        if (!upstream.ok) {
          return { results: [], hasNext: false, ok: false };
        }
        const contentType = upstream.headers.get('content-type') || '';
        if (!contentType.includes('json')) {
          return { results: [], hasNext: false, ok: false };
        }
        const payload = (await upstream.json()) as {
          headers?: { status?: string; next?: string };
          results?: Array<Record<string, unknown>>;
        };
        if (payload.headers?.status === 'failed') {
          return { results: [], hasNext: false, ok: false };
        }
        return {
          results: Array.isArray(payload.results) ? payload.results : [],
          hasNext: Boolean(payload.headers?.next),
          ok: true,
        };
      } catch {
        return { results: [], hasNext: false, ok: false };
      }
    };

    const flattenContainerTracks = (
      containers: Array<Record<string, unknown>>,
      kind: 'album' | 'artist',
      inferredGenres: string[]
    ): Array<Record<string, unknown>> => {
      const out: Array<Record<string, unknown>> = [];
      for (const container of containers) {
        const nestedTracks = Array.isArray(container.tracks)
          ? (container.tracks as Array<Record<string, unknown>>)
          : [];
        for (const t of nestedTracks) {
          const trackId = String(t.id ?? '').trim();
          const audio = String(t.audio ?? '').trim();
          if (!trackId || !audio) continue;

          out.push({
            id: trackId,
            name: String(t.name ?? container.name ?? 'Untitled Track').trim(),
            artist_id: String(
              kind === 'artist' ? container.id ?? '' : container.artist_id ?? ''
            ).trim(),
            artist_name: String(
              kind === 'artist'
                ? container.name ?? 'Independent Artist'
                : container.artist_name ?? 'Independent Artist'
            ).trim(),
            album_name: String(
              kind === 'album' ? container.name ?? 'Single' : t.album_name ?? 'Single'
            ).trim(),
            album_id: String(
              kind === 'album' ? container.id ?? '' : t.album_id ?? ''
            ).trim(),
            duration: t.duration,
            releasedate: String(t.releasedate ?? container.releasedate ?? '').trim(),
            image: t.image || t.album_image || container.image || '',
            audio,
            audiodownload:
              t.audiodownload ||
              `https://prod-1.storage.jamendo.com/download/track/${encodeURIComponent(trackId)}/mp32/`,
            audiodownload_allowed: t.audiodownload_allowed,
            license_ccurl: t.license_ccurl || '',
            shareurl: `https://www.jamendo.com/track/${trackId}`,
            musicinfo: inferredGenres.length > 0 ? { tags: { genres: inferredGenres } } : undefined,
          });
        }
      }
      return out;
    };

    let combinedRaw: Array<Record<string, unknown>> = [];
    let hasMore = false;
    let anyUpstreamOk = false;

    if (q) {
      const [nameBatch, searchBatch, albumNameBatch, artistBatch] = await Promise.all([
        safeFetchJamendoJson('/v3.0/tracks/', buildTrackParams({ namesearch: q })),
        safeFetchJamendoJson('/v3.0/tracks/', buildTrackParams({ search: q })),
        safeFetchJamendoJson('/v3.0/albums/tracks/', buildAlbumTrackParams({ namesearch: q })),
        offset === 0
          ? safeFetchJamendoJson('/v3.0/artists/tracks/', buildAlbumTrackParams({ name: q }))
          : Promise.resolve({ results: [] as Array<Record<string, unknown>>, hasNext: false, ok: true }),
      ]);

      anyUpstreamOk =
        nameBatch.ok || searchBatch.ok || albumNameBatch.ok || artistBatch.ok;

      const flattenedAlbums = flattenContainerTracks(
        albumNameBatch.results,
        'album',
        rawTag && rawTag !== 'all' ? [rawTag] : []
      );
      const flattenedArtists = flattenContainerTracks(
        artistBatch.results,
        'artist',
        rawTag && rawTag !== 'all' ? [rawTag] : []
      );

      const seen = new Set<string>();
      for (const item of [
        ...nameBatch.results,
        ...searchBatch.results,
        ...flattenedArtists,
        ...flattenedAlbums,
      ]) {
        const id = String(item.id ?? '').trim();
        if (id && !seen.has(id)) {
          seen.add(id);
          combinedRaw.push(item);
        }
      }
      hasMore = nameBatch.hasNext || searchBatch.hasNext || albumNameBatch.hasNext;
    } else {
      const tagSearchTerm = rawTag && rawTag !== 'all' ? tagKeywordMap[rawTag] || rawTag : '';
      const [tracksBatch, albumsBatch] = await Promise.all([
        safeFetchJamendoJson('/v3.0/tracks/', buildTrackParams({})),
        safeFetchJamendoJson(
          '/v3.0/albums/tracks/',
          buildAlbumTrackParams(tagSearchTerm ? { namesearch: tagSearchTerm } : {})
        ),
      ]);

      anyUpstreamOk = tracksBatch.ok || albumsBatch.ok;

      const flattenedAlbums = flattenContainerTracks(
        albumsBatch.results,
        'album',
        rawTag && rawTag !== 'all' ? [rawTag] : []
      );

      // If a genre keyword search on albums returned empty, load general popular albums as fallback
      if (tracksBatch.results.length === 0 && flattenedAlbums.length === 0 && tagSearchTerm) {
        const fallbackAlbums = await safeFetchJamendoJson(
          '/v3.0/albums/tracks/',
          buildAlbumTrackParams({})
        );
        if (fallbackAlbums.ok) anyUpstreamOk = true;
        combinedRaw = flattenContainerTracks(fallbackAlbums.results, 'album', [rawTag]);
        hasMore = fallbackAlbums.hasNext;
      } else {
        const seen = new Set<string>();
        for (const item of [...tracksBatch.results, ...flattenedAlbums]) {
          const id = String(item.id ?? '').trim();
          if (id && !seen.has(id)) {
            seen.add(id);
            combinedRaw.push(item);
          }
        }
        hasMore = tracksBatch.hasNext || albumsBatch.hasNext;
      }
    }

    if (!anyUpstreamOk && combinedRaw.length === 0) {
      return {
        tracks: [],
        hasMore: false,
        ok: false,
        error: 'Failed to reach Jamendo API.',
      };
    }

    let tracks = combinedRaw
      .map(mapJamendoTrackItem)
      .filter((track) => track.id && track.audioUrl);

    if (order === 'releasedate_desc') {
      tracks = [...tracks].sort((a, b) => b.releasedate.localeCompare(a.releasedate));
    }

    tracks = tracks.slice(0, limit);
    return {
      tracks,
      hasMore: hasMore && tracks.length > 0,
      ok: true,
    };
  };

  // ── AUDIUS PUBLIC API DISCOVERY + STREAMING INTEGRATION ──
  const AUDIUS_APP_NAME = 'ANIBEATS';
  const AUDIUS_ID_REGEX = /^[a-zA-Z0-9_-]{1,32}$/;
  const audiusTrackCache = new Map<
    string,
    { artistName: string; title: string; downloadAllowed: boolean }
  >();
  let cachedAudiusHosts: { hosts: string[]; expiresAt: number } = {
    hosts: ['https://api.audius.co'],
    expiresAt: 0,
  };

  const isSafePublicHttpsHost = (rawUrl: string): boolean => {
    try {
      const parsed = new URL(rawUrl);
      if (parsed.protocol !== 'https:') return false;
      const host = parsed.hostname.toLowerCase();
      if (
        !host ||
        host === 'localhost' ||
        host.endsWith('.local') ||
        host.endsWith('.internal') ||
        /^\d{1,3}(\.\d{1,3}){3}$/.test(host) ||
        host.includes(':')
      ) {
        return false;
      }
      return true;
    } catch {
      return false;
    }
  };

  const getAudiusDiscoveryHosts = async (): Promise<string[]> => {
    const now = Date.now();
    if (now < cachedAudiusHosts.expiresAt && cachedAudiusHosts.hosts.length > 0) {
      return cachedAudiusHosts.hosts;
    }
    try {
      const res = await fetch('https://api.audius.co', {
        headers: { Accept: 'application/json' },
        signal: AbortSignal.timeout(5000),
      });
      if (res.ok) {
        const json = (await res.json()) as { data?: unknown };
        const dynamicHosts = Array.isArray(json.data)
          ? json.data
              .map((h) => String(h ?? '').trim().replace(/\/+$/, ''))
              .filter((h) => isSafePublicHttpsHost(h))
          : [];
        const merged = Array.from(new Set([...dynamicHosts, 'https://api.audius.co'])).slice(
          0,
          4
        );
        if (merged.length > 0) {
          cachedAudiusHosts = { hosts: merged, expiresAt: now + 5 * 60 * 1000 };
          return merged;
        }
      }
    } catch {
      // fall back cleanly to api.audius.co
    }
    return ['https://api.audius.co'];
  };

  const safeFetchAudiusJson = async (
    pathAndQuery: string
  ): Promise<{ results: Array<Record<string, unknown>>; ok: boolean }> => {
    const hosts = await getAudiusDiscoveryHosts();
    for (const host of hosts.slice(0, 2)) {
      try {
        const res = await fetch(`${host}${pathAndQuery}`, {
          headers: { Accept: 'application/json' },
          signal: AbortSignal.timeout(8500),
        });
        if (!res.ok) continue;
        const ct = res.headers.get('content-type') || '';
        if (!ct.includes('json')) continue;
        const json = (await res.json()) as { data?: unknown };
        if (!Array.isArray(json.data)) continue;
        return {
          results: json.data as Array<Record<string, unknown>>,
          ok: true,
        };
      } catch {
        // try next discovery host
      }
    }
    return { results: [], ok: false };
  };

  const mapAudiusTrackItem = (item: Record<string, unknown>): MappedFreeLibraryTrack | null => {
    if (item.is_streamable === false) return null;
    const rawId = String(item.id ?? '').trim();
    if (!AUDIUS_ID_REGEX.test(rawId)) return null;

    const title = String(item.title ?? 'Untitled Track').trim();
    const userObj = (item.user ?? {}) as { name?: unknown; handle?: unknown };
    const artistName =
      String(userObj.name ?? userObj.handle ?? 'Independent Artist').trim() ||
      'Independent Artist';
    const artwork = (item.artwork ?? {}) as Record<string, unknown>;
    const imageUrl =
      sanitizeJamendoHttpUrl(artwork['480x480']) ||
      sanitizeJamendoHttpUrl(artwork['150x150']) ||
      sanitizeJamendoHttpUrl(artwork['1000x1000']);

    const genre = String(item.genre ?? '').trim();
    const mood = String(item.mood ?? '').trim();
    const genres = [genre, mood].filter(Boolean).slice(0, 3);
    const durationSec = Math.max(0, Math.floor(Number(item.duration ?? 0) || 0));
    const releasedate = String(item.release_date ?? item.created_at ?? '').trim().slice(0, 10);
    const streamPath = `/api/audius/stream/${encodeURIComponent(rawId)}`;
    const downloadAllowed = item.is_downloadable === true;
    const downloadPath = downloadAllowed ? `${streamPath}?download=1` : streamPath;

    if (audiusTrackCache.size > 1000) {
      const firstKey = audiusTrackCache.keys().next().value;
      if (firstKey) audiusTrackCache.delete(firstKey);
    }
    audiusTrackCache.set(rawId, {
      artistName,
      title,
      downloadAllowed,
    });

    return {
      id: `audius:${rawId}`,
      source: 'audius',
      sourceTrackId: rawId,
      title,
      artistId: String(item.user_id ?? '').trim(),
      artistName,
      albumName: genre ? `Audius · ${genre}` : 'Audius Stream',
      albumId: '',
      durationSec,
      releasedate,
      imageUrl,
      // Always stream directly inside ANIBEATS (no redirect to audius.co)
      audioUrl: streamPath,
      downloadUrl: downloadPath,
      downloadAllowed,
      shareUrl: '',
      licenseUrl: '',
      licenseLabel: 'Audius Stream',
      artistCredit: `Music by ${artistName} · via Audius`,
      genres,
      speed: undefined,
      vocalInstrumental: undefined,
    };
  };

  const fetchAudiusCatalogTracks = async ({
    q,
    rawTag,
    order,
    limit,
    offset,
  }: FreeLibraryQueryParams): Promise<{
    tracks: MappedFreeLibraryTrack[];
    hasMore: boolean;
    ok: boolean;
  }> => {
    const tagToAudius: Record<string, { genre?: string; keyword: string }> = {
      hiphop: { genre: 'Hip-Hop/Rap', keyword: 'hip hop' },
      rnb: { genre: 'R&B/Soul', keyword: 'rnb' },
      soul: { genre: 'R&B/Soul', keyword: 'soul' },
      chillout: { keyword: 'lofi chill' },
      study: { keyword: 'study instrumental beats' },
      electronic: { genre: 'Electronic', keyword: 'electronic' },
      jazz: { genre: 'Jazz', keyword: 'jazz' },
      classical: { keyword: 'piano classical' },
      world: { genre: 'World', keyword: 'afro world' },
      rock: { genre: 'Rock', keyword: 'rock' },
      pop: { genre: 'Pop', keyword: 'pop' },
    };

    const mappedTag = rawTag && rawTag !== 'all' ? tagToAudius[rawTag] : undefined;
    let combinedRaw: Array<Record<string, unknown>> = [];
    let ok = false;

    if (q) {
      const fetchSize = Math.min(45, Math.max(limit + offset, 20));
      const p = new URLSearchParams({
        query: q,
        app_name: AUDIUS_APP_NAME,
        limit: String(fetchSize),
      });
      const res = await safeFetchAudiusJson(`/v1/tracks/search?${p.toString()}`);
      ok = res.ok;
      combinedRaw = res.results;
    } else {
      const timeWindow =
        order === 'popularity_total'
          ? 'allTime'
          : order === 'releasedate_desc'
            ? 'month'
            : 'week';

      const trendingParams = new URLSearchParams({
        app_name: AUDIUS_APP_NAME,
        time: timeWindow,
        limit: String(Math.min(40, Math.max(limit + offset, 20))),
      });
      if (mappedTag?.genre) {
        trendingParams.set('genre', mappedTag.genre);
      }

      const [trendingBatch, keywordBatch] = await Promise.all([
        safeFetchAudiusJson(`/v1/tracks/trending?${trendingParams.toString()}`),
        mappedTag && !mappedTag.genre
          ? safeFetchAudiusJson(
              `/v1/tracks/search?${new URLSearchParams({
                query: mappedTag.keyword,
                app_name: AUDIUS_APP_NAME,
                limit: '25',
              }).toString()}`
            )
          : Promise.resolve({ results: [] as Array<Record<string, unknown>>, ok: false }),
      ]);

      ok = trendingBatch.ok || keywordBatch.ok;
      combinedRaw =
        keywordBatch.results.length > 0
          ? [...keywordBatch.results, ...trendingBatch.results]
          : trendingBatch.results;
    }

    const seen = new Set<string>();
    let mapped: MappedFreeLibraryTrack[] = [];
    for (const raw of combinedRaw) {
      const track = mapAudiusTrackItem(raw);
      if (!track || seen.has(track.id)) continue;
      seen.add(track.id);
      mapped.push(track);
    }

    if (order === 'releasedate_desc') {
      mapped = [...mapped].sort((a, b) => b.releasedate.localeCompare(a.releasedate));
    }

    const paged = mapped.slice(offset, offset + limit);
    return {
      tracks: paged,
      hasMore: mapped.length > offset + limit,
      ok,
    };
  };

  const scoreFreeLibraryQueryMatch = (track: MappedFreeLibraryTrack, query: string): number => {
    const qLower = query.trim().toLowerCase();
    if (!qLower) return 0;
    const title = track.title.toLowerCase();
    const artist = track.artistName.toLowerCase();
    const genresText = track.genres.join(' ').toLowerCase();

    if (title === qLower || artist === qLower) return 120;
    if (title.startsWith(qLower) || artist.startsWith(qLower)) return 90;
    if (title.includes(qLower) || artist.includes(qLower)) return 70;

    const tokens = qLower.split(/\s+/).filter((t) => t.length >= 2);
    if (tokens.length > 0) {
      const hay = `${title} ${artist} ${genresText}`;
      const matched = tokens.filter((t) => hay.includes(t)).length;
      if (matched === tokens.length) return 55;
      if (matched > 0) return 20 + matched * 8;
    }
    return 5;
  };

  const mergeMultiSourceTracks = (
    jamendoTracks: MappedFreeLibraryTrack[],
    audiusTracks: MappedFreeLibraryTrack[],
    q: string,
    limit: number
  ): MappedFreeLibraryTrack[] => {
    const catalogs = [jamendoTracks, audiusTracks].filter((c) => c.length > 0);
    if (catalogs.length === 0) return [];
    if (catalogs.length === 1) return catalogs[0].slice(0, limit);

    const interleaved: MappedFreeLibraryTrack[] = [];
    const seen = new Set<string>();
    const pushUnique = (t: MappedFreeLibraryTrack) => {
      if (!seen.has(t.id)) {
        seen.add(t.id);
        interleaved.push(t);
      }
    };

    const rankedCatalogs = q
      ? catalogs
          .map((cat) => {
            const scored = [...cat]
              .map((t, idx) => ({ t, score: scoreFreeLibraryQueryMatch(t, q), idx }))
              .sort((a, b) => b.score - a.score || a.idx - b.idx);
            return {
              tracks: scored.map((s) => s.t),
              bestScore: scored[0]?.score ?? 0,
            };
          })
          .sort((a, b) => b.bestScore - a.bestScore)
          .map((entry) => entry.tracks)
      : catalogs;

    const maxLen = Math.max(...rankedCatalogs.map((c) => c.length));
    for (let i = 0; i < maxLen && interleaved.length < limit; i++) {
      for (const list of rankedCatalogs) {
        if (list[i]) pushUnique(list[i]);
        if (interleaved.length >= limit) break;
      }
    }
    return interleaved.slice(0, limit);
  };

  app.get('/api/free-library/tracks', async (req: Request, res: Response) => {
    const q = String(req.query.q ?? '').trim().slice(0, 100);
    const rawTag = String(req.query.tag ?? '')
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9_-]/g, '')
      .slice(0, 40);
    const rawOrder = String(req.query.order ?? 'popularity_week').trim();
    const order = ALLOWED_JAMENDO_ORDERS.has(rawOrder) ? rawOrder : 'popularity_week';
    const limitNum = Number(req.query.limit ?? 18);
    const limit = Number.isFinite(limitNum) ? Math.min(45, Math.max(1, Math.floor(limitNum))) : 18;
    const offsetNum = Number(req.query.offset ?? 0);
    const offset = Number.isFinite(offsetNum) ? Math.min(1000, Math.max(0, Math.floor(offsetNum))) : 0;

    const perSourceOffset = Math.floor(offset / 2);
    const perSourceLimit = Math.min(25, Math.max(7, Math.ceil(limit * 0.65)));

    try {
      const [jamendoSettled, audiusSettled] = await Promise.allSettled([
        fetchJamendoCatalogTracks({
          q,
          rawTag,
          order,
          limit: perSourceLimit,
          offset: perSourceOffset,
        }),
        fetchAudiusCatalogTracks({
          q,
          rawTag,
          order,
          limit: perSourceLimit,
          offset: perSourceOffset,
        }),
      ]);

      const jamendoRes =
        jamendoSettled.status === 'fulfilled'
          ? jamendoSettled.value
          : { tracks: [], hasMore: false, ok: false };
      const audiusRes =
        audiusSettled.status === 'fulfilled'
          ? audiusSettled.value
          : { tracks: [], hasMore: false, ok: false };

      if (
        !jamendoRes.ok &&
        !audiusRes.ok &&
        jamendoRes.tracks.length === 0 &&
        audiusRes.tracks.length === 0
      ) {
        res.status(502).json({ error: 'Unable to reach Jamendo or Audius catalogs.' });
        return;
      }

      const merged = mergeMultiSourceTracks(
        jamendoRes.tracks,
        audiusRes.tracks,
        q,
        limit
      );
      const jamendoCount = merged.filter((t) => t.source === 'jamendo').length;
      const audiusCount = merged.filter((t) => t.source === 'audius').length;

      res.json({
        tracks: merged,
        totalReturned: merged.length,
        hasMore: (jamendoRes.hasMore || audiusRes.hasMore) && merged.length > 0,
        offset,
        limit,
        sources: {
          jamendoCount,
          audiusCount,
        },
      });
    } catch {
      res.status(502).json({ error: 'Failed to search Free Library catalogs.' });
    }
  });

  app.get('/api/audius/stream/:trackId', async (req: Request, res: Response) => {
    const rawId = String(req.params.trackId ?? '').trim().replace(/^audius:/, '');
    if (!AUDIUS_ID_REGEX.test(rawId)) {
      res.status(400).json({ error: 'Invalid Audius track ID.' });
      return;
    }

    const isDownload = req.query.download === '1';
    const rangeHeader =
      typeof req.headers.range === 'string' && /^bytes=\d*-\d*$/.test(req.headers.range.trim())
        ? req.headers.range.trim()
        : undefined;

    const hosts = await getAudiusDiscoveryHosts();

    for (const host of hosts.slice(0, 3)) {
      try {
        const upstream = await fetch(
          `${host}/v1/tracks/${encodeURIComponent(rawId)}/stream?app_name=${AUDIUS_APP_NAME}`,
          {
            headers: rangeHeader ? { Range: rangeHeader } : undefined,
            redirect: 'follow',
            signal: AbortSignal.timeout(15000),
          }
        );

        if (!upstream.ok || !upstream.body) continue;
        if (upstream.url && !isSafePublicHttpsHost(upstream.url)) continue;

        const upstreamCt = (upstream.headers.get('content-type') || 'audio/mpeg').toLowerCase();
        if (upstreamCt.includes('text/html') || upstreamCt.includes('application/json')) {
          continue;
        }

        const safeContentType =
          upstreamCt.startsWith('audio/') || upstreamCt === 'application/octet-stream'
            ? upstreamCt.split(';')[0]
            : 'audio/mpeg';

        res.status(upstream.status === 206 ? 206 : 200);
        res.setHeader('Content-Type', safeContentType);
        res.setHeader('Accept-Ranges', 'bytes');
        res.setHeader('X-Content-Type-Options', 'nosniff');

        const contentLength = upstream.headers.get('content-length');
        if (contentLength && /^\d+$/.test(contentLength)) {
          res.setHeader('Content-Length', contentLength);
        }

        const contentRange = upstream.headers.get('content-range');
        if (contentRange && /^bytes\s+\d+-\d+\/(\d+|\*)$/.test(contentRange)) {
          res.setHeader('Content-Range', contentRange);
        }

        if (isDownload) {
          const cached = audiusTrackCache.get(rawId);
          const safeArtist = String(cached?.artistName ?? 'Audius Artist')
            .replace(/[^a-zA-Z0-9 _.-]/g, '')
            .trim()
            .slice(0, 60);
          const safeTitle = String(cached?.title ?? `track-${rawId}`)
            .replace(/[^a-zA-Z0-9 _.-]/g, '')
            .trim()
            .slice(0, 80);
          res.setHeader(
            'Content-Disposition',
            `attachment; filename="${safeArtist || 'Audius Artist'} - ${safeTitle || rawId}.mp3"`
          );
          res.setHeader('Cache-Control', 'no-store');
        } else {
          res.setHeader('Cache-Control', 'public, max-age=300');
        }

        const nodeStream = Readable.fromWeb(upstream.body as unknown as NodeWebReadableStream);
        res.on('close', () => {
          if (!nodeStream.destroyed) {
            nodeStream.destroy();
          }
        });
        nodeStream.on('error', () => {
          if (!res.headersSent) {
            res.status(502).end();
          } else {
            res.end();
          }
        });
        nodeStream.pipe(res);
        return;
      } catch {
        // try next Audius discovery host
      }
    }

    if (!res.headersSent) {
      res.status(404).json({ error: 'Audius audio stream unavailable for this track.' });
    }
  });

  app.get('/api/jamendo/tracks', async (req: Request, res: Response) => {
    const q = String(req.query.q ?? '').trim().slice(0, 100);
    const rawTag = String(req.query.tag ?? '')
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9_-]/g, '')
      .slice(0, 40);
    const rawOrder = String(req.query.order ?? 'popularity_week').trim();
    const order = ALLOWED_JAMENDO_ORDERS.has(rawOrder) ? rawOrder : 'popularity_week';
    const limitNum = Number(req.query.limit ?? 24);
    const limit = Number.isFinite(limitNum) ? Math.min(50, Math.max(1, Math.floor(limitNum))) : 24;
    const offsetNum = Number(req.query.offset ?? 0);
    const offset = Number.isFinite(offsetNum) ? Math.min(1000, Math.max(0, Math.floor(offsetNum))) : 0;

    try {
      const result = await fetchJamendoCatalogTracks({ q, rawTag, order, limit, offset });
      if (!result.ok && result.tracks.length === 0) {
        res
          .status(result.error?.includes('not configured') ? 503 : 502)
          .json({ error: result.error || 'Failed to reach Jamendo API.' });
        return;
      }
      res.json({
        tracks: result.tracks,
        totalReturned: result.tracks.length,
        hasMore: result.hasMore,
        offset,
        limit,
      });
    } catch {
      res.status(502).json({ error: 'Failed to fetch tracks from Jamendo.' });
    }
  });

  app.get('/api/jamendo/download/:trackId', async (req: Request, res: Response) => {
    const clientId = process.env.JAMENDO_CLIENT_ID?.trim();
    if (!clientId) {
      res.status(503).json({ error: 'Jamendo API key is not configured on the server.' });
      return;
    }

    const trackId = String(req.params.trackId ?? '').trim();
    if (!/^\d{1,12}$/.test(trackId)) {
      res.status(400).json({ error: 'Invalid Jamendo track ID.' });
      return;
    }

    try {
      let cached = jamendoTrackCache.get(trackId);

      if (!cached) {
        const lookupParams = new URLSearchParams({
          client_id: clientId,
          format: 'json',
          'id[]': trackId,
        });
        const metaRes = await fetch(`https://api.jamendo.com/v3.0/tracks/?${lookupParams.toString()}`);
        if (metaRes.ok) {
          const metaJson = (await metaRes.json()) as {
            results?: Array<{
              name?: string;
              artist_name?: string;
              audiodownload?: string;
              audio?: string;
              audiodownload_allowed?: boolean;
            }>;
          };
          const item = metaJson.results?.[0];
          if (item) {
            cached = {
              artistName: String(item.artist_name ?? 'Artist').trim(),
              title: String(item.name ?? `track-${trackId}`).trim(),
              downloadUrl:
                sanitizeJamendoHttpUrl(item.audiodownload) || sanitizeJamendoHttpUrl(item.audio),
              audioUrl: sanitizeJamendoHttpUrl(item.audio),
              downloadAllowed: item.audiodownload_allowed !== false,
            };
          }
        }
      }

      if (cached && !cached.downloadAllowed) {
        res.status(403).json({ error: 'MP3 download is restricted by the artist license.' });
        return;
      }

      const directFallbackUrl = `https://prod-1.storage.jamendo.com/download/track/${encodeURIComponent(trackId)}/mp32/`;
      const candidateUrls = Array.from(
        new Set(
          [cached?.downloadUrl, directFallbackUrl, cached?.audioUrl].filter(
            (u): u is string => Boolean(u && isAllowedJamendoMediaHost(u))
          )
        )
      );

      if (candidateUrls.length === 0) {
        res.status(400).json({ error: 'Download URL unavailable for this track.' });
        return;
      }

      const looksLikeMp3 = (buf: Buffer): boolean => {
        if (buf.length < 1024) return false;
        const head = buf.subarray(0, Math.min(buf.length, 256)).toString('utf-8').trimStart().toLowerCase();
        if (
          head.startsWith('<!doctype') ||
          head.startsWith('<html') ||
          head.startsWith('<head') ||
          head.startsWith('<script')
        ) {
          return false;
        }
        if (buf[0] === 0x49 && buf[1] === 0x44 && buf[2] === 0x33) return true;
        const limit = Math.min(buf.length - 1, 4096);
        for (let i = 0; i < limit; i++) {
          if (buf[i] === 0xff && (buf[i + 1] & 0xe0) === 0xe0 && (buf[i + 1] & 0x06) !== 0) {
            return true;
          }
        }
        return false;
      };

      let mp3Buffer: Buffer | null = null;
      for (const candidateUrl of candidateUrls) {
        try {
          const mediaRes = await fetch(candidateUrl, { redirect: 'follow' });
          if (!mediaRes.ok) continue;
          const buf = Buffer.from(await mediaRes.arrayBuffer());
          if (looksLikeMp3(buf)) {
            mp3Buffer = buf;
            break;
          }
        } catch {
          // try next candidate URL
        }
      }

      if (!mp3Buffer) {
        res.status(404).json({ error: 'Valid MP3 download not found on Jamendo storage.' });
        return;
      }

      const safeArtist = String(cached?.artistName ?? 'Jamendo Artist')
        .replace(/[^a-zA-Z0-9 _.-]/g, '')
        .trim()
        .slice(0, 60);
      const safeTitle = String(cached?.title ?? `track-${trackId}`)
        .replace(/[^a-zA-Z0-9 _.-]/g, '')
        .trim()
        .slice(0, 80);
      const fileName = `${safeArtist || 'Jamendo Artist'} - ${safeTitle || trackId}.mp3`;

      res.setHeader('Content-Type', 'audio/mpeg');
      res.setHeader('Content-Disposition', `attachment; filename="${fileName}"`);
      res.setHeader('Content-Length', String(mp3Buffer.length));
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Cache-Control', 'no-store');
      res.send(mp3Buffer);
    } catch {
      if (!res.headersSent) {
        res.status(502).json({ error: 'Error downloading MP3 from Jamendo.' });
      }
    }
  });

  // ── BEATS REWARDS, USER RANKS & DAILY LEADERBOARD ──
  const BEATS_ACTIVITY_COOLDOWN_MS = 15_000;

  const toPublicBeatsProfile = (prof: ServerBeatsUserProfile): BeatsUserRewardProfile => {
    const rank = getBeatsRankInfo(prof.points);
    return {
      username: prof.username,
      normalizedUsername: prof.normalizedUsername,
      points: Math.max(0, Math.floor(prof.points)),
      listensCount: Math.max(0, Math.floor(prof.listensCount)),
      videosCount: Math.max(0, Math.floor(prof.videosCount)),
      popsCount: Math.max(0, Math.floor(prof.popsCount)),
      approvedUploadsCount: Math.max(0, Math.floor(prof.approvedUploadsCount)),
      rank,
      certificateIssuedAt: prof.certificateIssuedAt ?? null,
      certificateSerial: prof.certificateSerial ?? null,
      createdAt: prof.createdAt,
      updatedAt: prof.updatedAt,
    };
  };

  const ensureServerBeatsProfile = (
    beatsRewards: BeatsRewardsStatePayload,
    rawUsername: unknown
  ): { nextRewards: BeatsRewardsStatePayload; profile: ServerBeatsUserProfile } => {
    const cleanName = sanitizeBeatsUsername(rawUsername, 'Baboucarr');
    const normKey = normalizeBeatsUsernameKey(cleanName);
    const existing = beatsRewards.profiles?.[normKey];
    const nowIso = new Date().toISOString();

    if (existing) {
      if (existing.username !== cleanName) {
        const updated: ServerBeatsUserProfile = {
          ...existing,
          username: cleanName,
        };
        return {
          nextRewards: {
            ...beatsRewards,
            profiles: { ...beatsRewards.profiles, [normKey]: updated },
          },
          profile: updated,
        };
      }
      return { nextRewards: beatsRewards, profile: existing };
    }

    const created: ServerBeatsUserProfile = {
      username: cleanName,
      normalizedUsername: normKey,
      points: 0,
      listensCount: 0,
      videosCount: 0,
      popsCount: 0,
      approvedUploadsCount: 0,
      certificateIssuedAt: null,
      certificateSerial: null,
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    return {
      nextRewards: {
        ...beatsRewards,
        profiles: { ...(beatsRewards.profiles ?? {}), [normKey]: created },
      },
      profile: created,
    };
  };

  const sortBeatsProfilesForLeaderboard = (profilesMap: Record<string, ServerBeatsUserProfile>) =>
    Object.values(profilesMap ?? {}).sort((a, b) => {
      if (b.points !== a.points) return b.points - a.points;
      if (b.approvedUploadsCount !== a.approvedUploadsCount) {
        return b.approvedUploadsCount - a.approvedUploadsCount;
      }
      if (b.popsCount !== a.popsCount) return b.popsCount - a.popsCount;
      if (b.listensCount !== a.listensCount) return b.listensCount - a.listensCount;
      return a.createdAt.localeCompare(b.createdAt);
    });

  const buildTop10LeaderboardEntries = (
    profilesMap: Record<string, ServerBeatsUserProfile>,
    previousRanks: Record<string, number>
  ): BeatsLeaderboardEntry[] => {
    const sorted = sortBeatsProfilesForLeaderboard(profilesMap).slice(0, 10);
    return sorted.map((prof, idx) => {
      const position = idx + 1;
      const rankInfo = getBeatsRankInfo(prof.points);
      const prevPos = previousRanks?.[prof.normalizedUsername];
      const isNewToday = typeof prevPos !== 'number';
      const dailyDelta = typeof prevPos === 'number' ? prevPos - position : null;
      return {
        position,
        username: prof.username,
        points: Math.max(0, Math.floor(prof.points)),
        uploadsCount: Math.max(0, Math.floor(prof.approvedUploadsCount)),
        listensCount: Math.max(0, Math.floor(prof.listensCount)),
        videosCount: Math.max(0, Math.floor(prof.videosCount)),
        popsCount: Math.max(0, Math.floor(prof.popsCount)),
        rankTier: rankInfo.tier,
        rankTitle: rankInfo.title,
        rankBadge: rankInfo.badge,
        isGoldName: rankInfo.isGoldName,
        popsShowHigher: rankInfo.popsShowHigher,
        hasCertificate: rankInfo.hasCertificate,
        dailyDelta,
        isNewToday,
        updatedAt: prof.updatedAt,
      };
    });
  };

  const ensureDailyBeatsLeaderboardFresh = (
    beatsRewards: BeatsRewardsStatePayload
  ): { rewards: BeatsRewardsStatePayload; changed: boolean } => {
    const todayKey = formatUtcDayKey();
    const currentSnap = beatsRewards.dailyLeaderboard;
    const nowIso = new Date().toISOString();

    if (!currentSnap || currentSnap.dateKey !== todayKey) {
      const prevRanks: Record<string, number> = {};
      for (const entry of currentSnap?.entries ?? []) {
        prevRanks[normalizeBeatsUsernameKey(entry.username)] = entry.position;
      }
      const nextEntries = buildTop10LeaderboardEntries(beatsRewards.profiles, prevRanks);
      return {
        changed: true,
        rewards: {
          ...beatsRewards,
          dailyLeaderboard: {
            dateKey: todayKey,
            updatedAt: nowIso,
            previousRanks: prevRanks,
            entries: nextEntries,
          },
        },
      };
    }

    if (currentSnap.entries.length === 0 && Object.keys(beatsRewards.profiles).length > 0) {
      const nextEntries = buildTop10LeaderboardEntries(
        beatsRewards.profiles,
        currentSnap.previousRanks ?? {}
      );
      return {
        changed: true,
        rewards: {
          ...beatsRewards,
          dailyLeaderboard: {
            ...currentSnap,
            updatedAt: nowIso,
            entries: nextEntries,
          },
        },
      };
    }

    return { rewards: beatsRewards, changed: false };
  };

  const awardBeatsPointsToRewardsState = (
    rawBeatsRewards: BeatsRewardsStatePayload,
    rawUsername: unknown,
    activityType: BeatsActivityType
  ): { nextRewards: BeatsRewardsStatePayload; profile: ServerBeatsUserProfile; pointsDelta: number } => {
    const { nextRewards: syncedRewards, profile: currentProfile } = ensureServerBeatsProfile(
      rawBeatsRewards,
      rawUsername
    );
    const pointsDelta = BEATS_POINT_VALUES[activityType];
    const nextPoints = Math.max(0, Math.floor(currentProfile.points)) + pointsDelta;
    const nowIso = new Date().toISOString();

    const becameLegend = nextPoints >= 500 && !currentProfile.certificateSerial;
    const certificateSerial = becameLegend
      ? `ANB-${currentProfile.normalizedUsername
          .replace(/[^a-z0-9]/g, '')
          .slice(0, 6)
          .toUpperCase() || 'USER'}-${crypto.createHash('sha1').update(`${currentProfile.normalizedUsername}:${nowIso}`).digest('hex').slice(0, 6).toUpperCase()}`
      : currentProfile.certificateSerial;

    const updatedProfile: ServerBeatsUserProfile = {
      ...currentProfile,
      points: nextPoints,
      listensCount: currentProfile.listensCount + (activityType === 'listen' ? 1 : 0),
      videosCount: currentProfile.videosCount + (activityType === 'video' ? 1 : 0),
      popsCount: currentProfile.popsCount + (activityType === 'pop' ? 1 : 0),
      approvedUploadsCount:
        currentProfile.approvedUploadsCount + (activityType === 'approved_upload' ? 1 : 0),
      certificateIssuedAt: becameLegend ? nowIso : currentProfile.certificateIssuedAt,
      certificateSerial,
      updatedAt: nowIso,
    };

    const withProfile: BeatsRewardsStatePayload = {
      ...syncedRewards,
      profiles: {
        ...syncedRewards.profiles,
        [updatedProfile.normalizedUsername]: updatedProfile,
      },
    };

    const { rewards: finalRewards } = ensureDailyBeatsLeaderboardFresh(withProfile);
    return { nextRewards: finalRewards, profile: updatedProfile, pointsDelta };
  };

  const enrichAndSortPopEvents = <T extends { username: string; poppedAt: string }>(
    events: T[],
    beatsRewards?: BeatsRewardsStatePayload
  ) => {
    const profiles = beatsRewards?.profiles ?? {};
    return [...events]
      .map((ev) => {
        const key = normalizeBeatsUsernameKey(ev.username);
        const prof = profiles[key];
        const rankInfo = getBeatsRankInfo(prof?.points ?? 0);
        return {
          ...ev,
          rankTier: rankInfo.tier,
          rankTitle: rankInfo.title,
          rankBadge: rankInfo.badge,
          isGoldName: rankInfo.isGoldName,
          isBoostedInPopping: rankInfo.popsShowHigher,
        };
      })
      .sort((a, b) => {
        const priorityDiff = getPoppingTierPriority(b.rankTier) - getPoppingTierPriority(a.rankTier);
        if (priorityDiff !== 0) return priorityDiff;
        return b.poppedAt.localeCompare(a.poppedAt);
      });
  };

  const buildLeaderboardPayload = (
    beatsRewards: BeatsRewardsStatePayload,
    requestedUsername?: string
  ): BeatsLeaderboardResponse => {
    const prevRanks = beatsRewards.dailyLeaderboard?.previousRanks ?? {};
    const liveTop10 = buildTop10LeaderboardEntries(beatsRewards.profiles, prevRanks);
    const dailyTop10Raw = beatsRewards.dailyLeaderboard?.entries ?? [];
    const dailyTop10 = dailyTop10Raw.length > 0 ? dailyTop10Raw : liveTop10;

    let currentUserProfile: BeatsUserRewardProfile | null = null;
    if (requestedUsername && requestedUsername.trim()) {
      const key = normalizeBeatsUsernameKey(requestedUsername);
      const found = beatsRewards.profiles?.[key];
      if (found) {
        currentUserProfile = toPublicBeatsProfile(found);
      } else {
        const clean = sanitizeBeatsUsername(requestedUsername, 'Baboucarr');
        const now = new Date().toISOString();
        currentUserProfile = {
          username: clean,
          normalizedUsername: key,
          points: 0,
          listensCount: 0,
          videosCount: 0,
          popsCount: 0,
          approvedUploadsCount: 0,
          rank: getBeatsRankInfo(0),
          certificateIssuedAt: null,
          certificateSerial: null,
          createdAt: now,
          updatedAt: now,
        };
      }
    }

    return {
      dateKey: beatsRewards.dailyLeaderboard?.dateKey || formatUtcDayKey(),
      dailyUpdatedAt: beatsRewards.dailyLeaderboard?.updatedAt || new Date().toISOString(),
      nextDailyUpdateAt: getNextUtcMidnightIso(),
      totalTrackedUsers: Object.keys(beatsRewards.profiles ?? {}).length,
      liveTop10,
      dailyTop10,
      currentUserProfile,
    };
  };

  const inferFreeLibrarySource = (
    trackId: string,
    explicitSource?: unknown
  ): 'jamendo' | 'audius' => {
    if (explicitSource === 'audius' || trackId.startsWith('audius:')) return 'audius';
    return 'jamendo';
  };

  const buildFreeLibraryPopSummary = (
    pops: FreeLibraryPopsStatePayload,
    beatsRewards?: BeatsRewardsStatePayload
  ) => {
    const isSupportedFreeLibraryRecord = (record?: { source?: unknown } | null) =>
      Boolean(record) &&
      (record?.source === undefined || record?.source === 'jamendo' || record?.source === 'audius');

    const rawEvents = (Array.isArray(pops?.events) ? pops.events : [])
      .filter((ev) => isSupportedFreeLibraryRecord(ev))
      .map((ev) => ({
        ...ev,
        source: inferFreeLibrarySource(ev.trackId, ev.source),
      }));
    const events = enrichAndSortPopEvents(rawEvents, beatsRewards);
    const statsMap = pops?.trackStats && typeof pops.trackStats === 'object' ? pops.trackStats : {};
    const counts: Record<string, number> = {};
    const allStats = Object.values(statsMap)
      .filter((entry) => isSupportedFreeLibraryRecord(entry))
      .map((entry) => ({
        ...entry,
        source: inferFreeLibrarySource(entry.trackId, entry.source),
      }));
    for (const entry of allStats) {
      if (entry?.trackId && Number.isFinite(entry.popCount)) {
        counts[entry.trackId] = Math.max(0, Math.floor(entry.popCount));
      }
    }
    const top10 = [...allStats]
      .filter((entry) => entry && entry.popCount > 0)
      .sort((a, b) => {
        if (b.popCount !== a.popCount) return b.popCount - a.popCount;
        return b.lastPoppedAt.localeCompare(a.lastPoppedAt);
      })
      .slice(0, 10);

    return { events, counts, top10 };
  };

  app.get('/api/jamendo/pops', async (_req: Request, res: Response) => {
    const state = await ensureStateLoaded();
    res.json(buildFreeLibraryPopSummary(state.freeLibraryPops, state.beatsRewards));
  });

  app.post('/api/jamendo/pop', async (req: Request, res: Response) => {
    const rawTrack = (req.body?.track ?? {}) as Record<string, unknown>;
    const submittedId = String(rawTrack.id ?? '').trim();
    const isAudius = rawTrack.source === 'audius' || submittedId.startsWith('audius:');

    let trackId = '';
    let source: 'jamendo' | 'audius' = 'jamendo';
    let audioUrl = '';

    if (isAudius) {
      const rawAudiusId = submittedId.replace(/^audius:/, '');
      if (!AUDIUS_ID_REGEX.test(rawAudiusId)) {
        res.status(400).json({ error: 'Valid Audius track ID is required to POP.' });
        return;
      }
      source = 'audius';
      trackId = `audius:${rawAudiusId}`;
      const expectedPath = `/api/audius/stream/${rawAudiusId}`;
      const encodedExpectedPath = `/api/audius/stream/${encodeURIComponent(rawAudiusId)}`;
      const rawAudioUrl = String(rawTrack.audioUrl ?? '').trim();
      if (rawAudioUrl !== expectedPath && rawAudioUrl !== encodedExpectedPath) {
        res.status(400).json({ error: 'Valid in-app Audius stream path is required.' });
        return;
      }
      audioUrl = encodedExpectedPath;
    } else {
      if (!/^\d{1,12}$/.test(submittedId)) {
        res.status(400).json({ error: 'Valid track ID is required to POP.' });
        return;
      }
      trackId = submittedId;
      audioUrl = sanitizeJamendoHttpUrl(rawTrack.audioUrl);
      if (!audioUrl || !isAllowedJamendoMediaHost(audioUrl)) {
        res.status(400).json({ error: 'Valid Jamendo audio stream URL is required.' });
        return;
      }
    }

    const cleanText = (val: unknown, fallback: string, maxLen: number) =>
      String(val ?? '')
        .replace(/[\u0000-\u001F\u007F]/g, ' ')
        .trim()
        .slice(0, maxLen) || fallback;

    const username = sanitizeBeatsUsername(req.body?.username, 'Baboucarr');
    const title = cleanText(rawTrack.title, 'Untitled Track', 140);
    const artistName = cleanText(rawTrack.artistName, 'Independent Artist', 100);
    const albumName = cleanText(
      rawTrack.albumName,
      source === 'audius' ? 'Audius Stream' : 'Single',
      120
    );
    const licenseLabel = cleanText(
      rawTrack.licenseLabel,
      source === 'audius' ? 'Audius Stream' : 'Creative Commons',
      60
    );
    const artistCredit = cleanText(
      rawTrack.artistCredit,
      source === 'audius'
        ? `Music by ${artistName} · via Audius`
        : `Music by ${artistName} · ${licenseLabel} via Jamendo`,
      180
    );
    const imageUrl = sanitizeJamendoHttpUrl(rawTrack.imageUrl);
    // Strict rule: Audius stays strictly inside ANIBEATS (zero external website links)
    const shareUrl =
      source === 'jamendo'
        ? sanitizeJamendoHttpUrl(rawTrack.shareUrl) ||
          `https://www.jamendo.com/track/${trackId}`
        : '';
    const licenseUrl =
      source === 'jamendo' ? sanitizeJamendoHttpUrl(rawTrack.licenseUrl) : '';
    const durationNum = Number(rawTrack.durationSec ?? 0);
    const durationSec = Number.isFinite(durationNum)
      ? Math.max(0, Math.min(36000, Math.floor(durationNum)))
      : 0;
    const downloadAllowed =
      source === 'audius'
        ? rawTrack.downloadAllowed === true
        : rawTrack.downloadAllowed !== false;
    const poppedAt = new Date().toISOString();

    const event: FreeLibraryPopEventPayload = {
      id: `pop-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      trackId,
      source,
      title,
      artistName,
      albumName,
      imageUrl,
      audioUrl,
      downloadAllowed,
      shareUrl,
      licenseUrl,
      licenseLabel,
      artistCredit,
      durationSec,
      username,
      poppedAt,
    };

    const state = await ensureStateLoaded();
    const currentPops = state.freeLibraryPops ?? { events: [], trackStats: {} };
    const existingStats = currentPops.trackStats?.[trackId];
    const nextPopCount = (existingStats?.popCount ?? 0) + 1;

    const nextStats: FreeLibraryPopTrackStatsPayload = {
      trackId,
      source,
      title,
      artistName,
      albumName,
      imageUrl: imageUrl || existingStats?.imageUrl || '',
      audioUrl,
      downloadAllowed,
      shareUrl,
      licenseUrl: licenseUrl || existingStats?.licenseUrl || '',
      licenseLabel,
      artistCredit,
      durationSec: durationSec || existingStats?.durationSec || 0,
      popCount: nextPopCount,
      lastPoppedAt: poppedAt,
      lastPoppedBy: username,
    };

    const nextFreeLibraryPops: FreeLibraryPopsStatePayload = {
      events: [event, ...(Array.isArray(currentPops.events) ? currentPops.events : [])].slice(
        0,
        120
      ),
      trackStats: {
        ...(currentPops.trackStats ?? {}),
        [trackId]: nextStats,
      },
    };

    const { nextRewards, profile } = awardBeatsPointsToRewardsState(
      state.beatsRewards ?? createDefaultBeatsRewardsState(),
      username,
      'pop'
    );

    await persistState({
      ...state,
      freeLibraryPops: nextFreeLibraryPops,
      beatsRewards: nextRewards,
    });
    const summary = buildFreeLibraryPopSummary(nextFreeLibraryPops, nextRewards);
    res.status(201).json({
      event: summary.events.find((ev) => ev.id === event.id) ?? event,
      userProfile: toPublicBeatsProfile(profile),
      ...summary,
    });
  });

  app.get('/api/beats/leaderboard', async (req: Request, res: Response) => {
    const state = await ensureStateLoaded();
    const rawUser = req.query.username ? sanitizeBeatsUsername(req.query.username, '') : '';
    let workingRewards = state.beatsRewards ?? createDefaultBeatsRewardsState();
    let changed = false;

    if (rawUser) {
      const ensured = ensureServerBeatsProfile(workingRewards, rawUser);
      if (ensured.nextRewards !== workingRewards) {
        workingRewards = ensured.nextRewards;
        changed = true;
      }
    }

    const dailyCheck = ensureDailyBeatsLeaderboardFresh(workingRewards);
    if (dailyCheck.changed) {
      workingRewards = dailyCheck.rewards;
      changed = true;
    }

    if (changed) {
      await persistState({ ...state, beatsRewards: workingRewards });
    }

    res.json(buildLeaderboardPayload(workingRewards, rawUser || undefined));
  });

  app.get('/api/beats/profile/:username', async (req: Request, res: Response) => {
    const cleanName = sanitizeBeatsUsername(req.params.username, 'Baboucarr');
    const state = await ensureStateLoaded();
    const key = normalizeBeatsUsernameKey(cleanName);
    const existing = state.beatsRewards?.profiles?.[key];
    if (existing) {
      res.json(toPublicBeatsProfile(existing));
      return;
    }
    const now = new Date().toISOString();
    res.json({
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
      createdAt: now,
      updatedAt: now,
    } satisfies BeatsUserRewardProfile);
  });

  app.post('/api/beats/profile', async (req: Request, res: Response) => {
    const username = sanitizeBeatsUsername(req.body?.username, 'Baboucarr');
    const state = await ensureStateLoaded();
    const { nextRewards, profile } = ensureServerBeatsProfile(
      state.beatsRewards ?? createDefaultBeatsRewardsState(),
      username
    );
    const { rewards: finalRewards, changed } = ensureDailyBeatsLeaderboardFresh(nextRewards);
    if (nextRewards !== state.beatsRewards || changed) {
      await persistState({ ...state, beatsRewards: finalRewards });
    }
    res.json(toPublicBeatsProfile(profile));
  });

  app.post('/api/beats/rewards/activity', async (req: Request, res: Response) => {
    const rawType = String(req.body?.type ?? '').trim().toLowerCase();
    if (rawType !== 'listen' && rawType !== 'video') {
      res.status(400).json({ error: 'Activity type must be "listen" or "video".' });
      return;
    }
    const activityType: BeatsActivityType = rawType;
    const username = sanitizeBeatsUsername(req.body?.username, 'Baboucarr');
    const targetId = String(req.body?.targetId ?? 'default')
      .replace(/[^a-zA-Z0-9:_-]/g, '')
      .slice(0, 80) || 'default';

    const state = await ensureStateLoaded();
    const baseRewards = state.beatsRewards ?? createDefaultBeatsRewardsState();
    const normKey = normalizeBeatsUsernameKey(username);
    const dedupeKey = `${normKey}:${activityType}:${targetId}`;
    const nowMs = Date.now();
    const lastMs = baseRewards.recentActivityTimestamps?.[dedupeKey] ?? 0;

    if (nowMs - lastMs < BEATS_ACTIVITY_COOLDOWN_MS) {
      const { profile } = ensureServerBeatsProfile(baseRewards, username);
      res.json({
        awarded: false,
        pointsDelta: 0,
        reason: 'cooldown',
        profile: toPublicBeatsProfile(profile),
      });
      return;
    }

    const { nextRewards, profile, pointsDelta } = awardBeatsPointsToRewardsState(
      baseRewards,
      username,
      activityType
    );

    const prunedTimestamps: Record<string, number> = {};
    for (const [k, ts] of Object.entries(nextRewards.recentActivityTimestamps ?? {})) {
      if (nowMs - ts < 10 * 60 * 1000) {
        prunedTimestamps[k] = ts;
      }
    }
    prunedTimestamps[dedupeKey] = nowMs;

    const savedRewards: BeatsRewardsStatePayload = {
      ...nextRewards,
      recentActivityTimestamps: prunedTimestamps,
    };

    await persistState({ ...state, beatsRewards: savedRewards });
    res.json({
      awarded: true,
      pointsDelta,
      profile: toPublicBeatsProfile(profile),
      leaderboard: buildLeaderboardPayload(savedRewards, username),
    });
  });

  // ── ON THE RADAR: ANIBEATS UPLOADS + ADMIN APPROVAL QUEUE + POP RANKING ──
  const SESSION_HMAC_SECRET =
    process.env.ANIBEATS_SESSION_SECRET?.trim() || crypto.randomBytes(32).toString('hex');
  const ADMIN_TOKEN_TTL_MS = 12 * 60 * 60 * 1000;
  const MAX_RADAR_MP3_BYTES = 15 * 1024 * 1024;
  const MAX_RADAR_COVER_BYTES = 4 * 1024 * 1024;

  const getEnvAdminPasscode = (): string | null => {
    const raw = process.env.ANIBEATS_ADMIN_PASSCODE?.trim();
    if (!raw || raw === 'MY_ADMIN_PASSCODE') return null;
    return raw;
  };

  interface StoredAdminAuth {
    salt: string;
    hash: string;
    createdAt: string;
  }

  const readStoredAdminAuth = async (): Promise<StoredAdminAuth | null> => {
    try {
      const raw = await fs.readFile(ADMIN_AUTH_FILE, 'utf-8');
      const parsed = JSON.parse(raw) as Partial<StoredAdminAuth>;
      if (parsed && typeof parsed.salt === 'string' && typeof parsed.hash === 'string') {
        return {
          salt: parsed.salt,
          hash: parsed.hash,
          createdAt: String(parsed.createdAt ?? ''),
        };
      }
    } catch {
      // Not configured yet
    }
    return null;
  };

  const timingSafeSha256Equals = (a: string, b: string): boolean => {
    const digestA = crypto.createHash('sha256').update(a, 'utf-8').digest();
    const digestB = crypto.createHash('sha256').update(b, 'utf-8').digest();
    return crypto.timingSafeEqual(digestA, digestB);
  };

  const verifyScryptPassword = (password: string, stored: StoredAdminAuth): boolean => {
    try {
      const expected = Buffer.from(stored.hash, 'hex');
      const derived = crypto.scryptSync(password, stored.salt, expected.length);
      return expected.length === derived.length && crypto.timingSafeEqual(expected, derived);
    } catch {
      return false;
    }
  };

  const signAdminToken = (): string => {
    const payload = Buffer.from(
      JSON.stringify({ role: 'admin', exp: Date.now() + ADMIN_TOKEN_TTL_MS }),
      'utf-8'
    ).toString('base64url');
    const sig = crypto
      .createHmac('sha256', SESSION_HMAC_SECRET)
      .update(payload)
      .digest('base64url');
    return `${payload}.${sig}`;
  };

  const verifyAdminToken = (req: Request): boolean => {
    const authHeader = String(req.headers.authorization ?? '');
    if (!authHeader.startsWith('Bearer ')) return false;
    const token = authHeader.slice(7).trim();
    const dotIdx = token.indexOf('.');
    if (dotIdx <= 0) return false;
    const payload = token.slice(0, dotIdx);
    const sig = token.slice(dotIdx + 1);
    const expectedSig = crypto
      .createHmac('sha256', SESSION_HMAC_SECRET)
      .update(payload)
      .digest('base64url');

    const sigBuf = Buffer.from(sig, 'utf-8');
    const expectedBuf = Buffer.from(expectedSig, 'utf-8');
    if (sigBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(sigBuf, expectedBuf)) {
      return false;
    }

    try {
      const decoded = JSON.parse(Buffer.from(payload, 'base64url').toString('utf-8')) as {
        role?: string;
        exp?: number;
      };
      return decoded.role === 'admin' && typeof decoded.exp === 'number' && decoded.exp > Date.now();
    } catch {
      return false;
    }
  };

  const requireAdminAuth = (req: Request, res: Response, next: NextFunction) => {
    if (!verifyAdminToken(req)) {
      res.status(401).json({ error: 'Admin authentication required.' });
      return;
    }
    next();
  };

  const resolveUploadPath = (fileName: string): string | null => {
    const safeBase = path.basename(fileName);
    if (!safeBase || safeBase !== fileName || safeBase.includes('..')) return null;
    const resolved = path.resolve(UPLOADS_DIR, safeBase);
    if (!resolved.startsWith(UPLOADS_DIR + path.sep)) return null;
    return resolved;
  };

  const isValidMp3Buffer = (buf: Buffer): boolean => {
    if (buf.length < 256) return false;
    // ID3v2 header
    if (buf[0] === 0x49 && buf[1] === 0x44 && buf[2] === 0x33) {
      return true;
    }
    // MPEG Audio Frame Sync (0xFF followed by 0xE0..0xFF with non-zero layer)
    const scanLimit = Math.min(buf.length - 1, 4096);
    for (let i = 0; i < scanLimit; i++) {
      if (buf[i] === 0xff && (buf[i + 1] & 0xe0) === 0xe0 && (buf[i + 1] & 0x06) !== 0) {
        return true;
      }
    }
    return false;
  };

  const detectImageMimeFromBytes = (buf: Buffer): 'image/jpeg' | 'image/png' | 'image/webp' | null => {
    if (buf.length < 12) return null;
    if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return 'image/jpeg';
    if (buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) return 'image/png';
    if (
      buf.subarray(0, 4).toString('ascii') === 'RIFF' &&
      buf.subarray(8, 12).toString('ascii') === 'WEBP'
    ) {
      return 'image/webp';
    }
    return null;
  };

  const sanitizeRadarCoverUrl = (raw: unknown): string | null => {
    const str = String(raw ?? '').trim();
    if (!str) return null;
    if (
      str.startsWith('/assets/') ||
      str.startsWith('/src/assets/') ||
      str.startsWith('/api/radar-uploads/')
    ) {
      return str.slice(0, 500);
    }
    try {
      const parsed = new URL(str);
      if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
        return parsed.toString().slice(0, 500);
      }
    } catch {
      // invalid URL
    }
    return null;
  };

  const cleanUploadText = (val: unknown, maxLen: number): string =>
    String(val ?? '')
      .replace(/[\u0000-\u001F\u007F]/g, ' ')
      .trim()
      .slice(0, maxLen);

  const toPublicRadarUpload = (record: RadarUploadRecord) => ({
    id: record.id,
    title: record.title,
    artistName: record.artistName,
    submittedByUsername: record.submittedByUsername,
    genre: record.genre,
    durationSec: record.durationSec,
    originalMusicConfirmed: record.originalMusicConfirmed,
    status: record.status,
    coverUrl: record.coverUrl,
    audioUrl: `/api/radar-uploads/${encodeURIComponent(record.id)}/audio`,
    artistCredit: record.artistCredit,
    createdAt: record.createdAt,
    publishedAt: record.publishedAt,
    popCount: Math.max(0, Math.floor(record.popCount || 0)),
    lastPoppedAt: record.lastPoppedAt,
    lastPoppedBy: record.lastPoppedBy,
  });

  const buildPublicRadarSummary = (
    radarState: OnTheRadarUploadsStatePayload,
    beatsRewards?: BeatsRewardsStatePayload
  ) => {
    const publishedRecords = (radarState?.uploads ?? []).filter((u) => u.status === 'published');
    const publishedIds = new Set(publishedRecords.map((u) => u.id));
    const uploads = [...publishedRecords]
      .sort((a, b) =>
        (b.publishedAt || b.createdAt).localeCompare(a.publishedAt || a.createdAt)
      )
      .map(toPublicRadarUpload);

    const counts: Record<string, number> = {};
    for (const u of uploads) {
      counts[u.id] = u.popCount;
    }

    const top10 = [...uploads]
      .filter((u) => u.popCount > 0)
      .sort((a, b) => {
        if (b.popCount !== a.popCount) return b.popCount - a.popCount;
        return (b.lastPoppedAt || b.publishedAt || '').localeCompare(
          a.lastPoppedAt || a.publishedAt || ''
        );
      })
      .slice(0, 10);

    const rawPopEvents = (radarState?.popEvents ?? []).filter((ev) => publishedIds.has(ev.uploadId));
    const popEvents = enrichAndSortPopEvents(rawPopEvents, beatsRewards).slice(0, 80);

    return { uploads, popEvents, top10, counts };
  };

  app.get('/api/admin/auth/status', async (req: Request, res: Response) => {
    const envPass = getEnvAdminPasscode();
    const stored = envPass ? null : await readStoredAdminAuth();
    const mode = envPass ? 'env' : stored ? 'local-hash' : 'unconfigured';
    res.json({
      configured: mode !== 'unconfigured',
      mode,
      authenticated: verifyAdminToken(req),
    });
  });

  app.post('/api/admin/auth/claim', async (req: Request, res: Response) => {
    const envPass = getEnvAdminPasscode();
    const existing = await readStoredAdminAuth();
    if (envPass || existing) {
      res.status(409).json({ error: 'Admin passcode is already configured. Please sign in.' });
      return;
    }
    const password = String(req.body?.password ?? '');
    if (password.length < 6 || password.length > 128) {
      res.status(400).json({ error: 'Admin passcode must be between 6 and 128 characters.' });
      return;
    }
    const salt = crypto.randomBytes(16).toString('hex');
    const hash = crypto.scryptSync(password, salt, 64).toString('hex');
    const payload: StoredAdminAuth = {
      salt,
      hash,
      createdAt: new Date().toISOString(),
    };
    await fs.mkdir(DATA_DIR, { recursive: true });
    await fs.writeFile(ADMIN_AUTH_FILE, JSON.stringify(payload, null, 2), 'utf-8');
    res.status(201).json({ token: signAdminToken(), mode: 'local-hash' });
  });

  app.post('/api/admin/auth/login', async (req: Request, res: Response) => {
    const password = String(req.body?.password ?? '');
    if (!password) {
      res.status(400).json({ error: 'Passcode is required.' });
      return;
    }

    const envPass = getEnvAdminPasscode();
    if (envPass) {
      if (!timingSafeSha256Equals(password, envPass)) {
        res.status(401).json({ error: 'Invalid admin passcode.' });
        return;
      }
      res.json({ token: signAdminToken(), mode: 'env' });
      return;
    }

    const stored = await readStoredAdminAuth();
    if (!stored) {
      res.status(409).json({ error: 'Admin passcode is not set up yet.' });
      return;
    }
    if (!verifyScryptPassword(password, stored)) {
      res.status(401).json({ error: 'Invalid admin passcode.' });
      return;
    }
    res.json({ token: signAdminToken(), mode: 'local-hash' });
  });

  // Public ON THE RADAR Uploads feed (returns ONLY published songs + POP feed & ranking)
  app.get('/api/radar-uploads', async (_req: Request, res: Response) => {
    const state = await ensureStateLoaded();
    res.json(buildPublicRadarSummary(state.onTheRadarUploads, state.beatsRewards));
  });

  // User submission endpoint -> ALWAYS saves as 'pending' in Admin Approval queue (never auto-publishes!)
  app.post(
    '/api/radar-uploads',
    express.raw({
      type: ['audio/mpeg', 'audio/mp3', 'application/octet-stream'],
      limit: '16mb',
    }),
    async (req: Request, res: Response) => {
      let meta: Record<string, unknown> | null = null;
      let audioBuf: Buffer | null = null;

      if (Buffer.isBuffer(req.body)) {
        audioBuf = req.body;
        const headerRaw = req.headers['x-upload-meta'];
        const metaEncoded = Array.isArray(headerRaw) ? headerRaw[0] : headerRaw;
        if (!metaEncoded) {
          res.status(400).json({ error: 'Missing X-Upload-Meta header.' });
          return;
        }
        try {
          const jsonStr = Buffer.from(String(metaEncoded), 'base64').toString('utf-8');
          meta = JSON.parse(jsonStr) as Record<string, unknown>;
        } catch {
          res.status(400).json({ error: 'Invalid upload metadata encoding.' });
          return;
        }
      } else if (req.body && typeof req.body === 'object') {
        meta = req.body as Record<string, unknown>;
        const audioBase64 = String(meta.audioBase64 ?? '').trim();
        if (audioBase64) {
          const stripped = audioBase64.replace(/^data:audio\/[^;]+;base64,/, '');
          audioBuf = Buffer.from(stripped, 'base64');
        }
      }

      if (!meta) {
        res.status(400).json({ error: 'Upload metadata is required.' });
        return;
      }

      const title = cleanUploadText(meta.title, 120);
      const artistName = cleanUploadText(meta.artistName, 80);
      const genre = cleanUploadText(meta.genre, 40);
      const originalMusicConfirmed = meta.originalMusicConfirmed === true;

      if (!title || !artistName || !genre) {
        res.status(400).json({ error: 'Song Title, Artist Name, and Genre are required.' });
        return;
      }
      if (!originalMusicConfirmed) {
        res.status(400).json({
          error: 'You must tick "This is my original music" before submitting.',
        });
        return;
      }
      if (!audioBuf || audioBuf.length === 0) {
        res.status(400).json({ error: 'MP3 file is required.' });
        return;
      }
      if (audioBuf.length > MAX_RADAR_MP3_BYTES) {
        res.status(413).json({ error: 'MP3 file must be 15 MB or smaller.' });
        return;
      }
      if (!isValidMp3Buffer(audioBuf)) {
        res.status(400).json({
          error: 'Invalid MP3 audio file. Please upload a valid .mp3 recording.',
        });
        return;
      }

      const durationNum = Number(meta.durationSec ?? 0);
      const durationSec = Number.isFinite(durationNum)
        ? Math.max(0, Math.min(7200, Math.floor(durationNum)))
        : 0;

      const id = `radar-${crypto.randomUUID().slice(0, 12)}`;
      const audioFileName = `${id}.mp3`;
      const targetPath = resolveUploadPath(audioFileName);
      if (!targetPath) {
        res.status(400).json({ error: 'Invalid upload file path.' });
        return;
      }

      await fs.mkdir(UPLOADS_DIR, { recursive: true });
      await fs.writeFile(targetPath, audioBuf);

      const submittedByUsername = sanitizeBeatsUsername(
        meta.submittedByUsername || artistName,
        artistName
      );

      const record: RadarUploadRecord = {
        id,
        title,
        artistName,
        submittedByUsername,
        rewardGranted: false,
        genre,
        durationSec,
        originalMusicConfirmed: true,
        status: 'pending',
        coverUrl: '',
        audioFileName,
        artistCredit: `Original music by ${artistName} · ANIBEATS ON THE RADAR`,
        createdAt: new Date().toISOString(),
        popCount: 0,
      };

      const state = await ensureStateLoaded();
      const nextUploads = [record, ...(state.onTheRadarUploads?.uploads ?? [])];
      await persistState({
        ...state,
        onTheRadarUploads: {
          uploads: nextUploads,
          popEvents: state.onTheRadarUploads?.popEvents ?? [],
        },
      });

      res.status(201).json({
        id: record.id,
        status: 'pending',
        message: 'Song submitted to Admin Approval queue. It will appear after cover art is added and published.',
      });
    }
  );

  // Stream uploaded MP3 (ONLY if published, or authenticated admin preview)
  app.get('/api/radar-uploads/:id/audio', async (req: Request, res: Response) => {
    const id = String(req.params.id ?? '').trim();
    if (!/^[a-zA-Z0-9_-]{6,64}$/.test(id)) {
      res.status(400).json({ error: 'Invalid upload ID.' });
      return;
    }

    const state = await ensureStateLoaded();
    const record = state.onTheRadarUploads.uploads.find((u) => u.id === id);
    if (!record) {
      res.status(404).json({ error: 'Uploaded track not found.' });
      return;
    }
    if (record.status !== 'published' && !verifyAdminToken(req)) {
      res.status(403).json({ error: 'This track is awaiting admin approval and is not published yet.' });
      return;
    }

    const filePath = resolveUploadPath(record.audioFileName);
    if (!filePath) {
      res.status(404).json({ error: 'Audio file missing.' });
      return;
    }

    let fileSize = 0;
    try {
      fileSize = statSync(filePath).size;
    } catch {
      res.status(404).json({ error: 'Audio file not found on server.' });
      return;
    }

    res.setHeader('Content-Type', 'audio/mpeg');
    res.setHeader('Accept-Ranges', 'bytes');
    res.setHeader('X-Content-Type-Options', 'nosniff');

    const range = req.headers.range;
    if (range) {
      const match = /^bytes=(\d+)-(\d*)$/.exec(range);
      if (!match) {
        res.status(416).setHeader('Content-Range', `bytes */${fileSize}`).end();
        return;
      }
      const start = Number(match[1]);
      const end = match[2] ? Math.min(fileSize - 1, Number(match[2])) : fileSize - 1;
      if (start >= fileSize || start > end) {
        res.status(416).setHeader('Content-Range', `bytes */${fileSize}`).end();
        return;
      }
      res.status(206);
      res.setHeader('Content-Range', `bytes ${start}-${end}/${fileSize}`);
      res.setHeader('Content-Length', String(end - start + 1));
      createReadStream(filePath, { start, end }).pipe(res);
      return;
    }

    res.setHeader('Content-Length', String(fileSize));
    createReadStream(filePath).pipe(res);
  });

  // Serve admin-uploaded cover image (ONLY if published, or authenticated admin)
  app.get('/api/radar-uploads/:id/cover', async (req: Request, res: Response) => {
    const id = String(req.params.id ?? '').trim();
    if (!/^[a-zA-Z0-9_-]{6,64}$/.test(id)) {
      res.status(400).json({ error: 'Invalid upload ID.' });
      return;
    }

    const state = await ensureStateLoaded();
    const record = state.onTheRadarUploads.uploads.find((u) => u.id === id);
    if (!record || !record.coverFileName) {
      res.status(404).json({ error: 'Cover image not found.' });
      return;
    }
    if (record.status !== 'published' && !verifyAdminToken(req)) {
      res.status(403).json({ error: 'Cover image is not public yet.' });
      return;
    }

    const filePath = resolveUploadPath(record.coverFileName);
    if (!filePath) {
      res.status(404).json({ error: 'Cover file missing.' });
      return;
    }

    res.setHeader('Content-Type', record.coverMimeType || 'image/jpeg');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'public, max-age=3600');
    createReadStream(filePath).pipe(res);
  });

  // POP a published ON THE RADAR track (rejects unpublished/pending songs!)
  app.post('/api/radar-uploads/:id/pop', async (req: Request, res: Response) => {
    const id = String(req.params.id ?? '').trim();
    if (!/^[a-zA-Z0-9_-]{6,64}$/.test(id)) {
      res.status(400).json({ error: 'Invalid upload ID.' });
      return;
    }

    const state = await ensureStateLoaded();
    const uploads = [...(state.onTheRadarUploads?.uploads ?? [])];
    const idx = uploads.findIndex((u) => u.id === id);
    if (idx < 0) {
      res.status(404).json({ error: 'Track not found.' });
      return;
    }

    const target = uploads[idx];
    if (target.status !== 'published') {
      res.status(403).json({ error: 'Only published ON THE RADAR songs can be popped.' });
      return;
    }

    const username = sanitizeBeatsUsername(req.body?.username, 'Baboucarr');
    const poppedAt = new Date().toISOString();

    const updated: RadarUploadRecord = {
      ...target,
      popCount: Math.max(0, Math.floor(target.popCount || 0)) + 1,
      lastPoppedAt: poppedAt,
      lastPoppedBy: username,
    };
    uploads[idx] = updated;

    const event: OnTheRadarPopEventPayload = {
      id: `rpop-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      uploadId: updated.id,
      title: updated.title,
      artistName: updated.artistName,
      genre: updated.genre,
      coverUrl: updated.coverUrl,
      audioUrl: `/api/radar-uploads/${encodeURIComponent(updated.id)}/audio`,
      artistCredit: updated.artistCredit,
      durationSec: updated.durationSec,
      username,
      poppedAt,
    };

    const nextRadarState: OnTheRadarUploadsStatePayload = {
      uploads,
      popEvents: [event, ...(state.onTheRadarUploads?.popEvents ?? [])].slice(0, 120),
    };

    const { nextRewards, profile } = awardBeatsPointsToRewardsState(
      state.beatsRewards ?? createDefaultBeatsRewardsState(),
      username,
      'pop'
    );

    await persistState({
      ...state,
      onTheRadarUploads: nextRadarState,
      beatsRewards: nextRewards,
    });
    const summary = buildPublicRadarSummary(nextRadarState, nextRewards);
    res.status(201).json({
      event: summary.popEvents.find((ev) => ev.id === event.id) ?? event,
      userProfile: toPublicBeatsProfile(profile),
      ...summary,
    });
  });

  // Admin Queue endpoints (all protected by requireAdminAuth)
  app.get('/api/admin/radar-uploads', requireAdminAuth, async (_req: Request, res: Response) => {
    const state = await ensureStateLoaded();
    const all = state.onTheRadarUploads?.uploads ?? [];
    const pending = all
      .filter((u) => u.status === 'pending')
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .map(toPublicRadarUpload);
    const published = all
      .filter((u) => u.status === 'published')
      .sort((a, b) => (b.publishedAt || b.createdAt).localeCompare(a.publishedAt || a.createdAt))
      .map(toPublicRadarUpload);
    res.json({ pending, published });
  });

  app.put('/api/admin/radar-uploads/:id', requireAdminAuth, async (req: Request, res: Response) => {
    const id = String(req.params.id ?? '').trim();
    const state = await ensureStateLoaded();
    const uploads = [...(state.onTheRadarUploads?.uploads ?? [])];
    const idx = uploads.findIndex((u) => u.id === id);
    if (idx < 0) {
      res.status(404).json({ error: 'Upload not found.' });
      return;
    }

    const current = uploads[idx];
    let nextCoverUrl = current.coverUrl;
    if (req.body?.coverUrl !== undefined) {
      const sanitized = sanitizeRadarCoverUrl(req.body.coverUrl);
      if (!sanitized) {
        res.status(400).json({ error: 'Cover URL must start with /assets/ or https:// or http://' });
        return;
      }
      nextCoverUrl = sanitized;
    }

    const nextTitle = req.body?.title !== undefined ? cleanUploadText(req.body.title, 120) : current.title;
    const nextArtist =
      req.body?.artistName !== undefined ? cleanUploadText(req.body.artistName, 80) : current.artistName;
    const nextGenre = req.body?.genre !== undefined ? cleanUploadText(req.body.genre, 40) : current.genre;

    if (!nextTitle || !nextArtist || !nextGenre) {
      res.status(400).json({ error: 'Title, artistName, and genre cannot be empty.' });
      return;
    }

    const updated: RadarUploadRecord = {
      ...current,
      title: nextTitle,
      artistName: nextArtist,
      genre: nextGenre,
      coverUrl: nextCoverUrl,
      artistCredit: `Original music by ${nextArtist} · ANIBEATS ON THE RADAR`,
    };
    uploads[idx] = updated;

    await persistState({
      ...state,
      onTheRadarUploads: {
        uploads,
        popEvents: state.onTheRadarUploads?.popEvents ?? [],
      },
    });
    res.json(toPublicRadarUpload(updated));
  });

  app.post(
    '/api/admin/radar-uploads/:id/cover-file',
    requireAdminAuth,
    express.raw({
      type: ['image/jpeg', 'image/png', 'image/webp', 'application/octet-stream'],
      limit: '5mb',
    }),
    async (req: Request, res: Response) => {
      const id = String(req.params.id ?? '').trim();
      const state = await ensureStateLoaded();
      const uploads = [...(state.onTheRadarUploads?.uploads ?? [])];
      const idx = uploads.findIndex((u) => u.id === id);
      if (idx < 0) {
        res.status(404).json({ error: 'Upload not found.' });
        return;
      }
      if (!Buffer.isBuffer(req.body) || req.body.length === 0) {
        res.status(400).json({ error: 'Cover image file is required.' });
        return;
      }
      if (req.body.length > MAX_RADAR_COVER_BYTES) {
        res.status(413).json({ error: 'Cover image must be 4 MB or smaller.' });
        return;
      }
      const mime = detectImageMimeFromBytes(req.body);
      if (!mime) {
        res.status(400).json({ error: 'Cover image must be a valid JPG, PNG, or WebP file.' });
        return;
      }

      const ext = mime === 'image/png' ? 'png' : mime === 'image/webp' ? 'webp' : 'jpg';
      const coverFileName = `${id}-cover.${ext}`;
      const targetPath = resolveUploadPath(coverFileName);
      if (!targetPath) {
        res.status(400).json({ error: 'Invalid cover path.' });
        return;
      }

      await fs.mkdir(UPLOADS_DIR, { recursive: true });
      await fs.writeFile(targetPath, req.body);

      const current = uploads[idx];
      if (current.coverFileName && current.coverFileName !== coverFileName) {
        const oldCover = resolveUploadPath(current.coverFileName);
        if (oldCover) {
          await fs.unlink(oldCover).catch(() => {});
        }
      }

      const updated: RadarUploadRecord = {
        ...current,
        coverFileName,
        coverMimeType: mime,
        coverUrl: `/api/radar-uploads/${encodeURIComponent(id)}/cover?v=${Date.now()}`,
      };
      uploads[idx] = updated;

      await persistState({
        ...state,
        onTheRadarUploads: {
          uploads,
          popEvents: state.onTheRadarUploads?.popEvents ?? [],
        },
      });
      res.json(toPublicRadarUpload(updated));
    }
  );

  app.post('/api/admin/radar-uploads/:id/publish', requireAdminAuth, async (req: Request, res: Response) => {
    const id = String(req.params.id ?? '').trim();
    const state = await ensureStateLoaded();
    const uploads = [...(state.onTheRadarUploads?.uploads ?? [])];
    const idx = uploads.findIndex((u) => u.id === id);
    if (idx < 0) {
      res.status(404).json({ error: 'Upload not found.' });
      return;
    }

    const current = uploads[idx];
    let coverUrl = current.coverUrl;
    if (req.body?.coverUrl !== undefined && String(req.body.coverUrl).trim()) {
      const sanitized = sanitizeRadarCoverUrl(req.body.coverUrl);
      if (!sanitized) {
        res.status(400).json({ error: 'Cover URL must start with /assets/ or https:// or http://' });
        return;
      }
      coverUrl = sanitized;
    }

    if (!coverUrl) {
      res.status(400).json({ error: 'Please add a cover image before publishing this song.' });
      return;
    }

    const shouldGrantReward = current.status !== 'published' && !current.rewardGranted;
    const rewardTargetUser = current.submittedByUsername || current.artistName;

    const updated: RadarUploadRecord = {
      ...current,
      coverUrl,
      status: 'published',
      publishedAt: current.publishedAt || new Date().toISOString(),
      rewardGranted: current.rewardGranted || shouldGrantReward,
    };
    uploads[idx] = updated;

    let nextRewards = state.beatsRewards ?? createDefaultBeatsRewardsState();
    let rewardedProfile: BeatsUserRewardProfile | null = null;
    if (shouldGrantReward) {
      const awarded = awardBeatsPointsToRewardsState(
        nextRewards,
        rewardTargetUser,
        'approved_upload'
      );
      nextRewards = awarded.nextRewards;
      rewardedProfile = toPublicBeatsProfile(awarded.profile);
    }

    await persistState({
      ...state,
      onTheRadarUploads: {
        uploads,
        popEvents: state.onTheRadarUploads?.popEvents ?? [],
      },
      beatsRewards: nextRewards,
    });
    res.json({
      ...toPublicRadarUpload(updated),
      rewardedProfile,
    });
  });

  app.delete('/api/admin/radar-uploads/:id', requireAdminAuth, async (req: Request, res: Response) => {
    const id = String(req.params.id ?? '').trim();
    const state = await ensureStateLoaded();
    const uploads = state.onTheRadarUploads?.uploads ?? [];
    const target = uploads.find((u) => u.id === id);
    if (!target) {
      res.status(404).json({ error: 'Upload not found.' });
      return;
    }

    const audioPath = resolveUploadPath(target.audioFileName);
    if (audioPath) {
      await fs.unlink(audioPath).catch(() => {});
    }
    if (target.coverFileName) {
      const coverPath = resolveUploadPath(target.coverFileName);
      if (coverPath) {
        await fs.unlink(coverPath).catch(() => {});
      }
    }

    const nextUploads = uploads.filter((u) => u.id !== id);
    const nextPopEvents = (state.onTheRadarUploads?.popEvents ?? []).filter((ev) => ev.uploadId !== id);
    await persistState({
      ...state,
      onTheRadarUploads: {
        uploads: nextUploads,
        popEvents: nextPopEvents,
      },
    });
    res.status(204).send();
  });

  // Curated room track POPs (all 8 rooms -> What's Popping queue + +2 Leaderboard POP points)
  app.get('/api/beats/room-pops', async (_req: Request, res: Response) => {
    const state = await ensureStateLoaded();
    const roomPops = state.beatsRoomPops ?? { events: [], countsByKey: {} };
    res.json({
      events: Array.isArray(roomPops.events) ? roomPops.events.slice(0, 60) : [],
      countsByKey: roomPops.countsByKey ?? {},
    });
  });

  app.post('/api/beats/room-pops', async (req: Request, res: Response) => {
    const body = req.body ?? {};
    const clean = (value: unknown, maxLen: number) =>
      String(value ?? '')
        .replace(/[\u0000-\u001F\u007F]/g, ' ')
        .trim()
        .slice(0, maxLen);

    const trackKey = clean(body.trackKey, 200);
    const title = clean(body.title, 140);
    const artist = clean(body.artist, 120);
    const roomKey = clean(body.roomKey, 48) || 'curated';
    const roomTitle = clean(body.roomTitle, 64) || 'BEATS';

    if (!trackKey || !title || !artist) {
      res.status(400).json({ error: 'Track key, title, and artist are required to POP.' });
      return;
    }

    const spotifyUrlRaw = clean(body.spotifyUrl, 320);
    const spotifyUrl = /^https:\/\/open\.spotify\.com\//i.test(spotifyUrlRaw) ? spotifyUrlRaw : undefined;
    const ytRaw = clean(body.youtubeVideoId, 32);
    const youtubeVideoId = /^[A-Za-z0-9_-]{6,20}$/.test(ytRaw) ? ytRaw : undefined;
    const mp3Raw = clean(body.mp3Url, 360);
    const mp3Url = /^(\/assets\/|https:\/\/)/i.test(mp3Raw) ? mp3Raw : undefined;
    const coverRaw = clean(body.coverImage, 360);
    const coverImage =
      /^(\/assets\/|https:\/\/)/i.test(coverRaw) ? coverRaw : undefined;
    const note = clean(body.note, 220) || undefined;
    const username = sanitizeBeatsUsername(body.username, 'Baboucarr');
    const poppedAt = new Date().toISOString();

    const event: BeatsRoomPopEventPayload = {
      id: `room-pop-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      trackKey,
      roomKey,
      roomTitle,
      title,
      artist,
      note,
      spotifyUrl,
      youtubeVideoId,
      mp3Url,
      coverImage,
      username,
      poppedAt,
    };

    const state = await ensureStateLoaded();
    const current = state.beatsRoomPops ?? { events: [], countsByKey: {} };
    const nextCount = (current.countsByKey?.[trackKey] ?? 0) + 1;
    const nextRoomPops: BeatsRoomPopsStatePayload = {
      events: [event, ...(Array.isArray(current.events) ? current.events : [])].slice(0, 120),
      countsByKey: {
        ...(current.countsByKey ?? {}),
        [trackKey]: nextCount,
      },
    };

    const { nextRewards, profile } = awardBeatsPointsToRewardsState(
      state.beatsRewards ?? createDefaultBeatsRewardsState(),
      username,
      'pop'
    );

    await persistState({
      ...state,
      beatsRoomPops: nextRoomPops,
      beatsRewards: nextRewards,
    });

    res.status(201).json({
      event,
      events: nextRoomPops.events.slice(0, 60),
      countsByKey: nextRoomPops.countsByKey,
      rewardedProfile: toPublicBeatsProfile(profile),
    });
  });

  // On The Radar — Suggest An Artist community directory
  app.get('/api/beats/artist-suggestions', async (_req: Request, res: Response) => {
    const state = await ensureStateLoaded();
    res.json({
      suggestions: Array.isArray(state.beatsArtistSuggestions)
        ? state.beatsArtistSuggestions.slice(0, 60)
        : [],
    });
  });

  app.post('/api/beats/artist-suggestions', async (req: Request, res: Response) => {
    const body = req.body ?? {};
    const clean = (value: unknown, maxLen: number) =>
      String(value ?? '')
        .replace(/[\u0000-\u001F\u007F]/g, ' ')
        .trim()
        .slice(0, maxLen);

    const artistName = clean(body.artistName, 90);
    const origin = clean(body.origin, 80) || 'Global';
    const genre = clean(body.genre, 60) || 'Independent';
    const sampleTrack = clean(body.sampleTrack, 120);
    const why = clean(body.why, 240);
    const suggestedBy = sanitizeBeatsUsername(body.suggestedBy, 'Baboucarr');

    if (!artistName || !sampleTrack || !why) {
      res.status(400).json({ error: 'Artist name, standout track, and short reason are required.' });
      return;
    }

    const record: BeatsArtistSuggestionPayload = {
      id: `radar-suggest-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      artistName,
      origin,
      genre,
      sampleTrack,
      why,
      suggestedBy,
      coSigns: 1,
      createdAt: new Date().toISOString(),
    };

    const state = await ensureStateLoaded();
    const nextList = [
      record,
      ...(Array.isArray(state.beatsArtistSuggestions) ? state.beatsArtistSuggestions : []),
    ].slice(0, 80);

    await persistState({
      ...state,
      beatsArtistSuggestions: nextList,
    });

    res.status(201).json({
      suggestion: record,
      suggestions: nextList.slice(0, 60),
    });
  });

  app.post('/api/beats/artist-suggestions/:id/cosign', async (req: Request, res: Response) => {
    const id = String(req.params.id ?? '').trim();
    const state = await ensureStateLoaded();
    const list = [...(state.beatsArtistSuggestions ?? [])];
    const idx = list.findIndex((item) => item.id === id);
    if (idx < 0) {
      res.status(404).json({ error: 'Artist suggestion not found.' });
      return;
    }

    const updated: BeatsArtistSuggestionPayload = {
      ...list[idx],
      coSigns: (list[idx].coSigns ?? 0) + 1,
    };
    list[idx] = updated;

    await persistState({
      ...state,
      beatsArtistSuggestions: list,
    });

    res.json({
      suggestion: updated,
      suggestions: list.slice(0, 60),
    });
  });

  // ── BEATS LIVE ENGINE: TRENDING + ROOMS + SEARCH + LYRICS + BATCHED POP ──
  const VALID_BEATS_ROOMS = new Set<BeatsRoomKey>([
    'rap',
    'rnb',
    'african-music',
    'classical-piano',
    'lofi',
    'study-music',
    'elsewhere',
    'on-the-radar',
  ]);

  const cleanLiveInput = (value: unknown, maxLen: number): string =>
    String(value ?? '')
      .replace(/[\u0000-\u001F\u007F]/g, ' ')
      .trim()
      .slice(0, maxLen);

  const sanitizeLiveMediaUrl = (raw: unknown, maxLen = 400): string | undefined => {
    const val = cleanLiveInput(raw, maxLen);
    if (!val) return undefined;
    if (val.startsWith('/assets/') || val.startsWith('/api/')) return val;
    try {
      const parsed = new URL(val);
      if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
        return parsed.toString();
      }
    } catch {
      // reject invalid or unsafe schemes
    }
    return undefined;
  };

  const ALLOWED_UNIFIED_SOURCES = new Set<UnifiedAudioSourceKey>([
    'youtube-audio',
    'audius',
    'soundcloud',
    'jamendo',
    'preview',
  ]);

  app.get('/api/play', async (req: Request, res: Response) => {
    try {
      const title = cleanLiveInput(req.query.title, 120);
      const artist = cleanLiveInput(req.query.artist, 120);
      if (!title) {
        res.status(400).json({ error: 'Song title is required.' });
        return;
      }
      const roomRaw = cleanLiveInput(req.query.room, 40) as BeatsRoomKey;
      const room = VALID_BEATS_ROOMS.has(roomRaw) ? roomRaw : undefined;
      const vibe = cleanLiveInput(req.query.vibe, 40) || undefined;
      const youtubeIdRaw = cleanLiveInput(req.query.youtubeId, 20);
      const youtubeId = /^[A-Za-z0-9_-]{11}$/.test(youtubeIdRaw) ? youtubeIdRaw : undefined;
      const songId = cleanLiveInput(req.query.songId, 140) || undefined;
      const playlistId = cleanLiveInput(req.query.playlistId, 120) || undefined;
      const excludeRaw = cleanLiveInput(req.query.excludeSources, 160);
      const excludeSources = excludeRaw
        ? (excludeRaw
            .split(',')
            .map((s) => s.trim())
            .filter((s): s is UnifiedAudioSourceKey =>
              ALLOWED_UNIFIED_SOURCES.has(s as UnifiedAudioSourceKey)
            ) as UnifiedAudioSourceKey[])
        : [];
      const qualityRaw = cleanLiveInput(req.query.quality, 20).toLowerCase();
      const quality =
        qualityRaw === 'data-saver' || qualityRaw === 'high' ? qualityRaw : 'auto';
      const preload = req.query.preload === '1' || req.query.preload === 'true';

      const resolution = await resolveUnifiedPlayableAudio({
        title,
        artist,
        room,
        vibe,
        youtubeId,
        songId,
        playlistId,
        excludeSources,
        quality,
        preload,
      });

      if (!resolution || !resolution.url) {
        res.status(404).json({ error: 'No playable audio source available for this track.' });
        return;
      }

      res.setHeader(
        'Cache-Control',
        excludeSources.length > 0 ? 'no-store' : 'public, max-age=1800, stale-while-revalidate=86400'
      );
      res.json(resolution);
    } catch {
      res.status(502).json({ error: 'Unable to resolve audio stream for this track.' });
    }
  });

  app.get('/api/play/stream', async (req: Request, res: Response) => {
    await handlePlayStreamRequest(req, res);
  });

  app.get('/api/offline/resolve-cc', async (req: Request, res: Response) => {
    try {
      const title = cleanLiveInput(req.query.title, 120);
      const artist = cleanLiveInput(req.query.artist, 120);
      if (!title) {
        res.status(400).json({ error: 'Song title is required.' });
        return;
      }
      const roomRaw = cleanLiveInput(req.query.room, 40) as BeatsRoomKey;
      const room = VALID_BEATS_ROOMS.has(roomRaw) ? roomRaw : undefined;
      const songId = cleanLiveInput(req.query.songId, 140) || undefined;
      const source = cleanLiveInput(req.query.source, 40) || undefined;

      const result = await resolveOfflineCcCandidate({
        title,
        artist,
        room,
        songId,
      });

      res.setHeader('Cache-Control', 'public, max-age=3600, stale-while-revalidate=86400');
      res.json(result);
    } catch {
      res.status(502).json({ error: 'Unable to verify Creative Commons availability.' });
    }
  });

  app.get('/api/beats/live/trending', async (req: Request, res: Response) => {
    try {
      const page = Math.max(1, Number(req.query.page ?? 1) || 1);
      const limit = Math.min(40, Math.max(1, Number(req.query.limit ?? 20) || 20));
      const payload = await getLiveTrendingPage({ page, limit });
      res.setHeader('Cache-Control', 'public, max-age=600, stale-while-revalidate=86400');
      res.json(payload);
    } catch {
      res.status(500).json({ error: 'Unable to load live trending tracks.' });
    }
  });

  app.all('/api/beats/live/redis-test-write', async (_req: Request, res: Response) => {
    try {
      const result = await testTrendingRedisWrite();
      res.setHeader('Cache-Control', 'no-store');
      res.json(result);
    } catch {
      res.status(500).json({ writeOk: false, error: 'Test write failed.' });
    }
  });

  app.get('/api/beats/live/rooms/:roomKey', async (req: Request, res: Response) => {
    const roomRaw = cleanLiveInput(req.params.roomKey, 40) as BeatsRoomKey;
    if (!VALID_BEATS_ROOMS.has(roomRaw)) {
      res.status(400).json({ error: 'Invalid BEATS room key.' });
      return;
    }
    try {
      const page = Math.max(1, Number(req.query.page ?? 1) || 1);
      const limit = Math.min(40, Math.max(1, Number(req.query.limit ?? 20) || 20));
      const payload = await getLiveRoomSongsPage({ room: roomRaw, page, limit });
      res.setHeader('Cache-Control', 'public, max-age=600, stale-while-revalidate=86400');
      res.json(payload);
    } catch {
      res.status(500).json({ error: 'Unable to load live songs for this room.' });
    }
  });

  app.get('/api/beats/live/free-library', async (_req: Request, res: Response) => {
    try {
      const payload = await getLiveFreeLibraryPocketSongs();
      res.setHeader('Cache-Control', 'public, max-age=3600');
      res.json(payload);
    } catch {
      res.status(500).json({ error: 'Unable to load trending Free Library songs.' });
    }
  });

  app.get('/api/beats/live/resolve-youtube', async (req: Request, res: Response) => {
    try {
      const title = cleanLiveInput(req.query.title, 140);
      const artist = cleanLiveInput(req.query.artist, 120);
      const room = cleanLiveInput(req.query.room, 40) as BeatsRoomKey;
      const excludeRaw = cleanLiveInput(req.query.exclude, 400);
      const excludeIds = excludeRaw
        ? excludeRaw
            .split(',')
            .map((s) => s.trim())
            .filter((s) => /^[A-Za-z0-9_-]{11}$/.test(s))
        : [];
      if (!title || !artist) {
        res.status(400).json({ error: 'Title and artist are required.' });
        return;
      }
      const result = await resolveLiveSongYouTubeId(
        title,
        artist,
        VALID_BEATS_ROOMS.has(room) ? room : undefined,
        excludeIds
      );
      res.setHeader('Cache-Control', 'public, max-age=3600');
      res.json(result);
    } catch {
      res.status(500).json({ error: 'Unable to resolve YouTube ID.' });
    }
  });

  app.post('/api/beats/live/replace-dead', async (req: Request, res: Response) => {
    try {
      const songId = cleanLiveInput(req.body?.songId, 140) || undefined;
      const title = cleanLiveInput(req.body?.title, 140);
      const artist = cleanLiveInput(req.body?.artist, 120);
      const roomRaw = cleanLiveInput(req.body?.room, 40) as BeatsRoomKey;
      const room = VALID_BEATS_ROOMS.has(roomRaw) ? roomRaw : undefined;
      const playlistId = cleanLiveInput(req.body?.playlistId, 120) || undefined;
      const failedYoutubeIds = Array.isArray(req.body?.failedYoutubeIds)
        ? req.body.failedYoutubeIds
            .map((x: unknown) => cleanLiveInput(x, 20))
            .filter((x: string) => /^[A-Za-z0-9_-]{11}$/.test(x))
        : [];

      if (!title || !artist) {
        res.status(400).json({ error: 'Title and artist are required.' });
        return;
      }

      if (playlistId || songId?.startsWith('vault-')) {
        const vaultResult = await replaceDeadVaultTrack({
          songId,
          title,
          artist,
          playlistId,
          failedYoutubeIds,
        });
        if (vaultResult.action !== 'none') {
          res.json({ ok: true, scope: 'vault', ...vaultResult });
          return;
        }
      }

      const liveResult = await replaceDeadTrackInLiveCache({
        songId,
        title,
        artist,
        room,
        failedYoutubeIds,
      });
      res.json({ ok: true, scope: 'live', ...liveResult });
    } catch {
      res.status(500).json({ error: 'Unable to replace unavailable track.' });
    }
  });

  app.get('/api/search', async (req: Request, res: Response) => {
    try {
      const q = cleanLiveInput(req.query.q, 120);
      const roomRaw = cleanLiveInput(req.query.room, 40) || 'all';
      const room =
        roomRaw !== 'all' && VALID_BEATS_ROOMS.has(roomRaw as BeatsRoomKey)
          ? (roomRaw as BeatsRoomKey)
          : 'all';
      const page = Math.max(1, Number(req.query.page ?? 1) || 1);
      const limit = Math.min(40, Math.max(1, Number(req.query.limit ?? 20) || 20));
      const payload = await searchGlobalCatalog({ query: q, room, page, limit });
      res.setHeader('Cache-Control', 'public, max-age=300, stale-while-revalidate=86400');
      res.json(payload);
    } catch {
      res.status(500).json({ error: 'Search temporarily unavailable.' });
    }
  });

  app.get('/api/beats/search', async (req: Request, res: Response) => {
    try {
      const q = cleanLiveInput(req.query.q, 120);
      const roomRaw = cleanLiveInput(req.query.room, 40) || 'all';
      const room =
        roomRaw !== 'all' && VALID_BEATS_ROOMS.has(roomRaw as BeatsRoomKey)
          ? (roomRaw as BeatsRoomKey)
          : 'all';
      const page = Math.max(1, Number(req.query.page ?? 1) || 1);
      const limit = Math.min(40, Math.max(1, Number(req.query.limit ?? 20) || 20));
      const payload = await searchGlobalCatalog({ query: q, room, page, limit });
      res.setHeader('Cache-Control', 'public, max-age=300, stale-while-revalidate=86400');
      res.json(payload);
    } catch {
      res.status(500).json({ error: 'Search temporarily unavailable.' });
    }
  });

  app.get('/api/beats/new-releases', async (req: Request, res: Response) => {
    try {
      const page = Math.max(1, Number(req.query.page ?? 1) || 1);
      const limit = Math.min(40, Math.max(1, Number(req.query.limit ?? 20) || 20));
      const payload = await getNewReleasesCatalog({ page, limit });
      res.setHeader('Cache-Control', 'public, max-age=600, stale-while-revalidate=86400');
      res.json(payload);
    } catch {
      res.status(500).json({ error: 'New releases temporarily unavailable.' });
    }
  });

  app.get('/api/beats/listenbrainz/insights', async (_req: Request, res: Response) => {
    try {
      const payload = await getListenBrainzPublicPayload();
      res.setHeader('Cache-Control', 'public, max-age=3600');
      res.json(payload);
    } catch {
      res.status(500).json({ error: 'ListenBrainz insights temporarily unavailable.' });
    }
  });

  app.get('/api/beats/vault', async (_req: Request, res: Response) => {
    try {
      const payload = await getVaultHomePayload();
      res.setHeader('Cache-Control', 'public, max-age=600, stale-while-revalidate=86400');
      res.json(payload);
    } catch {
      res.status(500).json({ error: 'The Vault playlists temporarily unavailable.' });
    }
  });

  app.get('/api/beats/vault/playlist/:playlistId', async (req: Request, res: Response) => {
    try {
      const playlistId = cleanLiveInput(req.params.playlistId, 120);
      if (!playlistId) {
        res.status(400).json({ error: 'Playlist ID is required.' });
        return;
      }
      const detail = await getVaultPlaylistDetail(playlistId);
      if (!detail) {
        res.status(404).json({ error: 'Playlist not found in The Vault.' });
        return;
      }
      res.setHeader('Cache-Control', 'public, max-age=600, stale-while-revalidate=86400');
      res.json(detail);
    } catch {
      res.status(500).json({ error: 'Unable to load playlist tracks.' });
    }
  });

  app.get('/api/beats/lyrics', async (req: Request, res: Response) => {
    const title = cleanLiveInput(req.query.title, 140);
    const artist = cleanLiveInput(req.query.artist, 120);
    const ytRaw = cleanLiveInput(req.query.youtubeId, 32);
    const youtubeId = /^[A-Za-z0-9_-]{11}$/.test(ytRaw) ? ytRaw : undefined;

    if (!title || !artist) {
      res.status(400).json({ error: 'Title and artist are required to fetch lyrics.' });
      return;
    }

    try {
      const payload = await resolveVerifiedLyrics({ title, artist, youtubeId });
      if (payload.found) {
        res.setHeader('Cache-Control', 'public, max-age=3600');
      }
      res.json(payload);
    } catch {
      res.json({
        found: false,
        synced: false,
        source: 'none',
        sourceLabel: '',
        matchedTitle: '',
        matchedArtist: '',
        lines: [],
        plainText: '',
      });
    }
  });

  app.post('/api/beats/pop-batch', async (req: Request, res: Response) => {
    const rawItems = Array.isArray(req.body?.items)
      ? req.body.items
      : req.body?.trackKey
        ? [req.body]
        : [];
    if (rawItems.length === 0) {
      res.status(400).json({ error: 'At least one POP item is required.' });
      return;
    }
    const items = rawItems.slice(0, 25);

    const state = await ensureStateLoaded();
    const current = state.beatsRoomPops ?? { events: [], countsByKey: {} };
    let nextEvents = [...(Array.isArray(current.events) ? current.events : [])];
    const nextCountsByKey: Record<string, number> = { ...(current.countsByKey ?? {}) };
    let nextRewards = state.beatsRewards ?? createDefaultBeatsRewardsState();
    let latestProfile: ServerBeatsUserProfile | null = null;
    const songsToPersistInDb: Array<Record<string, unknown>> = [];
    let processedCount = 0;

    for (const rawItem of items) {
      if (!rawItem || typeof rawItem !== 'object') continue;
      const item = rawItem as Record<string, unknown>;
      const trackKey = cleanLiveInput(item.trackKey, 200);
      const title = cleanLiveInput(item.title, 140);
      const artist = cleanLiveInput(item.artist, 120);
      if (!trackKey || !title || !artist) continue;

      const roomKeyRaw = cleanLiveInput(item.roomKey, 48) || 'curated';
      const roomKey = VALID_BEATS_ROOMS.has(roomKeyRaw as BeatsRoomKey)
        ? (roomKeyRaw as BeatsRoomKey)
        : 'elsewhere';
      const roomTitle = cleanLiveInput(item.roomTitle, 64) || 'BEATS';
      const spotifyRaw = cleanLiveInput(item.spotifyUrl, 320);
      const spotifyUrl = /^https:\/\/open\.spotify\.com\//i.test(spotifyRaw)
        ? spotifyRaw
        : undefined;
      const ytRaw = cleanLiveInput(item.youtubeVideoId, 32);
      const youtubeVideoId = /^[A-Za-z0-9_-]{6,20}$/.test(ytRaw) ? ytRaw : undefined;
      const mp3Url = sanitizeLiveMediaUrl(item.mp3Url, 360);
      const coverImage = sanitizeLiveMediaUrl(item.coverImage, 360);
      const previewUrl = sanitizeLiveMediaUrl(item.previewUrl, 360);
      const note = cleanLiveInput(item.note, 220) || undefined;
      const username = sanitizeBeatsUsername(item.username, 'Baboucarr');
      const poppedAt = new Date().toISOString();

      const ev: BeatsRoomPopEventPayload = {
        id: `room-pop-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        trackKey,
        roomKey: roomKeyRaw,
        roomTitle,
        title,
        artist,
        note,
        spotifyUrl,
        youtubeVideoId,
        mp3Url,
        coverImage,
        username,
        poppedAt,
      };

      nextCountsByKey[trackKey] = (nextCountsByKey[trackKey] ?? 0) + 1;
      nextEvents = [ev, ...nextEvents].slice(0, 120);

      const awarded = awardBeatsPointsToRewardsState(nextRewards, username, 'pop');
      nextRewards = awarded.nextRewards;
      latestProfile = awarded.profile;
      processedCount += 1;

      if (item.saveToDb !== false && (youtubeVideoId || mp3Url || previewUrl)) {
        songsToPersistInDb.push({
          id: trackKey,
          title,
          artist,
          cover_url: coverImage,
          room: roomKey,
          audio_url: mp3Url,
          preview_url: previewUrl,
          youtube_id: youtubeVideoId,
          spotify_url: spotifyUrl,
          sourceProvider:
            typeof item.sourceProvider === 'string' ? item.sourceProvider : 'ytmusic',
        });
      }
    }

    if (processedCount === 0) {
      res.status(400).json({ error: 'No valid POP items in batch.' });
      return;
    }

    await persistState({
      ...state,
      beatsRoomPops: {
        events: nextEvents,
        countsByKey: nextCountsByKey,
      },
      beatsRewards: nextRewards,
    });

    for (const songPayload of songsToPersistInDb.slice(0, 10)) {
      await upsertSongIntoLiveDb(songPayload).catch(() => null);
    }

    res.status(201).json({
      ok: true,
      batchSize: processedCount,
      events: nextEvents.slice(0, 60),
      countsByKey: nextCountsByKey,
      rewardedProfile: latestProfile ? toPublicBeatsProfile(latestProfile) : null,
    });
  });

  app.post('/api/beats/unpop', async (req: Request, res: Response) => {
    const trackKey = cleanLiveInput(req.body?.trackKey, 200);
    if (!trackKey) {
      res.status(400).json({ error: 'trackKey is required.' });
      return;
    }
    const username = sanitizeBeatsUsername(req.body?.username, 'Baboucarr');
    const state = await ensureStateLoaded();
    const current = state.beatsRoomPops ?? { events: [], countsByKey: {} };
    const existingEvents = Array.isArray(current.events) ? [...current.events] : [];
    const nextCountsByKey: Record<string, number> = { ...(current.countsByKey ?? {}) };

    const matchIdx = existingEvents.findIndex(
      (ev) =>
        ev.trackKey === trackKey &&
        ev.username.toLowerCase() === username.toLowerCase()
    );
    if (matchIdx >= 0) {
      existingEvents.splice(matchIdx, 1);
    } else {
      const anyIdx = existingEvents.findIndex((ev) => ev.trackKey === trackKey);
      if (anyIdx >= 0) {
        existingEvents.splice(anyIdx, 1);
      }
    }

    const prevCount = nextCountsByKey[trackKey] ?? 0;
    const nextCount = Math.max(0, prevCount - 1);
    if (nextCount === 0) {
      delete nextCountsByKey[trackKey];
    } else {
      nextCountsByKey[trackKey] = nextCount;
    }

    await persistState({
      ...state,
      beatsRoomPops: {
        events: existingEvents,
        countsByKey: nextCountsByKey,
      },
    });

    res.json({
      ok: true,
      trackKey,
      count: nextCount,
      countsByKey: nextCountsByKey,
      events: existingEvents.slice(0, 60),
    });
  });

  // ── BEATS PODCASTS: CATALOG + RSS EPISODES + STREAM + CROSS-DEVICE SYNC + CLIPS ──
  const VALID_PODCAST_CATEGORIES = new Set<PodcastCategoryKey>(
    PODCAST_CATEGORIES.map((c) => c.key)
  );

  const sanitizePodcastShowInput = (raw: unknown): PodcastShowSummary | null => {
    if (!raw || typeof raw !== 'object') return null;
    const obj = raw as Record<string, unknown>;
    const id = cleanLiveInput(obj.id, 120);
    const title = cleanLiveInput(obj.title, 180);
    const feedUrl = isSafePublicPodcastUrl(obj.feedUrl) ? obj.feedUrl : '';
    if (!id || !title || !feedUrl) return null;
    const artworkUrl = isSafePublicPodcastUrl(obj.artworkUrl) ? obj.artworkUrl : '';
    return {
      id,
      collectionId:
        typeof obj.collectionId === 'number' && Number.isFinite(obj.collectionId)
          ? obj.collectionId
          : undefined,
      podcastIndexId:
        typeof obj.podcastIndexId === 'number' && Number.isFinite(obj.podcastIndexId)
          ? obj.podcastIndexId
          : undefined,
      title,
      author: cleanLiveInput(obj.author, 140) || 'Podcast Creator',
      artworkUrl,
      feedUrl,
      description: cleanLiveInput(obj.description, 420),
      category: cleanLiveInput(obj.category, 60) || 'Podcasts',
      categoryKey: VALID_PODCAST_CATEGORIES.has(obj.categoryKey as PodcastCategoryKey)
        ? (obj.categoryKey as PodcastCategoryKey)
        : undefined,
      totalEpisodes: Math.max(0, Math.min(50000, Math.floor(Number(obj.totalEpisodes) || 0))),
      source:
        obj.source === 'podcastindex'
          ? 'podcastindex'
          : obj.source === 'fyyd'
            ? 'fyyd'
            : 'itunes',
      websiteUrl: isSafePublicPodcastUrl(obj.websiteUrl) ? obj.websiteUrl : undefined,
      language: cleanLiveInput(obj.language, 24) || undefined,
      latestEpisodeDate: cleanLiveInput(obj.latestEpisodeDate, 64) || undefined,
    };
  };

  const sanitizePodcastEpisodeInput = (raw: unknown): PodcastEpisodeItem | null => {
    if (!raw || typeof raw !== 'object') return null;
    const obj = raw as Record<string, unknown>;
    const id = cleanLiveInput(obj.id, 180);
    const podcastId = cleanLiveInput(obj.podcastId, 120);
    const title = cleanLiveInput(obj.title, 220);
    const audioUrl = isSafePublicPodcastUrl(obj.audioUrl) ? obj.audioUrl : '';
    if (!id || !podcastId || !title || !audioUrl) return null;
    const feedUrl = isSafePublicPodcastUrl(obj.feedUrl) ? obj.feedUrl : '';
    const podcastArtworkUrl = isSafePublicPodcastUrl(obj.podcastArtworkUrl)
      ? obj.podcastArtworkUrl
      : '';
    const artworkUrl = isSafePublicPodcastUrl(obj.artworkUrl) ? obj.artworkUrl : undefined;
    return {
      id,
      podcastId,
      podcastTitle: cleanLiveInput(obj.podcastTitle, 180) || 'Podcast',
      podcastAuthor: cleanLiveInput(obj.podcastAuthor, 140) || 'Podcast Creator',
      podcastArtworkUrl,
      feedUrl,
      title,
      description: cleanLiveInput(obj.description, 320),
      pubDate: cleanLiveInput(obj.pubDate, 64),
      durationSec: Math.max(0, Math.min(86400, Math.floor(Number(obj.durationSec) || 0))),
      audioUrl,
      artworkUrl,
      episodeNumber:
        typeof obj.episodeNumber === 'number' && Number.isFinite(obj.episodeNumber)
          ? obj.episodeNumber
          : undefined,
      downloadAllowed: obj.downloadAllowed === true,
      chaptersUrl: isSafePublicPodcastUrl(obj.chaptersUrl) ? obj.chaptersUrl : undefined,
      transcriptUrl: isSafePublicPodcastUrl(obj.transcriptUrl) ? obj.transcriptUrl : undefined,
      transcriptType: cleanLiveInput(obj.transcriptType, 48) || undefined,
      link: isSafePublicPodcastUrl(obj.link) ? obj.link : undefined,
    };
  };

  app.get('/api/podcasts/home', async (_req: Request, res: Response) => {
    try {
      const payload = await getPodcastHomeCatalog();
      res.setHeader('Cache-Control', 'public, max-age=1800');
      res.json(payload);
    } catch {
      res.status(502).json({ error: 'Unable to load podcast home catalog.' });
    }
  });

  app.get('/api/podcasts/trending', async (_req: Request, res: Response) => {
    try {
      const payload = await getTrendingPodcastsCatalog();
      res.setHeader('Cache-Control', 'public, max-age=1800');
      res.json(payload);
    } catch {
      res.status(502).json({ error: 'Unable to load trending podcasts.' });
    }
  });

  app.get('/api/podcasts/search', async (req: Request, res: Response) => {
    try {
      const q = cleanLiveInput(req.query.q, 120);
      const page = Math.max(1, Math.min(200, Number(req.query.page) || 1));
      const limit = Math.max(1, Math.min(50, Number(req.query.limit) || 20));
      const payload = await searchPodcastsCatalog({ query: q, page, limit });
      res.setHeader('Cache-Control', 'public, max-age=1800');
      res.json(payload);
    } catch {
      res.status(502).json({ error: 'Podcast search failed.' });
    }
  });

  const handlePodcastCategoryRequest = async (req: Request, res: Response) => {
    try {
      const rawCategory = cleanLiveInput(
        req.query.category ?? req.query.key,
        64
      );
      const resolved = resolvePodcastCategory(rawCategory);
      const page = Math.max(1, Math.min(100, Number(req.query.page) || 1));
      const limit = Math.max(1, Math.min(50, Number(req.query.limit) || 30));
      const payload = await getPodcastCategoryCatalog({
        key: resolved.key,
        page,
        limit,
      });
      res.setHeader('Cache-Control', 'public, max-age=1800');
      res.json(payload);
    } catch {
      res.status(502).json({ error: 'Podcast category lookup failed.' });
    }
  };

  app.get('/api/podcasts/categories', handlePodcastCategoryRequest);
  app.get('/api/podcasts/category', handlePodcastCategoryRequest);

  app.get('/api/podcasts/episodes', async (req: Request, res: Response) => {
    try {
      const podcastId = cleanLiveInput(req.query.podcastId, 120);
      const rawFeedUrl = cleanLiveInput(req.query.feedUrl, 2048);
      const feedUrl = isSafePublicPodcastUrl(rawFeedUrl) ? rawFeedUrl : undefined;
      const title = cleanLiveInput(req.query.title, 180) || undefined;
      const author = cleanLiveInput(req.query.author, 140) || undefined;
      const rawArt = cleanLiveInput(req.query.artworkUrl, 2048);
      const artworkUrl = isSafePublicPodcastUrl(rawArt) ? rawArt : undefined;
      const rawPiId = Number(req.query.podcastIndexId);
      const podcastIndexId =
        Number.isFinite(rawPiId) && rawPiId > 0 ? Math.floor(rawPiId) : undefined;
      const page = Math.max(1, Math.min(50, Number(req.query.page) || 1));
      const limit = Math.max(1, Math.min(40, Number(req.query.limit) || 20));

      if (!podcastId && !feedUrl) {
        res.status(400).json({ error: 'podcastId or feedUrl is required.' });
        return;
      }

      const payload = await getPodcastEpisodesPage({
        podcastId: podcastId || 'custom-rss',
        feedUrl,
        title,
        author,
        artworkUrl,
        podcastIndexId,
        page,
        limit,
      });

      if (!payload) {
        res.status(404).json({ error: 'Podcast RSS feed unavailable.' });
        return;
      }
      res.setHeader('Cache-Control', 'public, max-age=900');
      res.json(payload);
    } catch {
      res.status(502).json({ error: 'Failed to load podcast episodes.' });
    }
  });

  app.get('/api/podcasts/play', async (req: Request, res: Response) => {
    try {
      const episodeId = cleanLiveInput(req.query.episodeId, 180);
      const podcastId = cleanLiveInput(req.query.podcastId, 120);
      const rawFeedUrl = cleanLiveInput(req.query.feedUrl, 2048);
      const rawAudioUrl = cleanLiveInput(req.query.audioUrl, 2048);
      const feedUrl = isSafePublicPodcastUrl(rawFeedUrl) ? rawFeedUrl : undefined;
      const candidateAudioUrl = isSafePublicPodcastUrl(rawAudioUrl) ? rawAudioUrl : undefined;
      const episodeTitle =
        cleanLiveInput(req.query.episodeTitle || req.query.title, 220) || undefined;
      const podcastTitle = cleanLiveInput(req.query.podcastTitle, 180) || undefined;
      const rawPiId = Number(req.query.podcastIndexId);
      const podcastIndexId =
        Number.isFinite(rawPiId) && rawPiId > 0 ? Math.floor(rawPiId) : undefined;
      const forceRefresh = req.query.refresh === '1' || req.query.refresh === 'true';

      if (!episodeId && !candidateAudioUrl && !feedUrl) {
        res.status(400).json({ error: 'episodeId or podcastId is required.' });
        return;
      }

      const payload = await resolvePodcastEpisodePlayUrl({
        episodeId: episodeId || 'ep-direct',
        podcastId: podcastId || 'pod-rss',
        feedUrl,
        candidateAudioUrl,
        episodeTitle,
        podcastTitle,
        podcastIndexId,
        forceRefresh,
      });

      if (!payload) {
        res.status(404).json({ error: 'No valid playable podcast audio enclosure found.' });
        return;
      }

      if (!forceRefresh) {
        res.setHeader('Cache-Control', 'public, max-age=1800');
      }
      res.json(payload);
    } catch {
      res.status(502).json({ error: 'Failed to resolve podcast episode audio.' });
    }
  });

  app.get('/api/podcasts/chapters-transcript', async (req: Request, res: Response) => {
    try {
      const episodeId = cleanLiveInput(req.query.episodeId, 180);
      const rawChapters = cleanLiveInput(req.query.chaptersUrl, 2048);
      const rawTranscript = cleanLiveInput(req.query.transcriptUrl, 2048);
      const chaptersUrl = isSafePublicPodcastUrl(rawChapters) ? rawChapters : undefined;
      const transcriptUrl = isSafePublicPodcastUrl(rawTranscript) ? rawTranscript : undefined;
      if (!episodeId) {
        res.status(400).json({ error: 'episodeId is required.' });
        return;
      }
      const payload = await getPodcastChaptersAndTranscript({
        episodeId,
        chaptersUrl,
        transcriptUrl,
      });
      res.setHeader('Cache-Control', 'public, max-age=3600');
      res.json(payload);
    } catch {
      res.json({ chapters: [], transcript: [], hasChapters: false, hasTranscript: false });
    }
  });

  app.get('/api/podcasts/stream', handlePodcastAudioStreamRequest);

  app.get('/api/podcasts/sync', async (req: Request, res: Response) => {
    const username = sanitizeBeatsUsername(req.query.username, 'Baboucarr');
    const userKey = normalizeBeatsUsernameKey(username);
    const state = await ensureStateLoaded();
    const record = state.podcastSyncByUser?.[userKey];
    const payload: PodcastUserSyncPayload = record ?? {
      username,
      followedPodcasts: [],
      continueListening: [],
      updatedAt: new Date().toISOString(),
    };
    res.json(payload);
  });

  app.post('/api/podcasts/follow', async (req: Request, res: Response) => {
    const body = req.body ?? {};
    const username = sanitizeBeatsUsername(body.username, 'Baboucarr');
    const userKey = normalizeBeatsUsernameKey(username);
    const show = sanitizePodcastShowInput(body.podcast);
    const follow = body.follow !== false;

    if (!show) {
      res.status(400).json({ error: 'Valid podcast details are required.' });
      return;
    }

    const state = await ensureStateLoaded();
    const existingMap = { ...(state.podcastSyncByUser ?? {}) };
    const current: PodcastUserSyncPayload = existingMap[userKey] ?? {
      username,
      followedPodcasts: [],
      continueListening: [],
      updatedAt: new Date().toISOString(),
    };

    const filtered = current.followedPodcasts.filter(
      (p) => p.id !== show.id && p.feedUrl !== show.feedUrl
    );
    const nextFollowed = follow ? [show, ...filtered].slice(0, 120) : filtered;

    const updatedUser: PodcastUserSyncPayload = {
      ...current,
      username,
      followedPodcasts: nextFollowed,
      updatedAt: new Date().toISOString(),
    };
    existingMap[userKey] = updatedUser;

    await persistState({
      ...state,
      podcastSyncByUser: existingMap,
    });
    res.json(updatedUser);
  });

  app.post('/api/podcasts/progress', async (req: Request, res: Response) => {
    const body = req.body ?? {};
    const username = sanitizeBeatsUsername(body.username, 'Baboucarr');
    const userKey = normalizeBeatsUsernameKey(username);
    const episode = sanitizePodcastEpisodeInput(body.episode);
    if (!episode) {
      res.status(400).json({ error: 'Valid episode payload is required.' });
      return;
    }

    const positionSec = Math.max(0, Math.floor(Number(body.positionSec) || 0));
    const durationSec = Math.max(
      episode.durationSec,
      Math.floor(Number(body.durationSec) || 0)
    );

    const state = await ensureStateLoaded();
    const existingMap = { ...(state.podcastSyncByUser ?? {}) };
    const current: PodcastUserSyncPayload = existingMap[userKey] ?? {
      username,
      followedPodcasts: [],
      continueListening: [],
      updatedAt: new Date().toISOString(),
    };

    const filtered = current.continueListening.filter(
      (item) => item.episode.id !== episode.id && item.episode.audioUrl !== episode.audioUrl
    );

    // If finished (>= 97% with duration known), remove from Continue Listening
    const isFinished = durationSec > 60 && positionSec >= durationSec * 0.97;
    const entry: PodcastContinueItem | null = isFinished
      ? null
      : {
          episode: { ...episode, durationSec },
          positionSec,
          durationSec,
          updatedAt: new Date().toISOString(),
        };

    const nextContinue = entry ? [entry, ...filtered].slice(0, 40) : filtered;
    const updatedUser: PodcastUserSyncPayload = {
      ...current,
      username,
      continueListening: nextContinue,
      updatedAt: new Date().toISOString(),
    };
    existingMap[userKey] = updatedUser;

    await persistState({
      ...state,
      podcastSyncByUser: existingMap,
    });
    res.json(updatedUser);
  });

  app.post('/api/podcasts/clips', async (req: Request, res: Response) => {
    const body = req.body ?? {};
    const episode = sanitizePodcastEpisodeInput(body.episode);
    if (!episode) {
      res.status(400).json({ error: 'Valid podcast episode is required to create a clip.' });
      return;
    }

    const startSec = Math.max(0, Math.floor(Number(body.startSec) || 0));
    const rawEnd = Math.floor(Number(body.endSec) || startSec + 30);
    const endSec = Math.max(startSec + 5, Math.min(startSec + 120, rawEnd));
    const createdBy = sanitizeBeatsUsername(body.username, 'Baboucarr');

    const id = `clip-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
    const clip: PodcastClipItem = {
      id,
      episodeId: episode.id,
      podcastId: episode.podcastId,
      podcastTitle: episode.podcastTitle,
      podcastAuthor: episode.podcastAuthor,
      episodeTitle: episode.title,
      artworkUrl: episode.artworkUrl || episode.podcastArtworkUrl,
      audioUrl: episode.audioUrl,
      feedUrl: episode.feedUrl || undefined,
      startSec,
      endSec,
      createdBy,
      createdAt: new Date().toISOString(),
    };

    const state = await ensureStateLoaded();
    const clipsMap: Record<string, PodcastClipItem> = { ...(state.podcastClips ?? {}) };
    clipsMap[id] = clip;

    // Bound stored clips to most recent 300
    const entries = Object.entries(clipsMap).sort((a, b) =>
      b[1].createdAt.localeCompare(a[1].createdAt)
    );
    const boundedClips = Object.fromEntries(entries.slice(0, 300));

    await persistState({
      ...state,
      podcastClips: boundedClips,
    });

    res.status(201).json({ clip });
  });

  app.get('/api/podcasts/clips/:id', async (req: Request, res: Response) => {
    const id = cleanLiveInput(req.params.id, 64);
    if (!id) {
      res.status(400).json({ error: 'Invalid clip id.' });
      return;
    }
    const state = await ensureStateLoaded();
    const clip = state.podcastClips?.[id];
    if (!clip) {
      res.status(404).json({ error: 'Podcast clip not found.' });
      return;
    }
    res.json({ clip });
  });

  // ============================================================================
  // BEATS VIBE LAB — Infinite Live Mix, Taste Learning, Profile Sync & Sharing
  // ============================================================================
  app.get('/api/vibe', async (req: Request, res: Response) => {
    try {
      const sliders = clampVibeSliders({
        energy: req.query.energy,
        chill: req.query.chill,
        hype: req.query.hype,
        focus: req.query.focus,
        mood: req.query.mood,
      });
      const seed = typeof req.query.seed === 'string' ? req.query.seed.slice(0, 40) : undefined;
      const limit = Math.max(5, Math.min(30, Number(req.query.limit ?? 20) || 20));
      const excludeRaw = typeof req.query.exclude === 'string' ? req.query.exclude : '';
      const excludeIds = excludeRaw
        ? excludeRaw
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean)
            .slice(0, 200)
        : [];

      const usernameRaw = typeof req.query.username === 'string' ? req.query.username.trim() : '';
      const userKey = usernameRaw ? normalizeBeatsUsernameKey(usernameRaw) : '';
      const state = await ensureStateLoaded();
      const userProfile = userKey ? state.vibeProfilesByUser?.[userKey] : undefined;

      const mix = await generateVibeMix({
        sliders,
        seed,
        excludeIds,
        limit,
        learnedWeights: userProfile?.learnedWeights,
      });

      res.setHeader('Cache-Control', 'no-store');
      res.json(mix);
    } catch {
      res.status(500).json({ error: 'Unable to generate Vibe Lab mix right now.' });
    }
  });

  app.get('/api/vibe/profile', async (req: Request, res: Response) => {
    const username = sanitizeBeatsUsername(String(req.query.username ?? ''));
    const userKey = normalizeBeatsUsernameKey(username || 'guest');
    const state = await ensureStateLoaded();
    const existing = state.vibeProfilesByUser?.[userKey];
    const profile = existing
      ? sanitizeVibeLabProfile(username || existing.username, existing, existing)
      : sanitizeVibeLabProfile(username || 'guest', {});
    res.json({ profile });
  });

  app.post('/api/vibe/profile', async (req: Request, res: Response) => {
    const body = (req.body ?? {}) as Record<string, unknown>;
    const username = sanitizeBeatsUsername(String(body.username ?? ''));
    const userKey = normalizeBeatsUsernameKey(username || 'guest');
    const state = await ensureStateLoaded();
    const existing = state.vibeProfilesByUser?.[userKey];
    const nextProfile = sanitizeVibeLabProfile(username || 'guest', body.profile ?? body, existing);

    const nextMap = {
      ...(state.vibeProfilesByUser ?? {}),
      [userKey]: nextProfile,
    };

    await persistState({
      ...state,
      vibeProfilesByUser: nextMap,
    });

    res.json({ profile: nextProfile });
  });

  app.post('/api/vibe/learn', async (req: Request, res: Response) => {
    const body = (req.body ?? {}) as Record<string, unknown>;
    const style = sanitizeStyleBucketKey(body.style);
    const signal = body.signal === 'skip' ? 'skip' : body.signal === 'boost' ? 'boost' : null;
    if (!style || !signal) {
      res.status(400).json({ error: 'Valid style and signal ("skip" or "boost") are required.' });
      return;
    }

    const username = sanitizeBeatsUsername(String(body.username ?? ''));
    const userKey = normalizeBeatsUsernameKey(username || 'guest');
    const state = await ensureStateLoaded();
    const existing =
      state.vibeProfilesByUser?.[userKey] ?? sanitizeVibeLabProfile(username || 'guest', {});

    const updatedWeights = applyLearningSignal(existing.learnedWeights, style, signal);
    const nextProfile: VibeLabUserProfile = {
      ...existing,
      learnedWeights: updatedWeights,
      skipCount: existing.skipCount + (signal === 'skip' ? 1 : 0),
      boostCount: existing.boostCount + (signal === 'boost' ? 1 : 0),
      updatedAt: new Date().toISOString(),
    };

    await persistState({
      ...state,
      vibeProfilesByUser: {
        ...(state.vibeProfilesByUser ?? {}),
        [userKey]: nextProfile,
      },
    });

    res.json({
      learnedWeights: nextProfile.learnedWeights,
      skipCount: nextProfile.skipCount,
      boostCount: nextProfile.boostCount,
    });
  });

  app.post('/api/vibe/share', async (req: Request, res: Response) => {
    const body = (req.body ?? {}) as Record<string, unknown>;
    const state = await ensureStateLoaded();
    const sharesMap: Record<string, SharedVibeSnapshot> = { ...(state.sharedVibes ?? {}) };

    let code = createShareCode();
    let attempts = 0;
    while (sharesMap[code] && attempts < 6) {
      code = createShareCode();
      attempts += 1;
    }

    const snapshot = sanitizeSharedVibeSnapshot({
      code,
      name: body.name,
      sliders: body.sliders,
      background: body.background,
      coverUrls: body.coverUrls,
      createdBy: sanitizeBeatsUsername(String(body.createdBy ?? body.username ?? '')) || 'Listener',
    });

    sharesMap[code] = snapshot;
    const bounded = Object.fromEntries(
      Object.entries(sharesMap)
        .sort((a, b) => b[1].createdAt.localeCompare(a[1].createdAt))
        .slice(0, 400)
    );

    await persistState({
      ...state,
      sharedVibes: bounded,
    });

    res.status(201).json({
      code,
      path: `/vibe/${code}`,
      share: snapshot,
    });
  });

  app.get('/api/vibe/share/:code', async (req: Request, res: Response) => {
    const code = String(req.params.code ?? '').trim();
    if (!isValidShareCode(code)) {
      res.status(400).json({ error: 'Invalid shared vibe code.' });
      return;
    }
    const state = await ensureStateLoaded();
    const share = state.sharedVibes?.[code];
    if (!share) {
      res.status(404).json({ error: 'Shared vibe not found.' });
      return;
    }
    res.json({ share });
  });

  // ============================================================================
  // BEATS AUDIOBOOKS — LibriVox + Gutendex + Open Library + Internet Archive
  // ============================================================================
  app.get('/api/audiobooks/home', async (req: Request, res: Response) => {
    const language = normalizeAudiobookLanguage(req.query.language);
    try {
      const payload = await getAudiobookHome(language);
      res.setHeader('Cache-Control', 'public, max-age=300');
      res.json(payload);
    } catch {
      res.status(500).json({ error: 'Unable to load audiobooks right now.' });
    }
  });

  app.get('/api/audiobooks/languages', async (req: Request, res: Response) => {
    const extraLang = req.query.language
      ? normalizeAudiobookLanguage(req.query.language)
      : undefined;
    try {
      const counts = await getAudiobookLanguageCounts(extraLang);
      res.setHeader('Cache-Control', 'public, max-age=600');
      res.json({
        top: AUDIOBOOK_TOP_LANGUAGES,
        all: AUDIOBOOK_ALL_LANGUAGES,
        counts,
      });
    } catch {
      res.status(500).json({ error: 'Unable to load audiobook languages right now.' });
    }
  });

  app.get('/api/audiobooks/categories', async (req: Request, res: Response) => {
    const rawCat = String(req.query.category ?? 'classics').trim().toLowerCase();
    if (!isValidAudiobookCategory(rawCat)) {
      res.status(400).json({ error: 'Invalid audiobook category.' });
      return;
    }
    const language = normalizeAudiobookLanguage(req.query.language);
    const page = Math.max(1, Math.min(25, Number(req.query.page ?? 1) || 1));
    const limit = Math.max(10, Math.min(30, Number(req.query.limit ?? 20) || 20));
    try {
      const payload = await getAudiobooksByCategory({ category: rawCat, page, limit, language });
      res.setHeader('Cache-Control', 'public, max-age=300');
      res.json(payload);
    } catch {
      res.status(500).json({ error: 'Unable to load category audiobooks right now.' });
    }
  });

  app.get('/api/audiobooks/search', async (req: Request, res: Response) => {
    const q = String(req.query.q ?? '').trim().slice(0, 100);
    const language = normalizeAudiobookLanguage(req.query.language);
    const page = Math.max(1, Math.min(15, Number(req.query.page ?? 1) || 1));
    const limit = Math.max(10, Math.min(30, Number(req.query.limit ?? 20) || 20));
    try {
      const payload = await searchAudiobooks({ query: q, page, limit, language });
      res.setHeader('Cache-Control', 'public, max-age=300');
      res.json(payload);
    } catch {
      res.status(500).json({ error: 'Unable to search audiobooks right now.' });
    }
  });

  app.get('/api/audiobooks/learn-text', async (req: Request, res: Response) => {
    const bookId = String(req.query.bookId ?? '').trim();
    if (!isValidAudiobookId(bookId)) {
      res.status(400).json({ error: 'Invalid audiobook ID.' });
      return;
    }
    const rawTarget = req.query.targetLang ?? req.query.targetLanguage ?? 'English';
    const targetLanguage = normalizeAudiobookLanguage(rawTarget);
    try {
      const payload = await getAudiobookLearnText({ bookId, targetLanguage });
      res.setHeader('Cache-Control', 'public, max-age=300');
      res.json(payload);
    } catch {
      res.status(500).json({
        available: false,
        bookId,
        audioLanguage: 'Unknown',
        textLanguage: targetLanguage,
        chapters: [],
        reason: 'Text not available, audio only',
        cached: false,
        elapsedMs: 0,
      });
    }
  });

  app.get('/api/audiobooks/translate-word', async (req: Request, res: Response) => {
    const word = String(req.query.word ?? '').trim().slice(0, 48);
    if (!word) {
      res.status(400).json({ error: 'Word is required.' });
      return;
    }
    const fromLang = String(req.query.from ?? 'fr').trim().slice(0, 24);
    const toLang = String(req.query.to ?? 'en').trim().slice(0, 24);
    try {
      const payload = await translateAudiobookWord({ word, fromLang, toLang });
      res.setHeader('Cache-Control', 'public, max-age=3600');
      res.json(payload);
    } catch {
      res.status(500).json({ error: 'Unable to translate word right now.' });
    }
  });

  app.get('/api/audiobooks/sync', async (req: Request, res: Response) => {
    const username = sanitizeBeatsUsername(String(req.query.username ?? ''));
    const userKey = normalizeBeatsUsernameKey(username || 'guest');
    const state = await ensureStateLoaded();
    const existing = state.audiobookSyncByUser?.[userKey];
    const sync = sanitizeAudiobookSyncPayload(username || existing?.username || 'guest', existing ?? {}, existing);
    res.json({ sync });
  });

  app.post('/api/audiobooks/sync', async (req: Request, res: Response) => {
    const body = (req.body ?? {}) as Record<string, unknown>;
    const username = sanitizeBeatsUsername(String(body.username ?? ''));
    const userKey = normalizeBeatsUsernameKey(username || 'guest');
    const state = await ensureStateLoaded();
    const existing = state.audiobookSyncByUser?.[userKey];
    const nextSync = sanitizeAudiobookSyncPayload(username || 'guest', body.sync ?? body, existing);

    await persistState({
      ...state,
      audiobookSyncByUser: {
        ...(state.audiobookSyncByUser ?? {}),
        [userKey]: nextSync,
      },
    });

    res.json({ sync: nextSync });
  });

  // Strictly allowlisted Internet Archive / LibriVox MP3 range-stream pass-through
  // Never stores or hosts MP3 files on ANIBEATS server; enables fast range seeking + CORS-clean offline caching
  app.get('/api/audiobooks/stream', async (req: Request, res: Response) => {
    const rawUrl = String(req.query.url ?? '').trim();
    const initialUrl = isAllowedAudiobookStreamUrl(rawUrl);
    if (!initialUrl) {
      res.status(400).json({ error: 'Only public-domain Internet Archive / LibriVox audio URLs are permitted.' });
      return;
    }

    try {
      const rangeHeader = typeof req.headers.range === 'string' ? req.headers.range : undefined;
      let currentUrl = initialUrl;
      let upstream: globalThis.Response | null = null;

      // Manually follow up to 4 redirects, re-validating every hop against the Archive/LibriVox allowlist
      for (let hop = 0; hop < 4; hop += 1) {
        const headers: Record<string, string> = {
          'User-Agent': 'ANIBEATS-Audiobooks/1.0 (+https://librivox.org)',
          Accept: 'audio/mpeg, audio/*;q=0.9, */*;q=0.5',
        };
        if (rangeHeader) headers.Range = rangeHeader;

        const attempt = await fetch(currentUrl.toString(), {
          headers,
          redirect: 'manual',
          signal: AbortSignal.timeout(15000),
        });

        if (attempt.status >= 300 && attempt.status < 400) {
          const location = attempt.headers.get('location');
          if (!location) break;
          const nextUrl = isAllowedAudiobookStreamUrl(new URL(location, currentUrl).toString());
          if (!nextUrl) {
            res.status(403).json({ error: 'Blocked redirect outside public-domain Archive hosts.' });
            return;
          }
          currentUrl = nextUrl;
          continue;
        }
        upstream = attempt;
        break;
      }

      if (!upstream || (!upstream.ok && upstream.status !== 206) || !upstream.body) {
        res.status(502).json({ error: 'Unable to stream chapter from Internet Archive.' });
        return;
      }

      const contentType = upstream.headers.get('content-type') || 'audio/mpeg';
      res.status(upstream.status);
      res.setHeader('Content-Type', contentType.includes('audio') ? contentType : 'audio/mpeg');
      const contentLength = upstream.headers.get('content-length');
      if (contentLength) res.setHeader('Content-Length', contentLength);
      const contentRange = upstream.headers.get('content-range');
      if (contentRange) res.setHeader('Content-Range', contentRange);
      res.setHeader('Accept-Ranges', 'bytes');
      res.setHeader('Cache-Control', 'public, max-age=86400');

      const nodeStream = Readable.fromWeb(upstream.body as unknown as NodeWebReadableStream);
      req.on('close', () => {
        nodeStream.destroy();
      });
      nodeStream.on('error', () => {
        if (!res.headersSent) res.status(502).end();
        else res.end();
      });
      nodeStream.pipe(res);
    } catch {
      if (!res.headersSent) {
        res.status(502).json({ error: 'Audiobook stream timed out.' });
      }
    }
  });

  // Legal New Bestsellers endpoints (discovery + official previews + library borrow + original 10-min summaries; cached 24h in Redis)
  app.get('/api/audiobooks/bestsellers', async (_req: Request, res: Response) => {
    try {
      const bestsellers = await getTrendingBestsellers();
      res.setHeader('Cache-Control', 'public, max-age=300');
      res.json({ bestsellers, total: bestsellers.length });
    } catch {
      res.status(500).json({ error: 'Unable to load trending bestsellers right now.' });
    }
  });

  app.get('/api/audiobooks/bestsellers/:id', async (req: Request, res: Response) => {
    const id = String(req.params.id ?? '').trim().slice(0, 80);
    if (!id) {
      res.status(400).json({ error: 'Invalid bestseller ID.' });
      return;
    }
    try {
      const bestseller = await getBestsellerById(id);
      if (!bestseller) {
        res.status(404).json({ error: 'Bestseller not found.' });
        return;
      }
      res.setHeader('Cache-Control', 'public, max-age=300');
      res.json({ bestseller });
    } catch {
      res.status(500).json({ error: 'Unable to load bestseller details right now.' });
    }
  });

  app.get('/api/audiobooks/:id', async (req: Request, res: Response) => {
    const id = String(req.params.id ?? '').trim();
    if (!isValidAudiobookId(id)) {
      res.status(400).json({ error: 'Invalid audiobook ID.' });
      return;
    }
    try {
      const book = await getAudiobookDetail(id);
      if (!book) {
        res.status(404).json({ error: 'Audiobook not found.' });
        return;
      }
      res.setHeader('Cache-Control', 'public, max-age=300');
      res.json({ book });
    } catch {
      res.status(500).json({ error: 'Unable to load audiobook chapters right now.' });
    }
  });

  // Vite middleware in dev, static dist in production
  if (process.env.NODE_ENV === 'production') {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    app.get('/sw.js', (_req, res, next) => {
      res.setHeader('Cache-Control', 'no-store');
      next();
    });
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  // Daily BEATS Leaderboard automatic check once per hour (rolls over when UTC date advances)
  setInterval(() => {
    void ensureStateLoaded()
      .then((state) => {
        const check = ensureDailyBeatsLeaderboardFresh(
          state.beatsRewards ?? createDefaultBeatsRewardsState()
        );
        if (check.changed) {
          return persistState({ ...state, beatsRewards: check.rewards });
        }
        return undefined;
      })
      .catch(() => {});
  }, 60 * 60 * 1000);

  app.listen(port, '0.0.0.0', () => {
    console.log(`ANIBEATS server running on http://localhost:${port}`);
    void getNewReleasesCatalog({ page: 1, limit: 20 }).catch(() => {});
    void warmVibeLabPoolsInBackground().catch(() => {});
    void getAudiobookHome().catch(() => {});
  });
}

startServer().catch((err) => {
  console.error('Failed to start ANIBEATS server:', err);
  process.exit(1);
});
