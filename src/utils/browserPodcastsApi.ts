import {
  PODCAST_CATEGORIES,
  type PodcastCategoryInfo,
  type PodcastCategoryKey,
  type PodcastCategoryResponse,
  type PodcastChapter,
  type PodcastChaptersTranscriptResponse,
  type PodcastEpisodeItem,
  type PodcastEpisodesResponse,
  type PodcastHomePayload,
  type PodcastSearchResponse,
  type PodcastShowSummary,
  type PodcastTranscriptCue,
} from '../types/beatsPodcasts';

const ALLORIGINS_RAW = 'https://api.allorigins.win/raw?url=';
const CORSPROXY_RAW = 'https://corsproxy.io/?url=';

const PODCAST_BROWSER_CACHE_PREFIX = 'anibeats:pod_browser:v1:';
const PODCAST_CACHE_TTL_MS = 24 * 60 * 60 * 1000;

function readPodCache<T>(key: string): T | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(`${PODCAST_BROWSER_CACHE_PREFIX}${key}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { exp: number; data: T };
    if (!parsed || typeof parsed.exp !== 'number' || parsed.exp < Date.now()) {
      window.localStorage.removeItem(`${PODCAST_BROWSER_CACHE_PREFIX}${key}`);
      return null;
    }
    return parsed.data;
  } catch {
    return null;
  }
}

function writePodCache<T>(key: string, data: T): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(
      `${PODCAST_BROWSER_CACHE_PREFIX}${key}`,
      JSON.stringify({ exp: Date.now() + PODCAST_CACHE_TTL_MS, data })
    );
  } catch {
    // ignore storage quota
  }
}

function isSafeHttpUrl(raw?: string | null): raw is string {
  if (!raw) return false;
  const trimmed = raw.trim();
  return trimmed.startsWith('https://') || trimmed.startsWith('http://');
}

function isLikelyHtmlAudioUrl(raw?: string | null): boolean {
  const lower = String(raw ?? '').trim().toLowerCase();
  return !lower || /\.(html?|php|aspx?|jsp)(\?|#|$)/i.test(lower);
}

function cleanPlainText(raw: unknown, maxLen = 400): string {
  const txt = String(raw ?? '')
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<br\s*\/?>/gi, ' ')
    .replace(/<\/p>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&nbsp;/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (txt.length <= maxLen) return txt;
  return `${txt.slice(0, maxLen - 1).trimEnd()}…`;
}

function parseDurationSec(raw: unknown): number {
  const val = String(raw ?? '').trim();
  if (!val) return 0;
  if (/^\d+$/.test(val)) {
    const n = Number(val);
    return Number.isFinite(n) && n > 0 ? Math.floor(n) : 0;
  }
  const parts = val.split(':').map((p) => Number(p.trim()));
  if (parts.some((p) => !Number.isFinite(p) || p < 0)) return 0;
  if (parts.length === 3) return Math.floor(parts[0] * 3600 + parts[1] * 60 + parts[2]);
  if (parts.length === 2) return Math.floor(parts[0] * 60 + parts[1]);
  return 0;
}

function simpleHash(str: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(16).padStart(8, '0');
}

function classifyPodcastCategory(rawGenre: string): PodcastCategoryKey {
  const g = rawGenre.toLowerCase();
  if (/\b(africa|african|nigeria|ghana|kenya|gambia|afrobeat)\b/.test(g)) return 'african-stories';
  if (/\b(football|soccer|sport|nba|premier league)\b/.test(g)) return 'sports';
  if (/\b(news|politics|daily|journalism|world|current events|briefing)\b/.test(g)) return 'news';
  if (/\b(health|wellness|fitness|nutrition|medicine|neuroscience|sleep|longevity)\b/.test(g)) return 'health';
  if (/\b(tech|technology|software|ai|science & tech|developer)\b/.test(g)) return 'tech';
  if (/\b(business|entrepreneur|finance|investing|startup|marketing)\b/.test(g)) return 'business';
  if (/\b(true crime|crime|mystery)\b/.test(g)) return 'true-crime';
  if (/\b(comedy|humor|standup)\b/.test(g)) return 'comedy';
  if (/\b(anime|manga|gaming|video games|games)\b/.test(g)) return 'anime-gaming';
  if (/\b(music|song|hip hop|rap|r&b)\b/.test(g)) return 'music';
  if (/\b(motivation|self-improvement|mindset|mental health)\b/.test(g)) return 'motivation';
  if (/\b(education|history|science|study|learning|course)\b/.test(g)) return 'study-learning';
  return 'study-learning';
}

export function resolvePodcastCategoryInfo(rawInput?: string | null): PodcastCategoryInfo {
  const clean = String(rawInput ?? '').trim().toLowerCase();
  return (
    PODCAST_CATEGORIES.find(
      (c) =>
        c.key.toLowerCase() === clean ||
        c.label.toLowerCase() === clean ||
        c.key.includes(clean)
    ) ?? PODCAST_CATEGORIES[0]
  );
}

// 22 verified public RSS trending podcasts across categories (guaranteed non-empty offline/rate-limit safety net)
export const CURATED_TRENDING_PODCASTS: PodcastShowSummary[] = [
  {
    id: 'it-1200361736',
    collectionId: 1200361736,
    title: 'The Daily',
    author: 'The New York Times',
    artworkUrl: 'https://is1-ssl.mzstatic.com/image/thumb/Podcasts116/v4/4e/02/9c/4e029c4b-7f05-c3c1-1305-24fd0b0133bb/mza_11386327441122026358.jpg/600x600bb.jpg',
    feedUrl: 'https://feeds.simplecast.com/54nAGcIl',
    description: 'This is what the news should sound like. The biggest stories of our time, told by the best journalists in the world.',
    category: 'News',
    categoryKey: 'news',
    totalEpisodes: 2000,
    source: 'itunes',
  },
  {
    id: 'it-1545953110',
    collectionId: 1545953110,
    title: 'Huberman Lab',
    author: 'Scicomm Media',
    artworkUrl: 'https://is1-ssl.mzstatic.com/image/thumb/Podcasts126/v4/e4/d1/73/e4d1736d-2b06-e507-bd64-6c5d223ec6e8/mza_10234824115726819091.jpg/600x600bb.jpg',
    feedUrl: 'https://feeds.megaphone.fm/hubermanlab',
    description: 'Dr. Andrew Huberman discusses neuroscience and science-based tools for everyday life.',
    category: 'Health & Fitness',
    categoryKey: 'health',
    totalEpisodes: 320,
    source: 'itunes',
  },
  {
    id: 'it-1291423644',
    collectionId: 1291423644,
    title: 'The Diary Of A CEO with Steven Bartlett',
    author: 'Steven Bartlett',
    artworkUrl: 'https://is1-ssl.mzstatic.com/image/thumb/Podcasts126/v4/73/d9/7d/73d97d65-43f9-269c-271c-1fb64fd3d9d7/mza_16603706204199092705.jpg/600x600bb.jpg',
    feedUrl: 'https://feeds.megaphone.fm/the-diary-of-a-ceo',
    description: 'Unfiltered conversations with remarkable founders, thinkers, artists, and leaders.',
    category: 'Business',
    categoryKey: 'business',
    totalEpisodes: 450,
    source: 'itunes',
  },
  {
    id: 'it-160904630',
    collectionId: 160904630,
    title: 'TED Talks Daily',
    author: 'TED',
    artworkUrl: 'https://is1-ssl.mzstatic.com/image/thumb/Podcasts116/v4/9a/d1/54/9ad15403-a9bb-45b8-6aa7-a52f00171d8a/mza_9961270829727065867.jpg/600x600bb.jpg',
    feedUrl: 'https://feeds.feedburner.com/TEDTalks_audio',
    description: 'Every weekday, TED Talks Daily brings you the latest talks in audio.',
    category: 'Education',
    categoryKey: 'motivation',
    totalEpisodes: 2500,
    source: 'itunes',
  },
  {
    id: 'it-1434243584',
    collectionId: 1434243584,
    title: 'Lex Fridman Podcast',
    author: 'Lex Fridman',
    artworkUrl: 'https://is1-ssl.mzstatic.com/image/thumb/Podcasts115/v4/27/5f/44/275f44fa-0369-a464-e01d-7eb6c6f16d4c/mza_16562413561370247152.jpg/600x600bb.jpg',
    feedUrl: 'https://lexfridman.com/feed/podcast/',
    description: 'Conversations about the nature of intelligence, consciousness, AI, science, and humanity.',
    category: 'Technology',
    categoryKey: 'tech',
    totalEpisodes: 450,
    source: 'itunes',
  },
  {
    id: 'it-1627920305',
    collectionId: 1627920305,
    title: 'Acquired',
    author: 'Ben Gilbert & David Rosenthal',
    artworkUrl: 'https://is1-ssl.mzstatic.com/image/thumb/Podcasts116/v4/1c/3a/fb/1c3afb2c-8b6e-2f4b-80f8-65d902bf1d85/mza_10212424295005526430.jpg/600x600bb.jpg',
    feedUrl: 'https://feeds.transistor.fm/acquired',
    description: 'Every company has a story. Deep-dive playbooks of the greatest companies ever built.',
    category: 'Business',
    categoryKey: 'business',
    totalEpisodes: 210,
    source: 'itunes',
  },
  {
    id: 'it-1474429475',
    collectionId: 1474429475,
    title: 'Waveform: The MKBHD Podcast',
    author: 'Vox Media Podcast Network',
    artworkUrl: 'https://is1-ssl.mzstatic.com/image/thumb/Podcasts116/v4/85/e9/02/85e90211-1d06-672a-7b4d-25e285a080c7/mza_6952946095000496081.jpg/600x600bb.jpg',
    feedUrl: 'https://feeds.megaphone.fm/STU4418364045',
    description: 'A tech podcast for gadget lovers and tech heads hosted by Marques Brownlee.',
    category: 'Technology',
    categoryKey: 'tech',
    totalEpisodes: 280,
    source: 'itunes',
  },
  {
    id: 'it-1275596272',
    collectionId: 1275596272,
    title: 'Darknet Diaries',
    author: 'Jack Rhysider',
    artworkUrl: 'https://is1-ssl.mzstatic.com/image/thumb/Podcasts116/v4/71/3d/e0/713de080-5217-cb4e-465c-fd66b2ebcf71/mza_4015386418015759477.jpg/600x600bb.jpg',
    feedUrl: 'https://feeds.megaphone.fm/darknetdiaries',
    description: 'True stories from the dark side of the Internet: hackers, breaches, and cyber espionage.',
    category: 'True Crime',
    categoryKey: 'true-crime',
    totalEpisodes: 155,
    source: 'itunes',
  },
  {
    id: 'it-278981407',
    collectionId: 278981407,
    title: 'Stuff You Should Know',
    author: 'iHeartPodcasts',
    artworkUrl: 'https://is1-ssl.mzstatic.com/image/thumb/Podcasts116/v4/f7/f2/4c/f7f24c9e-d47a-21da-3bc1-4a0d5c84b6cc/mza_11334702819964015778.jpg/600x600bb.jpg',
    feedUrl: 'https://feeds.megaphone.fm/stuffyoushouldknow',
    description: 'Josh and Chuck explain everything from chaos theory to how everyday things actually work.',
    category: 'Society & Culture',
    categoryKey: 'study-learning',
    totalEpisodes: 2100,
    source: 'itunes',
  },
  {
    id: 'it-152249110',
    collectionId: 152249110,
    title: 'Radiolab',
    author: 'WNYC Studios',
    artworkUrl: 'https://is1-ssl.mzstatic.com/image/thumb/Podcasts126/v4/fc/9d/3b/fc9d3b8d-d3ea-e2b1-891c-c4481fa56e08/mza_8415226348735800718.jpg/600x600bb.jpg',
    feedUrl: 'https://feeds.simplecast.com/EmVW7VGp',
    description: 'Investigating strange science, curiosity, philosophy, and stories driven by sound design.',
    category: 'Science',
    categoryKey: 'study-learning',
    totalEpisodes: 600,
    source: 'itunes',
  },
  {
    id: 'it-394775318',
    collectionId: 394775318,
    title: '99% Invisible',
    author: 'Roman Mars / SiriusXM',
    artworkUrl: 'https://is1-ssl.mzstatic.com/image/thumb/Podcasts116/v4/b8/8b/50/b88b50ab-035d-8fd4-57ef-171b2421b18b/mza_14155966824808239457.jpg/600x600bb.jpg',
    feedUrl: 'https://feeds.simplecast.com/BqbsxVfO',
    description: 'Design, architecture, and the unnoticed details shaping our everyday world.',
    category: 'Design',
    categoryKey: 'study-learning',
    totalEpisodes: 590,
    source: 'itunes',
  },
  {
    id: 'it-290783428',
    collectionId: 290783428,
    title: 'Planet Money',
    author: 'NPR',
    artworkUrl: 'https://is1-ssl.mzstatic.com/image/thumb/Podcasts116/v4/13/b4/c5/13b4c57e-7b2e-94cc-9ec3-bf64462da1d2/mza_9062472219231340687.jpg/600x600bb.jpg',
    feedUrl: 'https://feeds.npr.org/510289/podcast.xml',
    description: 'The economy explained through creative storytelling and real-world investigations.',
    category: 'Business',
    categoryKey: 'business',
    totalEpisodes: 1600,
    source: 'itunes',
  },
  {
    id: 'it-354668519',
    collectionId: 354668519,
    title: 'Freakonomics Radio',
    author: 'Freakonomics Radio + Stitcher',
    artworkUrl: 'https://is1-ssl.mzstatic.com/image/thumb/Podcasts126/v4/44/73/bb/4473bb74-75a4-c45d-69b6-1ec86da8d025/mza_9417368883692495763.jpg/600x600bb.jpg',
    feedUrl: 'https://feeds.simplecast.com/Y8l9LDHT',
    description: 'Stephen Dubner uncovers the hidden side of everything with economists and thinkers.',
    category: 'Education',
    categoryKey: 'study-learning',
    totalEpisodes: 600,
    source: 'itunes',
  },
  {
    id: 'it-1150510297',
    collectionId: 1150510297,
    title: 'How I Built This with Guy Raz',
    author: 'Wondery',
    artworkUrl: 'https://is1-ssl.mzstatic.com/image/thumb/Podcasts126/v4/94/8c/4a/948c4a6b-e3a2-5023-294c-d91ebbd35b3d/mza_11243832825870591731.jpg/600x600bb.jpg',
    feedUrl: 'https://rss.art19.com/how-i-built-this',
    description: 'Guy Raz dives into the stories behind some of the world’s best-known companies.',
    category: 'Business',
    categoryKey: 'business',
    totalEpisodes: 580,
    source: 'itunes',
  },
  {
    id: 'it-1521578868',
    collectionId: 1521578868,
    title: 'SmartLess',
    author: 'Jason Bateman, Sean Hayes, Will Arnett',
    artworkUrl: 'https://is1-ssl.mzstatic.com/image/thumb/Podcasts116/v4/da/68/74/da6874aa-70c1-2df7-bd05-06e5efee4c85/mza_9961013424234385046.jpg/600x600bb.jpg',
    feedUrl: 'https://feeds.simplecast.com/hVv5a5tJ',
    description: 'Hilarious surprise guest interviews connecting people from all walks of life.',
    category: 'Comedy',
    categoryKey: 'comedy',
    totalEpisodes: 250,
    source: 'itunes',
  },
  {
    id: 'it-1380008439',
    collectionId: 1380008439,
    title: "Conan O'Brien Needs A Friend",
    author: 'Team Coco',
    artworkUrl: 'https://is1-ssl.mzstatic.com/image/thumb/Podcasts116/v4/1b/08/a3/1b08a384-6a01-9cf2-7b4d-834bc399d837/mza_14711906961982297434.jpg/600x600bb.jpg',
    feedUrl: 'https://feeds.simplecast.com/dHoohVNH',
    description: 'Deep, funny, and unfiltered conversations hosted by Conan O’Brien.',
    category: 'Comedy',
    categoryKey: 'comedy',
    totalEpisodes: 400,
    source: 'itunes',
  },
  {
    id: 'it-1222114325',
    collectionId: 1222114325,
    title: 'NPR News Now',
    author: 'NPR',
    artworkUrl: 'https://is1-ssl.mzstatic.com/image/thumb/Podcasts116/v4/0f/0d/33/0f0d33b8-ec89-1607-b680-fc7b5f3cb8f9/mza_14114289715149257845.jpg/600x600bb.jpg',
    feedUrl: 'https://feeds.npr.org/500005/podcast.xml',
    description: 'The latest news in five minutes, updated hourly around the clock.',
    category: 'News',
    categoryKey: 'news',
    totalEpisodes: 1000,
    source: 'itunes',
  },
  {
    id: 'it-79687345',
    collectionId: 79687345,
    title: 'All Songs Considered',
    author: 'NPR Music',
    artworkUrl: 'https://is1-ssl.mzstatic.com/image/thumb/Podcasts116/v4/9a/c4/cf/9ac4cf36-96d6-0f42-b1df-7b31a5458cc8/mza_15506818393829754251.jpg/600x600bb.jpg',
    feedUrl: 'https://feeds.npr.org/510019/podcast.xml',
    description: 'Hosts Robin Hilton and Bob Boilen spotlight new music, album discoveries, and artist interviews.',
    category: 'Music',
    categoryKey: 'music',
    totalEpisodes: 1200,
    source: 'itunes',
  },
  {
    id: 'it-1488521447',
    collectionId: 1488521447,
    title: 'The Athletic FC Podcast',
    author: 'The Athletic',
    artworkUrl: 'https://is1-ssl.mzstatic.com/image/thumb/Podcasts116/v4/0b/b5/57/0bb5578f-68cc-7b17-42b0-2323650d6df2/mza_11367048924234263653.jpg/600x600bb.jpg',
    feedUrl: 'https://feeds.megaphone.fm/theathleticfootballpodcast',
    description: 'World football coverage, Premier League analysis, Champions League stories and transfers.',
    category: 'Sports',
    categoryKey: 'sports',
    totalEpisodes: 900,
    source: 'itunes',
  },
  {
    id: 'it-1573015772',
    collectionId: 1573015772,
    title: 'Africa Daily',
    author: 'BBC World Service',
    artworkUrl: 'https://is1-ssl.mzstatic.com/image/thumb/Podcasts116/v4/e6/f6/e7/e6f6e78d-e2cf-4411-f543-4b9272b85978/mza_7130680894997149419.jpg/600x600bb.jpg',
    feedUrl: 'https://podcasts.files.bbci.co.uk/p0926h70.rss',
    description: 'Alan Kasujja takes a deep dive into a single story shaping Africa every weekday.',
    category: 'News & Africa',
    categoryKey: 'african-stories',
    totalEpisodes: 850,
    source: 'itunes',
  },
  {
    id: 'it-1292623171',
    collectionId: 1292623171,
    title: 'Criminal',
    author: 'Vox Media Podcast Network',
    artworkUrl: 'https://is1-ssl.mzstatic.com/image/thumb/Podcasts116/v4/df/89/8e/df898e77-285e-ef9c-5947-e60870fb1bd6/mza_4026204004416341902.jpg/600x600bb.jpg',
    feedUrl: 'https://feeds.megaphone.fm/criminal',
    description: 'Stories of people who have done wrong, been wronged, or gotten caught in the middle.',
    category: 'True Crime',
    categoryKey: 'true-crime',
    totalEpisodes: 290,
    source: 'itunes',
  },
  {
    id: 'it-1516552130',
    collectionId: 1516552130,
    title: 'Trash Taste Podcast',
    author: 'Trash Taste',
    artworkUrl: 'https://is1-ssl.mzstatic.com/image/thumb/Podcasts126/v4/dc/bc/a0/dcbca0ab-92a7-f6e1-7840-50081c456503/mza_4767653194265288227.jpg/600x600bb.jpg',
    feedUrl: 'https://anchor.fm/s/24d47aa4/podcast/rss',
    description: 'Anime, manga, otaku culture, gaming, and life in Tokyo with Joey, Garnt, and Connor.',
    category: 'Anime & Gaming',
    categoryKey: 'anime-gaming',
    totalEpisodes: 240,
    source: 'itunes',
  },
];

async function fetchJsonWithCorsFallback<T>(
  targetUrl: string,
  timeoutMs = 2600,
  signal?: AbortSignal
): Promise<T | null> {
  // 1) Direct CORS fetch first
  try {
    const res = await fetch(targetUrl, {
      signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(timeoutMs)]) : AbortSignal.timeout(timeoutMs),
    });
    if (res.ok) {
      return (await res.json()) as T;
    }
  } catch {
    // fall through to allorigins proxy
  }

  // 2) AllOrigins raw CORS fallback
  try {
    const proxied = `${ALLORIGINS_RAW}${encodeURIComponent(targetUrl)}`;
    const res = await fetch(proxied, {
      signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(timeoutMs + 600)]) : AbortSignal.timeout(timeoutMs + 600),
    });
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  }
}

async function fetchTextWithCorsFallback(
  targetUrl: string,
  timeoutMs = 3500,
  signal?: AbortSignal
): Promise<string | null> {
  const attempts = [
    targetUrl,
    `${ALLORIGINS_RAW}${encodeURIComponent(targetUrl)}`,
    `${CORSPROXY_RAW}${encodeURIComponent(targetUrl)}`,
  ];
  for (const url of attempts) {
    if (signal?.aborted) return null;
    try {
      const res = await fetch(url, {
        signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(timeoutMs)]) : AbortSignal.timeout(timeoutMs),
      });
      if (!res.ok) continue;
      const text = await res.text();
      if (text && text.trim().length > 40) {
        return text;
      }
    } catch {
      // try next host
    }
  }
  return null;
}

interface ItunesPodcastRaw {
  collectionId?: number;
  trackId?: number;
  collectionName?: string;
  trackName?: string;
  artistName?: string;
  feedUrl?: string;
  artworkUrl600?: string;
  artworkUrl100?: string;
  primaryGenreName?: string;
  genres?: string[];
  trackCount?: number;
  collectionViewUrl?: string;
  releaseDate?: string;
  episodeUrl?: string;
  episodeGuid?: string;
  description?: string;
  shortDescription?: string;
  trackTimeMillis?: number;
  kind?: string;
}

function mapItunesPodcastShow(it: ItunesPodcastRaw): PodcastShowSummary | null {
  const title = cleanPlainText(it.collectionName || it.trackName, 140);
  const feedUrl = String(it.feedUrl ?? '').trim();
  const collectionId = Number(it.collectionId || it.trackId || 0);
  if (!title || (!isSafeHttpUrl(feedUrl) && !collectionId)) return null;
  const artRaw = String(it.artworkUrl600 || it.artworkUrl100 || '').trim();
  const genre = cleanPlainText(it.primaryGenreName || it.genres?.[0] || 'Podcast', 60);
  return {
    id: `it-${collectionId || simpleHash(title)}`,
    collectionId: collectionId > 0 ? collectionId : undefined,
    title,
    author: cleanPlainText(it.artistName || 'Podcast Creator', 90),
    artworkUrl: isSafeHttpUrl(artRaw) ? artRaw : '',
    feedUrl: isSafeHttpUrl(feedUrl) ? feedUrl : '',
    description: cleanPlainText(it.description || it.shortDescription || '', 320),
    category: genre,
    categoryKey: classifyPodcastCategory(`${genre} ${title}`),
    totalEpisodes: Math.max(0, Number(it.trackCount ?? 0) || 0),
    source: 'itunes',
    websiteUrl: isSafeHttpUrl(it.collectionViewUrl) ? it.collectionViewUrl : undefined,
    latestEpisodeDate: typeof it.releaseDate === 'string' ? it.releaseDate : undefined,
  };
}

interface FyydPodcastRaw {
  id?: number;
  title?: string;
  author?: string;
  description?: string;
  subtitle?: string;
  xmlURL?: string;
  htmlURL?: string;
  imgURL?: string;
  layoutImageURL?: string;
  thumbImageURL?: string;
}

function mapFyydPodcastShow(raw: FyydPodcastRaw): PodcastShowSummary | null {
  const title = cleanPlainText(raw.title, 140);
  const feedUrl = String(raw.xmlURL ?? '').trim();
  if (!title || !isSafeHttpUrl(feedUrl)) return null;
  const art = [raw.imgURL, raw.layoutImageURL, raw.thumbImageURL].find((u) => isSafeHttpUrl(u)) || '';
  const desc = cleanPlainText(raw.description || raw.subtitle || '', 320);
  return {
    id: `fy-${raw.id ?? simpleHash(feedUrl)}`,
    title,
    author: cleanPlainText(raw.author || 'Podcast Creator', 90),
    artworkUrl: art,
    feedUrl,
    description: desc,
    category: 'Podcast',
    categoryKey: classifyPodcastCategory(`${title} ${desc}`),
    totalEpisodes: 0,
    source: 'fyyd',
    websiteUrl: isSafeHttpUrl(raw.htmlURL) ? raw.htmlURL : undefined,
  };
}

function mergeShows(...batches: PodcastShowSummary[][]): PodcastShowSummary[] {
  const seen = new Map<string, PodcastShowSummary>();
  for (const list of batches) {
    for (const show of list) {
      if (!show?.title) continue;
      const feedKey = show.feedUrl
        ? show.feedUrl.toLowerCase().replace(/^https?:\/\//, '').replace(/\/+$/, '')
        : '';
      const titleKey = show.title.toLowerCase().replace(/[^a-z0-9]/g, '');
      const key = feedKey || titleKey;
      if (!key) continue;
      const existing = seen.get(key);
      if (!existing) {
        seen.set(key, show);
      } else {
        seen.set(key, {
          ...existing,
          feedUrl: existing.feedUrl || show.feedUrl,
          artworkUrl: existing.artworkUrl || show.artworkUrl,
          description: existing.description || show.description,
          totalEpisodes: Math.max(existing.totalEpisodes, show.totalEpisodes),
          collectionId: existing.collectionId || show.collectionId,
        });
      }
    }
  }
  return Array.from(seen.values());
}

async function fetchItunesTrendingPodcasts(limit = 25): Promise<PodcastShowSummary[]> {
  // Fetch Apple top podcasts RSS chart + resolve full metadata/feedUrl via iTunes lookup
  const chart = await fetchJsonWithCorsFallback<{
    feed?: {
      entry?: Array<{
        id?: { attributes?: { 'im:id'?: string } };
      }>;
    };
  }>(`https://itunes.apple.com/us/rss/toppodcasts/limit=${Math.min(50, limit)}/json`, 2400);

  const ids = (chart?.feed?.entry ?? [])
    .map((e) => String(e?.id?.attributes?.['im:id'] ?? '').trim())
    .filter((id) => /^\d{4,16}$/.test(id))
    .slice(0, 25);

  if (ids.length > 0) {
    const lookup = await fetchJsonWithCorsFallback<{ results?: ItunesPodcastRaw[] }>(
      `https://itunes.apple.com/lookup?id=${ids.join(',')}&entity=podcast`,
      2600
    );
    const mapped = (lookup?.results ?? [])
      .map(mapItunesPodcastShow)
      .filter((s): s is PodcastShowSummary => Boolean(s));
    if (mapped.length > 0) return mapped;
  }

  // Backup: direct iTunes podcast search
  const search = await fetchJsonWithCorsFallback<{ results?: ItunesPodcastRaw[] }>(
    'https://itunes.apple.com/search?media=podcast&entity=podcast&term=podcast&limit=25',
    2600
  );
  return (search?.results ?? [])
    .map(mapItunesPodcastShow)
    .filter((s): s is PodcastShowSummary => Boolean(s));
}

