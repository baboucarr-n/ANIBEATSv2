export type BeatsRankTier = 'newcomer' | 'rising_star' | 'music_legend';

export type BeatsRankTitle = 'Newcomer' | 'Rising Star' | 'Music Legend';

export type BeatsRankBadge = 'Fresh face' | 'Star' | 'Legend';

export type BeatsActivityType = 'listen' | 'video' | 'pop' | 'approved_upload';

export interface BeatsRankInfo {
  tier: BeatsRankTier;
  title: BeatsRankTitle;
  badge: BeatsRankBadge;
  minPoints: number;
  maxPoints: number | null;
  nextRankTitle: BeatsRankTitle | null;
  nextRankMinPoints: number | null;
  pointsToNextRank: number;
  progressPercent: number;
  isGoldName: boolean;
  popsShowHigher: boolean;
  hasCertificate: boolean;
  perkSummary: string;
}

export interface BeatsUserRewardProfile {
  username: string;
  normalizedUsername: string;
  points: number;
  listensCount: number;
  videosCount: number;
  popsCount: number;
  approvedUploadsCount: number;
  rank: BeatsRankInfo;
  certificateIssuedAt: string | null;
  certificateSerial: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface BeatsLeaderboardEntry {
  position: number;
  username: string;
  points: number;
  uploadsCount: number;
  listensCount: number;
  videosCount: number;
  popsCount: number;
  rankTier: BeatsRankTier;
  rankTitle: BeatsRankTitle;
  rankBadge: BeatsRankBadge;
  isGoldName: boolean;
  popsShowHigher: boolean;
  hasCertificate: boolean;
  dailyDelta: number | null;
  isNewToday: boolean;
  updatedAt: string;
}

export interface BeatsLeaderboardResponse {
  dateKey: string;
  dailyUpdatedAt: string;
  nextDailyUpdateAt: string;
  totalTrackedUsers: number;
  liveTop10: BeatsLeaderboardEntry[];
  dailyTop10: BeatsLeaderboardEntry[];
  currentUserProfile: BeatsUserRewardProfile | null;
}

export interface BeatsPopRankMeta {
  rankTier?: BeatsRankTier;
  rankTitle?: BeatsRankTitle;
  rankBadge?: BeatsRankBadge;
  isGoldName?: boolean;
  isBoostedInPopping?: boolean;
}
