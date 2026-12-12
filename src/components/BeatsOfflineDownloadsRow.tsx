import { Check, HardDrive, Loader2, Mic2, Music2, Pause, Play, Trash2, Wifi } from 'lucide-react';
import type { LiveBeatsSong } from '../types/beatsLive';
import type { PodcastEpisodeItem } from '../types/beatsPodcasts';
import type { JamendoTrack } from '../types/jamendo';
import {
  formatOfflineStorageUsed,
  getDaysUntilExpiry,
  offlineMusicManager,
  setHighQualityDownloadsEnabled,
  useOfflineMusicState,
  type OfflineTrackRecord,
} from '../utils/offlineMusicEngine';
import { toThumbnailCoverUrl } from '../utils/beatsClientCache';

interface BeatsOfflineDownloadsRowProps {
  isOnline: boolean;
  activeLiveSongId?: string;
  activePodcastEpisodeId?: string;
  isPlaying: boolean;
  onTogglePlayPause?: () => void;
  onPlayOfflineSong: (song: LiveBeatsSong, queue: LiveBeatsSong[]) => void;
  onPlayOfflineJamendo: (track: JamendoTrack, queue: JamendoTrack[]) => void;
  onPlayOfflinePodcast: (episode: PodcastEpisodeItem, queue: PodcastEpisodeItem[]) => void;
}

function recordToLiveSong(rec: OfflineTrackRecord): LiveBeatsSong | null {
  if (rec.liveSong) return rec.liveSong;
  if (rec.kind === 'jamendo' && rec.jamendoTrack) {
    return {
      id: rec.jamendoTrack.id,
      title: rec.jamendoTrack.title,
      artist: rec.jamendoTrack.artistName,
      cover_url: rec.coverUrl,
      room: rec.room || 'lofi',
      vibe: 'Chill',
      audio_url: rec.streamUrl128,
      sourceProvider: rec.ccSource === 'audius' ? 'audius' : 'jamendo',
      rankScore: 100,
      durationSec: rec.durationSec,
      isFreeLibraryPocket: true,
      downloadAllowed: true,
    };
  }
  return null;
}

