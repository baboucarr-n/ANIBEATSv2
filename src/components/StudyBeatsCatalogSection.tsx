import {
  useCallback,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type FormEvent,
} from 'react';
import {
  Disc3,
  Flame,
  Link2,
  Loader2,
  Music2,
  Pause,
  Play,
  Plus,
  Search,
  ThumbsUp,
  Upload,
  X,
} from 'lucide-react';
import type { SonicTrackItem } from '../types/sonicOrb';
import {
  getYouTubeThumbnailUrl,
  STUDY_CATALOG_CATEGORIES,
  type StudyCatalogCategory,
  type StudyCatalogItem,
  type StudyCatalogSource,
} from '../data/studyBeatsCatalogData';
import { extractYouTubeMedia } from '../utils/youtubeIframeApi';
import { parseSpotifyUrl } from '../utils/spotify';
import { fetchSpotifyOembedMetadata } from '../utils/spotifyEmbedApi';

export interface CurrentAnibeatsListening {
  id: string;
  title: string;
  artist: string;
  artworkUrl?: string;
  mp3Url?: string;
  spotifyUrl?: string;
  youtubeVideoId?: string;
}

interface StudyBeatsCatalogSectionProps {
  items: StudyCatalogItem[];
  activeCatalogItemId: string | null;
  isPlayerPlaying: boolean;
  anibeatsTracks: SonicTrackItem[];
  currentAnibeatsTrack?: CurrentAnibeatsListening | null;
  selfName: string;
  onPlayItem: (item: StudyCatalogItem) => void;
  onVibeItem: (itemId: string) => void;
  onYeetItem: (itemId: string) => void;
  onAddItem: (
    newItem: Omit<StudyCatalogItem, 'id' | 'vibeCount' | 'yeetCount'>
  ) => void;
}

type AddComposerMode = 'youtube' | 'mp3' | 'spotify' | 'anibeats' | null;

function CatalogCoverArt({
  coverUrl,
  title,
  source,
}: {
  coverUrl?: string;
  title: string;
  source: StudyCatalogSource;
}) {
  const [failed, setFailed] = useState(false);

  const fallbackBg =
    source === 'Spotify'
      ? 'from-[#18382C] to-[#101C26]'
      : source === 'MP3'
        ? 'from-[#28364A] to-[#121B26]'
        : source === 'ANIBEATS'
          ? 'from-[#233845] to-[#111A25]'
          : 'from-[#1B2C3E] to-[#0F1824]';

  if (!coverUrl || failed) {
    return (
      <div
        aria-hidden="true"
        className={`w-full aspect-video rounded-xl bg-gradient-to-br ${fallbackBg} border border-[#8BA6BE]/[0.12] flex items-center justify-center shrink-0`}
      >
        {source === 'MP3' ? (
          <Disc3 className="w-5 h-5 text-[#9BB4C7]" />
        ) : (
          <Music2 className="w-5 h-5 text-[#9BB4C7]" />
        )}
      </div>
    );
  }

  return (
    <div className="w-full aspect-video rounded-xl overflow-hidden bg-[#152130] border border-[#8BA6BE]/[0.12] shrink-0">
      <img
        src={coverUrl}
        alt={`${title} cover`}
        referrerPolicy="no-referrer"
        loading="lazy"
        onError={() => setFailed(true)}
        className="w-full h-full object-cover opacity-90 block"
      />
    </div>
  );
}

function getSourceBadgeStyle(source: StudyCatalogSource): string {
  switch (source) {
    case 'Spotify':
      return 'bg-[#1A332B]/80 text-[#9AD3B6] border-[#4B9B76]/25';
    case 'MP3':
      return 'bg-[#202E3F]/80 text-[#B8CDE2] border-[#7B9BB8]/25';
    case 'ANIBEATS':
      return 'bg-[#1D353C]/85 text-[#9BD2D8] border-[#6BAEB6]/30';
    case 'YouTube':
    default:
      return 'bg-[#1B2534]/85 text-[#C6D1DC] border-[#8BA6BE]/[0.16]';
  }
}