async function searchItunesPodcastsInBrowser(
  query: string,
  limit = 25,
  signal?: AbortSignal
): Promise<PodcastShowSummary[]> {
  const data = await fetchJsonWithCorsFallback<{ results?: ItunesPodcastRaw[] }>(
    `https://itunes.apple.com/search?media=podcast&entity=podcast&term=${encodeURIComponent(
      query
    )}&limit=${Math.min(50, limit)}`,
    2500,
    signal
  );
  return (data?.results ?? [])
    .map(mapItunesPodcastShow)
    .filter((s): s is PodcastShowSummary => Boolean(s));
}

async function searchFyydPodcastsInBrowser(
  query: string,
  count = 20,
  signal?: AbortSignal
): Promise<PodcastShowSummary[]> {
  const data = await fetchJsonWithCorsFallback<{ data?: FyydPodcastRaw[] }>(
    `https://api.fyyd.de/0.2/search/podcast?term=${encodeURIComponent(query)}&count=${Math.min(
      30,
      count
    )}`,
    2600,
    signal
  );
  return (data?.data ?? [])
    .map(mapFyydPodcastShow)
    .filter((s): s is PodcastShowSummary => Boolean(s));
}

function parseTimestampChaptersFromDescription(
  descRaw: string,
  durationSec: number
): PodcastChapter[] {
  const plain = cleanPlainText(descRaw.replace(/<br\s*\/?>|<\/p>/gi, '\n'), 4000);
  const lines = plain.split(/\r?\n/);
  const chapters: PodcastChapter[] = [];
  const seen = new Set<number>();
  for (const line of lines) {
    const m =
      /^(?:[-•*]\s*)?(?:\[|\()?((\d{1,2}:)?\d{1,2}:\d{2})(?:\]|\))?\s*(?:[-–—:]\s*)?(.{2,90})$/.exec(
        line.trim()
      );
    if (!m) continue;
    const sec = parseDurationSec(m[1]);
    const label = m[3].trim();
    if (!label || seen.has(sec)) continue;
    if (durationSec > 0 && sec >= durationSec) continue;
    seen.add(sec);
    chapters.push({ title: label, startTimeSec: sec });
    if (chapters.length >= 30) break;
  }
  chapters.sort((a, b) => a.startTimeSec - b.startTimeSec);
  return chapters;
}

