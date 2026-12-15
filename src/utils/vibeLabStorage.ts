import {
  DEFAULT_VIBE_LEARNED_WEIGHTS,
  DEFAULT_VIBE_RULES,
  DEFAULT_VIBE_SLIDERS,
  GYM_HYPE_VIBE_SLIDERS,
  NIGHT_DRIVE_VIBE_SLIDERS,
  STUDY_MODE_VIBE_SLIDERS,
  VIBE_BACKGROUND_PRESET_IDS,
  VIBE_STYLE_KEYS,
  VIBE_STYLE_LABELS,
  type SavedVibePreset,
  type SharedVibeSnapshot,
  type VibeBackgroundPresetId,
  type VibeLabRules,
  type VibeLabUserProfile,
  type VibeLearnedWeights,
  type VibeMixResponse,
  type VibeMixSong,
  type VibeSliders,
  type VibeStyleBucketKey,
} from '../types/vibeLab';
import { VAULT_TRACK_BANK } from '../data/vaultData';
import { YOUTUBE_ROOMS_CATALOG } from '../data/youtubeRoomsCatalog';
import { searchAudiusInBrowser } from './browserMusicApi';

const VIBE_PROFILE_STORAGE_KEY = 'anibeats_vibe_lab_profile_v1';
const VIBE_SHARE_STORAGE_KEY = 'anibeats_vibe_lab_shares_v1';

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
  return loadLocalVibeProfile(username);
}

export async function saveVibeProfileRemote(profile: VibeLabUserProfile): Promise<VibeLabUserProfile | null> {
  saveLocalVibeProfile(profile);
  return profile;
}

export async function sendVibeLearnSignalRemote(opts: {
  username: string;
  style: VibeStyleBucketKey;
  signal: 'skip' | 'boost';
}): Promise<{ learnedWeights: VibeLearnedWeights; skipCount: number; boostCount: number } | null> {
  const current = loadLocalVibeProfile(opts.username);
  const updated = applyLocalLearningSignal(current, opts.style, opts.signal);
  return {
    learnedWeights: updated.learnedWeights,
    skipCount: updated.skipCount,
    boostCount: updated.boostCount,
  };
}

function classifyTrackVibeStyle(title: string, artist: string, room: string): VibeStyleBucketKey {
  const txt = `${title} ${artist} ${room}`.toLowerCase();
  if (room === 'classical-piano' || room === 'study-music' || /(piano|ambient|focus|study)/i.test(txt)) {
    return 'focus-instrumental';
  }
  if (room === 'lofi' || /(lofi|lo-fi|chill|chillhop)/i.test(txt)) {
    return 'chill-lofi-soul';
  }
  if (room === 'african-music' || /(afro|wizkid|asake|tyla|burna|rema|tems)/i.test(txt)) {
    return 'happy-afro-pop';
  }
  if (room === 'rap' || /(trap|drill|hype|kendrick|drake|travis|future)/i.test(txt)) {
    return 'hype-rap';
  }
  if (/(sad|lonely|cry|heartbreak|blue|night|frank ocean|giveon|brent)/i.test(txt)) {
    return 'sad-soul';
  }
  return 'fast-energy';
}

function scoreStyleForSliders(style: VibeStyleBucketKey, s: VibeSliders, w: VibeLearnedWeights): number {
  let raw = 50;
  switch (style) {
    case 'fast-energy':
      raw = s.energy * 0.6 + s.mood * 0.4;
      break;
    case 'hype-rap':
      raw = s.hype * 0.65 + s.energy * 0.35;
      break;
    case 'chill-lofi-soul':
      raw = s.chill * 0.65 + s.focus * 0.25 + (100 - s.hype) * 0.1;
      break;
    case 'focus-instrumental':
      raw = s.focus * 0.75 + s.chill * 0.25;
      break;
    case 'sad-soul':
      raw = (100 - s.mood) * 0.6 + s.chill * 0.4;
      break;
    case 'happy-afro-pop':
      raw = s.mood * 0.55 + s.energy * 0.3 + s.hype * 0.15;
      break;
  }
  return Math.round(raw * (w[style] ?? 1));
}

