import { useEffect, useRef, useState } from 'react';
import { motion } from 'motion/react';
import {
  ArrowRight,
  ArrowUp,
  Check,
  Flame,
  MessageSquare,
  Smile,
  Sparkles,
} from 'lucide-react';
import type { RewardUserProfile } from '../data/animeUniverseData';
import {
  getDailyQuestsProgress,
  type SingleDailyQuestStatus,
} from '../utils/rewardSystem';

interface DailyQuestsBlockProps {
  profile?: RewardUserProfile;
  onJumpToChat?: () => void;
  onJumpToRankings?: () => void;
}

function QuestIcon({ id, completed }: { id: SingleDailyQuestStatus['id']; completed: boolean }) {
  if (completed) {
    return <Check className="w-4 h-4" strokeWidth={2.75} />;
  }
  switch (id) {
    case 'chat':
      return <MessageSquare className="w-4 h-4" />;
    case 'sticker':
      return <Smile className="w-4 h-4" />;
    case 'vote':
      return <ArrowUp className="w-4 h-4" strokeWidth={2.5} />;
  }
}

const QUEST_PLAYFUL_ACCENT: Record<
  SingleDailyQuestStatus['id'],
  {
    badgeBg: string;
    barBg: string;
    xpBg: string;
  }
> = {
  chat: {
    badgeBg: 'bg-[#E9FCD4] border-[#A8E84A] text-[#121417]',
    barBg: 'bg-[#A8E84A]',
    xpBg: 'bg-[#E9FCD4] text-[#121417] border-[#A8E84A]',
  },
  sticker: {
    badgeBg: 'bg-[#FFE4EF] border-[#FF6B9D] text-[#121417]',
    barBg: 'bg-[#FF6B9D]',
    xpBg: 'bg-[#FFE4EF] text-[#121417] border-[#FF6B9D]',
  },
  vote: {
    badgeBg: 'bg-[#FFF0DB] border-[#EA843D] text-[#121417]',
    barBg: 'bg-[#EA843D]',
    xpBg: 'bg-[#FFF0DB] text-[#121417] border-[#EA843D]',
  },
};

const CONFETTI_PIECES = [
  { x: -34, y: -26, color: '#A8E84A', rotate: -25 },
  { x: -12, y: -34, color: '#FF6B9D', rotate: 18 },
  { x: 14, y: -32, color: '#38BDF8', rotate: -14 },
  { x: 34, y: -24, color: '#EA843D', rotate: 28 },
  { x: 24, y: 20, color: '#FACC15', rotate: 42 },
  { x: -24, y: 20, color: '#A78BFA', rotate: -36 },
];

