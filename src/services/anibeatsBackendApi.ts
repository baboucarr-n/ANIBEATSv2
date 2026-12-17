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

export const DEFAULT_BACKEND_API_URL = 'https://anibeats-backend.onrender.com';
const AUTH_TOKENS_STORAGE_KEY = 'anibeats_auth_tokens_v1';
const RENDER_WAKE_RETRY_SECONDS = 55;
const MAX_TOKEN_LENGTH = 4096;
const MAX_GOOGLE_ID_TOKEN_LENGTH = 16384;

function resolveBackendBaseUrl(): string {
  const raw =
    (import.meta.env.VITE_API_URL as string | undefined)?.trim() || DEFAULT_BACKEND_API_URL;
  try {
    const parsed = new URL(raw);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return DEFAULT_BACKEND_API_URL;
    }
    return raw.replace(/\/+$/, '').replace(/\/api$/i, '');
  } catch {
    return DEFAULT_BACKEND_API_URL;
  }
}

export const BACKEND_API_URL = resolveBackendBaseUrl();
export const IS_BACKEND_CONFIGURED = BACKEND_API_URL.length > 0;

export class BackendApiError extends Error {
  readonly status: number;
  readonly error?: string;
  readonly fieldErrors?: Record<string, string>;
  readonly retryAfterSeconds?: number;
  readonly isNetworkError: boolean;
  readonly isWakeUpError: boolean;

  constructor(
    status: number,
    message: string,
    options?: {
      error?: string;
      fieldErrors?: Record<string, string>;
      retryAfterSeconds?: number;
      isNetworkError?: boolean;
      isWakeUpError?: boolean;
    }
  ) {
    super(message);
    this.name = 'BackendApiError';
    this.status = status;
    this.error = options?.error;
    this.fieldErrors = options?.fieldErrors;
    this.retryAfterSeconds = options?.retryAfterSeconds;
    this.isNetworkError = Boolean(options?.isNetworkError);
    this.isWakeUpError = Boolean(options?.isWakeUpError);
  }
}

function isValidTokenString(value: unknown): value is string {
  return (
    typeof value === 'string' &&
    value.trim().length > 0 &&
    value.length <= MAX_TOKEN_LENGTH &&
    !/[\s\u0000-\u001F\u007F]/.test(value)
  );
}

function readStoredTokens(): { accessToken: string | null; refreshToken: string | null } {
  if (typeof window === 'undefined') {
    return { accessToken: null, refreshToken: null };
  }
  try {
    const raw = window.localStorage.getItem(AUTH_TOKENS_STORAGE_KEY);
    if (!raw) return { accessToken: null, refreshToken: null };
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== 'object') {
      return { accessToken: null, refreshToken: null };
    }
    const record = parsed as Record<string, unknown>;
    const accessToken = isValidTokenString(record.accessToken) ? record.accessToken : null;
    const refreshToken = isValidTokenString(record.refreshToken) ? record.refreshToken : null;
    return { accessToken, refreshToken };
  } catch {
    return { accessToken: null, refreshToken: null };
  }
}

function writeStoredTokens(accessToken: string | null, refreshToken: string | null) {
  if (typeof window === 'undefined') return;
  try {
    if (!accessToken && !refreshToken) {
      window.localStorage.removeItem(AUTH_TOKENS_STORAGE_KEY);
      return;
    }
    window.localStorage.setItem(
      AUTH_TOKENS_STORAGE_KEY,
      JSON.stringify({ accessToken, refreshToken })
    );
  } catch {
    // Ignore storage quota / blocked storage errors (tokens remain active in memory).
  }
}

const initialTokens = readStoredTokens();
let memoryAccessToken: string | null = initialTokens.accessToken;
let memoryRefreshToken: string | null = initialTokens.refreshToken;

export type RefreshResult =
  | { status: 'ok'; auth: AuthResponse }
  | { status: 'invalid' }
  | { status: 'unavailable' };

let refreshInFlight: Promise<RefreshResult> | null = null;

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
  memoryAccessToken = isValidTokenString(accessToken) ? accessToken : null;
  memoryRefreshToken = isValidTokenString(refreshToken) ? refreshToken : null;
  writeStoredTokens(memoryAccessToken, memoryRefreshToken);
}

export function clearMemoryTokens() {
  memoryAccessToken = null;
  memoryRefreshToken = null;
  writeStoredTokens(null, null);
}

export function hasMemoryAccessToken(): boolean {
  return Boolean(memoryAccessToken);
}

