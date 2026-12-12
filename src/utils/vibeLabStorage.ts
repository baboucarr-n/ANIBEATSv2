import {
  DEFAULT_VIBE_LEARNED_WEIGHTS,
  DEFAULT_VIBE_RULES,
  DEFAULT_VIBE_SLIDERS,
  GYM_HYPE_VIBE_SLIDERS,
  NIGHT_DRIVE_VIBE_SLIDERS,
  STUDY_MODE_VIBE_SLIDERS,
  VIBE_BACKGROUND_PRESET_IDS,
  VIBE_STYLE_KEYS,
  type SavedVibePreset,
  type SharedVibeSnapshot,
  type VibeBackgroundPresetId,
  type VibeLabRules,
  type VibeLabUserProfile,
  type VibeLearnedWeights,
  type VibeMixResponse,
  type VibeSliders,
  type VibeStyleBucketKey,
} from '../types/vibeLab';

const VIBE_PROFILE_STORAGE_KEY = 'anibeats_vibe_lab_profile_v1';

export const STARTER_VIBE_TEMPLATES: Array<{
  id: string;
  name: string;
  sliders: VibeSliders;
  background: VibeBackgroundPresetId;
}> = [
  {
    id: 'starter-night-drive',
    name: 'My Night Drive',
    sliders: NIGHT_DRIVE_VIBE_SLIDERS,
    background: 'night-city',
  },
  {
    id: 'starter-study-rain',
    name: 'My Study Rain',
    sliders: STUDY_MODE_VIBE_SLIDERS,
    background: 'rainy-window',
  },
  {
    id: 'starter-gym-hype',
    name: 'My Gym Hype',
    sliders: GYM_HYPE_VIBE_SLIDERS,
    background: 'neon',
  },
];

function clampSlider(n: unknown, fallback = 50): number {
  const num = Number(n);
  if (!Number.isFinite(num)) return fallback;
  return Math.max(0, Math.min(100, Math.round(num)));
}

export function normalizeSlidersClient(raw: Partial<VibeSliders> | undefined): VibeSliders {
  return {
    energy: clampSlider(raw?.energy, DEFAULT_VIBE_SLIDERS.energy),
    chill: clampSlider(raw?.chill, DEFAULT_VIBE_SLIDERS.chill),
    hype: clampSlider(raw?.hype, DEFAULT_VIBE_SLIDERS.hype),
    focus: clampSlider(raw?.focus, DEFAULT_VIBE_SLIDERS.focus),
    mood: clampSlider(raw?.mood, DEFAULT_VIBE_SLIDERS.mood),
  };
}

export function normalizeBackgroundClient(raw: unknown): VibeBackgroundPresetId {
  const s = String(raw ?? '').trim().toLowerCase() as VibeBackgroundPresetId;
  return (VIBE_BACKGROUND_PRESET_IDS as readonly string[]).includes(s) ? s : 'night-city';
}

export function normalizeWeightsClient(raw: unknown): VibeLearnedWeights {
  const out: VibeLearnedWeights = { ...DEFAULT_VIBE_LEARNED_WEIGHTS };
  if (!raw || typeof raw !== 'object') return out;
  for (const key of VIBE_STYLE_KEYS) {
    const val = Number((raw as Record<string, unknown>)[key]);
    if (Number.isFinite(val)) {
      out[key] = Math.max(0.35, Math.min(1.85, Number(val.toFixed(3))));
    }
  }
  return out;
}

export function createDefaultVibeProfile(username = 'guest'): VibeLabUserProfile {
  return {
    username,
    activeName: 'My Night Drive',
    activeSliders: { ...DEFAULT_VIBE_SLIDERS },
    activeBackground: 'night-city',
    savedVibes: [],
    rules: { ...DEFAULT_VIBE_RULES },
    learnedWeights: { ...DEFAULT_VIBE_LEARNED_WEIGHTS },
    skipCount: 0,
    boostCount: 0,
    updatedAt: new Date().toISOString(),
  };
}

