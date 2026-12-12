import type { BeatsPopRankMeta } from './beatsRewards';

export type FreeLibrarySource = 'jamendo' | 'audius';

export interface JamendoTrack {
  id: string;
  source?: FreeLibrarySource;
  sourceTrackId?: string;
  title: string;
  artistId: string;
  artistName: string;
  albumName: string;
  albumId: string;
  durationSec: number;
  releasedate: string;
  imageUrl: string;
  audioUrl: string;
  downloadUrl: string;
  downloadAllowed: boolean;
  shareUrl: string;
  licenseUrl: string;
  licenseLabel: string;
  artistCredit: string;
  genres: string[];
  speed?: string;
  vocalInstrumental?: string;
}

export interface JamendoSearchResponse {
  tracks: JamendoTrack[];
  totalReturned: number;
  hasMore: boolean;
  offset: number;
  limit: number;
  sources?: {
    jamendoCount: number;
    audiusCount: number;
  };
}

export type JamendoSortOrder =
  | 'popularity_week'
  | 'popularity_total'
  | 'releasedate_desc'
  | 'relevance';

export type LibrarySidebarView = 'discover' | 'charts' | 'latest' | 'favorites';

export type AudioPlaybackStatus = 'idle' | 'loading' | 'playing' | 'paused' | 'error';
export type LibraryRepeatMode = 'off' | 'queue' | 'track';

export interface FreeLibraryPopEvent extends BeatsPopRankMeta {
  id: string;
  trackId: string;
  source?: FreeLibrarySource;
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

export interface FreeLibraryPopTrackStats {
  trackId: string;
  source?: FreeLibrarySource;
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

export interface FreeLibraryPopsResponse {
  events: FreeLibraryPopEvent[];
  counts: Record<string, number>;
  top10: FreeLibraryPopTrackStats[];
}

