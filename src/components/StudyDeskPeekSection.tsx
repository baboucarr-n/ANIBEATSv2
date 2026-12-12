import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
  type FormEvent,
} from 'react';
import {
  Camera,
  Flame,
  Image as ImageIcon,
  MessageCircle,
  Send,
  ThumbsUp,
  X,
} from 'lucide-react';
import biologyDeskImg from '../assets/images/desk_peek_biology_notes_1796050376679.jpg';
import mathDeskImg from '../assets/images/desk_peek_math_desk_1796050376646.jpg';

export interface DeskPeekComment {
  id: string;
  author: string;
  text: string;
  timeLabel: string;
}

export interface StudyDeskPeekItem {
  id: string;
  authorName: string;
  timeLabel: string;
  topic: string;
  imageUrl: string;
  vibeCount: number;
  yeetCount: number;
  comments: DeskPeekComment[];
  isOwnedByUser?: boolean;
}

interface StudyDeskPeekSectionProps {
  selfName: string;
  defaultTopic: string;
}

const INITIAL_DESK_PEEKS: StudyDeskPeekItem[] = [
  {
    id: 'desk-aisha-bio',
    authorName: 'Aisha',
    timeLabel: '6m ago',
    topic: 'Biology · Cellular Structure',
    imageUrl: biologyDeskImg,
    vibeCount: 8,
    yeetCount: 0,
    comments: [
      {
        id: 'c-1',
        author: 'Musa',
        text: 'You got this',
        timeLabel: '4m ago',
      },
      {
        id: 'c-2',
        author: 'Hana',
        text: 'those cell diagrams are super neat',
        timeLabel: '2m ago',
      },
    ],
  },
  {
    id: 'desk-musa-math',
    authorName: 'Musa',
    timeLabel: '14m ago',
    topic: 'Linear Algebra & Calculus',
    imageUrl: mathDeskImg,
    vibeCount: 6,
    yeetCount: 1,
    comments: [
      {
        id: 'c-3',
        author: 'Zara',
        text: 'You got this',
        timeLabel: '9m ago',
      },
    ],
  },
];

function formatClockLabel(): string {
  return new Date().toLocaleTimeString([], {
    hour: 'numeric',
    minute: '2-digit',
  });
}

function DeskPeekImage({
  src,
  alt,
  onClick,
}: {
  src: string;
  alt: string;
  onClick: () => void;
}) {
  const [failed, setFailed] = useState(false);

  if (failed || !src) {
    return (
      <div
        aria-label={alt}
        className="w-full aspect-video rounded-2xl bg-gradient-to-br from-[#1B2B3D] to-[#0E1722] border border-[#8BA6BE]/[0.12] flex flex-col items-center justify-center gap-2 text-[#8DA0B2]"
      >
        <ImageIcon className="w-6 h-6" aria-hidden="true" />
        <span className="text-[11px]">Desk snapshot</span>
      </div>
    );
  }

  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={`View larger photo: ${alt}`}
      className="w-full aspect-video rounded-2xl overflow-hidden bg-[#0D151F] border border-[#8BA6BE]/[0.1] block cursor-pointer group"
    >
      <img
        src={src}
        alt={alt}
        referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
        className="w-full h-full object-cover opacity-95 group-hover:opacity-100 transition-opacity"
      />
    </button>
  );
}