export function loadLocalVibeProfile(username = 'guest'): VibeLabUserProfile {
  if (typeof window === 'undefined') return createDefaultVibeProfile(username);
  try {
    const raw = window.localStorage.getItem(VIBE_PROFILE_STORAGE_KEY);
    if (!raw) return createDefaultVibeProfile(username);
    const parsed = JSON.parse(raw) as Partial<VibeLabUserProfile>;
    const defaults = createDefaultVibeProfile(username);
    const rulesRaw = (parsed.rules ?? {}) as Partial<VibeLabRules>;
    const savedRaw = Array.isArray(parsed.savedVibes) ? parsed.savedVibes : [];
    const savedVibes: SavedVibePreset[] = savedRaw
      .filter((v): v is SavedVibePreset => Boolean(v && typeof v.id === 'string' && typeof v.name === 'string'))
      .slice(0, 10)
      .map((v) => ({
        ...v,
        sliders: normalizeSlidersClient(v.sliders),
        background: normalizeBackgroundClient(v.background),
        coverUrls: Array.isArray(v.coverUrls) ? v.coverUrls.filter(Boolean).slice(0, 4) : [],
      }));

    return {
      username: username || parsed.username || defaults.username,
      activeName: String(parsed.activeName ?? defaults.activeName).trim().slice(0, 48) || defaults.activeName,
      activeSliders: normalizeSlidersClient(parsed.activeSliders),
      activeBackground: normalizeBackgroundClient(parsed.activeBackground),
      savedVibes,
      rules: {
        nightAutoSwitchEnabled:
          typeof rulesRaw.nightAutoSwitchEnabled === 'boolean'
            ? rulesRaw.nightAutoSwitchEnabled
            : DEFAULT_VIBE_RULES.nightAutoSwitchEnabled,
        nightStartHour:
          typeof rulesRaw.nightStartHour === 'number' && Number.isFinite(rulesRaw.nightStartHour)
            ? Math.max(0, Math.min(23, Math.round(rulesRaw.nightStartHour)))
            : DEFAULT_VIBE_RULES.nightStartHour,
        nightVibeName:
          String(rulesRaw.nightVibeName ?? DEFAULT_VIBE_RULES.nightVibeName).trim().slice(0, 48) ||
          DEFAULT_VIBE_RULES.nightVibeName,
        nightVibeId: typeof rulesRaw.nightVibeId === 'string' ? rulesRaw.nightVibeId : undefined,
        studyModeAutoSwitchEnabled:
          typeof rulesRaw.studyModeAutoSwitchEnabled === 'boolean'
            ? rulesRaw.studyModeAutoSwitchEnabled
            : DEFAULT_VIBE_RULES.studyModeAutoSwitchEnabled,
      },
      learnedWeights: normalizeWeightsClient(parsed.learnedWeights),
      skipCount: Math.max(0, Number(parsed.skipCount ?? 0) || 0),
      boostCount: Math.max(0, Number(parsed.boostCount ?? 0) || 0),
      updatedAt: typeof parsed.updatedAt === 'string' ? parsed.updatedAt : defaults.updatedAt,
    };
  } catch {
    return createDefaultVibeProfile(username);
  }
}

export function saveLocalVibeProfile(profile: VibeLabUserProfile): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(VIBE_PROFILE_STORAGE_KEY, JSON.stringify(profile));
  } catch {
    // ignore storage quota errors
  }
}

export function applyLocalLearningSignal(
  profile: VibeLabUserProfile,
  style: VibeStyleBucketKey,
  signal: 'skip' | 'boost'
): VibeLabUserProfile {
  const nextWeights = { ...profile.learnedWeights };
  const delta = signal === 'boost' ? 0.14 : -0.14;
  nextWeights[style] = Math.max(0.35, Math.min(1.85, Number(((nextWeights[style] ?? 1) + delta).toFixed(3))));
  const next: VibeLabUserProfile = {
    ...profile,
    learnedWeights: nextWeights,
    skipCount: profile.skipCount + (signal === 'skip' ? 1 : 0),
    boostCount: profile.boostCount + (signal === 'boost' ? 1 : 0),
    updatedAt: new Date().toISOString(),
  };
  saveLocalVibeProfile(next);
  return next;
}

