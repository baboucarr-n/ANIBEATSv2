import { YOUTUBE_ROOMS_CATALOG } from '../data/youtubeRoomsCatalog';

const REJECTED_CATALOG_KEYWORDS_RE =
  /\b(cover|remix|karaoke|instrumental|sped[\s-]?up|slowed|tiktok|tutorial|reaction|live\s+cover|tribute)\b/i;

function norm(val: string): string {
  return (val || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(
      /\(([^)]*\b(?:feat\.?|ft\.?|featuring|official(?:\s+(?:music\s+)?(?:video|audio|lyric(?:\s+video)?|visualizer))?|lyrics?|audio|visualizer)\b[^)]*)\)/gi,
      ' '
    )
    .replace(
      /\[([^\]]*\b(?:feat\.?|ft\.?|featuring|official(?:\s+(?:music\s+)?(?:video|audio|lyric(?:\s+video)?|visualizer))?|lyrics?|audio|visualizer)\b[^\]]*)\]/gi,
      ' '
    )
    .replace(/\b(?:feat\.?|ft\.?|featuring)\s+[^-–—|]+/gi, ' ')
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function escapeRegExp(val: string): string {
  return val.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function hasWholeWordPhrase(haystack: string, needle: string): boolean {
  if (!haystack || !needle) return false;
  if (haystack === needle) return true;
  const re = new RegExp(`(?:^|\\s)${escapeRegExp(needle)}(?:\\s|$)`);
  return re.test(haystack);
}

function makeKey(title: string, artist: string): string {
  return `${norm(artist)}::${norm(title)}`;
}

let catalogMap: Map<string, string> | null = null;

function getClientCatalogMap(): Map<string, string> {
  if (catalogMap) return catalogMap;
  catalogMap = new Map<string, string>();
  for (const list of Object.values(YOUTUBE_ROOMS_CATALOG)) {
    for (const song of list) {
      const yt = (song as { youtubeVideoId?: string; youtube_id?: string }).youtubeVideoId ||
        (song as { youtubeVideoId?: string; youtube_id?: string }).youtube_id;
      if (
        yt &&
        /^[a-zA-Z0-9_-]{11}$/.test(yt.trim()) &&
        !REJECTED_CATALOG_KEYWORDS_RE.test(song.title || '')
      ) {
        catalogMap.set(makeKey(song.title, song.artist), yt.trim());
      }
    }
  }
  return catalogMap;
}

export function findClientCatalogYoutubeId(title: string, artist: string): string | undefined {
  if (!title || !artist) return undefined;
  const map = getClientCatalogMap();
  const exact = map.get(makeKey(title, artist));
  if (exact) return exact;

  const targetTitleNorm = norm(title);
  const targetArtistNorm = norm(artist);
  if (!targetTitleNorm || !targetArtistNorm) return undefined;

  for (const [key, yt] of map.entries()) {
    const [catArtist, catTitle] = key.split('::');
    if (!catArtist || !catTitle) continue;
    const titleMatches = catTitle === targetTitleNorm;
    const artistMatches =
      catArtist === targetArtistNorm || hasWholeWordPhrase(catArtist, targetArtistNorm);
    if (titleMatches && artistMatches) {
      return yt;
    }
  }
  return undefined;
}
