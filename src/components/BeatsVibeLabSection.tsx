import { useMemo, useState } from 'react';
import {
  BookmarkPlus,
  Check,
  Clock,
  Flame,
  GraduationCap,
  Heart,
  Infinity as InfinityIcon,
  Loader2,
  Moon,
  Music2,
  Pause,
  Play,
  RefreshCw,
  RotateCcw,
  Share2,
  Sliders,
  Sparkles,
  Trash2,
} from 'lucide-react';
import bgNightCity from '../assets/images/vibe_bg_night_city_1797015316006.jpg';
import bgRainyWindow from '../assets/images/vibe_bg_rainy_window_1797015317015.jpg';
import bgSunset from '../assets/images/vibe_bg_sunset_1797015317243.jpg';
import bgForest from '../assets/images/vibe_bg_forest_1797015318548.jpg';
import bgNeon from '../assets/images/vibe_bg_neon_1797015318351.jpg';
import bgSpace from '../assets/images/vibe_bg_space_1797015317912.jpg';
import type { LiveBeatsSong } from '../types/beatsLive';
import {
  VIBE_STYLE_LABELS,
  type SavedVibePreset,
  type VibeBackgroundPresetId,
  type VibeLabRules,
  type VibeLabUserProfile,
  type VibeMixSong,
  type VibeSliders,
  type VibeStyleBucketKey,
} from '../types/vibeLab';
import { STARTER_VIBE_TEMPLATES } from '../utils/vibeLabStorage';
import { AddToPlaylistButton } from './library/AddToPlaylistButton';
import { OfflineDownloadButton } from './OfflineDownloadButton';

const BACKGROUND_PRESETS: Array<{
  id: VibeBackgroundPresetId;
  label: string;
  image: string;
}> = [
  { id: 'night-city', label: 'Night City', image: bgNightCity },
  { id: 'rainy-window', label: 'Rainy Window', image: bgRainyWindow },
  { id: 'sunset', label: 'Sunset', image: bgSunset },
  { id: 'forest', label: 'Forest', image: bgForest },
  { id: 'neon', label: 'Neon', image: bgNeon },
  { id: 'space', label: 'Space', image: bgSpace },
];

const SLIDER_META: Array<{
  key: keyof VibeSliders;
  label: string;
  leftHint: string;
  rightHint: string;
}> = [
  { key: 'energy', label: 'Energy', leftHint: 'Low Tempo', rightHint: 'Fast Tempo' },
  { key: 'chill', label: 'Chill', leftHint: 'Wired', rightHint: 'Lofi & Soul' },
  { key: 'hype', label: 'Hype', leftHint: 'Calm', rightHint: 'Rap & Hype' },
  { key: 'focus', label: 'Focus', leftHint: 'Vocal', rightHint: 'Instrumental' },
  { key: 'mood', label: 'Mood', leftHint: 'Sad', rightHint: 'Happy' },
];

