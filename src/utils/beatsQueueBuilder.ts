import {
  BEATS_ROOMS,
  CLASSIC_RNB_CRATES,
  DAILY_DROP_TRACK,
  ELSEWHERE_ARTISTS,
  MODERN_RNB_PLAYLISTS,
  ON_THE_RADAR_EMERGING_VOICES,
  OTHER_ROOMS_CONTENT,
  type OriginalStandardRoomKey,
} from '../data/beatsRoomsData';
import type { SonicTrackItem } from '../types/sonicOrb';

const ENERGY_PROFILES_BY_COLLECTION: Record<string, SonicTrackItem['energyProfile']> = {
  'daily-drop': { bpm: 88, warmth: 0.84, depth: 0.76 },
  'rnb-now': { bpm: 92, warmth: 0.78, depth: 0.72 },
  'new-rnb-july-2026': { bpm: 96, warmth: 0.72, depth: 0.7 },
  'rising-now-rnb-soul': { bpm: 84, warmth: 0.85, depth: 0.68 },
  'fresh-finds-rnb': { bpm: 88, warmth: 0.82, depth: 0.74 },
  'rnb-x': { bpm: 98, warmth: 0.7, depth: 0.8 },
  'vanguard-alt-rnb': { bpm: 104, warmth: 0.45, depth: 0.78 },
  'alt-rnb-neo-soul': { bpm: 82, warmth: 0.68, depth: 0.72 },
  'classic-90s': { bpm: 86, warmth: 0.82, depth: 0.75 },
  'slow-jams-2000s': { bpm: 78, warmth: 0.85, depth: 0.72 },
  'traditional-soul': { bpm: 80, warmth: 0.88, depth: 0.7 },
  'rap-rotation': { bpm: 124, warmth: 0.65, depth: 0.92 },
  'rap-sotw': { bpm: 138, warmth: 0.55, depth: 0.94 },
  'african-roots': { bpm: 112, warmth: 0.88, depth: 0.86 },
  'african-amapiano': { bpm: 114, warmth: 0.85, depth: 0.9 },
  'piano-felt': { bpm: 70, warmth: 0.4, depth: 0.42 },
  'piano-orchestral': { bpm: 76, warmth: 0.52, depth: 0.65 },
  'lofi-beats': { bpm: 78, warmth: 0.62, depth: 0.58 },
  'lofi-night-drive': { bpm: 116, warmth: 0.34, depth: 0.82 },
  'study-deep': { bpm: 74, warmth: 0.3, depth: 0.48 },
  'study-acoustic': { bpm: 72, warmth: 0.42, depth: 0.45 },
  elsewhere: { bpm: 102, warmth: 0.74, depth: 0.78 },
  'on-the-radar': { bpm: 94, warmth: 0.76, depth: 0.72 },
};

/**
 * Builds the canonical listening queue across all 8 rooms where EVERY track supports:
 * 1. ANIBEATS Play (full MP3 in bottom player)
 * 2. Spotify (Spotify preview + Open in Spotify button)
 * 3. Watch Video (YouTube embed inside ANIBEATS)
 */