function getTagText(el: Element, tagNames: string[]): string {
  for (const name of tagNames) {
    const byName = el.getElementsByTagName(name);
    if (byName.length > 0 && byName[0].textContent) {
      return byName[0].textContent.trim();
    }
    const local = name.includes(':') ? name.split(':')[1] : name;
    const all = el.getElementsByTagName('*');
    for (let i = 0; i < all.length; i++) {
      const node = all[i];
      if (node.localName === local && node.textContent) {
        return node.textContent.trim();
      }
    }
  }
  return '';
}

function getTagAttr(el: Element, localTag: string, attrNames: string[]): string {
  const all = el.getElementsByTagName('*');
  for (let i = 0; i < all.length; i++) {
    const node = all[i];
    if (node.localName === localTag || node.tagName.toLowerCase() === localTag.toLowerCase()) {
      for (const attr of attrNames) {
        const val = node.getAttribute(attr);
        if (val && val.trim()) return val.trim();
      }
    }
  }
  return '';
}

function parsePodcastRssXml(
  xmlText: string,
  show: PodcastShowSummary
): { podcast: PodcastShowSummary; episodes: PodcastEpisodeItem[] } {
  if (typeof DOMParser === 'undefined') {
    return { podcast: show, episodes: [] };
  }
  const doc = new DOMParser().parseFromString(xmlText, 'text/xml');
  const channel = doc.querySelector('channel') || doc.querySelector('feed');
  if (!channel) return { podcast: show, episodes: [] };

  const channelTitle = cleanPlainText(getTagText(channel, ['title']), 140) || show.title;
  const channelAuthor =
    cleanPlainText(getTagText(channel, ['itunes:author', 'author', 'managingEditor']), 90) ||
    show.author;
  const channelDesc =
    cleanPlainText(getTagText(channel, ['itunes:summary', 'description', 'subtitle']), 320) ||
    show.description;
  const channelArt =
    getTagAttr(channel, 'image', ['href', 'url']) ||
    cleanPlainText(getTagText(channel, ['url']), 300) ||
    show.artworkUrl;

  const updatedShow: PodcastShowSummary = {
    ...show,
    title: channelTitle || show.title,
    author: channelAuthor || show.author,
    description: channelDesc || show.description,
    artworkUrl: isSafeHttpUrl(channelArt) ? channelArt : show.artworkUrl,
  };

  const rawItems = Array.from(doc.getElementsByTagName('item'));
  const entries = rawItems.length > 0 ? rawItems : Array.from(doc.getElementsByTagName('entry'));
  const episodes: PodcastEpisodeItem[] = [];

  for (let idx = 0; idx < Math.min(entries.length, 60); idx++) {
    const item = entries[idx];
    const title = cleanPlainText(getTagText(item, ['title']), 160);
    if (!title) continue;

    // Extract enclosure or media:content audio URL
    let audioUrl = '';
    const enclosures = item.getElementsByTagName('enclosure');
    for (let j = 0; j < enclosures.length; j++) {
      const candidate = enclosures[j].getAttribute('url')?.trim() || '';
      const type = (enclosures[j].getAttribute('type') || '').toLowerCase();
      if (isSafeHttpUrl(candidate) && (!type || type.startsWith('audio') || /\.(mp3|m4a|aac|ogg|opus)/i.test(candidate))) {
        audioUrl = candidate;
        break;
      }
    }
    if (!audioUrl) {
      const mediaUrl = getTagAttr(item, 'content', ['url']);
      if (isSafeHttpUrl(mediaUrl) && !isLikelyHtmlAudioUrl(mediaUrl)) {
        audioUrl = mediaUrl;
      }
    }
    if (!audioUrl || isLikelyHtmlAudioUrl(audioUrl)) continue;

    const guid =
      getTagText(item, ['guid', 'id']) || `${updatedShow.id}:${idx}:${simpleHash(audioUrl)}`;
    const rawDesc =
      getTagText(item, ['content:encoded', 'description', 'itunes:summary', 'summary']) || '';
    const durationSec = parseDurationSec(getTagText(item, ['itunes:duration', 'duration']));
    const epArt = getTagAttr(item, 'image', ['href']) || updatedShow.artworkUrl;
    const pubDate = getTagText(item, ['pubDate', 'published', 'updated']);
    const epNumRaw = Number(getTagText(item, ['itunes:episode']));
    const chaptersUrl = getTagAttr(item, 'chapters', ['url']);
    const transcriptUrl = getTagAttr(item, 'transcript', ['url']);
    const inlineChapters = parseTimestampChaptersFromDescription(rawDesc, durationSec);

    episodes.push({
      id: `ep-${simpleHash(guid)}`,
      podcastId: updatedShow.id,
      podcastTitle: updatedShow.title,
      podcastAuthor: updatedShow.author,
      podcastArtworkUrl: updatedShow.artworkUrl,
      feedUrl: updatedShow.feedUrl,
      title,
      description: cleanPlainText(rawDesc, 320),
      pubDate,
      durationSec,
      audioUrl,
      artworkUrl: isSafeHttpUrl(epArt) ? epArt : updatedShow.artworkUrl,
      episodeNumber: Number.isFinite(epNumRaw) && epNumRaw > 0 ? epNumRaw : undefined,
      downloadAllowed: true,
      chaptersUrl: isSafeHttpUrl(chaptersUrl) ? chaptersUrl : undefined,
      chapters: inlineChapters.length > 0 ? inlineChapters : undefined,
      transcriptUrl: isSafeHttpUrl(transcriptUrl) ? transcriptUrl : undefined,
      link: getTagText(item, ['link']) || undefined,
    });
  }

  return {
    podcast: {
      ...updatedShow,
      totalEpisodes: Math.max(updatedShow.totalEpisodes, entries.length),
    },
    episodes,
  };
}

