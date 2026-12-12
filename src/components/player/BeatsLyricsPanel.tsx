import { useEffect, useRef, useState } from 'react';
import { Loader2, Mic2, X } from 'lucide-react';
import type { LyricsLine, LyricsResponse } from '../../types/beatsLive';

interface BeatsLyricsPanelProps {
  open: boolean;
  title: string;
  artist: string;
  youtubeId?: string;
  positionMs: number;
  canSeek: boolean;
  onSeekMs: (ms: number) => void;
  onClose: () => void;
}

const sessionLyricsCache = new Map<string, LyricsResponse>();

function makeLyricsCacheKey(title: string, artist: string, youtubeId?: string): string {
  return `${title.trim().toLowerCase()}|${artist.trim().toLowerCase()}|${(youtubeId || '').trim()}`;
}

export function BeatsLyricsPanel({
  open,
  title,
  artist,
  youtubeId,
  positionMs,
  canSeek,
  onSeekMs,
  onClose,
}: BeatsLyricsPanelProps) {
  const [loading, setLoading] = useState(false);
  const [data, setData] = useState<LyricsResponse | null>(null);
  const activeLineRef = useRef<HTMLButtonElement | null>(null);

  const cleanTitle = title.trim();
  const cleanArtist = artist.trim();
  const cacheKey = makeLyricsCacheKey(cleanTitle, cleanArtist, youtubeId);

  useEffect(() => {
    if (!open || !cleanTitle || !cleanArtist) {
      return;
    }

    const cached = sessionLyricsCache.get(cacheKey);
    if (cached) {
      setData(cached);
      setLoading(false);
      return;
    }

    const controller = new AbortController();
    setLoading(true);
    setData(null);

    const params = new URLSearchParams({
      title: cleanTitle,
      artist: cleanArtist,
    });
    if (youtubeId?.trim()) {
      params.set('youtubeId', youtubeId.trim());
    }

    fetch(`/api/beats/lyrics?${params.toString()}`, {
      signal: controller.signal,
    })
      .then(async (res) => {
        if (!res.ok) {
          throw new Error('Lyrics request failed');
        }
        return (await res.json()) as LyricsResponse;
      })
      .then((payload) => {
        if (controller.signal.aborted) return;
        sessionLyricsCache.set(cacheKey, payload);
        setData(payload);
      })
      .catch((err: unknown) => {
        if (err instanceof Error && err.name === 'AbortError') return;
        setData({
          found: false,
          synced: false,
          source: 'none',
          sourceLabel: '',
          matchedTitle: cleanTitle,
          matchedArtist: cleanArtist,
          lines: [],
          plainText: '',
        });
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      });

    return () => controller.abort();
  }, [cacheKey, cleanArtist, cleanTitle, open, youtubeId]);

  const syncedLines: LyricsLine[] = data?.found && data.synced ? data.lines : [];
  let activeLineIndex = -1;
  if (syncedLines.length > 0) {
    for (let i = 0; i < syncedLines.length; i++) {
      const tMs = syncedLines[i].timeMs;
      if (tMs !== null && positionMs + 220 >= tMs) {
        activeLineIndex = i;
      } else if (tMs !== null) {
        break;
      }
    }
  }

  // Smooth auto-scroll on active line change (Musix pattern)
  useEffect(() => {
    if (!open || activeLineIndex < 0) return;
    activeLineRef.current?.scrollIntoView({
      block: 'center',
      behavior: 'smooth',
    });
  }, [activeLineIndex, open]);

  if (!open || !cleanTitle) return null;

  const sourceLabel =
    data?.sourceLabel ||
    (data?.source === 'lrclib'
      ? data.synced
        ? 'lrclib · Synced'
        : 'lrclib'
      : data?.source === 'ytmusic'
        ? 'YouTube Music'
        : data?.source === 'genius'
          ? 'Genius'
          : '');

  return (
    <div
      role="region"
      aria-label={`Lyrics for ${cleanTitle}`}
      className="border-b border-white/10 bg-[#08090D]/98 backdrop-blur-xl px-4 sm:px-6 py-4 shadow-[0_-18px_48px_-14px_rgba(0,0,0,0.88)]"
    >
      <div className="max-w-[1160px] mx-auto">
        <div className="flex items-center justify-between gap-3 pb-3 border-b border-white/[0.08]">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-[#EA843D]/15 border border-[#EA843D]/40 text-[#EA843D] inline-flex items-center justify-center shrink-0">
              <Mic2 className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 min-w-0">
                <h4 className="text-sm font-extrabold text-white truncate">
                  {cleanTitle}
                </h4>
                {sourceLabel && (
                  <span className="font-data text-[10px] font-semibold uppercase tracking-[0.12em] text-zinc-400 shrink-0">
                    · {sourceLabel}
                  </span>
                )}
              </div>
              <p className="text-xs text-zinc-400 truncate">{cleanArtist}</p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close lyrics panel"
            className="w-8 h-8 rounded-lg inline-flex items-center justify-center text-zinc-400 hover:text-white hover:bg-white/[0.06] cursor-pointer transition-colors shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="mt-3 max-h-[270px] overflow-y-auto pr-2 space-y-2">
          {loading ? (
            <div className="py-10 flex flex-col items-center justify-center gap-2 text-zinc-400">
              <Loader2 className="w-5 h-5 text-[#EA843D] animate-spin" />
              <span className="text-xs">Checking verified lyrics...</span>
            </div>
          ) : !data || !data.found ? (
            <div className="py-10 text-center space-y-1.5">
              <p className="text-sm font-semibold text-zinc-200">
                No lyrics for this song yet
              </p>
              <p className="text-xs text-zinc-500">
                Verified title + artist match required before displaying lyrics.
              </p>
            </div>
          ) : data.synced && data.lines.length > 0 ? (
            <div className="py-2 space-y-2">
              {data.lines.map((line: LyricsLine, idx: number) => {
                const isActive = idx === activeLineIndex;
                const isPast = activeLineIndex >= 0 && idx < activeLineIndex;
                const lineTimeMs = line.timeMs;
                const clickable = canSeek && lineTimeMs !== null;
                return (
                  <button
                    key={`${lineTimeMs ?? 'u'}-${idx}`}
                    ref={isActive ? activeLineRef : undefined}
                    type="button"
                    disabled={!clickable}
                    onClick={() => {
                      if (clickable && lineTimeMs !== null) {
                        onSeekMs(lineTimeMs);
                      }
                    }}
                    className={`block w-full text-left rounded-lg px-2.5 py-1.5 transition-all ${
                      clickable ? 'cursor-pointer hover:bg-white/[0.04]' : 'cursor-default'
                    } ${
                      isActive
                        ? 'text-base sm:text-lg font-extrabold text-[#EA843D] bg-[#EA843D]/10 border-l-2 border-[#EA843D]'
                        : isPast
                          ? 'text-sm text-zinc-500'
                          : 'text-sm text-zinc-200'
                    }`}
                  >
                    {line.text}
                  </button>
                );
              })}
            </div>
          ) : (
            <div className="py-2 space-y-2">
              {(data.lines.length > 0
                ? data.lines.map((l: LyricsLine) => l.text)
                : data.plainText.split(/\r?\n/)
              ).map((lineText: string, idx: number) => (
                <p
                  key={idx}
                  className={`text-sm leading-relaxed ${
                    lineText.trim() ? 'text-zinc-200' : 'h-2'
                  }`}
                >
                  {lineText}
                </p>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