export function BeatsOfflineDownloadsRow({
  isOnline,
  activeLiveSongId,
  activePodcastEpisodeId,
  isPlaying,
  onTogglePlayPause,
  onPlayOfflineSong,
  onPlayOfflineJamendo,
  onPlayOfflinePodcast,
}: BeatsOfflineDownloadsRowProps) {
  const vault = useOfflineMusicState();
  const tracks = vault.tracks;
  const activeQueue = vault.queue;

  if (isOnline && tracks.length === 0 && activeQueue.length === 0) {
    return null;
  }

  const playableSongs: LiveBeatsSong[] = tracks
    .map(recordToLiveSong)
    .filter((s): s is LiveBeatsSong => Boolean(s));
  const playablePodcasts: PodcastEpisodeItem[] = tracks
    .filter((t) => t.kind === 'podcast' && t.podcastEpisode)
    .map((t) => t.podcastEpisode!);

  const handlePlayRecord = (rec: OfflineTrackRecord) => {
    if (rec.kind === 'podcast' && rec.podcastEpisode) {
      onPlayOfflinePodcast(rec.podcastEpisode, playablePodcasts);
      return;
    }
    if (rec.kind === 'jamendo' && rec.jamendoTrack) {
      const jamendoQueue = tracks
        .filter((t) => t.kind === 'jamendo' && t.jamendoTrack)
        .map((t) => t.jamendoTrack!);
      onPlayOfflineJamendo(rec.jamendoTrack, jamendoQueue);
      return;
    }
    const liveSong = recordToLiveSong(rec);
    if (liveSong) {
      onPlayOfflineSong(liveSong, playableSongs);
    }
  };

  return (
    <section
      aria-label="Offline Downloads"
      className="rounded-2xl bg-[#0A0C12] border border-white/[0.08] p-4 sm:p-5 space-y-4"
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-[0.14em] text-[#EA843D]">
              <HardDrive className="w-3.5 h-3.5" />
              <span>Downloads</span>
            </span>
            <span className="font-data text-[11px] text-zinc-400 tabular-nums">
              Offline uses {formatOfflineStorageUsed(vault.totalBytes)}
            </span>
          </div>
          <h3 className="text-lg sm:text-xl font-extrabold text-white tracking-tight">
            Saved Inside ANIBEATS ({tracks.length})
          </h3>
          <p className="text-xs text-zinc-400">
            Encrypted in-app playback only · auto-clears if unplayed for 30 days.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            role="switch"
            aria-checked={vault.highQualityWifi}
            onClick={() => setHighQualityDownloadsEnabled(!vault.highQualityWifi)}
            className={`inline-flex items-center gap-2 h-9 px-3 rounded-xl border text-xs font-semibold cursor-pointer transition-colors ${
              vault.highQualityWifi
                ? 'bg-[#EA843D]/15 border-[#EA843D]/45 text-white'
                : 'bg-white/[0.04] border-white/10 text-zinc-400 hover:text-white'
            }`}
          >
            <Wifi className={`w-3.5 h-3.5 ${vault.highQualityWifi ? 'text-[#EA843D]' : ''}`} />
            <span>High Quality (256kbps WiFi)</span>
            <span
              className={`font-data text-[10px] font-bold uppercase px-1.5 py-0.5 rounded ${
                vault.highQualityWifi ? 'bg-[#EA843D] text-[#050507]' : 'bg-white/10 text-zinc-400'
              }`}
            >
              {vault.highQualityWifi ? 'ON' : 'OFF'}
            </span>
          </button>

          {playableSongs.length > 0 && (
            <button
              type="button"
              onClick={() => onPlayOfflineSong(playableSongs[0], playableSongs)}
              className="inline-flex items-center gap-1.5 h-9 px-4 rounded-xl bg-[#EA843D] hover:bg-[#F59A55] text-[#050507] text-xs font-extrabold cursor-pointer transition-colors"
            >
              <Play className="w-3.5 h-3.5 fill-current" />
              <span>Play Offline</span>
            </button>
          )}
        </div>
      </div>

      {/* Active background download queue */}
      {activeQueue.length > 0 && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
          {activeQueue.map((item) => (
            <div
              key={item.id}
              className="flex items-center gap-2.5 rounded-xl bg-white/[0.04] border border-white/[0.07] px-3 py-2"
            >
              <Loader2 className="w-4 h-4 text-[#EA843D] animate-spin shrink-0" />
              <div className="min-w-0 flex-1">
                <p className="text-xs font-bold text-white truncate">{item.title}</p>
                <div className="flex items-center justify-between gap-2 text-[11px] text-zinc-400">
                  <span className="truncate">
                    {item.isUpgrade ? 'Upgrading 256kbps' : item.status === 'encrypting' ? 'Encrypting' : 'Saving offline'}
                  </span>
                  <span className="font-data tabular-nums text-[#F5A86E]">
                    {Math.round(item.progressPct)}%
                  </span>
                </div>
                <div className="mt-1 h-1 rounded-full bg-white/10 overflow-hidden">
                  <div
                    className="h-full bg-[#EA843D] transition-all duration-200"
                    style={{ width: `${Math.max(4, Math.min(100, Math.round(item.progressPct)))}%` }}
                  />
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Offline empty state when actually offline */}
      {tracks.length === 0 && activeQueue.length === 0 ? (
        <div className="rounded-xl bg-[#050507] border border-white/[0.06] p-6 text-center space-y-1.5">
          <p className="text-sm font-bold text-white">No offline downloads yet</p>
          <p className="text-xs text-zinc-400">
            Tap Download on Creative Commons songs or podcasts when connected to save them inside ANIBEATS for offline listening.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5 md:gap-3 lg:gap-4">
          {tracks.map((rec) => {
            const isTrackActive =
              (rec.kind === 'podcast' && activePodcastEpisodeId === rec.podcastEpisode?.id) ||
              (rec.liveSong && activeLiveSongId === rec.liveSong.id) ||
              (rec.jamendoTrack && activeLiveSongId === rec.jamendoTrack.id);
            const isPlayingThis = Boolean(isTrackActive && isPlaying);
            const daysLeft = getDaysUntilExpiry(rec.expiresAt);

            return (
              <div
                key={rec.id}
                onClick={() => {
                  if (isPlayingThis && onTogglePlayPause) {
                    onTogglePlayPause();
                  } else {
                    handlePlayRecord(rec);
                  }
                }}
                className={`group flex items-center justify-between gap-3 rounded-xl p-3 h-full border cursor-pointer transition-colors ${
                  isTrackActive
                    ? 'bg-white/[0.08] border-[#EA843D]/45'
                    : 'bg-[#050507]/80 hover:bg-white/[0.05] border-white/[0.06]'
                }`}
              >
                <div className="flex items-center gap-3 min-w-0 flex-1">
                  <div className="relative w-12 h-12 rounded-lg overflow-hidden bg-[#12131A] border border-white/[0.07] shrink-0 flex items-center justify-center">
                    {rec.kind === 'podcast' ? (
                      <Mic2 className="w-4 h-4 text-zinc-600 absolute" aria-hidden="true" />
                    ) : (
                      <Music2 className="w-4 h-4 text-zinc-600 absolute" aria-hidden="true" />
                    )}
                    {rec.coverUrl && (
                      <img
                        src={toThumbnailCoverUrl(rec.coverUrl, 48) || rec.coverUrl}
                        alt={rec.title}
                        width={48}
                        height={48}
                        referrerPolicy="no-referrer"
                        onError={(e) => {
                          e.currentTarget.style.display = 'none';
                        }}
                        className="relative w-full h-full object-cover"
                      />
                    )}
                    <span
                      className={`absolute inset-0 bg-black/45 flex items-center justify-center transition-opacity ${
                        isPlayingThis ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'
                      }`}
                    >
                      {isPlayingThis ? (
                        <Pause className="w-4 h-4 text-[#EA843D] fill-current" />
                      ) : (
                        <Play className="w-4 h-4 text-white fill-current" />
                      )}
                    </span>
                  </div>

                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <Check className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                      <p className="text-[13px] font-bold text-white truncate">{rec.title}</p>
                    </div>
                    <p className="text-[11px] text-zinc-400 truncate mt-0.5">{rec.artist}</p>
                    <div className="flex items-center gap-2 mt-0.5 font-data text-[10px] text-zinc-500 tabular-nums">
                      <span className="inline-flex items-center gap-1">
                        {rec.kind === 'podcast' ? (
                          <Mic2 className="w-2.5 h-2.5 text-[#EA843D]" />
                        ) : (
                          <Music2 className="w-2.5 h-2.5 text-[#EA843D]" />
                        )}
                        {rec.bitrateKbps}k
                      </span>
                      <span>{formatOfflineStorageUsed(rec.byteSize)}</span>
                      <span>{daysLeft}d TTL</span>
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    void offlineMusicManager.removeOfflineTrack(rec.id);
                  }}
                  aria-label={`Remove ${rec.title} from offline downloads`}
                  className="w-8 h-8 rounded-lg inline-flex items-center justify-center text-zinc-500 hover:text-red-300 hover:bg-red-500/10 cursor-pointer shrink-0 transition-colors"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
