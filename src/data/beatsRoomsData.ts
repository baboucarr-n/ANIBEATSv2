export type BeatsRoomKey =
  | 'rap'
  | 'rnb'
  | 'african-music'
  | 'classical-piano'
  | 'lofi'
  | 'study-music'
  | 'elsewhere'
  | 'on-the-radar';

export type OriginalStandardRoomKey =
  | 'rap'
  | 'african-music'
  | 'classical-piano'
  | 'lofi'
  | 'study-music';

export interface BeatsRoomMeta {
  key: BeatsRoomKey;
  number: string;
  label: string;
  subtitle: string;
  accentNote: string;
}

/**
 * Complete 8-room BEATS architecture:
 * 01 Rap, 02 R&B (+ Modern R&B), 03 African Music, 04 Classical & Piano,
 * 05 Lo-Fi, 06 Study Music, 07 ELSEWHERE (15 international artists), 08 ON THE RADAR.
 */
export const BEATS_ROOMS: BeatsRoomMeta[] = [
  {
    key: 'rap',
    number: '01',
    label: 'RAP',
    subtitle: 'Bars on replay, heavy percussion, and late-night rotation.',
    accentNote: 'Lyricism & Rotation',
  },
  {
    key: 'rnb',
    number: '02',
    label: 'R&B',
    subtitle: 'Modern R&B curation separated intentionally from 90s & Soul crates.',
    accentNote: 'Modern R&B & Classic Crates',
  },
  {
    key: 'african-music',
    number: '03',
    label: 'AFRICAN MUSIC',
    subtitle: 'Afrobeats, Highlife, Alté, and Amapiano percussive warmth.',
    accentNote: 'Roots & Contemporary Pulse',
  },
  {
    key: 'classical-piano',
    number: '04',
    label: 'CLASSICAL & PIANO',
    subtitle: 'Acoustic stillness, felt keys, and chamber strings.',
    accentNote: 'Felt Keys & Score',
  },
  {
    key: 'lofi',
    number: '05',
    label: 'LO-FI',
    subtitle: 'Dusty tape loops, soft Rhodes chords, and midnight drive.',
    accentNote: 'Tape Warmth',
  },
  {
    key: 'study-music',
    number: '06',
    label: 'STUDY MUSIC',
    subtitle: 'Uncluttered instrumental sessions engineered for deep focus.',
    accentNote: 'Headphones Focus',
  },
  {
    key: 'elsewhere',
    number: '07',
    label: 'ELSEWHERE',
    subtitle: 'Fifteen international voices curated across borders, dialects, and time zones.',
    accentNote: '15 International Artists',
  },
  {
    key: 'on-the-radar',
    number: '08',
    label: 'ON THE RADAR',
    subtitle: 'Emerging independents, community Suggest An Artist picks, and listener uploads.',
    accentNote: 'Emerging · Suggest · Uploads',
  },
];

export type ModernRnbDirection =
  | 'Contemporary R&B'
  | 'Alternative R&B'
  | 'Progressive R&B'
  | 'Modern Soul'
  | 'Contemporary Neo-Soul'
  | 'Contemporary Slow Jams'
  | 'Modern R&B Collaborations'
  | 'Emerging R&B Voices'
  | 'Experimental R&B'
  | 'Modern R&B Features';

export const MODERN_RNB_DIRECTIONS: ModernRnbDirection[] = [
  'Contemporary R&B',
  'Alternative R&B',
  'Progressive R&B',
  'Modern Soul',
  'Contemporary Neo-Soul',
  'Contemporary Slow Jams',
  'Modern R&B Collaborations',
  'Emerging R&B Voices',
  'Experimental R&B',
  'Modern R&B Features',
];

export type ArtistVoiceTier = 'established' | 'newer';

export interface ModernRnbArtist {
  id: string;
  index: number;
  name: string;
  tier: ArtistVoiceTier;
  tierLabel: string;
  soundProfile: string;
  directions: ModernRnbDirection[];
  editorialNote: string;
  spotifySearchUrl: string;
}

/**
 * Exact 25 artists from ANIBEATS-BEATS-Addendum PDF Pages 1–2.
 * Honors PDF editorial note:
 * "These are a mixture of established contemporary artists and newer voices.
 * Do not represent every name as an emerging artist."
 */
