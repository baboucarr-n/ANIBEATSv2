import type {
  BeatsRankBadge,
  BeatsRankInfo,
  BeatsRankTier,
  BeatsRankTitle,
} from '../types/beatsRewards';

export const BEATS_USERNAME_STORAGE_KEY = 'anibeats_pop_username_v1';

export const BEATS_POINT_VALUES = {
  listen: 1,
  video: 1,
  pop: 2,
  approved_upload: 10,
} as const;

export interface BeatsRankCatalogEntry {
  tier: BeatsRankTier;
  title: BeatsRankTitle;
  badge: BeatsRankBadge;
  rangeLabel: string;
  minPoints: number;
  maxPoints: number | null;
  perkSummary: string;
}

export const BEATS_RANKS_CATALOG: BeatsRankCatalogEntry[] = [
  {
    tier: 'newcomer',
    title: 'Newcomer',
    badge: 'Fresh face',
    rangeLabel: '0–99 pts',
    minPoints: 0,
    maxPoints: 99,
    perkSummary: 'Track listens, video watches, POPs, and approved uploads on BEATS.',
  },
  {
    tier: 'rising_star',
    title: 'Rising Star',
    badge: 'Star',
    rangeLabel: '100–499 pts',
    minPoints: 100,
    maxPoints: 499,
    perkSummary: "Star badge + your POPs rank higher in What's Popping.",
  },
  {
    tier: 'music_legend',
    title: 'Music Legend',
    badge: 'Legend',
    rangeLabel: '500+ pts',
    minPoints: 500,
    maxPoints: null,
    perkSummary: 'Legend badge + gold name + custom funny Digital Certificate.',
  },
];

export function sanitizeBeatsUsername(raw: unknown, fallback = 'Baboucarr'): string {
  const cleaned = String(raw ?? '')
    .replace(/[\u0000-\u001F\u007F]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 32);
  return cleaned || fallback;
}

export function normalizeBeatsUsernameKey(raw: unknown): string {
  return sanitizeBeatsUsername(raw).toLowerCase();
}

export function getBeatsRankInfo(rawPoints: number): BeatsRankInfo {
  const points = Number.isFinite(rawPoints) ? Math.max(0, Math.floor(rawPoints)) : 0;

  if (points >= 500) {
    return {
      tier: 'music_legend',
      title: 'Music Legend',
      badge: 'Legend',
      minPoints: 500,
      maxPoints: null,
      nextRankTitle: null,
      nextRankMinPoints: null,
      pointsToNextRank: 0,
      progressPercent: 100,
      isGoldName: true,
      popsShowHigher: true,
      hasCertificate: true,
      perkSummary: 'Gold name + Legend badge + higher What\'s Popping placement + Digital Certificate.',
    };
  }

  if (points >= 100) {
    const progressPercent = Math.min(100, Math.max(0, Math.round(((points - 100) / 400) * 100)));
    return {
      tier: 'rising_star',
      title: 'Rising Star',
      badge: 'Star',
      minPoints: 100,
      maxPoints: 499,
      nextRankTitle: 'Music Legend',
      nextRankMinPoints: 500,
      pointsToNextRank: 500 - points,
      progressPercent,
      isGoldName: false,
      popsShowHigher: true,
      hasCertificate: false,
      perkSummary: 'Star badge + your POPs show higher in What\'s Popping.',
    };
  }

  const progressPercent = Math.min(100, Math.max(0, Math.round((points / 100) * 100)));
  return {
    tier: 'newcomer',
    title: 'Newcomer',
    badge: 'Fresh face',
    minPoints: 0,
    maxPoints: 99,
    nextRankTitle: 'Rising Star',
    nextRankMinPoints: 100,
    pointsToNextRank: 100 - points,
    progressPercent,
    isGoldName: false,
    popsShowHigher: false,
    hasCertificate: false,
    perkSummary: 'Earn 100 points to unlock Rising Star & higher What\'s Popping placement.',
  };
}

export function getPoppingTierPriority(tier?: BeatsRankTier | null): number {
  if (tier === 'music_legend') return 2;
  if (tier === 'rising_star') return 1;
  return 0;
}

export function formatUtcDayKey(date: Date = new Date()): string {
  return date.toISOString().slice(0, 10);
}

export function getNextUtcMidnightIso(date: Date = new Date()): string {
  const next = new Date(
    Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate() + 1, 0, 0, 0, 0)
  );
  return next.toISOString();
}
