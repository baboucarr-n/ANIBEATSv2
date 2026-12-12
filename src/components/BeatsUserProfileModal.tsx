import { Award, Crown, Flame, Headphones, PlaySquare, Sparkles, Upload, User, X } from 'lucide-react';
import type { BeatsUserRewardProfile } from '../types/beatsRewards';

interface BeatsUserProfileModalProps {
  profile: BeatsUserRewardProfile | null;
  open: boolean;
  onClose: () => void;
  onOpenCertificate: (profile: BeatsUserRewardProfile) => void;
}

export function BeatsUserProfileModal({
  profile,
  open,
  onClose,
  onOpenCertificate,
}: BeatsUserProfileModalProps) {
  if (!open || !profile) return null;

  const isLegend = profile.rank.tier === 'music_legend';
  const isRisingStar = profile.rank.tier === 'rising_star';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="beats-user-profile-dialog-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-lg rounded-2xl bg-[#0A0B0F] border border-white/12 shadow-[0_28px_72px_-18px_rgba(0,0,0,0.9)] overflow-hidden text-[#F4F2EE]"
      >
        <div className="px-5 py-4 border-b border-white/10 bg-[#070709] flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div
              className={`w-9 h-9 rounded-full inline-flex items-center justify-center shrink-0 border ${
                isLegend
                  ? 'bg-amber-400/15 border-amber-400/45 text-amber-300'
                  : isRisingStar
                    ? 'bg-[#EA843D]/15 border-[#EA843D]/45 text-[#EA843D]'
                    : 'bg-white/[0.06] border-white/12 text-zinc-300'
              }`}
            >
              {isLegend ? (
                <Crown className="w-4 h-4" />
              ) : isRisingStar ? (
                <Sparkles className="w-4 h-4" />
              ) : (
                <User className="w-4 h-4" />
              )}
            </div>
            <div className="min-w-0">
              <p className="font-data text-[10px] font-bold uppercase tracking-[0.14em] text-zinc-400">
                BEATS Listener Profile
              </p>
              <h3
                id="beats-user-profile-dialog-title"
                className={`text-lg font-extrabold truncate ${
                  isLegend ? 'text-amber-300' : 'text-white'
                }`}
              >
                {profile.username}
              </h3>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close user profile"
            className="w-8 h-8 rounded-lg bg-white/[0.06] hover:bg-white/12 text-zinc-300 hover:text-white inline-flex items-center justify-center cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 sm:p-6 space-y-5">
          {/* Rank & Points Overview */}
          <div className="rounded-xl bg-[#07080B] border border-white/10 p-4 flex flex-wrap items-center justify-between gap-4">
            <div>
              <p className="font-data text-[10px] font-bold uppercase tracking-[0.14em] text-zinc-500">
                Current Rank
              </p>
              <p
                className={`text-lg font-bold mt-0.5 ${
                  isLegend ? 'text-amber-300' : isRisingStar ? 'text-[#EA843D]' : 'text-white'
                }`}
              >
                {profile.rank.title}
              </p>
              <p className="text-xs text-zinc-400 mt-0.5">
                Badge: <span className="font-semibold text-zinc-200">{profile.rank.badge}</span>
              </p>
            </div>

            <div className="text-right">
              <p className="font-data text-[10px] font-bold uppercase tracking-[0.14em] text-zinc-500">
                Total Points
              </p>
              <p className="font-data text-2xl font-extrabold text-[#EA843D] tabular-nums mt-0.5">
                {profile.points.toLocaleString()}
              </p>
            </div>
          </div>

          {/* Progress toward next rank */}
          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="text-zinc-400">
                {profile.rank.nextRankTitle
                  ? `Progress to ${profile.rank.nextRankTitle}`
                  : 'Highest BEATS Rank Reached'}
              </span>
              <span className="font-data font-semibold text-white tabular-nums">
                {profile.rank.nextRankTitle
                  ? `${profile.rank.pointsToNextRank} pts left`
                  : 'Music Legend'}
              </span>
            </div>
            <div className="h-2 rounded-full bg-white/[0.08] overflow-hidden">
              <div
                className="h-full rounded-full bg-gradient-to-r from-[#EA843D] to-[#FF6B1A] transition-all"
                style={{ width: `${profile.rank.progressPercent}%` }}
              />
            </div>
            <p className="text-xs text-zinc-400 leading-relaxed">{profile.rank.perkSummary}</p>
          </div>

          {/* Breakdown Metrics */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            <div className="rounded-xl bg-[#07080B] border border-white/10 p-3">
              <Headphones className="w-3.5 h-3.5 text-[#0EA5FF] mb-1.5" aria-hidden="true" />
              <p className="font-data text-base font-bold text-white tabular-nums">
                {profile.listensCount}
              </p>
              <p className="text-[11px] text-zinc-400">Listens (1pt)</p>
            </div>
            <div className="rounded-xl bg-[#07080B] border border-white/10 p-3">
              <PlaySquare className="w-3.5 h-3.5 text-[#0EA5FF] mb-1.5" aria-hidden="true" />
              <p className="font-data text-base font-bold text-white tabular-nums">
                {profile.videosCount}
              </p>
              <p className="text-[11px] text-zinc-400">Videos (1pt)</p>
            </div>
            <div className="rounded-xl bg-[#07080B] border border-white/10 p-3">
              <Flame className="w-3.5 h-3.5 text-[#EA843D] mb-1.5" aria-hidden="true" />
              <p className="font-data text-base font-bold text-white tabular-nums">
                {profile.popsCount}
              </p>
              <p className="text-[11px] text-zinc-400">POPs (2pts)</p>
            </div>
            <div className="rounded-xl bg-[#07080B] border border-white/10 p-3">
              <Upload className="w-3.5 h-3.5 text-emerald-400 mb-1.5" aria-hidden="true" />
              <p className="font-data text-base font-bold text-white tabular-nums">
                {profile.approvedUploadsCount}
              </p>
              <p className="text-[11px] text-zinc-400">Uploads (10pts)</p>
            </div>
          </div>

          {/* Music Legend Digital Certificate Trigger */}
          {profile.rank.hasCertificate ? (
            <button
              type="button"
              onClick={() => onOpenCertificate(profile)}
              className="w-full inline-flex items-center justify-center gap-2 min-h-[42px] px-4 py-2 rounded-xl bg-gradient-to-r from-[#EA843D] to-[#FF6B1A] hover:brightness-110 text-[#08080A] text-xs sm:text-sm font-bold cursor-pointer transition-all"
            >
              <Award className="w-4 h-4" />
              <span>View &amp; Download Music Legend Certificate</span>
            </button>
          ) : (
            <div className="rounded-xl bg-[#07080B] border border-white/10 px-4 py-3 flex items-center justify-between gap-3 text-xs text-zinc-400">
              <span>Digital Certificate unlocks at 500+ points (Music Legend).</span>
              <span className="font-data font-bold text-[#EA843D] tabular-nums shrink-0">
                {profile.points}/500
              </span>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
