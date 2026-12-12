import { useEffect, useMemo, useState } from 'react';
import { Film, Flame, Pause, Play, Search, X } from 'lucide-react';
import type { BeatsRoomKey } from '../data/beatsRoomsData';

export type YouTubeVibeTag = 'Chill' | 'Hype' | 'Soul' | 'Night Drive' | 'Golden Hour';

export interface YouTubeRoomSong {
  id: string;
  title: string;
  artist: string;
  youtubeVideoId: string;
  vibe: YouTubeVibeTag;
  year: number;
}

const VIBE_FILTERS: ('All' | YouTubeVibeTag)[] = [
  'All',
  'Chill',
  'Hype',
  'Soul',
  'Night Drive',
  'Golden Hour',
];

const VIBE_DOT_COLORS: Record<YouTubeVibeTag, string> = {
  Chill: '#38BDF8',
  Hype: '#F97316',
  Soul: '#F5B041',
  'Night Drive': '#60A5FA',
  'Golden Hour': '#FBBF24',
};

function YouTubeThumbnailCover({
  youtubeVideoId,
  alt,
}: {
  youtubeVideoId: string;
  alt: string;
}) {
  const [tier, setTier] = useState<'maxres' | 'hq' | 'mq'>('maxres');

  useEffect(() => {
    setTier('maxres');
  }, [youtubeVideoId]);

  const src =
    tier === 'maxres'
      ? `https://i.ytimg.com/vi/${encodeURIComponent(youtubeVideoId)}/maxresdefault.jpg`
      : tier === 'hq'
        ? `https://i.ytimg.com/vi/${encodeURIComponent(youtubeVideoId)}/hqdefault.jpg`
        : `https://i.ytimg.com/vi/${encodeURIComponent(youtubeVideoId)}/mqdefault.jpg`;

  return (
    <img
      src={src}
      alt={alt}
      loading="lazy"
      referrerPolicy="no-referrer"
      onError={() => {
        setTier((prev) => (prev === 'maxres' ? 'hq' : prev === 'hq' ? 'mq' : prev));
      }}
      onLoad={(e) => {
        // YouTube returns a 120x90 grey placeholder when maxresdefault does not exist
        if (tier === 'maxres' && e.currentTarget.naturalWidth <= 120) {
          setTier('hq');
        } else if (tier === 'hq' && e.currentTarget.naturalWidth <= 120) {
          setTier('mq');
        }
      }}
      className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
    />
  );
}

interface WatchOnYouTubeRoomTabProps {
  roomKey: BeatsRoomKey;
  roomLabel: string;
  songs: YouTubeRoomSong[];
  activeVideoId: string | null;
  isVideoModeActive: boolean;
  isPlaying: boolean;
  roomPopCounts: Record<string, number>;
  poppingTrackKey: string | null;
  onPlayVideo: (song: YouTubeRoomSong, queue: YouTubeRoomSong[]) => void;
  onPopSong: (song: YouTubeRoomSong) => void;
}

