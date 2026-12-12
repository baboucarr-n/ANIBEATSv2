import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
} from 'react';
import {
  Ban,
  ChevronDown,
  ChevronRight,
  MessageSquare,
  RotateCcw,
  Search,
  Send,
  Smile,
  X,
} from 'lucide-react';
import { STUDY_CHAT_EMOJIS } from '../utils/beatieStudyBuddy';

export interface PrivateDmMessage {
  id: string;
  sender: string;
  text: string;
  timeLabel: string;
  isSelf?: boolean;
  isBeatie?: boolean;
}

export interface PrivateDmThread {
  peerId: string;
  peerName: string;
  peerInitials: string;
  peerTopic: string;
  unread: boolean;
  ignoredByMe: boolean;
  ignoredMe: boolean;
  isBeatie?: boolean;
  messages: PrivateDmMessage[];
}

export const BEATIE_IGNORE_MESSAGE =
  'You just got YEETED 💀 This person is in beast mode right now, try again later. - Beatie';

export const BEATIE_DM_SPAM_MESSAGE = 'Easy, let them focus!';

export function BeatieBeeAvatar({ sizeClass = 'w-5 h-5' }: { sizeClass?: string }) {
  return (
    <span
      className={`${sizeClass} rounded-full bg-[#24414B] border border-[#6BB4BA]/40 inline-flex items-center justify-center shrink-0`}
      aria-hidden="true"
    >
      <svg viewBox="0 0 24 24" className="w-3.5 h-3.5" fill="none">
        {/* Soft wings */}
        <ellipse cx="9" cy="8.5" rx="3" ry="2.2" fill="#CBE4EA" fillOpacity="0.82" />
        <ellipse cx="15" cy="8.5" rx="3" ry="2.2" fill="#CBE4EA" fillOpacity="0.82" />
        {/* Cute rounded bee body */}
        <ellipse cx="12" cy="14" rx="5.2" ry="4.2" fill="#E6C980" />
        {/* Stripes */}
        <path
          d="M9 11.2V16.8M12.2 10.2V17.8M15.2 11.5V16.5"
          stroke="#22303D"
          strokeWidth="1.4"
          strokeLinecap="round"
        />
        {/* Tiny eye */}
        <circle cx="8.6" cy="13.2" r="0.85" fill="#18222C" />
      </svg>
    </span>
  );
}

interface StudyPrivateDmSidebarListProps {
  beatieThread: PrivateDmThread;
  threads: PrivateDmThread[];
  activePeerId: string | null;
  onOpenDm: (peerId: string) => void;
  onUnignoreDm: (peerId: string) => void;
}

