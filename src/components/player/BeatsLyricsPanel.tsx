import { useEffect, useRef, useState } from 'react';
import { Loader2, Mic2, X } from 'lucide-react';
import type { LyricsLine, LyricsResponse } from '../../types/beatsLive';
import {
  buildAlternateStrictTitles,
  isStrictArtistMatch,
  isStrictDurationMatch,
  normalizeStrictTrackField,
} from '../../utils/browserMusicApi';

interface BeatsLyricsPanelProps {
  open: boolean;
  title: string;
  artist: string;
  albumName?: string;
  durationSec?: number;
  youtubeId?: string;
  positionMs: number;
  canSeek: boolean;
  onSeekMs: (ms: number) => void;
  onClose: () => void;
}

const sessionLyricsCache = new Map<string, LyricsResponse>();

function makeLyricsCacheKey(
  title: string,
  artist: string,
  youtubeId?: string,
  durationSec?: number
): string {
  return `${title.trim().toLowerCase()}|${artist.trim().toLowerCase()}|${(youtubeId || '').trim()}|${durationSec ? Math.round(durationSec) : ''}`;
}

function cleanAlbumNameForLrcLib(raw?: string): string {
  const val = (raw || '').trim();
  if (!val) return '';
  if (
    /^(?:anibeats|live|spotify|free library|audiobook|podcast|watch on youtube)/i.test(val) ||
    /·\s*(?:live|watch on youtube|youtube)$/i.test(val)
  ) {
    return '';
  }
  return val;
}

function parseLrcLines(lrcText: string): LyricsLine[] {
  const lines: LyricsLine[] = [];
  for (const rawLine of lrcText.split(/\r?\n/)) {
    const match = rawLine.match(/^\[(\d{1,3}):(\d{2})(?:\.(\d{1,3}))?\]\s*(.*)$/);
    if (!match) continue;
    const mins = Number(match[1]) || 0;
    const secs = Number(match[2]) || 0;
    const fracRaw = (match[3] || '0').padEnd(3, '0').slice(0, 3);
    const ms = Number(fracRaw) || 0;
    const text = (match[4] || '').trim();
    if (!text) continue;
    lines.push({ timeMs: (mins * 60 + secs) * 1000 + ms, text });
  }
  return lines;
}

