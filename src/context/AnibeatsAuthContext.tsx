import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import type { BackendUser, LoginPayload, SignupPayload } from '../types/anibeatsBackend';
import {
  anibeatsBackendApi,
  BackendApiError,
  clearMemoryTokens,
  hasMemoryAccessToken,
  hasMemoryRefreshToken,
  IS_BACKEND_CONFIGURED,
  refreshSessionSingleFlight,
  setAuthLifecycleListeners,
} from '../services/anibeatsBackendApi';

export type AuthModalMode = 'login' | 'signup' | null;

export interface AuthActionResult {
  ok: boolean;
  error?: string;
  fieldErrors?: Record<string, string>;
}

interface AnibeatsAuthContextValue {
  user: BackendUser | null;
  isAuthenticated: boolean;
  isRestoring: boolean;
  isConfigured: boolean;
  authModalMode: AuthModalMode;
  authModalNotice: string | null;
  authModalPrefillEmail: string;
  openLogin: (notice?: string, prefillEmail?: string) => void;
  openSignup: (notice?: string) => void;
  closeAuthModal: () => void;
  login: (payload: LoginPayload) => Promise<AuthActionResult>;
  signup: (payload: SignupPayload) => Promise<AuthActionResult>;
  logout: () => Promise<void>;
}

const GENERIC_LOGIN_ERROR = 'Invalid email or password.';

const AnibeatsAuthContext = createContext<AnibeatsAuthContextValue | null>(null);

export function AnibeatsAuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<BackendUser | null>(null);
  const [isRestoring, setIsRestoring] = useState<boolean>(
    () => IS_BACKEND_CONFIGURED && (hasMemoryAccessToken() || hasMemoryRefreshToken())
  );
  const [authModalMode, setAuthModalMode] = useState<AuthModalMode>(null);
  const [authModalNotice, setAuthModalNotice] = useState<string | null>(null);
  const [authModalPrefillEmail, setAuthModalPrefillEmail] = useState('');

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
    setAuthModalMode(null);
    setAuthModalNotice(null);
  }, []);

  useEffect(() => {
    setAuthLifecycleListeners({
      onTokenRefreshed: (auth) => {
        setUser(auth.user);
      },
      onSessionExpired: () => {
        setUser(null);
        setAuthModalNotice('Your session expired. Please log in again.');
        setAuthModalMode('login');
      },
    });
    return () => {
      setAuthLifecycleListeners({ onTokenRefreshed: null, onSessionExpired: null });
    };
  }, []);

  // Restore session via GET /api/auth/me on mount when an in-memory token exists.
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
          const refreshed = await refreshSessionSingleFlight();
          if (!refreshed) {
            clearMemoryTokens();
            if (!cancelled) setUser(null);
            return;
          }
        }
        const me = await anibeatsBackendApi.getMe();
        if (!cancelled) {
          setUser(me);
        }
      } catch {
        clearMemoryTokens();
        if (!cancelled) {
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
  }, []);

  const login = useCallback(async (payload: LoginPayload): Promise<AuthActionResult> => {
    try {
      const auth = await anibeatsBackendApi.login(payload);
      setUser(auth.user);
      setAuthModalMode(null);
      setAuthModalNotice(null);
      setAuthModalPrefillEmail('');
      return { ok: true };
    } catch (err) {
      if (err instanceof BackendApiError) {
        if (err.isNetworkError) {
          return { ok: false, error: err.message };
        }
        if (err.status === 400 || err.status === 401 || err.status === 403) {
          return { ok: false, error: GENERIC_LOGIN_ERROR };
        }
        return { ok: false, error: 'Unable to sign in right now. Please try again.' };
      }
      return { ok: false, error: GENERIC_LOGIN_ERROR };
    }
  }, []);

  const signup = useCallback(async (payload: SignupPayload): Promise<AuthActionResult> => {
    try {
      await anibeatsBackendApi.signup(payload);
    } catch (err) {
      if (err instanceof BackendApiError) {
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
      setUser(auth.user);
      setAuthModalMode(null);
      setAuthModalNotice(null);
      setAuthModalPrefillEmail('');
      return { ok: true };
    } catch {
      setAuthModalPrefillEmail(payload.email.trim());
      setAuthModalNotice('Account created. Please log in to continue.');
      setAuthModalMode('login');
      return { ok: false, error: 'Account created, but automatic login failed. Please log in.' };
    }
  }, []);

  const logout = useCallback(async () => {
    setUser(null);
    await anibeatsBackendApi.logout();
  }, []);

  const value = useMemo<AnibeatsAuthContextValue>(
    () => ({
      user,
      isAuthenticated: Boolean(user),
      isRestoring,
      isConfigured: IS_BACKEND_CONFIGURED,
      authModalMode,
      authModalNotice,
      authModalPrefillEmail,
      openLogin,
      openSignup,
      closeAuthModal,
      login,
      signup,
      logout,
    }),
    [
      user,
      isRestoring,
      authModalMode,
      authModalNotice,
      authModalPrefillEmail,
      openLogin,
      openSignup,
      closeAuthModal,
      login,
      signup,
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
