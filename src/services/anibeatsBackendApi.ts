import type {
  AddPlaylistSongPayload,
  ApiErrorDto,
  AuthResponse,
  BackendUser,
  CreatePopPayload,
  LikedSongDto,
  LikeSongPayload,
  LoginPayload,
  PageResponse,
  PlaylistDetailDto,
  PlaylistSongDto,
  PlaylistSummaryDto,
  PopCreateDto,
  PopDto,
  SignupPayload,
} from '../types/anibeatsBackend';

function resolveBackendBaseUrl(): string {
  const raw = (import.meta.env.VITE_API_URL as string | undefined)?.trim() || '';
  if (!raw) return '';
  try {
    const parsed = new URL(raw);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return '';
    }
    return raw.replace(/\/+$/, '').replace(/\/api$/i, '');
  } catch {
    return '';
  }
}

export const BACKEND_API_URL = resolveBackendBaseUrl();
export const IS_BACKEND_CONFIGURED = BACKEND_API_URL.length > 0;

export class BackendApiError extends Error {
  readonly status: number;
  readonly fieldErrors?: Record<string, string>;
  readonly retryAfterSeconds?: number;
  readonly isNetworkError: boolean;

  constructor(
    status: number,
    message: string,
    options?: {
      fieldErrors?: Record<string, string>;
      retryAfterSeconds?: number;
      isNetworkError?: boolean;
    }
  ) {
    super(message);
    this.name = 'BackendApiError';
    this.status = status;
    this.fieldErrors = options?.fieldErrors;
    this.retryAfterSeconds = options?.retryAfterSeconds;
    this.isNetworkError = Boolean(options?.isNetworkError);
  }
}

// Keep tokens strictly in module memory (never written to localStorage or sessionStorage).
let memoryAccessToken: string | null = null;
let memoryRefreshToken: string | null = null;
let refreshInFlight: Promise<AuthResponse | null> | null = null;

type SessionExpiredListener = () => void;
type TokenRefreshedListener = (auth: AuthResponse) => void;

let onSessionExpired: SessionExpiredListener | null = null;
let onTokenRefreshed: TokenRefreshedListener | null = null;

export function setAuthLifecycleListeners(listeners: {
  onSessionExpired?: SessionExpiredListener | null;
  onTokenRefreshed?: TokenRefreshedListener | null;
}) {
  onSessionExpired = listeners.onSessionExpired ?? null;
  onTokenRefreshed = listeners.onTokenRefreshed ?? null;
}

export function setMemoryTokens(accessToken: string | null, refreshToken: string | null) {
  memoryAccessToken = accessToken;
  memoryRefreshToken = refreshToken;
}

export function clearMemoryTokens() {
  memoryAccessToken = null;
  memoryRefreshToken = null;
}

export function hasMemoryAccessToken(): boolean {
  return Boolean(memoryAccessToken);
}

export function hasMemoryRefreshToken(): boolean {
  return Boolean(memoryRefreshToken);
}

export function toSafeHttpUrl(value: string | null | undefined): string | undefined {
  if (!value) return undefined;
  const trimmed = value.trim();
  if (!trimmed || trimmed.length > 2048 || /[\s\u0000-\u001F\u007F]/.test(trimmed)) {
    return undefined;
  }
  try {
    const parsed = new URL(trimmed);
    if ((parsed.protocol === 'https:' || parsed.protocol === 'http:') && parsed.host) {
      return trimmed;
    }
    return undefined;
  } catch {
    return undefined;
  }
}

export function normalizeSongKey(songTitle: string, artist: string): string {
  const cleanTitle = songTitle.replace(/[\u0000-\u001F\u007F]/g, ' ').trim().replace(/\s+/g, ' ').toLowerCase();
  const cleanArtist = artist.replace(/[\u0000-\u001F\u007F]/g, ' ').trim().replace(/\s+/g, ' ').toLowerCase();
  return `${cleanTitle}::${cleanArtist}`;
}

function parseRetryAfter(headerValue: string | null): number | undefined {
  if (!headerValue) return undefined;
  const trimmed = headerValue.trim();
  const asSeconds = Number(trimmed);
  if (Number.isFinite(asSeconds) && asSeconds > 0) {
    return Math.min(3600, Math.max(1, Math.ceil(asSeconds)));
  }
  const asDate = Date.parse(trimmed);
  if (Number.isFinite(asDate)) {
    const diffSec = Math.ceil((asDate - Date.now()) / 1000);
    if (diffSec > 0) return Math.min(3600, diffSec);
  }
  return undefined;
}

