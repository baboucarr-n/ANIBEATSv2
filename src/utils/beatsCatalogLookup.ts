import { YOUTUBE_ROOMS_CATALOG } from '../data/youtubeRoomsCatalog';

function norm(val: string): string {
  return (val || '')
    .toLowerCase()
    .replace(/\([^)]*(feat|ft\.|with|official|remix|live|version)[^)]*\)/gi, ' ')
    .replace(/\s+(feat\.?|ft\.?)\s+.+$/i, '')
    .replace(/[^a-z0-9]/g, '');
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
      if (yt && /^[a-zA-Z0-9_-]{11}$/.test(yt.trim())) {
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
    const titleMatches =
      catTitle === targetTitleNorm ||
      catTitle.includes(targetTitleNorm) ||
      targetTitleNorm.includes(catTitle);
    const artistMatches =
      catArtist === targetArtistNorm ||
      catArtist.includes(targetArtistNorm) ||
      targetArtistNorm.includes(catArtist);
    if (titleMatches && artistMatches) {
      return yt;
    }
  }
  return undefined;
}
