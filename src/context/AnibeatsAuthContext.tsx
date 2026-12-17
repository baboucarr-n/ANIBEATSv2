import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import type { BackendUser, LoginPayload, SignupPayload } from '../types/anibeatsBackend';
import {
  anibeatsBackendApi,
  BackendApiError,
  clearMemoryTokens,
  getServerWakeState,
  hasMemoryAccessToken,
  hasMemoryRefreshToken,
  IS_BACKEND_CONFIGURED,
  refreshSessionSingleFlight,
  setAuthLifecycleListeners,
  subscribeServerWake,
  type ServerWakeState,
} from '../services/anibeatsBackendApi';

export type AuthModalMode = 'login' | 'signup' | null;

export interface AuthActionResult {
  ok: boolean;
  error?: string;
  fieldErrors?: Record<string, string>;
}

export interface PendingPlaybackInfo {
  title?: string;
  artist?: string;
}

interface PendingPlaybackEntry {
  info: PendingPlaybackInfo;
  resume: () => void;
}

interface AnibeatsAuthContextValue {
  user: BackendUser | null;
  isAuthenticated: boolean;
  isRestoring: boolean;
  isConfigured: boolean;
  backendUnavailable: boolean;
  serverWake: ServerWakeState;
  authModalMode: AuthModalMode;
  authModalNotice: string | null;
  authModalPrefillEmail: string;
  pendingPlaybackTrack: PendingPlaybackInfo | null;
  isAuthenticatedNow: () => boolean;
  requestAuthenticatedPlayback: (info: PendingPlaybackInfo, resume: () => void) => boolean;
  clearPendingPlayback: () => void;
  openLogin: (notice?: string, prefillEmail?: string) => void;
  openSignup: (notice?: string) => void;
  closeAuthModal: () => void;
  login: (payload: LoginPayload) => Promise<AuthActionResult>;
  loginWithGoogle: (idToken: string) => Promise<AuthActionResult>;
  signup: (payload: SignupPayload) => Promise<AuthActionResult>;
  updateAvatar: (avatarUrl: string) => Promise<AuthActionResult>;
  removeAvatar: () => Promise<AuthActionResult>;
  logout: () => Promise<void>;
}

const GENERIC_LOGIN_ERROR = 'Invalid email or password.';

const AnibeatsAuthContext = createContext<AnibeatsAuthContextValue | null>(null);