export const MODERN_RNB_ARTISTS: ModernRnbArtist[] = [
  {
    id: 'sza',
    index: 1,
    name: 'SZA',
    tier: 'established',
    tierLabel: 'Established Contemporary',
    soundProfile: 'Confessional writing, nocturnal synths, Alt-R&B fluidity',
    directions: ['Contemporary R&B', 'Alternative R&B', 'Modern R&B Features'],
    editorialNote:
      'Shapes today’s R&B grammar with unguarded songwriting, genre-blurring arrangements, and defining collaborations.',
    spotifySearchUrl: 'https://open.spotify.com/search/SZA/artists',
  },
  {
    id: 'frank-ocean',
    index: 2,
    name: 'Frank Ocean',
    tier: 'established',
    tierLabel: 'Established Contemporary',
    soundProfile: 'Minimalist organs, pitch-shifted harmonies, impressionist storytelling',
    directions: ['Alternative R&B', 'Progressive R&B', 'Experimental R&B'],
    editorialNote:
      'A foundational architect of modern alternative and progressive R&B whose sparse production opened space for an entire generation.',
    spotifySearchUrl: 'https://open.spotify.com/search/Frank%20Ocean/artists',
  },
  {
    id: 'daniel-caesar',
    index: 3,
    name: 'Daniel Caesar',
    tier: 'established',
    tierLabel: 'Established Contemporary',
    soundProfile: 'Gospel-lit guitars, intimate falsetto, patient slow-burn chords',
    directions: ['Contemporary R&B', 'Modern Soul', 'Contemporary Slow Jams'],
    editorialNote:
      'Bridges classic church-choir chord progressions with contemporary slow jams built on restraint and warm space.',
    spotifySearchUrl: 'https://open.spotify.com/search/Daniel%20Caesar/artists',
  },
  {
    id: 'brent-faiyaz',
    index: 4,
    name: 'Brent Faiyaz',
    tier: 'established',
    tierLabel: 'Established Contemporary',
    soundProfile: 'Dry analog drums, smoky harmonies, unfiltered late-night poise',
    directions: ['Contemporary R&B', 'Contemporary Slow Jams', 'Modern R&B Features'],
    editorialNote:
      'Brings an unhurried, low-lit edge to modern slow jams, keeping independent control at the center of his catalog.',
    spotifySearchUrl: 'https://open.spotify.com/search/Brent%20Faiyaz/artists',
  },
  {
    id: 'giveon',
    index: 5,
    name: 'Giveon',
    tier: 'established',
    tierLabel: 'Established Contemporary',
    soundProfile: 'Rich baritone delivery, cinematic strings, heartbreak ballads',
    directions: ['Contemporary R&B', 'Contemporary Slow Jams', 'Modern R&B Features'],
    editorialNote:
      'Stands out immediately through a deep baritone phrasing rarely heard in contemporary R&B headlines.',
    spotifySearchUrl: 'https://open.spotify.com/search/Giveon/artists',
  },
  {
    id: 'lucky-daye',
    index: 6,
    name: 'Lucky Daye',
    tier: 'established',
    tierLabel: 'Established Contemporary',
    soundProfile: 'Live basslines, agile runs, progressive groove architecture',
    directions: ['Contemporary R&B', 'Progressive R&B', 'Modern Soul'],
    editorialNote:
      'Marries technical vocal agility with lush, pocket-heavy live instrumentation anchored firmly in the present.',
    spotifySearchUrl: 'https://open.spotify.com/search/Lucky%20Daye/artists',
  },
  {
    id: 'her',
    index: 7,
    name: 'H.E.R.',
    tier: 'established',
    tierLabel: 'Established Contemporary',
    soundProfile: 'Electric guitar phrasing, velvet bass, modern duets',
    directions: ['Contemporary R&B', 'Modern R&B Collaborations', 'Contemporary Slow Jams'],
    editorialNote:
      'Carries multi-instrumental musicianship straight into contemporary slow jams and high-profile modern collaborations.',
    spotifySearchUrl: 'https://open.spotify.com/search/H.E.R./artists',
  },
  {
    id: 'summer-walker',
    index: 8,
    name: 'Summer Walker',
    tier: 'established',
    tierLabel: 'Established Contemporary',
    soundProfile: 'Acoustic confessions, hazy 808 warmth, candid storytelling',
    directions: ['Contemporary R&B', 'Contemporary Slow Jams', 'Modern R&B Collaborations'],
    editorialNote:
      'Anchored one of contemporary R&B’s defining recent eras with intimate vocal layering and unvarnished diaries.',
    spotifySearchUrl: 'https://open.spotify.com/search/Summer%20Walker/artists',
  },
  {
    id: 'jorja-smith',
    index: 9,
    name: 'Jorja Smith',
    tier: 'established',
    tierLabel: 'Established Contemporary',
    soundProfile: 'UK soul phrasing, two-step subtle bounce, smoky warmth',
    directions: ['Modern Soul', 'Alternative R&B', 'Contemporary R&B'],
    editorialNote:
      'Draws from British garage, jazz poise, and modern soul without losing intimacy in her vocal tone.',
    spotifySearchUrl: 'https://open.spotify.com/search/Jorja%20Smith/artists',
  },
  {
    id: 'victoria-monet',
    index: 10,
    name: 'Victoria Monét',
    tier: 'established',
    tierLabel: 'Established Contemporary',
    soundProfile: 'Crisp horn stabs, sultry choreography-ready grooves, precision writing',
    directions: ['Contemporary R&B', 'Modern Soul', 'Modern R&B Collaborations'],
    editorialNote:
      'Infuses modern R&B production with tactile brass, sleek vocal stacks, and razor-sharp songwriting craft.',
    spotifySearchUrl: 'https://open.spotify.com/search/Victoria%20Mon%C3%A9t/artists',
  },
  {
    id: 'leon-thomas',
    index: 11,
    name: 'Leon Thomas',
    tier: 'established',
    tierLabel: 'Contemporary Artist & Producer',
    soundProfile: 'Gritty guitar fuzz, pocket drums, songwriter-producer range',
    directions: ['Contemporary R&B', 'Progressive R&B', 'Modern R&B Collaborations'],
    editorialNote:
      'Stepping from behind the boards to the mic with raw textures that stretch contemporary R&B songwriting.',
    spotifySearchUrl: 'https://open.spotify.com/search/Leon%20Thomas/artists',
  },
  {
    id: 'ravyn-lenae',
    index: 12,
    name: 'Ravyn Lenae',
    tier: 'established',
    tierLabel: 'Contemporary Alt-R&B',
    soundProfile: 'Featherlight soprano, psychedelic funk chords, buoyant melodies',
    directions: ['Alternative R&B', 'Progressive R&B', 'Contemporary Neo-Soul'],
    editorialNote:
      'Combines airy falsetto textures with left-field grooves that bend contemporary soul in unexpected directions.',
    spotifySearchUrl: 'https://open.spotify.com/search/Ravyn%20Lenae/artists',
  },
  {
    id: 'kelela',
    index: 13,
    name: 'Kelela',
    tier: 'established',
    tierLabel: 'Established Experimental R&B',
    soundProfile: 'Sub-bass architecture, ambient breakbeats, sculptural vocals',
    directions: ['Experimental R&B', 'Alternative R&B', 'Progressive R&B'],
    editorialNote:
      'Pushes experimental R&B into club-sculpted acoustics and crystalline ambient spaces with rare discipline.',
    spotifySearchUrl: 'https://open.spotify.com/search/Kelela/artists',
  },
  {
    id: 'syd',
    index: 14,
    name: 'Syd',
    tier: 'established',
    tierLabel: 'Established Alternative R&B',
    soundProfile: 'Weightless hush, low-end swing, neo-soul synth beds',
    directions: ['Alternative R&B', 'Contemporary Neo-Soul', 'Modern R&B Collaborations'],
    editorialNote:
      'Brings an understated vocal cool from The Internet into streamlined, midnight-toned solo cuts.',
    spotifySearchUrl: 'https://open.spotify.com/search/Syd/artists',
  },
  {
    id: 'tems',
    index: 15,
    name: 'Tems',
    tier: 'established',
    tierLabel: 'Established Global Voice',
    soundProfile: 'Deep contralto gravity, Lagos warmth, global R&B crossover',
    directions: ['Contemporary R&B', 'Modern Soul', 'Modern R&B Features'],
    editorialNote:
      'Reshaped global R&B features and solo releases alike with an unmistakable, grounded vocal presence.',
    spotifySearchUrl: 'https://open.spotify.com/search/Tems/artists',
  },
  {
    id: 'elmiene',
    index: 16,
    name: 'Elmiene',
    tier: 'newer',
    tierLabel: 'Newer Voice',
    soundProfile: 'Classic soul phrasing, piano-led dynamics, vulnerable control',
    directions: ['Emerging R&B Voices', 'Modern Soul', 'Contemporary Neo-Soul'],
    editorialNote:
      'An Oxford-raised vocalist delivering raw, unhurried soul songwriting built strictly on vocal presence.',
    spotifySearchUrl: 'https://open.spotify.com/search/Elmiene/artists',
  },
  {
    id: 'naomi-sharon',
    index: 17,
    name: 'Naomi Sharon',
    tier: 'newer',
    tierLabel: 'Newer Voice',
    soundProfile: 'Velvet nocturnal R&B, Caribbean-Dutch poise, atmospheric synths',
    directions: ['Emerging R&B Voices', 'Alternative R&B', 'Contemporary Slow Jams'],
    editorialNote:
      'Crafts hushed, dim-lit nocturnal R&B songs where space between notes carries just as much weight as the hook.',
    spotifySearchUrl: 'https://open.spotify.com/search/Naomi%20Sharon/artists',
  },
  {
    id: 'isaiah-falls',
    index: 18,
    name: 'Isaiah Falls',
    tier: 'newer',
    tierLabel: 'Newer Voice',
    soundProfile: 'Sun-bleached R&B harmonies, sleek bounce, fluid cadences',
    directions: ['Emerging R&B Voices', 'Contemporary R&B', 'Contemporary Slow Jams'],
    editorialNote:
      'Represents a sharp wave of newer R&B voices pairing effortless melodic pockets with clean modern mixes.',
    spotifySearchUrl: 'https://open.spotify.com/search/Isaiah%20Falls/artists',
  },
  {
    id: 'khamari',
    index: 19,
    name: 'Khamari',
    tier: 'newer',
    tierLabel: 'Newer Voice',
    soundProfile: 'Crisp acoustic guitar textures, Boston soul nuance, reflective lyrics',
    directions: ['Emerging R&B Voices', 'Contemporary Neo-Soul', 'Contemporary R&B'],
    editorialNote:
      'Leans into honest, detailed songwriting over tactile guitars and crisp, understated drums.',
    spotifySearchUrl: 'https://open.spotify.com/search/Khamari/artists',
  },
  {
    id: 'coco-jones',
    index: 20,
    name: 'Coco Jones',
    tier: 'newer',
    tierLabel: 'Newer Contemporary Voice',
    soundProfile: 'Commanding vocal belts, dramatic modern ballads, classic poise',
    directions: ['Emerging R&B Voices', 'Contemporary R&B', 'Contemporary Slow Jams'],
    editorialNote:
      'Brings powerhouse traditional vocal control right back into contemporary R&B singles and slow jams.',
    spotifySearchUrl: 'https://open.spotify.com/search/Coco%20Jones/artists',
  },
  {
    id: 'fana-hues',
    index: 21,
    name: 'Fana Hues',
    tier: 'newer',
    tierLabel: 'Newer Voice',
    soundProfile: 'Warm harmonies, Pasadena neo-soul groove, textured falsetto',
    directions: ['Emerging R&B Voices', 'Contemporary Neo-Soul', 'Alternative R&B'],
    editorialNote:
      'Layers breezy neo-soul instrumentation with self-assured vocal turns that reward repeat headphone listens.',
    spotifySearchUrl: 'https://open.spotify.com/search/Fana%20Hues/artists',
  },
  {
    id: 'kehlani',
    index: 22,
    name: 'Kehlani',
    tier: 'established',
    tierLabel: 'Established Contemporary',
    soundProfile: 'Bay Area bounce, satin hooks, open-hearted candor',
    directions: ['Contemporary R&B', 'Modern R&B Collaborations', 'Contemporary Slow Jams'],
    editorialNote:
      'A pillar of current R&B phrasing who moves naturally between upbeat groove cuts and late-night ballads.',
    spotifySearchUrl: 'https://open.spotify.com/search/Kehlani/artists',
  },
  {
    id: 'tinashe',
    index: 23,
    name: 'Tinashe',
    tier: 'established',
    tierLabel: 'Established Progressive R&B',
    soundProfile: 'Nocturnal synth-pop pulses, whisper-tight hooks, choreographed energy',
    directions: ['Alternative R&B', 'Progressive R&B', 'Experimental R&B'],
    editorialNote:
      'Consistently evolves independent progressive R&B with icy electronics, slick rhythms, and fearless direction.',
    spotifySearchUrl: 'https://open.spotify.com/search/Tinashe/artists',
  },
  {
    id: 'cleo-sol',
    index: 24,
    name: 'Cleo Sol',
    tier: 'established',
    tierLabel: 'Contemporary Neo-Soul',
    soundProfile: 'Analog London warmth, unhurried drums, spiritual calm',
    directions: ['Modern Soul', 'Contemporary Neo-Soul', 'Contemporary Slow Jams'],
    editorialNote:
      'Sets a quiet standard for contemporary neo-soul with organic tape depth and deeply reassuring songwriting.',
    spotifySearchUrl: 'https://open.spotify.com/search/Cleo%20Sol/artists',
  },
  {
    id: 'sampha',
    index: 25,
    name: 'Sampha',
    tier: 'established',
    tierLabel: 'Established Experimental Soul',
    soundProfile: 'Acoustically prepared piano, fractured percussion, aching timbre',
    directions: ['Experimental R&B', 'Progressive R&B', 'Modern Soul'],
    editorialNote:
      'Blurs electronics, acoustic piano, and soul vulnerability in ways few modern vocalists can touch.',
    spotifySearchUrl: 'https://open.spotify.com/search/Sampha/artists',
  },
];

