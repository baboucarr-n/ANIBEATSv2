import type { BeatsRoomKey } from './beatsRoomsData';
import type { YouTubeRoomSong } from '../components/WatchOnYouTubeRoomTab';
import { RAP_YOUTUBE_100 } from './rap-youtube-100.js';
import { RNB_YOUTUBE_100 } from './rnb-youtube-100.js';
import { AFRICAN_YOUTUBE_100 } from './african-youtube-100.js';
import { CLASSICAL_YOUTUBE_100 } from './classical-youtube-100.js';
import { LOFI_YOUTUBE_100 } from './lofi-youtube-100.js';
import { STUDY_YOUTUBE_100 } from './study-youtube-100.js';
import { ELSEWHERE_YOUTUBE_100 } from './elsewhere-youtube-100.js';
import { RADAR_YOUTUBE_100 } from './radar-youtube-100.js';

export const YOUTUBE_ROOMS_CATALOG: Record<BeatsRoomKey, YouTubeRoomSong[]> = {
  rap: RAP_YOUTUBE_100 as YouTubeRoomSong[],
  rnb: RNB_YOUTUBE_100 as YouTubeRoomSong[],
  'african-music': AFRICAN_YOUTUBE_100 as YouTubeRoomSong[],
  'classical-piano': CLASSICAL_YOUTUBE_100 as YouTubeRoomSong[],
  lofi: LOFI_YOUTUBE_100 as YouTubeRoomSong[],
  'study-music': STUDY_YOUTUBE_100 as YouTubeRoomSong[],
  elsewhere: ELSEWHERE_YOUTUBE_100 as YouTubeRoomSong[],
  'on-the-radar': RADAR_YOUTUBE_100 as YouTubeRoomSong[],
};