export function AnibeatsAuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<BackendUser | null>(null);
  const [isRestoring, setIsRestoring] = useState<boolean>(
    () => IS_BACKEND_CONFIGURED && (hasMemoryAccessToken() || hasMemoryRefreshToken())
  );
  const [backendUnavailable, setBackendUnavailable] = useState(false);
  const [serverWake, setServerWake] = useState<ServerWakeState>(() => getServerWakeState());
  const [authModalMode, setAuthModalMode] = useState<AuthModalMode>(null);
  const [authModalNotice, setAuthModalNotice] = useState<string | null>(null);
  const [authModalPrefillEmail, setAuthModalPrefillEmail] = useState('');
  const [pendingPlaybackTrack, setPendingPlaybackTrack] = useState<PendingPlaybackInfo | null>(null);
  const pendingPlaybackRef = useRef<PendingPlaybackEntry | null>(null);
  const isAuthenticatedRef = useRef<boolean>(false);

  useEffect(() => {
    isAuthenticatedRef.current = Boolean(user);
  }, [user]);

  useEffect(() => subscribeServerWake(setServerWake), []);

  const isAuthenticatedNow = useCallback(() => isAuthenticatedRef.current, []);

  const clearPendingPlayback = useCallback(() => {
    pendingPlaybackRef.current = null;
    setPendingPlaybackTrack(null);
  }, []);

  const flushPendingPlayback = useCallback(() => {
    const pending = pendingPlaybackRef.current;
    if (!pending) return;
    pendingPlaybackRef.current = null;
    setPendingPlaybackTrack(null);
    try {
      pending.resume();
    } catch {
      // ignore if the playback target unmounted before login finished
    }
  }, []);

  const requestAuthenticatedPlayback = useCallback(
    (info: PendingPlaybackInfo, resume: () => void): boolean => {
      if (isAuthenticatedRef.current) {
        return true;
      }
      const cleaned: PendingPlaybackInfo = {
        title: info.title?.trim() || undefined,
        artist: info.artist?.trim() || undefined,
      };
      pendingPlaybackRef.current = { info: cleaned, resume };
      setPendingPlaybackTrack(cleaned);
      setAuthModalNotice(null);
      setAuthModalMode((prev) => prev ?? 'login');
      return false;
    },
    []
  );

  const openLogin = useCallback((notice?: string, prefillEmail?: string) => {
    setAuthModalNotice(notice ?? null);
    if (typeof prefillEmail === 'string') {
      setAuthModalPrefillEmail(prefillEmail);
    }
    setAuthModalMode('login');
  }, []);

  const openSignup = useCallback((notice?: string) => {
    setAuthModalNotice(notice ?? null);
    setAuthModalMode('signup');
  }, []);

  const closeAuthModal = useCallback(() => {
    clearPendingPlayback();
    setAuthModalMode(null);
    setAuthModalNotice(null);
  }, [clearPendingPlayback]);

  useEffect(() => {
    setAuthLifecycleListeners({
      onTokenRefreshed: (auth) => {
        isAuthenticatedRef.current = true;
        setBackendUnavailable(false);
        setUser(auth.user);
      },
      onSessionExpired: () => {
        isAuthenticatedRef.current = false;
        clearPendingPlayback();
        setUser(null);
        setAuthModalNotice('Your session expired. Please log in again.');
        setAuthModalMode('login');
      },
    });
    return () => {
      setAuthLifecycleListeners({ onTokenRefreshed: null, onSessionExpired: null });
    };
  }, [clearPendingPlayback]);

  // Restore session via GET /api/auth/me on mount when a stored token exists.
  // Never wipes stored tokens or pops a modal on transient outages so guest mode stays seamless.
  useEffect(() => {
    if (!IS_BACKEND_CONFIGURED) {
      setIsRestoring(false);
      return;
    }
    if (!hasMemoryAccessToken() && !hasMemoryRefreshToken()) {
      setIsRestoring(false);
      return;
    }

    let cancelled = false;
    setIsRestoring(true);
    (async () => {
      try {
        if (!hasMemoryAccessToken() && hasMemoryRefreshToken()) {
          const refreshResult = await refreshSessionSingleFlight();
          if (refreshResult.status === 'invalid') {
            clearMemoryTokens();
            if (!cancelled) setUser(null);
            return;
          }
          if (refreshResult.status === 'unavailable') {
            if (!cancelled) {
              setBackendUnavailable(true);
              setUser(null);
            }
            return;
          }
        }
        const me = await anibeatsBackendApi.getMe({ silentOnExpired: true });
        if (!cancelled) {
          isAuthenticatedRef.current = true;
          setBackendUnavailable(false);
          setUser(me);
          if (pendingPlaybackRef.current) {
            setAuthModalMode(null);
            setAuthModalNotice(null);
            setAuthModalPrefillEmail('');
            flushPendingPlayback();
          }
        }
      } catch (err) {
        if (err instanceof BackendApiError && (err.status === 401 || err.status === 403)) {
          clearMemoryTokens();
          if (!cancelled) {
            isAuthenticatedRef.current = false;
            setUser(null);
          }
        } else if (!cancelled) {
          // Backend is down or still waking up; keep playback usable in guest mode.
          isAuthenticatedRef.current = false;
          setBackendUnavailable(true);
          setUser(null);
        }
      } finally {
        if (!cancelled) {
          setIsRestoring(false);
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [flushPendingPlayback]);

  const login = useCallback(async (payload: LoginPayload): Promise<AuthActionResult> => {
    try {
      const auth = await anibeatsBackendApi.login(payload);
      isAuthenticatedRef.current = true;
      setBackendUnavailable(false);
      setUser(auth.user);
      setAuthModalMode(null);
      setAuthModalNotice(null);
      setAuthModalPrefillEmail('');
      flushPendingPlayback();
      return { ok: true };
    } catch (err) {
      if (err instanceof BackendApiError) {
        if (err.isWakeUpError || err.status === 429) {
          return { ok: false, error: 'Server is still waking up. Please try again in a moment.' };
        }
        if (err.isNetworkError || err.status >= 500) {
          setBackendUnavailable(true);
          return {
            ok: false,
            error: 'Server is currently unreachable. You can keep listening in guest mode.',
          };
        }
        if (err.status === 400 || err.status === 401 || err.status === 403) {
          return { ok: false, error: GENERIC_LOGIN_ERROR };
        }
        return { ok: false, error: 'Unable to sign in right now. Please try again.' };
      }
      return { ok: false, error: GENERIC_LOGIN_ERROR };
    }
  }, [flushPendingPlayback]);

  const loginWithGoogle = useCallback(async (idToken: string): Promise<AuthActionResult> => {
    try {
      const auth = await anibeatsBackendApi.loginWithGoogle(idToken);
      isAuthenticatedRef.current = true;
      setBackendUnavailable(false);
      setUser(auth.user);
      setAuthModalMode(null);
      setAuthModalNotice(null);
      setAuthModalPrefillEmail('');
      flushPendingPlayback();
      return { ok: true };
    } catch (err) {
      if (err instanceof BackendApiError) {
        // Log non-secret backend error metadata for debugging; never log tokens or Client IDs.
        console.error('[ANIBEATS Auth] Google sign-in failed:', {
          status: err.status,
          error: err.error,
          message: err.message,
          fieldErrors: err.fieldErrors,
        });
        if (err.isWakeUpError || err.status === 429) {
          return { ok: false, error: 'Server is still waking up. Please try again in a moment.' };
        }
        if (err.status === 503 && /not configured/i.test(err.message)) {
          return {
            ok: false,
            error: 'Google sign-in is currently unavailable. Please use email login.',
          };
        }
        if (err.isNetworkError || err.status >= 500) {
          setBackendUnavailable(true);
          return {
            ok: false,
            error: 'Server is currently unreachable. You can keep listening in guest mode.',
          };
        }
      } else {
        console.error('[ANIBEATS Auth] Google sign-in failed unexpectedly:', {
          name: err instanceof Error ? err.name : 'UnknownError',
          message: err instanceof Error ? err.message : String(err),
        });
      }
      return {
        ok: false,
        error: 'Google sign-in failed. Please try again or use email.',
      };
    }
  }, [flushPendingPlayback]);

  const signup = useCallback(async (payload: SignupPayload): Promise<AuthActionResult> => {
    try {
      await anibeatsBackendApi.signup(payload);
    } catch (err) {
      if (err instanceof BackendApiError) {
        if (err.isWakeUpError || err.status === 429) {
          return { ok: false, error: 'Server is still waking up. Please try again in a moment.' };
        }
        if (err.isNetworkError || err.status >= 500) {
          setBackendUnavailable(true);
        }
        return {
          ok: false,
          error: err.message,
          fieldErrors: err.fieldErrors,
        };
      }
      return { ok: false, error: 'Unable to create account. Please try again.' };
    }

    // Auto-login immediately on successful signup.
    try {
      const auth = await anibeatsBackendApi.login({
        email: payload.email,
        password: payload.password,
      });
      isAuthenticatedRef.current = true;
      setBackendUnavailable(false);
      setUser(auth.user);
      setAuthModalMode(null);
      setAuthModalNotice(null);
      setAuthModalPrefillEmail('');
      flushPendingPlayback();
      return { ok: true };
    } catch {
      setAuthModalPrefillEmail(payload.email.trim());
      setAuthModalNotice('Account created. Please log in to continue.');
      setAuthModalMode('login');
      return { ok: false, error: 'Account created, but automatic login failed. Please log in.' };
    }
  }, [flushPendingPlayback]);

  const updateAvatar = useCallback(async (avatarUrl: string): Promise<AuthActionResult> => {
    try {
      const updated = await anibeatsBackendApi.updateAvatar(avatarUrl);
      setBackendUnavailable(false);
      setUser(updated);
      return { ok: true };
    } catch (err) {
      if (err instanceof BackendApiError) {
        if (err.isWakeUpError || err.status === 429) {
          return { ok: false, error: 'Server is still waking up. Please try again in a moment.' };
        }
        if (err.isNetworkError || err.status >= 500) {
          setBackendUnavailable(true);
          return { ok: false, error: 'Server is unreachable right now. Please try again later.' };
        }
        return { ok: false, error: err.message || 'Could not save profile picture.' };
      }
      return { ok: false, error: 'Could not save profile picture. Please try again.' };
    }
  }, []);

  const removeAvatar = useCallback(async (): Promise<AuthActionResult> => {
    try {
      const updated = await anibeatsBackendApi.removeAvatar();
      setBackendUnavailable(false);
      setUser(updated);
      return { ok: true };
    } catch (err) {
      if (err instanceof BackendApiError) {
        if (err.isWakeUpError || err.status === 429) {
          return { ok: false, error: 'Server is still waking up. Please try again in a moment.' };
        }
        if (err.isNetworkError || err.status >= 500) {
          setBackendUnavailable(true);
          return { ok: false, error: 'Server is unreachable right now. Please try again later.' };
        }
        return { ok: false, error: err.message || 'Could not remove profile picture.' };
      }
      return { ok: false, error: 'Could not remove profile picture. Please try again.' };
    }
  }, []);

  const logout = useCallback(async () => {
    isAuthenticatedRef.current = false;
    clearPendingPlayback();
    setUser(null);
    await anibeatsBackendApi.logout();
  }, [clearPendingPlayback]);

  const value = useMemo<AnibeatsAuthContextValue>(
    () => ({
      user,
      isAuthenticated: Boolean(user),
      isRestoring,
      isConfigured: IS_BACKEND_CONFIGURED,
      backendUnavailable,
      serverWake,
      authModalMode,
      authModalNotice,
      authModalPrefillEmail,
      pendingPlaybackTrack,
      isAuthenticatedNow,
      requestAuthenticatedPlayback,
      clearPendingPlayback,
      openLogin,
      openSignup,
      closeAuthModal,
      login,
      loginWithGoogle,
      signup,
      updateAvatar,
      removeAvatar,
      logout,
    }),
    [
      user,
      isRestoring,
      backendUnavailable,
      serverWake,
      authModalMode,
      authModalNotice,
      authModalPrefillEmail,
      pendingPlaybackTrack,
      isAuthenticatedNow,
      requestAuthenticatedPlayback,
      clearPendingPlayback,
      openLogin,
      openSignup,
      closeAuthModal,
      login,
      loginWithGoogle,
      signup,
      updateAvatar,
      removeAvatar,
      logout,
    ]
  );

  return <AnibeatsAuthContext.Provider value={value}>{children}</AnibeatsAuthContext.Provider>;
}

export function useAnibeatsAuth(): AnibeatsAuthContextValue {
  const ctx = useContext(AnibeatsAuthContext);
  if (!ctx) {
    throw new Error('useAnibeatsAuth must be used inside AnibeatsAuthProvider');
  }
  return ctx;
}
