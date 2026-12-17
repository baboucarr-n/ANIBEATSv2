import { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Disc3, Film, Flame, Headphones, Heart, Pause, Play, Search, X } from 'lucide-react';
import {
  MODERN_RNB_ARTISTS,
  MODERN_RNB_COPY,
  MODERN_RNB_DIRECTIONS,
  MODERN_RNB_PLAYLISTS,
  type ArtistVoiceTier,
  type ModernRnbArtist,
  type ModernRnbDirection,
  type ModernRnbPlaylist,
} from '../data/beatsRoomsData';
import type { TrackPlayMode } from '../types/sonicOrb';
import type { ListenBrainzInsightsPayload } from '../types/beatsLive';
import { formatWeeklyListens, getArtistWeeklyStats } from '../utils/listenBrainzHelpers';
import { useAnibeatsLibrary } from '../context/AnibeatsLibraryContext';
import { parseSpotifyUrl } from '../utils/spotify';
import type { CuratedTrackPopInput } from './ElsewhereRoomSubsection';
import { AddToPlaylistButton } from './library/AddToPlaylistButton';

const STUDIO_HERO_ART = '/src/assets/images/modern_rnb_hero_studio_1795517065659.jpg';
const VINYL_STILL_ART = '/src/assets/images/modern_rnb_vinyl_mood_1795517065907.jpg';

interface ModernRnbSubsectionProps {
  activeSonicTrackId?: string;
  activeMode?: TrackPlayMode;
  isPlaying?: boolean;
  requestedArtistId?: string | null;
  roomPopCounts?: Record<string, number>;
  failedYoutubeIds?: string[];
  poppingTrackKey?: string | null;
  listenBrainzInsights?: ListenBrainzInsightsPayload | null;
  viewSection?: 'all' | 'shelves' | 'voices' | 'playlists';
  onPlayPlaylistInOrb?: (playlist: ModernRnbPlaylist) => void;
  onPlayTrackId?: (trackId: string) => void;
  onPlayTrackInMode?: (trackId: string, mode: TrackPlayMode) => void;
  onPopTrack?: (input: CuratedTrackPopInput) => void;
}

