import type { BeatsPopRankMeta } from './beatsRewards';

export type RadarUploadStatus = 'pending' | 'published';

export interface OnTheRadarUploadTrack {
  id: string;
  title: string;
  artistName: string;
  submittedByUsername?: string;
  genre: string;
  durationSec: number;
  originalMusicConfirmed: boolean;
  status: RadarUploadStatus;
  coverUrl: string;
  audioUrl: string;
  artistCredit: string;
  createdAt: string;
  publishedAt?: string;
  popCount: number;
  lastPoppedAt?: string;
  lastPoppedBy?: string;
}

export interface OnTheRadarPopEvent extends BeatsPopRankMeta {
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

export interface RadarUploadsPublicResponse {
  uploads: OnTheRadarUploadTrack[];
  popEvents: OnTheRadarPopEvent[];
  top10: OnTheRadarUploadTrack[];
  counts: Record<string, number>;
}

export interface RadarUploadsAdminResponse {
  pending: OnTheRadarUploadTrack[];
  published: OnTheRadarUploadTrack[];
}

export interface RadarAdminAuthStatus {
  configured: boolean;
  mode: 'env' | 'local-hash' | 'unconfigured';
  authenticated: boolean;
}