export interface SpotifyTrackRef {
  id: string;
  title: string;
  artist: string;
  spotifyUrl: string;
  mp3Url?: string;
  previewUrl?: string;
  youtubeVideoId?: string;
  durationMs: number;
}

export const DAILY_DROP_TRACK: SpotifyTrackRef = {
    id: 'daily-drop-snooze',
    title: 'Snooze',
    artist: 'SZA',
    spotifyUrl: 'https://open.spotify.com/track/4iZ4pt7kvcaH6Yo8UoZ4s2',
    previewUrl: 'https://p.scdn.co/mp3-preview/501f382ab046e43df87e7f9e43a271909bc6c4d1',
    youtubeVideoId: 'LDY_XyxBu8A',
    durationMs: 201800,
  };

export interface ModernRnbPlaylist {
  id: string;
  index: string;
  title: string;
  subtitle: string;
  platform: 'Apple Music' | 'Spotify';
  openLinkUrl: string;
  /** Verified oEmbed-compatible Spotify playlist URL for inline preview when the source playlist is on Spotify or paired with a verified Spotify editorial mirror */
  spotifyEmbedUrl?: string;
  previewNote?: string;
  directions: ModernRnbDirection[];
  tracks: SpotifyTrackRef[];
}

/**
 * Exact 7 preserved playlist research links from PDF Page 2.
 * Verified destinations:
 * - R&B Now: Apple Music official playlist (pl.b7ae3e0a28e84c5c96c4284b6a6c70af)
 * - Fresh Finds R&B: Exact PDF Spotify URL (37i9dQZF1DWUFAJPVM3HTX, verified via oEmbed)
 * - RNB X: Official Spotify playlist (37i9dQZF1DX4SBhb3fqCJd, verified via oEmbed)
 * - Vanguard: Alternative R&B: Official Spotify playlist Vanguard (37i9dQZF1DWSfMe9z89s9B, verified via oEmbed)
 * - Alternative R&B & Neo-Soul: Verified Spotify playlist (43XTmLFsWDzMpWJlbL4M6M, verified via oEmbed)
 */