export async function fetchVibeMixApi(opts: {
  sliders: VibeSliders;
  seed?: string;
  excludeIds?: string[];
  username?: string;
  limit?: number;
  signal?: AbortSignal;
}): Promise<VibeMixResponse> {
  const start = Date.now();
  const limit = Math.min(40, Math.max(8, opts.limit ?? 18));
  const excluded = new Set(opts.excludeIds ?? []);
  const profile = loadLocalVibeProfile(opts.username || 'guest');
  const weights = profile.learnedWeights;

  const dominantStyles = ([...VIBE_STYLE_KEYS] as VibeStyleBucketKey[]).sort(
    (a, b) => scoreStyleForSliders(b, opts.sliders, weights) - scoreStyleForSliders(a, opts.sliders, weights)
  );

  const pool: VibeMixSong[] = [];
  const seen = new Set<string>();

  const pushCandidate = (cand: {
    id: string;
    title: string;
    artist: string;
    cover_url: string;
    room: VibeMixSong['room'];
    vibe: VibeMixSong['vibe'];
    youtube_id?: string;
    preview_url?: string;
    audio_url?: string;
    sourceProvider: VibeMixSong['sourceProvider'];
    durationSec?: number;
  }) => {
    const pairKey = `${cand.artist.toLowerCase()}::${cand.title.toLowerCase()}`;
    if (excluded.has(cand.id) || seen.has(pairKey)) return;
    seen.add(pairKey);
    const vibeStyle = classifyTrackVibeStyle(cand.title, cand.artist, cand.room);
    const matchPct = Math.max(45, Math.min(99, scoreStyleForSliders(vibeStyle, opts.sliders, weights)));
    pool.push({
      id: cand.id,
      title: cand.title,
      artist: cand.artist,
      cover_url: cand.cover_url,
      room: cand.room,
      vibe: cand.vibe,
      youtube_id: cand.youtube_id,
      preview_url: cand.preview_url,
      audio_url: cand.audio_url,
      sourceProvider: cand.sourceProvider,
      rankScore: matchPct,
      durationSec: cand.durationSec || 195,
      vibeStyle,
      vibeStyleLabel: VIBE_STYLE_LABELS[vibeStyle],
      vibeMatchPct: matchPct,
    });
  };

  for (const [roomKey, list] of Object.entries(YOUTUBE_ROOMS_CATALOG)) {
    for (const item of list) {
      pushCandidate({
        id: `yt-${item.youtubeVideoId || item.title}`,
        title: item.title,
        artist: item.artist,
        cover_url: item.youtubeVideoId
          ? `https://i.ytimg.com/vi/${item.youtubeVideoId}/hqdefault.jpg`
          : '',
        room: roomKey as VibeMixSong['room'],
        vibe: item.vibe || 'Chill',
        youtube_id: item.youtubeVideoId,
        sourceProvider: 'ytmusic',
      });
    }
  }

  for (const list of Object.values(VAULT_TRACK_BANK)) {
    for (const t of list) {
      pushCandidate({
        id: `vibe-${t.nk}`,
        title: t.t,
        artist: t.a,
        cover_url: t.c,
        room: t.r,
        vibe: t.v,
        youtube_id: t.y,
        preview_url: t.p,
        sourceProvider: t.p ? 'itunes' : 'ytmusic',
        durationSec: t.d,
      });
    }
  }

  // Enrich with fresh Audius full streams based on top dominant vibe style
  const topQueryMap: Record<VibeStyleBucketKey, string> = {
    'fast-energy': 'electronic pop upbeat',
    'hype-rap': 'hip hop rap trap',
    'chill-lofi-soul': 'lofi chillhop',
    'focus-instrumental': 'ambient piano study',
    'sad-soul': 'rnb soul slow',
    'happy-afro-pop': 'afrobeats',
  };
  const audiusHits = await searchAudiusInBrowser(topQueryMap[dominantStyles[0]], 8, 1600, opts.signal).catch(
    () => []
  );
  for (const s of audiusHits) {
    pushCandidate({
      id: s.id,
      title: s.title,
      artist: s.artist,
      cover_url: s.cover_url,
      room: s.room,
      vibe: s.vibe,
      audio_url: s.audio_url,
      sourceProvider: 'audius',
      durationSec: s.durationSec,
    });
  }

  const seedNum = (opts.seed || 'seed').split('').reduce((acc, ch) => acc + ch.charCodeAt(0), 0);
  pool.sort((a, b) => {
    const jitterA = ((a.id.charCodeAt(0) + seedNum) % 13) - 6;
    const jitterB = ((b.id.charCodeAt(0) + seedNum) % 13) - 6;
    return b.vibeMatchPct + jitterB - (a.vibeMatchPct + jitterA);
  });

  return {
    songs: pool.slice(0, limit),
    seed: opts.seed || String(seedNum),
    nextSeed: `${Date.now().toString(36)}`,
    dominantStyles: dominantStyles.slice(0, 3),
    sourcesActive: audiusHits.length > 0 ? ['Audius', 'Curated Vibe Catalog'] : ['Curated Vibe Catalog'],
    elapsedMs: Date.now() - start,
    cached: false,
    learnedWeights: weights,
  };
}

export async function createSharedVibeLink(payload: {
  name: string;
  sliders: VibeSliders;
  background: VibeBackgroundPresetId;
  coverUrls: string[];
  username: string;
}): Promise<{ code: string; path: string; share: SharedVibeSnapshot } | null> {
  try {
    const code = `vb${Date.now().toString(36).slice(-6)}`;
    const share: SharedVibeSnapshot = {
      code,
      name: payload.name,
      sliders: normalizeSlidersClient(payload.sliders),
      background: normalizeBackgroundClient(payload.background),
      coverUrls: payload.coverUrls.slice(0, 4),
      createdBy: payload.username || 'guest',
      createdAt: new Date().toISOString(),
    };
    if (typeof window !== 'undefined') {
      const existing = JSON.parse(window.localStorage.getItem(VIBE_SHARE_STORAGE_KEY) || '{}') as Record<
        string,
        SharedVibeSnapshot
      >;
      existing[code] = share;
      window.localStorage.setItem(VIBE_SHARE_STORAGE_KEY, JSON.stringify(existing));
    }
    return { code, path: `/?vibe=${code}`, share };
  } catch {
    return null;
  }
}

export async function fetchSharedVibeByCode(code: string): Promise<SharedVibeSnapshot | null> {
  try {
    const clean = code.trim();
    if (!/^[a-zA-Z0-9_-]{4,24}$/.test(clean) || typeof window === 'undefined') return null;
    const existing = JSON.parse(window.localStorage.getItem(VIBE_SHARE_STORAGE_KEY) || '{}') as Record<
      string,
      SharedVibeSnapshot
    >;
    return existing[clean] ?? null;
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
