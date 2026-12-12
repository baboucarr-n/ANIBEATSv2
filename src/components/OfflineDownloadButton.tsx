import { Check, Download, Loader2, Play, Sparkles, X } from 'lucide-react';
import type { LiveBeatsSong } from '../types/beatsLive';
import type { PodcastEpisodeItem } from '../types/beatsPodcasts';
import type { AudiobookChapter, AudiobookSummary } from '../types/audiobooks';
import type { JamendoTrack } from '../types/jamendo';
import {
  buildSongLookupKey,
  getAudiobookOfflineTargetKey,
  getJamendoOfflineTargetKey,
  getLiveSongOfflineTargetKey,
  getPodcastOfflineTargetKey,
  offlineMusicManager,
  useOfflineMusicState,
} from '../utils/offlineMusicEngine';

type OfflineDownloadTarget =
  | { kind: 'song'; song: LiveBeatsSong }
  | { kind: 'jamendo'; track: JamendoTrack }
  | { kind: 'podcast'; episode: PodcastEpisodeItem }
  | { kind: 'audiobook'; book: AudiobookSummary; chapter: AudiobookChapter };

interface OfflineDownloadButtonProps {
  target: OfflineDownloadTarget;
  compact?: boolean;
  darkSurface?: boolean;
  onPlayCcTrack?: (ccTrack: LiveBeatsSong) => void;
  className?: string;
}