export const MODERN_RNB_PLAYLISTS: ModernRnbPlaylist[] = [
  {
    id: 'rnb-now',
    index: '01',
    title: 'R&B Now',
    subtitle: 'Contemporary R&B, alternative R&B and newer voices',
    platform: 'Apple Music',
    openLinkUrl: 'https://music.apple.com/us/playlist/r-b-now/pl.b7ae3e0a28e84c5c96c4284b6a6c70af',
    spotifyEmbedUrl: 'https://open.spotify.com/playlist/37i9dQZF1DX2WkIBRaChxW',
    previewNote: 'Open Link goes directly to Apple Music R&B Now · Companion Spotify songs loaded per track.',
    directions: ['Contemporary R&B', 'Alternative R&B', 'Emerging R&B Voices'],
    tracks: [
      {
          id: 'rnb-now-fast-asleep',
          title: 'Fast Asleep',
          artist: 'GIVĒON',
          spotifyUrl: 'https://open.spotify.com/track/4EMW9BdGJ8avDfuab1ostA',
          previewUrl: 'https://p.scdn.co/mp3-preview/f873c5091519c99f20677144abaef2c511204c8f',
          youtubeVideoId: 'tVWJc8BquEU',
          durationMs: 180000,
        },
      {
          id: 'rnb-now-moves',
          title: 'Moves (with Jhené Aiko)',
          artist: '6LACK, Jhené Aiko',
          spotifyUrl: 'https://open.spotify.com/track/3pHqs2CmdJS74NgPM8nDel',
          previewUrl: 'https://p.scdn.co/mp3-preview/0352bc76a07a0ee63dbb25b5f89c0cbba77e672c',
          youtubeVideoId: '0bt3jdboi9o',
          durationMs: 192000,
        },
      {
          id: 'rnb-now-narcissist',
          title: 'Narcissist (feat. Viuta)',
          artist: 'Tommy Richman, Viuta',
          spotifyUrl: 'https://open.spotify.com/track/08GAalYGOPBEG8CkXKhvxv',
          previewUrl: 'https://p.scdn.co/mp3-preview/f0d224530a8b509b6c5bbbc8465eb82deabc0a51',
          youtubeVideoId: 'y_kEy8I7_zI',
          durationMs: 178714,
        },
    ],
  },
  {
    id: 'new-rnb-july-2026',
    index: '02',
    title: 'New R&B: July 2026',
    subtitle: 'Contemporary releases and new R&B artists',
    platform: 'Spotify',
    openLinkUrl: 'https://open.spotify.com/playlist/37i9dQZF1DX2WkIBRaChxW',
    spotifyEmbedUrl: 'https://open.spotify.com/playlist/37i9dQZF1DX2WkIBRaChxW',
    previewNote: 'Live cross-section of contemporary R&B releases.',
    directions: ['Contemporary R&B', 'Emerging R&B Voices', 'Modern R&B Collaborations'],
    tracks: [
      {
          id: 'new-rnb-trophy',
          title: 'Trophy',
          artist: 'Leon Thomas',
          spotifyUrl: 'https://open.spotify.com/track/1I2QdqvSz7AeMPVZJheUcj',
          previewUrl: 'https://p.scdn.co/mp3-preview/c950c3fbf7887d30205486c94e8464672eb7c3e9',
          youtubeVideoId: 'dYVbVAwsXYc',
          durationMs: 245815,
        },
      {
          id: 'new-rnb-colours',
          title: 'Colours',
          artist: 'Naomi Sharon',
          spotifyUrl: 'https://open.spotify.com/track/79sMJBqe2kRAJddQAaIDse',
          previewUrl: 'https://p.scdn.co/mp3-preview/7fb9dbd43a6ccc6878640915760bbd229f146daa',
          youtubeVideoId: '_f6w-IEZ-as',
          durationMs: 214925,
        },
      {
          id: 'new-rnb-trail',
          title: 'TRAIL OF BROKEN HEARTS',
          artist: 'THEHONESTGUY',
          spotifyUrl: 'https://open.spotify.com/track/7FOOCtzEzy31Z6JJpdeW7O',
          previewUrl: 'https://p.scdn.co/mp3-preview/b620d6e9f0f5f0f59e6970b464d768437ac30228',
          youtubeVideoId: 'O7NfiUGsmXg',
          durationMs: 222697,
        },
    ],
  },
  {
    id: 'rising-now-rnb-soul',
    index: '03',
    title: 'Rising Now: R&B & Soul',
    subtitle: 'Emerging singers, contemporary R&B and Neo-Soul',
    platform: 'Spotify',
    openLinkUrl: 'https://open.spotify.com/playlist/37i9dQZF1DWUFAJPVM3HTX',
    spotifyEmbedUrl: 'https://open.spotify.com/playlist/37i9dQZF1DWUFAJPVM3HTX',
    previewNote: 'Emerging R&B singers paired with contemporary soul.',
    directions: ['Emerging R&B Voices', 'Modern Soul', 'Contemporary Neo-Soul'],
    tracks: [
      {
          id: 'rising-halle-berry',
          title: 'Halle Berry',
          artist: 'Amal Zenab',
          spotifyUrl: 'https://open.spotify.com/track/040NmIFYjP3KG2kZXzWpHX',
          previewUrl: 'https://p.scdn.co/mp3-preview/632d0a18d3401686196ebbe4ec4608ee6b287ad2',
          youtubeVideoId: 'p-ryt09Jgmk',
          durationMs: 228437,
        },
      {
          id: 'rising-freedom',
          title: 'freedom',
          artist: 'Isaiah Kaleo',
          spotifyUrl: 'https://open.spotify.com/track/6mi5LcRovenEeifhxaEGPl',
          previewUrl: 'https://p.scdn.co/mp3-preview/a1959220e5ad307fe771590223506b73e88a5c30',
          youtubeVideoId: 'UtRxhG9FBUE',
          durationMs: 206453,
        },
      {
          id: 'rising-icanthelpit',
          title: 'icanthelpit',
          artist: 'yuni',
          spotifyUrl: 'https://open.spotify.com/track/7th1vaGa2juBYR0LTJ2Dxw',
          previewUrl: 'https://p.scdn.co/mp3-preview/78d077e52f7ccd3d7dd54ff1458f2545ba7bb279',
          youtubeVideoId: 'ZBfoNrWFTsk',
          durationMs: 137192,
        },
    ],
  },
  {
    id: 'fresh-finds-rnb',
    index: '04',
    title: 'Fresh Finds R&B',
    subtitle: 'Newer R&B voices',
    platform: 'Spotify',
    openLinkUrl: 'https://open.spotify.com/playlist/37i9dQZF1DWUFAJPVM3HTX',
    spotifyEmbedUrl: 'https://open.spotify.com/playlist/37i9dQZF1DWUFAJPVM3HTX',
    directions: ['Emerging R&B Voices', 'Contemporary R&B', 'Modern R&B Features'],
    tracks: [
      {
          id: 'fresh-not-your-man',
          title: 'NOT YOUR MAN',
          artist: 'JEDSOUL',
          spotifyUrl: 'https://open.spotify.com/track/2Y5AvklDqieQ3mPg5H6vnc',
          previewUrl: 'https://p.scdn.co/mp3-preview/ede42e1569943267f45e41755df0ed62a2f8fcf6',
          youtubeVideoId: 'cPGr5G7iRZk',
          durationMs: 181000,
        },
      {
          id: 'fresh-somebody',
          title: 'Somebody',
          artist: 'Ojerime',
          spotifyUrl: 'https://open.spotify.com/track/156QdHdgJMAyy1B8oHzAcJ',
          previewUrl: 'https://p.scdn.co/mp3-preview/1d348cbbb0b24e3b809a928ff63279ff6548bbf5',
          youtubeVideoId: 'l-MQWKvqGs4',
          durationMs: 159803,
        },
      {
          id: 'fresh-show-me-sumthin',
          title: 'Show Me Sumthin',
          artist: 'Flwr Chyld',
          spotifyUrl: 'https://open.spotify.com/track/1XUY3jJOJuNCmOlIzwRKgU',
          previewUrl: 'https://p.scdn.co/mp3-preview/41e6e560b8f933d847384f098eb9a8cc596ab5cc',
          youtubeVideoId: 's5KfhTQNVOY',
          durationMs: 210000,
        },
    ],
  },
  {
    id: 'rnb-x',
    index: '05',
    title: 'RNB X',
    subtitle: 'Contemporary R&B selection',
    platform: 'Spotify',
    openLinkUrl: 'https://open.spotify.com/playlist/37i9dQZF1DX4SBhb3fqCJd',
    spotifyEmbedUrl: 'https://open.spotify.com/playlist/37i9dQZF1DX4SBhb3fqCJd',
    directions: ['Contemporary R&B', 'Contemporary Slow Jams', 'Modern R&B Collaborations'],
    tracks: [
      {
          id: 'rnbx-see-you-in-my-dreams',
          title: 'See You In My Dreams (feat. SZA)',
          artist: 'Victoria Monét, SZA',
          spotifyUrl: 'https://open.spotify.com/track/5sDYIz1pOavfbjfMVIMOzW',
          previewUrl: 'https://p.scdn.co/mp3-preview/27bc3912124bd17e32a7e0f5f613c9fd5840bde0',
          youtubeVideoId: '60p3YsP5HbU',
          durationMs: 158026,
        },
      {
          id: 'rnbx-so-good',
          title: 'So Good (feat. Kendrick Lamar)',
          artist: 'Jhené Aiko, Kendrick Lamar',
          spotifyUrl: 'https://open.spotify.com/track/3Yd3J42s3GZaYty4Iy4ewT',
          previewUrl: 'https://p.scdn.co/mp3-preview/2e99ab678e6ff4db09b7fe51009f19fb073914c7',
          youtubeVideoId: 'QArBw68H-_Q',
          durationMs: 237250,
        },
      {
          id: 'rnbx-fly-u-out',
          title: 'Fly U Out',
          artist: 'Lucky Daye, Leon Thomas',
          spotifyUrl: 'https://open.spotify.com/track/0J6kLqNvkt4IYOmyvOBiWA',
          previewUrl: 'https://p.scdn.co/mp3-preview/f5856d936719aaecbf77f8835ef7f47d1a55e1b4',
          youtubeVideoId: 'g3geCdcmfbo',
          durationMs: 194526,
        },
    ],
  },
  {
    id: 'vanguard-alt-rnb',
    index: '06',
    title: 'Vanguard: Alternative R&B',
    subtitle: 'Alternative and experimental R&B',
    platform: 'Spotify',
    openLinkUrl: 'https://open.spotify.com/playlist/37i9dQZF1DWSfMe9z89s9B',
    spotifyEmbedUrl: 'https://open.spotify.com/playlist/37i9dQZF1DWSfMe9z89s9B',
    directions: ['Alternative R&B', 'Experimental R&B', 'Progressive R&B'],
    tracks: [
      {
          id: 'vanguard-show-you-me',
          title: 'show you me',
          artist: 'Steve Lacy',
          spotifyUrl: 'https://open.spotify.com/track/4f50UTC41M2Ah5itifSGE5',
          previewUrl: 'https://p.scdn.co/mp3-preview/4079b863575f2ac9ce43a6ec963ec80add640dee',
          youtubeVideoId: 'wo5ArzGNKTI',
          durationMs: 202989,
        },
      {
          id: 'vanguard-outta-time',
          title: 'outta time',
          artist: 'Kelela, A. K. Paul',
          spotifyUrl: 'https://open.spotify.com/track/0jlOdZleCUed8nv4LcLjjU',
          previewUrl: 'https://p.scdn.co/mp3-preview/61e46160183f6d2559ee9de045bcf52709fbcaff',
          youtubeVideoId: '1mLNza10dKs',
          durationMs: 251173,
        },
      {
          id: 'vanguard-lets-talk-about-it',
          title: 'let’s talk about it',
          artist: 'Gabriel Jacoby',
          spotifyUrl: 'https://open.spotify.com/track/27cxAnDyoYaR0pCbwTjFwX',
          previewUrl: 'https://p.scdn.co/mp3-preview/2dd82faf3547a39d2256fb5f194072fa6013dd6e',
          youtubeVideoId: '5CUUg8rWGMQ',
          durationMs: 157810,
        },
    ],
  },
  {
    id: 'alt-rnb-neo-soul',
    index: '07',
    title: 'Alternative R&B & Neo-Soul',
    subtitle: 'Alternative R&B and modern Neo-Soul',
    platform: 'Spotify',
    openLinkUrl: 'https://open.spotify.com/playlist/43XTmLFsWDzMpWJlbL4M6M',
    spotifyEmbedUrl: 'https://open.spotify.com/playlist/43XTmLFsWDzMpWJlbL4M6M',
    directions: ['Alternative R&B', 'Contemporary Neo-Soul', 'Modern Soul'],
    tracks: [
      {
          id: 'alt-let-me-go',
          title: 'Let Me Go',
          artist: 'Daniel Caesar',
          spotifyUrl: 'https://open.spotify.com/track/4AwJSk491AvHk2AAJReGzZ',
          previewUrl: 'https://p.scdn.co/mp3-preview/d764cfd9ed37a5bcf29a7413d0e488b59bfe7c23',
          youtubeVideoId: 'UMtEAAZhgrM',
          durationMs: 216524,
        },
      {
          id: 'alt-separate-ways',
          title: 'Separate Ways',
          artist: 'Adi Oasis',
          spotifyUrl: 'https://open.spotify.com/track/4rctevsmSetg6Lfe2HD8Li',
          previewUrl: 'https://p.scdn.co/mp3-preview/c25752987a6e5457c9576e32b62c19b91c2ba194',
          youtubeVideoId: 'ZKq8XcgcKos',
          durationMs: 178538,
        },
      {
          id: 'alt-when-life-calls',
          title: 'When Life Calls',
          artist: 'JONES',
          spotifyUrl: 'https://open.spotify.com/track/6Tud6dqGiFqvBWXRP9NbQi',
          previewUrl: 'https://p.scdn.co/mp3-preview/b648d8801dbffbc18287c0f24b2a8dbfba77f4a4',
          youtubeVideoId: 'A956DU0X4cE',
          durationMs: 181722,
        },
    ],
  },
];

