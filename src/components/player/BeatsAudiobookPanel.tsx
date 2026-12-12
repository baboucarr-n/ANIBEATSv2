import { useState } from 'react';
import {
  Bookmark,
  BookmarkPlus,
  BookOpen,
  Moon,
  Pause,
  Play,
  Trash2,
  X,
} from 'lucide-react';
import type {
  AudiobookBookmark,
  AudiobookDetail,
  AudiobookSleepTimerMode,
  AudiobookSpeed,
} from '../../types/audiobooks';
import { AUDIOBOOK_SPEEDS } from '../../types/audiobooks';
import { formatAudiobookTimestamp } from '../../utils/audiobookStorage';

interface BeatsAudiobookPanelProps {
  open: boolean;
  book: AudiobookDetail;
  activeChapterIndex: number;
  positionMs: number;
  isPlaying: boolean;
  speed: AudiobookSpeed;
  sleepTimerMode: AudiobookSleepTimerMode;
  sleepRemainingSec: number | null;
  bookmarks: AudiobookBookmark[];
  onSelectChapter: (chapterIndex: number) => void;
  onJumpToBookmark: (bookmark: AudiobookBookmark) => void;
  onAddManualBookmark: (note: string) => void;
  onDeleteBookmark: (bookmarkId: string) => void;
  onChangeSpeed: (speed: AudiobookSpeed) => void;
  onChangeSleepTimer: (mode: AudiobookSleepTimerMode) => void;
  onClose: () => void;
}

const SLEEP_OPTIONS: Array<{ mode: AudiobookSleepTimerMode; label: string }> = [
  { mode: 'off', label: 'Off' },
  { mode: '15m', label: '15 min' },
  { mode: '30m', label: '30 min' },
  { mode: '60m', label: '60 min' },
  { mode: 'end-of-chapter', label: 'End of Chapter' },
];

