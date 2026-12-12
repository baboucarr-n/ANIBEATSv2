export interface YouTubePlayerInstance {
  playVideo: () => void;
  pauseVideo: () => void;
  stopVideo?: () => void;
  nextVideo: () => void;
  previousVideo: () => void;
  setVolume: (volume: number) => void;
  getVolume: () => number;
  mute: () => void;
  unMute: () => void;
  isMuted: () => boolean;
  setLoop: (loopPlaylists: boolean) => void;
  loadPlaylist: (options: {
    list: string;
    listType: 'playlist';
    index?: number;
  }) => void;
  loadVideoById?: (videoId: string) => void;
  cueVideoById?: (videoId: string) => void;
  seekTo?: (seconds: number, allowSeekAhead?: boolean) => void;
  getCurrentTime?: () => number;
  getDuration?: () => number;
  getPlayerState?: () => number;
  getVideoData?: () => { title?: string; author?: string; video_id?: string };
  destroy: () => void;
}

export interface YouTubeNamespace {
  Player: new (
    element: HTMLElement | string,
    options: {
      width?: string | number;
      height?: string | number;
      videoId?: string;
      playerVars?: Record<string, string | number>;
      events?: {
        onReady?: (event: { target: YouTubePlayerInstance }) => void;
        onStateChange?: (event: {
          target: YouTubePlayerInstance;
          data: number;
        }) => void;
        onError?: (event: { target: YouTubePlayerInstance; data: number }) => void;
      };
    }
  ) => YouTubePlayerInstance;
  PlayerState?: {
    ENDED: number;
    PLAYING: number;
    PAUSED: number;
    BUFFERING: number;
    CUED: number;
  };
}

declare global {
  interface Window {
    YT?: YouTubeNamespace;
    onYouTubeIframeAPIReady?: () => void;
  }
}

const YOUTUBE_IFRAME_API_SRC = 'https://www.youtube.com/iframe_api';

let pendingPromise: Promise<YouTubeNamespace> | null = null;

/**
 * Extracts a YouTube playlist ID from any YouTube playlist/watch/youtu.be URL or direct playlist ID.
 */
export function extractYouTubePlaylistId(rawInput: string): string | null {
  const trimmed = rawInput.trim();
  if (!trimmed) return null;

  if (/^(PL|UU|OLAK5uy_|RD|LL|FL)[a-zA-Z0-9_-]{6,64}$/.test(trimmed)) {
    return trimmed;
  }

  try {
    const withProtocol = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
    const parsed = new URL(withProtocol);
    const host = parsed.hostname.toLowerCase();
    const isYouTubeHost =
      host === 'youtube.com' ||
      host.endsWith('.youtube.com') ||
      host === 'youtu.be';
    if (!isYouTubeHost) return null;

    const listParam = parsed.searchParams.get('list')?.trim();
    if (listParam && /^[a-zA-Z0-9_-]{8,64}$/.test(listParam)) {
      return listParam;
    }
  } catch {
    return null;
  }

  return null;
}

export interface ParsedYouTubeMedia {
  videoId?: string;
  playlistId?: string;
}

/**
 * Extracts a YouTube videoId and/or playlistId from any YouTube watch, live, embed,
 * youtu.be, or playlist URL.
 */
export function extractYouTubeMedia(rawInput: string): ParsedYouTubeMedia | null {
  const trimmed = rawInput.trim();
  if (!trimmed) return null;

  if (/^[a-zA-Z0-9_-]{11}$/.test(trimmed)) {
    return { videoId: trimmed };
  }

  const directPlaylist = extractYouTubePlaylistId(trimmed);
  if (directPlaylist && /^(PL|UU|OLAK5uy_|RD|LL|FL)/.test(trimmed)) {
    return { playlistId: directPlaylist };
  }

  try {
    const withProtocol = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
    const parsed = new URL(withProtocol);
    const host = parsed.hostname.toLowerCase();
    const isYouTubeHost =
      host === 'youtube.com' ||
      host.endsWith('.youtube.com') ||
      host === 'youtu.be';
    if (!isYouTubeHost) return null;

    let videoId: string | undefined;
    if (host === 'youtu.be') {
      const seg = parsed.pathname.split('/').filter(Boolean)[0];
      if (seg && /^[a-zA-Z0-9_-]{11}$/.test(seg)) {
        videoId = seg;
      }
    } else {
      const vParam = parsed.searchParams.get('v')?.trim();
      if (vParam && /^[a-zA-Z0-9_-]{11}$/.test(vParam)) {
        videoId = vParam;
      } else {
        const segments = parsed.pathname.split('/').filter(Boolean);
        if (
          segments.length >= 2 &&
          (segments[0] === 'embed' ||
            segments[0] === 'live' ||
            segments[0] === 'shorts' ||
            segments[0] === 'v') &&
          /^[a-zA-Z0-9_-]{11}$/.test(segments[1])
        ) {
          videoId = segments[1];
        }
      }
    }

    const listParam = parsed.searchParams.get('list')?.trim();
    const playlistId =
      listParam && /^[a-zA-Z0-9_-]{8,64}$/.test(listParam) ? listParam : undefined;

    if (!videoId && !playlistId) return null;
    return { videoId, playlistId };
  } catch {
    return null;
  }
}

/**
 * Loads the official YouTube IFrame Player API once and resolves with window.YT.
 */
export function loadYouTubeIframeApi(timeoutMs = 20000): Promise<YouTubeNamespace> {
  if (typeof window === 'undefined') {
    return Promise.reject(new Error('Window is not available'));
  }

  if (window.YT?.Player) {
    return Promise.resolve(window.YT);
  }

  if (pendingPromise) {
    return pendingPromise;
  }

  pendingPromise = new Promise<YouTubeNamespace>((resolve, reject) => {
    let settled = false;

    const timer = window.setTimeout(() => {
      if (!settled) {
        settled = true;
        pendingPromise = null;
        reject(new Error('YouTube IFrame API timed out'));
      }
    }, timeoutMs);

    const prevHandler = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => {
      if (typeof prevHandler === 'function') {
        try {
          prevHandler();
        } catch {
          // ignore previous listener errors
        }
      }
      if (!settled && window.YT?.Player) {
        settled = true;
        window.clearTimeout(timer);
        resolve(window.YT);
      }
    };

    const existingScript = document.querySelector<HTMLScriptElement>(
      `script[src="${YOUTUBE_IFRAME_API_SRC}"]`
    );
    if (!existingScript) {
      const script = document.createElement('script');
      script.src = YOUTUBE_IFRAME_API_SRC;
      script.async = true;
      script.onerror = () => {
        if (!settled) {
          settled = true;
          window.clearTimeout(timer);
          pendingPromise = null;
          reject(new Error('Failed to load YouTube IFrame API'));
        }
      };
      document.head.appendChild(script);
    }
  });

  return pendingPromise;
}

/**
 * Warms the YouTube IFrame Player API script early without blocking UI.
 */
export function preloadYouTubeIframeApi(): void {
  if (typeof window === 'undefined') return;
  void loadYouTubeIframeApi(20000).catch(() => {});
}