export async function fetchLyricsInBrowser(
  title: string,
  artist: string,
  signal: AbortSignal,
  opts?: { albumName?: string; durationSec?: number }
): Promise<LyricsResponse> {
  const empty: LyricsResponse = {
    found: false,
    synced: false,
    source: 'none',
    sourceLabel: '',
    matchedTitle: title,
    matchedArtist: artist,
    lines: [],
    plainText: '',
  };

  interface LrcLibItem {
    trackName?: string;
    artistName?: string;
    albumName?: string;
    duration?: number;
    syncedLyrics?: string | null;
    plainLyrics?: string | null;
  }

  const cleanAlbum = cleanAlbumNameForLrcLib(opts?.albumName);
  const validDuration =
    typeof opts?.durationSec === 'number' && Number.isFinite(opts.durationSec) && opts.durationSec > 15
      ? Math.round(opts.durationSec)
      : undefined;

  const pickPayload = (item: LrcLibItem | null | undefined): LyricsResponse | null => {
    if (!item) return null;
    const syncedRaw = (item.syncedLyrics || '').trim();
    const plainRaw = (item.plainLyrics || '').trim();
    if (!syncedRaw && !plainRaw) return null;
    const parsedSynced = syncedRaw ? parseLrcLines(syncedRaw) : [];
    if (parsedSynced.length > 0) {
      return {
        found: true,
        synced: true,
        source: 'lrclib',
        sourceLabel: 'lrclib · Synced',
        matchedTitle: item.trackName || title,
        matchedArtist: item.artistName || artist,
        lines: parsedSynced,
        plainText: plainRaw || parsedSynced.map((l) => l.text).join('\n'),
      };
    }
    const plainLines: LyricsLine[] = plainRaw
      .split(/\r?\n/)
      .map((t) => ({ timeMs: null, text: t }));
    if (plainLines.filter((l) => l.text.trim()).length === 0) return null;
    return {
      found: true,
      synced: false,
      source: 'lrclib',
      sourceLabel: 'lrclib',
      matchedTitle: item.trackName || title,
      matchedArtist: item.artistName || artist,
      lines: plainLines,
      plainText: plainRaw,
    };
  };

  const titleCandidates = Array.from(
    new Set([title.trim(), ...buildAlternateStrictTitles(title)])
  ).filter(Boolean);

  // 1) Primary LRCLIB /api/get endpoint with artist_name, track_name, album_name, duration
  for (const candidateTitle of titleCandidates) {
    try {
      const sp = new URLSearchParams({
        artist_name: artist.trim(),
        track_name: candidateTitle,
        album_name: cleanAlbum,
      });
      if (validDuration) {
        sp.set('duration', String(validDuration));
      }
      const getRes = await fetch(`https://lrclib.net/api/get?${sp.toString()}`, { signal });
      if (getRes.ok) {
        const item = (await getRes.json()) as LrcLibItem;
        const picked = pickPayload(item);
        if (picked) return picked;
      }
    } catch (err) {
      if (err instanceof Error && err.name === 'AbortError') throw err;
    }
  }

  // 2) Fallback: LRCLIB /api/search?track_name=&artist_name= then /api/search?q=
  const searchCandidates = [
    `https://lrclib.net/api/search?${new URLSearchParams({
      track_name: titleCandidates[0] || title.trim(),
      artist_name: artist.trim(),
    }).toString()}`,
    `https://lrclib.net/api/search?${new URLSearchParams({
      q: `${artist.trim()} ${titleCandidates[0] || title.trim()}`.trim(),
    }).toString()}`,
  ];

  const targetTitlesNorm = titleCandidates.map((t) => normalizeStrictTrackField(t)).filter(Boolean);
  for (const searchUrl of searchCandidates) {
    try {
      const searchRes = await fetch(searchUrl, { signal });
      if (!searchRes.ok) continue;
      const items = (await searchRes.json()) as LrcLibItem[];
      if (!Array.isArray(items) || items.length === 0) continue;

      const withLyrics = items.filter((i) => Boolean(i.syncedLyrics || i.plainLyrics));
      const matched =
        withLyrics.find((i) => {
          const tNorm = normalizeStrictTrackField(i.trackName || '');
          const aMatch = i.artistName ? isStrictArtistMatch(artist, i.artistName) : false;
          const dMatch = validDuration ? isStrictDurationMatch(validDuration, i.duration) : true;
          return aMatch && dMatch && targetTitlesNorm.includes(tNorm);
        }) ||
        withLyrics.find((i) => {
          const tNorm = normalizeStrictTrackField(i.trackName || '');
          const aMatch = i.artistName ? isStrictArtistMatch(artist, i.artistName) : false;
          return aMatch && targetTitlesNorm.includes(tNorm);
        });

      const picked = pickPayload(matched);
      if (picked) return picked;
    } catch (err) {
      if (err instanceof Error && err.name === 'AbortError') throw err;
    }
  }

  return empty;
}

export function BeatsLyricsPanel({
  open,
  title,
  artist,
  albumName,
  durationSec,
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
  const cacheKey = makeLyricsCacheKey(cleanTitle, cleanArtist, youtubeId, durationSec);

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

    fetchLyricsInBrowser(cleanTitle, cleanArtist, controller.signal, {
      albumName,
      durationSec,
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
  }, [albumName, cacheKey, cleanArtist, cleanTitle, durationSec, open, youtubeId]);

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
              <span className="text-xs">Loading lyrics...</span>
            </div>
          ) : !data || !data.found || (data.lines.length === 0 && !data.plainText.trim()) ? (
            <div className="py-10 text-center space-y-1.5">
              <p className="text-sm font-semibold text-zinc-200">
                Lyrics not available for this track
              </p>
              <p className="text-xs text-zinc-500">
                Verified title + artist match did not return lyrics on LRCLIB.
              </p>
            </div>
          ) : data.synced && data.lines.length > 0 ? (
            <div className="py-2 space-y-1.5">
              {data.lines.map((line: LyricsLine, idx: number) => {
                const prevTime = idx > 0 ? data.lines[idx - 1].timeMs : null;
                const isNewVerse =
                  line.timeMs !== null &&
                  prevTime !== null &&
                  line.timeMs - prevTime >= 4500;
                const isActive = idx === activeLineIndex;
                const isPast = activeLineIndex >= 0 && idx < activeLineIndex;
                const lineTimeMs = line.timeMs;
                const clickable = canSeek && lineTimeMs !== null;
                return (
                  <div key={`${lineTimeMs ?? 'u'}-${idx}`} className={isNewVerse ? 'pt-3' : undefined}>
                    <button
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
                          ? 'text-base sm:text-lg font-extrabold text-[#EA843D] bg-[#EA843D]/12 border-l-2 border-[#EA843D]'
                          : isPast
                            ? 'text-sm text-zinc-500'
                            : 'text-sm text-zinc-200'
                      }`}
                    >
                      {line.text}
                    </button>
                  </div>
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
                    lineText.trim() ? 'text-zinc-200' : 'h-3'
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