export const MODERN_RNB_COPY = {
  collectionName: 'MODERN R&B',
  description:
    "The sound of R&B today. New voices, contemporary production, alternative sounds, soulful songwriting and the artists shaping the genre's next chapter.",
  tagline: 'MODERN R&B keeps the R&B room connected to the music being made today.',
  editorialResearchNote:
    'The R&B Now research playlist includes contemporary tracks by SZA, Summer Walker, Leon Thomas, Kehlani, Tems, Lucky Daye, Ravyn Lenae and Elmiene. The July 2026 playlist also provides a useful cross-section of contemporary voices. These should still be reviewed before publication.',
  separationRule:
    'Modern R&B holds its own dedicated space inside the R&B room — separated intentionally from 90s classics, 2000s slow jams, and traditional soul.',
};

export interface ClassicRnbCrate {
  id: string;
  era: string;
  title: string;
  sound: string;
  anchors: string[];
  description: string;
  spotifyUrl: string;
  tracks: SpotifyTrackRef[];
}

export const CLASSIC_RNB_CRATES: ClassicRnbCrate[] = [
  {
    id: 'classic-90s',
    era: '1990s',
    title: '90s Classics',
    sound: 'Golden-era vocal groups, analog swing, New Jack Soul & Quiet Storm warmth',
    anchors: ['Jodeci', 'Sade', 'Mary J. Blige', "D'Angelo"],
    description:
      'Preserved in its own heritage crate so classic 90s harmonies remain distinct from contemporary R&B.',
    spotifyUrl: 'https://open.spotify.com/playlist/37i9dQZF1DX04mASjTsvf0',
    tracks: [
      {
          id: 'classic-90s-lady',
          title: 'Lady',
          artist: "D'Angelo",
          spotifyUrl: 'https://open.spotify.com/track/7AjfklMN4WpQYz5FkT4E66',
          previewUrl: 'https://p.scdn.co/mp3-preview/fd816e6f087b374cad45074068e7507168e51765',
          youtubeVideoId: 'YBB8valskCQ',
          durationMs: 346266,
        },
      {
          id: 'classic-90s-brandy',
          title: 'I Wanna Be Down',
          artist: 'Brandy',
          spotifyUrl: 'https://open.spotify.com/track/6N9uyMZf9pbNOuomveWscp',
          previewUrl: 'https://p.scdn.co/mp3-preview/c1d733f339a65b332def005587c18a2ee1bea7c5',
          youtubeVideoId: 'PzpLkcfBe-A',
          durationMs: 291666,
        },
    ],
  },
  {
    id: 'slow-jams-2000s',
    era: '2000s',
    title: '2000s Slow Jams',
    sound: 'Midnight radio ballads, Timbaland & Darkchild pocket percussion, acoustic strings',
    anchors: ['Usher', 'Alicia Keys', 'Aaliyah', 'Ne-Yo'],
    description:
      'Late-night early-2000s slow jams kept separate from Modern R&B’s current soundscape.',
    spotifyUrl: 'https://open.spotify.com/playlist/37i9dQZF1DX04mASjTsvf0',
    tracks: [
      {
          id: 'slow-jams-rock-the-boat',
          title: 'Rock The Boat',
          artist: 'Aaliyah',
          spotifyUrl: 'https://open.spotify.com/track/0szij2qJqCH1PyrPfZcpi0',
          previewUrl: 'https://p.scdn.co/mp3-preview/ee2d1fc8cbf7a1a82375f6c5cd0bfa4f6bb4ef9b',
          youtubeVideoId: '3HSJU5fDg0A',
          durationMs: 274733,
        },
      {
          id: 'slow-jams-love-like-this',
          title: 'Love Like This',
          artist: 'Faith Evans',
          spotifyUrl: 'https://open.spotify.com/track/7MQywXGHEev7JmwwIzMcao',
          previewUrl: 'https://p.scdn.co/mp3-preview/cd1ac5679afd98761b09dd8b9c89c67f812d6b54',
          youtubeVideoId: 'w1QzBQKYbag',
          durationMs: 275706,
        },
    ],
  },
  {
    id: 'traditional-soul',
    era: 'Heritage',
    title: 'Traditional Soul',
    sound: 'Warm horn sections, organ swells, live rhythm bands, timeless storytelling',
    anchors: ['Marvin Gaye', 'Stevie Wonder', 'Al Green', 'Erykah Badu'],
    description:
      'Foundational soul records archived alongside classic R&B rather than blended indiscriminately with modern cuts.',
    spotifyUrl: 'https://open.spotify.com/playlist/37i9dQZF1DX04mASjTsvf0',
    tracks: [
      {
          id: 'traditional-soul-ascension',
          title: "Ascension (Don't Ever Wonder)",
          artist: 'Maxwell',
          spotifyUrl: 'https://open.spotify.com/track/6l4TNbfPtNAOOlGIfceSaO',
          previewUrl: 'https://p.scdn.co/mp3-preview/4a3cfaa4d5d0e1008fa24dbdbff92c73eae4a8c8',
          youtubeVideoId: 'D7rm9t5S4uE',
          durationMs: 345975,
        },
      {
          id: 'traditional-soul-zhane',
          title: 'Hey Mr. D.J.',
          artist: 'Zhané',
          spotifyUrl: 'https://open.spotify.com/track/6eB35pgMXdfhz5Z0WjwF1O',
          previewUrl: 'https://p.scdn.co/mp3-preview/2fd9137208be704d06eee4a20954a3dded41d219',
          youtubeVideoId: 'HX-oOU8mfVQ',
          durationMs: 252400,
        },
    ],
  },
];

export interface RoomEditorialItem {
  id: string;
  title: string;
  subtitle: string;
  description: string;
  spotifyUrl: string;
  tracks: SpotifyTrackRef[];
}