async function fetchItunesEpisodesFallback(show: PodcastShowSummary): Promise<PodcastEpisodeItem[]> {
  if (!show.collectionId) return [];
  const data = await fetchJsonWithCorsFallback<{ results?: ItunesPodcastRaw[] }>(
    `https://itunes.apple.com/lookup?id=${show.collectionId}&media=podcast&entity=podcastEpisode&limit=30`,
    2800
  );
  const out: PodcastEpisodeItem[] = [];
  for (const r of data?.results ?? []) {
    if (!r.episodeUrl || !isSafeHttpUrl(r.episodeUrl) || isLikelyHtmlAudioUrl(r.episodeUrl)) {
      continue;
    }
    const title = cleanPlainText(r.trackName || r.collectionName, 160);
    if (!title) continue;
    out.push({
      id: `ep-${simpleHash(String(r.episodeGuid || r.trackId || r.episodeUrl))}`,
      podcastId: show.id,
      podcastTitle: show.title,
      podcastAuthor: show.author,
      podcastArtworkUrl: show.artworkUrl,
      feedUrl: show.feedUrl,
      title,
      description: cleanPlainText(r.description || r.shortDescription || '', 320),
      pubDate: r.releaseDate || '',
      durationSec:
        typeof r.trackTimeMillis === 'number' && r.trackTimeMillis > 0
          ? Math.round(r.trackTimeMillis / 1000)
          : 0,
      audioUrl: r.episodeUrl,
      artworkUrl: show.artworkUrl,
      downloadAllowed: true,
    });
  }
  return out;
}