export function StudyPrivateDmSidebarList({
  beatieThread,
  threads,
  activePeerId,
  onOpenDm,
  onUnignoreDm,
}: StudyPrivateDmSidebarListProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [ignoredExpanded, setIgnoredExpanded] = useState(false);

  const normalizedQuery = searchQuery.trim().toLowerCase();

  const matchesSearch = (thread: PrivateDmThread) => {
    if (!normalizedQuery) return true;
    const lastText = thread.messages[thread.messages.length - 1]?.text || '';
    return (
      thread.peerName.toLowerCase().includes(normalizedQuery) ||
      thread.peerTopic.toLowerCase().includes(normalizedQuery) ||
      lastText.toLowerCase().includes(normalizedQuery)
    );
  };

  const activeThreads = useMemo(
    () => threads.filter((t) => !t.ignoredByMe && matchesSearch(t)),
    [threads, normalizedQuery]
  );

  const ignoredThreads = useMemo(
    () => threads.filter((t) => t.ignoredByMe && matchesSearch(t)),
    [threads, normalizedQuery]
  );

  const allIgnoredCount = useMemo(
    () => threads.filter((t) => t.ignoredByMe).length,
    [threads]
  );

  const unreadTotal =
    (beatieThread.unread ? 1 : 0) +
    threads.filter((t) => !t.ignoredByMe && t.unread).length;

  const showBeatie = matchesSearch(beatieThread);
  const beatieLastMsg =
    beatieThread.messages[beatieThread.messages.length - 1];
  const isBeatieActive = activePeerId === beatieThread.peerId;

  return (
    <aside
      aria-labelledby="private-dms-heading"
      className="h-full flex flex-col rounded-3xl bg-[#101924]/58 backdrop-blur-md border border-[#8BA6BE]/[0.12] overflow-hidden"
    >
      {/* Top Header + Search Box */}
      <div className="p-4 pb-3 border-b border-[#8BA6BE]/[0.1] space-y-3 shrink-0">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <MessageSquare
              className="w-3.5 h-3.5 text-[#8AC1C7] shrink-0"
              aria-hidden="true"
            />
            <h2
              id="private-dms-heading"
              className="text-[13px] font-medium text-[#EAE5DB] truncate"
            >
              Private DMs
            </h2>
          </div>

          <span className="text-[11px] text-[#95A5B4] tabular-nums shrink-0">
            {unreadTotal > 0 ? `${unreadTotal} unread` : `${threads.length + 1} online`}
          </span>
        </div>

        <div className="relative">
          <Search
            aria-hidden="true"
            className="w-3.5 h-3.5 text-[#7F90A0] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
          />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search users..."
            aria-label="Search private DM users"
            className="w-full h-8 pl-8 pr-7 rounded-full bg-[#0D151F]/65 border border-[#8BA6BE]/[0.14] focus:border-[#6BAEB6]/45 text-xs text-[#EAE5DB] placeholder:text-[#738392] focus:outline-none transition-colors"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              aria-label="Clear search"
              className="w-5 h-5 rounded-full inline-flex items-center justify-center text-[#7F90A0] hover:text-[#EAE5DB] absolute right-2 top-1/2 -translate-y-1/2 cursor-pointer"
            >
              <X className="w-3 h-3" aria-hidden="true" />
            </button>
          )}
        </div>
      </div>

      {/* Scrollable Pinned Beatie + Active Private Chats */}
      <div className="flex-1 min-h-0 overflow-y-auto no-scrollbar p-3 space-y-2.5">
        {/* Pinned at Top: Beatie - Study Buddy */}
        {showBeatie && (
          <div className="space-y-1.5">
            <p className="px-1 text-[10px] uppercase tracking-wider text-[#7D96A8]">
              Pinned
            </p>
            <button
              type="button"
              onClick={() => onOpenDm(beatieThread.peerId)}
              className={`w-full rounded-2xl border px-3 py-2.5 flex items-start gap-2.5 text-left cursor-pointer transition-colors ${
                isBeatieActive
                  ? 'bg-[#4E8E96]/[0.2] border-[#6BAEB6]/35'
                  : 'bg-[#172B34]/58 border-[#6BB4BA]/[0.2] hover:bg-[#1C3540]/72'
              }`}
            >
              <div className="relative shrink-0 mt-0.5">
                <BeatieBeeAvatar sizeClass="w-8 h-8" />
                <span
                  aria-label="Online"
                  className="w-2 h-2 rounded-full bg-emerald-400 border border-[#0D151F] absolute -bottom-0.5 -right-0.5"
                />
              </div>

              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span className="text-xs font-medium text-[#EAE5DB] truncate">
                      {beatieThread.peerName}
                    </span>
                    <span className="text-[10.5px] text-[#95CCD0] truncate">
                      · {beatieThread.peerTopic}
                    </span>
                    {beatieThread.unread && (
                      <span
                        aria-label="Unread message"
                        className="w-2 h-2 rounded-full bg-[#7AB8BF] shrink-0"
                      />
                    )}
                  </div>
                  <span className="text-[10px] text-[#7D94A4] whitespace-nowrap shrink-0">
                    {beatieLastMsg?.timeLabel || 'Online'}
                  </span>
                </div>
                <p className="text-[11px] text-[#B8D2D7] truncate mt-0.5">
                  {beatieLastMsg
                    ? beatieLastMsg.text
                    : 'Always online · Ask anything'}
                </p>
              </div>
            </button>
          </div>
        )}

        {/* Active Private Chats */}
        <div className="space-y-1.5">
          <p className="px-1 text-[10px] uppercase tracking-wider text-[#7D96A8]">
            Direct Messages
          </p>

          {activeThreads.length === 0 ? (
            <p className="text-[11px] text-[#8DA0B2] px-2 py-3">
              {normalizedQuery
                ? 'No classmates match your search.'
                : 'Click any classmate in Now Studying or Chat to start a private DM.'}
            </p>
          ) : (
            <ul className="space-y-1.5">
              {activeThreads.map((thread) => {
                const lastMsg = thread.messages[thread.messages.length - 1];
                const isActive = activePeerId === thread.peerId;
                return (
                  <li key={thread.peerId}>
                    <button
                      type="button"
                      onClick={() => onOpenDm(thread.peerId)}
                      className={`w-full rounded-2xl border px-3 py-2.5 flex items-start gap-2.5 text-left cursor-pointer transition-colors ${
                        isActive
                          ? 'bg-[#4E8E96]/[0.18] border-[#6BAEB6]/35'
                          : 'bg-[#0D151F]/52 border-[#8BA6BE]/[0.08] hover:bg-[#15202E]/68'
                      }`}
                    >
                      <div className="relative shrink-0 mt-0.5">
                        <span className="w-8 h-8 rounded-full bg-[#1D2D3D]/85 text-[#EAE5DB] inline-flex items-center justify-center text-[11px] font-medium">
                          {thread.peerInitials}
                        </span>
                        <span
                          aria-hidden="true"
                          className="w-2 h-2 rounded-full bg-emerald-400/85 border border-[#0D151F] absolute -bottom-0.5 -right-0.5"
                        />
                      </div>

                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-1.5 min-w-0">
                            <span className="text-xs font-medium text-[#EAE5DB] truncate">
                              {thread.peerName}
                            </span>
                            {thread.unread && (
                              <span
                                aria-label="Unread message"
                                className="w-2 h-2 rounded-full bg-[#7AB8BF] shrink-0"
                              />
                            )}
                            {thread.ignoredMe && (
                              <span className="text-[10px] text-rose-300/85 truncate">
                                · Ignored you
                              </span>
                            )}
                          </div>
                          <span className="text-[10px] text-[#788999] whitespace-nowrap shrink-0">
                            {lastMsg?.timeLabel || 'Online'}
                          </span>
                        </div>

                        <p className="text-[10.5px] text-[#7EAAB2] truncate mt-0.5">
                          Studying {thread.peerTopic}
                        </p>

                        <p className="text-[11px] text-[#95A5B4] truncate mt-0.5">
                          {lastMsg
                            ? lastMsg.text
                            : `Say hi to ${thread.peerName}`}
                        </p>
                      </div>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </div>

      {/* Bottom Collapsed Section: Ignored */}
      <div className="shrink-0 border-t border-[#8BA6BE]/[0.1] bg-[#0D151F]/45 px-3 py-2.5">
        <button
          type="button"
          onClick={() => setIgnoredExpanded((prev) => !prev)}
          aria-expanded={ignoredExpanded}
          className="w-full flex items-center justify-between gap-2 px-1 py-1 text-left text-[11px] text-[#95A5B4] hover:text-[#EAE5DB] cursor-pointer transition-colors"
        >
          <span className="inline-flex items-center gap-1.5 font-medium">
            {ignoredExpanded ? (
              <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />
            ) : (
              <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
            )}
            <span>Ignored</span>
          </span>
          <span className="px-2 py-0.5 rounded-full bg-[#172331]/80 border border-[#8BA6BE]/[0.12] text-[10px] text-[#A8B7C4] tabular-nums">
            {allIgnoredCount}
          </span>
        </button>

        {ignoredExpanded && (
          <div className="mt-2 max-h-[140px] overflow-y-auto no-scrollbar space-y-1.5">
            {ignoredThreads.length === 0 ? (
              <p className="text-[11px] text-[#738392] px-2 py-1">
                {allIgnoredCount === 0
                  ? 'No ignored users.'
                  : 'No ignored users match your search.'}
              </p>
            ) : (
              ignoredThreads.map((thread) => (
                <div
                  key={thread.peerId}
                  className="rounded-2xl bg-[#0B121B]/70 border border-[#8BA6BE]/[0.08] px-2.5 py-2 flex items-center justify-between gap-2"
                >
                  <button
                    type="button"
                    onClick={() => onOpenDm(thread.peerId)}
                    className="flex items-center gap-2 min-w-0 flex-1 text-left cursor-pointer"
                  >
                    <span className="w-6 h-6 rounded-full bg-[#1A2634] text-[#C5D0DA] inline-flex items-center justify-center text-[10px] font-medium shrink-0">
                      {thread.peerInitials}
                    </span>
                    <div className="min-w-0">
                      <p className="text-[11px] font-medium text-[#D5D0C5] truncate">
                        {thread.peerName}
                      </p>
                      <p className="text-[10px] text-[#7D8F9E] truncate">
                        {thread.peerTopic}
                      </p>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => onUnignoreDm(thread.peerId)}
                    className="inline-flex items-center gap-1 min-h-[24px] px-2.5 py-0.5 rounded-full bg-[#1B2B3A] hover:bg-[#24394D] border border-[#8BA6BE]/20 text-[10px] font-medium text-[#CBE6E8] whitespace-nowrap shrink-0 cursor-pointer transition-colors"
                  >
                    <RotateCcw className="w-2.5 h-2.5" aria-hidden="true" />
                    <span>Un-ignore</span>
                  </button>
                </div>
              ))
            )}
          </div>
        )}
      </div>
    </aside>
  );
}

interface StudyPrivateDmPopupProps {
  thread: PrivateDmThread;
  onClose: () => void;
  onSendMessage: (peerId: string, text: string) => void;
  onIgnoreUser: (peerId: string) => void;
  onUnignoreUser: (peerId: string) => void;
}

export function StudyPrivateDmPopup({
  thread,
  onClose,
  onSendMessage,
  onIgnoreUser,
  onUnignoreUser,
}: StudyPrivateDmPopupProps) {
  const [input, setInput] = useState('');
  const [showEmojiPicker, setShowEmojiPicker] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [thread.messages.length, thread.peerId]);

  useEffect(() => {
    setShowEmojiPicker(false);
    setInput('');
  }, [thread.peerId]);

  const isLocked = thread.ignoredByMe || thread.ignoredMe;

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (isLocked || !input.trim()) return;
    onSendMessage(thread.peerId, input);
    setInput('');
    setShowEmojiPicker(false);
  };

  const handleEmojiPick = (emoji: string) => {
    if (isLocked) return;
    setInput((prev) => `${prev}${emoji}`.slice(0, 220));
    window.setTimeout(() => inputRef.current?.focus(), 0);
  };

  return (
    <div
      role="dialog"
      aria-label={`Private DM with ${thread.peerName}`}
      className="fixed bottom-20 left-4 right-4 sm:right-auto sm:left-6 lg:left-[calc(25%+1rem)] z-40 sm:w-[340px] max-w-[calc(100vw-2rem)] rounded-3xl bg-[#101A26]/95 backdrop-blur-md border border-[#8BA6BE]/20 flex flex-col overflow-hidden"
    >
      {/* Popup Header: Name + Online Dot + IGNORE / Un-ignore + Close */}
      <div className="px-4 py-3 border-b border-[#8BA6BE]/[0.14] bg-[#0D151F]/80 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="relative shrink-0">
            {thread.isBeatie ? (
              <BeatieBeeAvatar sizeClass="w-8 h-8" />
            ) : (
              <span className="w-8 h-8 rounded-full bg-[#1D2D3D] text-[#EAE5DB] inline-flex items-center justify-center text-[11px] font-medium">
                {thread.peerInitials}
              </span>
            )}
            <span
              aria-label="Online"
              className="w-2 h-2 rounded-full bg-emerald-400 border border-[#0D151F] absolute -bottom-0.5 -right-0.5"
            />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <p className="text-xs font-medium text-[#EAE5DB] truncate">
                {thread.peerName}
              </p>
              <span
                aria-hidden="true"
                className="w-1.5 h-1.5 rounded-full bg-emerald-400 shrink-0"
              />
            </div>
            <p className="text-[10.5px] text-[#8DA0B2] truncate">
              Private DM · {thread.peerTopic}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {!thread.isBeatie &&
            (thread.ignoredByMe ? (
              <button
                type="button"
                onClick={() => onUnignoreUser(thread.peerId)}
                className="inline-flex items-center gap-1 h-7 px-2.5 rounded-full bg-[#4E8E96]/28 hover:bg-[#4E8E96]/40 border border-[#6BAEB6]/35 text-[10.5px] font-medium text-[#EAE5DB] whitespace-nowrap cursor-pointer transition-colors"
              >
                <RotateCcw className="w-3 h-3" aria-hidden="true" />
                <span>Un-ignore</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => onIgnoreUser(thread.peerId)}
                disabled={thread.ignoredMe}
                className="inline-flex items-center gap-1 h-7 px-2.5 rounded-full bg-[#1C2837] hover:bg-[#2A3648] border border-[#8BA6BE]/20 text-[10.5px] font-medium text-[#D5C9B8] hover:text-[#EAE5DB] whitespace-nowrap cursor-pointer disabled:opacity-45 transition-colors"
              >
                <Ban className="w-3 h-3" aria-hidden="true" />
                <span>IGNORE</span>
              </button>
            ))}

          <button
            type="button"
            onClick={onClose}
            aria-label={`Close DM with ${thread.peerName}`}
            className="w-7 h-7 rounded-full inline-flex items-center justify-center text-[#8EA0B0] hover:text-[#EAE5DB] hover:bg-[#192534] cursor-pointer transition-colors"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* Private Messages Body */}
      <div className="p-3.5 space-y-2.5 h-[240px] overflow-y-auto no-scrollbar">
        {thread.messages.length === 0 ? (
          <div className="h-full flex items-center justify-center text-center px-4">
            <p className="text-[11px] text-[#8DA0B2]">
              Private chat between you and {thread.peerName}. Say hi or stay locked in!
            </p>
          </div>
        ) : (
          thread.messages.map((msg) => (
            <div
              key={msg.id}
              className={`rounded-2xl px-3 py-2 border space-y-1 ${
                msg.isBeatie
                  ? 'bg-[#1B333C]/86 border-[#6BB4BA]/35'
                  : msg.isSelf
                    ? 'bg-[#1D2F42]/85 border-[#6BAEB6]/25 ml-6'
                    : 'bg-[#121D2A]/85 border-[#8BA6BE]/[0.12] mr-6'
              }`}
            >
              <div className="flex items-center justify-between gap-2 text-[10px]">
                <span
                  className={`font-medium ${
                    msg.isBeatie ? 'text-[#9AD1D5]' : 'text-[#C8D3DC]'
                  }`}
                >
                  {msg.sender}
                </span>
                <span className="text-[#788999]">{msg.timeLabel}</span>
              </div>
              <p className="text-xs text-[#EAE5DB] leading-relaxed break-words whitespace-pre-line">
                {msg.text}
              </p>
            </div>
          ))
        )}
        <div ref={messagesEndRef} />
      </div>

      {/* Ignore Lock Notice */}
      {isLocked && (
        <div className="px-3.5 py-2 border-t border-[#8BA6BE]/[0.12] bg-[#0D151F]/70 text-[11px] text-[#B8C5D0]">
          {thread.ignoredByMe
            ? `You ignored ${thread.peerName}. Click Un-ignore to resume messaging.`
            : `${thread.peerName} is in beast mode right now — you cannot send messages until they un-ignore.`}
        </div>
      )}

      {/* Composer + Emoji Picker */}
      <div className="relative p-3 border-t border-[#8BA6BE]/[0.12] bg-[#0D151F]/75">
        {showEmojiPicker && !isLocked && (
          <div
            role="dialog"
            aria-label="DM emoji picker"
            className="absolute bottom-full right-3 mb-2 w-56 rounded-2xl bg-[#101C29]/98 border border-[#8BA6BE]/24 p-2 z-20"
          >
            <div className="grid grid-cols-8 gap-1">
              {STUDY_CHAT_EMOJIS.map((emoji) => (
                <button
                  key={emoji}
                  type="button"
                  onClick={() => handleEmojiPick(emoji)}
                  aria-label={`Insert ${emoji}`}
                  className="w-6 h-6 rounded-lg hover:bg-[#1E3144] inline-flex items-center justify-center text-sm cursor-pointer"
                >
                  {emoji}
                </button>
              ))}
            </div>
          </div>
        )}

        <form onSubmit={handleSubmit} className="flex items-center gap-1.5">
          <input
            ref={inputRef}
            type="text"
            value={input}
            disabled={isLocked}
            onChange={(e) => setInput(e.target.value)}
            maxLength={220}
            placeholder={
              isLocked ? 'Messaging paused' : `Message ${thread.peerName}...`
            }
            aria-label={`Private message to ${thread.peerName}`}
            className="flex-1 min-w-0 h-8 px-3 rounded-full bg-[#131F2D] border border-[#8BA6BE]/[0.18] focus:border-[#6BAEB6]/45 text-xs text-[#EAE5DB] placeholder:text-[#738392] focus:outline-none disabled:opacity-45"
          />
          <button
            type="button"
            disabled={isLocked}
            onClick={() => setShowEmojiPicker((prev) => !prev)}
            aria-label="Open DM emoji picker"
            className="w-8 h-8 rounded-full bg-[#172331] hover:bg-[#213144] border border-[#8BA6BE]/[0.16] text-[#B8C7D4] inline-flex items-center justify-center shrink-0 cursor-pointer disabled:opacity-40"
          >
            <Smile className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
          <button
            type="submit"
            disabled={isLocked || !input.trim()}
            aria-label="Send private message"
            className="w-8 h-8 rounded-full bg-[#4E8E96]/30 hover:bg-[#4E8E96]/42 border border-[#6BAEB6]/35 text-[#EAE5DB] inline-flex items-center justify-center shrink-0 cursor-pointer disabled:opacity-40"
          >
            <Send className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        </form>
      </div>
    </div>
  );
}