export const OTHER_ROOMS_CONTENT: Record<OriginalStandardRoomKey, RoomEditorialItem[]> = {
  rap: [
    {
      id: 'rap-rotation',
      title: 'My Rap Rotation',
      subtitle: 'Flagship Rap Selection · RapCaviar Playlist',
      description:
        'Bars that stay in rotation all week — sharp storytelling, heavy drums, and contemporary rap selections.',
      spotifyUrl: 'https://open.spotify.com/playlist/37i9dQZF1DX0XUsuxWHRQd',
      tracks: [
        {
            id: 'rap-from-the-back',
            title: 'From The Back (Remix)',
            artist: 'Lil Baby, Chris Brown',
            spotifyUrl: 'https://open.spotify.com/track/1CwME5YfThbxTwajGsoxUg',
            previewUrl: 'https://p.scdn.co/mp3-preview/5e6ba0a352686bc4f2480427f13923d395dbf457',
            youtubeVideoId: '9JbiP8oDVrk',
            durationMs: 209083,
          },
        {
            id: 'rap-count-up',
            title: 'COUNT UP',
            artist: 'Gunna',
            spotifyUrl: 'https://open.spotify.com/track/77er9Mx3nLca8RcfpGrgvv',
            previewUrl: 'https://p.scdn.co/mp3-preview/5a18c3d84727762159c801134c152f96a28180a5',
            youtubeVideoId: '9Udp6fpEsrE',
            durationMs: 181372,
          },
        {
            id: 'rap-tf',
            title: 'TF?',
            artist: 'Don Toliver',
            spotifyUrl: 'https://open.spotify.com/track/4AUAOxJflfzmblig7NrqGN',
            previewUrl: 'https://p.scdn.co/mp3-preview/bd15c6fd1a7857c402372019a3c5a5603c4649b0',
            youtubeVideoId: 'W9WrLEbnfPc',
            durationMs: 162742,
          },
      ],
    },
    {
      id: 'rap-sotw',
      title: 'Featured Track on Repeat',
      subtitle: 'Creepy Nuts · Rhythmic Cadence Showcase',
      description:
        'High-velocity vocal delivery bridging anime openings and hip-hop pocket percussion.',
      spotifyUrl: 'https://open.spotify.com/track/0kdqcbwei4MDWFEX5f33yG',
      tracks: [
        {
            id: 'rap-bling-bang',
            title: 'Bling-Bang-Bang-Born',
            artist: 'Creepy Nuts',
            spotifyUrl: 'https://open.spotify.com/track/0kdqcbwei4MDWFEX5f33yG',
            previewUrl: 'https://p.scdn.co/mp3-preview/71939eac740ecb63a0dff47eec3d057337f9e8e0',
            youtubeVideoId: 'mLW35YMzELE',
            durationMs: 168000,
          },
      ],
    },
  ],
  'african-music': [
    {
      id: 'african-roots',
      title: 'West African Pulse & Alté',
      subtitle: 'Afrobeats · Alté · African Heat',
      description:
        'Sunlit percussion, unhurried coastal grooves, and vocal storytelling rooted across Lagos, Accra, and Dakar.',
      spotifyUrl: 'https://open.spotify.com/playlist/37i9dQZF1DWYkaDif7Ztbp',
      tracks: [
        {
            id: 'african-fresh',
            title: 'FRE$H',
            artist: 'Victony',
            spotifyUrl: 'https://open.spotify.com/track/5PU6gIDtiehjkK1iKWU4KR',
            previewUrl: 'https://p.scdn.co/mp3-preview/9b07716e7013bc6e07e8d6ee2d0d8961f36e9c4b',
            youtubeVideoId: 'Z3Zvr_oZ2Q8',
            durationMs: 138000,
          },
        {
            id: 'african-ikebe-3000',
            title: 'IKEBE 3000',
            artist: 'Blaqbonez, Asake',
            spotifyUrl: 'https://open.spotify.com/track/6MFuUHqRLqMoZ1cQf3s6bY',
            previewUrl: 'https://p.scdn.co/mp3-preview/99d0d25ce554ae8cb0082736b9bbdc19ee8d8e33',
            youtubeVideoId: '3g6deNjbuxs',
            durationMs: 197288,
          },
        {
            id: 'african-tanzania',
            title: 'TANZANIA',
            artist: 'Rema, BNYX®',
            spotifyUrl: 'https://open.spotify.com/track/2iz77djY2EC2swPRvRbFco',
            previewUrl: 'https://p.scdn.co/mp3-preview/f0bee04f4b8671d70a9c20f90312a68cdd7203dd',
            youtubeVideoId: 'YZwFD8nP4IE',
            durationMs: 171408,
          },
      ],
    },
    {
      id: 'african-amapiano',
      title: 'After-Hours Log Drums & Highlife',
      subtitle: 'Afrobeats · Contemporary Soul',
      description:
        'Deep log-drum basslines paired with warm guitar Highlife traditions.',
      spotifyUrl: 'https://open.spotify.com/playlist/37i9dQZF1DWYkaDif7Ztbp',
      tracks: [
        {
            id: 'african-back-outside',
            title: 'Back Outside',
            artist: 'BNXN, Sarz',
            spotifyUrl: 'https://open.spotify.com/track/5WTj1jVzufTuSzFMyjy60M',
            previewUrl: 'https://p.scdn.co/mp3-preview/7df8763ef00a399644e1b78d0d0e97edf81d65ec',
            youtubeVideoId: 'PAZ0eGMWhuM',
            durationMs: 211090,
          },
        {
            id: 'african-feel-alright',
            title: 'Feel Alright',
            artist: 'Rema, Wizkid',
            spotifyUrl: 'https://open.spotify.com/track/1ZxXUnXPNUBXVLDXY9rypW',
            previewUrl: 'https://p.scdn.co/mp3-preview/c89d4e348194e470bc80bf97badbab8d2a6e2c17',
            youtubeVideoId: 'HbYE5aobNd4',
            durationMs: 229757,
          },
      ],
    },
  ],
  'classical-piano': [
    {
      id: 'piano-felt',
      title: 'Felt Piano & Nocturnes',
      subtitle: 'Solo Piano · Peaceful Piano Playlist',
      description:
        'Quiet wooden hammers, unhurried rubato phrasing, and evening acoustic stillness.',
      spotifyUrl: 'https://open.spotify.com/playlist/37i9dQZF1DX4sWSpwq3LiO',
      tracks: [
        {
            id: 'piano-light-in-silence',
            title: 'Light in Silence',
            artist: 'Isidorus',
            spotifyUrl: 'https://open.spotify.com/track/6niIx0QbmKwJFk5H2vv9DT',
            previewUrl: 'https://p.scdn.co/mp3-preview/0c15517b80e659e4455fa4ef4e4960fa983ec0c8',
            youtubeVideoId: 'CAFOQs2QOWU',
            durationMs: 124632,
          },
        {
            id: 'piano-eveil',
            title: 'Éveil',
            artist: 'Floyd Nova',
            spotifyUrl: 'https://open.spotify.com/track/2brRgCl1LHEDuwMjFxp8s5',
            previewUrl: 'https://p.scdn.co/mp3-preview/f2b9948c96873c2eb3281d7de4037944dc5530f3',
            youtubeVideoId: 't5dsexxuQQc',
            durationMs: 174375,
          },
      ],
    },
    {
      id: 'piano-orchestral',
      title: 'Score & Strings Tension',
      subtitle: 'Classical Essentials · Orchestral Craft',
      description:
        'Sweeping string arrangements and timeless piano motifs built for emotional weight.',
      spotifyUrl: 'https://open.spotify.com/playlist/37i9dQZF1DWWEJlAGA9gs0',
      tracks: [
        {
            id: 'piano-clair-de-lune',
            title: 'Suite bergamasque: III. Clair de lune',
            artist: 'Claude Debussy, Alice Sara Ott',
            spotifyUrl: 'https://open.spotify.com/track/1cmigB9I6IRpFqjIbzvSQB',
            previewUrl: 'https://p.scdn.co/mp3-preview/e38908862981c198152a15c31f8b12a801bb9bc9',
            youtubeVideoId: 'iIwMIzCqd84',
            durationMs: 294960,
          },
        {
            id: 'piano-cello-prelude',
            title: 'Cello Suite No. 1 in G Major: I. Prélude',
            artist: 'Johann Sebastian Bach, Yo-Yo Ma',
            spotifyUrl: 'https://open.spotify.com/track/17i5jLpzndlQhbS4SrTd0B',
            previewUrl: 'https://p.scdn.co/mp3-preview/685650df7a35fa6ec02a51aab9877737cbd07ce0',
            youtubeVideoId: '1prweT95Mo0',
            durationMs: 152280,
          },
      ],
    },
  ],
  lofi: [
    {
      id: 'lofi-beats',
      title: 'Late Night Beats',
      subtitle: 'Chill · Tape Saturation · lofi beats',
      description:
        'Laid-back drum breaks, warm Rhodes chords, and dust-crackle atmospheres for slow evenings.',
      spotifyUrl: 'https://open.spotify.com/playlist/37i9dQZF1DWWQRwui0ExPn',
      tracks: [
        {
            id: 'lofi-fan-season',
            title: 'Fan Season',
            artist: 'Unmade Bed',
            spotifyUrl: 'https://open.spotify.com/track/2iHa9HTZqVoLeGv19VJuz7',
            previewUrl: 'https://p.scdn.co/mp3-preview/881f4b0f6270f0db6d19338d1bb21eb9e85efa4d',
            youtubeVideoId: 'EjtPCoaJ5yo',
            durationMs: 127125,
          },
        {
            id: 'lofi-mistral',
            title: 'Mistral',
            artist: 'Billy Scarwet',
            spotifyUrl: 'https://open.spotify.com/track/1gDx6F3vChELxpNxAyj5iP',
            previewUrl: 'https://p.scdn.co/mp3-preview/71ca61e97fe37dbcc6daafa6616628569d3e2c30',
            youtubeVideoId: '4JBIkSX6djQ',
            durationMs: 157170,
          },
        {
            id: 'lofi-bittersweet',
            title: 'Bittersweet',
            artist: 'Yax Keyon',
            spotifyUrl: 'https://open.spotify.com/track/2OmiatvHLBxMtsavSMikPK',
            previewUrl: 'https://p.scdn.co/mp3-preview/e60718bf4af6e8f0acf1e23f98db663de34bda39',
            youtubeVideoId: 'g5tkln-gooU',
            durationMs: 164594,
          },
      ],
    },
    {
      id: 'lofi-night-drive',
      title: 'Night Drive',
      subtitle: 'Midnight Roads · Retrowave // Outrun',
      description:
        'Built for streetlights, open highways, and quiet headphone sessions after midnight.',
      spotifyUrl: 'https://open.spotify.com/playlist/37i9dQZF1DXdLEN7aqioXM',
      tracks: [
        {
            id: 'lofi-nightcall',
            title: 'Nightcall',
            artist: 'Kavinsky',
            spotifyUrl: 'https://open.spotify.com/track/0U0ldCRmgCqhVvD6ksG63j',
            previewUrl: 'https://p.scdn.co/mp3-preview/9c5fe8ebc12d8399a87c982efa6867157d69366a',
            youtubeVideoId: 'MV_3Dpw-BRY',
            durationMs: 258413,
          },
        {
            id: 'lofi-escaping-void',
            title: 'Escaping the Void',
            artist: 'Timecop1983',
            spotifyUrl: 'https://open.spotify.com/track/67oYdAby38ElzDhS6S7mWN',
            previewUrl: 'https://p.scdn.co/mp3-preview/3051509a015fcadb3c86b944b0cbd47607050c21',
            youtubeVideoId: 'SkdL5a5igMc',
            durationMs: 311412,
          },
        {
            id: 'lofi-friction',
            title: 'Friction',
            artist: 'The Midnight',
            spotifyUrl: 'https://open.spotify.com/track/4fX1MG6fdnCgtVRIVeTVoM',
            previewUrl: 'https://p.scdn.co/mp3-preview/5d14a569c5abb4137e065a0f34cd7873ffa4a01c',
            youtubeVideoId: 'LVwgSIheW1Y',
            durationMs: 236007,
          },
      ],
    },
  ],
  'study-music': [
    {
      id: 'study-deep',
      title: 'Deep Focus Sessions',
      subtitle: 'Zero Distraction · Intense Studying',
      description:
        'Minimal ambient textures and steady instrumental loops designed for long reading and coding blocks.',
      spotifyUrl: 'https://open.spotify.com/playlist/37i9dQZF1DX8NTLI2TtZa6',
      tracks: [
        {
            id: 'study-currents',
            title: 'Currents',
            artist: 'Alvaro Pascoal',
            spotifyUrl: 'https://open.spotify.com/track/6r0bP1bxozkRFD5CaUdkuF',
            previewUrl: 'https://p.scdn.co/mp3-preview/dcf46535d23ba0b3584ceca6db67974ceadb8f90',
            youtubeVideoId: '8VCA2J5wI9c',
            durationMs: 250000,
          },
        {
            id: 'study-whispering-trees',
            title: 'Through the Whispering Trees',
            artist: 'Taylor S Brooks',
            spotifyUrl: 'https://open.spotify.com/track/42NQphnmJaNTvzfD57IFTI',
            previewUrl: 'https://p.scdn.co/mp3-preview/a61e3110a2bf6792d60761803431644e3072804a',
            youtubeVideoId: 'j2flUhiq_W8',
            durationMs: 185178,
          },
      ],
    },
    {
      id: 'study-acoustic',
      title: 'Instrumental Flow',
      subtitle: 'Soft Keys · Deep Focus Playlist',
      description:
        'Gentle melodic patterns without vocal clutter so concentration stays uninterrupted.',
      spotifyUrl: 'https://open.spotify.com/playlist/37i9dQZF1DWZeKCadgRdKQ',
      tracks: [
        {
            id: 'study-the-present',
            title: 'The Present',
            artist: 'Cherries & Daydreams',
            spotifyUrl: 'https://open.spotify.com/track/2i6veFyjDIodH3hgpkwxK6',
            previewUrl: 'https://p.scdn.co/mp3-preview/4c83ed8aa30f826a9fcda3fb903bbc43a93925ad',
            youtubeVideoId: 'Hz3IxdII7L0',
            durationMs: 136569,
          },
        {
            id: 'study-velvet',
            title: 'Velvet',
            artist: 'The Dawning',
            spotifyUrl: 'https://open.spotify.com/track/49ROoo6OTD33xLWZPeh3Kl',
            previewUrl: 'https://p.scdn.co/mp3-preview/69fd08d4dfa72701b38baae3c311b86b92fe21ef',
            youtubeVideoId: 'vhikX8894u0',
            durationMs: 162745,
          },
        {
            id: 'study-closure',
            title: 'Closure',
            artist: 'Rymdklostret',
            spotifyUrl: 'https://open.spotify.com/track/51OJFwv0K0vRM3di9hDAHB',
            previewUrl: 'https://p.scdn.co/mp3-preview/ac4ced493a6804476c1483f4afa8e98d93ccff2a',
            youtubeVideoId: 'bt4ldbZON-c',
            durationMs: 136253,
          },
      ],
    },
  ],
};