export function OfflineDownloadButton({
  target,
  compact = false,
  darkSurface = true,
  onPlayCcTrack,
  className = '',
}: OfflineDownloadButtonProps) {
  const vault = useOfflineMusicState();

  const targetKey =
    target.kind === 'song'
      ? getLiveSongOfflineTargetKey(target.song)
      : target.kind === 'jamendo'
      ? getJamendoOfflineTargetKey(target.track)
      : target.kind === 'audiobook'
      ? getAudiobookOfflineTargetKey(target.chapter)
      : getPodcastOfflineTargetKey(target.episode);

  const extraKeys =
    target.kind === 'song'
      ? [buildSongLookupKey(target.song.title, target.song.artist), target.song.id].filter(Boolean)
      : target.kind === 'jamendo'
      ? [buildSongLookupKey(target.track.title, target.track.artistName), target.track.id].filter(Boolean)
      : target.kind === 'audiobook'
      ? [target.chapter.id]
      : [target.episode.id];

  const isDownloaded = vault.tracks.some(
    (t) =>
      t.id === targetKey ||
      extraKeys.some((k) => t.id === k || t.lookupKeys?.includes(k))
  );

  const queueItem = vault.queue.find(
    (q) =>
      !q.isUpgrade &&
      (q.targetKey === targetKey || extraKeys.includes(q.targetKey))
  );

  const unavailable = vault.unavailableByKey[targetKey] ?? null;
  const labelTitle =
    target.kind === 'song'
      ? target.song.title
      : target.kind === 'jamendo'
      ? target.track.title
      : target.kind === 'audiobook'
      ? `${target.book.title} · ${target.chapter.title}`
      : target.episode.title;

  const triggerDownload = () => {
    if (isDownloaded || queueItem) return;
    if (target.kind === 'song') {
      void offlineMusicManager.downloadLiveSong(target.song, 1);
    } else if (target.kind === 'jamendo') {
      void offlineMusicManager.downloadJamendoTrack(target.track, 1);
    } else if (target.kind === 'audiobook') {
      void offlineMusicManager.downloadAudiobookChapter(target.book, target.chapter, 1);
    } else {
      void offlineMusicManager.downloadPodcastEpisode(target.episode, 1);
    }
  };

  const handlePlayCc = (ccTrack: LiveBeatsSong) => {
    offlineMusicManager.clearUnavailableNotice(targetKey);
    if (onPlayCcTrack) {
      onPlayCcTrack(ccTrack);
      return;
    }
    if (typeof window !== 'undefined') {
      window.dispatchEvent(
        new CustomEvent('anibeats:play-live-song', { detail: { song: ccTrack } })
      );
    }
  };

  if (unavailable) {
    return (
      <div
        onClick={(e) => e.stopPropagation()}
        className={`relative inline-flex items-center gap-1.5 rounded-xl bg-[#11131B] border border-amber-500/30 px-2.5 py-1.5 text-[11px] text-amber-200 ${className}`}
      >
        <span className="truncate max-w-[180px] sm:max-w-[230px]" title={unavailable.message}>
          {unavailable.message}
        </span>
        {unavailable.similarCcTrack && (
          <>
            <button
              type="button"
              onClick={() => handlePlayCc(unavailable.similarCcTrack!)}
              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[#EA843D] hover:bg-[#F59A55] text-[#050507] text-[10px] font-extrabold whitespace-nowrap cursor-pointer"
            >
              <Play className="w-2.5 h-2.5 fill-current" />
              <span>Try CC</span>
            </button>
            <button
              type="button"
              onClick={() => {
                const cc = unavailable.similarCcTrack!;
                offlineMusicManager.clearUnavailableNotice(targetKey);
                void offlineMusicManager.downloadLiveSong(cc, 1);
              }}
              aria-label={`Download Creative Commons track ${unavailable.similarCcTrack.title}`}
              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-white/[0.08] hover:bg-white/[0.14] text-white text-[10px] font-semibold whitespace-nowrap cursor-pointer"
            >
              <Sparkles className="w-2.5 h-2.5 text-[#EA843D]" />
              <span>Save CC</span>
            </button>
          </>
        )}
        <button
          type="button"
          onClick={() => offlineMusicManager.clearUnavailableNotice(targetKey)}
          aria-label="Dismiss offline notice"
          className="text-zinc-400 hover:text-white cursor-pointer p-0.5"
        >
          <X className="w-3 h-3" />
        </button>
      </div>
    );
  }

  if (isDownloaded) {
    return (
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          void offlineMusicManager.removeOfflineTrack(targetKey);
        }}
        title={`${labelTitle} is saved inside ANIBEATS. Click to remove offline copy.`}
        aria-label={`${labelTitle} downloaded inside ANIBEATS`}
        className={`inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/35 bg-emerald-500/12 text-emerald-300 hover:bg-emerald-500/20 font-semibold whitespace-nowrap cursor-pointer transition-colors ${
          compact ? 'h-8 px-2 text-[11px]' : 'min-h-[34px] px-3 py-1 text-xs'
        } ${className}`}
      >
        <Check className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
        {!compact && <span>Downloaded</span>}
      </button>
    );
  }

  if (queueItem) {
    const pct = Math.max(1, Math.min(99, Math.round(queueItem.progressPct || 0)));
    return (
      <span
        onClick={(e) => e.stopPropagation()}
        aria-label={`Downloading ${labelTitle} ${pct}%`}
        className={`inline-flex items-center gap-1.5 rounded-lg border border-[#EA843D]/40 bg-[#EA843D]/12 text-[#F5A86E] font-data tabular-nums whitespace-nowrap ${
          compact ? 'h-8 px-2 text-[11px]' : 'min-h-[34px] px-3 py-1 text-xs'
        } ${className}`}
      >
        <Loader2 className="w-3.5 h-3.5 animate-spin text-[#EA843D] shrink-0" />
        <span>{compact ? `${pct}%` : `Downloading... ${pct}%`}</span>
      </span>
    );
  }

  return (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation();
        triggerDownload();
      }}
      aria-label={`Download ${labelTitle} for offline listening inside ANIBEATS`}
      title="Save inside ANIBEATS for offline listening"
      className={`inline-flex items-center gap-1.5 rounded-lg border font-semibold whitespace-nowrap cursor-pointer transition-colors ${
        darkSurface
          ? 'bg-white/[0.05] hover:bg-white/[0.11] border-white/10 text-zinc-200 hover:text-white'
          : 'bg-[#06070A] hover:bg-white/10 border-white/12 text-white'
      } ${
        compact ? 'h-8 px-2 text-[11px]' : 'min-h-[34px] px-3 py-1 text-xs'
      } ${className}`}
    >
      <Download className="w-3.5 h-3.5 text-[#EA843D] shrink-0" />
      {!compact && <span>Download</span>}
    </button>
  );
}
