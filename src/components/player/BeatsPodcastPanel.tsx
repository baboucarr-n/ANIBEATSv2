import { useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpenText,
  Check,
  Copy,
  ListTree,
  Loader2,
  Scissors,
  X,
} from 'lucide-react';
import type {
  PodcastChapter,
  PodcastChaptersTranscriptResponse,
  PodcastClipItem,
  PodcastEpisodeItem,
  PodcastTranscriptCue,
} from '../../types/beatsPodcasts';
import {
  createPodcastClipRemote,
  formatPodcastTimestamp,
} from '../../utils/podcastStorage';

interface BeatsPodcastPanelProps {
  open: boolean;
  episode: PodcastEpisodeItem | null;
  inlineChapters?: PodcastChapter[];
  positionMs: number;
  username: string;
  onSeekMs: (ms: number) => void;
  onClose: () => void;
}

type PodcastDrawerTab = 'chapters' | 'transcript' | 'clip';

const panelSessionCache = new Map<string, PodcastChaptersTranscriptResponse>();

export function BeatsPodcastPanel({
  open,
  episode,
  inlineChapters,
  positionMs,
  username,
  onSeekMs,
  onClose,
}: BeatsPodcastPanelProps) {
  const [activeTab, setActiveTab] = useState<PodcastDrawerTab>('chapters');
  const [loading, setLoading] = useState(false);
  const [remoteData, setRemoteData] =
    useState<PodcastChaptersTranscriptResponse | null>(null);
  const [creatingClip, setCreatingClip] = useState(false);
  const [createdClip, setCreatedClip] = useState<PodcastClipItem | null>(null);
  const [copiedLink, setCopiedLink] = useState(false);

  const activeCueRef = useRef<HTMLButtonElement | null>(null);
  const positionSec = Math.max(0, Math.floor(positionMs / 1000));

  useEffect(() => {
    setCreatedClip(null);
    setCopiedLink(false);
  }, [episode?.id]);

  useEffect(() => {
    if (!open || !episode) return;

    const cacheKey = `${episode.id}|${episode.chaptersUrl || ''}|${episode.transcriptUrl || ''}`;
    const cached = panelSessionCache.get(cacheKey);
    if (cached) {
      setRemoteData(cached);
      setLoading(false);
      return;
    }

    if (!episode.chaptersUrl && !episode.transcriptUrl) {
      setRemoteData({
        chapters: [],
        transcript: [],
        hasChapters: false,
        hasTranscript: false,
      });
      setLoading(false);
      return;
    }

    const controller = new AbortController();
    setLoading(true);
    const params = new URLSearchParams({ episodeId: episode.id });
    if (episode.chaptersUrl) params.set('chaptersUrl', episode.chaptersUrl);
    if (episode.transcriptUrl) params.set('transcriptUrl', episode.transcriptUrl);

    fetch(`/api/podcasts/chapters-transcript?${params.toString()}`, {
      signal: controller.signal,
    })
      .then(async (res) => {
        if (!res.ok) throw new Error('Failed to load podcast metadata');
        return (await res.json()) as PodcastChaptersTranscriptResponse;
      })
      .then((payload) => {
        if (controller.signal.aborted) return;
        panelSessionCache.set(cacheKey, payload);
        setRemoteData(payload);
      })
      .catch(() => {
        if (controller.signal.aborted) return;
        setRemoteData({
          chapters: [],
          transcript: [],
          hasChapters: false,
          hasTranscript: false,
        });
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });

    return () => controller.abort();
  }, [open, episode]);

  const chapters: PodcastChapter[] = useMemo(() => {
    const merged =
      remoteData?.chapters && remoteData.chapters.length > 0
        ? remoteData.chapters
        : inlineChapters && inlineChapters.length > 0
          ? inlineChapters
          : episode?.chapters ?? [];
    return [...merged].sort((a, b) => a.startTimeSec - b.startTimeSec);
  }, [remoteData?.chapters, inlineChapters, episode?.chapters]);

  const hasChapters = chapters.length > 0;
  const transcript: PodcastTranscriptCue[] = useMemo(
    () => remoteData?.transcript ?? [],
    [remoteData?.transcript]
  );

  // Strictly hide Chapters tab if episode has no chapters
  useEffect(() => {
    if (!hasChapters && activeTab === 'chapters') {
      setActiveTab(transcript.length > 0 ? 'transcript' : 'clip');
    }
  }, [hasChapters, activeTab, transcript.length]);

  const activeChapterIdx = useMemo(() => {
    let idx = -1;
    for (let i = 0; i < chapters.length; i++) {
      if (positionSec + 1 >= chapters[i].startTimeSec) {
        idx = i;
      } else {
        break;
      }
    }
    return idx;
  }, [chapters, positionSec]);

  const activeCueIdx = useMemo(() => {
    let idx = -1;
    for (let i = 0; i < transcript.length; i++) {
      if (positionSec + 1 >= transcript[i].startSec) {
        idx = i;
      } else {
        break;
      }
    }
    return idx;
  }, [transcript, positionSec]);

  useEffect(() => {
    if (!open || activeTab !== 'transcript' || activeCueIdx < 0) return;
    activeCueRef.current?.scrollIntoView({ block: 'center', behavior: 'smooth' });
  }, [activeCueIdx, activeTab, open]);

  if (!open || !episode) return null;

  const clipStartSec = Math.max(0, positionSec);
  const clipEndSec =
    episode.durationSec > 0
      ? Math.min(episode.durationSec, clipStartSec + 30)
      : clipStartSec + 30;

  const shareUrl =
    createdClip && typeof window !== 'undefined'
      ? `${window.location.origin}${window.location.pathname}?podcastClip=${encodeURIComponent(
          createdClip.id
        )}`
      : '';

  const handleCreateClip = async () => {
    if (creatingClip) return;
    setCreatingClip(true);
    setCopiedLink(false);
    const clip = await createPodcastClipRemote({
      username,
      episode,
      startSec: clipStartSec,
      endSec: clipEndSec,
    });
    setCreatingClip(false);
    if (clip) {
      setCreatedClip(clip);
    }
  };

  const handleCopyLink = async () => {
    if (!shareUrl || typeof navigator === 'undefined' || !navigator.clipboard) return;
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2400);
    } catch {
      // ignore clipboard denial
    }
  };

  return (
    <div
      role="region"
      aria-label={`Episode chapters, transcript, and clips for ${episode.title}`}
      className="border-b border-white/10 bg-[#08090D]/98 backdrop-blur-xl px-4 sm:px-6 py-4"
    >
      <div className="max-w-[1160px] mx-auto">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-white/[0.08]">
          <div className="min-w-0">
            <h4 className="text-sm font-extrabold text-white truncate">
              {episode.title}
            </h4>
            <p className="text-xs text-zinc-400 truncate">
              {episode.podcastTitle} · {episode.podcastAuthor}
            </p>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {hasChapters && (
              <button
                type="button"
                onClick={() => setActiveTab('chapters')}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors border ${
                  activeTab === 'chapters'
                    ? 'bg-[#EA843D]/15 border-[#EA843D]/50 text-[#F4B180]'
                    : 'bg-white/[0.03] border-white/10 text-zinc-300 hover:bg-white/[0.07]'
                }`}
              >
                <ListTree className="w-3.5 h-3.5" />
                Chapters ({chapters.length})
              </button>
            )}

            <button
              type="button"
              onClick={() => setActiveTab('transcript')}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors border ${
                activeTab === 'transcript'
                  ? 'bg-[#EA843D]/15 border-[#EA843D]/50 text-[#F4B180]'
                  : 'bg-white/[0.03] border-white/10 text-zinc-300 hover:bg-white/[0.07]'
              }`}
            >
              <BookOpenText className="w-3.5 h-3.5" />
              Transcript
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('clip')}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors border ${
                activeTab === 'clip'
                  ? 'bg-[#EA843D]/15 border-[#EA843D]/50 text-[#F4B180]'
                  : 'bg-white/[0.03] border-white/10 text-zinc-300 hover:bg-white/[0.07]'
              }`}
            >
              <Scissors className="w-3.5 h-3.5" />
              30s Clip
            </button>

            <button
              type="button"
              onClick={onClose}
              aria-label="Close podcast companion panel"
              className="w-8 h-8 rounded-lg inline-flex items-center justify-center text-zinc-400 hover:text-white hover:bg-white/[0.06] cursor-pointer transition-colors shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="mt-3 max-h-[260px] overflow-y-auto pr-1">
          {activeTab === 'chapters' && hasChapters ? (
            <div className="space-y-1.5">
              {chapters.map((ch, idx) => {
                const isActive = idx === activeChapterIdx;
                return (
                  <button
                    key={`${ch.startTimeSec}-${idx}`}
                    type="button"
                    onClick={() => onSeekMs(ch.startTimeSec * 1000)}
                    className={`w-full flex items-center justify-between gap-3 px-3 py-2 rounded-lg text-left transition-colors cursor-pointer ${
                      isActive
                        ? 'bg-[#EA843D]/14 border border-[#EA843D]/40 text-white'
                        : 'bg-white/[0.025] border border-transparent hover:bg-white/[0.06] text-zinc-200'
                    }`}
                  >
                    <span className="text-xs sm:text-sm font-semibold truncate">
                      {ch.title}
                    </span>
                    <span className="font-data tabular-nums text-xs text-zinc-400 shrink-0">
                      {formatPodcastTimestamp(ch.startTimeSec)}
                    </span>
                  </button>
                );
              })}
            </div>
          ) : activeTab === 'transcript' ? (
            loading ? (
              <div className="py-10 flex flex-col items-center justify-center gap-2 text-zinc-400">
                <Loader2 className="w-5 h-5 text-[#EA843D] animate-spin" />
                <span className="text-xs">Loading episode transcript...</span>
              </div>
            ) : transcript.length === 0 ? (
              <div className="py-9 text-center space-y-1">
                <p className="text-sm font-semibold text-zinc-200">
                  Transcript unavailable for this episode
                </p>
                <p className="text-xs text-zinc-500">
                  The publisher&apos;s RSS feed did not include a Podcasting 2.0 transcript file.
                </p>
              </div>
            ) : (
              <div className="space-y-1.5 py-1">
                {transcript.map((cue, idx) => {
                  const isActive = idx === activeCueIdx;
                  return (
                    <button
                      key={`${cue.startSec}-${idx}`}
                      ref={isActive ? activeCueRef : undefined}
                      type="button"
                      onClick={() => onSeekMs(cue.startSec * 1000)}
                      className={`w-full flex items-start gap-3 px-3 py-2 rounded-lg text-left transition-colors cursor-pointer border ${
                        isActive
                          ? 'bg-[#EA843D]/14 border-[#EA843D]/40 text-white'
                          : 'border-transparent hover:bg-white/[0.04] text-zinc-300'
                      }`}
                    >
                      <span className="font-data tabular-nums text-[11px] text-zinc-500 pt-0.5 shrink-0">
                        {formatPodcastTimestamp(cue.startSec)}
                      </span>
                      <span className="text-xs sm:text-sm leading-relaxed">
                        {cue.speaker ? (
                          <strong className="text-zinc-100 mr-1.5">
                            {cue.speaker}:
                          </strong>
                        ) : null}
                        {cue.text}
                      </span>
                    </button>
                  );
                })}
              </div>
            )
          ) : (
            <div className="py-4 px-2 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-white/[0.035] border border-white/[0.08] p-4">
                <div className="space-y-1">
                  <p className="text-sm font-bold text-white">
                    Share a 30-second clip
                  </p>
                  <p className="text-xs text-zinc-400">
                    Window:{' '}
                    <span className="font-data tabular-nums text-zinc-200">
                      {formatPodcastTimestamp(clipStartSec)} –{' '}
                      {formatPodcastTimestamp(clipEndSec)}
                    </span>
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => void handleCreateClip()}
                  disabled={creatingClip}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#EA843D] text-black text-xs font-extrabold whitespace-nowrap shrink-0 cursor-pointer hover:bg-[#f09352] transition-colors disabled:opacity-60"
                >
                  {creatingClip ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Scissors className="w-3.5 h-3.5" />
                  )}
                  Create 30s Clip
                </button>
              </div>

              {createdClip && (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-white/[0.03] border border-[#EA843D]/35 px-3.5 py-2.5">
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-semibold text-[#F4B180] truncate">
                      Clip ready ({formatPodcastTimestamp(createdClip.startSec)} –{' '}
                      {formatPodcastTimestamp(createdClip.endSec)})
                    </p>
                    <p className="font-data text-[11px] text-zinc-400 truncate">
                      {shareUrl}
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => void handleCopyLink()}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/[0.08] hover:bg-white/[0.14] text-white text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors"
                  >
                    {copiedLink ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-emerald-400" />
                        Copied
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" />
                        Copy Link
                      </>
                    )}
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
