import type { BeatsRoomKey } from '../data/beatsRoomsData';

export type LiveVibeTag = 'Chill' | 'Hype' | 'Soul' | 'Night Drive' | 'Golden Hour';

export type LiveSourceProvider =
  | 'lastfm'
  | 'deezer'
  | 'itunes'
  | 'audius'
  | 'ytmusic'
  | 'jamendo'
  | 'curated';

export interface LiveBeatsSong {
  id: string;
  title: string;
  artist: string;
  cover_url: string;
  room: BeatsRoomKey;
  vibe: LiveVibeTag;
  audio_url?: string;
  preview_url?: string;
  youtube_id?: string;
  youtube_id_alts?: string[];
  spotify_url?: string;
  credit?: string;
  sourceProvider: LiveSourceProvider;
  rankScore: number;
  durationSec?: number;
  isFreeLibraryPocket?: boolean;
  downloadAllowed?: boolean;
  downloadUrl?: string;
  inDb?: boolean;
  mbid?: string;
  artistMbid?: string;
  listensThisWeek?: number;
  similarArtists?: string[];
  releaseDate?: string;
}

export interface PrdArtistInsight {
  id: string;
  name: string;
  artistMbid?: string;
  listensThisWeek: number;
  similarArtists: string[];
}

export interface ListenBrainzInsightsPayload {
  updatedAt: string;
  cacheBackend: 'redis' | 'memory-disk-24h';
  ttlSeconds: number;
  prdArtistsByKey: Record<string, PrdArtistInsight>;
  similarArtistsByName: Record<string, string[]>;
  weeklyListensByArtist: Record<string, number>;
}

export interface LiveTrendingPageResponse {
  songs: LiveBeatsSong[];
  page: number;
  limit: number;
  total: number;
  totalPages: number;
  updatedAt: string;
  updatedAgoLabel: string;
  sourcesActive: string[];
  staleFromCache: boolean;
  roomCoversByRoom?: Partial<Record<BeatsRoomKey, string[]>>;
}

export interface LiveRoomSongsResponse {
  room: BeatsRoomKey;
  songs: LiveBeatsSong[];
  page: number;
  limit: number;
  total: number;
  totalPages: number;
  updatedAt: string;
}

export interface LiveSearchResponse {
  query: string;
  room: BeatsRoomKey | 'all';
  songs: LiveBeatsSong[];
  page: number;
  limit: number;
  total: number;
  totalPages: number;
  hasMore?: boolean;
  fromLiveYtMusic: boolean;
  sourcesUsed?: string[];
  elapsedMs: number;
}

export interface NewReleasesPageResponse {
  songs: LiveBeatsSong[];
  page: number;
  limit: number;
  total: number;
  totalPages: number;
  hasMore: boolean;
  updatedAt: string;
  updatedAgoLabel: string;
  dateKey: string;
  sourcesActive: string[];
}

export interface LyricsLine {
  timeMs: number | null;
  text: string;
}

export interface LyricsResponse {
  found: boolean;
  synced: boolean;
  source: 'lrclib' | 'ytmusic' | 'genius' | 'none';
  sourceLabel: string;
  matchedTitle: string;
  matchedArtist: string;
  lines: LyricsLine[];
  plainText: string;
}

export interface LivePaginatedSongsResponse {
  songs: LiveBeatsSong[];
  page: number;
  limit: number;
  total: number;
  totalPages: number;
  updatedAt: string;
  updatedAgoLabel?: string;
  room?: BeatsRoomKey;
}

export interface PopBatchItem {
  trackKey: string;
  roomKey: string;
  roomTitle: string;
  title: string;
  artist: string;
  note?: string;
  spotifyUrl?: string;
  youtubeVideoId?: string;
  mp3Url?: string;
  previewUrl?: string;
  coverImage?: string;
  sourceProvider?: LiveSourceProvider;
  saveToDb?: boolean;
  song?: LiveBeatsSong;
}

