import { useMemo, useState } from 'react';
import { Film, Flame, Globe, Heart, Pause, Play } from 'lucide-react';
import {
  ELSEWHERE_ARTISTS,
  type BeatsRoomKey,
  type ElsewhereRegion,
} from '../data/beatsRoomsData';
import type { TrackPlayMode } from '../types/sonicOrb';
import type { ListenBrainzInsightsPayload } from '../types/beatsLive';
import { formatWeeklyListens, getArtistWeeklyStats } from '../utils/listenBrainzHelpers';
import { AddToPlaylistButton } from './library/AddToPlaylistButton';

export interface CuratedTrackPopInput {
  trackKey: string;
  roomKey: BeatsRoomKey;
  roomTitle: string;
  title: string;
  artist: string;
  note?: string;
  spotifyUrl?: string;
  youtubeVideoId?: string;
  mp3Url?: string;
  coverImage?: string;
}

interface ElsewhereRoomSubsectionProps {
  activeSonicTrackId: string;
  activeMode: TrackPlayMode;
  isPlaying: boolean;
  favoriteIds: string[];
  roomPopCounts: Record<string, number>;
  failedYoutubeIds?: string[];
  poppingTrackKey?: string | null;
  listenBrainzInsights?: ListenBrainzInsightsPayload | null;
  onPlayTrackInMode: (trackId: string, mode: TrackPlayMode) => void;
  onToggleFavorite: (trackId: string) => void;
  onPopTrack: (input: CuratedTrackPopInput) => void;
}

const REGION_FILTERS: Array<'All Regions' | ElsewhereRegion> = [
  'All Regions',
  'Asia & Pacific',
  'Africa',
  'Europe & UK',
  'Latin America',
  'Middle East & Diaspora',
];

function formatDurationMs(durationMs: number): string {
  const totalSec = Math.max(0, Math.floor(durationMs / 1000));
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return `${mins}:${String(secs).padStart(2, '0')}`;
}