export function BeatsAudiobookPanel({
  open,
  book,
  activeChapterIndex,
  positionMs,
  isPlaying,
  speed,
  sleepTimerMode,
  sleepRemainingSec,
  bookmarks,
  onSelectChapter,
  onJumpToBookmark,
  onAddManualBookmark,
  onDeleteBookmark,
  onChangeSpeed,
  onChangeSleepTimer,
  onClose,
}: BeatsAudiobookPanelProps) {
  const [tab, setTab] = useState<'chapters' | 'bookmarks' | 'timer'>('chapters');
  const [noteInput, setNoteInput] = useState('');

  if (!open) return null;

  const activeChapter = book.chapters[activeChapterIndex];
  const currentSec = Math.floor(positionMs / 1000);
  const totalBookPosSec = (activeChapter?.bookStartSec ?? 0) + currentSec;

  return (
    <div className="border-b border-white/10 bg-[#0A0B0F] px-4 sm:px-6 py-4">
      <div className="max-w-[1380px] mx-auto space-y-3.5">
        {/* Header + Tabs */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <BookOpen className="w-4 h-4 text-[#EA843D] shrink-0" />
            <div className="min-w-0">
              <div className="text-xs font-bold text-white truncate">{book.title}</div>
              <div className="font-data tabular-nums text-[11px] text-zinc-400">
                Chapter {activeChapterIndex + 1} of {book.chapters.length} · Book time{' '}
                {formatAudiobookTimestamp(totalBookPosSec)}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <div className="inline-flex items-center p-0.5 rounded-lg bg-[#050507] border border-white/10">
              {(
                [
                  { id: 'chapters', label: `Chapters (${book.chapters.length})` },
                  { id: 'bookmarks', label: `Bookmarks (${bookmarks.length})` },
                  {
                    id: 'timer',
                    label:
                      sleepTimerMode === 'off'
                        ? 'Sleep & Speed'
                        : sleepTimerMode === 'end-of-chapter'
                        ? 'Sleep: Ch End'
                        : `Sleep: ${formatAudiobookTimestamp(sleepRemainingSec ?? 0)}`,
                  },
                ] as const
              ).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setTab(item.id)}
                  className={`px-2.5 py-1 rounded-md text-[11px] font-semibold whitespace-nowrap cursor-pointer transition-colors ${
                    tab === item.id
                      ? 'bg-[#EA843D] text-[#050507]'
                      : 'text-zinc-300 hover:text-white'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label="Close audiobook panel"
              className="w-8 h-8 rounded-lg inline-flex items-center justify-center text-zinc-400 hover:text-white hover:bg-white/[0.06] cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Chapters Tab */}
        {tab === 'chapters' && (
          <div className="max-h-60 overflow-y-auto divide-y divide-white/[0.05] rounded-xl bg-[#06070B] border border-white/[0.07]">
            {book.chapters.map((ch, idx) => {
              const isCurrent = idx === activeChapterIndex;
              return (
                <button
                  key={ch.id}
                  type="button"
                  onClick={() => onSelectChapter(idx)}
                  className={`w-full flex items-center justify-between gap-3 px-3.5 py-2.5 text-left transition-colors cursor-pointer ${
                    isCurrent ? 'bg-[#EA843D]/14 text-white' : 'hover:bg-white/[0.04] text-zinc-200'
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="w-6 text-center shrink-0">
                      {isCurrent && isPlaying ? (
                        <Pause className="w-3.5 h-3.5 text-[#EA843D] mx-auto fill-current" />
                      ) : isCurrent ? (
                        <Play className="w-3.5 h-3.5 text-[#EA843D] mx-auto fill-current" />
                      ) : (
                        <span className="font-data tabular-nums text-[11px] text-zinc-500">
                          {String(ch.sectionNumber).padStart(2, '0')}
                        </span>
                      )}
                    </span>
                    <span
                      className={`text-xs font-semibold truncate ${
                        isCurrent ? 'text-[#EA843D]' : 'text-zinc-100'
                      }`}
                    >
                      {ch.title}
                    </span>
                  </div>
                  <span className="font-data tabular-nums text-[11px] text-zinc-400 shrink-0">
                    {formatAudiobookTimestamp(ch.durationSec)}
                  </span>
                </button>
              );
            })}
          </div>
        )}

        {/* Bookmarks Tab */}
        {tab === 'bookmarks' && (
          <div className="space-y-3">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                onAddManualBookmark(noteInput.trim() || `Bookmark at ${formatAudiobookTimestamp(totalBookPosSec)}`);
                setNoteInput('');
              }}
              className="flex items-center gap-2"
            >
              <input
                type="text"
                value={noteInput}
                onChange={(e) => setNoteInput(e.target.value)}
                maxLength={100}
                placeholder={`Add note at ${formatAudiobookTimestamp(totalBookPosSec)} (auto-bookmark also saves on pause)`}
                className="flex-1 h-9 px-3 rounded-lg bg-[#06070B] border border-white/10 focus:border-[#EA843D] focus:outline-none text-xs text-white placeholder:text-zinc-500"
              />
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-lg bg-[#EA843D] hover:bg-[#F3934E] text-[#050507] text-xs font-bold whitespace-nowrap cursor-pointer"
              >
                <BookmarkPlus className="w-3.5 h-3.5" />
                <span>Save Bookmark</span>
              </button>
            </form>

            {bookmarks.length === 0 ? (
              <p className="text-xs text-zinc-400 py-2">
                Pause at any time for an automatic bookmark, or save a note above.
              </p>
            ) : (
              <div className="max-h-48 overflow-y-auto space-y-1.5">
                {bookmarks.map((bm) => (
                  <div
                    key={bm.id}
                    onClick={() => onJumpToBookmark(bm)}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        onJumpToBookmark(bm);
                      }
                    }}
                    className="flex items-center justify-between gap-3 px-3 py-2 rounded-lg bg-[#06070B] hover:bg-white/[0.05] border border-white/[0.07] cursor-pointer"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <Bookmark className="w-3.5 h-3.5 text-[#EA843D] shrink-0" />
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-white truncate">
                          {bm.isAutoPause ? 'Auto-bookmark (paused)' : bm.note}
                        </div>
                        <div className="font-data tabular-nums text-[11px] text-zinc-400 truncate">
                          {bm.chapterTitle} · {formatAudiobookTimestamp(bm.positionSec)}
                        </div>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onDeleteBookmark(bm.id);
                      }}
                      aria-label="Delete bookmark"
                      className="p-1 text-zinc-500 hover:text-white cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Sleep Timer & Per-Book Speed Tab */}
        {tab === 'timer' && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="rounded-xl bg-[#06070B] border border-white/[0.07] p-3.5 space-y-2.5">
              <div className="flex items-center justify-between text-xs font-bold text-white">
                <span className="inline-flex items-center gap-1.5">
                  <Moon className="w-3.5 h-3.5 text-[#EA843D]" />
                  <span>Sleep Timer</span>
                </span>
                {sleepTimerMode !== 'off' && (
                  <span className="font-data tabular-nums text-[11px] text-[#EA843D]">
                    {sleepTimerMode === 'end-of-chapter'
                      ? 'Stops after this chapter'
                      : `${formatAudiobookTimestamp(sleepRemainingSec ?? 0)} remaining`}
                  </span>
                )}
              </div>
              <div className="flex flex-wrap gap-1.5">
                {SLEEP_OPTIONS.map((opt) => (
                  <button
                    key={opt.mode}
                    type="button"
                    onClick={() => onChangeSleepTimer(opt.mode)}
                    className={`px-3 py-1.5 rounded-lg border text-xs font-semibold cursor-pointer transition-colors ${
                      sleepTimerMode === opt.mode
                        ? 'bg-[#EA843D] border-[#EA843D] text-[#050507]'
                        : 'bg-white/[0.04] hover:bg-white/[0.1] border-white/10 text-zinc-200'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="rounded-xl bg-[#06070B] border border-white/[0.07] p-3.5 space-y-2.5">
              <div className="flex items-center justify-between text-xs font-bold text-white">
                <span>Playback Speed (Saved per book)</span>
                <span className="font-data tabular-nums text-[#EA843D]">{speed}x</span>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {AUDIOBOOK_SPEEDS.map((sp) => (
                  <button
                    key={sp}
                    type="button"
                    onClick={() => onChangeSpeed(sp)}
                    className={`px-3 py-1.5 rounded-lg border font-data tabular-nums text-xs font-bold cursor-pointer transition-colors ${
                      speed === sp
                        ? 'bg-[#EA843D] border-[#EA843D] text-[#050507]'
                        : 'bg-white/[0.04] hover:bg-white/[0.1] border-white/10 text-zinc-200'
                    }`}
                  >
                    {sp}x
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
