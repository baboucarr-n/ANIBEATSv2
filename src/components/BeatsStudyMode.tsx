import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
} from 'react';
import {
  ArrowLeft,
  ArrowUpRight,
  Check,
  Flame,
  Link2,
  Loader2,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Send,
  SkipForward,
  Smile,
  ThumbsUp,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import studyLofiCoverImg from '../assets/images/beats_room_study_1795805170035.jpg';
import chillhopCoverImg from '../assets/images/modern_rnb_vinyl_mood_1795517065907.jpg';
import jazzPianoCoverImg from '../assets/images/beats_room_piano_1795805169405.jpg';
import {
  extractYouTubePlaylistId,
  loadYouTubeIframeApi,
  type YouTubePlayerInstance,
} from '../utils/youtubeIframeApi';
import {
  BEATIE_ROOM_UPDATES,
  BEATIE_YEET_WARNING,
  generateBeatieReply,
  STUDY_CHAT_EMOJIS,
} from '../utils/beatieStudyBuddy';
import { RainyWindowScene } from './RainyWindowScene';
import type { SonicTrackItem } from '../types/sonicOrb';
import { useAnibeatsAuth, type PendingPlaybackInfo } from '../context/AnibeatsAuthContext';
import {
  INITIAL_STUDY_BEATS_CATALOG,
  type StudyCatalogItem,
} from '../data/studyBeatsCatalogData';
import {
  StudyBeatsCatalogSection,
  type CurrentAnibeatsListening,
} from './StudyBeatsCatalogSection';
import { StudyDeskPeekSection } from './StudyDeskPeekSection';
import {
  BEATIE_DM_SPAM_MESSAGE,
  BEATIE_IGNORE_MESSAGE,
  StudyPrivateDmPopup,
  StudyPrivateDmSidebarList,
  type PrivateDmThread,
} from './StudyPrivateDmPanel';

interface BeatsStudyModeProps {
  username?: string;
  anibeatsTracks?: SonicTrackItem[];
  currentAnibeatsTrack?: CurrentAnibeatsListening | null;
  onExit: () => void;
}

interface StudyTask {
  id: string;
  text: string;
  done: boolean;
}

interface YouTubeStudyPlaylist {
  id: string;
  playlistId: string;
  title: string;
  subtitle: string;
  coverUrl: string;
  isCustom?: boolean;
}

interface DemoStudent {
  id: string;
  name: string;
  initials: string;
  avatarBg: string;
  topic: string;
  listeningTitle: string;
  videoId?: string;
  playlistId?: string;
  isSelf?: boolean;
}

interface PushedStudySong {
  id: string;
  title: string;
  subtitle: string;
  pushedBy: string;
  timeLabel: string;
  videoId?: string;
  playlistId?: string;
  listeningNow: number;
  vibeCount: number;
  yeetCount: number;
  isOwnedByUser?: boolean;
}

interface StudyActivityItem {
  id: string;
  text: string;
  timeLabel: string;
  kind: 'vibe' | 'yeet' | 'push';
}

interface StudyChatMessage {
  id: string;
  sender: string;
  topic?: string;
  timeLabel: string;
  message: string;
  example?: string;
  tip?: string;
  memoryTrick?: string;
  quiz?: string;
  isSelf?: boolean;
  isSongPush?: boolean;
  isBeatie?: boolean;
  catalogItemId?: string;
  catalogItemTitle?: string;
}

interface FocusBeatieState {
  headline: string;
  breakdownLines?: string[];
  example?: string;
  tip?: string;
  memoryTrick?: string;
  quiz?: string;
}

function BeatieBeeAvatar({ sizeClass = 'w-5 h-5' }: { sizeClass?: string }) {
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
        <path d="M9 11.2V16.8M12.2 10.2V17.8M15.2 11.5V16.5" stroke="#22303D" strokeWidth="1.4" strokeLinecap="round" />
        {/* Tiny eye */}
        <circle cx="8.6" cy="13.2" r="0.85" fill="#18222C" />
      </svg>
    </span>
  );
}

type TimerMode = 'focus' | 'break';
type StudyRoomTab = 'together' | 'focus';

const FOCUS_DURATION_SEC = 25 * 60;
const BREAK_DURATION_SEC = 5 * 60;
const STUDY_TASKS_STORAGE_KEY = 'anibeats_study_tasks_v1';
const STUDY_TOPIC_STORAGE_KEY = 'anibeats_study_topic_v1';
const YEET_THRESHOLD = 3;
const QUICK_CHAT_PROMPTS = ['Focus 25 min', 'Need help', 'You got this'] as const;

const PRESET_YOUTUBE_PLAYLISTS: YouTubeStudyPlaylist[] = [
  {
    id: 'preset-lofi-girl',
    playlistId: 'PLdkGTI2esnoY',
    title: 'Lofi Girl',
    subtitle: 'lofi hip hop radio',
    coverUrl: studyLofiCoverImg,
  },
  {
    id: 'preset-chillhop',
    playlistId: 'PLt7bG0K25iXhu8bSbLsoWFBf-xSyLwy2_',
    title: 'Chillhop Music',
    subtitle: 'chill lofi beats',
    coverUrl: chillhopCoverImg,
  },
  {
    id: 'preset-jazz-piano',
    playlistId: 'PLYyJCobshLZkDytKDbQjmZDvcOhLxwdF7',
    title: 'Calm Piano Study',
    subtitle: 'calm piano study',
    coverUrl: jazzPianoCoverImg,
  },
];

const INITIAL_DEMO_STUDENTS: DemoStudent[] = [
  {
    id: 'student-aisha',
    name: 'Aisha',
    initials: 'AI',
    avatarBg: 'bg-[#1D2D3D]/80 text-[#EAE5DB]',
    topic: 'Biology',
    listeningTitle: 'Afloat Again · Lofi Girl',
    videoId: 'R5yT03RUdmo',
    playlistId: 'PLdkGTI2esnoY',
  },
  {
    id: 'student-musa',
    name: 'Musa',
    initials: 'MU',
    avatarBg: 'bg-[#1D2D3D]/80 text-[#EAE5DB]',
    topic: 'Linear Algebra',
    listeningTitle: 'Chill Study Beats 7 · Chillhop Music',
    videoId: 'mypnwpywaaw',
    playlistId: 'PLt7bG0K25iXhu8bSbLsoWFBf-xSyLwy2_',
  },
  {
    id: 'student-kofi',
    name: 'Kofi',
    initials: 'KO',
    avatarBg: 'bg-[#1D2D3D]/80 text-[#EAE5DB]',
    topic: 'Economics',
    listeningTitle: 'Slow Piano & Guitar · Calm Piano Study',
    videoId: '7pm8l8ClxwI',
    playlistId: 'PLYyJCobshLZkDytKDbQjmZDvcOhLxwdF7',
  },
  {
    id: 'student-hana',
    name: 'Hana',
    initials: 'HA',
    avatarBg: 'bg-[#1D2D3D]/80 text-[#EAE5DB]',
    topic: 'Literature',
    listeningTitle: "you've changed · Lofi Girl",
    videoId: 'gx1D5crmtZU',
    playlistId: 'PLdkGTI2esnoY',
  },
  {
    id: 'student-zara',
    name: 'Zara',
    initials: 'ZA',
    avatarBg: 'bg-[#1D2D3D]/80 text-[#EAE5DB]',
    topic: 'Physics',
    listeningTitle: 'Chill Study Beats 8 · Chillhop Music',
    videoId: '4fWLbK1b88M',
    playlistId: 'PLt7bG0K25iXhu8bSbLsoWFBf-xSyLwy2_',
  },
  {
    id: 'student-liam',
    name: 'Liam',
    initials: 'LI',
    avatarBg: 'bg-[#1D2D3D]/80 text-[#EAE5DB]',
    topic: 'Algorithms',
    listeningTitle: 'Slow Piano Jazz · Calm Piano Study',
    videoId: '9AFlCz-8yVQ',
    playlistId: 'PLYyJCobshLZkDytKDbQjmZDvcOhLxwdF7',
  },
];

const INITIAL_PUSHED_SONGS: PushedStudySong[] = [
  {
    id: 'pushed-afloat',
    title: 'Afloat Again',
    subtitle: 'Lofi Girl · lofi hip hop radio',
    pushedBy: 'Aisha',
    timeLabel: '2m ago',
    videoId: 'R5yT03RUdmo',
    playlistId: 'PLdkGTI2esnoY',
    listeningNow: 3,
    vibeCount: 7,
    yeetCount: 0,
  },
  {
    id: 'pushed-chill-beats-7',
    title: 'Chill Study Beats 7',
    subtitle: 'Chillhop Music · chill lofi beats',
    pushedBy: 'Kofi',
    timeLabel: '6m ago',
    videoId: 'mypnwpywaaw',
    playlistId: 'PLt7bG0K25iXhu8bSbLsoWFBf-xSyLwy2_',
    listeningNow: 2,
    vibeCount: 5,
    yeetCount: 1,
  },
  {
    id: 'pushed-slow-piano',
    title: 'Slow Piano & Guitar for Reading',
    subtitle: 'Calm Piano Study',
    pushedBy: 'Hana',
    timeLabel: '11m ago',
    videoId: '7pm8l8ClxwI',
    playlistId: 'PLYyJCobshLZkDytKDbQjmZDvcOhLxwdF7',
    listeningNow: 2,
    vibeCount: 6,
    yeetCount: 0,
  },
  {
    id: 'pushed-yeet-demo-1',
    title: 'Eurobeat Turbo Drift Mix (Wrong Room!)',
    subtitle: 'Musa pushed at 200 BPM',
    pushedBy: 'Musa',
    timeLabel: '14m ago',
    videoId: '-Hgfs2vik6k',
    playlistId: 'PLdkGTI2esnoY',
    listeningNow: 0,
    vibeCount: 1,
    yeetCount: 6,
  },
  {
    id: 'pushed-yeet-demo-2',
    title: '10 Hours of Mechanical Keyboard ASMR',
    subtitle: 'Calm Piano Study detour',
    pushedBy: 'Liam',
    timeLabel: '19m ago',
    videoId: '9AFlCz-8yVQ',
    playlistId: 'PLYyJCobshLZkDytKDbQjmZDvcOhLxwdF7',
    listeningNow: 1,
    vibeCount: 2,
    yeetCount: 4,
  },
];

const INITIAL_ACTIVITY: StudyActivityItem[] = [
  {
    id: 'act-1',
    text: 'Aisha just vibed Slow Piano & Guitar for Reading',
    timeLabel: '1m ago',
    kind: 'vibe',
  },
  {
    id: 'act-2',
    text: 'Musa just yeeted Eurobeat Turbo Drift Mix (Wrong Room!)',
    timeLabel: '4m ago',
    kind: 'yeet',
  },
  {
    id: 'act-3',
    text: 'Kofi pushed Chill Study Beats 7 to Study Together',
    timeLabel: '6m ago',
    kind: 'push',
  },
  {
    id: 'act-4',
    text: 'Zara just vibed Afloat Again',
    timeLabel: '9m ago',
    kind: 'vibe',
  },
];

const INITIAL_CHAT_MESSAGES: StudyChatMessage[] = [
  {
    id: 'chat-1',
    sender: 'Aisha',
    topic: 'Biology',
    timeLabel: '4m ago',
    message: 'this chapter is killing me lol',
  },
  {
    id: 'chat-2',
    sender: 'Musa',
    topic: 'Linear Algebra',
    timeLabel: '3m ago',
    message: '25 min focus, lets go',
  },
  {
    id: 'chat-3',
    sender: 'Kofi',
    topic: 'Economics',
    timeLabel: '2m ago',
    message: 'anyone else finishing problem sets tonight?',
  },
  {
    id: 'chat-4',
    sender: 'Hana',
    topic: 'Literature',
    timeLabel: '1m ago',
    message: 'rain outside + calm piano feels so peaceful',
  },
  {
    id: 'chat-beatie-welcome',
    sender: 'Beatie',
    topic: 'Study Buddy',
    timeLabel: 'Just now',
    message: 'Buzzing in quietly! Tag @Beatie anytime if you want a quick explanation, tip, or mini quiz.',
    isBeatie: true,
  },
];

function formatTimerClock(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'BA';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
}

function formatNowClock(): string {
  return new Date().toLocaleTimeString([], {
    hour: 'numeric',
    minute: '2-digit',
  });
}

function playSoftCompletionTone(): void {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(528, ctx.currentTime);
    gain.gain.setValueAtTime(0.001, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.08, ctx.currentTime + 0.06);
    gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 1.1);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 1.15);
    window.setTimeout(() => {
      void ctx.close().catch(() => {});
    }, 1400);
  } catch {
    // ignore Web Audio restrictions
  }
}