export type ElsewhereRegion =
  | 'Asia & Pacific'
  | 'Africa'
  | 'Europe & UK'
  | 'Latin America'
  | 'Middle East & Diaspora';

export interface ElsewhereArtistEntry {
  id: string;
  index: string;
  name: string;
  country: string;
  city: string;
  region: ElsewhereRegion;
  genre: string;
  editorialNote: string;
  track: SpotifyTrackRef;
}

export const ELSEWHERE_ARTISTS: ElsewhereArtistEntry[] = [
  {
    id: 'elsewhere-fujii-kaze',
    index: '01',
    name: 'Fujii Kaze',
    country: 'Japan',
    city: 'Okayama / Tokyo',
    region: 'Asia & Pacific',
    genre: 'J-Pop · Piano Soul',
    editorialNote: 'Jazz-inflected piano voicings paired with effortless melodic phrasing in Japanese and English.',
    track: {
        id: 'elsewhere-shinunoga-e-wa',
        title: 'Shinunoga E-Wa',
        artist: 'Fujii Kaze',
        spotifyUrl: 'https://open.spotify.com/track/0o9zmvc5f3EFApU52PPIyW',
        previewUrl: 'https://p.scdn.co/mp3-preview/cd53b0b8fb31048f35588cdf0c4c57a4980b874d',
        youtubeVideoId: 'dawrQnvwMTY',
        durationMs: 185573,
      },
  },
  {
    id: 'elsewhere-dean',
    index: '02',
    name: 'DEAN',
    country: 'South Korea',
    city: 'Seoul',
    region: 'Asia & Pacific',
    genre: 'K-R&B · Alternative Soul',
    editorialNote: 'Moody Seoul R&B architecture built on sparse sub-bass and falsetto harmonies.',
    track: {
        id: 'elsewhere-instagram',
        title: 'instagram',
        artist: 'DEAN',
        spotifyUrl: 'https://open.spotify.com/track/6z1kLsBotE7d7G7t731k6t',
        youtubeVideoId: 'wKyMIrBClYw',
        durationMs: 255466,
      },
  },
  {
    id: 'elsewhere-yuna',
    index: '03',
    name: 'Yuna',
    country: 'Malaysia',
    city: 'Kuala Lumpur',
    region: 'Asia & Pacific',
    genre: 'Southeast Asian Soul · Indie R&B',
    editorialNote: 'Silky acoustic warmth crossing Kuala Lumpur indie songwriting with velvet R&B.',
    track: {
        id: 'elsewhere-crush',
        title: 'Crush (feat. Usher)',
        artist: 'Yuna, Usher',
        spotifyUrl: 'https://open.spotify.com/track/2r2N8sV9gT1p3M8Y8rH9yS',
        youtubeVideoId: '9SGHPQ2FVm8',
        durationMs: 243000,
      },
  },
  {
    id: 'elsewhere-ar-rahman',
    index: '04',
    name: 'A.R. Rahman',
    country: 'India',
    city: 'Chennai',
    region: 'Asia & Pacific',
    genre: 'Hindustani Fusion · Electronic Score',
    editorialNote: 'Transcendent orchestral textures blending classical ragas with modern percussion.',
    track: {
        id: 'elsewhere-kun-faya-kun',
        title: 'Kun Faya Kun',
        artist: 'A.R. Rahman, Javed Ali, Mohit Chauhan',
        spotifyUrl: 'https://open.spotify.com/track/7F8RNvTQlvbe2SGchtlvSta',
        youtubeVideoId: 'T94PHkuydcw',
        durationMs: 473000,
      },
  },
  {
    id: 'elsewhere-fally-ipupa',
    index: '05',
    name: 'Fally Ipupa',
    country: 'DR Congo',
    city: 'Kinshasa',
    region: 'Africa',
    genre: 'Congolese Rumba · Afro-Soul',
    editorialNote: 'Kinshasa guitar sebene elegance woven into contemporary francophone Afropop.',
    track: {
        id: 'elsewhere-eloko-oyo',
        title: 'Eloko Oyo',
        artist: 'Fally Ipupa',
        spotifyUrl: 'https://open.spotify.com/track/2vX5WL7s6UdeQy1X8u6lW9',
        youtubeVideoId: 'T4KNVT2w0mU',
        durationMs: 229000,
      },
  },
  {
    id: 'elsewhere-sauti-sol',
    index: '06',
    name: 'Sauti Sol',
    country: 'Kenya',
    city: 'Nairobi',
    region: 'Africa',
    genre: 'East African Afro-Pop · Acoustic',
    editorialNote: 'Four-part Nairobi harmonies anchored by bright acoustic guitar storytelling.',
    track: {
        id: 'elsewhere-suzanna',
        title: 'Suzanna',
        artist: 'Sauti Sol',
        spotifyUrl: 'https://open.spotify.com/track/3qY6p5zW3i0cV6hF8b2gV8',
        youtubeVideoId: 'mFBJtuQ1Llc',
        durationMs: 224000,
      },
  },
  {
    id: 'elsewhere-youssou-ndour',
    index: '07',
    name: "Youssou N'Dour",
    country: 'Senegal',
    city: 'Dakar',
    region: 'Africa',
    genre: 'Mbalax · West African Griot',
    editorialNote: 'Soaring Senegalese tama-driven vocal precision carrying generations of Dakar heritage.',
    track: {
        id: 'elsewhere-7-seconds',
        title: '7 Seconds',
        artist: "Youssou N'Dour, Neneh Cherry",
        spotifyUrl: 'https://open.spotify.com/track/0jG4dJ6k6y8P2tN9yS4tZ0',
        youtubeVideoId: 'GbfBML1LHfs',
        durationMs: 246000,
      },
  },
  {
    id: 'elsewhere-stromae',
    index: '08',
    name: 'Stromae',
    country: 'Belgium',
    city: 'Brussels',
    region: 'Europe & UK',
    genre: 'Francophone Electro · Chanson',
    editorialNote: 'Architectural synth hooks and poignant French lyricism rooted in Belgian club culture.',
    track: {
        id: 'elsewhere-alors-on-danse',
        title: 'Alors on danse',
        artist: 'Stromae',
        spotifyUrl: 'https://open.spotify.com/track/2GYHybzJUufxHYvG26l8N4',
        youtubeVideoId: 'VHoT4N43jK8',
        durationMs: 206000,
      },
  },
  {
    id: 'elsewhere-aya-nakamura',
    index: '09',
    name: 'Aya Nakamura',
    country: 'France',
    city: 'Aulnay-sous-Bois',
    region: 'Europe & UK',
    genre: 'Afro-Pop · French R&B',
    editorialNote: 'Infectious Parisian cadence blending Malian melodic intuition with dancehall bounce.',
    track: {
        id: 'elsewhere-djadja',
        title: 'Djadja',
        artist: 'Aya Nakamura',
        spotifyUrl: 'https://open.spotify.com/track/7sKDftgYZBRpGMqBJQt0nK',
        youtubeVideoId: 'iPGgnzc34tY',
        durationMs: 171000,
      },
  },
  {
    id: 'elsewhere-rosalia',
    index: '10',
    name: 'ROSALÍA',
    country: 'Spain',
    city: 'Barcelona',
    region: 'Europe & UK',
    genre: 'Nuevo Flamenco · Avant Pop',
    editorialNote: 'Classical flamenco palmas and melisma rebuilt inside minimalist urban percussion.',
    track: {
        id: 'elsewhere-malamente',
        title: 'MALAMENTE (Cap.1: Augurio)',
        artist: 'ROSALÍA',
        spotifyUrl: 'https://open.spotify.com/track/5zO2mN6F8oB8Q9g8hC4K9S',
        youtubeVideoId: 'Rht7rBHuXW8',
        durationMs: 150000,
      },
  },
  {
    id: 'elsewhere-cleopatra-clyde',
    index: '11',
    name: 'SAULT',
    country: 'United Kingdom',
    city: 'London',
    region: 'Europe & UK',
    genre: 'UK Soul · Post-Punk Funk',
    editorialNote: 'Collective analog soul recorded in London with deep percussion and choir weight.',
    track: {
        id: 'elsewhere-wildfires',
        title: 'Wildfires',
        artist: 'SAULT',
        spotifyUrl: 'https://open.spotify.com/track/4Tzw9IdCz2213gB2X82P2G',
        youtubeVideoId: 'GRC4Ac6IB1w',
        durationMs: 207000,
      },
  },
  {
    id: 'elsewhere-seu-jorge',
    index: '12',
    name: 'Seu Jorge',
    country: 'Brazil',
    city: 'Rio de Janeiro',
    region: 'Latin America',
    genre: 'MPB · Samba Soul',
    editorialNote: 'Gravel-warm baritone and Rio nylon-string syncopation filled with sunlit poise.',
    track: {
        id: 'elsewhere-amiga-da-minha-mulher',
        title: 'Amiga da Minha Mulher',
        artist: 'Seu Jorge',
        spotifyUrl: 'https://open.spotify.com/track/2L3p7d7kY9oW3yU5e2gB0F',
        youtubeVideoId: 'BwGZKIx5FN8',
        durationMs: 245000,
      },
  },
  {
    id: 'elsewhere-natalia-lafourcade',
    index: '13',
    name: 'Natalia Lafourcade',
    country: 'Mexico',
    city: 'Coatepec / Mexico City',
    region: 'Latin America',
    genre: 'Latin Folk · Chamber Bolero',
    editorialNote: 'Exquisite acoustic arrangements preserving Mexican bolero heritage for a new era.',
    track: {
        id: 'elsewhere-hasta-la-raiz',
        title: 'Hasta la Raíz',
        artist: 'Natalia Lafourcade',
        spotifyUrl: 'https://open.spotify.com/track/3lGMtkONrFuJ8k3d3K2nV5',
        youtubeVideoId: 'IKmPci5VXz0',
        durationMs: 221000,
      },
  },
  {
    id: 'elsewhere-tainy',
    index: '14',
    name: 'Tainy & Rauw Alejandro',
    country: 'Puerto Rico',
    city: 'San Juan',
    region: 'Latin America',
    genre: 'Alt-Reggaetón · Nocturnal Synth',
    editorialNote: 'Cinematic San Juan production pushing dembow rhythms into atmospheric sci-fi soul.',
    track: {
        id: 'elsewhere-scifi',
        title: 'SCI-FI',
        artist: 'Tainy, Rauw Alejandro',
        spotifyUrl: 'https://open.spotify.com/track/5m7kR8x9lG4m1T5qW9z7xE',
        youtubeVideoId: '_dFjJmJdJjY',
        durationMs: 197000,
      },
  },
  {
    id: 'elsewhere-saint-levant',
    index: '15',
    name: 'Saint Levant',
    country: 'Palestine / France',
    city: 'Jerusalem / Amman / Paris',
    region: 'Middle East & Diaspora',
    genre: 'Trilingual Soul · Levantine Pop',
    editorialNote: 'Arabic, French, and English verses gliding over oud motifs and warm brass swells.',
    track: {
        id: 'elsewhere-very-few-friends',
        title: 'Very Few Friends',
        artist: 'Saint Levant',
        spotifyUrl: 'https://open.spotify.com/track/3C8rP9eF6yW0g4m6N2kQ5B',
        youtubeVideoId: 'iS9RbOqsUq8',
        durationMs: 173000,
      },
  },
];