export function hasMemoryRefreshToken(): boolean {
  return Boolean(memoryRefreshToken);
}

// Single-flight Render free-tier wake-up countdown state shared across concurrent 429s.
export interface ServerWakeState {
  active: boolean;
  secondsRemaining: number;
  message: string;
}

const IDLE_WAKE_STATE: ServerWakeState = {
  active: false,
  secondsRemaining: 0,
  message: '',
};

let currentWakeState: ServerWakeState = IDLE_WAKE_STATE;
const wakeListeners = new Set<(state: ServerWakeState) => void>();
let wakeWaitInFlight: Promise<void> | null = null;

function emitWakeState(next: ServerWakeState) {
  currentWakeState = next;
  for (const listener of wakeListeners) {
    try {
      listener(next);
    } catch {
      // keep notifying other listeners
    }
  }
}

export function getServerWakeState(): ServerWakeState {
  return currentWakeState;
}

export function subscribeServerWake(listener: (state: ServerWakeState) => void): () => void {
  wakeListeners.add(listener);
  listener(currentWakeState);
  return () => {
    wakeListeners.delete(listener);
  };
}

function waitForRenderWakeUp(seconds = RENDER_WAKE_RETRY_SECONDS): Promise<void> {
  if (wakeWaitInFlight) {
    return wakeWaitInFlight;
  }

  const totalSec = Math.max(1, Math.round(seconds));
  const endsAt = Date.now() + totalSec * 1000;

  wakeWaitInFlight = new Promise<void>((resolve) => {
    emitWakeState({
      active: true,
      secondsRemaining: totalSec,
      message: 'Waking up server... retrying',
    });

    if (typeof window === 'undefined') {
      wakeWaitInFlight = null;
      emitWakeState(IDLE_WAKE_STATE);
      resolve();
      return;
    }

    const timer = window.setInterval(() => {
      const remaining = Math.ceil((endsAt - Date.now()) / 1000);
      if (remaining <= 0) {
        window.clearInterval(timer);
        wakeWaitInFlight = null;
        emitWakeState(IDLE_WAKE_STATE);
        resolve();
      } else {
        emitWakeState({
          active: true,
          secondsRemaining: remaining,
          message: 'Waking up server... retrying',
        });
      }
    }, 1000);
  });

  return wakeWaitInFlight;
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

const MAX_AVATAR_DATA_URL_LENGTH = 360_000;
const SAFE_AVATAR_DATA_URL_PATTERN = /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/i;

export function toSafeAvatarUrl(value: string | null | undefined): string | undefined {
  if (!value) return undefined;
  const trimmed = value.trim();
  if (!trimmed || /[\s\u0000-\u001F\u007F]/.test(trimmed)) {
    return undefined;
  }
  if (trimmed.length <= MAX_AVATAR_DATA_URL_LENGTH && SAFE_AVATAR_DATA_URL_PATTERN.test(trimmed)) {
    return trimmed;
  }
  if (trimmed.length <= 2048) {
    try {
      const parsed = new URL(trimmed);
      if (parsed.protocol === 'https:' && parsed.host && !parsed.username && !parsed.password) {
        return trimmed;
      }
    } catch {
      return undefined;
    }
  }
  return undefined;
}

export function formatUserHandle(
  user: Pick<BackendUser, 'username' | 'email' | 'displayName'>
): string {
  const rawUsername =
    typeof user.username === 'string' ? user.username.trim().replace(/^@+/, '') : '';
  if (rawUsername) {
    return `@${rawUsername}`;
  }
  const rawDisplay =
    typeof user.displayName === 'string' ? user.displayName.trim().replace(/^@+/, '') : '';
  if (rawDisplay) {
    return rawDisplay;
  }
  const rawEmail = typeof user.email === 'string' ? user.email.trim() : '';
  const localPart = rawEmail.split('@')[0]?.trim() || 'listener';
  return `@${localPart}`;
}

export function getUserInitial(
  user: Pick<BackendUser, 'username' | 'email' | 'displayName'>
): string {
  const handle = formatUserHandle(user).replace(/^@+/, '').trim();
  const first = handle.charAt(0);
  return first ? first.toUpperCase() : 'A';
}

export function normalizeSongKey(songTitle: string, artist: string): string {
  const cleanTitle = songTitle
    .replace(/[\u0000-\u001F\u007F]/g, ' ')
    .trim()
    .replace(/\s+/g, ' ')
    .toLowerCase();
  const cleanArtist = artist
    .replace(/[\u0000-\u001F\u007F]/g, ' ')
    .trim()
    .replace(/\s+/g, ' ')
    .toLowerCase();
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

async function readErrorPayload(res: Response): Promise<ApiErrorDto | null> {
  const contentType = res.headers.get('content-type') || '';
  if (!contentType.toLowerCase().includes('application/json')) {
    return null;
  }
  try {
    return (await res.json()) as ApiErrorDto;
  } catch {
    return null;
  }
}

function buildApiError(res: Response, payload: ApiErrorDto | null): BackendApiError {
  const retryAfterSeconds =
    res.status === 429 ? parseRetryAfter(res.headers.get('Retry-After')) ?? 60 : undefined;
  const message =
    payload && typeof payload.message === 'string' && payload.message.trim()
      ? payload.message.trim()
      : res.status === 401
        ? 'Authentication required'
        : res.status === 404
          ? 'Not found'
          : res.status === 429
            ? 'Server is waking up. Please try again in a moment.'
            : res.status >= 500
              ? 'Server is temporarily unavailable. Guest mode is still active.'
              : 'Request failed. Please try again.';

  const fieldErrors =
    payload?.fieldErrors && typeof payload.fieldErrors === 'object'
      ? payload.fieldErrors
      : undefined;
  const error =
    payload && typeof payload.error === 'string' && payload.error.trim()
      ? payload.error.trim()
      : undefined;

  return new BackendApiError(res.status, message, { error, fieldErrors, retryAfterSeconds });
}

function requireBaseUrl(): string {
  return BACKEND_API_URL || DEFAULT_BACKEND_API_URL;
}

// Single-flight refresh prevents concurrent 401s from replaying a rotated refresh token.
export async function refreshSessionSingleFlight(): Promise<RefreshResult> {
  if (!memoryRefreshToken) {
    return { status: 'invalid' };
  }
  if (refreshInFlight) {
    return refreshInFlight;
  }

  const baseUrl = requireBaseUrl();
  const tokenToUse = memoryRefreshToken;

  refreshInFlight = (async (): Promise<RefreshResult> => {
    try {
      const attempt = async (hasRetriedWake: boolean): Promise<RefreshResult> => {
        let res: Response;
        try {
          res = await fetch(`${baseUrl}/api/auth/refresh`, {
            method: 'POST',
            credentials: 'omit',
            headers: {
              'Content-Type': 'application/json',
              Accept: 'application/json',
            },
            body: JSON.stringify({ refreshToken: tokenToUse }),
          });
        } catch {
          return { status: 'unavailable' };
        }

        if (res.status === 429 && !hasRetriedWake) {
          await waitForRenderWakeUp(RENDER_WAKE_RETRY_SECONDS);
          return attempt(true);
        }

        if (res.status === 400 || res.status === 401 || res.status === 403) {
          return { status: 'invalid' };
        }

        if (!res.ok) {
          return { status: 'unavailable' };
        }

        const data = (await res.json()) as AuthResponse;
        if (!isValidTokenString(data?.accessToken) || !isValidTokenString(data?.refreshToken) || !data?.user) {
          return { status: 'invalid' };
        }
        setMemoryTokens(data.accessToken, data.refreshToken);
        onTokenRefreshed?.(data);
        return { status: 'ok', auth: data };
      };

      return await attempt(false);
    } catch {
      return { status: 'unavailable' };
    } finally {
      refreshInFlight = null;
    }
  })();

  return refreshInFlight;
}

interface RequestOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'DELETE';
  body?: unknown;
  auth?: boolean;
  allowRefresh?: boolean;
  hasRetried?: boolean;
  hasRetriedWake?: boolean;
  notifyOnSessionExpired?: boolean;
}

async function request<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const baseUrl = requireBaseUrl();
  const {
    method = 'GET',
    body,
    auth = true,
    allowRefresh = true,
    hasRetried = false,
    hasRetriedWake = false,
    notifyOnSessionExpired = true,
  } = options;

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
    throw new BackendApiError(
      0,
      'Unable to reach the server. You can keep listening in guest mode.',
      { isNetworkError: true }
    );
  }

  // Handle 429 from Render free-tier sleep: show banner & auto-retry once after 55 seconds.
  if (res.status === 429) {
    const payload = await readErrorPayload(res);
    const bodyMessage =
      payload && typeof payload.message === 'string' ? payload.message.trim() : '';
    const isPopSpamLimit =
      method === 'POST' && path.startsWith('/api/pops') && /too many pops/i.test(bodyMessage);

    if (!isPopSpamLimit) {
      if (!hasRetriedWake) {
        await waitForRenderWakeUp(RENDER_WAKE_RETRY_SECONDS);
        return request<T>(path, { ...options, hasRetriedWake: true });
      }
      throw new BackendApiError(
        429,
        'Server is still waking up. Please try again in a moment.',
        { retryAfterSeconds: RENDER_WAKE_RETRY_SECONDS, isWakeUpError: true }
      );
    }

    throw buildApiError(res, payload);
  }

  if (res.status === 401 && auth && allowRefresh && !hasRetried) {
    const refreshResult = await refreshSessionSingleFlight();
    if (refreshResult.status === 'ok') {
      return request<T>(path, { ...options, hasRetried: true });
    }
    if (refreshResult.status === 'unavailable') {
      throw new BackendApiError(
        503,
        'Server is temporarily unavailable. You can keep listening in guest mode.',
        { isNetworkError: true }
      );
    }
    clearMemoryTokens();
    if (notifyOnSessionExpired) {
      onSessionExpired?.();
    }
    throw new BackendApiError(401, 'Your session has expired. Please log in again.');
  }

  if (res.status === 401 && auth && hasRetried) {
    clearMemoryTokens();
    if (notifyOnSessionExpired) {
      onSessionExpired?.();
    }
    throw new BackendApiError(401, 'Your session has expired. Please log in again.');
  }

  if (!res.ok) {
    const payload = await readErrorPayload(res);
    throw buildApiError(res, payload);
  }

  if (res.status === 204) {
    return undefined as T;
  }

  try {
    return (await res.json()) as T;
  } catch {
    throw new BackendApiError(
      res.status,
      'Received an unexpected response from the server. Please try again.'
    );
  }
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

  async loginWithGoogle(idToken: string): Promise<AuthResponse> {
    const trimmed = typeof idToken === 'string' ? idToken.trim() : '';
    if (
      !trimmed ||
      trimmed.length > MAX_GOOGLE_ID_TOKEN_LENGTH ||
      /[\s\u0000-\u001F\u007F]/.test(trimmed)
    ) {
      throw new BackendApiError(400, 'Invalid Google sign-in token.');
    }
    const data = await request<AuthResponse>('/api/auth/google', {
      method: 'POST',
      auth: false,
      allowRefresh: false,
      body: { idToken: trimmed },
    });
    if (!isValidTokenString(data?.accessToken) || !data?.user?.email) {
      throw new BackendApiError(
        502,
        'Unable to sign in with Google right now. Please try again.'
      );
    }
    setMemoryTokens(data.accessToken, data.refreshToken ?? null);
    return data;
  },

  async logout(): Promise<void> {
    const tokenToRevoke = memoryRefreshToken;
    clearMemoryTokens();
    if (!tokenToRevoke) {
      return;
    }
    const baseUrl = requireBaseUrl();
    try {
      await fetch(`${baseUrl}/api/auth/logout`, {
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

  getMe(options?: { silentOnExpired?: boolean }): Promise<BackendUser> {
    return request<BackendUser>('/api/auth/me', {
      method: 'GET',
      auth: true,
      notifyOnSessionExpired: !options?.silentOnExpired,
    });
  },

  updateAvatar(avatarUrl: string): Promise<BackendUser> {
    const trimmed = avatarUrl.trim();
    if (!trimmed || trimmed.length > MAX_AVATAR_DATA_URL_LENGTH || !SAFE_AVATAR_DATA_URL_PATTERN.test(trimmed)) {
      throw new BackendApiError(400, 'Please choose a valid JPEG, PNG, or WebP image.');
    }
    return request<BackendUser>('/api/users/me/avatar', {
      method: 'PUT',
      auth: true,
      body: { avatarUrl: trimmed },
    });
  },

  removeAvatar(): Promise<BackendUser> {
    return request<BackendUser>('/api/users/me/avatar', {
      method: 'DELETE',
      auth: true,
    });
  },

  // Matches anibeats-backend LikedSongController (@RequestMapping("/api/users/me/liked")).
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

  addSongToPlaylist(
    playlistId: string,
    payload: AddPlaylistSongPayload
  ): Promise<PlaylistSongDto> {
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

  getRecentPops(page = 0, size = 50): Promise<PageResponse<PopDto>> {
    const params = new URLSearchParams({ page: String(page), size: String(size) });
    return request<PageResponse<PopDto>>(`/api/pops?${params.toString()}`, {
      method: 'GET',
      auth: true,
    });
  },
};
