export type PodcastCategoryKey =
  | 'music'
  | 'tech'
  | 'sports'
  | 'business'
  | 'motivation'
  | 'comedy'
  | 'true-crime'
  | 'african-stories'
  | 'study-learning'
  | 'anime-gaming'
  | 'news'
  | 'health';

export interface PodcastCategoryInfo {
  key: PodcastCategoryKey;
  label: string;
  query: string;
  accentNote: string;
}

export const PODCAST_CATEGORIES: PodcastCategoryInfo[] = [
  { key: 'music', label: 'Music', query: 'music history album review hip hop', accentNote: 'Albums, artists & production' },
  { key: 'tech', label: 'Tech', query: 'technology software engineering AI', accentNote: 'Software, founders & future' },
  { key: 'sports', label: 'Football / Sports', query: 'football soccer premier league sports', accentNote: 'Match analysis & stories' },
  { key: 'business', label: 'Business', query: 'business entrepreneurship startups', accentNote: 'Founders & strategy' },
  { key: 'motivation', label: 'Motivation', query: 'motivation mindset self improvement', accentNote: 'Habits, drive & clarity' },
  { key: 'comedy', label: 'Comedy', query: 'comedy standup conversation', accentNote: 'Stories & sharp banter' },
  { key: 'true-crime', label: 'True Crime', query: 'true crime investigative journalism', accentNote: 'Investigations & mysteries' },
  { key: 'african-stories', label: 'African Stories', query: 'african stories africa culture history', accentNote: 'Voices & storytelling across Africa' },
  { key: 'study-learning', label: 'Study / Learning', query: 'history science learning education', accentNote: 'Deep dives & lectures' },
  { key: 'anime-gaming', label: 'Anime / Gaming', query: 'anime manga video games', accentNote: 'Reviews, lore & industry' },
  { key: 'news', label: 'News', query: 'daily world news headlines journalism', accentNote: 'Daily briefings & global affairs' },
  { key: 'health', label: 'Health', query: 'health neuroscience wellness fitness', accentNote: 'Wellness, fitness & longevity' },
];

export interface PodcastShowSummary {
  id: string;
  collectionId?: number;
  podcastIndexId?: number;
  title: string;
  author: string;
  artworkUrl: string;
  feedUrl: string;
  description: string;
  category: string;
  categoryKey?: PodcastCategoryKey;
  totalEpisodes: number;
  source: 'podcastindex' | 'itunes' | 'fyyd';
  websiteUrl?: string;
  language?: string;
  latestEpisodeDate?: string;
}

export interface PodcastChapter {
  title: string;
  startTimeSec: number;
  endTimeSec?: number;
  img?: string;
  url?: string;
}

export interface PodcastTranscriptCue {
  startSec: number;
  endSec?: number;
  text: string;
  speaker?: string;
}

export interface PodcastEpisodeItem {
  id: string;
  podcastId: string;
  podcastTitle: string;
  podcastAuthor: string;
  podcastArtworkUrl: string;
  feedUrl: string;
  title: string;
  description: string;
  pubDate: string;
  durationSec: number;
  audioUrl: string;
  artworkUrl?: string;
  episodeNumber?: number;
  downloadAllowed: boolean;
  chaptersUrl?: string;
  chapters?: PodcastChapter[];
  transcriptUrl?: string;
  transcriptType?: string;
  link?: string;
}

export interface PodcastContinueItem {
  episode: PodcastEpisodeItem;
  positionSec: number;
  durationSec: number;
  updatedAt: string;
}

export interface PodcastClipItem {
  id: string;
  episodeId: string;
  podcastId: string;
  podcastTitle: string;
  podcastAuthor: string;
  episodeTitle: string;
  artworkUrl: string;
  audioUrl: string;
  feedUrl?: string;
  startSec: number;
  endSec: number;
  createdBy: string;
  createdAt: string;
}

export interface PodcastHomePayload {
  trendingPodcasts: PodcastShowSummary[];
  newEpisodes: PodcastEpisodeItem[];
  categories: PodcastCategoryInfo[];
  updatedAt: string;
}

export interface PodcastSearchResponse {
  query: string;
  podcasts: PodcastShowSummary[];
  page: number;
  limit: number;
  total: number;
  hasMore: boolean;
  sourcesUsed: string[];
}

export interface PodcastCategoryResponse {
  category: PodcastCategoryInfo;
  podcasts: PodcastShowSummary[];
  page: number;
  limit: number;
  total: number;
  hasMore: boolean;
}

export interface PodcastEpisodesResponse {
  podcast: PodcastShowSummary;
  episodes: PodcastEpisodeItem[];
  page: number;
  limit: number;
  total: number;
  hasMore: boolean;
}

export interface PodcastChaptersTranscriptResponse {
  chapters: PodcastChapter[];
  transcript: PodcastTranscriptCue[];
  hasChapters: boolean;
  hasTranscript: boolean;
}

export interface PodcastUserSyncPayload {
  username: string;
  followedPodcasts: PodcastShowSummary[];
  continueListening: PodcastContinueItem[];
  updatedAt: string;
}
