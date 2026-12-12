import type { LiveBeatsSong } from './beatsLive';

export interface VibeSliders {
  energy: number; // 0-100
  chill: number; // 0-100
  hype: number; // 0-100
  focus: number; // 0-100
  mood: number; // 0 (Sad) -> 100 (Happy)
}

export type VibeBackgroundPresetId =
  | 'night-city'
  | 'rainy-window'
  | 'sunset'
  | 'forest'
  | 'neon'
  | 'space';

export type VibeStyleBucketKey =
  | 'fast-energy'
  | 'hype-rap'
  | 'chill-lofi-soul'
  | 'focus-instrumental'
  | 'sad-soul'
  | 'happy-afro-pop';

export type VibeLearnedWeights = Record<VibeStyleBucketKey, number>;

export interface SavedVibePreset {
  id: string;
  name: string;
  sliders: VibeSliders;
  background: VibeBackgroundPresetId;
  coverUrls: string[];
  createdAt: string;
  updatedAt: string;
}

export interface VibeLabRules {
  nightAutoSwitchEnabled: boolean;
  nightStartHour: number; // 0-23, default 21 (9pm)
  nightVibeName: string;
  nightVibeId?: string;
  studyModeAutoSwitchEnabled: boolean;
}

export interface VibeLabUserProfile {
  username: string;
  activeName: string;
  activeSliders: VibeSliders;
  activeBackground: VibeBackgroundPresetId;
  savedVibes: SavedVibePreset[];
  rules: VibeLabRules;
  learnedWeights: VibeLearnedWeights;
  skipCount: number;
  boostCount: number;
  updatedAt: string;
}

export interface SharedVibeSnapshot {
  code: string;
  name: string;
  sliders: VibeSliders;
  background: VibeBackgroundPresetId;
  coverUrls: string[];
  createdBy: string;
  createdAt: string;
}

export interface VibeMixSong extends LiveBeatsSong {
  vibeStyle: VibeStyleBucketKey;
  vibeStyleLabel: string;
  vibeMatchPct: number;
}

export interface VibeMixResponse {
  songs: VibeMixSong[];
  seed: string;
  nextSeed: string;
  dominantStyles: VibeStyleBucketKey[];
  sourcesActive: string[];
  elapsedMs: number;
  cached: boolean;
  learnedWeights: VibeLearnedWeights;
}

export const VIBE_STYLE_KEYS: readonly VibeStyleBucketKey[] = [
  'fast-energy',
  'hype-rap',
  'chill-lofi-soul',
  'focus-instrumental',
  'sad-soul',
  'happy-afro-pop',
] as const;

export const VIBE_STYLE_LABELS: Record<VibeStyleBucketKey, string> = {
  'fast-energy': 'Upbeat Tempo',
  'hype-rap': 'Rap & Hype',
  'chill-lofi-soul': 'Lofi & Soul',
  'focus-instrumental': 'Focus & Keys',
  'sad-soul': 'Slow Soul',
  'happy-afro-pop': 'Afro & Feel-Good',
};

export const VIBE_BACKGROUND_PRESET_IDS: readonly VibeBackgroundPresetId[] = [
  'night-city',
  'rainy-window',
  'sunset',
  'forest',
  'neon',
  'space',
] as const;

export const DEFAULT_VIBE_SLIDERS: VibeSliders = {
  energy: 65,
  chill: 45,
  hype: 55,
  focus: 30,
  mood: 62,
};

export const NIGHT_DRIVE_VIBE_SLIDERS: VibeSliders = {
  energy: 54,
  chill: 74,
  hype: 38,
  focus: 45,
  mood: 42,
};

export const STUDY_MODE_VIBE_SLIDERS: VibeSliders = {
  energy: 24,
  chill: 80,
  hype: 10,
  focus: 90,
  mood: 56,
};

export const GYM_HYPE_VIBE_SLIDERS: VibeSliders = {
  energy: 92,
  chill: 12,
  hype: 95,
  focus: 20,
  mood: 76,
};

export const DEFAULT_VIBE_LEARNED_WEIGHTS: VibeLearnedWeights = {
  'fast-energy': 1,
  'hype-rap': 1,
  'chill-lofi-soul': 1,
  'focus-instrumental': 1,
  'sad-soul': 1,
  'happy-afro-pop': 1,
};

export const DEFAULT_VIBE_RULES: VibeLabRules = {
  nightAutoSwitchEnabled: true,
  nightStartHour: 21,
  nightVibeName: 'My Night Drive',
  studyModeAutoSwitchEnabled: true,
};
