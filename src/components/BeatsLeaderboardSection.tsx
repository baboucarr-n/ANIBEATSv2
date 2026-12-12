import { useMemo, useState } from 'react';
import {
  ArrowDownRight,
  ArrowUpRight,
  Award,
  CalendarClock,
  Crown,
  Flame,
  Headphones,
  PlaySquare,
  RefreshCw,
  Sparkles,
  Trophy,
  Upload,
  User,
} from 'lucide-react';
import type {
  BeatsLeaderboardEntry,
  BeatsLeaderboardResponse,
  BeatsUserRewardProfile,
} from '../types/beatsRewards';
import { BEATS_RANKS_CATALOG } from '../utils/beatsRanks';

interface BeatsLeaderboardSectionProps {
  data: BeatsLeaderboardResponse | null;
  loading: boolean;
  username: string;
  onChangeUsername: (nextName: string) => void;
  onRefresh: () => void;
  onInspectUser: (username: string) => void;
  onOpenCertificate: (profile: BeatsUserRewardProfile) => void;
}

function formatDailyCountdown(nextIso: string): string {
  const diffMs = Date.parse(nextIso) - Date.now();
  if (!Number.isFinite(diffMs) || diffMs <= 0) return 'Refreshing soon';
  const totalMins = Math.floor(diffMs / 60000);
  const hours = Math.floor(totalMins / 60);
  const mins = totalMins % 60;
  return `${hours}h ${mins}m`;
}

function formatRankDelta(entry: BeatsLeaderboardEntry): string | null {
  if (entry.isNewToday) return 'New';
  if (entry.dailyDelta === null || entry.dailyDelta === 0) return null;
  return entry.dailyDelta > 0 ? `+${entry.dailyDelta}` : `${entry.dailyDelta}`;
}