export async function fetchVibeProfileRemote(username: string): Promise<VibeLabUserProfile | null> {
  try {
    const res = await fetch(`/api/vibe/profile?username=${encodeURIComponent(username || 'guest')}`);
    if (!res.ok) return null;
    const data = (await res.json()) as { profile?: VibeLabUserProfile };
    return data.profile ?? null;
  } catch {
    return null;
  }
}

export async function saveVibeProfileRemote(profile: VibeLabUserProfile): Promise<VibeLabUserProfile | null> {
  try {
    const res = await fetch('/api/vibe/profile', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: profile.username || 'guest', profile }),
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { profile?: VibeLabUserProfile };
    return data.profile ?? null;
  } catch {
    return null;
  }
}

export async function sendVibeLearnSignalRemote(opts: {
  username: string;
  style: VibeStyleBucketKey;
  signal: 'skip' | 'boost';
}): Promise<{ learnedWeights: VibeLearnedWeights; skipCount: number; boostCount: number } | null> {
  try {
    const res = await fetch('/api/vibe/learn', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        username: opts.username || 'guest',
        style: opts.style,
        signal: opts.signal,
      }),
    });
    if (!res.ok) return null;
    return (await res.json()) as {
      learnedWeights: VibeLearnedWeights;
      skipCount: number;
      boostCount: number;
    };
  } catch {
    return null;
  }
}

export async function fetchVibeMixApi(opts: {
  sliders: VibeSliders;
  seed?: string;
  excludeIds?: string[];
  username?: string;
  limit?: number;
  signal?: AbortSignal;
}): Promise<VibeMixResponse> {
  const params = new URLSearchParams();
  params.set('energy', String(Math.round(opts.sliders.energy)));
  params.set('chill', String(Math.round(opts.sliders.chill)));
  params.set('hype', String(Math.round(opts.sliders.hype)));
  params.set('focus', String(Math.round(opts.sliders.focus)));
  params.set('mood', String(Math.round(opts.sliders.mood)));
  if (opts.seed) params.set('seed', opts.seed);
  if (opts.limit) params.set('limit', String(opts.limit));
  if (opts.username) params.set('username', opts.username);
  if (opts.excludeIds && opts.excludeIds.length > 0) {
    params.set('exclude', opts.excludeIds.slice(-120).join(','));
  }

  const res = await fetch(`/api/vibe?${params.toString()}`, {
    signal: opts.signal,
  });
  if (!res.ok) {
    throw new Error('Failed to load live Vibe Lab mix');
  }
  return (await res.json()) as VibeMixResponse;
}

export async function createSharedVibeLink(payload: {
  name: string;
  sliders: VibeSliders;
  background: VibeBackgroundPresetId;
  coverUrls: string[];
  username: string;
}): Promise<{ code: string; path: string; share: SharedVibeSnapshot } | null> {
  try {
    const res = await fetch('/api/vibe/share', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (!res.ok) return null;
    return (await res.json()) as { code: string; path: string; share: SharedVibeSnapshot };
  } catch {
    return null;
  }
}

export async function fetchSharedVibeByCode(code: string): Promise<SharedVibeSnapshot | null> {
  try {
    const clean = code.trim();
    if (!/^[a-zA-Z0-9_-]{4,24}$/.test(clean)) return null;
    const res = await fetch(`/api/vibe/share/${encodeURIComponent(clean)}`);
    if (!res.ok) return null;
    const data = (await res.json()) as { share?: SharedVibeSnapshot };
    return data.share ?? null;
  } catch {
    return null;
  }
}

export function extractSharedVibeCodeFromLocation(): string | null {
  if (typeof window === 'undefined') return null;
  const pathMatch = window.location.pathname.match(/^\/vibe\/([a-zA-Z0-9_-]{4,24})\/?$/);
  if (pathMatch?.[1]) return pathMatch[1];
  const params = new URLSearchParams(window.location.search);
  const queryCode = params.get('vibe')?.trim();
  if (queryCode && /^[a-zA-Z0-9_-]{4,24}$/.test(queryCode)) {
    return queryCode;
  }
  return null;
}