export async function fetchPodcastEpisodesInBrowser(
  show: PodcastShowSummary,
  page = 1,
  limit = 20
): Promise<PodcastEpisodesResponse> {
  const safePage = Math.max(1, page);
  const safeLimit = Math.max(1, limit);
  const cacheKey = `eps:${show.id}`;
  const cached = readPodCache<{ podcast: PodcastShowSummary; allEpisodes: PodcastEpisodeItem[] }>(
    cacheKey
  );

  let resolvedShow = show;
  let allEpisodes: PodcastEpisodeItem[] = cached?.allEpisodes ?? [];

  if (!cached || allEpisodes.length === 0) {
    // 1) Resolve feedUrl via iTunes lookup if missing
    if (!resolvedShow.feedUrl && resolvedShow.collectionId) {
      const lookup = await fetchJsonWithCorsFallback<{ results?: ItunesPodcastRaw[] }>(
        `https://itunes.apple.com/lookup?id=${resolvedShow.collectionId}&entity=podcast`,
        2200
      );
      const found = lookup?.results?.[0];
      if (found?.feedUrl && isSafeHttpUrl(found.feedUrl)) {
        resolvedShow = {
          ...resolvedShow,
          feedUrl: found.feedUrl,
          artworkUrl: resolvedShow.artworkUrl || found.artworkUrl600 || found.artworkUrl100 || '',
        };
      }
    }

    // 2) Parse creator RSS via AllOrigins / direct CORS
    if (resolvedShow.feedUrl) {
      const xmlText = await fetchTextWithCorsFallback(resolvedShow.feedUrl, 3800);
      if (xmlText) {
        const parsed = parsePodcastRssXml(xmlText, resolvedShow);
        resolvedShow = parsed.podcast;
        allEpisodes = parsed.episodes;
      }
    }

    // 3) Fallback to iTunes podcastEpisode lookup if RSS host blocked XML
    if (allEpisodes.length === 0 && resolvedShow.collectionId) {
      allEpisodes = await fetchItunesEpisodesFallback(resolvedShow);
    }

    if (allEpisodes.length > 0) {
      writePodCache(cacheKey, { podcast: resolvedShow, allEpisodes });
    }
  } else {
    resolvedShow = cached.podcast;
  }

  const startIdx = (safePage - 1) * safeLimit;
  const pageEps = allEpisodes.slice(startIdx, startIdx + safeLimit);
  return {
    podcast: resolvedShow,
    episodes: pageEps,
    page: safePage,
    limit: safeLimit,
    total: allEpisodes.length,
    hasMore: startIdx + pageEps.length < allEpisodes.length,
  };
}