function formatDuration(sec?: number): string {
  if (!sec || !Number.isFinite(sec) || sec <= 0) return '—';
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${String(s).padStart(2, '0')}`;
}

function CollageThumbnail({ covers, title }: { covers: string[]; title: string }) {
  const [failedIdx, setFailedIdx] = useState<Record<number, boolean>>({});
  const safe = covers.filter(Boolean).slice(0, 4);
  if (safe.length === 0) {
    return (
      <div className="w-full aspect-square rounded-lg bg-[#141720] border border-white/[0.08] flex items-center justify-center">
        <Sparkles className="w-5 h-5 text-[#EA843D]" />
      </div>
    );
  }
  if (safe.length < 4) {
    return (
      <div className="relative w-full aspect-square rounded-lg overflow-hidden bg-[#141720] border border-white/[0.08] flex items-center justify-center">
        <Sparkles className="w-5 h-5 text-[#EA843D]/70 absolute" aria-hidden="true" />
        {!failedIdx[0] && (
          <img
            src={safe[0]}
            alt={title}
            loading="lazy"
            referrerPolicy="no-referrer"
            onError={() => setFailedIdx((p) => ({ ...p, 0: true }))}
            className="relative w-full h-full object-cover"
          />
        )}
      </div>
    );
  }
  return (
    <div className="w-full aspect-square rounded-lg overflow-hidden grid grid-cols-2 grid-rows-2 bg-[#141720] border border-white/[0.08]">
      {safe.map((src, i) => (
        <div key={`${src}-${i}`} className="w-full h-full overflow-hidden bg-[#141720]">
          {!failedIdx[i] && (
            <img
              src={src}
              alt={`${title} cover ${i + 1}`}
              loading="lazy"
              referrerPolicy="no-referrer"
              onError={() => setFailedIdx((p) => ({ ...p, [i]: true }))}
              className="w-full h-full object-cover"
            />
          )}
        </div>
      ))}
    </div>
  );
}

interface BeatsVibeLabSectionProps {
  profile: VibeLabUserProfile;
  songs: VibeMixSong[];
  dominantStyles: VibeStyleBucketKey[];
  isFetching: boolean;
  isLoadingMore: boolean;
  elapsedMs: number | null;
  statusBanner: string | null;
  activePlayingSongId: string | null;
  isAudioPlaying: boolean;
  isVibeMixPlaying: boolean;
  favoriteIds: Set<string>;
  poppedSongIds: Set<string>;
  popCounts?: Record<string, number>;
  onChangeSliders: (next: VibeSliders) => void;
  onChangeName: (name: string) => void;
  onChangeBackground: (bg: VibeBackgroundPresetId) => void;
  onChangeRules: (rules: VibeLabRules) => void;
  onApplyStarter: (name: string, sliders: VibeSliders, bg: VibeBackgroundPresetId) => void;
  onSaveCurrentVibe: () => void;
  onLoadSavedVibe: (vibe: SavedVibePreset) => void;
  onDeleteSavedVibe: (id: string) => void;
  onRefreshMix: () => void;
  onLoadNext20: () => void;
  onPlaySong: (song: VibeMixSong) => void;
  onTogglePlayPause?: () => void;
  onPlayMixFromTop: () => void;
  onToggleFavoriteSong: (song: VibeMixSong) => void;
  onPopSong: (song: VibeMixSong) => void;
  onShareVibe: () => Promise<string | null>;
  onResetLearning: () => void;
  onDismissBanner: () => void;
  onPlayCcTrack: (song: LiveBeatsSong) => void;
}

export function BeatsVibeLabSection({
  profile,
  songs,
  dominantStyles,
  isFetching,
  isLoadingMore,
  elapsedMs,
  statusBanner,
  activePlayingSongId,
  isAudioPlaying,
  isVibeMixPlaying,
  favoriteIds,
  poppedSongIds,
  popCounts = {},
  onChangeSliders,
  onChangeName,
  onChangeBackground,
  onChangeRules,
  onApplyStarter,
  onSaveCurrentVibe,
  onLoadSavedVibe,
  onDeleteSavedVibe,
  onRefreshMix,
  onLoadNext20,
  onPlaySong,
  onTogglePlayPause,
  onPlayMixFromTop,
  onToggleFavoriteSong,
  onPopSong,
  onShareVibe,
  onResetLearning,
  onDismissBanner,
  onPlayCcTrack,
}: BeatsVibeLabSectionProps) {
  const [rulesOpen, setRulesOpen] = useState(false);
  const [sharing, setSharing] = useState(false);
  const [sharedDisplayPath, setSharedDisplayPath] = useState<string | null>(null);
  const [justSaved, setJustSaved] = useState(false);

  const activeBgObj = useMemo(
    () => BACKGROUND_PRESETS.find((p) => p.id === profile.activeBackground) ?? BACKGROUND_PRESETS[0],
    [profile.activeBackground]
  );

  const handleSliderInput = (key: keyof VibeSliders, value: number) => {
    onChangeSliders({
      ...profile.activeSliders,
      [key]: Math.max(0, Math.min(100, Math.round(value))),
    });
  };

  const handleShareClick = async () => {
    if (sharing) return;
    setSharing(true);
    try {
      const code = await onShareVibe();
      if (code) {
        const display = `anibeats/vibe/${code}`;
        setSharedDisplayPath(display);
        setTimeout(() => {
          setSharedDisplayPath((prev) => (prev === display ? null : prev));
        }, 5000);
      }
    } finally {
      setSharing(false);
    }
  };

  const handleSaveClick = () => {
    onSaveCurrentVibe();
    setJustSaved(true);
    setTimeout(() => setJustSaved(false), 1800);
  };

  const dominantLabelText = dominantStyles
    .slice(0, 2)
    .map((s) => VIBE_STYLE_LABELS[s])
    .join(' · ');

  return (
    <div className="relative overflow-hidden rounded-2xl border border-white/[0.08] bg-[#050507] min-h-[680px]">
      {/* VIBE LAB-only atmospheric background preset layer (never affects the rest of BEATS) */}
      <div className="absolute inset-0 pointer-events-none select-none overflow-hidden">
        <img
          src={activeBgObj.image}
          alt=""
          aria-hidden="true"
          className="w-full h-full object-cover object-center opacity-50 transition-opacity duration-500 scale-[1.02]"
        />
        <div className="absolute inset-0 bg-gradient-to-b from-[#050507]/72 via-[#050507]/85 to-[#050507]/97" />
        <div className="absolute inset-0 bg-gradient-to-r from-[#050507]/80 via-[#050507]/35 to-[#050507]/75" />
      </div>

      {/* Foreground Content */}
      <div className="relative z-10 p-4 sm:p-6 lg:p-7 space-y-7">
        {/* Status / Rule Auto-Switch / Shared Vibe Notice */}
        {statusBanner && (
          <div className="flex items-center justify-between gap-3 rounded-xl bg-[#0D1018]/90 border border-[#EA843D]/35 px-3.5 py-2.5 text-xs text-zinc-100">
            <div className="flex items-center gap-2 min-w-0">
              <Sparkles className="w-3.5 h-3.5 text-[#EA843D] shrink-0" />
              <span className="truncate">{statusBanner}</span>
            </div>
            <button
              type="button"
              onClick={onDismissBanner}
              className="text-[11px] font-semibold text-zinc-400 hover:text-white shrink-0 cursor-pointer"
            >
              Dismiss
            </button>
          </div>
        )}

        {/* Top Console: My Vibe + Name + Actions */}
        <div className="rounded-2xl bg-[#0A0C12]/88 backdrop-blur-md border border-white/[0.09] p-4 sm:p-5 lg:p-6 space-y-5">
          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
            <div className="space-y-2 flex-1 min-w-0">
              <div className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.16em] text-[#EA843D]">
                <Sparkles className="w-3.5 h-3.5" />
                <span>My Vibe</span>
                <span className="text-zinc-500">·</span>
                <span className="text-zinc-400 normal-case tracking-normal font-medium">
                  Live infinite engine
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                <input
                  type="text"
                  value={profile.activeName}
                  onChange={(e) => onChangeName(e.target.value)}
                  maxLength={48}
                  placeholder="Name your vibe (e.g. My Night Drive)"
                  aria-label="Vibe name"
                  className="bg-transparent text-xl sm:text-2xl font-extrabold tracking-tight text-white placeholder:text-zinc-500 border-b border-white/15 focus:border-[#EA843D] focus:outline-none pb-0.5 min-w-[200px] sm:min-w-[280px] max-w-full"
                />
                <div className="flex items-center gap-1.5 flex-wrap">
                  {STARTER_VIBE_TEMPLATES.map((tpl) => (
                    <button
                      key={tpl.id}
                      type="button"
                      onClick={() => onApplyStarter(tpl.name, tpl.sliders, tpl.background)}
                      className="px-2.5 py-1 rounded-lg bg-white/[0.05] hover:bg-white/[0.11] border border-white/[0.08] text-[11px] font-semibold text-zinc-300 hover:text-white transition-colors cursor-pointer"
                    >
                      {tpl.name.replace(/^My\s+/i, '')}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Action Buttons */}
            <div className="flex items-center flex-wrap gap-2 shrink-0">
              <button
                type="button"
                onClick={onPlayMixFromTop}
                disabled={songs.length === 0}
                className="inline-flex items-center gap-2 h-9 px-4 rounded-xl bg-[#EA843D] hover:bg-[#F3934E] disabled:opacity-50 text-[#050507] text-xs font-extrabold transition-colors cursor-pointer"
              >
                {isVibeMixPlaying && isAudioPlaying ? (
                  <>
                    <InfinityIcon className="w-4 h-4" />
                    <span>Playing Live Mix</span>
                  </>
                ) : (
                  <>
                    <Play className="w-3.5 h-3.5 fill-current" />
                    <span>Play Mix</span>
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={handleSaveClick}
                className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 text-white text-xs font-semibold transition-colors cursor-pointer"
              >
                {justSaved ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-emerald-400" />
                    <span>Saved</span>
                  </>
                ) : (
                  <>
                    <BookmarkPlus className="w-3.5 h-3.5 text-[#EA843D]" />
                    <span>Save Vibe ({profile.savedVibes.length}/10)</span>
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={onRefreshMix}
                disabled={isFetching}
                title="Deal 20 fresh songs for these exact sliders"
                className="inline-flex items-center gap-1.5 h-9 px-3 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 text-zinc-200 hover:text-white text-xs font-semibold transition-colors cursor-pointer"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isFetching ? 'animate-spin text-[#EA843D]' : ''}`} />
                <span>Fresh 20</span>
              </button>

              <button
                type="button"
                onClick={() => void handleShareClick()}
                disabled={sharing}
                className="inline-flex items-center gap-1.5 h-9 px-3 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 text-zinc-200 hover:text-white text-xs font-semibold transition-colors cursor-pointer"
              >
                {sharing ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-[#EA843D]" />
                ) : sharedDisplayPath ? (
                  <Check className="w-3.5 h-3.5 text-emerald-400" />
                ) : (
                  <Share2 className="w-3.5 h-3.5 text-[#EA843D]" />
                )}
                <span>{sharedDisplayPath ? `Copied ${sharedDisplayPath}` : 'Share Link'}</span>
              </button>
            </div>
          </div>

          {/* 5 Live Sliders Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-2.5 md:gap-3 lg:gap-4 pt-1">
            {SLIDER_META.map((item) => {
              const value = profile.activeSliders[item.key];
              return (
                <div
                  key={item.key}
                  className="min-w-0 h-full min-h-[126px] rounded-xl bg-[#050507]/85 border border-white/[0.08] px-4 py-4 flex flex-col justify-between gap-3.5"
                >
                  <div className="flex items-baseline justify-between gap-3">
                    <label
                      htmlFor={`vibe-slider-${item.key}`}
                      className="text-xs font-bold text-zinc-100 tracking-wide truncate"
                    >
                      {item.label}
                    </label>
                    <span className="font-data tabular-nums text-sm font-extrabold text-[#EA843D] shrink-0">
                      {value}
                    </span>
                  </div>

                  <div className="relative flex items-center h-7 my-0.5">
                    <div className="w-full h-1.5 rounded-full bg-white/[0.12] overflow-hidden pointer-events-none">
                      <div
                        className="h-full bg-[#EA843D] rounded-full transition-[width] duration-75"
                        style={{ width: `${value}%` }}
                      />
                    </div>
                    <input
                      id={`vibe-slider-${item.key}`}
                      type="range"
                      min={0}
                      max={100}
                      step={1}
                      value={value}
                      onChange={(e) => handleSliderInput(item.key, Number(e.target.value))}
                      aria-label={`${item.label} slider`}
                      className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                    />
                    <div
                      className="pointer-events-none absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-4 h-4 rounded-full bg-white border-2 border-[#EA843D] shadow-sm transition-[left] duration-75"
                      style={{ left: `${value}%` }}
                    />
                  </div>

                  <div className="flex items-start justify-between gap-3 pt-1.5 border-t border-white/[0.06] text-[11px] font-medium text-zinc-400 leading-snug">
                    <span className="text-left truncate">{item.leftHint}</span>
                    <span className="text-right truncate">{item.rightHint}</span>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Background Presets + Smart Rules Toggle Bar */}
          <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4 pt-2 border-t border-white/[0.07]">
            {/* 6 Background Presets */}
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-[11px] font-semibold uppercase tracking-[0.14em] text-zinc-400 mr-1">
                Scene
              </span>
              {BACKGROUND_PRESETS.map((preset) => {
                const selected = preset.id === profile.activeBackground;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => onChangeBackground(preset.id)}
                    className={`group inline-flex items-center gap-2 pr-2.5 pl-1 py-1 rounded-lg border text-[11px] font-semibold transition-colors cursor-pointer ${
                      selected
                        ? 'bg-white/[0.12] border-[#EA843D] text-white'
                        : 'bg-white/[0.03] hover:bg-white/[0.08] border-white/[0.08] text-zinc-300 hover:text-white'
                    }`}
                  >
                    <img
                      src={preset.image}
                      alt={preset.label}
                      className="w-5 h-5 rounded object-cover shrink-0"
                    />
                    <span>{preset.label}</span>
                  </button>
                );
              })}
            </div>

            {/* Rules + Adaptive Learning Summary */}
            <div className="flex items-center flex-wrap gap-3 text-xs text-zinc-400">
              <button
                type="button"
                onClick={() => setRulesOpen((prev) => !prev)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-semibold transition-colors cursor-pointer ${
                  rulesOpen
                    ? 'bg-[#EA843D]/15 border-[#EA843D]/50 text-[#F4A66C]'
                    : 'bg-white/[0.04] hover:bg-white/[0.09] border-white/[0.09] text-zinc-200'
                }`}
              >
                <Sliders className="w-3.5 h-3.5 text-[#EA843D]" />
                <span>Smart Rules</span>
                <span className="font-data tabular-nums text-[11px] text-zinc-400">
                  {(profile.rules.nightAutoSwitchEnabled ? 1 : 0) +
                    (profile.rules.studyModeAutoSwitchEnabled ? 1 : 0)}
                  /2
                </span>
              </button>

              <span className="text-[11px] text-zinc-400 font-data tabular-nums">
                {dominantLabelText || 'Balanced Mix'}
                {profile.boostCount > 0 || profile.skipCount > 0 ? (
                  <>
                    {' '}
                    · {profile.boostCount} boosted · {profile.skipCount} skipped
                  </>
                ) : (
                  <> · Learns from skips & POPs</>
                )}
              </span>

              {(profile.boostCount > 0 || profile.skipCount > 0) && (
                <button
                  type="button"
                  onClick={onResetLearning}
                  title="Reset learned taste weights"
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-zinc-400 hover:text-white cursor-pointer"
                >
                  <RotateCcw className="w-3 h-3" />
                  <span>Reset</span>
                </button>
              )}
            </div>
          </div>

          {/* Expandable Smart Rules Panel */}
          {rulesOpen && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-1">
              {/* Rule 1: After 9pm Night Drive */}
              <div className="rounded-xl bg-[#050507]/85 border border-white/[0.09] p-3.5 flex items-start justify-between gap-3">
                <div className="space-y-1.5 min-w-0">
                  <div className="flex items-center gap-2 text-xs font-bold text-white">
                    <Moon className="w-3.5 h-3.5 text-[#EA843D] shrink-0" />
                    <span>Night Auto-Switch</span>
                  </div>
                  <p className="text-[11px] text-zinc-400 leading-relaxed">
                    After{' '}
                    <select
                      aria-label="Night rule start hour"
                      value={profile.rules.nightStartHour}
                      onChange={(e) =>
                        onChangeRules({
                          ...profile.rules,
                          nightStartHour: Number(e.target.value),
                        })
                      }
                      className="bg-[#12151E] border border-white/15 rounded px-1.5 py-0.5 text-zinc-100 font-data text-[11px] mx-0.5"
                    >
                      <option value={20}>8:00 PM</option>
                      <option value={21}>9:00 PM</option>
                      <option value={22}>10:00 PM</option>
                      <option value={23}>11:00 PM</option>
                    </select>{' '}
                    automatically switch to{' '}
                    <select
                      aria-label="Night rule target vibe"
                      value={profile.rules.nightVibeId ?? ''}
                      onChange={(e) => {
                        const id = e.target.value || undefined;
                        const found = profile.savedVibes.find((v) => v.id === id);
                        onChangeRules({
                          ...profile.rules,
                          nightVibeId: id,
                          nightVibeName: found ? found.name : 'My Night Drive',
                        });
                      }}
                      className="bg-[#12151E] border border-white/15 rounded px-1.5 py-0.5 text-zinc-100 text-[11px] mx-0.5 max-w-[160px]"
                    >
                      <option value="">My Night Drive</option>
                      {profile.savedVibes.map((v) => (
                        <option key={v.id} value={v.id}>
                          {v.name}
                        </option>
                      ))}
                    </select>
                  </p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={profile.rules.nightAutoSwitchEnabled}
                  onClick={() =>
                    onChangeRules({
                      ...profile.rules,
                      nightAutoSwitchEnabled: !profile.rules.nightAutoSwitchEnabled,
                    })
                  }
                  className={`relative w-10 h-5 rounded-full transition-colors shrink-0 cursor-pointer ${
                    profile.rules.nightAutoSwitchEnabled ? 'bg-[#EA843D]' : 'bg-white/15'
                  }`}
                >
                  <span
                    className={`absolute top-0.5 left-0.5 w-4 h-4 rounded-full bg-white transition-transform ${
                      profile.rules.nightAutoSwitchEnabled ? 'translate-x-5' : 'translate-x-0'
                    }`}
                  />
                </button>
              </div>

              {/* Rule 2: Study Mode Focus 90 + Chill 80 */}
              <div className="rounded-xl bg-[#050507]/85 border border-white/[0.09] p-3.5 flex items-start justify-between gap-3">
                <div className="space-y-1.5 min-w-0">
                  <div className="flex items-center gap-2 text-xs font-bold text-white">
                    <GraduationCap className="w-3.5 h-3.5 text-[#EA843D] shrink-0" />
                    <span>Study Mode Auto-Switch</span>
                  </div>
                  <p className="text-[11px] text-zinc-400 leading-relaxed">
                    When I click <span className="text-zinc-200 font-semibold">Study Mode</span>, auto switch VIBE LAB to{' '}
                    <span className="font-data text-zinc-200">Focus 90 · Chill 80</span> and queue calm focus tracks.
                  </p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={profile.rules.studyModeAutoSwitchEnabled}
                  onClick={() =>
                    onChangeRules({
                      ...profile.rules,
                      studyModeAutoSwitchEnabled: !profile.rules.studyModeAutoSwitchEnabled,
                    })
                  }
                  className={`relative w-10 h-5 rounded-full transition-colors shrink-0 cursor-pointer ${
                    profile.rules.studyModeAutoSwitchEnabled ? 'bg-[#EA843D]' : 'bg-white/15'
                  }`}
                >
                  <span
                    className={`absolute top-0.5 left-0.5 w-4 h-4 rounded-full bg-white transition-transform ${
                      profile.rules.studyModeAutoSwitchEnabled ? 'translate-x-5' : 'translate-x-0'
                    }`}
                  />
                </button>
              </div>
            </div>
          )}
        </div>

        {/* My Vibes Row (up to 10 Saved Vibes with 2x2 Cover Collages) */}
        <section className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold text-white tracking-tight">My Vibes</h3>
              <p className="text-xs text-zinc-400">
                Save up to 10 custom vibes with their cover collage and exact slider DNA.
              </p>
            </div>
            <span className="font-data tabular-nums text-xs text-zinc-400">
              {profile.savedVibes.length} / 10 saved
            </span>
          </div>

          {profile.savedVibes.length === 0 ? (
            <div className="rounded-xl bg-[#0A0C12]/75 border border-white/[0.07] px-4 py-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="text-xs text-zinc-300">
                Dial the 5 sliders above, give your mix a name, and hit{' '}
                <span className="text-white font-semibold">Save Vibe</span> to pin it here.
              </div>
              <button
                type="button"
                onClick={handleSaveClick}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/[0.08] hover:bg-white/[0.14] text-xs font-semibold text-white shrink-0 cursor-pointer"
              >
                <BookmarkPlus className="w-3.5 h-3.5 text-[#EA843D]" />
                <span>Save Current Vibe</span>
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 2xl:grid-cols-5 gap-2.5 md:gap-3 lg:gap-4">
              {profile.savedVibes.map((vibe) => (
                <div
                  key={vibe.id}
                  role="button"
                  tabIndex={0}
                  onClick={() => onLoadSavedVibe(vibe)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      onLoadSavedVibe(vibe);
                    }
                  }}
                  className="group relative rounded-xl bg-[#0A0C12]/85 hover:bg-[#11141E]/95 border border-white/[0.08] hover:border-[#EA843D]/45 p-3 h-full flex flex-col justify-between transition-colors cursor-pointer text-left min-w-0"
                >
                  <div className="relative">
                    <CollageThumbnail covers={vibe.coverUrls} title={vibe.name} />
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onDeleteSavedVibe(vibe.id);
                      }}
                      aria-label={`Delete saved vibe ${vibe.name}`}
                      className="absolute top-1.5 right-1.5 w-6 h-6 rounded-md bg-black/70 hover:bg-red-500/80 text-zinc-300 hover:text-white flex items-center justify-center opacity-0 group-hover:opacity-100 focus:opacity-100 transition-opacity cursor-pointer"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </div>

                  <div className="mt-2.5 space-y-1">
                    <div className="text-xs font-bold text-white truncate">{vibe.name}</div>
                    <div className="font-data tabular-nums text-[10px] text-zinc-400 truncate">
                      E{vibe.sliders.energy} · C{vibe.sliders.chill} · H{vibe.sliders.hype} · F
                      {vibe.sliders.focus} · M{vibe.sliders.mood}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Live Infinite Mix Tracklist */}
        <section className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <h3 className="text-sm font-bold text-white tracking-tight">Live Infinite Mix</h3>
              {isFetching && (
                <span className="inline-flex items-center gap-1.5 text-[11px] text-[#EA843D] font-medium">
                  <Loader2 className="w-3 h-3 animate-spin" />
                  <span>Tuning...</span>
                </span>
              )}
              {!isFetching && elapsedMs !== null && (
                <span className="font-data tabular-nums text-[11px] text-zinc-400">
                  {songs.length} tracks · {elapsedMs < 1000 ? `${elapsedMs}ms` : `${(elapsedMs / 1000).toFixed(1)}s`}
                </span>
              )}
            </div>

            <div className="flex items-center gap-1.5 text-[11px] text-zinc-400">
              <Clock className="w-3 h-3 text-[#EA843D]" />
              <span>Auto-queues next 20 gaplessly before the mix ends</span>
            </div>
          </div>

          <div className="rounded-2xl bg-[#0A0C12]/88 backdrop-blur-md border border-white/[0.08] divide-y divide-white/[0.06] overflow-hidden">
            {songs.length === 0 && isFetching ? (
              <div className="p-10 flex flex-col items-center justify-center gap-2.5 text-zinc-400 text-xs">
                <Loader2 className="w-5 h-5 animate-spin text-[#EA843D]" />
                <span>Building your custom vibe mix...</span>
              </div>
            ) : songs.length === 0 ? (
              <div className="p-8 text-center text-xs text-zinc-400">
                Move any slider above to generate your live mix.
              </div>
            ) : (
              songs.map((song, idx) => {
                const isCurrent = activePlayingSongId === song.id;
                const isPlayingThis = isCurrent && isAudioPlaying;
                const isFav = favoriteIds.has(song.id);
                const isPopped = poppedSongIds.has(song.id);
                const popCount = popCounts[song.id] ?? 0;

                return (
                  <div
                    key={`${song.id}-${idx}`}
                    onClick={() => {
                      if (isPlayingThis && onTogglePlayPause) {
                        onTogglePlayPause();
                      } else {
                        onPlaySong(song);
                      }
                    }}
                    className={`group flex items-center gap-2.5 sm:gap-3 px-3 sm:px-3.5 py-2.5 transition-colors cursor-pointer ${
                      isCurrent
                        ? 'bg-[#EA843D]/12'
                        : 'hover:bg-white/[0.04]'
                    }`}
                  >
                    {/* Index / Play indicator */}
                    <div className="w-6 text-center shrink-0">
                      {isPlayingThis ? (
                        <Pause className="w-3.5 h-3.5 text-[#EA843D] mx-auto fill-current" />
                      ) : (
                        <span
                          className={`font-data tabular-nums text-[11px] ${
                            isCurrent ? 'text-[#EA843D] font-bold' : 'text-zinc-500 group-hover:text-white'
                          }`}
                        >
                          {String(idx + 1).padStart(2, '0')}
                        </span>
                      )}
                    </div>

                    {/* Cover with resilient fallback */}
                    <div className="relative w-11 h-11 rounded-lg overflow-hidden bg-[#141720] shrink-0 border border-white/[0.06] flex items-center justify-center">
                      <Music2 className="w-4 h-4 text-zinc-600 absolute" aria-hidden="true" />
                      {song.cover_url && (
                        <img
                          src={song.cover_url}
                          alt={song.title}
                          loading="lazy"
                          referrerPolicy="no-referrer"
                          onError={(e) => {
                            if (song.youtube_id && !e.currentTarget.src.includes('mqdefault.jpg')) {
                              e.currentTarget.src = `https://i.ytimg.com/vi/${song.youtube_id}/mqdefault.jpg`;
                            } else {
                              e.currentTarget.style.display = 'none';
                            }
                          }}
                          className="relative w-full h-full object-cover"
                        />
                      )}
                    </div>

                    {/* Title / Artist / Style */}
                    <div className="min-w-0 flex-1">
                      <div
                        className={`text-sm font-semibold truncate ${
                          isCurrent ? 'text-[#EA843D]' : 'text-white'
                        }`}
                      >
                        {song.title}
                      </div>
                      <div className="text-xs text-zinc-400 truncate">
                        <span>{song.artist}</span>
                        <span className="mx-1.5 text-zinc-600">·</span>
                        <span className="text-zinc-500">{song.vibeStyleLabel}</span>
                        <span className="mx-1.5 text-zinc-600 hidden sm:inline">·</span>
                        <span className="font-data tabular-nums text-zinc-500 hidden sm:inline">
                          {song.vibeMatchPct}% match
                        </span>
                      </div>
                    </div>

                    {/* Duration */}
                    <span className="hidden md:inline font-data tabular-nums text-xs text-zinc-500 shrink-0 w-10 text-right">
                      {formatDuration(song.durationSec)}
                    </span>

                    {/* Actions */}
                    <div
                      className="flex items-center gap-1.5 shrink-0"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <OfflineDownloadButton
                        target={{ kind: 'song', song }}
                        compact
                        onPlayCcTrack={onPlayCcTrack}
                      />

                      <AddToPlaylistButton
                        song={{
                          songTitle: song.title,
                          artist: song.artist,
                          coverUrl: song.cover_url,
                          previewUrl: song.preview_url,
                          fullUrl: song.audio_url,
                        }}
                        size="sm"
                        variant="box"
                      />

                      <button
                        type="button"
                        onClick={() => onToggleFavoriteSong(song)}
                        title="Like track (boosts this vibe style)"
                        aria-label={`Like ${song.title}`}
                        className={`h-8 w-8 rounded-lg border flex items-center justify-center transition-colors cursor-pointer ${
                          isFav
                            ? 'bg-[#EA843D]/18 border-[#EA843D]/45 text-[#EA843D]'
                            : 'bg-white/[0.04] hover:bg-white/[0.1] border-white/[0.08] text-zinc-300 hover:text-white'
                        }`}
                      >
                        <Heart className={`w-3.5 h-3.5 ${isFav ? 'fill-current' : ''}`} />
                      </button>

                      <button
                        type="button"
                        aria-pressed={isPopped}
                        onClick={() => onPopSong(song)}
                        title={isPopped ? 'Tap to un-POP track' : 'POP track (boosts this vibe style)'}
                        aria-label={isPopped ? `Un-POP ${song.title}` : `POP ${song.title}`}
                        className={`h-8 px-2 sm:px-2.5 rounded-lg border inline-flex items-center gap-1 text-[11px] font-bold transition-colors cursor-pointer ${
                          isPopped
                            ? 'bg-[#EA843D] border-[#EA843D] text-[#050507]'
                            : 'bg-white/[0.04] hover:bg-white/[0.1] border-white/[0.08] text-[#EA843D] hover:border-[#EA843D]/45'
                        }`}
                      >
                        <Flame className="w-3 h-3" />
                        <span className="hidden sm:inline">POP</span>
                        {popCount > 0 && (
                          <span className="font-data tabular-nums">{popCount}</span>
                        )}
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          if (isPlayingThis && onTogglePlayPause) {
                            onTogglePlayPause();
                          } else {
                            onPlaySong(song);
                          }
                        }}
                        aria-label={isPlayingThis ? `Pause ${song.title}` : `Play ${song.title}`}
                        className="h-8 w-8 rounded-lg bg-[#EA843D] hover:bg-[#F3934E] text-[#050507] flex items-center justify-center transition-colors cursor-pointer"
                      >
                        {isPlayingThis ? (
                          <Pause className="w-3.5 h-3.5 fill-current" />
                        ) : (
                          <Play className="w-3.5 h-3.5 fill-current ml-0.5" />
                        )}
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {/* Load More 20 / Infinite Mix Footer */}
          {songs.length > 0 && (
            <div className="flex items-center justify-between pt-1">
              <span className="text-[11px] text-zinc-500">
                Skipping under 10s softens a style · Liking or POPing boosts it
              </span>
              <button
                type="button"
                onClick={onLoadNext20}
                disabled={isLoadingMore}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 text-xs font-semibold text-white transition-colors cursor-pointer"
              >
                {isLoadingMore ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin text-[#EA843D]" />
                    <span>Loading next 20...</span>
                  </>
                ) : (
                  <>
                    <InfinityIcon className="w-3.5 h-3.5 text-[#EA843D]" />
                    <span>Append Next 20 Songs</span>
                  </>
                )}
              </button>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