export function BeatsLeaderboardSection({
  data,
  loading,
  username,
  onChangeUsername,
  onRefresh,
  onInspectUser,
  onOpenCertificate,
}: BeatsLeaderboardSectionProps) {
  const [boardView, setBoardView] = useState<'live' | 'daily'>('live');
  const [editingHandle, setEditingHandle] = useState(false);
  const [draftHandle, setDraftHandle] = useState(username);

  const currentProfile = data?.currentUserProfile ?? null;
  const rows = useMemo(() => {
    if (!data) return [];
    return boardView === 'daily' ? data.dailyTop10 : data.liveTop10;
  }, [boardView, data]);

  const countdownLabel = useMemo(
    () => (data?.nextDailyUpdateAt ? formatDailyCountdown(data.nextDailyUpdateAt) : 'Daily'),
    [data?.nextDailyUpdateAt]
  );

  const handleSaveName = () => {
    const cleaned = draftHandle.trim().slice(0, 32) || 'Baboucarr';
    setDraftHandle(cleaned);
    onChangeUsername(cleaned);
    setEditingHandle(false);
  };

  return (
    <section
      id="beats-leaderboard"
      aria-labelledby="beats-leaderboard-heading"
      className="pt-8 pb-16 border-t border-white/10"
    >
      <div className="rounded-2xl bg-[#0A0B0F] border border-white/10 shadow-[0_24px_60px_-24px_rgba(0,0,0,0.85)] p-6 sm:p-8 space-y-8">
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-5 border-b border-white/10 pb-6">
          <div className="max-w-2xl">
            <p className="font-data text-[11px] font-bold uppercase tracking-[0.18em] text-[#EA843D]">
              BEATS Rewards · Points &amp; Ranks
            </p>
            <h3
              id="beats-leaderboard-heading"
              className="text-2xl sm:text-3xl font-extrabold text-white mt-1.5 tracking-tight"
            >
              BEATS Leaderboard
            </h3>
            <p className="text-sm text-zinc-400 mt-2 leading-relaxed">
              Earn points across all eight BEATS rooms, Free Library, and ON THE RADAR. Climb from Newcomer to Rising Star and Music Legend.
            </p>
          </div>

          {/* Daily Update Cadence + View Switch */}
          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <div className="inline-flex items-center gap-1.5 text-[11px] text-zinc-400 font-data tabular-nums">
              <CalendarClock className="w-3.5 h-3.5 text-[#EA843D]" aria-hidden="true" />
              <span>
                {data?.dateKey || 'Today'} · Next in {countdownLabel}
              </span>
            </div>

            <div
              role="tablist"
              aria-label="BEATS Leaderboard view"
              className="inline-flex items-center p-1 rounded-xl bg-[#060608] border border-white/10"
            >
              <button
                type="button"
                role="tab"
                aria-selected={boardView === 'live'}
                onClick={() => setBoardView('live')}
                className={`px-3 py-1 rounded-lg text-xs font-semibold whitespace-nowrap cursor-pointer transition-colors ${
                  boardView === 'live'
                    ? 'bg-[#EA843D] text-[#08080A]'
                    : 'text-zinc-400 hover:text-white'
                }`}
              >
                Top 10 Live
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={boardView === 'daily'}
                onClick={() => setBoardView('daily')}
                className={`px-3 py-1 rounded-lg text-xs font-semibold whitespace-nowrap cursor-pointer transition-colors ${
                  boardView === 'daily'
                    ? 'bg-[#EA843D] text-[#08080A]'
                    : 'text-zinc-400 hover:text-white'
                }`}
              >
                Daily Snapshot
              </button>
            </div>

            <button
              type="button"
              onClick={onRefresh}
              aria-label="Refresh BEATS Leaderboard"
              className="w-9 h-9 rounded-xl bg-[#060608] border border-white/10 hover:border-white/25 text-zinc-400 hover:text-white inline-flex items-center justify-center cursor-pointer transition-colors"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            </button>
          </div>
        </div>

        {/* Active User Profile & Rank Card + Earning Guide */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
          {/* Your BEATS Profile & Rank */}
          <div className="lg:col-span-5 rounded-xl bg-[#06070A] text-white border border-white/10 p-6 flex flex-col justify-between gap-5 shadow-[0_18px_44px_-22px_rgba(0,0,0,0.85)]">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="font-data text-[10px] font-bold uppercase tracking-[0.16em] text-zinc-500">
                  Your BEATS Profile &amp; Rank
                </p>
                {editingHandle ? (
                  <div className="mt-2 flex items-center gap-1.5">
                    <input
                      type="text"
                      maxLength={32}
                      value={draftHandle}
                      onChange={(e) => setDraftHandle(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') handleSaveName();
                      }}
                      aria-label="Edit BEATS username"
                      className="w-40 px-2.5 py-1.5 rounded-lg bg-[#0B0C11] border border-[#EA843D] text-xs font-semibold text-white focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={handleSaveName}
                      className="px-3 py-1.5 rounded-lg bg-[#EA843D] text-[#08080A] text-xs font-bold cursor-pointer"
                    >
                      Save
                    </button>
                  </div>
                ) : (
                  <div className="mt-1.5 flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => onInspectUser(currentProfile?.username || username)}
                      className={`text-xl font-extrabold truncate text-left cursor-pointer hover:underline ${
                        currentProfile?.rank.isGoldName ? 'text-amber-300' : 'text-white'
                      }`}
                    >
                      {currentProfile?.username || username}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setDraftHandle(currentProfile?.username || username);
                        setEditingHandle(true);
                      }}
                      className="text-[11px] text-zinc-400 hover:text-white underline cursor-pointer shrink-0"
                    >
                      Switch
                    </button>
                  </div>
                )}
                <p className="text-xs text-zinc-400 mt-1">
                  Rank:{' '}
                  <span className="font-semibold text-[#EA843D]">
                    {currentProfile?.rank.title || 'Newcomer'}
                  </span>
                  <span aria-hidden="true"> · </span>
                  <span>Badge: {currentProfile?.rank.badge || 'Fresh face'}</span>
                </p>
              </div>

              <div className="text-right shrink-0">
                <p className="font-data text-3xl font-extrabold text-[#EA843D] tabular-nums">
                  {(currentProfile?.points ?? 0).toLocaleString()}
                </p>
                <p className="font-data text-[10px] uppercase tracking-[0.14em] text-zinc-500">
                  Total Points
                </p>
              </div>
            </div>

            {/* Progress bar to next rank */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-[11px] text-zinc-400 tabular-nums">
                <span>
                  {currentProfile?.rank.nextRankTitle
                    ? `Next: ${currentProfile.rank.nextRankTitle} (${currentProfile.rank.nextRankMinPoints} pts)`
                    : 'Top Tier Unlocked: Music Legend'}
                </span>
                <span>
                  {currentProfile?.rank.nextRankTitle
                    ? `${currentProfile.rank.pointsToNextRank} pts to go`
                    : '100%'}
                </span>
              </div>
              <div className="h-1.5 rounded-full bg-white/[0.08] overflow-hidden">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-[#EA843D] to-[#FF6B1A] transition-all"
                  style={{ width: `${currentProfile?.rank.progressPercent ?? 0}%` }}
                />
              </div>
            </div>

            {/* Certificate CTA (Music Legend) or Profile CTA */}
            <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-white/10">
              {currentProfile?.rank.hasCertificate ? (
                <button
                  type="button"
                  onClick={() => onOpenCertificate(currentProfile)}
                  className="inline-flex items-center gap-1.5 min-h-[36px] px-3.5 py-1.5 rounded-lg bg-[#EA843D] text-[#08080A] text-xs font-bold cursor-pointer hover:bg-[#F39652] transition-colors"
                >
                  <Award className="w-3.5 h-3.5" />
                  <span>View / Download Legend Certificate</span>
                </button>
              ) : (
                <span className="text-[11px] text-zinc-400">
                  500+ pts unlocks Gold Name &amp; Digital Certificate
                </span>
              )}

              <button
                type="button"
                onClick={() => onInspectUser(currentProfile?.username || username)}
                className="text-xs font-semibold text-[#EA843D] hover:underline cursor-pointer"
              >
                Open Profile →
              </button>
            </div>
          </div>

          {/* Right Column: Point Rules + 3 Ranks */}
          <div className="lg:col-span-7 flex flex-col justify-between gap-4">
            {/* Point Rules Strip */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="rounded-xl bg-[#06070A] border border-white/10 p-3.5">
                <div className="flex items-center justify-between text-zinc-400">
                  <Headphones className="w-4 h-4 text-[#0EA5FF]" aria-hidden="true" />
                  <span className="font-data text-xs font-bold text-[#0EA5FF] tabular-nums">+1 pt</span>
                </div>
                <p className="text-xs font-semibold text-white mt-2">Listen to song</p>
                <p className="font-data text-[11px] text-zinc-500 tabular-nums mt-0.5">
                  You: {currentProfile?.listensCount ?? 0}
                </p>
              </div>

              <div className="rounded-xl bg-[#06070A] border border-white/10 p-3.5">
                <div className="flex items-center justify-between text-zinc-400">
                  <PlaySquare className="w-4 h-4 text-[#0EA5FF]" aria-hidden="true" />
                  <span className="font-data text-xs font-bold text-[#0EA5FF] tabular-nums">+1 pt</span>
                </div>
                <p className="text-xs font-semibold text-white mt-2">Watch video</p>
                <p className="font-data text-[11px] text-zinc-500 tabular-nums mt-0.5">
                  You: {currentProfile?.videosCount ?? 0}
                </p>
              </div>

              <div className="rounded-xl bg-[#06070A] border border-white/10 p-3.5">
                <div className="flex items-center justify-between text-zinc-400">
                  <Flame className="w-4 h-4 text-[#EA843D]" aria-hidden="true" />
                  <span className="font-data text-xs font-bold text-[#EA843D] tabular-nums">+2 pts</span>
                </div>
                <p className="text-xs font-semibold text-white mt-2">POP a song</p>
                <p className="font-data text-[11px] text-zinc-500 tabular-nums mt-0.5">
                  You: {currentProfile?.popsCount ?? 0}
                </p>
              </div>

              <div className="rounded-xl bg-[#06070A] border border-white/10 p-3.5">
                <div className="flex items-center justify-between text-zinc-400">
                  <Upload className="w-4 h-4 text-emerald-400" aria-hidden="true" />
                  <span className="font-data text-xs font-bold text-emerald-400 tabular-nums">+10 pts</span>
                </div>
                <p className="text-xs font-semibold text-white mt-2">Approved Upload</p>
                <p className="font-data text-[11px] text-zinc-500 tabular-nums mt-0.5">
                  You: {currentProfile?.approvedUploadsCount ?? 0}
                </p>
              </div>
            </div>

            {/* 3 User Ranks & Perks */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {BEATS_RANKS_CATALOG.map((tier) => {
                const isCurrentTier = currentProfile?.rank.tier === tier.tier;
                const isLegend = tier.tier === 'music_legend';

                return (
                  <div
                    key={tier.tier}
                    className={`rounded-xl p-4 border transition-colors ${
                      isCurrentTier
                        ? isLegend
                          ? 'bg-amber-500/10 text-white border-amber-400/50'
                          : 'bg-[#EA843D]/12 text-white border-[#EA843D]/50'
                        : 'bg-[#06070A] border-white/10 text-zinc-200'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`text-xs font-bold ${
                          isLegend
                            ? 'text-amber-300'
                            : isCurrentTier
                              ? 'text-[#EA843D]'
                              : 'text-white'
                        }`}
                      >
                        {tier.title}
                      </span>
                      <span className="font-data text-[10px] font-semibold tabular-nums text-zinc-400">
                        {tier.rangeLabel}
                      </span>
                    </div>
                    <p className="text-[11px] mt-1 text-zinc-400">
                      Badge:{' '}
                      <span className="font-semibold text-zinc-200">{tier.badge}</span>
                    </p>
                    <p className="text-[11px] mt-1 leading-snug text-zinc-400">
                      {tier.perkSummary}
                    </p>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* Top 10 BEATS Users Leaderboard Table */}
        <div className="rounded-xl bg-[#06070A] border border-white/10 overflow-hidden">
          <div className="px-4 sm:px-5 py-3.5 border-b border-white/10 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Trophy className="w-4 h-4 text-[#EA843D]" aria-hidden="true" />
              <h4 className="text-sm font-bold text-white">
                Top 10 BEATS Listeners {boardView === 'daily' ? `· Daily Snapshot (${data?.dateKey || ''})` : ''}
              </h4>
            </div>
            <span className="font-data text-[11px] text-zinc-400 tabular-nums">
              {data?.totalTrackedUsers ?? rows.length} Ranked Listeners
            </span>
          </div>

          {loading && rows.length === 0 ? (
            <div className="p-5 space-y-2.5">
              {Array.from({ length: 4 }).map((_, idx) => (
                <div key={idx} className="h-12 rounded-lg bg-white/[0.04] animate-pulse" />
              ))}
            </div>
          ) : rows.length === 0 ? (
            <div className="p-8 text-center text-xs text-zinc-400">
              Start listening, watching videos, popping songs, or publishing an upload to claim #1 on the BEATS Leaderboard.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-white/10 text-[10px] font-data uppercase tracking-[0.14em] text-zinc-500">
                    <th className="py-3 pl-4 sm:pl-5 pr-2 w-20">Rank</th>
                    <th className="py-3 px-3">Listener</th>
                    <th className="py-3 px-3">Tier &amp; Badge</th>
                    <th className="py-3 px-3 text-right">Uploads</th>
                    <th className="py-3 pl-3 pr-4 sm:pr-5 text-right">Points</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.06] text-xs sm:text-sm">
                  {rows.slice(0, 10).map((entry) => {
                    const deltaLabel = formatRankDelta(entry);
                    const isSelf =
                      entry.username.toLowerCase() === username.trim().toLowerCase();

                    return (
                      <tr
                        key={`${entry.position}-${entry.username}`}
                        onClick={() => onInspectUser(entry.username)}
                        className={`cursor-pointer transition-colors ${
                          isSelf
                            ? 'bg-[#EA843D]/[0.09] hover:bg-[#EA843D]/[0.14]'
                            : 'hover:bg-white/[0.03]'
                        }`}
                      >
                        <td className="py-3 pl-4 sm:pl-5 pr-2 font-data tabular-nums">
                          <div className="flex items-center gap-1.5">
                            <span
                              className={`font-bold ${
                                entry.position === 1
                                  ? 'text-amber-300'
                                  : entry.position <= 3
                                    ? 'text-[#EA843D]'
                                    : 'text-zinc-400'
                              }`}
                            >
                              #{entry.position}
                            </span>
                            {deltaLabel && (
                              <span
                                className={`inline-flex items-center text-[10px] font-semibold ${
                                  deltaLabel.startsWith('+')
                                    ? 'text-emerald-400'
                                    : deltaLabel === 'New'
                                      ? 'text-[#EA843D]'
                                      : 'text-rose-400'
                                }`}
                              >
                                {deltaLabel.startsWith('+') && (
                                  <ArrowUpRight className="w-2.5 h-2.5" aria-hidden="true" />
                                )}
                                {deltaLabel.startsWith('-') && (
                                  <ArrowDownRight className="w-2.5 h-2.5" aria-hidden="true" />
                                )}
                                <span>{deltaLabel}</span>
                              </span>
                            )}
                          </div>
                        </td>

                        <td className="py-3 px-3">
                          <div className="flex items-center gap-2 min-w-0">
                            {entry.isGoldName ? (
                              <Crown className="w-3.5 h-3.5 text-amber-300 shrink-0" aria-hidden="true" />
                            ) : entry.rankTier === 'rising_star' ? (
                              <Sparkles className="w-3.5 h-3.5 text-[#EA843D] shrink-0" aria-hidden="true" />
                            ) : (
                              <User className="w-3.5 h-3.5 text-zinc-500 shrink-0" aria-hidden="true" />
                            )}
                            <span
                              className={`font-bold truncate ${
                                entry.isGoldName ? 'text-amber-300' : 'text-white'
                              }`}
                            >
                              {entry.username}
                            </span>
                            {isSelf && (
                              <span className="font-data text-[10px] text-zinc-400 shrink-0">
                                (You)
                              </span>
                            )}
                          </div>
                        </td>

                        <td className="py-3 px-3">
                          <div className="flex items-center gap-1.5 text-xs">
                            <span
                              className={`font-semibold ${
                                entry.isGoldName
                                  ? 'text-amber-300'
                                  : entry.rankTier === 'rising_star'
                                    ? 'text-[#EA843D]'
                                    : 'text-zinc-300'
                              }`}
                            >
                              {entry.rankTitle}
                            </span>
                            <span aria-hidden="true" className="text-zinc-600">·</span>
                            <span className="font-data text-[11px] text-zinc-400">
                              {entry.rankBadge}
                            </span>
                            {entry.hasCertificate && (
                              <>
                                <span aria-hidden="true" className="text-zinc-600">·</span>
                                <Award
                                  className="w-3.5 h-3.5 text-amber-300 shrink-0"
                                  aria-label="Certificate unlocked"
                                />
                              </>
                            )}
                          </div>
                        </td>

                        <td className="py-3 px-3 text-right font-data text-xs text-zinc-400 tabular-nums">
                          {entry.uploadsCount} {entry.uploadsCount === 1 ? 'upload' : 'uploads'}
                        </td>

                        <td className="py-3 pl-3 pr-4 sm:pr-5 text-right font-data font-bold text-[#EA843D] tabular-nums">
                          {entry.points.toLocaleString()} pts
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