export async function fetchPodcastHomeInBrowser(): Promise<PodcastHomePayload> {
  const cached = readPodCache<PodcastHomePayload>('home:v2');
  if (cached && cached.trendingPodcasts.length >= 20) {
    return cached;
  }

  const [itRes, fyRes] = await Promise.allSettled([
    fetchItunesTrendingPodcasts(25),
    searchFyydPodcastsInBrowser('news tech music culture', 10),
  ]);

  const liveIt = itRes.status === 'fulfilled' ? itRes.value : [];
  const liveFy = fyRes.status === 'fulfilled' ? fyRes.value : [];
  const trendingPodcasts = mergeShows(liveIt, liveFy, CURATED_TRENDING_PODCASTS).slice(0, 20);

  // Pull latest playable episodes from top 3 shows concurrently (fast ~2.5s cap)
  const topShowsForEpisodes = trendingPodcasts.slice(0, 3);
  const epResults = await Promise.allSettled(
    topShowsForEpisodes.map((s) => fetchPodcastEpisodesInBrowser(s, 1, 5))
  );
  const newEpisodes: PodcastEpisodeItem[] = [];
  const seenEpIds = new Set<string>();
  for (const r of epResults) {
    if (r.status !== 'fulfilled') continue;
    for (const ep of r.value.episodes.slice(0, 4)) {
      if (!seenEpIds.has(ep.id)) {
        seenEpIds.add(ep.id);
        newEpisodes.push(ep);
      }
    }
  }

  const payload: PodcastHomePayload = {
    trendingPodcasts,
    newEpisodes: newEpisodes.slice(0, 12),
    categories: [...PODCAST_CATEGORIES],
    updatedAt: new Date().toISOString(),
  };

  if (trendingPodcasts.length > 0) {
    writePodCache('home:v2', payload);
  }
  return payload;
}

