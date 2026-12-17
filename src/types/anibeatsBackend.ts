export type BackendUserRole = 'USER' | 'ADMIN';

export interface BackendUser {
  id: string;
  username: string;
  email: string;
  role: BackendUserRole;
  avatarUrl?: string | null;
  displayName?: string | null;
  createdAt: string;
}

export interface AuthResponse {
  accessToken: string;
  refreshToken: string;
  tokenType: string;
  expiresIn: number;
  user: BackendUser;
}

export interface PageResponse<T> {
  items: T[];
  page: number;
  size: number;
  totalElements: number;
  totalPages: number;
  hasNext: boolean;
  hasPrevious: boolean;
}

export interface LikedSongDto {
  id: string;
  songTitle: string;
  artist: string;
  coverUrl: string | null;
  previewUrl: string | null;
  fullUrl: string | null;
  createdAt: string;
}

export interface PlaylistSummaryDto {
  id: string;
  name: string;
  songCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface PlaylistSongDto {
  id: string;
  songTitle: string;
  artist: string;
  coverUrl: string | null;
  createdAt: string;
}

export interface PlaylistDetailDto {
  id: string;
  name: string;
  createdAt: string;
  updatedAt: string;
  songs: PlaylistSongDto[];
}

export interface PopDto {
  id: string;
  username: string;
  songTitle: string;
  artist: string;
  createdAt: string;
}

export interface PopCreateDto {
  id: string;
  username: string;
  songTitle: string;
  artist: string;
  createdAt: string;
  popCount: number;
}

export interface ApiErrorDto {
  timestamp?: string;
  status?: number;
  error?: string;
  message?: string;
  fieldErrors?: Record<string, string>;
}

export interface SignupPayload {
  username: string;
  email: string;
  password: string;
}

export interface LoginPayload {
  email: string;
  password: string;
}

export interface LikeSongPayload {
  songTitle: string;
  artist: string;
  coverUrl?: string;
  previewUrl?: string;
  fullUrl?: string;
}

export interface AddPlaylistSongPayload {
  songTitle: string;
  artist: string;
  coverUrl?: string;
}

export interface CreatePopPayload {
  songTitle: string;
  artist: string;
}

export interface SongMetadataInput {
  songTitle: string;
  artist: string;
  coverUrl?: string | null;
  previewUrl?: string | null;
  fullUrl?: string | null;
}