export function buildBeatsSonicQueue(): SonicTrackItem[] {
  const queue: SonicTrackItem[] = [
    {
      id: DAILY_DROP_TRACK.id,
      title: DAILY_DROP_TRACK.title,
      artist: DAILY_DROP_TRACK.artist,
      collection: 'Daily Drop · SOS / R&B Now',
      roomKey: 'rnb',
      roomLabel: '02 · R&B / Daily Drop',
      platform: 'Spotify',
      spotifyUrl: DAILY_DROP_TRACK.spotifyUrl,
      openLinkUrl: DAILY_DROP_TRACK.spotifyUrl,
      mp3Url: DAILY_DROP_TRACK.mp3Url,
      previewUrl: DAILY_DROP_TRACK.previewUrl,
      youtubeVideoId: DAILY_DROP_TRACK.youtubeVideoId,
      durationMs: DAILY_DROP_TRACK.durationMs,
      note: 'Calm moment before the chaos — SZA on SOS.',
      energyProfile: ENERGY_PROFILES_BY_COLLECTION['daily-drop'],
    },
  ];

  for (const playlist of MODERN_RNB_PLAYLISTS) {
    const profile =
      ENERGY_PROFILES_BY_COLLECTION[playlist.id] ?? { bpm: 90, warmth: 0.72, depth: 0.7 };
    for (const track of playlist.tracks) {
      queue.push({
        id: track.id,
        title: track.title,
        artist: track.artist,
        collection: `${playlist.title} · Modern R&B`,
        roomKey: 'rnb',
        roomLabel: '02 · R&B / Modern R&B',
        platform: 'Spotify',
        spotifyUrl: track.spotifyUrl,
        openLinkUrl: track.spotifyUrl,
        mp3Url: track.mp3Url,
        previewUrl: track.previewUrl,
        youtubeVideoId: track.youtubeVideoId,
        durationMs: track.durationMs,
        note: `${playlist.title}: ${playlist.subtitle}`,
        energyProfile: profile,
      });
    }
  }

  for (const crate of CLASSIC_RNB_CRATES) {
    const profile =
      ENERGY_PROFILES_BY_COLLECTION[crate.id] ?? { bpm: 84, warmth: 0.82, depth: 0.72 };
    for (const track of crate.tracks) {
      queue.push({
        id: track.id,
        title: track.title,
        artist: track.artist,
        collection: `${crate.title} · ${crate.era}`,
        roomKey: 'rnb',
        roomLabel: `02 · R&B / ${crate.title}`,
        platform: 'Spotify',
        spotifyUrl: track.spotifyUrl,
        openLinkUrl: track.spotifyUrl,
        mp3Url: track.mp3Url,
        previewUrl: track.previewUrl,
        youtubeVideoId: track.youtubeVideoId,
        durationMs: track.durationMs,
        note: crate.sound,
        energyProfile: profile,
      });
    }
  }

  const otherRoomKeys: OriginalStandardRoomKey[] = [
    'rap',
    'african-music',
    'classical-piano',
    'lofi',
    'study-music',
  ];

  for (const roomKey of otherRoomKeys) {
    const meta = BEATS_ROOMS.find((r) => r.key === roomKey);
    const items = OTHER_ROOMS_CONTENT[roomKey];
    for (const item of items) {
      const profile =
        ENERGY_PROFILES_BY_COLLECTION[item.id] ?? { bpm: 96, warmth: 0.5, depth: 0.65 };
      for (const track of item.tracks) {
        queue.push({
          id: track.id,
          title: track.title,
          artist: track.artist,
          collection: `${item.title} · ${meta?.label ?? roomKey.toUpperCase()}`,
          roomKey,
          roomLabel: `${meta?.number ?? ''} · ${meta?.label ?? roomKey}`,
          platform: 'Spotify',
          spotifyUrl: track.spotifyUrl,
          openLinkUrl: track.spotifyUrl,
          mp3Url: track.mp3Url,
          previewUrl: track.previewUrl,
          youtubeVideoId: track.youtubeVideoId,
          durationMs: track.durationMs,
          note: `${item.title}: ${item.description}`,
          energyProfile: profile,
        });
      }
    }
  }

  for (const entry of ELSEWHERE_ARTISTS) {
    queue.push({
      id: entry.track.id,
      title: entry.track.title,
      artist: entry.track.artist,
      collection: `${entry.country} · ${entry.genre}`,
      roomKey: 'elsewhere',
      roomLabel: '07 · ELSEWHERE',
      platform: 'Spotify',
      spotifyUrl: entry.track.spotifyUrl,
      openLinkUrl: entry.track.spotifyUrl,
      mp3Url: entry.track.mp3Url,
      previewUrl: entry.track.previewUrl,
      youtubeVideoId: entry.track.youtubeVideoId,
      durationMs: entry.track.durationMs,
      note: entry.editorialNote,
      energyProfile: ENERGY_PROFILES_BY_COLLECTION.elsewhere,
    });
  }

  for (const voice of ON_THE_RADAR_EMERGING_VOICES) {
    queue.push({
      id: voice.track.id,
      title: voice.track.title,
      artist: voice.track.artist,
      collection: `Emerging · ${voice.origin}`,
      roomKey: 'on-the-radar',
      roomLabel: '08 · ON THE RADAR',
      platform: 'Spotify',
      spotifyUrl: voice.track.spotifyUrl,
      openLinkUrl: voice.track.spotifyUrl,
      mp3Url: voice.track.mp3Url,
      previewUrl: voice.track.previewUrl,
      youtubeVideoId: voice.track.youtubeVideoId,
      durationMs: voice.track.durationMs,
      note: voice.signalNote,
      energyProfile: ENERGY_PROFILES_BY_COLLECTION['on-the-radar'],
    });
  }

  return queue;
}