export async function searchPodcastsInBrowser(
  query: string,
  page = 1,
  limit = 20,
  signal?: AbortSignal
): Promise<PodcastSearchResponse> {
  const cleanQ = query.trim();
  const safePage = Math.max(1, page);
  const safeLimit = Math.max(1, limit);
  if (!cleanQ) {
    return {
      query: '',
      podcasts: [],
      page: safePage,
      limit: safeLimit,
      total: 0,
      hasMore: false,
      sourcesUsed: [],
    };
  }

  const [itRes, fyRes] = await Promise.allSettled([
    searchItunesPodcastsInBrowser(cleanQ, 25, signal),
    searchFyydPodcastsInBrowser(cleanQ, 20, signal),
  ]);
  const itList = itRes.status === 'fulfilled' ? itRes.value : [];
  const fyList = fyRes.status === 'fulfilled' ? fyRes.value : [];

  const qTerms = cleanQ.toLowerCase().split(/\s+/).filter(Boolean);
  const localMatches = CURATED_TRENDING_PODCASTS.filter((p) => {
    const hay = `${p.title} ${p.author} ${p.category} ${p.description}`.toLowerCase();
    return qTerms.every((t) => hay.includes(t));
  });

  const merged = mergeShows(itList, fyList, localMatches);
  const startIdx = (safePage - 1) * safeLimit;
  const paged = merged.slice(startIdx, startIdx + safeLimit);
  const sourcesUsed: string[] = [];
  if (itList.length > 0) sourcesUsed.push('iTunes');
  if (fyList.length > 0) sourcesUsed.push('Fyyd');
  if (localMatches.length > 0) sourcesUsed.push('RSS Catalog');

  return {
    query: cleanQ,
    podcasts: paged,
    page: safePage,
    limit: safeLimit,
    total: merged.length,
    hasMore: startIdx + paged.length < merged.length,
    sourcesUsed,
  };
}