export function WatchOnYouTubeRoomTab({
  roomKey,
  roomLabel,
  songs,
  activeVideoId,
  isVideoModeActive,
  isPlaying,
  roomPopCounts,
  poppingTrackKey,
  onPlayVideo,
  onPopSong,
}: WatchOnYouTubeRoomTabProps) {
  const [query, setQuery] = useState('');
  const [selectedVibe, setSelectedVibe] = useState<'All' | YouTubeVibeTag>('All');

  // Reset filters cleanly when switching rooms
  useEffect(() => {
    setQuery('');
    setSelectedVibe('All');
  }, [roomKey]);

  const filteredSongs = useMemo(() => {
    const q = query.trim().toLowerCase();
    return songs.filter((song) => {
      if (selectedVibe !== 'All' && song.vibe !== selectedVibe) return false;
      if (!q) return true;
      return (
        song.title.toLowerCase().includes(q) ||
        song.artist.toLowerCase().includes(q) ||
        String(song.year).includes(q)
      );
    });
  }, [query, selectedVibe, songs]);

  const hasFilter = selectedVibe !== 'All' || query.trim().length > 0;

  return (
    <div className="space-y-4">
      {/* Search + Vibe Filter Controls + Count */}
      <div className="rounded-2xl bg-[#0A0C12] border border-white/[0.08] p-4 space-y-3.5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 min-w-0">
            <Film className="w-4 h-4 text-[#EA843D] shrink-0" />
            <h3 className="text-sm sm:text-base font-extrabold text-white truncate">
              {roomLabel} · Watch on YouTube
            </h3>
          </div>

          <span className="font-data text-xs font-semibold text-[#F5B041] bg-[#06070A] border border-white/10 px-2.5 py-1 rounded-lg tabular-nums shrink-0">
            {hasFilter
              ? `${filteredSongs.length} of ${songs.length} songs`
              : `${songs.length} songs`}
          </span>
        </div>

        <div className="flex flex-col md:flex-row md:items-center gap-3">
          {/* Local Search Bar */}
          <div className="relative flex-1 min-w-[200px]">
            <Search
              aria-hidden="true"
              className="w-3.5 h-3.5 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
            />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={`Search ${roomLabel.toLowerCase()} songs or artists...`}
              aria-label={`Search ${roomLabel} YouTube songs by title or artist`}
              className="w-full h-9 pl-9 pr-8 rounded-xl bg-[#06070A] border border-white/10 focus:border-[#EA843D] text-xs text-white placeholder:text-zinc-500 focus:outline-none [&::-webkit-search-cancel-button]:appearance-none"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery('')}
                aria-label="Clear YouTube search"
                className="absolute right-2 top-1/2 -translate-y-1/2 w-5 h-5 rounded hover:bg-white/10 text-zinc-400 hover:text-white inline-flex items-center justify-center cursor-pointer"
              >
                <X className="w-3 h-3" />
              </button>
            )}
          </div>

          {/* Local Vibe Filter Pills (filter in-tab, never redirect) */}
          <div
            className="flex items-center gap-1.5 overflow-x-auto no-scrollbar shrink-0"
            role="group"
            aria-label={`Filter ${roomLabel} YouTube songs by vibe`}
          >
            {VIBE_FILTERS.map((vibe) => {
              const active = selectedVibe === vibe;
              return (
                <button
                  key={vibe}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setSelectedVibe(vibe)}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-full text-[11px] font-semibold whitespace-nowrap shrink-0 border cursor-pointer transition-colors ${
                    active
                      ? 'bg-[#EA843D] text-[#050507] border-[#EA843D] font-bold'
                      : 'bg-[#06070A] text-zinc-300 border-white/10 hover:border-[#F5B041]/50 hover:text-white'
                  }`}
                >
                  {vibe !== 'All' && (
                    <span
                      aria-hidden="true"
                      className="w-1.5 h-1.5 rounded-full shrink-0"
                      style={{
                        backgroundColor: active ? '#050507' : VIBE_DOT_COLORS[vibe],
                      }}
                    />
                  )}
                  <span>{vibe}</span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Song Grid */}
      {filteredSongs.length === 0 ? (
        <div className="rounded-2xl bg-[#0A0C12] border border-white/[0.08] p-10 text-center space-y-3">
          <p className="text-sm font-semibold text-white">
            No matching songs in {roomLabel}.
          </p>
          <button
            type="button"
            onClick={() => {
              setQuery('');
              setSelectedVibe('All');
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-[#EA843D] text-[#050507] text-xs font-bold cursor-pointer"
          >
            Show all {songs.length} songs
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredSongs.map((song) => {
            const isCurrent =
              isVideoModeActive && activeVideoId === song.youtubeVideoId;
            const isPlayingThis = isCurrent && isPlaying;
            const popCount = roomPopCounts[song.id] ?? 0;

            return (
              <article
                key={song.id}
                className={`group rounded-2xl overflow-hidden border flex flex-col justify-between transition-colors ${
                  isCurrent
                    ? 'bg-[#140E09] border-[#EA843D]/75'
                    : 'bg-[#0A0C12] border-white/[0.08] hover:border-white/20'
                }`}
              >
                {/* 16:9 YouTube Cover Thumbnail + Bottom Gradient + Hover Play */}
                <button
                  type="button"
                  onClick={() => onPlayVideo(song, filteredSongs)}
                  aria-label={
                    isPlayingThis
                      ? `Pause ${song.title} by ${song.artist}`
                      : `Play ${song.title} by ${song.artist}`
                  }
                  className="relative aspect-video w-full bg-[#050507] overflow-hidden text-left cursor-pointer focus:outline-none block"
                >
                  <YouTubeThumbnailCover
                    youtubeVideoId={song.youtubeVideoId}
                    alt={`${song.title} by ${song.artist}`}
                  />

                  {/* Bottom gradient fade over cover */}
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#0A0C12] via-black/15 to-transparent"
                  />

                  {/* Top-left Year & NOW PLAYING pill */}
                  <div className="absolute top-2.5 left-2.5 right-2.5 flex items-center justify-between gap-2">
                    <span className="font-data text-[10px] font-bold px-2 py-0.5 rounded bg-black/75 text-zinc-200 border border-white/10 tabular-nums">
                      {song.year}
                    </span>

                    {isCurrent && (
                      <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded bg-[#EA843D] text-[#050507] font-data text-[9px] font-extrabold uppercase tracking-[0.12em]">
                        <span aria-hidden="true" className="inline-flex items-end gap-[2px] h-2.5">
                          <span
                            className={`w-[2px] rounded-full bg-[#050507] ${
                              isPlayingThis ? 'h-2.5 anibeats-eq-bar' : 'h-[3px]'
                            }`}
                          />
                          <span
                            className={`w-[2px] rounded-full bg-[#050507] ${
                              isPlayingThis ? 'h-2.5 anibeats-eq-bar' : 'h-[3px]'
                            }`}
                            style={isPlayingThis ? { animationDelay: '0.14s' } : undefined}
                          />
                          <span
                            className={`w-[2px] rounded-full bg-[#050507] ${
                              isPlayingThis ? 'h-2.5 anibeats-eq-bar' : 'h-[3px]'
                            }`}
                            style={isPlayingThis ? { animationDelay: '0.06s' } : undefined}
                          />
                        </span>
                        <span>{isPlayingThis ? 'PLAYING' : 'LOADED'}</span>
                      </span>
                    )}
                  </div>

                  {/* Play button floating on cover on hover (or when active) */}
                  <span
                    className={`absolute bottom-2.5 right-2.5 w-10 h-10 rounded-full bg-[#EA843D] hover:bg-[#F59A55] text-[#050507] inline-flex items-center justify-center shadow-lg transition-all duration-200 ${
                      isCurrent
                        ? 'opacity-100 scale-100'
                        : 'opacity-0 translate-y-1 group-hover:opacity-100 group-hover:translate-y-0'
                    }`}
                  >
                    {isPlayingThis ? (
                      <Pause className="w-4 h-4 fill-current" />
                    ) : (
                      <Play className="w-4 h-4 fill-current translate-x-[1px]" />
                    )}
                  </span>
                </button>

                {/* Card Details */}
                <div className="p-3.5 flex flex-col justify-between gap-3 flex-1">
                  <div className="min-w-0">
                    <h4 className="text-sm font-bold text-white leading-snug truncate">
                      {song.title}
                    </h4>
                    <p className="text-xs text-zinc-400 truncate mt-1">
                      {song.artist}
                    </p>
                  </div>

                  <div className="flex items-center justify-between gap-2 pt-2 border-t border-white/[0.07]">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[#06070A] border border-white/10 text-[10px] font-semibold text-zinc-300 truncate">
                        <span
                          aria-hidden="true"
                          className="w-1.5 h-1.5 rounded-full shrink-0"
                          style={{ backgroundColor: VIBE_DOT_COLORS[song.vibe] }}
                        />
                        <span>{song.vibe}</span>
                      </span>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        disabled={poppingTrackKey === song.id}
                        onClick={() => onPopSong(song)}
                        aria-label={`POP ${song.title}`}
                        className="inline-flex items-center gap-1 h-7 px-2 rounded-lg bg-white/[0.04] hover:bg-[#EA843D]/15 border border-white/10 hover:border-[#EA843D]/50 text-[10px] font-bold text-[#EA843D] cursor-pointer transition-colors"
                      >
                        <Flame className="w-3 h-3" />
                        <span className="font-data tabular-nums">{popCount}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => onPlayVideo(song, filteredSongs)}
                        className={`inline-flex items-center gap-1 h-7 px-2.5 rounded-lg text-[11px] font-bold cursor-pointer transition-colors ${
                          isCurrent
                            ? 'bg-[#EA843D] text-[#050507]'
                            : 'bg-white/[0.06] hover:bg-[#EA843D] text-white hover:text-[#050507] border border-white/10 hover:border-[#EA843D]'
                        }`}
                      >
                        {isPlayingThis ? (
                          <Pause className="w-3 h-3 fill-current" />
                        ) : (
                          <Play className="w-3 h-3 fill-current" />
                        )}
                        <span>{isPlayingThis ? 'Playing' : 'Play'}</span>
                      </button>
                    </div>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