async function parseErrorResponse(res: Response): Promise<BackendApiError> {
  let payload: ApiErrorDto | null = null;
  try {
    payload = (await res.json()) as ApiErrorDto;
  } catch {
    payload = null;
  }
  const retryAfterSeconds = res.status === 429 ? parseRetryAfter(res.headers.get('Retry-After')) ?? 60 : undefined;
  const message =
    payload && typeof payload.message === 'string' && payload.message.trim()
      ? payload.message.trim()
      : res.status === 401
        ? 'Authentication required'
        : res.status === 404
          ? 'Not found'
          : res.status === 429
            ? 'Slow down, try again in a bit'
            : 'Request failed. Please try again.';

  const fieldErrors =
    payload?.fieldErrors && typeof payload.fieldErrors === 'object' ? payload.fieldErrors : undefined;

  return new BackendApiError(res.status, message, { fieldErrors, retryAfterSeconds });
}

function requireBaseUrl(): string {
  if (!BACKEND_API_URL) {
    throw new BackendApiError(
      0,
      'Backend API is not configured. Set VITE_API_URL to your backend server URL.',
      { isNetworkError: true }
    );
  }
  return BACKEND_API_URL;
}

// Single-flight refresh prevents concurrent 401s from replaying a rotated refresh token.
export async function refreshSessionSingleFlight(): Promise<AuthResponse | null> {
  if (!memoryRefreshToken || !BACKEND_API_URL) {
    return null;
  }
  if (refreshInFlight) {
    return refreshInFlight;
  }

  const tokenToUse = memoryRefreshToken;
  refreshInFlight = (async () => {
    try {
      const res = await fetch(`${BACKEND_API_URL}/api/auth/refresh`, {
        method: 'POST',
        credentials: 'omit',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: JSON.stringify({ refreshToken: tokenToUse }),
      });
      if (!res.ok) {
        return null;
      }
      const data = (await res.json()) as AuthResponse;
      if (!data?.accessToken || !data?.refreshToken || !data?.user) {
        return null;
      }
      setMemoryTokens(data.accessToken, data.refreshToken);
      onTokenRefreshed?.(data);
      return data;
    } catch {
      return null;
    } finally {
      refreshInFlight = null;
    }
  })();

  return refreshInFlight;
}

interface RequestOptions {
  method?: 'GET' | 'POST' | 'DELETE';
  body?: unknown;
  auth?: boolean;
  allowRefresh?: boolean;
  hasRetried?: boolean;
}

