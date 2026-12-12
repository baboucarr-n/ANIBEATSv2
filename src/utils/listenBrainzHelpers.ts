import type { ListenBrainzInsightsPayload } from '../types/beatsLive';

export function normalizeArtistInsightKey(name: string): string {
  return String(name ?? '')
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\([^)]*(feat|ft\.|with|official|remix|live|version)[^)]*\)/gi, ' ')
    .replace(/\s+(feat\.?|ft\.?|&|,|x)\s+.+$/i, '')
    .replace(/[^a-z0-9]/g, '');
}

export function formatWeeklyListens(count?: number | null): string | null {
  if (typeof count !== 'number' || !Number.isFinite(count) || count <= 0) {
    return null;
  }
  if (count >= 1_000_000) {
    const val = (count / 1_000_000).toFixed(1).replace(/\.0$/, '');
    return `${val}m`;
  }
  if (count >= 1_000) {
    const val = (count / 1_000).toFixed(1).replace(/\.0$/, '');
    return `${val}k`;
  }
  return count.toLocaleString();
}

export function getArtistWeeklyStats(
  artistName: string,
  insights?: ListenBrainzInsightsPayload | null,
  artistId?: string
): { listensThisWeek?: number; similarArtists: string[] } {
  if (!insights) return { similarArtists: [] };

  const normKey = normalizeArtistInsightKey(artistName);
  const prdById = artistId ? insights.prdArtistsByKey?.[artistId] : undefined;
  const prdByNorm = normKey ? insights.prdArtistsByKey?.[normKey] : undefined;
  const prd = prdById ?? prdByNorm;

  const listensThisWeek =
    (prd?.listensThisWeek && prd.listensThisWeek > 0 ? prd.listensThisWeek : undefined) ??
    (normKey && insights.weeklyListensByArtist?.[normKey] > 0
      ? insights.weeklyListensByArtist[normKey]
      : undefined);

  const similarArtists =
    (prd?.similarArtists && prd.similarArtists.length > 0 ? prd.similarArtists : undefined) ??
    (normKey ? insights.similarArtistsByName?.[normKey] : undefined) ??
    [];

  return {
    listensThisWeek,
    similarArtists: similarArtists.slice(0, 2),
  };
}