export function ModernRnbSubsection({
  activeSonicTrackId,
  activeMode = 'anibeats',
  isPlaying = false,
  requestedArtistId,
  roomPopCounts = {},
  failedYoutubeIds = [],
  poppingTrackKey,
  listenBrainzInsights = null,
  viewSection = 'all',
  onPlayPlaylistInOrb,
  onPlayTrackId,
  onPlayTrackInMode,
  onPopTrack,
}: ModernRnbSubsectionProps) {
  const { isSongLiked, toggleLikeSong } = useAnibeatsLibrary();
  const [selectedDirection, setSelectedDirection] = useState<'all' | ModernRnbDirection>('all');
  const [voiceFilter, setVoiceFilter] = useState<'all' | ArtistVoiceTier>('all');
  const [artistQuery, setArtistQuery] = useState('');
  const [selectedArtistId, setSelectedArtistId] = useState<string>(MODERN_RNB_ARTISTS[0].id);
  const [selectedPlaylistId, setSelectedPlaylistId] = useState<string>(MODERN_RNB_PLAYLISTS[3].id);
  const [heroImageError, setHeroImageError] = useState(false);
  const [vinylImageError, setVinylImageError] = useState(false);

  useEffect(() => {
    if (requestedArtistId) {
      setSelectedDirection('all');
      setVoiceFilter('all');
      setArtistQuery('');
      setSelectedArtistId(requestedArtistId);
    }
  }, [requestedArtistId]);

  const filteredArtists = useMemo(() => {
    const q = artistQuery.trim().toLowerCase();
    return MODERN_RNB_ARTISTS.filter((artist) => {
      const matchesDirection =
        selectedDirection === 'all' || artist.directions.includes(selectedDirection);
      const matchesTier = voiceFilter === 'all' || artist.tier === voiceFilter;
      const matchesQuery =
        !q ||
        artist.name.toLowerCase().includes(q) ||
        artist.soundProfile.toLowerCase().includes(q) ||
        artist.tierLabel.toLowerCase().includes(q);
      return matchesDirection && matchesTier && matchesQuery;
    });
  }, [artistQuery, selectedDirection, voiceFilter]);

  const activeArtist: ModernRnbArtist = useMemo(() => {
    return (
      MODERN_RNB_ARTISTS.find((a) => a.id === selectedArtistId) ??
      filteredArtists[0] ??
      MODERN_RNB_ARTISTS[0]
    );
  }, [filteredArtists, selectedArtistId]);

  const activePlaylist: ModernRnbPlaylist = useMemo(() => {
    const syncedFromOrb = MODERN_RNB_PLAYLISTS.find(
      (p) =>
        `modern-rnb-${p.id}` === activeSonicTrackId ||
        p.tracks.some((t) => t.id === activeSonicTrackId)
    );
    return (
      syncedFromOrb ??
      MODERN_RNB_PLAYLISTS.find((p) => p.id === selectedPlaylistId) ??
      MODERN_RNB_PLAYLISTS[0]
    );
  }, [activeSonicTrackId, selectedPlaylistId]);

  const parsedEmbed = useMemo(() => {
    if (!activePlaylist.spotifyEmbedUrl) return null;
    return parseSpotifyUrl(activePlaylist.spotifyEmbedUrl);
  }, [activePlaylist.spotifyEmbedUrl]);

  const isOrbSyncedToActivePlaylist = activePlaylist.tracks.some(
    (t) => t.id === activeSonicTrackId
  );

  const establishedCount = useMemo(
    () => MODERN_RNB_ARTISTS.filter((a) => a.tier === 'established').length,
    []
  );
  const newerCount = useMemo(
    () => MODERN_RNB_ARTISTS.filter((a) => a.tier === 'newer').length,
    []
  );

  return (
    <div
      id="modern-rnb"
      className="relative rounded-2xl overflow-hidden bg-[#0A0C12] text-[#F4F2EE] border border-white/10 shadow-[0_22px_58px_-26px_rgba(0,0,0,0.86)]"
    >
      {/* Full-Width Studio Artwork Header (shown in all or shelves mode) */}
      {(viewSection === 'all' || viewSection === 'shelves') && (
      <div className="relative min-h-[260px] sm:min-h-[300px] flex flex-col justify-end border-b border-white/10 bg-[#050609]">
        <div className="absolute inset-0 overflow-hidden">
          {heroImageError ? (
            <div
              className="w-full h-full flex items-center justify-center"
              style={{
                background:
                  'radial-gradient(circle at 70% 30%, rgba(234, 132, 61, 0.22), #06070A 68%)',
              }}
            >
              <Disc3 className="w-16 h-16 text-white/15" />
            </div>
          ) : (
            <img
              src={STUDIO_HERO_ART}
              alt="Softly lit nocturnal analog recording studio representing Modern R&B"
              referrerPolicy="no-referrer"
              onError={() => setHeroImageError(true)}
              className="w-full h-full object-cover object-center scale-[1.01] select-none"
            />
          )}
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-gradient-to-t from-[#0A0C12] via-[#0A0C12]/72 to-[#050609]/30"
          />
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-gradient-to-r from-[#0A0C12]/94 via-[#0A0C12]/50 to-transparent"
          />
        </div>

        <div className="relative z-10 px-6 py-7 sm:px-8 sm:py-9 max-w-3xl">
          <div className="flex flex-wrap items-center gap-2.5 text-xs font-bold tracking-[0.14em] uppercase text-[#EA843D]">
            <span>R&amp;B Room · Collection</span>
            <span aria-hidden="true">/</span>
            <span className="text-[#0EA5FF]">Contemporary &amp; Alternative</span>
          </div>

          <h3 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-white mt-2.5">
            {MODERN_RNB_COPY.collectionName}
          </h3>

          <p className="text-sm text-[#D4D1C8] leading-relaxed mt-3 max-w-2xl">
            {MODERN_RNB_COPY.description}
          </p>

          <p className="text-xs text-[#9E9B92] mt-2.5 leading-relaxed max-w-xl">
            {MODERN_RNB_COPY.separationRule}
          </p>
        </div>
      </div>
      )}

      {/* Main Content Workspace */}
      <div className="relative z-10 px-6 py-6 sm:px-8 sm:py-8 space-y-10">
        {/* Musical Direction Explorer */}
        {(viewSection === 'all' || viewSection === 'shelves') && (
        <section aria-labelledby="modern-rnb-direction-heading">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-5">
            <div>
              <p className="text-xs font-bold tracking-[0.12em] uppercase text-[#EA843D]">
                Musical Direction
              </p>
              <h4
                id="modern-rnb-direction-heading"
                className="text-2xl sm:text-3xl font-extrabold text-white mt-1"
              >
                Ten threads shaping the sound right now
              </h4>
            </div>
            {selectedDirection !== 'all' && (
              <button
                type="button"
                onClick={() => setSelectedDirection('all')}
                className="inline-flex items-center gap-1.5 min-h-[38px] px-3.5 py-1.5 rounded-xl text-xs font-medium text-[#D4D1C8] bg-[#06070A] hover:text-white border border-white/10 whitespace-nowrap shrink-0 cursor-pointer transition-colors"
              >
                <X className="w-3.5 h-3.5" />
                <span>Clear direction filter</span>
              </button>
            )}
          </div>

          <div
            className="flex flex-wrap gap-2"
            role="group"
            aria-label="Filter Modern R&B by musical direction"
          >
            <button
              type="button"
              onClick={() => setSelectedDirection('all')}
              className={`min-h-[38px] px-4 py-1.5 rounded-xl text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer transition-colors border ${
                selectedDirection === 'all'
                  ? 'bg-[#EA843D] text-[#050507] border-[#EA843D] font-semibold'
                  : 'bg-[#06070A] text-[#A8A49B] hover:text-white border-white/10 hover:border-white/25'
              }`}
            >
              All Directions
            </button>
            {MODERN_RNB_DIRECTIONS.map((dir) => {
              const active = selectedDirection === dir;
              return (
                <button
                  key={dir}
                  type="button"
                  onClick={() => setSelectedDirection(active ? 'all' : dir)}
                  className={`min-h-[38px] px-4 py-1.5 rounded-xl text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer transition-colors border ${
                    active
                      ? 'bg-[#EA843D] text-[#050507] border-[#EA843D] font-semibold'
                      : 'bg-[#06070A] text-[#A8A49B] hover:text-white border-white/10 hover:border-white/25'
                  }`}
                >
                  {dir}
                </button>
              );
            })}
          </div>
        </section>
        )}

        {viewSection === 'all' && <div className="border-t border-white/10" />}

        {/* Artists to Feature and Explore (All 25) */}
        {(viewSection === 'all' || viewSection === 'voices') && (
        <section aria-labelledby="modern-rnb-artists-heading">
          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-5 mb-6">
            <div className="max-w-2xl">
              <p className="text-xs font-bold tracking-[0.12em] uppercase text-[#EA843D]">
                Artists to Feature and Explore
              </p>
              <h4
                id="modern-rnb-artists-heading"
                className="text-2xl sm:text-3xl font-extrabold text-white mt-1"
              >
                25 Contemporary &amp; Newer Voices
              </h4>
              <p className="text-xs sm:text-sm text-[#9E9B92] mt-1.5 leading-relaxed">
                A curated balance of established modern architects and newer R&amp;B voices — filtered honestly without mislabeling seasoned artists as emerging.
              </p>
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center gap-3">
              <div
                className="inline-flex items-center p-1 rounded-xl bg-[#06070A] border border-white/10 self-start"
                role="tablist"
                aria-label="Filter artists by career stage"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={voiceFilter === 'all'}
                  onClick={() => setVoiceFilter('all')}
                  className={`px-3 py-1.5 min-h-[34px] rounded-lg text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                    voiceFilter === 'all'
                      ? 'bg-[#EA843D] text-[#050507] font-semibold'
                      : 'text-[#A8A49B] hover:text-white'
                  }`}
                >
                  All ({MODERN_RNB_ARTISTS.length})
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={voiceFilter === 'established'}
                  onClick={() => setVoiceFilter('established')}
                  className={`px-3 py-1.5 min-h-[34px] rounded-lg text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                    voiceFilter === 'established'
                      ? 'bg-[#EA843D] text-[#050507] font-semibold'
                      : 'text-[#A8A49B] hover:text-white'
                  }`}
                >
                  Established ({establishedCount})
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={voiceFilter === 'newer'}
                  onClick={() => setVoiceFilter('newer')}
                  className={`px-3 py-1.5 min-h-[34px] rounded-lg text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                    voiceFilter === 'newer'
                      ? 'bg-[#EA843D] text-[#050507] font-semibold'
                      : 'text-[#A8A49B] hover:text-white'
                  }`}
                >
                  Newer Voices ({newerCount})
                </button>
              </div>

              <div className="relative min-w-[210px]">
                <Search
                  aria-hidden="true"
                  className="w-3.5 h-3.5 text-[#8E8B84] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                />
                <input
                  type="search"
                  value={artistQuery}
                  onChange={(e) => setArtistQuery(e.target.value)}
                  placeholder="Search 25 artists..."
                  aria-label="Search Modern R&B artists"
                  className="w-full min-h-[40px] pl-9 pr-3 py-2 rounded-xl bg-[#06070A] border border-white/10 text-xs text-white placeholder:text-[#7C7971] focus:outline-none focus:border-[#EA843D]"
                />
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
            {/* Left 7 columns: Interactive 25-Artist Index Grid */}
            <div className="lg:col-span-7">
              {filteredArtists.length === 0 ? (
                <div className="rounded-2xl bg-[#06070A] border border-white/10 p-8 text-center">
                  <p className="text-sm text-[#A8A49B]">
                    No artists match the current filter combination.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedDirection('all');
                      setVoiceFilter('all');
                      setArtistQuery('');
                    }}
                    className="mt-4 min-h-[38px] px-4 py-1.5 rounded-xl text-xs font-semibold bg-[#EA843D] hover:bg-[#F39652] text-[#050507] cursor-pointer transition-colors"
                  >
                    Reset artist filters
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {filteredArtists.map((artist) => {
                    const isSelected = artist.id === activeArtist.id;
                    const lbStats = getArtistWeeklyStats(
                      artist.name,
                      listenBrainzInsights,
                      artist.id
                    );
                    const listensLabel = formatWeeklyListens(lbStats.listensThisWeek);
                    return (
                      <button
                        key={artist.id}
                        type="button"
                        onClick={() => setSelectedArtistId(artist.id)}
                        className={`text-left rounded-xl p-3.5 border transition-colors cursor-pointer ${
                          isSelected
                            ? 'bg-[#EA843D]/12 border-[#EA843D]/70 text-white'
                            : 'bg-[#06070A] border-white/10 hover:border-white/25 text-[#F4F2EE]'
                        }`}
                      >
                        <div className="flex items-baseline justify-between gap-2">
                          <div className="flex items-baseline gap-2.5 min-w-0">
                            <span
                              className={`font-data text-[11px] tabular-nums shrink-0 ${
                                isSelected ? 'text-[#EA843D]' : 'text-[#8E8B84]'
                              }`}
                            >
                              {String(artist.index).padStart(2, '0')}
                            </span>
                            <span className="text-sm font-bold truncate">
                              {artist.name}
                            </span>
                          </div>
                          <span
                            className={`text-[11px] whitespace-nowrap shrink-0 ${
                              artist.tier === 'newer'
                                ? 'text-[#0EA5FF] font-semibold'
                                : 'text-[#8E8B84]'
                            }`}
                          >
                            {artist.tier === 'newer' ? 'Newer Voice' : 'Established'}
                          </span>
                        </div>
                        <p className="text-xs mt-1.5 line-clamp-1 text-[#9E9B92]">
                          {artist.directions.join(' · ')}
                        </p>
                        {(listensLabel || lbStats.similarArtists.length > 0) && (
                          <div className="mt-1.5 space-y-0.5">
                            {listensLabel && (
                              <p className="font-data text-[11px] font-semibold text-[#F5B041] truncate">
                                🔥 {listensLabel} listens this week
                              </p>
                            )}
                            {lbStats.similarArtists.length > 0 && (
                              <p className="text-[11px] text-[#9E9B92] truncate">
                                Listeners also play: {lbStats.similarArtists.join(', ')}
                              </p>
                            )}
                          </div>
                        )}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Right 5 columns: Artist Spotlight Monograph Panel */}
            <div className="lg:col-span-5">
              <AnimatePresence mode="wait">
                <motion.aside
                  key={activeArtist.id}
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -4 }}
                  transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
                  className="h-full rounded-2xl bg-[#06070A] border border-white/10 p-6 sm:p-7 flex flex-col justify-between shadow-[0_18px_42px_-20px_rgba(0,0,0,0.8)]"
                >
                  <div>
                    <div className="flex items-center justify-between gap-3 text-xs text-[#8E8B84]">
                      <span className="font-data tabular-nums">
                        Artist {String(activeArtist.index).padStart(2, '0')} / 25
                      </span>
                      <span
                        className={
                          activeArtist.tier === 'newer'
                            ? 'text-[#0EA5FF] font-semibold'
                            : 'text-[#EA843D] font-semibold'
                        }
                      >
                        {activeArtist.tierLabel}
                      </span>
                    </div>

                    <h5 className="text-3xl sm:text-4xl font-extrabold text-white mt-3 tracking-tight">
                      {activeArtist.name}
                    </h5>

                    <p className="text-xs text-[#9E9B92] mt-2">
                      {activeArtist.directions.join(' · ')}
                    </p>

                    {(() => {
                      const spotlightStats = getArtistWeeklyStats(
                        activeArtist.name,
                        listenBrainzInsights,
                        activeArtist.id
                      );
                      const spotlightListens = formatWeeklyListens(
                        spotlightStats.listensThisWeek
                      );
                      if (!spotlightListens && spotlightStats.similarArtists.length === 0) {
                        return null;
                      }
                      return (
                        <div className="mt-3 rounded-xl bg-[#0B0D14] border border-white/10 px-3 py-2 space-y-0.5">
                          {spotlightListens && (
                            <p className="font-data text-xs font-semibold text-[#F5B041]">
                              🔥 {spotlightListens} listens this week
                            </p>
                          )}
                          {spotlightStats.similarArtists.length > 0 && (
                            <p className="text-xs text-[#B8B4AC]">
                              Listeners also play:{' '}
                              <span className="text-white font-medium">
                                {spotlightStats.similarArtists.join(', ')}
                              </span>
                            </p>
                          )}
                        </div>
                      );
                    })()}

                    <div className="mt-5 pt-5 border-t border-white/10 space-y-4">
                      <div>
                        <p className="text-[11px] font-bold uppercase tracking-wider text-[#EA843D]">
                          Sonic Texture
                        </p>
                        <p className="text-sm text-[#F4F2EE] mt-1 leading-relaxed">
                          {activeArtist.soundProfile}
                        </p>
                      </div>

                      <div>
                        <p className="text-[11px] font-bold uppercase tracking-wider text-[#0EA5FF]">
                          Why Explore
                        </p>
                        <p className="text-sm text-[#B8B4AC] mt-1 leading-relaxed">
                          {activeArtist.editorialNote}
                        </p>
                      </div>
                    </div>
                  </div>

                  <div className="mt-6 pt-5 border-t border-white/10 flex flex-wrap items-center justify-between gap-3">
                    <span className="text-xs text-[#9E9B92] inline-flex items-center gap-1.5">
                      <Headphones className="w-3.5 h-3.5 text-[#EA843D]" />
                      Play full tracks inside ANIBEATS
                    </span>
                  </div>
                </motion.aside>
              </AnimatePresence>
            </div>
          </div>
        </section>
        )}

        {viewSection === 'all' && <div className="border-t border-white/10" />}

        {/* Immersive Playlist Presentation — All 7 Preserved Links */}
        {(viewSection === 'all' || viewSection === 'playlists') && (
        <section aria-labelledby="modern-rnb-playlists-heading">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-6">
            <div className="max-w-2xl">
              <p className="text-xs font-bold tracking-[0.12em] uppercase text-[#EA843D]">
                Modern R&amp;B Playlist Research — Links Preserved
              </p>
              <h4
                id="modern-rnb-playlists-heading"
                className="text-2xl sm:text-3xl font-extrabold text-white mt-1"
              >
                Seven Curated Modern R&amp;B Destinations
              </h4>
            </div>
            <p className="text-xs text-[#8E8B84] whitespace-nowrap">
              Select a playlist to preview · 7 preserved links
            </p>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
            {/* Left 7 columns: Preserved 7 Playlist List */}
            <div className="lg:col-span-7 space-y-2.5">
              {MODERN_RNB_PLAYLISTS.map((playlist) => {
                const isSelected = playlist.id === activePlaylist.id;
                const isCurrentTrack = playlist.tracks.some(
                  (t) => t.id === activeSonicTrackId
                );
                const isThisPlaying = isCurrentTrack && isPlaying;
                return (
                  <div
                    key={playlist.id}
                    className={`rounded-xl p-4 border transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                      isSelected
                        ? 'bg-[#EA843D]/12 border-[#EA843D]/70 text-white'
                        : 'bg-[#06070A] border-white/10 hover:border-white/25 text-[#F4F2EE]'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedPlaylistId(playlist.id);
                        onPlayPlaylistInOrb?.(playlist);
                      }}
                      className="text-left flex-1 min-w-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-[#EA843D] rounded-md"
                    >
                      <div className="flex items-center gap-2 text-xs text-[#8E8B84]">
                        <span className="font-data tabular-nums font-bold text-[#EA843D]">
                          {playlist.index}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>{playlist.platform}</span>
                        {isCurrentTrack && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="font-data text-[10px] uppercase tracking-wider font-semibold text-[#0EA5FF]">
                              {isThisPlaying ? 'Playing' : 'Loaded'}
                            </span>
                          </>
                        )}
                      </div>
                      <p className="text-base font-bold text-white mt-0.5 truncate">
                        {playlist.title}
                      </p>
                      <p className="text-xs sm:text-sm mt-0.5 leading-snug text-[#9E9B92]">
                        {playlist.subtitle}
                      </p>
                    </button>

                    <div className="flex items-center gap-2 self-start sm:self-center shrink-0">
                      {playlist.tracks.some((t) =>
                        Boolean(t.mp3Url || t.youtubeVideoId || t.previewUrl)
                      ) && (
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedPlaylistId(playlist.id);
                            onPlayPlaylistInOrb?.(playlist);
                          }}
                          aria-label={isThisPlaying ? `Pause ${playlist.title}` : `Play ${playlist.title}`}
                          className={`inline-flex items-center justify-center gap-1.5 min-h-[38px] px-3.5 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap cursor-pointer transition-colors ${
                            isThisPlaying
                              ? 'bg-[#EA843D] text-[#050507]'
                              : 'bg-white/10 hover:bg-[#EA843D] text-white hover:text-[#050507]'
                          }`}
                        >
                          {isThisPlaying ? (
                            <Pause className="w-3.5 h-3.5 fill-current" />
                          ) : (
                            <Play className="w-3.5 h-3.5 fill-current" />
                          )}
                          <span>{isThisPlaying ? 'Pause' : 'Play'}</span>
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Right 5 columns: Dark Vinyl Companion Spotlight Card */}
            <div className="lg:col-span-5 flex flex-col rounded-2xl bg-[#06070A] text-[#F4F2EE] border border-white/10 overflow-hidden shadow-[0_18px_42px_-20px_rgba(0,0,0,0.85)]">
              <div className="relative h-52 overflow-hidden border-b border-white/10">
                {vinylImageError ? (
                  <div
                    className="w-full h-full flex items-center justify-center"
                    style={{
                      background:
                        'radial-gradient(circle at 60% 40%, rgba(234, 132, 61, 0.22), #06070A 75%)',
                    }}
                  >
                    <Disc3 className="w-10 h-10 text-white/20" />
                  </div>
                ) : (
                  <img
                    src={VINYL_STILL_ART}
                    alt="Dark vinyl record illuminated by warm studio lighting"
                    referrerPolicy="no-referrer"
                    onError={() => setVinylImageError(true)}
                    className="w-full h-full object-cover object-center"
                  />
                )}
                <div
                  aria-hidden="true"
                  className="absolute inset-0 bg-gradient-to-t from-[#06070A] via-[#06070A]/60 to-transparent"
                />
                <div className="absolute inset-x-0 bottom-0 p-5">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-[#EA843D]">
                    Selected Destination · {activePlaylist.platform}
                  </p>
                  <h5 className="text-2xl font-extrabold text-white mt-0.5 tracking-tight">
                    {activePlaylist.title}
                  </h5>
                </div>
              </div>

              <div className="p-5 sm:p-6 flex-1 flex flex-col justify-between gap-5">
                <div className="space-y-3">
                  <p className="text-sm text-[#D4D1C8] leading-relaxed">
                    {activePlaylist.subtitle}
                  </p>
                  {activePlaylist.previewNote && (
                    <p className="text-xs text-[#8E8B84] leading-relaxed">
                      {activePlaylist.previewNote}
                    </p>
                  )}

                  <div className="pt-3 border-t border-white/10">
                    <p className="font-data text-[10px] font-semibold uppercase tracking-wider text-[#EA843D] mb-2">
                      Songs in {activePlaylist.title} ({activePlaylist.tracks.length})
                    </p>
                    <div className="space-y-1.5">
                      {activePlaylist.tracks.map((track) => {
                        const isThisTrackActive = activeSonicTrackId === track.id;
                        const isThisTrackPlaying = isThisTrackActive && isPlaying;
                        const popCount = roomPopCounts[track.id] ?? 0;
                        const rawYt = track.youtubeVideoId?.trim();
                        const hasValidYt = Boolean(
                          rawYt &&
                            /^[A-Za-z0-9_-]{11}$/.test(rawYt) &&
                            !failedYoutubeIds.includes(rawYt)
                        );
                        const canPlayTrack = Boolean(
                          track.mp3Url || hasValidYt || track.previewUrl
                        );
                        const playModeForTrack = (mode: TrackPlayMode) => {
                          if (onPlayTrackInMode) {
                            onPlayTrackInMode(track.id, mode);
                          } else {
                            onPlayTrackId?.(track.id);
                          }
                        };
                        return (
                          <div
                            key={track.id}
                            className={`flex flex-wrap sm:flex-nowrap items-center justify-between gap-2 rounded-xl px-2.5 py-2 border transition-colors ${
                              isThisTrackActive
                                ? 'bg-[#EA843D]/12 border-[#EA843D]/70'
                                : 'bg-[#0B0D14] border-white/10 hover:border-white/25'
                            }`}
                          >
                            {canPlayTrack ? (
                              <button
                                type="button"
                                onClick={() => playModeForTrack('anibeats')}
                                className="flex items-center gap-2.5 min-w-0 flex-1 text-left cursor-pointer"
                              >
                                <span
                                  className={`w-7 h-7 rounded-full inline-flex items-center justify-center shrink-0 ${
                                    isThisTrackPlaying && activeMode === 'anibeats'
                                      ? 'bg-[#EA843D] text-[#050507]'
                                      : 'bg-white/10 text-white'
                                  }`}
                                >
                                  {isThisTrackPlaying && activeMode === 'anibeats' ? (
                                    <Pause className="w-3 h-3 fill-current" />
                                  ) : (
                                    <Play className="w-3 h-3 fill-current translate-x-[0.5px]" />
                                  )}
                                </span>
                                <div className="min-w-0">
                                  <p className="text-xs font-semibold text-white truncate">
                                    {track.title}
                                  </p>
                                  <p className="text-[11px] text-[#9E9B92] truncate">
                                    {track.artist}
                                  </p>
                                </div>
                              </button>
                            ) : (
                              <div className="flex items-center gap-2.5 min-w-0 flex-1">
                                <div className="min-w-0">
                                  <p className="text-xs font-semibold text-white truncate">
                                    {track.title}
                                  </p>
                                  <p className="text-[11px] text-[#9E9B92] truncate">
                                    {track.artist}
                                  </p>
                                </div>
                              </div>
                            )}

                            <div className="flex items-center gap-1 shrink-0">
                              {hasValidYt && (
                                <button
                                  type="button"
                                  onClick={() => playModeForTrack('video')}
                                  aria-label={`Watch ${track.title} video`}
                                  title="Watch video in ANIBEATS"
                                  className={`inline-flex items-center gap-1 px-1.5 py-1 rounded-md text-[10px] font-semibold cursor-pointer transition-colors ${
                                    isThisTrackActive && activeMode === 'video'
                                      ? 'bg-white text-[#050507]'
                                      : 'bg-white/[0.06] text-[#B8B4AC] hover:text-white'
                                  }`}
                                >
                                  <Film className="w-2.5 h-2.5" />
                                  <span>Video</span>
                                </button>
                              )}
                              {onPopTrack && (
                                <button
                                  type="button"
                                  disabled={poppingTrackKey === track.id}
                                  onClick={() =>
                                    onPopTrack({
                                      trackKey: track.id,
                                      roomKey: 'rnb',
                                      roomTitle: `R&B · ${activePlaylist.title}`,
                                      title: track.title,
                                      artist: track.artist,
                                      spotifyUrl: track.spotifyUrl,
                                      youtubeVideoId: track.youtubeVideoId,
                                      mp3Url: track.mp3Url,
                                    })
                                  }
                                  aria-label={`POP ${track.title}`}
                                  className={`inline-flex items-center gap-0.5 px-1.5 py-1 rounded-md text-[10px] font-semibold cursor-pointer transition-colors ${
                                    popCount > 0
                                      ? 'bg-[#EA843D]/20 text-[#EA843D]'
                                      : 'bg-white/[0.06] text-[#B8B4AC] hover:text-[#EA843D]'
                                  }`}
                                >
                                  <Flame className="w-2.5 h-2.5" />
                                  <span className="font-data tabular-nums">{popCount}</span>
                                </button>
                              )}
                              <AddToPlaylistButton
                                song={{
                                  songTitle: track.title,
                                  artist: track.artist,
                                  previewUrl: track.previewUrl,
                                  fullUrl: track.mp3Url,
                                }}
                                size="xs"
                              />
                              <button
                                type="button"
                                onClick={() =>
                                  void toggleLikeSong({
                                    songTitle: track.title,
                                    artist: track.artist,
                                    previewUrl: track.previewUrl,
                                    fullUrl: track.mp3Url,
                                  })
                                }
                                aria-pressed={isSongLiked(track.title, track.artist)}
                                aria-label={
                                  isSongLiked(track.title, track.artist)
                                    ? `Remove ${track.title} from liked songs`
                                    : `Like ${track.title}`
                                }
                                className={`w-7 h-7 rounded-md inline-flex items-center justify-center cursor-pointer transition-colors ${
                                  isSongLiked(track.title, track.artist)
                                    ? 'bg-[#EA843D]/15 text-[#EA843D]'
                                    : 'text-zinc-400 hover:text-white hover:bg-white/[0.06]'
                                }`}
                              >
                                <Heart
                                  className={`w-3.5 h-3.5 ${
                                    isSongLiked(track.title, track.artist) ? 'fill-current' : ''
                                  }`}
                                />
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {parsedEmbed?.canonicalUrl && (
                    <p className="text-[11px] text-[#8E8B84]">
                      Each track plays full-length inside ANIBEATS Audio, Video, or community POP.
                    </p>
                  )}
                </div>

                <div className="space-y-2.5">
                  {activePlaylist.tracks.some((t) =>
                    Boolean(t.mp3Url || t.youtubeVideoId || t.previewUrl)
                  ) && (
                    <button
                      type="button"
                      onClick={() => {
                        const activeInPlaylist = activePlaylist.tracks.find(
                          (t) => t.id === activeSonicTrackId
                        );
                        if (activeInPlaylist) {
                          onPlayTrackId?.(activeInPlaylist.id);
                        } else {
                          onPlayPlaylistInOrb?.(activePlaylist);
                        }
                      }}
                      className={`inline-flex items-center justify-center gap-2 w-full min-h-[42px] px-4 py-2 rounded-xl text-xs font-semibold cursor-pointer transition-colors ${
                        isOrbSyncedToActivePlaylist && isPlaying
                          ? 'bg-[#EA843D] text-[#050507]'
                          : 'bg-[#EA843D] text-[#050507] hover:bg-[#F39652]'
                      }`}
                    >
                      {isOrbSyncedToActivePlaylist && isPlaying ? (
                        <Pause className="w-4 h-4 fill-current" />
                      ) : (
                        <Play className="w-4 h-4 fill-current" />
                      )}
                      <span>
                        {isOrbSyncedToActivePlaylist && isPlaying
                          ? 'Playing in Bottom Player (Pause)'
                          : 'Play in Bottom Player'}
                      </span>
                    </button>
                  )}
                </div>
              </div>
            </div>
          </div>

          <div className="mt-6 rounded-xl bg-[#06070A] border border-white/10 p-4 sm:p-5">
            <p className="text-xs font-medium text-[#B8B4AC] leading-relaxed">
              <span className="text-[#EA843D] font-bold">Editorial Research Note:</span>{' '}
              {MODERN_RNB_COPY.editorialResearchNote}
            </p>
          </div>
        </section>
        )}

        <footer className="pt-4 border-t border-white/10 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-[#8E8B84]">
          <p className="font-semibold text-white">{MODERN_RNB_COPY.tagline}</p>
          <span className="font-data tabular-nums text-[#8E8B84]">
            25 Artists · 7 Playlists · 10 Directions
          </span>
        </footer>
      </div>
    </div>
  );
}
