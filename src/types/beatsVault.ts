import type { BeatsRoomKey } from '../data/beatsRoomsData';
import type { LiveBeatsSong, LiveVibeTag } from './beatsLive';

export type VaultPlatform = 'spotify' | 'apple';

export type VaultSubVibeKey =
  | 'hits-global'
  | 'hits-new'
  | 'hits-today'
  | 'rnb-2026'
  | 'rnb-modern'
  | 'rnb-soul'
  | 'rnb-slow'
  | 'rnb-love'
  | 'rnb-neosoul'
  | 'rnb-workout'
  | 'rnb-latenight'
  | 'rnb-00s'
  | 'rnb-new'
  | 'rap-caviar'
  | 'rap-2026'
  | 'rap-drill'
  | 'rap-trap'
  | 'rap-oldschool'
  | 'rap-conscious'
  | 'rap-workout'
  | 'rap-latenight'
  | 'rap-underground'
  | 'rap-new'
  | 'afrobeats-hits'
  | 'afrobeats-alts'
  | 'amapiano'
  | 'latin'
  | 'throwback-80s'
  | 'throwback-90s'
  | 'throwback-00s'
  | 'throwback-10s'
  | 'focus-piano'
  | 'focus-ambient'
  | 'study-beats'
  | 'study-instrumental'
  | 'lofi'
  | 'chill-pop'
  | 'chill-rnb'
  | 'sleep'
  | 'sing-along'
  | 'indie'
  | 'acoustic'
  | 'lounge'
  | 'party';

export interface VaultSeedTrack {
  title: string;
  artist: string;
  vibe?: LiveVibeTag;
  room?: BeatsRoomKey;
}

export interface VaultPlaylistDefinition {
  id: string;
  categoryId: string;
  categoryName: string;
  platform: VaultPlatform;
  order: number;
  name: string;
  vibeTag: string;
  curator: 'Spotify' | 'Apple Music';
  gradientCss: string;
  targetTrackCount: number; // 40 for normal playlists, 15 for Study / Focus / Sleep
  defaultRoom: BeatsRoomKey;
  defaultVibe: LiveVibeTag;
  subVibes: VaultSubVibeKey[];
  requirePianoTitle?: boolean;
  exampleArtists: [string, string, string];
  anchorArtists?: string[];
}

export interface VaultCategoryDefinition {
  id: string;
  platform: VaultPlatform;
  order: number;
  name: string;
  vibeTag: string;
  gradientCss: string;
  playlistCountLabel: string;
  playlists: VaultPlaylistDefinition[];
}

export interface VaultPlaylistSummary {
  id: string;
  categoryId: string;
  categoryName: string;
  platform: VaultPlatform;
  order: number;
  name: string;
  vibeTag: string;
  curator: 'Spotify' | 'Apple Music';
  gradientCss: string;
  coverImages: string[];
  trackCount: number;
  trackCountLabel: string;
  exampleArtists: [string, string, string];
}

export interface VaultCategorySummary {
  id: string;
  platform: VaultPlatform;
  order: number;
  name: string;
  vibeTag: string;
  gradientCss: string;
  coverImages: string[];
  playlistCountLabel: string;
  playlists: VaultPlaylistSummary[];
}

export interface VaultHomeResponse {
  updatedAt: string;
  cacheBackend: 'redis' | 'memory-disk-24h';
  ttlSeconds: number;
  spotifyCategories: VaultCategorySummary[];
  appleCategories: VaultCategorySummary[];
}

export interface VaultPlaylistDetailResponse {
  updatedAt: string;
  playlist: VaultPlaylistSummary;
  tracks: LiveBeatsSong[];
}