async function request<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const baseUrl = requireBaseUrl();
  const { method = 'GET', body, auth = true, allowRefresh = true, hasRetried = false } = options;

  const headers: Record<string, string> = {
    Accept: 'application/json',
  };
  if (body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }
  if (auth && memoryAccessToken) {
    headers.Authorization = `Bearer ${memoryAccessToken}`;
  }

  let res: Response;
  try {
    res = await fetch(`${baseUrl}${path}`, {
      method,
      credentials: 'omit',
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new BackendApiError(0, 'Unable to reach the server. Check your connection and try again.', {
      isNetworkError: true,
    });
  }

  if (res.status === 401 && auth && allowRefresh && !hasRetried) {
    const refreshed = await refreshSessionSingleFlight();
    if (refreshed) {
      return request<T>(path, { ...options, hasRetried: true });
    }
    clearMemoryTokens();
    onSessionExpired?.();
    throw new BackendApiError(401, 'Your session has expired. Please log in again.');
  }

  if (res.status === 401 && auth && hasRetried) {
    clearMemoryTokens();
    onSessionExpired?.();
    throw new BackendApiError(401, 'Your session has expired. Please log in again.');
  }

  if (!res.ok) {
    throw await parseErrorResponse(res);
  }

  if (res.status === 204) {
    return undefined as T;
  }

  return (await res.json()) as T;
}

export const anibeatsBackendApi = {
  signup(payload: SignupPayload): Promise<BackendUser> {
    return request<BackendUser>('/api/auth/signup', {
      method: 'POST',
      auth: false,
      allowRefresh: false,
      body: {
        username: payload.username.trim(),
        email: payload.email.trim(),
        password: payload.password,
      },
    });
  },

  async login(payload: LoginPayload): Promise<AuthResponse> {
    const data = await request<AuthResponse>('/api/auth/login', {
      method: 'POST',
      auth: false,
      allowRefresh: false,
      body: {
        email: payload.email.trim(),
        password: payload.password,
      },
    });
    setMemoryTokens(data.accessToken, data.refreshToken);
    return data;
  },

  async logout(): Promise<void> {
    const tokenToRevoke = memoryRefreshToken;
    clearMemoryTokens();
    if (!tokenToRevoke || !BACKEND_API_URL) {
      return;
    }
    try {
      await fetch(`${BACKEND_API_URL}/api/auth/logout`, {
        method: 'POST',
        credentials: 'omit',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: JSON.stringify({ refreshToken: tokenToRevoke }),
      });
    } catch {
      // Tokens are already cleared locally; ignore transient network failure on logout.
    }
  },

  getMe(): Promise<BackendUser> {
    return request<BackendUser>('/api/auth/me', { method: 'GET', auth: true });
  },

  getLikedSongs(page = 0, size = 50): Promise<PageResponse<LikedSongDto>> {
    const params = new URLSearchParams({ page: String(page), size: String(size) });
    return request<PageResponse<LikedSongDto>>(`/api/users/me/liked?${params.toString()}`, {
      method: 'GET',
      auth: true,
    });
  },

  likeSong(payload: LikeSongPayload): Promise<LikedSongDto> {
    const body: LikeSongPayload = {
      songTitle: payload.songTitle.trim(),
      artist: payload.artist.trim(),
    };
    const coverUrl = toSafeHttpUrl(payload.coverUrl);
    const previewUrl = toSafeHttpUrl(payload.previewUrl);
    const fullUrl = toSafeHttpUrl(payload.fullUrl);
    if (coverUrl) body.coverUrl = coverUrl;
    if (previewUrl) body.previewUrl = previewUrl;
    if (fullUrl) body.fullUrl = fullUrl;

    return request<LikedSongDto>('/api/users/me/liked', {
      method: 'POST',
      auth: true,
      body,
    });
  },

  removeLikedSong(id: string): Promise<void> {
    return request<void>(`/api/users/me/liked/${encodeURIComponent(id)}`, {
      method: 'DELETE',
      auth: true,
    });
  },

  getPlaylists(): Promise<PlaylistSummaryDto[]> {
    return request<PlaylistSummaryDto[]>('/api/users/me/playlists', {
      method: 'GET',
      auth: true,
    });
  },

  createPlaylist(name: string): Promise<PlaylistSummaryDto> {
    return request<PlaylistSummaryDto>('/api/users/me/playlists', {
      method: 'POST',
      auth: true,
      body: { name: name.trim() },
    });
  },

  getPlaylistDetail(id: string): Promise<PlaylistDetailDto> {
    return request<PlaylistDetailDto>(`/api/users/me/playlists/${encodeURIComponent(id)}`, {
      method: 'GET',
      auth: true,
    });
  },

  addSongToPlaylist(playlistId: string, payload: AddPlaylistSongPayload): Promise<PlaylistSongDto> {
    const body: AddPlaylistSongPayload = {
      songTitle: payload.songTitle.trim(),
      artist: payload.artist.trim(),
    };
    const coverUrl = toSafeHttpUrl(payload.coverUrl);
    if (coverUrl) body.coverUrl = coverUrl;

    return request<PlaylistSongDto>(
      `/api/users/me/playlists/${encodeURIComponent(playlistId)}/songs`,
      {
        method: 'POST',
        auth: true,
        body,
      }
    );
  },

  removeSongFromPlaylist(playlistId: string, songId: string): Promise<void> {
    return request<void>(
      `/api/users/me/playlists/${encodeURIComponent(playlistId)}/songs/${encodeURIComponent(songId)}`,
      {
        method: 'DELETE',
        auth: true,
      }
    );
  },

  deletePlaylist(id: string): Promise<void> {
    return request<void>(`/api/users/me/playlists/${encodeURIComponent(id)}`, {
      method: 'DELETE',
      auth: true,
    });
  },

  createPop(payload: CreatePopPayload): Promise<PopCreateDto> {
    // Strictly send songTitle and artist only; never send userId or username.
    return request<PopCreateDto>('/api/pops', {
      method: 'POST',
      auth: true,
      body: {
        songTitle: payload.songTitle.trim(),
        artist: payload.artist.trim(),
      },
    });
  },

  getRecentPops(page = 0, size = 20): Promise<PageResponse<PopDto>> {
    const params = new URLSearchParams({ page: String(page), size: String(size) });
    return request<PageResponse<PopDto>>(`/api/pops?${params.toString()}`, {
      method: 'GET',
      auth: true,
    });
  },
};