export function StudyBeatsCatalogSection({
  items,
  activeCatalogItemId,
  isPlayerPlaying,
  anibeatsTracks,
  currentAnibeatsTrack,
  selfName,
  onPlayItem,
  onVibeItem,
  onYeetItem,
  onAddItem,
}: StudyBeatsCatalogSectionProps) {
  const [selectedCategory, setSelectedCategory] = useState<'All' | StudyCatalogCategory>(
    'All'
  );
  const [searchQuery, setSearchQuery] = useState('');
  const [addMode, setAddMode] = useState<AddComposerMode>(null);
  const [addCategory, setAddCategory] = useState<StudyCatalogCategory>('Lofi');
  const [addError, setAddError] = useState<string | null>(null);
  const [addSubmitting, setAddSubmitting] = useState(false);

  // Add YouTube state
  const [ytInput, setYtInput] = useState('');
  const [ytCustomTitle, setYtCustomTitle] = useState('');

  // Upload MP3 state
  const [mp3File, setMp3File] = useState<File | null>(null);
  const [mp3Title, setMp3Title] = useState('');
  const [mp3Artist, setMp3Artist] = useState('');
  const mp3FileInputRef = useRef<HTMLInputElement | null>(null);

  // Add Spotify state
  const [spotifyInput, setSpotifyInput] = useState('');
  const [spotifyTitle, setSpotifyTitle] = useState('');

  // Add from ANIBEATS filter state
  const [anibeatsSearch, setAnibeatsSearch] = useState('');

  const topStudyBeats = useMemo(() => {
    return [...items]
      .sort((a, b) => {
        if (b.vibeCount !== a.vibeCount) return b.vibeCount - a.vibeCount;
        return a.yeetCount - b.yeetCount;
      })
      .slice(0, 3);
  }, [items]);

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return items.filter((item) => {
      if (selectedCategory !== 'All' && item.category !== selectedCategory) {
        return false;
      }
      if (!q) return true;
      return (
        item.title.toLowerCase().includes(q) ||
        item.artist.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q) ||
        item.source.toLowerCase().includes(q)
      );
    });
  }, [items, searchQuery, selectedCategory]);

  const groupedCategories = useMemo(() => {
    const categoriesToShow =
      selectedCategory === 'All' ? STUDY_CATALOG_CATEGORIES : [selectedCategory];

    return categoriesToShow
      .map((category) => {
        const groupItems = filteredItems
          .filter((item) => item.category === category)
          .sort((a, b) => b.vibeCount - a.vibeCount);
        return { category, items: groupItems };
      })
      .filter((group) => group.items.length > 0);
  }, [filteredItems, selectedCategory]);

  const filteredAnibeatsTracks = useMemo(() => {
    const q = anibeatsSearch.trim().toLowerCase();
    const list = q
      ? anibeatsTracks.filter(
          (t) =>
            t.title.toLowerCase().includes(q) ||
            t.artist.toLowerCase().includes(q) ||
            t.roomLabel.toLowerCase().includes(q)
        )
      : anibeatsTracks;
    return list.slice(0, 24);
  }, [anibeatsSearch, anibeatsTracks]);

  const toggleAddMode = useCallback((mode: Exclude<AddComposerMode, null>) => {
    setAddError(null);
    setAddMode((prev) => (prev === mode ? null : mode));
  }, []);

  const handleYouTubeSubmit = useCallback(
    async (e: FormEvent) => {
      e.preventDefault();
      setAddError(null);
      const parsed = extractYouTubeMedia(ytInput);
      if (!parsed) {
        setAddError('Paste a valid YouTube video or playlist link.');
        return;
      }

      setAddSubmitting(true);
      let resolvedTitle = ytCustomTitle.trim();
      let resolvedAuthor = selfName;

      if (!resolvedTitle) {
        const lookupUrl = parsed.videoId
          ? `https://www.youtube.com/watch?v=${parsed.videoId}`
          : `https://www.youtube.com/playlist?list=${parsed.playlistId}`;
        try {
          const res = await fetch(
            `https://www.youtube.com/oembed?url=${encodeURIComponent(lookupUrl)}&format=json`
          );
          if (res.ok) {
            const json = (await res.json()) as {
              title?: string;
              author_name?: string;
            };
            if (json.title?.trim()) resolvedTitle = json.title.trim();
            if (json.author_name?.trim()) resolvedAuthor = json.author_name.trim();
          }
        } catch {
          // fallback cleanly if offline
        }
      }

      if (!resolvedTitle) {
        resolvedTitle = parsed.playlistId
          ? `YouTube Study Playlist (${parsed.playlistId.slice(0, 8)})`
          : `YouTube Study Mix (${parsed.videoId})`;
      }

      onAddItem({
        title: resolvedTitle.slice(0, 96),
        artist: resolvedAuthor.slice(0, 64),
        category: addCategory,
        source: 'YouTube',
        videoId: parsed.videoId,
        playlistId: parsed.playlistId,
        coverUrl: getYouTubeThumbnailUrl(parsed.videoId),
        addedBy: selfName,
        isUserAdded: true,
      });

      setYtInput('');
      setYtCustomTitle('');
      setAddSubmitting(false);
      setAddMode(null);
    },
    [addCategory, onAddItem, selfName, ytCustomTitle, ytInput]
  );

  const handleMp3FileChange = useCallback(
    (e: ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0] ?? null;
      setMp3File(file);
      setAddError(null);
      if (file && !mp3Title.trim()) {
        const cleaned = file.name.replace(/\.[^/.]+$/, '').replace(/[_-]+/g, ' ').trim();
        setMp3Title(cleaned.slice(0, 80));
      }
    },
    [mp3Title]
  );

  const handleMp3Submit = useCallback(
    (e: FormEvent) => {
      e.preventDefault();
      setAddError(null);
      if (!mp3File) {
        setAddError('Choose an MP3 audio file to upload.');
        return;
      }
      const cleanTitle =
        mp3Title.trim() ||
        mp3File.name.replace(/\.[^/.]+$/, '').trim() ||
        'Uploaded Study Track';
      const cleanArtist = mp3Artist.trim() || selfName;
      const objectUrl = URL.createObjectURL(mp3File);

      onAddItem({
        title: cleanTitle.slice(0, 96),
        artist: cleanArtist.slice(0, 64),
        category: addCategory,
        source: 'MP3',
        mp3Url: objectUrl,
        addedBy: selfName,
        isUserAdded: true,
      });

      setMp3File(null);
      setMp3Title('');
      setMp3Artist('');
      if (mp3FileInputRef.current) mp3FileInputRef.current.value = '';
      setAddMode(null);
    },
    [addCategory, mp3Artist, mp3File, mp3Title, onAddItem, selfName]
  );

  const handleSpotifySubmit = useCallback(
    async (e: FormEvent) => {
      e.preventDefault();
      setAddError(null);
      const parsed = parseSpotifyUrl(spotifyInput);
      if (!parsed.valid || !parsed.embedUrl || !parsed.canonicalUrl) {
        setAddError('Paste a valid Spotify playlist, album, or track link.');
        return;
      }

      setAddSubmitting(true);
      let resolvedTitle = spotifyTitle.trim();
      let coverUrl: string | undefined;

      try {
        const meta = await fetchSpotifyOembedMetadata(parsed.canonicalUrl);
        if (!resolvedTitle && meta?.title) resolvedTitle = meta.title;
        if (meta?.thumbnailUrl) coverUrl = meta.thumbnailUrl;
      } catch {
        // use fallback title cleanly
      }

      if (!resolvedTitle) {
        resolvedTitle = `Spotify Study ${
          parsed.type === 'playlist' ? 'Playlist' : 'Track'
        }`;
      }

      onAddItem({
        title: resolvedTitle.slice(0, 96),
        artist: 'Spotify Study Embed',
        category: addCategory,
        source: 'Spotify',
        spotifyUrl: parsed.canonicalUrl,
        spotifyEmbedUrl: parsed.embedUrl,
        coverUrl,
        addedBy: selfName,
        isUserAdded: true,
      });

      setSpotifyInput('');
      setSpotifyTitle('');
      setAddSubmitting(false);
      setAddMode(null);
    },
    [addCategory, onAddItem, selfName, spotifyInput, spotifyTitle]
  );

  const handleAddAnibeatsTrack = useCallback(
    (track: {
      title: string;
      artist: string;
      artworkUrl?: string;
      mp3Url?: string;
      spotifyUrl?: string;
      youtubeVideoId?: string;
    }) => {
      const parsedSpotify = track.spotifyUrl ? parseSpotifyUrl(track.spotifyUrl) : null;
      onAddItem({
        title: track.title.slice(0, 96),
        artist: track.artist.slice(0, 64),
        category: addCategory,
        source: 'ANIBEATS',
        coverUrl: track.artworkUrl || getYouTubeThumbnailUrl(track.youtubeVideoId),
        mp3Url: track.mp3Url || undefined,
        videoId: track.youtubeVideoId || undefined,
        spotifyUrl: parsedSpotify?.valid ? parsedSpotify.canonicalUrl || undefined : undefined,
        spotifyEmbedUrl: parsedSpotify?.valid ? parsedSpotify.embedUrl || undefined : undefined,
        addedBy: selfName,
        isUserAdded: true,
      });
      setAddMode(null);
      setAnibeatsSearch('');
    },
    [addCategory, onAddItem, selfName]
  );

  const renderCatalogCard = (item: StudyCatalogItem, rankIndex?: number) => {
    const isPlayingThis = activeCatalogItemId === item.id;
    return (
      <article
        key={rankIndex !== undefined ? `top-${item.id}` : item.id}
        className={`min-w-0 overflow-hidden rounded-2xl border p-3 flex flex-col justify-between gap-2.5 transition-colors ${
          isPlayingThis
            ? 'bg-[#4E8E96]/[0.15] border-[#6BAEB6]/35'
            : 'bg-[#0D151F]/62 border-[#8BA6BE]/[0.1] hover:bg-[#15202E]/70'
        }`}
      >
        {/* Top-to-Bottom Content: Cover Image -> Title -> Source Badge (+ Playing Pill) */}
        <div className="flex flex-col gap-2 min-w-0">
          <CatalogCoverArt
            coverUrl={item.coverUrl}
            title={item.title}
            source={item.source}
          />

          <div className="min-w-0 space-y-1">
            <h3 className="text-xs font-medium text-[#EAE5DB] leading-snug line-clamp-2 break-words">
              {item.title}
            </h3>
            <p className="text-[10.5px] text-[#95A5B4] truncate">
              {item.artist}
              {item.isUserAdded ? ` · ${item.addedBy}` : ''}
            </p>
          </div>

          <div className="flex items-center justify-between gap-1.5 min-w-0 flex-wrap">
            <span
              className={`inline-flex items-center px-2 py-0.5 rounded-md border text-[10px] font-medium whitespace-nowrap ${getSourceBadgeStyle(
                item.source
              )}`}
            >
              {item.source}
            </span>

            {isPlayingThis ? (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#4E8E96]/25 border border-[#6BAEB6]/32 text-[10px] font-medium text-[#D8F0EE] whitespace-nowrap">
                <span
                  aria-hidden="true"
                  className="w-1.5 h-1.5 rounded-full bg-emerald-400/90 shrink-0"
                />
                <span>Playing</span>
              </span>
            ) : rankIndex !== undefined ? (
              <span className="font-data text-[10px] text-[#8AC1C7] tabular-nums whitespace-nowrap">
                #{rankIndex + 1} Top
              </span>
            ) : (
              <span className="text-[10px] text-[#7D8F9E] truncate">
                {item.category}
              </span>
            )}
          </div>
        </div>

        {/* Bottom Controls: Equal-size soft VIBE & YEET + Small Centered Play Button */}
        <div className="pt-2 border-t border-[#8BA6BE]/[0.08] flex flex-col items-center gap-1.5 min-w-0">
          <div className="w-full grid grid-cols-2 gap-1.5">
            <button
              type="button"
              onClick={() => onVibeItem(item.id)}
              aria-label={`Vibe ${item.title}`}
              className="h-7 px-1.5 rounded-full bg-[#4E8E96]/16 hover:bg-[#4E8E96]/28 border border-[#6BAEB6]/24 text-[10px] font-medium text-[#DCECEE] inline-flex items-center justify-center gap-1 whitespace-nowrap min-w-0 cursor-pointer transition-colors tabular-nums"
            >
              <ThumbsUp className="w-2.5 h-2.5 text-[#8AC1C7] shrink-0" aria-hidden="true" />
              <span>VIBE</span>
              <span className="text-[#B7DCDE]">{item.vibeCount}</span>
            </button>

            <button
              type="button"
              onClick={() => onYeetItem(item.id)}
              aria-label={`Yeet ${item.title}`}
              className="h-7 px-1.5 rounded-full bg-[#182433]/72 hover:bg-[#223245]/88 border border-[#8BA6BE]/[0.14] text-[10px] font-medium text-[#A9B7C4] hover:text-[#EAE5DB] inline-flex items-center justify-center gap-1 whitespace-nowrap min-w-0 cursor-pointer transition-colors tabular-nums"
            >
              <Flame className="w-2.5 h-2.5 text-[#95A5B4] shrink-0" aria-hidden="true" />
              <span>YEET</span>
              <span>{item.yeetCount}</span>
            </button>
          </div>

          <button
            type="button"
            onClick={() => onPlayItem(item)}
            className={`inline-flex items-center justify-center gap-1 h-7 px-4 rounded-full text-[10.5px] font-medium whitespace-nowrap cursor-pointer transition-colors ${
              isPlayingThis
                ? 'bg-[#4E8E96]/30 border border-[#6BAEB6]/38 text-[#EAE5DB]'
                : 'bg-[#192534]/85 hover:bg-[#223246] border border-[#8BA6BE]/[0.16] text-[#EAE5DB]'
            }`}
          >
            {isPlayingThis && isPlayerPlaying ? (
              <Pause className="w-2.5 h-2.5 fill-current shrink-0" aria-hidden="true" />
            ) : (
              <Play className="w-2.5 h-2.5 fill-current shrink-0" aria-hidden="true" />
            )}
            <span>{isPlayingThis ? 'Playing' : 'Play'}</span>
          </button>
        </div>
      </article>
    );
  };

  return (
    <section
      aria-labelledby="study-beats-catalog-heading"
      className="rounded-3xl bg-[#111A25]/66 border border-[#8BA6BE]/[0.12] p-5 sm:p-6 space-y-6"
    >
      {/* Catalog Header & 4 Ways to Add Music */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h2
            id="study-beats-catalog-heading"
            className="text-sm font-medium text-[#EAE5DB]"
          >
            Study Beats Catalog
          </h2>
          <p className="text-[11px] text-[#95A5B4] mt-0.5 tabular-nums">
            {items.length} study playlists &amp; mixes · VIBE your favorites to raise them to Top Study Beats
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => toggleAddMode('youtube')}
            className={`inline-flex items-center gap-1.5 min-h-[34px] px-3.5 py-1.5 rounded-full border text-[11px] font-medium whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
              addMode === 'youtube'
                ? 'bg-[#4E8E96]/30 border-[#6BAEB6]/40 text-[#EAE5DB]'
                : 'bg-[#162230]/80 hover:bg-[#1E2E40] border-[#8BA6BE]/[0.16] text-[#D7E0E8]'
            }`}
          >
            <Plus className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Add YouTube</span>
          </button>

          <button
            type="button"
            onClick={() => toggleAddMode('mp3')}
            className={`inline-flex items-center gap-1.5 min-h-[34px] px-3.5 py-1.5 rounded-full border text-[11px] font-medium whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
              addMode === 'mp3'
                ? 'bg-[#4E8E96]/30 border-[#6BAEB6]/40 text-[#EAE5DB]'
                : 'bg-[#162230]/80 hover:bg-[#1E2E40] border-[#8BA6BE]/[0.16] text-[#D7E0E8]'
            }`}
          >
            <Upload className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Upload MP3</span>
          </button>

          <button
            type="button"
            onClick={() => toggleAddMode('spotify')}
            className={`inline-flex items-center gap-1.5 min-h-[34px] px-3.5 py-1.5 rounded-full border text-[11px] font-medium whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
              addMode === 'spotify'
                ? 'bg-[#4E8E96]/30 border-[#6BAEB6]/40 text-[#EAE5DB]'
                : 'bg-[#162230]/80 hover:bg-[#1E2E40] border-[#8BA6BE]/[0.16] text-[#D7E0E8]'
            }`}
          >
            <Link2 className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Add Spotify</span>
          </button>

          <button
            type="button"
            onClick={() => toggleAddMode('anibeats')}
            className={`inline-flex items-center gap-1.5 min-h-[34px] px-3.5 py-1.5 rounded-full border text-[11px] font-medium whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
              addMode === 'anibeats'
                ? 'bg-[#4E8E96]/30 border-[#6BAEB6]/40 text-[#EAE5DB]'
                : 'bg-[#4E8E96]/22 hover:bg-[#4E8E96]/34 border-[#6BAEB6]/30 text-[#EAE5DB]'
            }`}
          >
            <Music2 className="w-3.5 h-3.5 text-[#8AC1C7]" aria-hidden="true" />
            <span>Add from ANIBEATS</span>
          </button>
        </div>
      </div>

      {/* Collapsible Composer Panel for the 4 Add Flows */}
      {addMode && (
        <div className="rounded-2xl bg-[#0D151F]/76 border border-[#6BAEB6]/28 p-4 sm:p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <span className="text-xs font-medium text-[#EAE5DB]">
                {addMode === 'youtube' && 'Add YouTube Video or Playlist to Catalog'}
                {addMode === 'mp3' && 'Upload Your Own MP3 to Catalog'}
                {addMode === 'spotify' && 'Add Spotify Study Playlist to Catalog'}
                {addMode === 'anibeats' && 'Pick a Song from ANIBEATS BEATS'}
              </span>
            </div>

            <div className="flex items-center gap-2">
              <label className="flex items-center gap-1.5 text-[11px] text-[#95A5B4]">
                <span>Category:</span>
                <select
                  value={addCategory}
                  onChange={(e) =>
                    setAddCategory(e.target.value as StudyCatalogCategory)
                  }
                  aria-label="Catalog category"
                  className="h-8 px-2.5 rounded-full bg-[#152231] border border-[#8BA6BE]/20 text-[11px] text-[#EAE5DB] focus:outline-none focus:border-[#6BAEB6]/45"
                >
                  {STUDY_CATALOG_CATEGORIES.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
              </label>

              <button
                type="button"
                onClick={() => setAddMode(null)}
                aria-label="Close add music panel"
                className="w-7 h-7 rounded-full inline-flex items-center justify-center text-[#8EA0B0] hover:text-[#EAE5DB] hover:bg-[#1A2838] cursor-pointer"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
          </div>

          {addMode === 'youtube' && (
            <form
              onSubmit={handleYouTubeSubmit}
              className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-center"
            >
              <input
                type="text"
                value={ytInput}
                onChange={(e) => setYtInput(e.target.value)}
                placeholder="Paste YouTube video or playlist link..."
                aria-label="YouTube video or playlist URL"
                className="sm:col-span-6 h-9 px-3.5 rounded-full bg-[#121D2A] border border-[#8BA6BE]/[0.16] focus:border-[#6BAEB6]/45 text-xs text-[#EAE5DB] placeholder:text-[#738392] focus:outline-none"
              />
              <input
                type="text"
                value={ytCustomTitle}
                onChange={(e) => setYtCustomTitle(e.target.value)}
                placeholder="Optional custom title..."
                aria-label="Optional YouTube title"
                className="sm:col-span-4 h-9 px-3.5 rounded-full bg-[#121D2A] border border-[#8BA6BE]/[0.16] focus:border-[#6BAEB6]/45 text-xs text-[#EAE5DB] placeholder:text-[#738392] focus:outline-none"
              />
              <button
                type="submit"
                disabled={addSubmitting}
                className="sm:col-span-2 h-9 px-4 rounded-full bg-[#4E8E96]/30 hover:bg-[#4E8E96]/42 border border-[#6BAEB6]/35 text-xs font-medium text-[#EAE5DB] inline-flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer disabled:opacity-50"
              >
                {addSubmitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>Add YouTube</span>
              </button>
            </form>
          )}

          {addMode === 'mp3' && (
            <form
              onSubmit={handleMp3Submit}
              className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-center"
            >
              <label className="sm:col-span-4 h-9 px-3.5 rounded-full bg-[#121D2A] border border-[#8BA6BE]/[0.16] hover:border-[#6BAEB6]/40 text-xs text-[#C8D3DC] flex items-center gap-2 cursor-pointer truncate">
                <Upload className="w-3.5 h-3.5 text-[#8AC1C7] shrink-0" />
                <span className="truncate">
                  {mp3File ? mp3File.name : 'Choose MP3 file...'}
                </span>
                <input
                  ref={mp3FileInputRef}
                  type="file"
                  accept=".mp3,audio/mpeg,audio/*"
                  onChange={handleMp3FileChange}
                  className="sr-only"
                />
              </label>
              <input
                type="text"
                value={mp3Title}
                onChange={(e) => setMp3Title(e.target.value)}
                placeholder="Song title"
                aria-label="MP3 song title"
                className="sm:col-span-3 h-9 px-3.5 rounded-full bg-[#121D2A] border border-[#8BA6BE]/[0.16] focus:border-[#6BAEB6]/45 text-xs text-[#EAE5DB] placeholder:text-[#738392] focus:outline-none"
              />
              <input
                type="text"
                value={mp3Artist}
                onChange={(e) => setMp3Artist(e.target.value)}
                placeholder="Artist name"
                aria-label="MP3 artist name"
                className="sm:col-span-3 h-9 px-3.5 rounded-full bg-[#121D2A] border border-[#8BA6BE]/[0.16] focus:border-[#6BAEB6]/45 text-xs text-[#EAE5DB] placeholder:text-[#738392] focus:outline-none"
              />
              <button
                type="submit"
                className="sm:col-span-2 h-9 px-4 rounded-full bg-[#4E8E96]/30 hover:bg-[#4E8E96]/42 border border-[#6BAEB6]/35 text-xs font-medium text-[#EAE5DB] whitespace-nowrap cursor-pointer"
              >
                Add MP3
              </button>
            </form>
          )}

          {addMode === 'spotify' && (
            <form
              onSubmit={handleSpotifySubmit}
              className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-center"
            >
              <input
                type="text"
                value={spotifyInput}
                onChange={(e) => setSpotifyInput(e.target.value)}
                placeholder="Paste Spotify study playlist or track link..."
                aria-label="Spotify playlist link"
                className="sm:col-span-6 h-9 px-3.5 rounded-full bg-[#121D2A] border border-[#8BA6BE]/[0.16] focus:border-[#6BAEB6]/45 text-xs text-[#EAE5DB] placeholder:text-[#738392] focus:outline-none"
              />
              <input
                type="text"
                value={spotifyTitle}
                onChange={(e) => setSpotifyTitle(e.target.value)}
                placeholder="Optional playlist title..."
                aria-label="Optional Spotify title"
                className="sm:col-span-4 h-9 px-3.5 rounded-full bg-[#121D2A] border border-[#8BA6BE]/[0.16] focus:border-[#6BAEB6]/45 text-xs text-[#EAE5DB] placeholder:text-[#738392] focus:outline-none"
              />
              <button
                type="submit"
                disabled={addSubmitting}
                className="sm:col-span-2 h-9 px-4 rounded-full bg-[#4E8E96]/30 hover:bg-[#4E8E96]/42 border border-[#6BAEB6]/35 text-xs font-medium text-[#EAE5DB] inline-flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer disabled:opacity-50"
              >
                {addSubmitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>Add Spotify</span>
              </button>
            </form>
          )}

          {addMode === 'anibeats' && (
            <div className="space-y-3">
              {currentAnibeatsTrack && (
                <div className="rounded-xl bg-[#162734]/85 border border-[#6BAEB6]/30 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <p className="text-[10.5px] text-[#8AC1C7]">
                      Currently listening in ANIBEATS BEATS
                    </p>
                    <p className="text-xs font-medium text-[#EAE5DB] truncate mt-0.5">
                      {currentAnibeatsTrack.title} · {currentAnibeatsTrack.artist}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleAddAnibeatsTrack(currentAnibeatsTrack)}
                    className="h-8 px-3.5 rounded-full bg-[#4E8E96]/32 hover:bg-[#4E8E96]/44 border border-[#6BAEB6]/35 text-[11px] font-medium text-[#EAE5DB] whitespace-nowrap cursor-pointer"
                  >
                    Add Current Song
                  </button>
                </div>
              )}

              <div className="relative">
                <Search
                  aria-hidden="true"
                  className="w-3.5 h-3.5 text-[#7F90A0] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                />
                <input
                  type="text"
                  value={anibeatsSearch}
                  onChange={(e) => setAnibeatsSearch(e.target.value)}
                  placeholder="Search ANIBEATS BEATS songs..."
                  aria-label="Search ANIBEATS BEATS songs"
                  className="w-full h-9 pl-8 pr-3 rounded-full bg-[#121D2A] border border-[#8BA6BE]/[0.16] focus:border-[#6BAEB6]/45 text-xs text-[#EAE5DB] placeholder:text-[#738392] focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 max-h-[210px] overflow-y-auto no-scrollbar">
                {filteredAnibeatsTracks.map((track) => (
                  <div
                    key={track.id}
                    className="rounded-xl bg-[#121D2A]/85 border border-[#8BA6BE]/[0.12] px-3 py-2 flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-medium text-[#EAE5DB] truncate">
                        {track.title}
                      </p>
                      <p className="text-[10.5px] text-[#8DA0B2] truncate">
                        {track.artist} · {track.roomLabel}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleAddAnibeatsTrack(track)}
                      className="h-7 px-2.5 rounded-full bg-[#1B2B3C] hover:bg-[#253B52] border border-[#8BA6BE]/20 text-[10.5px] font-medium text-[#EAE5DB] whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      Add
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {addError && <p className="text-[11px] text-rose-300/90">{addError}</p>}
        </div>
      )}

      {/* TOP STUDY BEATS (Highest VIBE Counts Rise Here Automatically) */}
      <div className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-[13px] font-medium text-[#EAE5DB]">
            Top Study Beats
          </h3>
          <span className="text-[11px] text-[#8FA2B2]">
            Most VIBED in the room
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {topStudyBeats.map((item, idx) => renderCatalogCard(item, idx))}
        </div>
      </div>

      {/* Category Filter Bar & Search */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 pt-2 border-t border-[#8BA6BE]/[0.1]">
        <div
          role="tablist"
          aria-label="Study Beats Catalog categories"
          className="flex flex-wrap items-center gap-1.5"
        >
          {(['All', ...STUDY_CATALOG_CATEGORIES] as const).map((cat) => {
            const active = selectedCategory === cat;
            return (
              <button
                key={cat}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setSelectedCategory(cat)}
                className={`px-3 py-1.5 rounded-full text-[11px] font-medium whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                  active
                    ? 'bg-[#4E8E96]/28 border border-[#6BAEB6]/35 text-[#EAE5DB]'
                    : 'bg-[#0D151F]/55 hover:bg-[#172332]/80 border border-[#8BA6BE]/[0.12] text-[#9FB0BF] hover:text-[#EAE5DB]'
                }`}
              >
                {cat}
              </button>
            );
          })}
        </div>

        <div className="relative w-full md:w-64">
          <Search
            aria-hidden="true"
            className="w-3.5 h-3.5 text-[#7F90A0] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
          />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search catalog..."
            aria-label="Search Study Beats Catalog"
            className="w-full h-9 pl-8 pr-3 rounded-full bg-[#0D151F]/65 border border-[#8BA6BE]/[0.14] focus:border-[#6BAEB6]/45 text-xs text-[#EAE5DB] placeholder:text-[#738392] focus:outline-none transition-colors"
          />
        </div>
      </div>

      {/* Grouped Catalog Cards */}
      {groupedCategories.length === 0 ? (
        <div className="rounded-2xl bg-[#0D151F]/55 border border-[#8BA6BE]/[0.1] p-6 text-center space-y-2">
          <p className="text-xs text-[#A9B8C6]">
            No study beats matched your search.
          </p>
          <button
            type="button"
            onClick={() => {
              setSelectedCategory('All');
              setSearchQuery('');
            }}
            className="px-3.5 py-1.5 rounded-full bg-[#192534]/80 border border-[#8BA6BE]/[0.16] text-[11px] text-[#EAE5DB] cursor-pointer"
          >
            Show all beats
          </button>
        </div>
      ) : (
        <div className="space-y-6">
          {groupedCategories.map((group) => (
            <div key={group.category} className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-[13px] font-medium text-[#D8D3C8]">
                  {group.category}
                </h3>
                <span className="text-[11px] text-[#7D8F9E] tabular-nums">
                  {group.items.length} {group.items.length === 1 ? 'beat' : 'beats'}
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {group.items.map((item) => renderCatalogCard(item))}
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