export async function fetchPodcastCategoryInBrowser(
  categoryKey: PodcastCategoryKey,
  page = 1,
  limit = 30
): Promise<PodcastCategoryResponse> {
  const catInfo = resolvePodcastCategoryInfo(categoryKey);
  const safePage = Math.max(1, page);
  const safeLimit = Math.max(1, limit);

  const [itRes, fyRes] = await Promise.allSettled([
    searchItunesPodcastsInBrowser(catInfo.query, 30),
    searchFyydPodcastsInBrowser(catInfo.label, 20),
  ]);
  const itList = itRes.status === 'fulfilled' ? itRes.value : [];
  const fyList = fyRes.status === 'fulfilled' ? fyRes.value : [];
  const localMatches = CURATED_TRENDING_PODCASTS.filter(
    (p) => p.categoryKey === catInfo.key
  );

  const merged = mergeShows(localMatches, itList, fyList);
  const startIdx = (safePage - 1) * safeLimit;
  const paged = merged.slice(startIdx, startIdx + safeLimit);

  return {
    category: catInfo,
    podcasts: paged,
    page: safePage,
    limit: safeLimit,
    total: merged.length,
    hasMore: startIdx + paged.length < merged.length,
  };
}

export async function resolvePodcastPlayInBrowser(
  episode: PodcastEpisodeItem,
  forceRefresh = false
): Promise<{
  ok: true;
  episodeId: string;
  podcastId: string;
  audioUrl: string;
  lightStreamUrl: string;
  highStreamUrl: string;
  source: 'rss' | 'itunes';
  sourceLabel: 'Playing via RSS';
  durationSec: number;
  cached: boolean;
} | null> {
  let finalUrl = episode.audioUrl?.trim() || '';
  let finalDur = episode.durationSec || 0;

  if ((forceRefresh || !isSafeHttpUrl(finalUrl) || isLikelyHtmlAudioUrl(finalUrl)) && episode.feedUrl) {
    const epsResp = await fetchPodcastEpisodesInBrowser(
      {
        id: episode.podcastId || 'pod-rss',
        title: episode.podcastTitle,
        author: episode.podcastAuthor,
        artworkUrl: episode.podcastArtworkUrl,
        feedUrl: episode.feedUrl,
        description: '',
        category: 'Podcast',
        totalEpisodes: 0,
        source: 'itunes',
      },
      1,
      20
    );
    const matched =
      epsResp.episodes.find(
        (e) =>
          e.id === episode.id ||
          e.title.toLowerCase().trim() === episode.title.toLowerCase().trim()
      ) ?? epsResp.episodes[0];
    if (matched && isSafeHttpUrl(matched.audioUrl) && !isLikelyHtmlAudioUrl(matched.audioUrl)) {
      finalUrl = matched.audioUrl;
      finalDur = matched.durationSec || finalDur;
    }
  }

  if (!isSafeHttpUrl(finalUrl) || isLikelyHtmlAudioUrl(finalUrl)) {
    return null;
  }

  return {
    ok: true,
    episodeId: episode.id,
    podcastId: episode.podcastId || 'pod-rss',
    audioUrl: finalUrl,
    lightStreamUrl: finalUrl,
    highStreamUrl: finalUrl,
    source: 'rss',
    sourceLabel: 'Playing via RSS',
    durationSec: finalDur,
    cached: false,
  };
}

export async function fetchPodcastChaptersTranscriptInBrowser(
  chaptersUrl?: string,
  transcriptUrl?: string,
  signal?: AbortSignal
): Promise<PodcastChaptersTranscriptResponse> {
  const chapters: PodcastChapter[] = [];
  const transcript: PodcastTranscriptCue[] = [];

  if (isSafeHttpUrl(chaptersUrl)) {
    const json = await fetchJsonWithCorsFallback<{
      chapters?: Array<{ startTime?: number; endTime?: number; title?: string; img?: string; url?: string }>;
    }>(chaptersUrl, 2500, signal);
    if (Array.isArray(json?.chapters)) {
      for (const ch of json.chapters) {
        if (typeof ch.startTime === 'number' && ch.title) {
          chapters.push({
            title: cleanPlainText(ch.title, 120),
            startTimeSec: Math.max(0, Math.floor(ch.startTime)),
            endTimeSec: typeof ch.endTime === 'number' ? Math.floor(ch.endTime) : undefined,
            img: isSafeHttpUrl(ch.img) ? ch.img : undefined,
            url: isSafeHttpUrl(ch.url) ? ch.url : undefined,
          });
        }
      }
    }
  }

  if (isSafeHttpUrl(transcriptUrl)) {
    const rawText = await fetchTextWithCorsFallback(transcriptUrl, 2800, signal);
    if (rawText) {
      const blocks = rawText.split(/\r?\n\r?\n+/);
      for (const block of blocks) {
        const m = /((\d{1,2}:)?\d{1,2}:\d{2})[.,\d]*\s*-->\s*((\d{1,2}:)?\d{1,2}:\d{2})/.exec(block);
        if (!m) continue;
        const startSec = parseDurationSec(m[1]);
        const endSec = parseDurationSec(m[3]);
        const text = cleanPlainText(block.split('\n').slice(1).join(' '), 300);
        if (text) {
          transcript.push({ startSec, endSec, text });
        }
      }
    }
  }

  return {
    chapters,
    transcript,
    hasChapters: chapters.length > 0,
    hasTranscript: transcript.length > 0,
  };
}