export function BeatsStudyMode({
  username = 'Baboucarr',
  anibeatsTracks = [],
  currentAnibeatsTrack = null,
  onExit,
}: BeatsStudyModeProps) {
  const { isAuthenticated, isAuthenticatedNow, authModalMode, requestAuthenticatedPlayback } =
    useAnibeatsAuth();
  const selfName = username.trim().slice(0, 32) || 'Baboucarr';
  const [roomTab, setRoomTab] = useState<StudyRoomTab>('together');

  // Official YouTube Study Playlists & Player state
  const [activePlaylist, setActivePlaylist] = useState<YouTubeStudyPlaylist>(
    PRESET_YOUTUBE_PLAYLISTS[0]
  );
  const [activeCustomVideo, setActiveCustomVideo] = useState<{
    videoId: string;
    title: string;
  } | null>(null);
  const [playlistUrlInput, setPlaylistUrlInput] = useState('');
  const [playlistUrlError, setPlaylistUrlError] = useState<string | null>(null);
  const [ytApiFallback, setYtApiFallback] = useState(false);
  const [ytReady, setYtReady] = useState(false);
  const [ytPlaying, setYtPlaying] = useState(false);
  const [ytBuffering, setYtBuffering] = useState(isAuthenticated);
  const [ytTrackUnavailable, setYtTrackUnavailable] = useState(false);
  const [ytTrackTitle, setYtTrackTitle] = useState<string>('');
  const [ytVideoId, setYtVideoId] = useState<string>('');
  const [volume, setVolume] = useState(70);
  const [muted, setMuted] = useState(false);

  // Study Beats Catalog state + MP3 / Spotify playback bridge inside Study Mode player
  const [catalogItems, setCatalogItems] = useState<StudyCatalogItem[]>(
    INITIAL_STUDY_BEATS_CATALOG
  );
  const [activeCatalogItemId, setActiveCatalogItemId] = useState<string | null>(null);
  const [activeExternalMedia, setActiveExternalMedia] = useState<{
    kind: 'audio' | 'spotify';
    item: StudyCatalogItem;
  } | null>(null);
  const [audioPlaying, setAudioPlaying] = useState(false);
  const studyAudioRef = useRef<HTMLAudioElement | null>(null);

  const ytHostRef = useRef<HTMLDivElement | null>(null);
  const ytPlayerRef = useRef<YouTubePlayerInstance | null>(null);
  const initialPlaylistIdRef = useRef(activePlaylist.playlistId);
  const volumeRef = useRef(volume);
  volumeRef.current = volume;
  const mutedRef = useRef(muted);
  mutedRef.current = muted;
  const latestStudyGateRef = useRef<{
    getCurrentTrackInfo: () => PendingPlaybackInfo;
    loadPlaylistInPlayer: (playlist: YouTubeStudyPlaylist) => void;
    playSongInYouTubePlayer: (song: {
      title: string;
      subtitle?: string;
      videoId?: string;
      playlistId?: string;
    }) => void;
    handlePlayCatalogItem: (item: StudyCatalogItem) => void;
    handleTogglePlay: () => void;
    handleNextVideo: () => void;
  } | null>(null);

  // Study Together Room state (demo classmates + live PUSH / VIBE / YEET + Yeeted Pile + Activity feed + Chat)
  const [demoStudents] = useState<DemoStudent[]>(INITIAL_DEMO_STUDENTS);
  const [pushedSongs, setPushedSongs] = useState<PushedStudySong[]>(INITIAL_PUSHED_SONGS);
  const [activityFeed, setActivityFeed] = useState<StudyActivityItem[]>(INITIAL_ACTIVITY);
  const [justPushedNotice, setJustPushedNotice] = useState<string | null>(null);

  const [studyTopic, setStudyTopic] = useState<string>(() => {
    if (typeof window === 'undefined') return 'Calculus';
    try {
      const saved = window.localStorage.getItem(STUDY_TOPIC_STORAGE_KEY);
      return saved && saved.trim() ? saved.trim().slice(0, 48) : 'Calculus';
    } catch {
      return 'Calculus';
    }
  });
  const [chatMessages, setChatMessages] = useState<StudyChatMessage[]>(INITIAL_CHAT_MESSAGES);
  const [chatInput, setChatInput] = useState('');
  const [showEmojiPicker, setShowEmojiPicker] = useState(false);
  const [mentionQuery, setMentionQuery] = useState<string | null>(null);
  const chatScrollRef = useRef<HTMLUListElement | null>(null);
  const chatInputRef = useRef<HTMLInputElement | null>(null);

  // Private DMs state (Study Together only)
  const [beatieDmThread, setBeatieDmThread] = useState<PrivateDmThread>({
    peerId: 'beatie',
    peerName: 'Beatie',
    peerInitials: 'BE',
    peerTopic: 'Study Buddy',
    unread: false,
    ignoredByMe: false,
    ignoredMe: false,
    isBeatie: true,
    messages: [
      {
        id: 'dm-init-beatie-1',
        sender: 'Beatie',
        text: 'Hey! Ask me any study question privately anytime — I got quick breakdowns and memory tricks.',
        timeLabel: 'Online',
        isBeatie: true,
      },
    ],
  });
  const [dmThreads, setDmThreads] = useState<PrivateDmThread[]>(() => [
    {
      peerId: 'student-aisha',
      peerName: 'Aisha',
      peerInitials: 'AI',
      peerTopic: 'Biology',
      unread: true,
      ignoredByMe: false,
      ignoredMe: false,
      messages: [
        {
          id: 'dm-init-aisha-1',
          sender: 'Aisha',
          text: 'did you finish question 4 yet?',
          timeLabel: '3m ago',
        },
      ],
    },
    {
      peerId: 'student-musa',
      peerName: 'Musa',
      peerInitials: 'MU',
      peerTopic: 'Linear Algebra',
      unread: false,
      ignoredByMe: false,
      ignoredMe: false,
      messages: [
        {
          id: 'dm-init-musa-1',
          sender: 'Musa',
          text: 'locking in for 25 mins, good luck on calculus!',
          timeLabel: '8m ago',
        },
      ],
    },
    {
      peerId: 'student-hana',
      peerName: 'Hana',
      peerInitials: 'HA',
      peerTopic: 'Literature',
      unread: true,
      ignoredByMe: false,
      ignoredMe: false,
      messages: [
        {
          id: 'dm-init-hana-1',
          sender: 'Hana',
          text: 'this piano playlist + rain is unreal',
          timeLabel: '2m ago',
        },
      ],
    },
    {
      peerId: 'student-kofi',
      peerName: 'Kofi',
      peerInitials: 'KO',
      peerTopic: 'Economics',
      unread: false,
      ignoredByMe: false,
      ignoredMe: false,
      messages: [
        {
          id: 'dm-init-kofi-1',
          sender: 'Kofi',
          text: 'pushed chill study beats 7, vibe it if you like',
          timeLabel: '6m ago',
        },
      ],
    },
    {
      peerId: 'student-zara',
      peerName: 'Zara',
      peerInitials: 'ZA',
      peerTopic: 'Physics',
      unread: true,
      ignoredByMe: false,
      ignoredMe: false,
      messages: [
        {
          id: 'dm-init-zara-1',
          sender: 'Zara',
          text: 'this rain audio is keeping me awake lol',
          timeLabel: '5m ago',
        },
      ],
    },
    {
      peerId: 'student-liam',
      peerName: 'Liam',
      peerInitials: 'LI',
      peerTopic: 'Algorithms',
      unread: false,
      ignoredByMe: false,
      ignoredMe: true,
      messages: [
        {
          id: 'dm-init-liam-1',
          sender: 'Beatie',
          text: BEATIE_IGNORE_MESSAGE,
          timeLabel: '11m ago',
          isBeatie: true,
        },
      ],
    },
  ]);
  const [activeDmPeerId, setActiveDmPeerId] = useState<string | null>(null);
  const dmReplyTimersRef = useRef<Record<string, number>>({});
  const dmSpamTrackerRef = useRef<Record<string, number[]>>({});
  const dmLastSpamWarnAtRef = useRef<Record<string, number>>({});

  // Focus & Break timer state (25 min focus / 5 min break)
  const [timerMode, setTimerMode] = useState<TimerMode>('focus');
  const [secondsLeft, setSecondsLeft] = useState(FOCUS_DURATION_SEC);
  const [timerRunning, setTimerRunning] = useState(false);
  const [timerCompleted, setTimerCompleted] = useState(false);

  // Beatie Focus Host state (inside Focus timer area)
  const [focusBeatieMsg, setFocusBeatieMsg] = useState<FocusBeatieState>({
    headline: 'Ready whenever you are — hit Start or ask @Beatie + topic.',
  });
  const [focusCheckInPending, setFocusCheckInPending] = useState(false);
  const [focusAskTopicOpen, setFocusAskTopicOpen] = useState(false);
  const [focusTopicInput, setFocusTopicInput] = useState('');

  // Simple checklist: "What I'm studying"
  const [taskInput, setTaskInput] = useState('');
  const [tasks, setTasks] = useState<StudyTask[]>(() => {
    if (typeof window === 'undefined') return [];
    try {
      const saved = window.localStorage.getItem(STUDY_TASKS_STORAGE_KEY);
      if (!saved) return [];
      const parsed = JSON.parse(saved) as unknown;
      if (!Array.isArray(parsed)) return [];
      return parsed
        .filter(
          (item): item is StudyTask =>
            Boolean(item) &&
            typeof item === 'object' &&
            typeof (item as StudyTask).id === 'string' &&
            typeof (item as StudyTask).text === 'string' &&
            typeof (item as StudyTask).done === 'boolean'
        )
        .slice(0, 40);
    } catch {
      return [];
    }
  });

  const pushedSongsRef = useRef(pushedSongs);
  pushedSongsRef.current = pushedSongs;
  const reactionTimersRef = useRef<number[]>([]);
  const lastBeatieAutoPostAtRef = useRef<number>(Date.now());
  const userYeetCountRef = useRef<number>(0);
  const lastYeetJokeAtRef = useRef<number>(0);
  const focusMilestoneTriggeredRef = useRef<Set<number>>(new Set());

  const onExitRef = useRef(onExit);
  onExitRef.current = onExit;

  // Lock background scroll while Study Mode is open & allow Escape when not typing
  useEffect(() => {
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        const tag = (e.target as HTMLElement | null)?.tagName;
        if (tag !== 'INPUT' && tag !== 'TEXTAREA') {
          onExitRef.current();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);

    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, []);

  // Clear pending simulated reaction timers on unmount
  useEffect(() => {
    return () => {
      for (const t of reactionTimersRef.current) {
        window.clearTimeout(t);
      }
      reactionTimersRef.current = [];
    };
  }, []);

  // Persist checklist tasks & study topic
  useEffect(() => {
    try {
      window.localStorage.setItem(STUDY_TASKS_STORAGE_KEY, JSON.stringify(tasks));
    } catch {
      // ignore storage failure
    }
  }, [tasks]);

  useEffect(() => {
    try {
      if (studyTopic.trim()) {
        window.localStorage.setItem(STUDY_TOPIC_STORAGE_KEY, studyTopic.trim());
      }
    } catch {
      // ignore storage failure
    }
  }, [studyTopic]);

  // Keep chat scrolled gently to newest message
  useEffect(() => {
    const el = chatScrollRef.current;
    if (!el) return;
    el.scrollTop = el.scrollHeight;
  }, [chatMessages.length]);

  // Initialize official YouTube IFrame Player API instance once (stays alive across tabs)
  useEffect(() => {
    let cancelled = false;
    setYtBuffering(isAuthenticatedNow());

    loadYouTubeIframeApi()
      .then((YT) => {
        if (cancelled || !ytHostRef.current) return;

        const player = new YT.Player(ytHostRef.current, {
          width: '100%',
          height: '100%',
          playerVars: {
            listType: 'playlist',
            list: initialPlaylistIdRef.current,
            autoplay: isAuthenticatedNow() ? 1 : 0,
            loop: 1,
            rel: 0,
            modestbranding: 1,
            playsinline: 1,
          },
          events: {
            onReady: (ev) => {
              if (cancelled) return;
              ytPlayerRef.current = ev.target;
              setYtReady(true);
              setYtBuffering(false);
              try {
                ev.target.setLoop(true);
                ev.target.setVolume(volumeRef.current);
                if (mutedRef.current) {
                  ev.target.mute();
                } else {
                  ev.target.unMute();
                }
                if (isAuthenticatedNow()) {
                  ev.target.playVideo();
                }
              } catch {
                // ignore browser autoplay restriction
              }
            },
            onStateChange: (ev) => {
              if (cancelled) return;
              const info = ev.target.getVideoData?.();
              if (info?.title) setYtTrackTitle(info.title);
              if (info?.video_id) setYtVideoId(info.video_id);

              if (ev.data === 1) {
                if (!isAuthenticatedNow()) {
                  try {
                    ev.target.pauseVideo();
                  } catch {
                    // ignore
                  }
                  setYtPlaying(false);
                  setYtBuffering(false);
                  const fallbackInfo = latestStudyGateRef.current?.getCurrentTrackInfo() ?? {};
                  requestAuthenticatedPlayback(
                    {
                      title: info?.title || fallbackInfo.title,
                      artist: fallbackInfo.artist,
                    },
                    () => latestStudyGateRef.current?.handleTogglePlay()
                  );
                  return;
                }
                setYtPlaying(true);
                setYtBuffering(false);
                setYtTrackUnavailable(false);
              } else if (ev.data === 2 || ev.data === 0 || ev.data === 5) {
                setYtPlaying(false);
                setYtBuffering(false);
              } else if (ev.data === 3) {
                setYtBuffering(true);
              }
            },
            onError: () => {
              if (cancelled) return;
              setYtBuffering(false);
              setYtPlaying(false);
              setYtTrackUnavailable(true);
            },
          },
        });

        ytPlayerRef.current = player;
      })
      .catch(() => {
        if (!cancelled) {
          setYtApiFallback(true);
          setYtBuffering(false);
        }
      });

    return () => {
      cancelled = true;
      if (ytPlayerRef.current) {
        try {
          ytPlayerRef.current.destroy();
        } catch {
          // ignore
        }
        ytPlayerRef.current = null;
      }
    };
  }, [isAuthenticatedNow, requestAuthenticatedPlayback]);

  // Gentle periodic demo classmate reactions so Study Together stays alive
  useEffect(() => {
    const interval = window.setInterval(() => {
      const songs = pushedSongsRef.current;
      if (songs.length === 0) return;

      const reactors = ['Aisha', 'Musa', 'Kofi', 'Hana', 'Zara', 'Liam'];
      const actor = reactors[Math.floor(Math.random() * reactors.length)];
      const target = songs[Math.floor(Math.random() * songs.length)];
      if (!target) return;

      const isYeet = target.yeetCount > target.vibeCount && Math.random() < 0.72
        ? true
        : Math.random() < 0.28;

      setPushedSongs((prev) =>
        prev.map((song) => {
          if (song.id !== target.id) return song;
          return isYeet
            ? { ...song, yeetCount: song.yeetCount + 1 }
            : { ...song, vibeCount: song.vibeCount + 1 };
        })
      );

      const actionText = isYeet
        ? `${actor} just yeeted ${target.isOwnedByUser ? 'your song' : target.title}`
        : `${actor} just vibed ${target.isOwnedByUser ? 'your song' : target.title}`;

      setActivityFeed((prev) => [
        {
          id: `act-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          text: actionText,
          timeLabel: 'Just now',
          kind: isYeet ? 'yeet' : 'vibe',
        },
        ...prev.slice(0, 19),
      ]);
    }, 14000);

    return () => window.clearInterval(interval);
  }, []);

  // Calm Study Together room regulation from Beatie (max 1 update every 3-4 minutes, never spammy)
  useEffect(() => {
    let updateIndex = 0;
    const regulatorInterval = window.setInterval(() => {
      const now = Date.now();
      if (now - lastBeatieAutoPostAtRef.current < 180000) return;

      const updateText =
        BEATIE_ROOM_UPDATES[updateIndex % BEATIE_ROOM_UPDATES.length];
      updateIndex += 1;
      lastBeatieAutoPostAtRef.current = now;

      setChatMessages((prev) => [
        ...prev.slice(-39),
        {
          id: `chat-beatie-room-${now}`,
          sender: 'Beatie',
          topic: 'Study Host',
          timeLabel: formatNowClock(),
          message: updateText,
          isBeatie: true,
        },
      ]);
    }, 210000);

    return () => window.clearInterval(regulatorInterval);
  }, []);

  const pauseStudyAudio = useCallback(() => {
    const audio = studyAudioRef.current;
    if (audio) {
      try {
        audio.pause();
      } catch {
        // ignore
      }
    }
    setAudioPlaying(false);
  }, []);

  const getCurrentStudyTrackInfo = useCallback((): PendingPlaybackInfo => {
    if (activeExternalMedia?.item) {
      return {
        title: activeExternalMedia.item.title,
        artist: activeExternalMedia.item.artist,
      };
    }
    if (activeCustomVideo?.title) {
      return { title: activeCustomVideo.title, artist: activePlaylist.title };
    }
    if (ytTrackTitle.trim()) {
      return { title: ytTrackTitle.trim(), artist: activePlaylist.title };
    }
    return { title: activePlaylist.title, artist: activePlaylist.subtitle };
  }, [activeCustomVideo?.title, activeExternalMedia?.item, activePlaylist.subtitle, activePlaylist.title, ytTrackTitle]);

  const loadPlaylistInPlayer = useCallback(
    (playlist: YouTubeStudyPlaylist) => {
      if (
        !requestAuthenticatedPlayback(
          { title: playlist.title, artist: playlist.subtitle },
          () => latestStudyGateRef.current?.loadPlaylistInPlayer(playlist)
        )
      ) {
        return;
      }
      pauseStudyAudio();
      setActiveExternalMedia(null);
      setActiveCatalogItemId(null);
      setActiveCustomVideo(null);
      setActivePlaylist(playlist);
      setPlaylistUrlError(null);
      setYtTrackUnavailable(false);
      setYtTrackTitle('');
      setYtVideoId('');

      const player = ytPlayerRef.current;
      if (player && ytReady) {
        setYtBuffering(true);
        try {
          player.loadPlaylist({
            list: playlist.playlistId,
            listType: 'playlist',
            index: 0,
          });
          player.setLoop(true);
          player.playVideo();
        } catch {
          setYtBuffering(false);
        }
      }
    },
    [pauseStudyAudio, requestAuthenticatedPlayback, ytReady]
  );

  const playSongInYouTubePlayer = useCallback(
    (song: { title: string; subtitle?: string; videoId?: string; playlistId?: string }) => {
      if (
        !requestAuthenticatedPlayback(
          { title: song.title, artist: song.subtitle },
          () => latestStudyGateRef.current?.playSongInYouTubePlayer(song)
        )
      ) {
        return;
      }
      pauseStudyAudio();
      setActiveExternalMedia(null);
      setActiveCustomVideo(
        song.videoId ? { videoId: song.videoId, title: song.title } : null
      );
      setYtTrackUnavailable(false);
      setYtTrackTitle(song.title);
      if (song.videoId) setYtVideoId(song.videoId);

      const matchedPreset = song.playlistId
        ? PRESET_YOUTUBE_PLAYLISTS.find((p) => p.playlistId === song.playlistId)
        : undefined;
      if (matchedPreset) {
        setActivePlaylist(matchedPreset);
      }

      const player = ytPlayerRef.current;
      if (!player || !ytReady) return;
      setYtBuffering(true);
      try {
        if (song.videoId && typeof player.loadVideoById === 'function') {
          player.loadVideoById(song.videoId);
        } else if (song.playlistId) {
          player.loadPlaylist({
            list: song.playlistId,
            listType: 'playlist',
            index: 0,
          });
          player.setLoop(true);
        }
        player.playVideo();
      } catch {
        setYtBuffering(false);
      }
    },
    [pauseStudyAudio, requestAuthenticatedPlayback, ytReady]
  );

  const handlePlayCatalogItem = useCallback(
    (item: StudyCatalogItem) => {
      if (
        !requestAuthenticatedPlayback(
          { title: item.title, artist: item.artist },
          () => latestStudyGateRef.current?.handlePlayCatalogItem(item)
        )
      ) {
        return;
      }
      setActiveCatalogItemId(item.id);

      if (
        item.source === 'Spotify' ||
        (!item.mp3Url && !item.videoId && !item.playlistId && item.spotifyEmbedUrl)
      ) {
        pauseStudyAudio();
        try {
          ytPlayerRef.current?.pauseVideo();
        } catch {
          // ignore
        }
        setActiveExternalMedia({ kind: 'spotify', item });
        setYtTrackTitle(item.title);
        return;
      }

      if (item.mp3Url) {
        try {
          ytPlayerRef.current?.pauseVideo();
        } catch {
          // ignore
        }
        setActiveExternalMedia({ kind: 'audio', item });
        setYtTrackTitle(item.title);
        const audio = studyAudioRef.current;
        if (audio) {
          audio.src = item.mp3Url;
          audio.volume = mutedRef.current ? 0 : volumeRef.current / 100;
          audio.muted = mutedRef.current;
          void audio.play().catch(() => {
            setAudioPlaying(false);
          });
        }
        return;
      }

      playSongInYouTubePlayer({
        title: item.title,
        subtitle: item.artist,
        videoId: item.videoId,
        playlistId: item.playlistId,
      });
    },
    [pauseStudyAudio, playSongInYouTubePlayer, requestAuthenticatedPlayback]
  );

  const handleVibeCatalogItem = useCallback((itemId: string) => {
    setCatalogItems((prev) =>
      prev.map((item) =>
        item.id === itemId ? { ...item, vibeCount: item.vibeCount + 1 } : item
      )
    );
  }, []);

  const handleYeetCatalogItem = useCallback((itemId: string) => {
    setCatalogItems((prev) =>
      prev.map((item) =>
        item.id === itemId ? { ...item, yeetCount: item.yeetCount + 1 } : item
      )
    );
  }, []);

  const handleAddCatalogItem = useCallback(
    (newItem: Omit<StudyCatalogItem, 'id' | 'vibeCount' | 'yeetCount'>) => {
      const created: StudyCatalogItem = {
        ...newItem,
        id: `cat-user-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        vibeCount: 1,
        yeetCount: 0,
      };
      setCatalogItems((prev) => [created, ...prev]);

      // Beatie announcement in Study Together Chat with clickable Play link
      setChatMessages((prev) => [
        ...prev.slice(-39),
        {
          id: `chat-beatie-cat-${Date.now()}`,
          sender: 'Beatie',
          topic: 'Study Host',
          timeLabel: formatNowClock(),
          message: `${selfName} just added ${created.title} to the Study Beats Catalog! Go VIBE it or YEET it`,
          catalogItemId: created.id,
          catalogItemTitle: created.title,
          isBeatie: true,
        },
      ]);
    },
    [selfName]
  );

  const handleTogglePlay = useCallback(() => {
    const isCurrentlyPlaying =
      (activeExternalMedia?.kind === 'audio' && audioPlaying) || ytPlaying;
    if (!isCurrentlyPlaying) {
      if (
        !requestAuthenticatedPlayback(getCurrentStudyTrackInfo(), () =>
          latestStudyGateRef.current?.handleTogglePlay()
        )
      ) {
        return;
      }
    }
    if (activeExternalMedia?.kind === 'audio') {
      const audio = studyAudioRef.current;
      if (!audio) return;
      if (audioPlaying) {
        audio.pause();
      } else {
        void audio.play().catch(() => {
          setAudioPlaying(false);
        });
      }
      return;
    }

    const player = ytPlayerRef.current;
    if (!player || !ytReady) return;
    try {
      if (ytPlaying) {
        player.pauseVideo();
      } else {
        setYtBuffering(true);
        player.playVideo();
      }
    } catch {
      setYtBuffering(false);
    }
  }, [
    activeExternalMedia?.kind,
    audioPlaying,
    getCurrentStudyTrackInfo,
    requestAuthenticatedPlayback,
    ytPlaying,
    ytReady,
  ]);

  const handleNextVideo = useCallback(() => {
    if (
      !requestAuthenticatedPlayback(getCurrentStudyTrackInfo(), () =>
        latestStudyGateRef.current?.handleNextVideo()
      )
    ) {
      return;
    }
    pauseStudyAudio();
    setActiveExternalMedia(null);
    setActiveCatalogItemId(null);
    const player = ytPlayerRef.current;
    if (!player || !ytReady) return;
    setActiveCustomVideo(null);
    setYtTrackUnavailable(false);
    try {
      setYtBuffering(true);
      player.nextVideo();
    } catch {
      setYtBuffering(false);
    }
  }, [getCurrentStudyTrackInfo, pauseStudyAudio, requestAuthenticatedPlayback, ytReady]);

  latestStudyGateRef.current = {
    getCurrentTrackInfo: getCurrentStudyTrackInfo,
    loadPlaylistInPlayer,
    playSongInYouTubePlayer,
    handlePlayCatalogItem,
    handleTogglePlay,
    handleNextVideo,
  };

  // Pause Study Mode music on logout.
  const wasStudyAuthedRef = useRef<boolean>(isAuthenticated);
  useEffect(() => {
    const wasAuthed = wasStudyAuthedRef.current;
    wasStudyAuthedRef.current = isAuthenticated;
    if (!wasAuthed || isAuthenticated) return;
    pauseStudyAudio();
    try {
      ytPlayerRef.current?.pauseVideo();
    } catch {
      // ignore
    }
    setYtPlaying(false);
    setYtBuffering(false);
    setActiveExternalMedia((prev) => (prev?.kind === 'spotify' ? null : prev));
  }, [isAuthenticated, pauseStudyAudio]);

  // Gate Spacebar & media keys while Study Mode is open.
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'MediaPlayPause') {
        e.preventDefault();
        latestStudyGateRef.current?.handleTogglePlay();
        return;
      }
      if (e.key === 'MediaTrackNext') {
        e.preventDefault();
        latestStudyGateRef.current?.handleNextVideo();
        return;
      }
      if (e.code !== 'Space' && e.key !== ' ') return;
      if (authModalMode !== null || e.metaKey || e.ctrlKey || e.altKey || e.repeat) return;
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.tagName === 'BUTTON' ||
          target.tagName === 'A' ||
          target.isContentEditable ||
          Boolean(target.closest('[contenteditable="true"], [role="textbox"], [role="button"]')))
      ) {
        return;
      }
      e.preventDefault();
      latestStudyGateRef.current?.handleTogglePlay();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [authModalMode]);

  const handleVolumeChange = useCallback(
    (nextVol: number) => {
      const clamped = Math.max(0, Math.min(100, Math.round(nextVol)));
      setMuted(clamped === 0);
      setVolume(clamped);
      if (studyAudioRef.current) {
        studyAudioRef.current.muted = clamped === 0;
        studyAudioRef.current.volume = clamped / 100;
      }
      const player = ytPlayerRef.current;
      if (player && ytReady) {
        try {
          if (clamped === 0) {
            player.mute();
          } else {
            player.unMute();
            player.setVolume(clamped);
          }
        } catch {
          // ignore
        }
      }
    },
    [ytReady]
  );

  const handleToggleMute = useCallback(() => {
    const nextMuted = !muted;
    setMuted(nextMuted);
    if (studyAudioRef.current) {
      studyAudioRef.current.muted = nextMuted;
      if (!nextMuted) {
        const nextVol = volume > 0 ? volume : 70;
        studyAudioRef.current.volume = nextVol / 100;
      }
    }
    const player = ytPlayerRef.current;
    if (player && ytReady) {
      try {
        if (nextMuted) {
          player.mute();
        } else {
          player.unMute();
          player.setVolume(volume > 0 ? volume : 70);
          if (volume === 0) setVolume(70);
        }
      } catch {
        // ignore
      }
    }
  }, [muted, volume, ytReady]);

  const handleLoadCustomPlaylist = useCallback(
    (e: FormEvent) => {
      e.preventDefault();
      const extracted = extractYouTubePlaylistId(playlistUrlInput);
      if (!extracted) {
        setPlaylistUrlError(
          'Paste a YouTube playlist link containing ?list=... (e.g. youtube.com/playlist?list=PL...)'
        );
        return;
      }

      const customPlaylist: YouTubeStudyPlaylist = {
        id: `custom-${extracted}`,
        playlistId: extracted,
        title: 'Custom YouTube Playlist',
        subtitle: `Playlist ${extracted}`,
        coverUrl: studyLofiCoverImg,
        isCustom: true,
      };
      loadPlaylistInPlayer(customPlaylist);
      setPlaylistUrlInput('');
    },
    [loadPlaylistInPlayer, playlistUrlInput]
  );

  const currentDisplayTitle = activeExternalMedia
    ? activeExternalMedia.item.title
    : activeCustomVideo?.title || ytTrackTitle || activePlaylist.title;

  const isPlayerCurrentlyPlaying =
    activeExternalMedia?.kind === 'audio' ? audioPlaying : ytPlaying;

  const handlePushCurrentSong = useCallback(() => {
    const info = ytPlayerRef.current?.getVideoData?.();
    const liveTitle = info?.title?.trim() || currentDisplayTitle;
    const liveVideoId = info?.video_id || activeCustomVideo?.videoId || ytVideoId || undefined;
    const newId = `pushed-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;

    const newSong: PushedStudySong = {
      id: newId,
      title: liveTitle,
      subtitle: `${activePlaylist.title} · ${activePlaylist.subtitle}`,
      pushedBy: selfName,
      timeLabel: `Just now · ${formatNowClock()}`,
      videoId: liveVideoId,
      playlistId: activePlaylist.playlistId,
      listeningNow: 1,
      vibeCount: 0,
      yeetCount: 0,
      isOwnedByUser: true,
    };

    setPushedSongs((prev) => [newSong, ...prev]);
    setActivityFeed((prev) => [
      {
        id: `act-${Date.now()}-push`,
        text: `${selfName} pushed ${liveTitle}`,
        timeLabel: 'Just now',
        kind: 'push',
      },
      ...prev.slice(0, 19),
    ]);
    setChatMessages((prev) => [
      ...prev.slice(-39),
      {
        id: `chat-push-${Date.now()}`,
        sender: selfName,
        topic: studyTopic.trim() || 'Studying',
        timeLabel: formatNowClock(),
        message: `${selfName} pushed a song - VIBE or YEET it`,
        isSelf: true,
        isSongPush: true,
      },
    ]);
    setJustPushedNotice(`Pushed "${liveTitle}" to Study Together`);
    window.setTimeout(() => {
      setJustPushedNotice((curr) =>
        curr === `Pushed "${liveTitle}" to Study Together` ? null : curr
      );
    }, 2200);

    // Trigger natural classmate demo reaction shortly after pushing
    const reactTimer = window.setTimeout(() => {
      const classmates = ['Aisha', 'Musa', 'Kofi', 'Hana'];
      const actor = classmates[Math.floor(Math.random() * classmates.length)];
      const isVibe = Math.random() < 0.78;
      setPushedSongs((prev) =>
        prev.map((item) => {
          if (item.id !== newId) return item;
          return isVibe
            ? {
                ...item,
                vibeCount: item.vibeCount + 1,
                listeningNow: item.listeningNow + 1,
              }
            : { ...item, yeetCount: item.yeetCount + 1 };
        })
      );
      setActivityFeed((prev) => [
        {
          id: `act-${Date.now()}-react`,
          text: isVibe ? `${actor} just vibed your song` : `${actor} just yeeted your song`,
          timeLabel: 'Just now',
          kind: isVibe ? 'vibe' : 'yeet',
        },
        ...prev.slice(0, 19),
      ]);
    }, 3500);
    reactionTimersRef.current.push(reactTimer);
  }, [
    activeCustomVideo?.videoId,
    activePlaylist.playlistId,
    activePlaylist.subtitle,
    activePlaylist.title,
    currentDisplayTitle,
    selfName,
    studyTopic,
    ytVideoId,
  ]);

  const sendStudyChatMessage = useCallback(
    (rawText: string) => {
      const cleaned = rawText.trim().slice(0, 220);
      if (!cleaned) return;
      const myTopic = studyTopic.trim() || 'Studying';
      setChatMessages((prev) => [
        ...prev.slice(-39),
        {
          id: `chat-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          sender: selfName,
          topic: myTopic,
          timeLabel: formatNowClock(),
          message: cleaned,
          isSelf: true,
        },
      ]);

      const lower = cleaned.toLowerCase();

      // If user tags @Beatie, Beatie replies within 2 seconds with short breakdown + tip + memory trick + quiz
      if (/@beatie\b/i.test(cleaned)) {
        const beatieAnswer = generateBeatieReply(cleaned, myTopic);
        const beatieTimer = window.setTimeout(() => {
          setChatMessages((prev) => [
            ...prev.slice(-39),
            {
              id: `chat-beatie-${Date.now()}`,
              sender: 'Beatie',
              topic: 'Study Host',
              timeLabel: formatNowClock(),
              message: beatieAnswer.explanation,
              example: beatieAnswer.example,
              tip: beatieAnswer.tip,
              memoryTrick: beatieAnswer.memoryTrick,
              quiz: beatieAnswer.quiz,
              isBeatie: true,
            },
          ]);
        }, 1350);
        reactionTimersRef.current.push(beatieTimer);
        return;
      }

      // Check if user tagged a classmate (@Aisha, @Musa, etc.)
      const taggedStudent = demoStudents.find((s) =>
        new RegExp(`@${s.name}\\b`, 'i').test(cleaned)
      );

      let reply: { sender: string; topic: string; text: string } | null = null;
      if (taggedStudent) {
        reply = {
          sender: taggedStudent.name,
          topic: taggedStudent.topic,
          text: `hey @${selfName}! right here studying ${taggedStudent.topic} with you — you got this!`,
        };
      } else if (lower.includes('help')) {
        reply = {
          sender: 'Aisha',
          topic: 'Biology',
          text: 'what part are you stuck on? you can also tag @Beatie for a quick breakdown!',
        };
      } else if (lower.includes('focus') || lower.includes('25')) {
        reply = {
          sender: 'Musa',
          topic: 'Linear Algebra',
          text: 'locking in for 25 min with you right now',
        };
      } else if (lower.includes('got this')) {
        reply = {
          sender: 'Zara',
          topic: 'Physics',
          text: 'appreciate that, slow steady progress tonight',
        };
      }

      if (reply) {
        const picked = reply;
        const replyTimer = window.setTimeout(() => {
          setChatMessages((prev) => [
            ...prev.slice(-39),
            {
              id: `chat-reply-${Date.now()}`,
              sender: picked.sender,
              topic: picked.topic,
              timeLabel: formatNowClock(),
              message: picked.text,
            },
          ]);
        }, 1700);
        reactionTimersRef.current.push(replyTimer);
      }
    },
    [demoStudents, selfName, studyTopic]
  );

  const handleChatInputChange = useCallback((value: string) => {
    setChatInput(value);
    const match = value.match(/(?:^|\s)@([A-Za-z0-9_]*)$/);
    setMentionQuery(match ? match[1] : null);
  }, []);

  const handleSelectMention = useCallback(
    (name: string) => {
      setChatInput((prev) => {
        if (/(?:^|\s)@[A-Za-z0-9_]*$/.test(prev)) {
          return prev.replace(/(^|\s)@[A-Za-z0-9_]*$/, `$1@${name} `);
        }
        return `${prev}${prev && !prev.endsWith(' ') ? ' ' : ''}@${name} `;
      });
      setMentionQuery(null);
      window.setTimeout(() => chatInputRef.current?.focus(), 0);
    },
    []
  );

  const handleInsertEmoji = useCallback((emoji: string) => {
    setChatInput((prev) => `${prev}${emoji}`.slice(0, 220));
    window.setTimeout(() => chatInputRef.current?.focus(), 0);
  }, []);

  const handleChatFormSubmit = useCallback(
    (e: FormEvent) => {
      e.preventDefault();
      if (!chatInput.trim()) return;
      sendStudyChatMessage(chatInput);
      setChatInput('');
      setMentionQuery(null);
      setShowEmojiPicker(false);
    },
    [chatInput, sendStudyChatMessage]
  );

  // Clean up DM reply timers on unmount
  useEffect(() => {
    return () => {
      for (const timer of Object.values(dmReplyTimersRef.current)) {
        window.clearTimeout(timer);
      }
      dmReplyTimersRef.current = {};
    };
  }, []);

  const handleOpenPrivateDm = useCallback(
    (peer: { id?: string; name: string; initials?: string; topic?: string }) => {
      const cleanName = peer.name.trim();
      if (
        !cleanName ||
        cleanName.toLowerCase() === selfName.toLowerCase() ||
        cleanName.toLowerCase() === 'beatie'
      ) {
        return;
      }

      const matchedStudent = demoStudents.find(
        (s) =>
          (peer.id && s.id === peer.id) ||
          s.name.toLowerCase() === cleanName.toLowerCase()
      );
      const resolvedId =
        matchedStudent?.id ||
        peer.id ||
        `student-${cleanName.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`;

      setDmThreads((prev) => {
        const existing = prev.find(
          (t) =>
            t.peerId === resolvedId ||
            t.peerName.toLowerCase() === cleanName.toLowerCase()
        );
        if (existing) {
          return prev.map((t) =>
            t.peerId === existing.peerId ? { ...t, unread: false } : t
          );
        }
        const created: PrivateDmThread = {
          peerId: resolvedId,
          peerName: matchedStudent?.name || cleanName,
          peerInitials:
            matchedStudent?.initials || peer.initials || getInitials(cleanName),
          peerTopic: matchedStudent?.topic || peer.topic || 'Studying',
          unread: false,
          ignoredByMe: false,
          ignoredMe: false,
          messages: [],
        };
        return [created, ...prev];
      });

      setActiveDmPeerId(resolvedId);
    },
    [demoStudents, selfName]
  );

  const handleSelectDmFromList = useCallback((peerId: string) => {
    if (peerId === 'beatie') {
      setBeatieDmThread((prev) => ({ ...prev, unread: false }));
      setActiveDmPeerId('beatie');
      return;
    }
    setDmThreads((prev) =>
      prev.map((t) => (t.peerId === peerId ? { ...t, unread: false } : t))
    );
    setActiveDmPeerId(peerId);
  }, []);

  const handleSendPrivateDm = useCallback(
    (peerId: string, rawText: string) => {
      const cleaned = rawText.trim().slice(0, 220);
      if (!cleaned) return;

      if (peerId === 'beatie') {
        const myTopic = studyTopic.trim() || 'Studying';
        setBeatieDmThread((prev) => ({
          ...prev,
          unread: false,
          messages: [
            ...prev.messages,
            {
              id: `dm-beatie-u-${Date.now()}`,
              sender: selfName,
              text: cleaned,
              timeLabel: formatNowClock(),
              isSelf: true,
            },
          ],
        }));

        const reply = generateBeatieReply(cleaned, myTopic);
        const formattedReply = [reply.explanation, reply.tip, reply.quiz]
          .filter(Boolean)
          .join('\n');

        const beatieDmTimer = window.setTimeout(() => {
          setBeatieDmThread((prev) => ({
            ...prev,
            messages: [
              ...prev.messages,
              {
                id: `dm-beatie-r-${Date.now()}`,
                sender: 'Beatie',
                text: formattedReply,
                timeLabel: formatNowClock(),
                isBeatie: true,
              },
            ],
          }));
        }, 900);
        reactionTimersRef.current.push(beatieDmTimer);
        return;
      }

      const targetThread = dmThreads.find((t) => t.peerId === peerId);
      if (!targetThread || targetThread.ignoredByMe || targetThread.ignoredMe) {
        return;
      }

      setDmThreads((prev) =>
        prev.map((t) =>
          t.peerId === peerId
            ? {
                ...t,
                unread: false,
                messages: [
                  ...t.messages,
                  {
                    id: `dm-msg-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
                    sender: selfName,
                    text: cleaned,
                    timeLabel: formatNowClock(),
                    isSelf: true,
                  },
                ],
              }
            : t
        )
      );

      // Beatie DM spam protection ("Easy, let them focus!")
      const now = Date.now();
      const recent = (dmSpamTrackerRef.current[peerId] || []).filter(
        (ts) => now - ts < 15000
      );
      recent.push(now);
      dmSpamTrackerRef.current[peerId] = recent;

      if (
        recent.length >= 3 &&
        now - (dmLastSpamWarnAtRef.current[peerId] || 0) >= 30000
      ) {
        dmLastSpamWarnAtRef.current[peerId] = now;
        dmSpamTrackerRef.current[peerId] = [];
        const warnTimer = window.setTimeout(() => {
          setDmThreads((prev) =>
            prev.map((t) =>
              t.peerId === peerId
                ? {
                    ...t,
                    messages: [
                      ...t.messages,
                      {
                        id: `dm-beatie-spam-${Date.now()}`,
                        sender: 'Beatie',
                        text: BEATIE_DM_SPAM_MESSAGE,
                        timeLabel: formatNowClock(),
                        isBeatie: true,
                      },
                    ],
                  }
                : t
            )
          );
        }, 650);
        reactionTimersRef.current.push(warnTimer);
        return;
      }

      // Gentle simulated classmate reply only if not ignored
      if (dmReplyTimersRef.current[peerId]) {
        window.clearTimeout(dmReplyTimersRef.current[peerId]);
      }
      dmReplyTimersRef.current[peerId] = window.setTimeout(() => {
        const calmReplies = [
          `locking in on ${targetThread.peerTopic} right now, you got this!`,
          `haha facts, back to my notes for 15 mins`,
          `appreciate you checking in! keep pushing`,
        ];
        const replyText =
          calmReplies[Math.floor(Math.random() * calmReplies.length)];

        setDmThreads((prev) =>
          prev.map((t) => {
            if (t.peerId !== peerId || t.ignoredByMe || t.ignoredMe) return t;
            return {
              ...t,
              messages: [
                ...t.messages,
                {
                  id: `dm-peer-${Date.now()}`,
                  sender: t.peerName,
                  text: replyText,
                  timeLabel: formatNowClock(),
                },
              ],
            };
          })
        );
      }, 1700);
    },
    [dmThreads, selfName, studyTopic]
  );

  const handleIgnoreDmUser = useCallback((peerId: string) => {
    if (peerId === 'beatie') return;
    if (dmReplyTimersRef.current[peerId]) {
      window.clearTimeout(dmReplyTimersRef.current[peerId]);
      delete dmReplyTimersRef.current[peerId];
    }
    setDmThreads((prev) =>
      prev.map((t) => {
        if (t.peerId !== peerId || t.ignoredByMe) return t;
        return {
          ...t,
          ignoredByMe: true,
          unread: false,
          messages: [
            ...t.messages,
            {
              id: `dm-ignore-${Date.now()}`,
              sender: 'Beatie',
              text: BEATIE_IGNORE_MESSAGE,
              timeLabel: formatNowClock(),
              isBeatie: true,
            },
          ],
        };
      })
    );
  }, []);

  const handleUnignoreDmUser = useCallback((peerId: string) => {
    setDmThreads((prev) =>
      prev.map((t) => (t.peerId === peerId ? { ...t, ignoredByMe: false } : t))
    );
  }, []);

  const handleVibeSong = useCallback(
    (song: PushedStudySong) => {
      setPushedSongs((prev) =>
        prev.map((item) =>
          item.id === song.id
            ? {
                ...item,
                vibeCount: item.vibeCount + 1,
                listeningNow: item.listeningNow + 1,
              }
            : item
        )
      );
      setActivityFeed((prev) => [
        {
          id: `act-${Date.now()}-vibe`,
          text: `${selfName} just vibed ${song.title}`,
          timeLabel: 'Just now',
          kind: 'vibe',
        },
        ...prev.slice(0, 19),
      ]);
      playSongInYouTubePlayer(song);
    },
    [playSongInYouTubePlayer, selfName]
  );

  const handleYeetSong = useCallback(
    (song: PushedStudySong) => {
      setPushedSongs((prev) =>
        prev.map((item) =>
          item.id === song.id ? { ...item, yeetCount: item.yeetCount + 1 } : item
        )
      );
      setActivityFeed((prev) => [
        {
          id: `act-${Date.now()}-yeet`,
          text: `${selfName} just yeeted ${song.title}`,
          timeLabel: 'Just now',
          kind: 'yeet',
        },
        ...prev.slice(0, 19),
      ]);

      // Track user YEET bursts gently so Beatie jokes if someone yeets too much (without altering counts)
      userYeetCountRef.current += 1;
      const now = Date.now();
      if (
        userYeetCountRef.current >= 3 &&
        now - lastYeetJokeAtRef.current >= 90000
      ) {
        userYeetCountRef.current = 0;
        lastYeetJokeAtRef.current = now;
        lastBeatieAutoPostAtRef.current = now;

        const jokeTimer = window.setTimeout(() => {
          setChatMessages((prev) => [
            ...prev.slice(-39),
            {
              id: `chat-beatie-yeet-${Date.now()}`,
              sender: 'Beatie',
              topic: 'Study Host',
              timeLabel: formatNowClock(),
              message: BEATIE_YEET_WARNING,
              isBeatie: true,
            },
          ]);
        }, 750);
        reactionTimersRef.current.push(jokeTimer);
      }
    },
    [selfName]
  );

  // Countdown tick for 25-min Focus / 5-min Break timer
  useEffect(() => {
    if (!timerRunning) return;
    const interval = window.setInterval(() => {
      setSecondsLeft((prev) => Math.max(0, prev - 1));
    }, 1000);
    return () => window.clearInterval(interval);
  }, [timerRunning]);

  useEffect(() => {
    if (timerRunning && secondsLeft <= 0) {
      setTimerRunning(false);
      setTimerCompleted(true);
      playSoftCompletionTone();
    }
  }, [secondsLeft, timerRunning]);

  // Beatie Focus Host: soft check-in every 10 mins during Focus & calm completion note
  useEffect(() => {
    if (timerCompleted) {
      setFocusCheckInPending(false);
      setFocusAskTopicOpen(false);
      setFocusBeatieMsg({
        headline:
          timerMode === 'focus'
            ? '25 mins done! Break time, drink water.'
            : 'Break done! Ready whenever you want another 25 mins.',
      });
      return;
    }

    if (!timerRunning || timerMode !== 'focus') return;
    if (
      (secondsLeft === 15 * 60 || secondsLeft === 5 * 60) &&
      !focusMilestoneTriggeredRef.current.has(secondsLeft)
    ) {
      focusMilestoneTriggeredRef.current.add(secondsLeft);
      setFocusCheckInPending(true);
      setFocusAskTopicOpen(false);
      setFocusBeatieMsg({
        headline: 'Still good? Need help breaking this down?',
      });
    }
  }, [secondsLeft, timerCompleted, timerMode, timerRunning]);

  const handleFocusBreakdownYes = useCallback(() => {
    setFocusCheckInPending(false);
    setFocusAskTopicOpen(true);
    setFocusBeatieMsg({
      headline: 'What topic?',
    });
  }, []);

  const handleFocusCheckInGood = useCallback(() => {
    setFocusCheckInPending(false);
    setFocusAskTopicOpen(false);
    setFocusBeatieMsg({
      headline: "Love that flow — keep going, I'm right here!",
    });
  }, []);

  const handleFocusBeatieSubmit = useCallback(
    (e: FormEvent) => {
      e.preventDefault();
      const raw = focusTopicInput.trim();
      const fallbackTopic = studyTopic.trim() || 'your notes';
      const query = raw || fallbackTopic;
      const reply = generateBeatieReply(query, studyTopic);
      const breakdownLines = reply.explanation
        .split('\n')
        .map((line) => line.trim())
        .filter(Boolean)
        .slice(0, 3);
      const cleanLabel = query.replace(/@beatie\b/gi, '').trim() || fallbackTopic;

      setFocusBeatieMsg({
        headline: `Quick breakdown: ${cleanLabel}`,
        breakdownLines,
        example: reply.example,
        tip: reply.tip,
        memoryTrick: reply.memoryTrick,
        quiz: reply.quiz,
      });
      setFocusTopicInput('');
      setFocusCheckInPending(false);
      setFocusAskTopicOpen(false);
    },
    [focusTopicInput, studyTopic]
  );

  const handleSelectTimerMode = useCallback((mode: TimerMode) => {
    setTimerMode(mode);
    setTimerRunning(false);
    setTimerCompleted(false);
    focusMilestoneTriggeredRef.current.clear();
    setFocusCheckInPending(false);
    setFocusAskTopicOpen(false);
    setSecondsLeft(mode === 'focus' ? FOCUS_DURATION_SEC : BREAK_DURATION_SEC);
    setFocusBeatieMsg({
      headline:
        mode === 'focus'
          ? 'Ready whenever you are — hit Start or ask @Beatie + topic.'
          : '5-minute breather mode — stretch and rest your eyes.',
    });
  }, []);

  const handleResetTimer = useCallback(() => {
    setTimerRunning(false);
    setTimerCompleted(false);
    focusMilestoneTriggeredRef.current.clear();
    setFocusCheckInPending(false);
    setFocusAskTopicOpen(false);
    setSecondsLeft(timerMode === 'focus' ? FOCUS_DURATION_SEC : BREAK_DURATION_SEC);
    setFocusBeatieMsg({
      headline:
        timerMode === 'focus'
          ? 'Timer reset — hit Start when you are ready for 25 mins.'
          : 'Break reset — 5 calm minutes waiting.',
    });
  }, [timerMode]);

  const handleAddTask = useCallback(
    (e: FormEvent) => {
      e.preventDefault();
      const cleaned = taskInput.trim().slice(0, 140);
      if (!cleaned) return;
      setTasks((prev) => [
        ...prev,
        {
          id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          text: cleaned,
          done: false,
        },
      ]);
      setTaskInput('');
    },
    [taskInput]
  );

  const handleToggleTask = useCallback((taskId: string) => {
    setTasks((prev) =>
      prev.map((item) => (item.id === taskId ? { ...item, done: !item.done } : item))
    );
  }, []);

  const handleRemoveTask = useCallback((taskId: string) => {
    setTasks((prev) => prev.filter((item) => item.id !== taskId));
  }, []);

  const studyingStudents: DemoStudent[] = useMemo(
    () => [
      {
        id: 'student-self',
        name: selfName,
        initials: getInitials(selfName),
        avatarBg: 'bg-[#4E8E96]/25 border border-[#6BAEB6]/35 text-[#DCE9E8]',
        topic: studyTopic.trim() || 'Studying',
        listeningTitle: `${currentDisplayTitle} · ${activePlaylist.title}`,
        videoId: activeCustomVideo?.videoId || ytVideoId || undefined,
        playlistId: activePlaylist.playlistId,
        isSelf: true,
      },
      ...demoStudents,
    ],
    [
      activeCustomVideo?.videoId,
      activePlaylist.playlistId,
      activePlaylist.title,
      currentDisplayTitle,
      demoStudents,
      selfName,
      studyTopic,
      ytVideoId,
    ]
  );

  const yeetedPileSongs = useMemo(
    () =>
      pushedSongs
        .filter((song) => song.yeetCount >= YEET_THRESHOLD)
        .sort((a, b) => b.yeetCount - a.yeetCount),
    [pushedSongs]
  );

  const totalTimerSec = timerMode === 'focus' ? FOCUS_DURATION_SEC : BREAK_DURATION_SEC;
  const timerProgressPct = useMemo(
    () =>
      Math.min(100, Math.max(0, ((totalTimerSec - secondsLeft) / totalTimerSec) * 100)),
    [secondsLeft, totalTimerSec]
  );

  const completedCount = useMemo(
    () => tasks.filter((t) => t.done).length,
    [tasks]
  );

  const mentionableMembers = useMemo(
    () => [
      { id: 'member-beatie', name: 'Beatie', subtitle: 'Study Buddy', isBeatie: true },
      ...studyingStudents.map((s) => ({
        id: s.id,
        name: s.name,
        subtitle: s.topic,
        isBeatie: false,
      })),
    ],
    [studyingStudents]
  );

  const filteredMentionMembers = useMemo(() => {
    if (mentionQuery === null) return [];
    const q = mentionQuery.toLowerCase();
    return mentionableMembers.filter((m) => m.name.toLowerCase().includes(q));
  }, [mentionQuery, mentionableMembers]);

  const mentionNameSet = useMemo(
    () => new Set(mentionableMembers.map((m) => m.name.toLowerCase())),
    [mentionableMembers]
  );

  const renderMessageText = useCallback(
    (text: string) => {
      const parts = text.split(/(@[A-Za-z0-9_]+)/g);
      return parts.map((part, idx) => {
        if (!part.startsWith('@')) return part;
        const rawName = part.slice(1).toLowerCase();
        if (rawName === 'beatie') {
          return (
            <span
              key={`m-${idx}`}
              className="inline-block px-1.5 py-0.5 mx-0.5 rounded-md bg-[#4E8E96]/35 text-[#D8F0EE] font-medium"
            >
              {part}
            </span>
          );
        }
        if (mentionNameSet.has(rawName)) {
          return (
            <span
              key={`m-${idx}`}
              className="inline-block px-1.5 py-0.5 mx-0.5 rounded-md bg-[#2B4660]/70 text-[#CDE3F2] font-medium"
            >
              {part}
            </span>
          );
        }
        return part;
      });
    },
    [mentionNameSet]
  );

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="ANIBEATS Study Mode"
      className="fixed inset-0 z-50 bg-[#0B121A] text-[#EAE5DB] flex flex-col justify-between overflow-y-auto lg:overflow-hidden no-scrollbar"
    >
      {/* 3D Animated Rainy Night Window Background (stays behind everything) */}
      <RainyWindowScene />

      {/* Subtle Cool Window Mist Vignette over 3D Scene (no brown, no orange, rain behind everything) */}
      <div
        aria-hidden="true"
        className="fixed inset-0 z-[1] pointer-events-none"
        style={{
          background:
            'radial-gradient(ellipse at 50% 35%, rgba(28, 45, 62, 0.14) 0%, rgba(10, 17, 25, 0.42) 100%)',
        }}
      />

      {/* Foreground Frosted Study Room */}
      <div className="relative z-10 flex flex-col justify-between min-h-full lg:h-full">
        {/* Top Bar: LIVE status with green dot + Room Tabs + Exit */}
        <header className="w-full border-b border-[#8BA6BE]/[0.12] bg-[#0E1621]/72 backdrop-blur-md px-5 sm:px-6 py-3 min-h-[60px] flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div className="flex flex-wrap items-center gap-3.5 min-w-0">
            <span className="text-[13px] font-medium tracking-tight text-[#EAE5DB] whitespace-nowrap shrink-0">
              ANIBEATS · Study Mode
            </span>

            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#15202E]/75 border border-[#8BA6BE]/[0.14] text-[11px] text-[#B8C5D0] whitespace-nowrap shrink-0">
              <span
                aria-hidden="true"
                className="w-1.5 h-1.5 rounded-full bg-emerald-400/80 shrink-0"
              />
              <span className="font-data font-medium text-emerald-300/85">LIVE</span>
              <span aria-hidden="true" className="text-[#697989]">
                -
              </span>
              <span className="tabular-nums">
                {studyingStudents.length} people studying now
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <div
              role="tablist"
              aria-label="Study Mode view"
              className="inline-flex items-center p-1 rounded-full bg-[#141F2C]/75 border border-[#8BA6BE]/[0.14]"
            >
              <button
                type="button"
                role="tab"
                aria-selected={roomTab === 'together'}
                onClick={() => setRoomTab('together')}
                className={`px-3.5 py-1.5 rounded-full text-[11px] font-medium whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                  roomTab === 'together'
                    ? 'bg-[#4E8E96]/25 text-[#EAE5DB]'
                    : 'text-[#96A6B4] hover:text-[#D9D4C9]'
                }`}
              >
                Study Together
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={roomTab === 'focus'}
                onClick={() => setRoomTab('focus')}
                className={`px-3.5 py-1.5 rounded-full text-[11px] font-medium whitespace-nowrap shrink-0 cursor-pointer transition-colors tabular-nums ${
                  roomTab === 'focus'
                    ? 'bg-[#4E8E96]/25 text-[#EAE5DB]'
                    : 'text-[#96A6B4] hover:text-[#D9D4C9]'
                }`}
              >
                {timerRunning
                  ? `Focus Timer · ${formatTimerClock(secondsLeft)}`
                  : 'Focus Timer & Checklist'}
              </button>
            </div>

            <button
              type="button"
              onClick={onExit}
              className="inline-flex items-center gap-2 min-h-[36px] px-4 py-1.5 rounded-full bg-[#141F2C]/75 hover:bg-[#1C2A3B]/85 border border-[#8BA6BE]/[0.16] text-[11px] font-medium text-[#C5D0DA] hover:text-[#EAE5DB] whitespace-nowrap shrink-0 cursor-pointer transition-colors"
            >
              <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Exit Study Mode</span>
            </button>
          </div>
        </header>

        {/* Main 3-Column Workspace (Full width, balanced, zero wasted empty space) */}
        <main className="flex-1 min-h-0 px-4 sm:px-6 py-4 flex flex-col">
          <div className="w-full flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
            {/* LEFT COLUMN (Fixed Full-Height Private DMs Sidebar in Study Together) */}
            {roomTab === 'together' && (
              <div className="lg:col-span-3 lg:h-full lg:min-h-0">
                <StudyPrivateDmSidebarList
                  beatieThread={beatieDmThread}
                  threads={dmThreads}
                  activePeerId={activeDmPeerId}
                  onOpenDm={handleSelectDmFromList}
                  onUnignoreDm={handleUnignoreDmUser}
                />
              </div>
            )}

            {/* MIDDLE COLUMN (Persistent YouTube Player across tabs + Study Together Feed / Activity / Desk Peek / Catalog / Yeeted) */}
            <div
              className={
                roomTab === 'together'
                  ? 'lg:col-span-5 lg:h-full lg:min-h-0 lg:overflow-y-auto no-scrollbar space-y-4 pr-0.5'
                  : 'lg:col-span-4 lg:h-full lg:min-h-0 lg:overflow-y-auto no-scrollbar space-y-4 pr-0.5'
              }
            >
              <section className="rounded-3xl bg-[#111A25]/62 backdrop-blur-md border border-[#8BA6BE]/[0.12] p-4 sm:p-5 space-y-3.5">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <h2 className="text-[13px] font-medium text-[#EAE5DB]">
                      Best Study Playlists
                    </h2>
                    <p className="text-[11px] text-[#95A5B4] mt-0.5">
                      Quiet YouTube embed playlists for studying
                    </p>
                  </div>
                </div>

                {/* 3 Preset Playlists */}
                <div
                  className={
                    roomTab === 'together'
                      ? 'grid grid-cols-1 sm:grid-cols-3 gap-2'
                      : 'space-y-2.5'
                  }
                >
                  {PRESET_YOUTUBE_PLAYLISTS.map((preset) => {
                    const isActive =
                      !activeCustomVideo && activePlaylist.playlistId === preset.playlistId;
                    return (
                      <div
                        key={preset.id}
                        className={`rounded-2xl border p-2.5 flex items-center justify-between gap-2 transition-colors ${
                          isActive
                            ? 'bg-[#4E8E96]/[0.14] border-[#6BAEB6]/30'
                            : 'bg-[#0D151F]/58 border-[#8BA6BE]/[0.09] hover:bg-[#15202E]/65'
                        }`}
                      >
                        <div className="flex items-center gap-2 min-w-0 flex-1">
                          <div className="w-9 h-9 rounded-xl overflow-hidden bg-[#182330] border border-[#8BA6BE]/[0.1] shrink-0">
                            <img
                              src={preset.coverUrl}
                              alt={`${preset.title} cover`}
                              referrerPolicy="no-referrer"
                              className="w-full h-full object-cover opacity-90"
                            />
                          </div>
                          <div className="min-w-0">
                            <h3 className="text-[11.5px] font-medium text-[#EAE5DB] truncate">
                              {preset.title}
                            </h3>
                            <p className="text-[10.5px] text-[#95A5B4] truncate">
                              {preset.subtitle}
                            </p>
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() => loadPlaylistInPlayer(preset)}
                          className={`inline-flex items-center gap-1 min-h-[28px] px-2.5 py-1 rounded-full text-[10.5px] font-medium whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                            isActive
                              ? 'bg-[#4E8E96]/28 border border-[#6BAEB6]/35 text-[#EAE5DB]'
                              : 'bg-[#192534]/80 hover:bg-[#223246]/90 border border-[#8BA6BE]/[0.14] text-[#C8D3DC]'
                          }`}
                        >
                          <Play className="w-3 h-3 fill-current" aria-hidden="true" />
                          <span>{isActive ? 'Playing' : 'Play'}</span>
                        </button>
                      </div>
                    );
                  })}
                </div>

                {/* Official Study Mode Player (YouTube IFrame + Spotify Embed + MP3/ANIBEATS Audio) */}
                <div className="space-y-2.5 pt-0.5">
                  <audio
                    ref={studyAudioRef}
                    preload="metadata"
                    onPlay={() => setAudioPlaying(true)}
                    onPause={() => setAudioPlaying(false)}
                    onEnded={() => setAudioPlaying(false)}
                    className="sr-only"
                  />

                  {activeExternalMedia?.kind === 'spotify' &&
                    activeExternalMedia.item.spotifyEmbedUrl && (
                      <div className="relative w-full rounded-2xl overflow-hidden bg-[#0D151F]/70 border border-[#8BA6BE]/[0.14]">
                        <iframe
                          key={activeExternalMedia.item.id}
                          title={`Spotify Study Player: ${activeExternalMedia.item.title}`}
                          src={activeExternalMedia.item.spotifyEmbedUrl}
                          width="100%"
                          height="152"
                          allow="autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture"
                          loading="lazy"
                          className="w-full border-0 block"
                        />
                      </div>
                    )}

                  {activeExternalMedia?.kind === 'audio' && (
                    <div className="rounded-2xl bg-[#0D151F]/70 border border-[#6BAEB6]/28 px-4 py-3 flex items-center justify-between gap-3">
                      <div className="min-w-0 flex-1">
                        <p className="text-[10.5px] text-[#8AC1C7]">
                          {activeExternalMedia.item.source} · Study Player
                        </p>
                        <p className="text-xs font-medium text-[#EAE5DB] truncate mt-0.5">
                          {activeExternalMedia.item.title}
                        </p>
                        <p className="text-[11px] text-[#95A5B4] truncate">
                          {activeExternalMedia.item.artist}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={handleTogglePlay}
                        aria-label={audioPlaying ? 'Pause audio track' : 'Play audio track'}
                        className="w-9 h-9 rounded-full bg-[#4E8E96]/30 hover:bg-[#4E8E96]/42 border border-[#6BAEB6]/35 text-[#EAE5DB] inline-flex items-center justify-center shrink-0 cursor-pointer"
                      >
                        {audioPlaying ? (
                          <Pause className="w-4 h-4 fill-current" aria-hidden="true" />
                        ) : (
                          <Play className="w-4 h-4 fill-current translate-x-[0.5px]" aria-hidden="true" />
                        )}
                      </button>
                    </div>
                  )}

                  <div
                    className={
                      activeExternalMedia
                        ? 'hidden'
                        : ytTrackUnavailable
                          ? 'relative w-full rounded-2xl bg-[#0D151F]/62 border border-[#8BA6BE]/[0.12] px-4 py-3 flex items-center justify-between gap-3 overflow-hidden'
                          : 'relative w-full aspect-video rounded-2xl overflow-hidden bg-[#0D151F]/62 border border-[#8BA6BE]/[0.12]'
                    }
                  >
                    {ytApiFallback ? (
                      <iframe
                        key={activeCustomVideo?.videoId || activePlaylist.playlistId}
                        title={`YouTube Study Player: ${currentDisplayTitle}`}
                        src={
                          activeCustomVideo?.videoId
                            ? `https://www.youtube.com/embed/${encodeURIComponent(
                                activeCustomVideo.videoId
                              )}?autoplay=${isAuthenticated ? 1 : 0}&rel=0&playsinline=1`
                            : `https://www.youtube.com/embed/videoseries?list=${encodeURIComponent(
                                activePlaylist.playlistId
                              )}&autoplay=${isAuthenticated ? 1 : 0}&loop=1&rel=0&playsinline=1`
                        }
                        allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                        allowFullScreen
                        className={
                          ytTrackUnavailable
                            ? 'absolute inset-0 w-full h-full opacity-0 pointer-events-none border-0'
                            : 'w-full h-full border-0 block opacity-90'
                        }
                      />
                    ) : (
                      <div
                        ref={ytHostRef}
                        className={
                          ytTrackUnavailable
                            ? 'absolute inset-0 w-full h-full opacity-0 pointer-events-none'
                            : 'w-full h-full opacity-90'
                        }
                      />
                    )}

                    {ytTrackUnavailable && (
                      <>
                        <span className="text-[11px] text-[#A2B1BE] truncate">
                          {currentDisplayTitle}
                        </span>
                        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#192534]/80 border border-[#8BA6BE]/[0.16] text-[11px] text-[#EAE5DB] whitespace-nowrap shrink-0">
                          <span
                            aria-hidden="true"
                            className="w-1.5 h-1.5 rounded-full bg-emerald-400/80"
                          />
                          <span>Audio playing</span>
                        </span>
                      </>
                    )}
                  </div>

                  {/* Current Song + PUSH Button */}
                  <div className="flex items-center justify-between gap-2.5 rounded-2xl bg-[#0D151F]/58 border border-[#8BA6BE]/[0.09] px-3.5 py-2.5">
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-medium text-[#EAE5DB] truncate">
                        {currentDisplayTitle}
                      </p>
                      <p className="text-[11px] text-[#95A5B4] truncate mt-0.5">
                        {activeExternalMedia
                          ? `${activeExternalMedia.item.artist} · ${activeExternalMedia.item.source}`
                          : `${activePlaylist.title} · YouTube`}
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={handlePushCurrentSong}
                      className="inline-flex items-center gap-1 min-h-[30px] px-3 py-1 rounded-full bg-[#4E8E96]/25 hover:bg-[#4E8E96]/36 border border-[#6BAEB6]/30 text-[#EAE5DB] text-[11px] font-medium whitespace-nowrap shrink-0 cursor-pointer transition-colors"
                    >
                      <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>PUSH</span>
                    </button>
                  </div>

                  {justPushedNotice && (
                    <p className="text-[11px] text-emerald-300/85 px-1">{justPushedNotice}</p>
                  )}
                </div>

                {/* Paste Your Own YouTube Playlist Link */}
                <form onSubmit={handleLoadCustomPlaylist} className="space-y-2 pt-0.5">
                  <div className="flex items-center gap-2">
                    <div className="relative flex-1 min-w-0">
                      <Link2
                        aria-hidden="true"
                        className="w-3.5 h-3.5 text-[#7F90A0] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                      />
                      <input
                        type="text"
                        value={playlistUrlInput}
                        onChange={(e) => {
                          setPlaylistUrlInput(e.target.value);
                          if (playlistUrlError) setPlaylistUrlError(null);
                        }}
                        placeholder="Paste YouTube playlist link"
                        aria-label="Paste your own YouTube playlist link"
                        className="w-full h-9 pl-8 pr-3 rounded-full bg-[#0D151F]/65 border border-[#8BA6BE]/[0.14] focus:border-[#6BAEB6]/45 text-xs text-[#EAE5DB] placeholder:text-[#738392] focus:outline-none transition-colors"
                      />
                    </div>
                    <button
                      type="submit"
                      className="min-h-[36px] px-3.5 py-1.5 rounded-full bg-[#192534]/80 hover:bg-[#223246]/90 border border-[#8BA6BE]/[0.14] text-[11px] font-medium text-[#D6D1C6] whitespace-nowrap shrink-0 cursor-pointer transition-colors"
                    >
                      Load
                    </button>
                  </div>
                  {playlistUrlError && (
                    <p className="text-[11px] text-rose-300/85 px-1">{playlistUrlError}</p>
                  )}
                </form>
              </section>

              {/* MIDDLE COLUMN (Study Together Feed + Activity + Desk Peek + Catalog + Yeeted) */}
              {roomTab === 'together' && (
                <div className="space-y-4">
                  {/* Now Studying List */}
                  <section
                    aria-labelledby="now-studying-heading"
                    className="rounded-3xl bg-[#111A25]/62 backdrop-blur-md border border-[#8BA6BE]/[0.12] p-5 space-y-3.5"
                  >
                        <div className="flex items-center justify-between gap-3">
                          <div className="flex items-center gap-2">
                            <span
                              aria-hidden="true"
                              className="w-1.5 h-1.5 rounded-full bg-emerald-400/80 shrink-0"
                            />
                            <h2
                              id="now-studying-heading"
                              className="text-[13px] font-medium text-[#EAE5DB]"
                            >
                              Now Studying
                            </h2>
                          </div>
                          <span className="text-[11px] text-[#95A5B4] tabular-nums">
                            {studyingStudents.length} studying
                          </span>
                        </div>

                        <ul className="space-y-2 max-h-[225px] overflow-y-auto no-scrollbar">
                          {studyingStudents.map((student) => (
                            <li
                              key={student.id}
                              className="flex items-center justify-between gap-3 rounded-2xl bg-[#0D151F]/58 border border-[#8BA6BE]/[0.09] px-3.5 py-2.5"
                            >
                              {student.isSelf ? (
                                <div className="flex items-center gap-3 min-w-0 flex-1">
                                  <div className="relative shrink-0">
                                    <span
                                      className={`w-8 h-8 rounded-full inline-flex items-center justify-center text-[11px] font-medium ${student.avatarBg}`}
                                    >
                                      {student.initials}
                                    </span>
                                    <span
                                      aria-hidden="true"
                                      className="w-2 h-2 rounded-full bg-emerald-400/85 border border-[#0D151F] absolute -bottom-0.5 -right-0.5"
                                    />
                                  </div>

                                  <div className="min-w-0 flex-1">
                                    <p className="text-xs font-medium text-[#EAE5DB] truncate">
                                      {student.name}
                                      <span className="text-[#8CA0B2] font-normal"> (You)</span>
                                      <span className="text-[#7E9EB0] font-normal">
                                        {' '}
                                        · Studying {student.topic}
                                      </span>
                                    </p>
                                    <p className="text-[11px] text-[#95A5B4] truncate mt-0.5">
                                      {student.listeningTitle}
                                    </p>
                                  </div>
                                </div>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => handleOpenPrivateDm(student)}
                                  title={`Open Private DM with ${student.name}`}
                                  aria-label={`Open Private DM with ${student.name}`}
                                  className="flex items-center gap-3 min-w-0 flex-1 text-left cursor-pointer group"
                                >
                                  <div className="relative shrink-0">
                                    <span
                                      className={`w-8 h-8 rounded-full inline-flex items-center justify-center text-[11px] font-medium ${student.avatarBg}`}
                                    >
                                      {student.initials}
                                    </span>
                                    <span
                                      aria-hidden="true"
                                      className="w-2 h-2 rounded-full bg-emerald-400/85 border border-[#0D151F] absolute -bottom-0.5 -right-0.5"
                                    />
                                  </div>

                                  <div className="min-w-0 flex-1">
                                    <p className="text-xs font-medium text-[#EAE5DB] group-hover:text-[#9BD2D8] truncate transition-colors">
                                      {student.name}
                                      <span className="text-[#7E9EB0] font-normal">
                                        {' '}
                                        · Studying {student.topic}
                                      </span>
                                    </p>
                                    <p className="text-[11px] text-[#95A5B4] truncate mt-0.5">
                                      {student.listeningTitle}
                                    </p>
                                  </div>
                                </button>
                              )}

                              {!student.isSelf && (student.videoId || student.playlistId) && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    playSongInYouTubePlayer({
                                      title: student.listeningTitle,
                                      videoId: student.videoId,
                                      playlistId: student.playlistId,
                                    })
                                  }
                                  className="min-h-[28px] px-3 py-1 rounded-full bg-[#192534]/80 hover:bg-[#223246]/90 border border-[#8BA6BE]/[0.14] text-[11px] font-medium text-[#C8D3DC] whitespace-nowrap shrink-0 cursor-pointer transition-colors"
                                >
                                  Listen
                                </button>
                              )}
                            </li>
                          ))}
                        </ul>
                      </section>

                      {/* Study Together Pushed Songs Feed */}
                      <section
                        aria-labelledby="study-feed-heading"
                        className="rounded-3xl bg-[#111A25]/66 border border-[#8BA6BE]/[0.12] p-5 space-y-3.5"
                      >
                        <div className="flex items-center justify-between gap-3">
                          <div>
                            <h2
                              id="study-feed-heading"
                              className="text-[13px] font-medium text-[#EAE5DB]"
                            >
                              Study Together Feed
                            </h2>
                            <p className="text-[11px] text-[#95A5B4] mt-0.5">
                              VIBE to accept and listen, or YEET funny mismatches
                            </p>
                          </div>
                          <span className="text-[11px] text-[#95A5B4] tabular-nums">
                            {pushedSongs.length} songs
                          </span>
                        </div>

                        <div className="space-y-2.5 max-h-[320px] overflow-y-auto no-scrollbar">
                          {pushedSongs.map((song) => (
                            <article
                              key={song.id}
                              className="rounded-2xl bg-[#0D151F]/58 border border-[#8BA6BE]/[0.09] p-3.5 space-y-2.5"
                            >
                              <div className="flex items-start justify-between gap-3">
                                <div className="min-w-0 flex-1">
                                  <h3 className="text-xs font-medium text-[#EAE5DB] truncate">
                                    {song.title}
                                  </h3>
                                  <p className="text-[11px] text-[#95A5B4] truncate mt-0.5">
                                    {song.pushedBy} · {song.timeLabel} · {song.subtitle}
                                  </p>
                                </div>

                                <div className="flex items-center gap-1.5 shrink-0">
                                  <button
                                    type="button"
                                    onClick={() => handleVibeSong(song)}
                                    className="inline-flex items-center gap-1 min-h-[28px] px-3 py-1 rounded-full bg-[#4E8E96]/22 hover:bg-[#4E8E96]/34 border border-[#6BAEB6]/28 text-[#EAE5DB] text-[11px] font-medium whitespace-nowrap cursor-pointer transition-colors"
                                  >
                                    <ThumbsUp className="w-3 h-3" aria-hidden="true" />
                                    <span>VIBE</span>
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleYeetSong(song)}
                                    className="inline-flex items-center gap-1 min-h-[28px] px-3 py-1 rounded-full bg-[#192534]/75 hover:bg-[#223246]/90 border border-[#8BA6BE]/[0.14] text-[#A9B7C4] hover:text-[#EAE5DB] text-[11px] font-medium whitespace-nowrap cursor-pointer transition-colors"
                                  >
                                    <Flame className="w-3 h-3 text-[#8295A6]" aria-hidden="true" />
                                    <span>YEET</span>
                                  </button>
                                </div>
                              </div>

                              <p className="font-data text-[10.5px] text-[#7D8F9E] tabular-nums">
                                {song.listeningNow} listening now - {song.vibeCount} vibed -{' '}
                                {song.yeetCount} yeeted
                              </p>
                            </article>
                          ))}
                        </div>
                      </section>

                      {/* Quiet Activity Feed */}
                      <section
                        aria-labelledby="study-activity-heading"
                        className="rounded-3xl bg-[#111A25]/66 border border-[#8BA6BE]/[0.12] p-5 space-y-3"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <h2
                            id="study-activity-heading"
                            className="text-[13px] font-medium text-[#EAE5DB]"
                          >
                            Activity Feed
                          </h2>
                          <div className="inline-flex items-center gap-1.5 text-[11px] text-emerald-300/80">
                            <span
                              aria-hidden="true"
                              className="w-1.5 h-1.5 rounded-full bg-emerald-400/80"
                            />
                            <span>Live</span>
                          </div>
                        </div>

                        <ul className="space-y-2 max-h-[180px] overflow-y-auto no-scrollbar">
                          {activityFeed.map((item) => (
                            <li
                              key={item.id}
                              className="rounded-2xl bg-[#0D151F]/58 border border-[#8BA6BE]/[0.08] px-3.5 py-2.5 flex items-start justify-between gap-3"
                            >
                              <p className="text-[11.5px] text-[#D8D3C8] leading-relaxed">
                                {item.text}
                              </p>
                              <span className="text-[10.5px] text-[#798A99] whitespace-nowrap shrink-0">
                                {item.timeLabel}
                              </span>
                            </li>
                          ))}
                        </ul>
                      </section>

                  {/* STUDY DESK PEEK (Photo/Screenshot Only — No Live Screen Sharing) */}
                  <StudyDeskPeekSection
                    selfName={selfName}
                    defaultTopic={studyTopic}
                  />

                  {/* STUDY BEATS CATALOG (Grouped Cards + Top Study Beats + 4 Add Music Flows) */}
                  <StudyBeatsCatalogSection
                    items={catalogItems}
                    activeCatalogItemId={activeCatalogItemId}
                    isPlayerPlaying={isPlayerCurrentlyPlaying}
                    anibeatsTracks={anibeatsTracks}
                    currentAnibeatsTrack={currentAnibeatsTrack}
                    selfName={selfName}
                    onPlayItem={handlePlayCatalogItem}
                    onVibeItem={handleVibeCatalogItem}
                    onYeetItem={handleYeetCatalogItem}
                    onAddItem={handleAddCatalogItem}
                  />

                  {/* BOTTOM SECTION: YEETED - Songs That Got Yeeted (Never Deleted) */}
                  <section
                    aria-labelledby="yeeted-pile-heading"
                    className="rounded-3xl bg-[#111A25]/62 backdrop-blur-md border border-[#8BA6BE]/[0.12] p-5 space-y-3.5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <h2
                          id="yeeted-pile-heading"
                          className="text-[13px] font-medium text-[#EAE5DB]"
                        >
                          YEETED - Songs That Got Yeeted
                        </h2>
                        <p className="text-[11px] text-[#95A5B4] mt-0.5">
                          High-yeet songs stay here forever with their full VIBE and YEET counts.
                        </p>
                      </div>
                      <span className="text-[11px] text-[#95A5B4] tabular-nums">
                        {yeetedPileSongs.length} in pile
                      </span>
                    </div>

                    {yeetedPileSongs.length === 0 ? (
                      <p className="text-xs text-[#798A99] py-3">
                        No songs have reached the Yeeted Pile yet.
                      </p>
                    ) : (
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                        {yeetedPileSongs.map((song) => (
                          <article
                            key={song.id}
                            className="rounded-2xl bg-[#0D151F]/58 border border-[#8BA6BE]/[0.09] p-3.5 flex flex-col justify-between gap-2.5"
                          >
                            <div className="flex items-start justify-between gap-3">
                              <div className="min-w-0 flex-1">
                                <h3 className="text-xs font-medium text-[#EAE5DB] truncate">
                                  {song.title}
                                </h3>
                                <p className="text-[11px] text-[#95A5B4] truncate mt-0.5">
                                  Pushed by {song.pushedBy} · {song.timeLabel}
                                </p>
                              </div>

                              <div className="flex items-center gap-1.5 shrink-0">
                                <button
                                  type="button"
                                  onClick={() => handleVibeSong(song)}
                                  className="min-h-[28px] px-3 py-1 rounded-full bg-[#4E8E96]/22 hover:bg-[#4E8E96]/34 border border-[#6BAEB6]/28 text-[11px] font-medium text-[#EAE5DB] whitespace-nowrap cursor-pointer transition-colors"
                                >
                                  VIBE
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleYeetSong(song)}
                                  className="min-h-[28px] px-3 py-1 rounded-full bg-[#192534]/75 hover:bg-[#223246]/90 border border-[#8BA6BE]/[0.14] text-[11px] font-medium text-[#A9B7C4] hover:text-[#EAE5DB] whitespace-nowrap cursor-pointer transition-colors"
                                >
                                  YEET
                                </button>
                              </div>
                            </div>

                            <p className="font-data text-[10.5px] text-[#7D8F9E] tabular-nums">
                              {song.listeningNow} listening now - {song.vibeCount} vibed -{' '}
                              {song.yeetCount} yeeted
                            </p>
                          </article>
                        ))}
                      </div>
                    )}
                  </section>
                </div>
              )}
            </div>

            {/* RIGHT COLUMN: Group Chat + Beatie (Full Height in Study Together) OR Focus Timer & Checklist */}
            {roomTab === 'together' ? (
              <div className="lg:col-span-4 lg:h-full lg:min-h-0 flex flex-col">
                <section
                  aria-labelledby="study-chat-heading"
                  className="h-full min-h-[540px] lg:min-h-0 rounded-3xl bg-[#111A25]/62 backdrop-blur-md border border-[#8BA6BE]/[0.12] p-5 flex flex-col justify-between gap-4"
                >
                        {/* Top of Chat: Studying: [topic] + editable topic box + Online strip */}
                        <div className="space-y-3 shrink-0">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <h2
                              id="study-chat-heading"
                              className="text-[13px] font-medium text-[#EAE5DB]"
                            >
                              Studying:{' '}
                              <span className="text-[#8AC1C7]">
                                {studyTopic.trim() || 'General'}
                              </span>
                            </h2>

                            <label className="flex items-center gap-1.5">
                              <span className="sr-only">Your study topic</span>
                              <input
                                type="text"
                                value={studyTopic}
                                onChange={(e) => setStudyTopic(e.target.value.slice(0, 48))}
                                placeholder="Topic (e.g. Calculus)"
                                aria-label="What topic are you studying?"
                                className="w-36 sm:w-40 h-7 px-3 rounded-full bg-[#0D151F]/70 border border-[#8BA6BE]/[0.16] focus:border-[#6BAEB6]/45 text-[11px] text-[#EAE5DB] placeholder:text-[#738392] focus:outline-none transition-colors"
                              />
                            </label>
                          </div>

                          {/* Online now with green dots, Beatie always online, and studying topics */}
                          <div className="rounded-2xl bg-[#0D151F]/55 border border-[#8BA6BE]/[0.09] px-3 py-2.5">
                            <div className="flex items-center justify-between gap-2 mb-2">
                              <span className="text-[10.5px] font-medium text-[#95A5B4]">
                                Online now
                              </span>
                              <span className="text-[10.5px] text-[#7D8F9E] tabular-nums">
                                {studyingStudents.length} active + Beatie
                              </span>
                            </div>
                            <div className="flex flex-wrap gap-1.5 max-h-[84px] overflow-y-auto no-scrollbar">
                              <button
                                type="button"
                                onClick={() => handleSelectMention('Beatie')}
                                title="Tag @Beatie for help"
                                className="inline-flex items-center gap-1.5 pl-1.5 pr-2.5 py-1 rounded-full text-[10.5px] border bg-[#1B333C]/80 hover:bg-[#23414C]/90 border-[#6BB4BA]/35 text-[#EAE5DB] cursor-pointer transition-colors"
                              >
                                <span className="relative inline-flex shrink-0">
                                  <BeatieBeeAvatar sizeClass="w-4 h-4" />
                                  <span
                                    aria-hidden="true"
                                    className="w-1.5 h-1.5 rounded-full bg-emerald-400 border border-[#1B333C] absolute -bottom-0.5 -right-0.5"
                                  />
                                </span>
                                <span className="font-medium text-[#EAE5DB]">Beatie</span>
                                <span className="text-[#95CCD0]">· Study Buddy</span>
                              </button>

                              {studyingStudents.map((student) =>
                                student.isSelf ? (
                                  <span
                                    key={`online-${student.id}`}
                                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10.5px] border bg-[#4E8E96]/18 border-[#6BAEB6]/28 text-[#EAE5DB]"
                                  >
                                    <span
                                      aria-hidden="true"
                                      className="w-1.5 h-1.5 rounded-full bg-emerald-400/85 shrink-0"
                                    />
                                    <span className="font-medium text-[#EAE5DB]">
                                      {student.name}
                                    </span>
                                    <span className="text-[#8CA0B2]">· {student.topic}</span>
                                  </span>
                                ) : (
                                  <button
                                    key={`online-${student.id}`}
                                    type="button"
                                    onClick={() => handleOpenPrivateDm(student)}
                                    title={`Open Private DM with ${student.name}`}
                                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10.5px] border bg-[#162230]/75 hover:bg-[#1E2F42] border-[#8BA6BE]/[0.1] text-[#C8D3DC] cursor-pointer transition-colors"
                                  >
                                    <span
                                      aria-hidden="true"
                                      className="w-1.5 h-1.5 rounded-full bg-emerald-400/85 shrink-0"
                                    />
                                    <span className="font-medium text-[#EAE5DB]">
                                      {student.name}
                                    </span>
                                    <span className="text-[#8CA0B2]">· {student.topic}</span>
                                  </button>
                                )
                              )}
                            </div>
                          </div>
                        </div>

                        {/* Chat Messages Feed */}
                        <ul
                          ref={chatScrollRef}
                          className="flex-1 space-y-2.5 overflow-y-auto no-scrollbar pr-0.5 min-h-[240px]"
                        >
                          {chatMessages.map((msg) => (
                            <li
                              key={msg.id}
                              className={`rounded-2xl px-3.5 py-2.5 border space-y-1.5 ${
                                msg.isBeatie
                                  ? 'bg-[#1B333C]/82 border-[#6BB4BA]/34'
                                  : msg.isSongPush
                                    ? 'bg-[#4E8E96]/16 border-[#6BAEB6]/28'
                                    : msg.isSelf
                                      ? 'bg-[#192838]/75 border-[#8BA6BE]/[0.16]'
                                      : 'bg-[#0D151F]/60 border-[#8BA6BE]/[0.09]'
                              }`}
                            >
                              <div className="flex items-center justify-between gap-2">
                                <div className="flex items-center gap-1.5 min-w-0">
                                  {msg.isBeatie && (
                                    <span className="relative inline-flex shrink-0">
                                      <BeatieBeeAvatar sizeClass="w-5 h-5" />
                                      <span
                                        aria-hidden="true"
                                        className="w-1.5 h-1.5 rounded-full bg-emerald-400 border border-[#1B333C] absolute -bottom-0.5 -right-0.5"
                                      />
                                    </span>
                                  )}
                                  {!msg.isSelf && !msg.isBeatie ? (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        handleOpenPrivateDm({
                                          name: msg.sender,
                                          topic: msg.topic,
                                        })
                                      }
                                      title={`Message ${msg.sender} privately`}
                                      className="text-[11px] font-medium text-[#EAE5DB] hover:text-[#9BD2D8] truncate cursor-pointer transition-colors"
                                    >
                                      {msg.sender}
                                    </button>
                                  ) : (
                                    <span className="text-[11px] font-medium text-[#EAE5DB] truncate">
                                      {msg.sender}
                                    </span>
                                  )}
                                {msg.topic && (
                                  <span
                                    className={`text-[10.5px] truncate ${
                                      msg.isBeatie ? 'text-[#9AD1D5]' : 'text-[#83B4BA]'
                                    }`}
                                  >
                                    · {msg.topic}
                                  </span>
                                )}
                              </div>
                              <span className="text-[10px] text-[#788999] whitespace-nowrap shrink-0">
                                {msg.timeLabel}
                              </span>
                            </div>
                            <p className="text-xs text-[#EAE5DB] leading-relaxed break-words whitespace-pre-line">
                              {renderMessageText(msg.message)}
                            </p>
                            {msg.example && (
                              <p className="text-[11px] text-[#CBE6E8] leading-relaxed">
                                {msg.example}
                              </p>
                            )}
                            {msg.tip && (
                              <p className="text-[11px] text-[#B7DCDE] leading-relaxed">
                                {msg.tip}
                              </p>
                            )}
                            {msg.memoryTrick && (
                              <p className="text-[11px] text-[#E6D7AA] leading-relaxed">
                                {msg.memoryTrick}
                              </p>
                            )}
                            {msg.quiz && (
                              <p className="text-[11px] text-[#D7ECEE] font-medium pt-0.5 leading-relaxed">
                                {msg.quiz}
                              </p>
                            )}
                            {msg.catalogItemId && (
                              <button
                                type="button"
                                onClick={() => {
                                  const target = catalogItems.find(
                                    (c) => c.id === msg.catalogItemId
                                  );
                                  if (target) handlePlayCatalogItem(target);
                                }}
                                className="inline-flex items-center gap-1.5 pt-0.5 text-[11px] font-medium text-[#9BD2D8] hover:text-[#EAE5DB] underline underline-offset-2 cursor-pointer transition-colors"
                              >
                                <Play className="w-3 h-3 fill-current" aria-hidden="true" />
                                <span>
                                  Play {msg.catalogItemTitle || 'this study beat'}
                                </span>
                              </button>
                            )}
                          </li>
                        ))}
                      </ul>

                      {/* Bottom Composer + @Mention Popup + Emoji Picker + 3 Quick Buttons */}
                      <div className="relative space-y-2.5 pt-1 shrink-0">
                        {/* @ Mention Autocomplete Popup */}
                        {filteredMentionMembers.length > 0 && (
                          <div
                            role="listbox"
                            aria-label="Tag someone in Study Together Chat"
                            className="absolute bottom-full left-0 right-0 mb-2 rounded-2xl bg-[#101C29]/95 border border-[#8BA6BE]/22 p-1.5 shadow-xl z-20 max-h-[190px] overflow-y-auto no-scrollbar"
                          >
                            {filteredMentionMembers.map((member) => (
                              <button
                                key={member.id}
                                type="button"
                                role="option"
                                aria-selected={false}
                                onClick={() => handleSelectMention(member.name)}
                                className="w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-xl hover:bg-[#1C2F40]/85 text-left cursor-pointer transition-colors"
                              >
                                <span className="flex items-center gap-2 min-w-0">
                                  {member.isBeatie ? (
                                    <BeatieBeeAvatar sizeClass="w-5 h-5" />
                                  ) : (
                                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-400/85 shrink-0" />
                                  )}
                                  <span className="text-xs font-medium text-[#EAE5DB] truncate">
                                    @{member.name}
                                  </span>
                                </span>
                                <span className="text-[10.5px] text-[#8DA4B5] truncate">
                                  {member.subtitle}
                                </span>
                              </button>
                            ))}
                          </div>
                        )}

                        {/* Small Emoji Picker Popup */}
                        {showEmojiPicker && (
                          <div
                            role="dialog"
                            aria-label="Study chat emoji picker"
                            className="absolute bottom-full right-0 mb-2 w-60 rounded-2xl bg-[#101C29]/95 border border-[#8BA6BE]/22 p-2.5 shadow-xl z-20"
                          >
                            <div className="grid grid-cols-8 gap-1">
                              {STUDY_CHAT_EMOJIS.map((emoji) => (
                                <button
                                  key={emoji}
                                  type="button"
                                  onClick={() => handleInsertEmoji(emoji)}
                                  aria-label={`Insert ${emoji}`}
                                  className="w-6 h-6 rounded-lg hover:bg-[#1E3144] inline-flex items-center justify-center text-sm cursor-pointer transition-colors"
                                >
                                  {emoji}
                                </button>
                              ))}
                            </div>
                          </div>
                        )}

                        <div className="flex flex-wrap items-center gap-1.5">
                          {QUICK_CHAT_PROMPTS.map((presetText) => (
                            <button
                              key={presetText}
                              type="button"
                              onClick={() => sendStudyChatMessage(presetText)}
                              className="px-3 py-1 rounded-full bg-[#172331]/80 hover:bg-[#213144]/90 border border-[#8BA6BE]/[0.14] text-[11px] text-[#C8D3DC] hover:text-[#EAE5DB] whitespace-nowrap cursor-pointer transition-colors"
                            >
                              {presetText}
                            </button>
                          ))}
                        </div>

                        <form onSubmit={handleChatFormSubmit} className="flex items-center gap-1.5">
                          <input
                            ref={chatInputRef}
                            type="text"
                            value={chatInput}
                            onChange={(e) => handleChatInputChange(e.target.value)}
                            maxLength={220}
                            placeholder="Message room or @Beatie..."
                            aria-label="Study Together chat message"
                            className="flex-1 min-w-0 h-9 px-3.5 rounded-full bg-[#0D151F]/70 border border-[#8BA6BE]/[0.16] focus:border-[#6BAEB6]/45 text-xs text-[#EAE5DB] placeholder:text-[#738392] focus:outline-none transition-colors"
                          />
                          <button
                            type="button"
                            onClick={() => setShowEmojiPicker((prev) => !prev)}
                            aria-label="Open emoji picker"
                            aria-expanded={showEmojiPicker}
                            className={`w-9 h-9 rounded-full border inline-flex items-center justify-center shrink-0 cursor-pointer transition-colors ${
                              showEmojiPicker
                                ? 'bg-[#4E8E96]/28 border-[#6BAEB6]/40 text-[#EAE5DB]'
                                : 'bg-[#172331]/80 hover:bg-[#213144]/90 border-[#8BA6BE]/[0.14] text-[#B8C7D4]'
                            }`}
                          >
                            <Smile className="w-4 h-4" aria-hidden="true" />
                          </button>
                          <button
                            type="submit"
                            aria-label="Send chat message"
                            className="inline-flex items-center gap-1.5 min-h-[36px] px-3.5 py-1.5 rounded-full bg-[#4E8E96]/26 hover:bg-[#4E8E96]/38 border border-[#6BAEB6]/32 text-[11px] font-medium text-[#EAE5DB] whitespace-nowrap shrink-0 cursor-pointer transition-colors"
                          >
                            <Send className="w-3 h-3" aria-hidden="true" />
                            <span>Send</span>
                          </button>
                        </form>
                      </div>
                      </section>
              </div>
            ) : (
              /* FOCUS TIMER & CHECKLIST TAB */
              <div className="lg:col-span-8 lg:h-full lg:min-h-0 lg:overflow-y-auto no-scrollbar grid grid-cols-1 md:grid-cols-2 gap-5 items-stretch">
                  {/* Focus & Break Timer Panel */}
                  <section
                    aria-labelledby="study-timer-heading"
                    className="rounded-3xl bg-[#111A25]/66 border border-[#8BA6BE]/[0.12] p-6 flex flex-col justify-between gap-6"
                  >
                    <div className="flex items-center justify-between gap-3">
                      <h2
                        id="study-timer-heading"
                        className="text-[13px] font-medium text-[#D8D3C8]"
                      >
                        {timerMode === 'focus' ? 'Focus Session' : 'Short Break'}
                      </h2>

                      <div
                        role="tablist"
                        aria-label="Study timer mode"
                        className="inline-flex items-center p-1 rounded-full bg-[#0D151F]/65 border border-[#8BA6BE]/[0.12]"
                      >
                        <button
                          type="button"
                          role="tab"
                          aria-selected={timerMode === 'focus'}
                          onClick={() => handleSelectTimerMode('focus')}
                          className={`px-3 py-1 rounded-full text-[11px] font-medium whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                            timerMode === 'focus'
                              ? 'bg-[#4E8E96]/25 text-[#EAE5DB]'
                              : 'text-[#95A5B4] hover:text-[#EAE5DB]'
                          }`}
                        >
                          Focus · 25m
                        </button>
                        <button
                          type="button"
                          role="tab"
                          aria-selected={timerMode === 'break'}
                          onClick={() => handleSelectTimerMode('break')}
                          className={`px-3 py-1 rounded-full text-[11px] font-medium whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                            timerMode === 'break'
                              ? 'bg-[#4E8E96]/25 text-[#EAE5DB]'
                              : 'text-[#95A5B4] hover:text-[#EAE5DB]'
                          }`}
                        >
                          Break · 5m
                        </button>
                      </div>
                    </div>

                    <div className="py-5 text-center space-y-4">
                      <p className="font-data text-4xl sm:text-5xl font-medium tracking-tight text-[#EAE5DB] tabular-nums">
                        {formatTimerClock(secondsLeft)}
                      </p>

                      <div className="w-full h-[2px] rounded-full bg-[#8BA6BE]/[0.14] overflow-hidden">
                        <div
                          className="h-full bg-[#5A9CA4] transition-[width] duration-300"
                          style={{ width: `${timerProgressPct}%` }}
                        />
                      </div>

                      <p className="text-[11px] text-[#95A5B4] min-h-[18px]">
                        {timerCompleted
                          ? timerMode === 'focus'
                            ? 'Focus complete. Take a 5-minute break.'
                            : 'Break complete. Ready for another 25-minute focus block.'
                          : timerRunning
                            ? timerMode === 'focus'
                              ? 'Stay with one task at a time.'
                              : 'Step back and rest your eyes.'
                            : timerMode === 'focus'
                              ? '25 minutes of uninterrupted study'
                              : '5 minutes to reset'}
                      </p>
                    </div>

                    <div className="flex items-center justify-center gap-3">
                      <button
                        type="button"
                        onClick={() => {
                          const starting = !timerRunning;
                          if (secondsLeft === 0) {
                            setSecondsLeft(totalTimerSec);
                            focusMilestoneTriggeredRef.current.clear();
                          }
                          setTimerCompleted(false);
                          setTimerRunning(starting);
                          if (starting) {
                            setFocusCheckInPending(false);
                            setFocusAskTopicOpen(false);
                            setFocusBeatieMsg({
                              headline:
                                timerMode === 'focus'
                                  ? "Let's go, 25 mins, I got you"
                                  : '5-min breather! Drink water and rest your eyes.',
                            });
                          }
                        }}
                        className="inline-flex items-center justify-center gap-2 min-h-[38px] px-6 py-2 rounded-full bg-[#4E8E96]/26 hover:bg-[#4E8E96]/38 border border-[#6BAEB6]/32 text-[#EAE5DB] text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer transition-colors"
                      >
                        {timerRunning ? (
                          <>
                            <Pause className="w-3.5 h-3.5 fill-current" aria-hidden="true" />
                            <span>Pause</span>
                          </>
                        ) : (
                          <>
                            <Play className="w-3.5 h-3.5 fill-current" aria-hidden="true" />
                            <span>Start</span>
                          </>
                        )}
                      </button>

                      <button
                        type="button"
                        onClick={handleResetTimer}
                        className="inline-flex items-center justify-center gap-2 min-h-[38px] px-4 py-2 rounded-full bg-[#192534]/80 hover:bg-[#223246]/90 border border-[#8BA6BE]/[0.14] text-[#C8D3DC] text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer transition-colors"
                      >
                        <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Reset</span>
                      </button>
                    </div>

                    {/* Beatie Focus Host Card inside Focus Timer Area */}
                    <div className="rounded-2xl bg-[#182E37]/72 border border-[#6BB4BA]/28 p-4 space-y-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="relative inline-flex shrink-0">
                            <BeatieBeeAvatar sizeClass="w-5 h-5" />
                            <span
                              aria-hidden="true"
                              className="w-1.5 h-1.5 rounded-full bg-emerald-400 border border-[#182E37] absolute -bottom-0.5 -right-0.5"
                            />
                          </span>
                          <span className="text-[11px] font-medium text-[#EAE5DB]">
                            Beatie
                          </span>
                          <span className="text-[10.5px] text-[#95CCD0]">
                            · Focus Host
                          </span>
                        </div>
                        <span className="text-[10px] text-[#8CB8BE]">
                          Every 10m check-in
                        </span>
                      </div>

                      <p className="text-xs font-medium text-[#EAE5DB] leading-relaxed">
                        {focusBeatieMsg.headline}
                      </p>

                      {focusCheckInPending && !focusAskTopicOpen && (
                        <div className="flex flex-wrap items-center gap-2 pt-0.5">
                          <button
                            type="button"
                            onClick={handleFocusBreakdownYes}
                            className="px-3 py-1.5 rounded-full bg-[#4E8E96]/30 hover:bg-[#4E8E96]/42 border border-[#6BAEB6]/35 text-[11px] font-medium text-[#EAE5DB] cursor-pointer transition-colors"
                          >
                            Yes, break it down
                          </button>
                          <button
                            type="button"
                            onClick={handleFocusCheckInGood}
                            className="px-3 py-1.5 rounded-full bg-[#0D151F]/65 hover:bg-[#192534]/85 border border-[#8BA6BE]/[0.16] text-[11px] text-[#C8D3DC] hover:text-[#EAE5DB] cursor-pointer transition-colors"
                          >
                            I&apos;m good
                          </button>
                        </div>
                      )}

                      {focusBeatieMsg.breakdownLines &&
                        focusBeatieMsg.breakdownLines.length > 0 && (
                          <div className="space-y-1 pt-0.5 text-[11px] leading-relaxed">
                            {focusBeatieMsg.breakdownLines.map((line, idx) => (
                              <p key={`fb-line-${idx}`} className="text-[#EAE5DB]">
                                {line}
                              </p>
                            ))}
                            {focusBeatieMsg.example && (
                              <p className="text-[#CBE6E8] pt-0.5">
                                {focusBeatieMsg.example}
                              </p>
                            )}
                            {focusBeatieMsg.tip && (
                              <p className="text-[#B7DCDE]">{focusBeatieMsg.tip}</p>
                            )}
                            {focusBeatieMsg.memoryTrick && (
                              <p className="text-[#E6D7AA]">
                                {focusBeatieMsg.memoryTrick}
                              </p>
                            )}
                            {focusBeatieMsg.quiz && (
                              <p className="text-[#D7ECEE] font-medium pt-0.5">
                                {focusBeatieMsg.quiz}
                              </p>
                            )}
                          </div>
                        )}

                      <form
                        onSubmit={handleFocusBeatieSubmit}
                        className="flex items-center gap-1.5 pt-1"
                      >
                        <input
                          type="text"
                          value={focusTopicInput}
                          onChange={(e) => setFocusTopicInput(e.target.value.slice(0, 120))}
                          placeholder={
                            focusAskTopicOpen
                              ? 'What topic? (e.g. Calculus, Photosynthesis)'
                              : '@Beatie + topic for a 3-line breakdown...'
                          }
                          aria-label="Ask Beatie in Focus mode"
                          className="flex-1 min-w-0 h-8 px-3 rounded-full bg-[#0D151F]/70 border border-[#8BA6BE]/[0.16] focus:border-[#6BAEB6]/45 text-[11px] text-[#EAE5DB] placeholder:text-[#788A9A] focus:outline-none transition-colors"
                        />
                        <button
                          type="submit"
                          className="h-8 px-3 rounded-full bg-[#4E8E96]/26 hover:bg-[#4E8E96]/38 border border-[#6BAEB6]/32 text-[11px] font-medium text-[#EAE5DB] whitespace-nowrap shrink-0 cursor-pointer transition-colors"
                        >
                          {focusAskTopicOpen ? 'Break down' : 'Ask'}
                        </button>
                      </form>
                    </div>
                  </section>

                  {/* Simple Checklist: "What I'm studying" */}
                  <section
                    aria-labelledby="study-checklist-heading"
                    className="rounded-3xl bg-[#111A25]/66 border border-[#8BA6BE]/[0.12] p-6 flex flex-col justify-between gap-5"
                  >
                    <div>
                      <div className="flex items-center justify-between gap-3">
                        <h2
                          id="study-checklist-heading"
                          className="text-[13px] font-medium text-[#D8D3C8]"
                        >
                          What I&apos;m studying
                        </h2>
                        {tasks.length > 0 && (
                          <span className="font-data text-[11px] text-[#95A5B4] tabular-nums">
                            {completedCount}/{tasks.length}
                          </span>
                        )}
                      </div>

                      <form onSubmit={handleAddTask} className="mt-4 flex items-center gap-2">
                        <input
                          type="text"
                          value={taskInput}
                          onChange={(e) => setTaskInput(e.target.value)}
                          maxLength={140}
                          placeholder="Add a topic or chapter..."
                          aria-label="What I'm studying task"
                          className="flex-1 min-w-0 h-10 px-4 rounded-full bg-[#0D151F]/65 border border-[#8BA6BE]/[0.14] focus:border-[#6BAEB6]/45 text-xs text-[#EAE5DB] placeholder:text-[#738392] focus:outline-none transition-colors"
                        />
                        <button
                          type="submit"
                          className="inline-flex items-center gap-1.5 min-h-[40px] px-4 py-2 rounded-full bg-[#192534]/80 hover:bg-[#223246]/90 border border-[#8BA6BE]/[0.14] text-[11px] font-medium text-[#EAE5DB] whitespace-nowrap shrink-0 cursor-pointer transition-colors"
                        >
                          <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Add task</span>
                        </button>
                      </form>
                    </div>

                    {tasks.length === 0 ? (
                      <div className="flex-1 flex items-center justify-center py-8 text-center">
                        <p className="text-[11px] text-[#798A99]">
                          Add what you plan to study in this session.
                        </p>
                      </div>
                    ) : (
                      <ul className="space-y-2.5 max-h-[260px] overflow-y-auto no-scrollbar flex-1">
                        {tasks.map((task) => (
                          <li
                            key={task.id}
                            className="flex items-center justify-between gap-3 rounded-2xl bg-[#0D151F]/58 border border-[#8BA6BE]/[0.09] px-3.5 py-2.5"
                          >
                            <button
                              type="button"
                              onClick={() => handleToggleTask(task.id)}
                              aria-pressed={task.done}
                              aria-label={
                                task.done
                                  ? `Mark ${task.text} incomplete`
                                  : `Tick off ${task.text}`
                              }
                              className="flex items-center gap-3 min-w-0 flex-1 text-left cursor-pointer group"
                            >
                              <span
                                className={`w-4 h-4 rounded-full border inline-flex items-center justify-center shrink-0 transition-colors ${
                                  task.done
                                    ? 'bg-[#4E8E96]/30 border-[#6BAEB6]/60 text-[#EAE5DB]'
                                    : 'border-[#8BA6BE]/30 group-hover:border-[#8BA6BE]/55 text-transparent'
                                }`}
                              >
                                <Check className="w-2.5 h-2.5" strokeWidth={2.5} aria-hidden="true" />
                              </span>
                              <span
                                className={`text-xs truncate transition-colors ${
                                  task.done ? 'line-through text-[#738392]' : 'text-[#DFDAD0]'
                                }`}
                              >
                                {task.text}
                              </span>
                            </button>

                            <button
                              type="button"
                              onClick={() => handleRemoveTask(task.id)}
                              aria-label={`Remove ${task.text}`}
                              className="w-7 h-7 rounded-full inline-flex items-center justify-center text-[#798A99] hover:text-[#EAE5DB] hover:bg-[#192534]/80 shrink-0 cursor-pointer transition-colors"
                            >
                              <X className="w-3.5 h-3.5" aria-hidden="true" />
                            </button>
                          </li>
                        ))}
                      </ul>
                    )}
                  </section>
                </div>
              )}
          </div>
        </main>

        {/* Small Calm Bottom Player Controlled Directly via YouTube Embed */}
        <footer className="w-full border-t border-[#8BA6BE]/[0.12] bg-[#0E1621]/78 backdrop-blur-md px-5 sm:px-6 py-3 shrink-0">
          <div className="w-full flex flex-wrap sm:flex-nowrap items-center justify-between gap-4">
            <div className="min-w-0 flex-1">
              <p className="text-xs font-medium text-[#EAE5DB] truncate">
                {currentDisplayTitle}
              </p>
              <p className="text-[11px] text-[#95A5B4] truncate mt-0.5">
                {activeExternalMedia ? (
                  <>
                    <span>{activeExternalMedia.item.artist}</span>
                    <span aria-hidden="true"> · </span>
                    <span>{activeExternalMedia.item.category}</span>
                    <span aria-hidden="true"> · </span>
                    <span>{activeExternalMedia.item.source}</span>
                  </>
                ) : (
                  <>
                    <span>{activePlaylist.title}</span>
                    <span aria-hidden="true"> · </span>
                    <span>{activePlaylist.subtitle}</span>
                    <span aria-hidden="true"> · </span>
                    <span>YouTube</span>
                  </>
                )}
              </p>
            </div>

            <div className="flex items-center gap-2.5 shrink-0">
              <button
                type="button"
                onClick={handlePushCurrentSong}
                className="inline-flex items-center gap-1.5 min-h-[34px] px-3.5 py-1 rounded-full bg-[#192534]/80 hover:bg-[#223246]/90 border border-[#8BA6BE]/[0.14] text-[11px] font-medium text-[#EAE5DB] whitespace-nowrap cursor-pointer transition-colors"
              >
                <ArrowUpRight className="w-3.5 h-3.5 text-[#7AB8BF]" aria-hidden="true" />
                <span>PUSH</span>
              </button>

              <button
                type="button"
                onClick={handleTogglePlay}
                disabled={
                  activeExternalMedia?.kind === 'spotify' ||
                  (!activeExternalMedia && (!ytReady || ytApiFallback))
                }
                aria-label={
                  isPlayerCurrentlyPlaying
                    ? 'Pause study playback'
                    : 'Play study playback'
                }
                className="w-9 h-9 rounded-full bg-[#4E8E96]/28 hover:bg-[#4E8E96]/40 border border-[#6BAEB6]/35 text-[#EAE5DB] inline-flex items-center justify-center cursor-pointer disabled:opacity-40 transition-colors"
              >
                {!activeExternalMedia && ytBuffering ? (
                  <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                ) : isPlayerCurrentlyPlaying ? (
                  <Pause className="w-4 h-4 fill-current" aria-hidden="true" />
                ) : (
                  <Play className="w-4 h-4 fill-current translate-x-[0.5px]" aria-hidden="true" />
                )}
              </button>

              <button
                type="button"
                onClick={handleNextVideo}
                disabled={!ytReady || ytApiFallback}
                aria-label="Next track in YouTube playlist"
                className="w-9 h-9 rounded-full bg-[#192534]/80 hover:bg-[#223246]/90 border border-[#8BA6BE]/[0.14] text-[#C8D3DC] inline-flex items-center justify-center cursor-pointer disabled:opacity-40 transition-colors"
              >
                <SkipForward className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={handleToggleMute}
                disabled={
                  activeExternalMedia?.kind === 'spotify' ||
                  (!activeExternalMedia && (!ytReady || ytApiFallback))
                }
                aria-label={muted || volume === 0 ? 'Unmute audio' : 'Mute audio'}
                className="w-8 h-8 rounded-full inline-flex items-center justify-center text-[#A2B2C0] hover:text-[#EAE5DB] cursor-pointer disabled:opacity-40 transition-colors"
              >
                {muted || volume === 0 ? (
                  <VolumeX className="w-4 h-4" aria-hidden="true" />
                ) : (
                  <Volume2 className="w-4 h-4" aria-hidden="true" />
                )}
              </button>

              <input
                type="range"
                min={0}
                max={100}
                step={2}
                value={muted ? 0 : volume}
                disabled={
                  activeExternalMedia?.kind === 'spotify' ||
                  (!activeExternalMedia && (!ytReady || ytApiFallback))
                }
                onChange={(e) => handleVolumeChange(Number(e.target.value))}
                aria-label="Study player volume"
                className="w-20 h-1 rounded-full [accent-color:#5A9CA4] cursor-pointer disabled:opacity-40"
              />
            </div>
          </div>
        </footer>

        {/* Private DM Floating Small Popup Window (Study Together Only) */}
        {roomTab === 'together' &&
          activeDmPeerId &&
          (() => {
            const activeThread =
              activeDmPeerId === beatieDmThread.peerId
                ? beatieDmThread
                : dmThreads.find((t) => t.peerId === activeDmPeerId);
            if (!activeThread) return null;
            return (
              <StudyPrivateDmPopup
                thread={activeThread}
                onClose={() => setActiveDmPeerId(null)}
                onSendMessage={handleSendPrivateDm}
                onIgnoreUser={handleIgnoreDmUser}
                onUnignoreUser={handleUnignoreDmUser}
              />
            );
          })()}
      </div>
    </div>
  );
}