export function DailyQuestsBlock({
  profile,
  onJumpToChat,
  onJumpToRankings,
}: DailyQuestsBlockProps) {
  const summary = getDailyQuestsProgress(profile);
  const allDone = summary.completedCount === summary.totalCount;
  const streakCount = Math.max(0, profile?.currentStreak ?? 0);

  const prevDoneRef = useRef<Record<string, boolean>>({});
  const [poppingIds, setPoppingIds] = useState<Record<string, boolean>>({});
  const chatDone = summary.quests[0]?.completed ?? false;
  const stickerDone = summary.quests[1]?.completed ?? false;
  const voteDone = summary.quests[2]?.completed ?? false;

  useEffect(() => {
    const statuses: { id: SingleDailyQuestStatus['id']; completed: boolean }[] = [
      { id: 'chat', completed: chatDone },
      { id: 'sticker', completed: stickerDone },
      { id: 'vote', completed: voteDone },
    ];
    const newlyCompleted: string[] = [];
    for (const q of statuses) {
      if (q.completed && prevDoneRef.current[q.id] === false) {
        newlyCompleted.push(q.id);
      }
      prevDoneRef.current[q.id] = q.completed;
    }
    if (newlyCompleted.length > 0) {
      setPoppingIds((prev) => {
        const next = { ...prev };
        for (const id of newlyCompleted) next[id] = true;
        return next;
      });
      const timer = window.setTimeout(() => {
        setPoppingIds((prev) => {
          const next = { ...prev };
          for (const id of newlyCompleted) delete next[id];
          return next;
        });
      }, 1400);
      return () => window.clearTimeout(timer);
    }
  }, [chatDone, stickerDone, voteDone]);

  return (
    <div id="daily-quests">
      {/* Playful Section Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 mb-6">
        <div className="inline-block rounded-2xl bg-white border-2 border-[#121417]/15 px-4 py-2.5 shadow-[0_4px_0_rgba(18,20,23,0.07)]">
          <p className="inline-flex items-center gap-1.5 font-data text-[11px] font-bold uppercase tracking-[0.16em] text-[#4B5563]">
            <Sparkles className="w-3.5 h-3.5 text-[#EA843D]" />
            <span>3 Quests Per Day · Auto-Resets Each Day</span>
          </p>
          <h3 className="mt-1 block text-2xl sm:text-3xl font-extrabold tracking-tight text-[#121417]">
            <span className="border-b-[3px] border-[#A8E84A] pb-0.5">Daily Quests</span>
          </h3>
        </div>

        <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
          {streakCount > 0 && (
            <span className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-white text-[#121417] border-2 border-[#EA843D] font-data text-xs font-bold shadow-[0_3px_0_rgba(234,132,61,0.2)]">
              <Flame className="w-3.5 h-3.5 text-[#EA843D] fill-[#EA843D]" />
              <span>
                You completed quests {streakCount} {streakCount === 1 ? 'day' : 'days'} in a row!
              </span>
            </span>
          )}

          <span
            className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full font-data text-xs font-bold tabular-nums border-2 shadow-[0_3px_0_rgba(18,20,23,0.07)] ${
              allDone
                ? 'bg-[#121417] text-[#A8E84A] border-[#A8E84A]'
                : 'bg-white text-[#121417] border-[#121417]/15'
            }`}
          >
            {allDone && <Check className="w-3.5 h-3.5" strokeWidth={2.75} />}
            <span>
              {summary.completedCount} / {summary.totalCount}{' '}
              {allDone ? 'All Done!' : 'Completed'}
            </span>
          </span>
        </div>
      </div>

      {/* 3 Playful Crisp White Quest Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {summary.quests.map((quest) => {
          const actionHandler =
            quest.id === 'vote' ? onJumpToRankings : onJumpToChat;
          const actionLabel = quest.id === 'vote' ? 'Vote Anime' : 'Go to Chat';
          const unitLabel =
            quest.id === 'chat'
              ? 'chats'
              : quest.id === 'sticker'
                ? 'stickers'
                : 'vote';
          const accent = QUEST_PLAYFUL_ACCENT[quest.id];
          const showConfetti = Boolean(poppingIds[quest.id]);

          return (
            <div
              key={quest.id}
              className="relative rounded-[20px] bg-white border-2 border-[#121417]/15 p-5 shadow-[0_5px_0_rgba(18,20,23,0.07)] flex flex-col justify-between gap-4 transition-transform duration-200 hover:-translate-y-1"
            >
              {/* Playful Confetti Pop on Completion */}
              {showConfetti && (
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute right-10 top-6 z-20"
                >
                  {CONFETTI_PIECES.map((c, idx) => (
                    <motion.span
                      key={idx}
                      initial={{ opacity: 1, x: 0, y: 0, scale: 0.4, rotate: 0 }}
                      animate={{
                        opacity: 0,
                        x: c.x,
                        y: c.y,
                        scale: 1.15,
                        rotate: c.rotate,
                      }}
                      transition={{ duration: 0.9, ease: 'easeOut' }}
                      style={{ backgroundColor: c.color }}
                      className="absolute w-2.5 h-2.5 rounded-sm"
                    />
                  ))}
                </div>
              )}

              <div>
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div
                      className={`w-10 h-10 rounded-2xl flex items-center justify-center border-2 shrink-0 ${
                        quest.completed
                          ? 'bg-[#121417] text-[#A8E84A] border-[#A8E84A]'
                          : accent.badgeBg
                      }`}
                    >
                      <QuestIcon id={quest.id} completed={quest.completed} />
                    </div>
                    <div className="min-w-0">
                      <h4 className="text-sm font-extrabold text-[#121417] truncate">
                        {quest.title}
                      </h4>
                      <span
                        className={`mt-0.5 inline-flex items-center px-2 py-0.5 rounded-full border font-data text-[10.5px] font-bold ${accent.xpBg}`}
                      >
                        +{quest.xpReward} XP
                      </span>
                    </div>
                  </div>

                  {quest.completed ? (
                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#121417] text-[#A8E84A] border border-[#A8E84A] font-data text-[10px] font-bold uppercase tracking-wider shrink-0">
                      DONE
                    </span>
                  ) : actionHandler ? (
                    <button
                      type="button"
                      onClick={actionHandler}
                      className="inline-flex items-center gap-1 px-3 py-1 rounded-full text-[11px] font-bold bg-white border-2 border-[#121417]/15 text-[#121417] hover:border-[#121417] hover:bg-[#121417] hover:text-white cursor-pointer shrink-0 transition-colors"
                    >
                      <span>{actionLabel}</span>
                      <ArrowRight className="w-3 h-3" />
                    </button>
                  ) : null}
                </div>

                <p className="mt-3 text-xs font-medium text-[#374151] leading-relaxed">
                  {quest.description}
                </p>
              </div>

              {/* Individual Quest Progress Bar */}
              <div className="pt-3 border-t border-[#E5E9F0]">
                <div className="flex items-center justify-between text-[11px] mb-1.5">
                  <span className="font-bold text-[#374151]">Progress</span>
                  <span className="font-data font-bold text-[#121417] tabular-nums">
                    {quest.current} / {quest.target} {unitLabel} ({quest.pct}%)
                  </span>
                </div>
                <div
                  role="progressbar"
                  aria-valuenow={quest.current}
                  aria-valuemin={0}
                  aria-valuemax={quest.target}
                  aria-label={`${quest.title} progress: ${quest.current} of ${quest.target}`}
                  className="h-2.5 w-full rounded-full bg-[#F1F5F9] border border-[#E2E8F0] overflow-hidden"
                >
                  <div
                    className={`h-full rounded-full transition-all duration-300 ${accent.barBg}`}
                    style={{ width: `${quest.pct}%` }}
                  />
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