export interface RadarEmergingVoice {
  id: string;
  index: string;
  artist: string;
  origin: string;
  genre: string;
  signalNote: string;
  track: SpotifyTrackRef;
}

export const ON_THE_RADAR_EMERGING_VOICES: RadarEmergingVoice[] = [
  {
    id: 'radar-voice-khamari',
    index: '01',
    artist: 'Khamari',
    origin: 'Boston, USA',
    genre: 'Progressive Soul · Indie R&B',
    signalNote: 'Lush live guitars and aching falsetto melodies rooted in classic soul storytelling.',
    track: {
        id: 'radar-voice-doctor-my-eyes',
        title: 'Doctor, My Eyes',
        artist: 'Khamari',
        spotifyUrl: 'https://open.spotify.com/track/3G8h0dF6wT9j6dY7T9N1Q2',
        youtubeVideoId: 'hZWsVSnsWBo',
        durationMs: 186000,
      },
  },
  {
    id: 'radar-voice-yaya-bey',
    index: '02',
    artist: 'Yaya Bey',
    origin: 'Brooklyn, USA',
    genre: 'Left-Field Soul · Jazz Rap',
    signalNote: 'Unfiltered diary lyricism over warm horns, lovers rock, and subtle boom-bap.',
    track: {
        id: 'radar-voice-keisha',
        title: 'keisha',
        artist: 'Yaya Bey',
        spotifyUrl: 'https://open.spotify.com/track/6kY8uE0a6tU2l5fQ4t3M9G',
        youtubeVideoId: 'h1Rf0W4co8c',
        durationMs: 149000,
      },
  },
  {
    id: 'radar-voice-masego-fave',
    index: '03',
    artist: 'FAVE',
    origin: 'Lagos, Nigeria',
    genre: 'Afro-Soul · New Wave',
    signalNote: 'Breezy Lagos vocal harmonies built with hypnotic, unhurried emotional clarity.',
    track: {
        id: 'radar-voice-baby-riddim',
        title: 'Baby Riddim',
        artist: 'FAVE',
        spotifyUrl: 'https://open.spotify.com/track/2W6fY6pY5nW8B4lQ8x7rD4',
        youtubeVideoId: 'ewMKS8GcmhI',
        durationMs: 182000,
      },
  },
  {
    id: 'radar-voice-d4vd-elijah',
    index: '04',
    artist: 'Elmiene',
    origin: 'Oxford / London, UK',
    genre: 'Modern Soul · Velvet Ballads',
    signalNote: 'Golden-era soul poise delivered through one of Britain’s most commanding new tenors.',
    track: {
        id: 'radar-voice-crystal-tears',
        title: 'Crystal Tears',
        artist: 'Elmiene',
        spotifyUrl: 'https://open.spotify.com/track/4uL6G8qF3bM7qT1zR2pX7S',
        youtubeVideoId: 'jrfEfU0q3BM',
        durationMs: 214000,
      },
  },
];