export function ElsewhereRoomSubsection({
  activeSonicTrackId,
  activeMode,
  isPlaying,
  favoriteIds,
  roomPopCounts,
  failedYoutubeIds = [],
  poppingTrackKey,
  listenBrainzInsights = null,
  onPlayTrackInMode,
  onToggleFavorite,
  onPopTrack,
}: ElsewhereRoomSubsectionProps) {
  const [selectedRegion, setSelectedRegion] = useState<'All Regions' | ElsewhereRegion>('All Regions');

  const regionCounts = useMemo(() => {
    const map: Record<string, number> = { 'All Regions': ELSEWHERE_ARTISTS.length };
    for (const artist of ELSEWHERE_ARTISTS) {
      map[artist.region] = (map[artist.region] ?? 0) + 1;
    }
    return map;
  }, []);

  const visibleArtists = useMemo(() => {
    if (selectedRegion === 'All Regions') return ELSEWHERE_ARTISTS;
    return ELSEWHERE_ARTISTS.filter((artist) => artist.region === selectedRegion);
  }, [selectedRegion]);

  return (
    <div className="space-y-6">
      {/* Room 07 Dark Header */}
      <div className="rounded-2xl bg-[#0A0C12] border border-white/10 p-6 sm:p-8 flex flex-col lg:flex-row lg:items-end justify-between gap-6 shadow-[0_22px_54px_-24px_rgba(0,0,0,0.85)]">
        <div className="max-w-2xl">
          <div className="flex flex-wrap items-center gap-2 text-xs font-bold tracking-[0.12em] uppercase text-[#EA843D]">
            <span>07 · ELSEWHERE</span>
            <span aria-hidden="true">/</span>
            <span className="text-zinc-400">Global Sound Dispatch</span>
          </div>
          <h3 className="text-2xl sm:text-3xl font-extrabold text-white mt-2 leading-tight tracking-tight">
            Fifteen International Voices Across Borders
          </h3>
          <p className="text-sm text-zinc-400 mt-2 leading-relaxed max-w-xl">
            Curated dispatches from Tokyo, Seoul, Kinshasa, Dakar, Nairobi, Brussels, Barcelona, Rio, Mexico City, and Jerusalem — playable inside ANIBEATS or ready to POP onto the live room feed.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 shrink-0">
          <div className="text-right hidden sm:block pr-3 border-r border-white/10">
            <p className="font-data text-xs font-semibold text-white tabular-nums">
              15 Artists · 5 Regions
            </p>
            <p className="text-[11px] text-zinc-400">
              Audio · Video · POP
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              const first = visibleArtists[0] ?? ELSEWHERE_ARTISTS[0];
              if (first) onPlayTrackInMode(first.track.id, 'anibeats');
            }}
            className="inline-flex items-center gap-2 min-h-[42px] px-4 py-2 rounded-xl bg-[#EA843D] hover:bg-[#F39652] text-[#08080A] text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer transition-colors"
          >
            <Globe className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Play Dispatch</span>
          </button>
        </div>
      </div>

      {/* Interactive Region Filter Strip */}
      <div
        className="flex flex-wrap items-center gap-2"
        role="tablist"
        aria-label="Filter Elsewhere artists by region"
      >
        {REGION_FILTERS.map((region) => {
          const active = selectedRegion === region;
          return (
            <button
              key={region}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setSelectedRegion(region)}
              className={`min-h-[38px] px-3.5 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors border ${
                active
                  ? 'bg-[#EA843D] text-[#08080A] border-[#EA843D]'
                  : 'bg-[#0A0C12] text-zinc-300 hover:text-white border-white/10 hover:border-white/25'
              }`}
            >
              <span>{region}</span>
              <span className="font-data ml-1.5 opacity-80 tabular-nums">
                {regionCounts[region] ?? 0}
              </span>
            </button>
          );
        })}
      </div>

      {/* 15 International Artists Gallery */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
        {visibleArtists.map((entry) => {
          const isCurrent = activeSonicTrackId === entry.track.id;
          const isPlayingThis = isCurrent && isPlaying;
          const isSaved = favoriteIds.includes(entry.track.id);
          const popCount = roomPopCounts[entry.track.id] ?? 0;
          const isPopping = poppingTrackKey === entry.track.id;

          return (
            <article
              key={entry.id}
              className={`rounded-2xl p-5 border flex flex-col justify-between gap-4 transition-colors shadow-[0_18px_42px_-24px_rgba(0,0,0,0.85)] ${
                isCurrent
                  ? 'bg-[#121010] border-[#EA843D]/70'
                  : 'bg-[#0A0C12] border-white/10 hover:border-white/25'
              }`}
            >
              <div>
                <div className="flex items-center justify-between gap-2 text-[11px] text-zinc-400">
                  <span className="font-data font-bold text-[#EA843D] tabular-nums">
                    {entry.index} · {entry.country}
                  </span>
                  <span className="truncate">{entry.city}</span>
                </div>

                <h4 className="text-xl font-extrabold text-white mt-2 leading-tight">
                  {entry.name}
                </h4>

                <p className="text-xs font-semibold text-[#0EA5FF] mt-1">
                  {entry.genre}
                </p>

                <p className="text-xs text-zinc-400 mt-2.5 leading-relaxed">
                  {entry.editorialNote}
                </p>

                {(() => {
                  const lbStats = getArtistWeeklyStats(
                    entry.name,
                    listenBrainzInsights,
                    entry.id
                  );
                  const listensLabel = formatWeeklyListens(lbStats.listensThisWeek);
                  if (!listensLabel && lbStats.similarArtists.length === 0) return null;
                  return (
                    <div className="mt-2.5 space-y-0.5">
                      {listensLabel && (
                        <p className="font-data text-[11px] font-semibold text-[#F5B041] truncate">
                          🔥 {listensLabel} listens this week
                        </p>
                      )}
                      {lbStats.similarArtists.length > 0 && (
                        <p className="text-[11px] text-zinc-400 truncate">
                          Listeners also play: {lbStats.similarArtists.join(', ')}
                        </p>
                      )}
                    </div>
                  );
                })()}
              </div>

              <div className="pt-3.5 border-t border-white/10 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-white truncate">
                      {entry.track.title}
                    </p>
                    <p className="font-data text-[11px] text-zinc-400 tabular-nums">
                      {entry.track.artist} · {formatDurationMs(entry.track.durationMs)}
                    </p>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <AddToPlaylistButton
                      song={{
                        songTitle: entry.track.title,
                        artist: entry.track.artist,
                        previewUrl: entry.track.previewUrl,
                        fullUrl: entry.track.mp3Url,
                      }}
                      size="sm"
                    />
                    <button
                      type="button"
                      onClick={() => onToggleFavorite(entry.track.id)}
                      aria-label={isSaved ? `Remove ${entry.track.title} from saved` : `Save ${entry.track.title}`}
                      className={`w-8 h-8 rounded-lg inline-flex items-center justify-center shrink-0 cursor-pointer transition-colors ${
                        isSaved
                          ? 'bg-[#EA843D]/15 text-[#EA843D]'
                          : 'text-zinc-500 hover:text-white hover:bg-white/[0.06]'
                      }`}
                    >
                      <Heart className={`w-3.5 h-3.5 ${isSaved ? 'fill-current' : ''}`} />
                    </button>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-1.5">
                  <div className="flex items-center gap-1.5">
                    {(() => {
                      const rawYt = entry.track.youtubeVideoId?.trim();
                      const hasValidYt = Boolean(
                        rawYt &&
                          /^[A-Za-z0-9_-]{11}$/.test(rawYt) &&
                          !failedYoutubeIds.includes(rawYt)
                      );
                      const canPlayEntry = Boolean(
                        entry.track.mp3Url || hasValidYt || entry.track.previewUrl
                      );
                      return (
                        <>
                          {canPlayEntry && (
                            <button
                              type="button"
                              onClick={() => onPlayTrackInMode(entry.track.id, 'anibeats')}
                              className={`inline-flex items-center gap-1.5 min-h-[34px] px-3 py-1 rounded-lg text-[11px] font-bold whitespace-nowrap cursor-pointer transition-colors ${
                                isPlayingThis && activeMode === 'anibeats'
                                  ? 'bg-[#EA843D] text-[#08080A]'
                                  : 'bg-white text-[#08080A] hover:bg-[#EA843D]'
                              }`}
                            >
                              {isPlayingThis && activeMode === 'anibeats' ? (
                                <Pause className="w-3 h-3 fill-current" />
                              ) : (
                                <Play className="w-3 h-3 fill-current" />
                              )}
                              <span>{isPlayingThis && activeMode === 'anibeats' ? 'Pause' : 'Play'}</span>
                            </button>
                          )}

                          {hasValidYt && (
                            <button
                              type="button"
                              onClick={() => onPlayTrackInMode(entry.track.id, 'video')}
                              className={`inline-flex items-center gap-1 min-h-[34px] px-2.5 py-1 rounded-lg text-[11px] font-semibold whitespace-nowrap cursor-pointer border transition-colors ${
                                isCurrent && activeMode === 'video'
                                  ? 'bg-white text-[#08080A] border-white'
                                  : 'bg-white/[0.05] text-zinc-200 border-white/10 hover:border-white/30'
                              }`}
                            >
                              <Film className="w-3 h-3" />
                              <span>Video</span>
                            </button>
                          )}
                        </>
                      );
                    })()}
                  </div>

                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      disabled={isPopping}
                      onClick={() =>
                        onPopTrack({
                          trackKey: entry.track.id,
                          roomKey: 'elsewhere',
                          roomTitle: 'ELSEWHERE',
                          title: entry.track.title,
                          artist: entry.track.artist,
                          note: `${entry.city}, ${entry.country}`,
                          spotifyUrl: entry.track.spotifyUrl,
                          youtubeVideoId: entry.track.youtubeVideoId,
                          mp3Url: entry.track.mp3Url,
                        })
                      }
                      aria-label={`POP ${entry.track.title} by ${entry.track.artist}`}
                      className={`inline-flex items-center gap-1 min-h-[34px] px-2.5 py-1 rounded-lg text-[11px] font-bold whitespace-nowrap cursor-pointer border transition-colors ${
                        popCount > 0
                          ? 'bg-[#EA843D]/15 border-[#EA843D]/50 text-[#EA843D] hover:bg-[#EA843D] hover:text-[#08080A]'
                          : 'bg-white/[0.05] border-white/10 text-zinc-300 hover:border-[#EA843D] hover:text-[#EA843D]'
                      }`}
                    >
                      <Flame className="w-3 h-3" />
                      <span>POP</span>
                      <span className="font-data tabular-nums">{popCount}</span>
                    </button>
                  </div>
                </div>
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );
}