export function StudyDeskPeekSection({
  selfName,
  defaultTopic,
}: StudyDeskPeekSectionProps) {
  const [deskPeeks, setDeskPeeks] = useState<StudyDeskPeekItem[]>(INITIAL_DESK_PEEKS);
  const [composerOpen, setComposerOpen] = useState(false);
  const [topicInput, setTopicInput] = useState(defaultTopic || '');
  const [selectedFileUrl, setSelectedFileUrl] = useState<string | null>(null);
  const [selectedFileName, setSelectedFileName] = useState<string>('');
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [commentInputs, setCommentInputs] = useState<Record<string, string>>({});
  const [expandedImage, setExpandedImage] = useState<{
    src: string;
    title: string;
  } | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const pendingTimersRef = useRef<number[]>([]);

  useEffect(() => {
    return () => {
      for (const timer of pendingTimersRef.current) {
        window.clearTimeout(timer);
      }
      pendingTimersRef.current = [];
    };
  }, []);

  const handleOpenComposer = useCallback(() => {
    setUploadError(null);
    setTopicInput((prev) => prev || defaultTopic || '');
    setComposerOpen((prev) => !prev);
  }, [defaultTopic]);

  const handleFilePick = useCallback((e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0] ?? null;
    setUploadError(null);
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setUploadError('Please choose a photo or screenshot image file.');
      return;
    }
    const previewUrl = URL.createObjectURL(file);
    setSelectedFileUrl(previewUrl);
    setSelectedFileName(file.name);
  }, []);

  const handlePostDeskPeek = useCallback(
    (e: FormEvent) => {
      e.preventDefault();
      setUploadError(null);
      if (!selectedFileUrl) {
        setUploadError('Pick a photo or screenshot of your notes or desk first.');
        return;
      }
      const cleanTopic = topicInput.trim().slice(0, 64) || defaultTopic || 'Study Session';
      const newId = `desk-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;

      const created: StudyDeskPeekItem = {
        id: newId,
        authorName: selfName,
        timeLabel: `Just now · ${formatClockLabel()}`,
        topic: cleanTopic,
        imageUrl: selectedFileUrl,
        vibeCount: 0,
        yeetCount: 0,
        comments: [],
        isOwnedByUser: true,
      };

      setDeskPeeks((prev) => [created, ...prev]);
      setSelectedFileUrl(null);
      setSelectedFileName('');
      setTopicInput(defaultTopic || '');
      if (fileInputRef.current) fileInputRef.current.value = '';
      setComposerOpen(false);

      // Gentle classmate reaction after posting so the room feels alive
      const reactTimer = window.setTimeout(() => {
        const actors = ['Aisha', 'Musa', 'Kofi', 'Hana'];
        const actor = actors[Math.floor(Math.random() * actors.length)];
        setDeskPeeks((prev) =>
          prev.map((item) =>
            item.id === newId
              ? {
                  ...item,
                  vibeCount: item.vibeCount + 1,
                  comments: [
                    ...item.comments,
                    {
                      id: `c-auto-${Date.now()}`,
                      author: actor,
                      text: 'You got this',
                      timeLabel: 'Just now',
                    },
                  ],
                }
              : item
          )
        );
      }, 2200);
      pendingTimersRef.current.push(reactTimer);
    },
    [defaultTopic, selectedFileUrl, selfName, topicInput]
  );

  const handleVibePeek = useCallback((peekId: string) => {
    setDeskPeeks((prev) =>
      prev.map((item) =>
        item.id === peekId ? { ...item, vibeCount: item.vibeCount + 1 } : item
      )
    );
  }, []);

  const handleYeetPeek = useCallback((peekId: string) => {
    setDeskPeeks((prev) =>
      prev.map((item) =>
        item.id === peekId ? { ...item, yeetCount: item.yeetCount + 1 } : item
      )
    );
  }, []);

  const handleAddComment = useCallback(
    (peekId: string, rawText: string) => {
      const cleaned = rawText.trim().slice(0, 140);
      if (!cleaned) return;
      setDeskPeeks((prev) =>
        prev.map((item) =>
          item.id === peekId
            ? {
                ...item,
                comments: [
                  ...item.comments,
                  {
                    id: `c-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
                    author: selfName,
                    text: cleaned,
                    timeLabel: 'Just now',
                  },
                ],
              }
            : item
        )
      );
      setCommentInputs((prev) => ({ ...prev, [peekId]: '' }));
    },
    [selfName]
  );

  return (
    <section
      aria-labelledby="study-desk-peek-heading"
      className="rounded-3xl bg-[#111A25]/66 border border-[#8BA6BE]/[0.12] p-5 sm:p-6 space-y-5"
    >
      {/* Header + Share My Desk Button + Privacy Note */}
      <div className="flex flex-col md:flex-row md:items-start justify-between gap-4">
        <div>
          <h2
            id="study-desk-peek-heading"
            className="text-sm font-medium text-[#EAE5DB]"
          >
            Study Desk Peek
          </h2>
          <p className="text-[11px] text-[#95A5B4] mt-0.5">
            Share a calm photo or screenshot of your notes or desk setup — no live video or screen sharing.
          </p>
        </div>

        <div className="flex flex-col md:items-end gap-1.5 shrink-0">
          <button
            type="button"
            onClick={handleOpenComposer}
            className="inline-flex items-center justify-center gap-2 min-h-[36px] px-4 py-1.5 rounded-full bg-[#4E8E96]/26 hover:bg-[#4E8E96]/38 border border-[#6BAEB6]/35 text-xs font-medium text-[#EAE5DB] whitespace-nowrap cursor-pointer transition-colors self-start md:self-end"
          >
            <Camera className="w-3.5 h-3.5 text-[#9BD2D8]" aria-hidden="true" />
            <span>Share My Desk</span>
          </button>
          <p className="text-[10.5px] text-[#8DA0B2] md:text-right max-w-sm">
            Only share what you are okay with others seeing. Don&apos;t share passwords or private info.
          </p>
        </div>
      </div>

      {/* Photo/Screenshot Upload Composer */}
      {composerOpen && (
        <form
          onSubmit={handlePostDeskPeek}
          className="rounded-2xl bg-[#0D151F]/76 border border-[#6BAEB6]/28 p-4 sm:p-5 space-y-4"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-[#EAE5DB]">
              Post a Desk Peek photo or screenshot
            </span>
            <button
              type="button"
              onClick={() => setComposerOpen(false)}
              aria-label="Close Share My Desk composer"
              className="w-7 h-7 rounded-full inline-flex items-center justify-center text-[#8EA0B0] hover:text-[#EAE5DB] hover:bg-[#1A2838] cursor-pointer"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-center">
            <label className="sm:col-span-5 h-10 px-3.5 rounded-full bg-[#121D2A] border border-[#8BA6BE]/[0.18] hover:border-[#6BAEB6]/45 text-xs text-[#C8D3DC] flex items-center gap-2 cursor-pointer truncate">
              <ImageIcon className="w-3.5 h-3.5 text-[#8AC1C7] shrink-0" aria-hidden="true" />
              <span className="truncate">
                {selectedFileName || 'Choose photo or screenshot...'}
              </span>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                onChange={handleFilePick}
                className="sr-only"
              />
            </label>

            <input
              type="text"
              value={topicInput}
              onChange={(e) => setTopicInput(e.target.value.slice(0, 64))}
              placeholder="Topic (e.g. Calculus Ch. 4, Biology Notes)"
              aria-label="Study Desk Peek topic"
              className="sm:col-span-5 h-10 px-3.5 rounded-full bg-[#121D2A] border border-[#8BA6BE]/[0.18] focus:border-[#6BAEB6]/45 text-xs text-[#EAE5DB] placeholder:text-[#738392] focus:outline-none"
            />

            <button
              type="submit"
              className="sm:col-span-2 h-10 px-4 rounded-full bg-[#4E8E96]/30 hover:bg-[#4E8E96]/42 border border-[#6BAEB6]/35 text-xs font-medium text-[#EAE5DB] whitespace-nowrap cursor-pointer transition-colors"
            >
              Post Peek
            </button>
          </div>

          {selectedFileUrl && (
            <div className="max-w-xs rounded-2xl overflow-hidden border border-[#8BA6BE]/[0.14] bg-[#121D2A]">
              <img
                src={selectedFileUrl}
                alt="Selected desk preview"
                className="w-full aspect-video object-cover"
              />
            </div>
          )}

          {uploadError && <p className="text-[11px] text-rose-300/90">{uploadError}</p>}
        </form>
      )}

      {/* Study Desk Peek Cards Feed */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
        {deskPeeks.map((peek) => (
          <article
            key={peek.id}
            className="rounded-2xl bg-[#0D151F]/62 border border-[#8BA6BE]/[0.1] p-4 flex flex-col justify-between gap-3"
          >
            <div className="space-y-3">
              {/* Header: Name, Time, Topic */}
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex items-center gap-2 text-xs">
                    <span className="font-medium text-[#EAE5DB] truncate">
                      {peek.authorName}
                    </span>
                    <span aria-hidden="true" className="text-[#697989]">
                      ·
                    </span>
                    <span className="text-[11px] text-[#8DA0B2] whitespace-nowrap">
                      {peek.timeLabel}
                    </span>
                  </div>
                  <p className="text-[11px] text-[#8AC1C7] truncate mt-0.5">
                    {peek.topic}
                  </p>
                </div>
              </div>

              {/* Photo / Screenshot */}
              <DeskPeekImage
                src={peek.imageUrl}
                alt={`${peek.authorName}'s desk studying ${peek.topic}`}
                onClick={() =>
                  setExpandedImage({
                    src: peek.imageUrl,
                    title: `${peek.authorName} · ${peek.topic}`,
                  })
                }
              />
            </div>

            {/* VIBE / YEET + "You got this" & Comments */}
            <div className="space-y-2.5 pt-1">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => handleVibePeek(peek.id)}
                    className="inline-flex items-center gap-1 min-h-[30px] px-2.5 py-1 rounded-full bg-[#4E8E96]/22 hover:bg-[#4E8E96]/34 border border-[#6BAEB6]/28 text-[11px] font-medium text-[#EAE5DB] whitespace-nowrap cursor-pointer transition-colors tabular-nums"
                  >
                    <ThumbsUp className="w-3 h-3 text-[#8AC1C7]" aria-hidden="true" />
                    <span>VIBE</span>
                    <span className="text-[#B7DCDE]">{peek.vibeCount}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => handleYeetPeek(peek.id)}
                    className="inline-flex items-center gap-1 min-h-[30px] px-2.5 py-1 rounded-full bg-[#192534]/75 hover:bg-[#223246]/90 border border-[#8BA6BE]/[0.14] text-[11px] font-medium text-[#A9B7C4] hover:text-[#EAE5DB] whitespace-nowrap cursor-pointer transition-colors tabular-nums"
                  >
                    <Flame className="w-3 h-3 text-[#95A5B4]" aria-hidden="true" />
                    <span>YEET</span>
                    <span>{peek.yeetCount}</span>
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => handleAddComment(peek.id, 'You got this')}
                  className="inline-flex items-center gap-1 min-h-[30px] px-2.5 py-1 rounded-full bg-[#172331]/80 hover:bg-[#213144] border border-[#8BA6BE]/[0.14] text-[11px] text-[#CBE6E8] whitespace-nowrap cursor-pointer transition-colors"
                >
                  <MessageCircle className="w-3 h-3" aria-hidden="true" />
                  <span>You got this</span>
                </button>
              </div>

              {peek.comments.length > 0 && (
                <ul className="space-y-1 max-h-[84px] overflow-y-auto no-scrollbar pt-1 border-t border-[#8BA6BE]/[0.08]">
                  {peek.comments.map((comment) => (
                    <li
                      key={comment.id}
                      className="text-[11px] text-[#C8D3DC] flex items-baseline justify-between gap-2"
                    >
                      <span className="min-w-0 break-words">
                        <span className="font-medium text-[#EAE5DB]">
                          {comment.author}:
                        </span>{' '}
                        {comment.text}
                      </span>
                      <span className="text-[10px] text-[#788999] whitespace-nowrap shrink-0">
                        {comment.timeLabel}
                      </span>
                    </li>
                  ))}
                </ul>
              )}

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  handleAddComment(peek.id, commentInputs[peek.id] || '');
                }}
                className="flex items-center gap-1.5"
              >
                <input
                  type="text"
                  value={commentInputs[peek.id] || ''}
                  onChange={(e) =>
                    setCommentInputs((prev) => ({
                      ...prev,
                      [peek.id]: e.target.value.slice(0, 140),
                    }))
                  }
                  placeholder="Encourage them..."
                  aria-label={`Comment on ${peek.authorName}'s desk peek`}
                  className="flex-1 min-w-0 h-8 px-3 rounded-full bg-[#121D2A]/80 border border-[#8BA6BE]/[0.14] focus:border-[#6BAEB6]/45 text-[11px] text-[#EAE5DB] placeholder:text-[#738392] focus:outline-none"
                />
                <button
                  type="submit"
                  aria-label={`Send comment on ${peek.authorName}'s desk peek`}
                  className="w-8 h-8 rounded-full bg-[#192534]/80 hover:bg-[#223246] border border-[#8BA6BE]/[0.14] text-[#C8D3DC] inline-flex items-center justify-center shrink-0 cursor-pointer"
                >
                  <Send className="w-3 h-3" aria-hidden="true" />
                </button>
              </form>
            </div>
          </article>
        ))}
      </div>

      {/* Lightbox for Enlarging a Desk Peek Photo */}
      {expandedImage && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={expandedImage.title}
          onClick={() => setExpandedImage(null)}
          className="fixed inset-0 z-50 bg-[#080E15]/85 p-4 sm:p-8 flex items-center justify-center"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="max-w-3xl w-full rounded-3xl bg-[#101924] border border-[#8BA6BE]/20 p-4 space-y-3"
          >
            <div className="flex items-center justify-between gap-3">
              <p className="text-xs font-medium text-[#EAE5DB] truncate">
                {expandedImage.title}
              </p>
              <button
                type="button"
                onClick={() => setExpandedImage(null)}
                aria-label="Close photo preview"
                className="w-8 h-8 rounded-full bg-[#192534] text-[#C8D3DC] hover:text-[#EAE5DB] inline-flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
            <div className="rounded-2xl overflow-hidden bg-[#0A1118]">
              <img
                src={expandedImage.src}
                alt={expandedImage.title}
                referrerPolicy="no-referrer"
                className="w-full max-h-[75vh] object-contain"
              />
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
