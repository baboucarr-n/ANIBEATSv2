import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { Eye, EyeOff, Loader2, Lock, Mail, Sparkles, User, X } from 'lucide-react';
import { useAnibeatsAuth } from '../../context/AnibeatsAuthContext';
import { GoogleSignInButton } from './GoogleSignInButton';

const USERNAME_PATTERN = /^[a-zA-Z0-9_.-]+$/;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function utf8ByteLength(value: string): number {
  return new TextEncoder().encode(value).length;
}

function generateUsernameFromEmail(email: string): string {
  const localPart = email.split('@')[0] || 'listener';
  const cleaned = localPart
    .toLowerCase()
    .replace(/[^a-z0-9_.-]/g, '_')
    .replace(/_+/g, '_')
    .replace(/^[._-]+|[._-]+$/g, '')
    .slice(0, 27);
  const prefix = cleaned.length > 0 ? cleaned : 'listener';
  let suffixNum = 1000;
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    const buf = new Uint32Array(1);
    crypto.getRandomValues(buf);
    suffixNum = 1000 + (buf[0] % 9000);
  }
  return `${prefix}_${suffixNum}`;
}

export function AnibeatsAuthModal() {
  const {
    authModalMode,
    authModalNotice,
    authModalPrefillEmail,
    isConfigured,
    serverWake,
    openLogin,
    openSignup,
    closeAuthModal,
    login,
    loginWithGoogle,
    signup,
  } = useAnibeatsAuth();

  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [googleSubmitting, setGoogleSubmitting] = useState(false);
  const submittingRef = useRef(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  useEffect(() => {
    if (!authModalMode) {
      setPassword('');
      setConfirmPassword('');
      setShowPassword(false);
      setShowConfirmPassword(false);
      setFormError(null);
      setFieldErrors({});
      setSubmitting(false);
      setGoogleSubmitting(false);
      submittingRef.current = false;
      return;
    }
    setPassword('');
    setConfirmPassword('');
    setFormError(null);
    setFieldErrors({});
    if (authModalPrefillEmail) {
      setEmail(authModalPrefillEmail);
    }
  }, [authModalMode, authModalPrefillEmail]);

  useEffect(() => {
    if (!authModalMode) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && (!submitting || serverWake.active)) {
        closeAuthModal();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [authModalMode, submitting, serverWake.active, closeAuthModal]);

  const handleGoogleCredential = useCallback(
    async (idToken: string) => {
      if (submittingRef.current) return;
      submittingRef.current = true;
      setFormError(null);
      setFieldErrors({});
      setSubmitting(true);
      setGoogleSubmitting(true);
      try {
        const result = await loginWithGoogle(idToken);
        if (!result.ok) {
          setFormError(
            result.error ||
              'Google sign-in failed. Please try again or use email.'
          );
        }
      } finally {
        submittingRef.current = false;
        setGoogleSubmitting(false);
        setSubmitting(false);
      }
    },
    [loginWithGoogle]
  );

  const handleGoogleError = useCallback((message: string) => {
    setFormError(message);
  }, []);

  const handleGoogleInteractionStart = useCallback(() => {
    setFormError((prev) => (prev && /google/i.test(prev) ? null : prev));
  }, []);

  if (!authModalMode) {
    return null;
  }

  const isSignup = authModalMode === 'signup';

  const clearFieldError = (field: string) => {
    if (!fieldErrors[field]) return;
    setFieldErrors((prev) => {
      const next = { ...prev };
      delete next[field];
      return next;
    });
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (submitting || submittingRef.current) return;

    setFormError(null);
    const trimmedEmail = email.trim();
    const trimmedUsername = username.trim();

    if (isSignup) {
      const nextErrors: Record<string, string> = {};
      if (!trimmedEmail || trimmedEmail.length > 254 || !EMAIL_PATTERN.test(trimmedEmail)) {
        nextErrors.email = 'Enter a valid email address.';
      }

      if (password.length < 8) {
        nextErrors.password = 'Password must be at least 8 characters.';
      } else if (utf8ByteLength(password) > 72) {
        nextErrors.password = 'Password must be at most 72 bytes.';
      }

      if (confirmPassword !== password) {
        nextErrors.confirmPassword = 'Passwords do not match.';
      }

      if (trimmedUsername.length > 0) {
        if (trimmedUsername.length < 3 || trimmedUsername.length > 32) {
          nextErrors.username = 'Username must be 3 to 32 characters.';
        } else if (!USERNAME_PATTERN.test(trimmedUsername)) {
          nextErrors.username = 'Use only letters, numbers, dots, hyphens, or underscores.';
        }
      }

      if (Object.keys(nextErrors).length > 0) {
        setFieldErrors(nextErrors);
        return;
      }

      const resolvedUsername =
        trimmedUsername.length > 0 ? trimmedUsername : generateUsernameFromEmail(trimmedEmail);

      setFieldErrors({});
      setSubmitting(true);
      try {
        const result = await signup({
          username: resolvedUsername,
          email: trimmedEmail,
          password,
        });
        if (!result.ok) {
          if (result.fieldErrors && Object.keys(result.fieldErrors).length > 0) {
            setFieldErrors(result.fieldErrors);
          }
          setFormError(result.error || 'Could not create your account. Please try again.');
        }
      } finally {
        setSubmitting(false);
      }
      return;
    }

    // Login flow: keep error messaging generic so details never leak.
    if (!trimmedEmail || !password) {
      setFormError('Please enter your email and password.');
      return;
    }

    setFieldErrors({});
    setSubmitting(true);
    try {
      const result = await login({ email: trimmedEmail, password });
      if (!result.ok) {
        setFormError(result.error || 'Invalid email or password.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[90] flex items-center justify-center bg-black/75 backdrop-blur-sm p-2.5 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="anibeats-auth-modal-title"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && (!submitting || serverWake.active)) {
          closeAuthModal();
        }
      }}
    >
      <div className="w-full max-w-md max-h-[92dvh] flex flex-col rounded-2xl border border-white/12 bg-[#0A0B0F] text-[#F4F2EE] shadow-[0_28px_80px_rgba(0,0,0,0.85)] overflow-hidden">
        {/* Header */}
        <div className="flex items-start justify-between gap-3 bg-[#070709] border-b border-white/10 px-4 sm:px-5 py-2.5 sm:py-3 shrink-0">
          <div>
            <p className="inline-flex items-center gap-1.5 font-data text-[10px] font-bold uppercase tracking-[0.18em] text-[#EA843D]">
              <Sparkles className="w-3 h-3" />
              ANIBEATS Account
            </p>
            <h2 id="anibeats-auth-modal-title" className="mt-0.5 text-base sm:text-lg font-bold tracking-tight text-white">
              {isSignup ? 'Create your account' : 'Log in to ANIBEATS'}
            </h2>
            <p className="text-[11px] text-zinc-400">
              {isSignup
                ? 'Save liked tracks, build playlists, and drop live POPs.'
                : 'Access your liked songs, playlists, and live POPs.'}
            </p>
          </div>
          <button
            type="button"
            onClick={closeAuthModal}
            disabled={submitting && !serverWake.active}
            aria-label="Close authentication modal"
            className="w-7 h-7 rounded-lg inline-flex items-center justify-center text-zinc-400 hover:text-white hover:bg-white/[0.06] cursor-pointer disabled:opacity-40 transition-colors shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="px-4 sm:px-5 py-2.5 sm:py-3 space-y-2.5 overflow-y-auto min-h-0 flex-1">
          {/* Mode toggle */}
          <div
            className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-[#050507] border border-white/10"
            role="tablist"
            aria-label="Authentication mode"
          >
            <button
              type="button"
              role="tab"
              aria-selected={!isSignup}
              disabled={submitting}
              onClick={() => openLogin(authModalNotice ?? undefined)}
              className={`py-1.5 rounded-lg text-xs font-semibold cursor-pointer transition-colors ${
                !isSignup
                  ? 'bg-[#EA843D] text-[#08080A] font-bold'
                  : 'text-zinc-400 hover:text-white'
              }`}
            >
              Login
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={isSignup}
              disabled={submitting}
              onClick={() => openSignup(authModalNotice ?? undefined)}
              className={`py-1.5 rounded-lg text-xs font-semibold cursor-pointer transition-colors ${
                isSignup
                  ? 'bg-[#EA843D] text-[#08080A] font-bold'
                  : 'text-zinc-400 hover:text-white'
              }`}
            >
              Sign Up
            </button>
          </div>

          {!isConfigured && (
            <div className="rounded-xl border border-[#F5B041]/35 bg-[#F5B041]/10 px-3.5 py-2.5 text-xs text-[#F5B041]">
              Backend API is not connected yet. Set <span className="font-data font-semibold">VITE_API_URL</span> to enable login, liked songs, playlists, and POPs.
            </div>
          )}

          {authModalNotice && (
            <div className="rounded-xl border border-[#EA843D]/35 bg-[#EA843D]/10 px-3.5 py-2.5 text-xs text-[#F4F2EE]">
              {authModalNotice}
            </div>
          )}

          {submitting && serverWake.active && (
            <div
              role="status"
              className="flex items-center gap-2 rounded-xl border border-[#F5B041]/40 bg-[#F5B041]/10 px-3.5 py-2.5 text-xs text-[#F5B041]"
            >
              <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
              <span className="font-medium">
                Waking up server... retrying ({serverWake.secondsRemaining}s)
              </span>
            </div>
          )}

          {googleSubmitting && !serverWake.active && (
            <div
              role="status"
              className="flex items-center gap-2 rounded-xl border border-[#EA843D]/35 bg-[#EA843D]/10 px-3.5 py-2.5 text-xs text-[#F4F2EE]"
            >
              <Loader2 className="w-3.5 h-3.5 text-[#EA843D] animate-spin shrink-0" />
              <span className="font-medium">Signing in with Google...</span>
            </div>
          )}

          {formError && (
            <div
              role="alert"
              className="rounded-xl border border-red-500/40 bg-red-500/10 px-3 py-2 text-xs text-red-200"
            >
              {formError}
            </div>
          )}

          <div>
            <GoogleSignInButton
              disabled={submitting}
              onCredential={handleGoogleCredential}
              onError={handleGoogleError}
              onInteractionStart={handleGoogleInteractionStart}
            />

            <form onSubmit={handleSubmit} className="space-y-2" noValidate>

            <div>
              <label
                htmlFor="anibeats-auth-email"
                className="block font-data text-[10px] font-semibold uppercase tracking-[0.12em] text-zinc-300 mb-1"
              >
                Email
              </label>
              <div className="relative">
                <Mail className="w-3.5 h-3.5 text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="anibeats-auth-email"
                  type="email"
                  name="email"
                  autoComplete="email"
                  value={email}
                  maxLength={254}
                  disabled={submitting}
                  onChange={(e) => {
                    setEmail(e.target.value);
                    clearFieldError('email');
                  }}
                  placeholder="you@example.com"
                  aria-invalid={Boolean(fieldErrors.email)}
                  className={`w-full rounded-xl bg-[#0D0E14] border pl-8.5 pr-3 py-1.5 text-sm text-white placeholder:text-zinc-500 focus:outline-none transition-colors ${
                    fieldErrors.email
                      ? 'border-red-500/60 focus:border-red-400'
                      : 'border-white/12 focus:border-[#EA843D]'
                  }`}
                />
              </div>
              {fieldErrors.email && (
                <p className="mt-0.5 text-[11px] text-red-300">{fieldErrors.email}</p>
              )}
            </div>

            <div>
              <label
                htmlFor="anibeats-auth-password"
                className="block font-data text-[10px] font-semibold uppercase tracking-[0.12em] text-zinc-300 mb-1"
              >
                Password
              </label>
              <div className="relative">
                <Lock className="w-3.5 h-3.5 text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="anibeats-auth-password"
                  type={showPassword ? 'text' : 'password'}
                  name="password"
                  autoComplete={isSignup ? 'new-password' : 'current-password'}
                  value={password}
                  disabled={submitting}
                  onChange={(e) => {
                    setPassword(e.target.value);
                    clearFieldError('password');
                  }}
                  placeholder={isSignup ? 'At least 8 characters' : 'Enter your password'}
                  aria-invalid={Boolean(fieldErrors.password)}
                  className={`w-full rounded-xl bg-[#0D0E14] border pl-8.5 pr-9 py-1.5 text-sm text-white placeholder:text-zinc-500 focus:outline-none transition-colors ${
                    fieldErrors.password
                      ? 'border-red-500/60 focus:border-red-400'
                      : 'border-white/12 focus:border-[#EA843D]'
                  }`}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  className="absolute right-2 top-1/2 -translate-y-1/2 w-7 h-7 rounded-md inline-flex items-center justify-center text-zinc-400 hover:text-white cursor-pointer transition-colors"
                >
                  {showPassword ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                </button>
              </div>
              {fieldErrors.password && (
                <p className="mt-0.5 text-[11px] text-red-300">{fieldErrors.password}</p>
              )}
            </div>

            {isSignup && (
              <div>
                <label
                  htmlFor="anibeats-auth-confirm-password"
                  className="block font-data text-[10px] font-semibold uppercase tracking-[0.12em] text-zinc-300 mb-1"
                >
                  Confirm Password
                </label>
                <div className="relative">
                  <Lock className="w-3.5 h-3.5 text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="anibeats-auth-confirm-password"
                    type={showConfirmPassword ? 'text' : 'password'}
                    name="confirmPassword"
                    autoComplete="new-password"
                    value={confirmPassword}
                    disabled={submitting}
                    onChange={(e) => {
                      setConfirmPassword(e.target.value);
                      clearFieldError('confirmPassword');
                    }}
                    placeholder="Re-enter your password"
                    aria-invalid={Boolean(fieldErrors.confirmPassword)}
                    className={`w-full rounded-xl bg-[#0D0E14] border pl-8.5 pr-9 py-1.5 text-sm text-white placeholder:text-zinc-500 focus:outline-none transition-colors ${
                      fieldErrors.confirmPassword
                        ? 'border-red-500/60 focus:border-red-400'
                        : 'border-white/12 focus:border-[#EA843D]'
                    }`}
                  />
                  <button
                    type="button"
                    onClick={() => setShowConfirmPassword((prev) => !prev)}
                    aria-label={showConfirmPassword ? 'Hide confirm password' : 'Show confirm password'}
                    className="absolute right-2 top-1/2 -translate-y-1/2 w-7 h-7 rounded-md inline-flex items-center justify-center text-zinc-400 hover:text-white cursor-pointer transition-colors"
                  >
                    {showConfirmPassword ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                  </button>
                </div>
                {fieldErrors.confirmPassword && (
                  <p className="mt-0.5 text-[11px] text-red-300">{fieldErrors.confirmPassword}</p>
                )}
              </div>
            )}

            {isSignup && (
              <div>
                <label
                  htmlFor="anibeats-auth-username"
                  className="block font-data text-[10px] font-semibold uppercase tracking-[0.12em] text-zinc-300 mb-1"
                >
                  Username <span className="text-zinc-500 normal-case font-normal">(optional)</span>
                </label>
                <div className="relative">
                  <User className="w-3.5 h-3.5 text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="anibeats-auth-username"
                    type="text"
                    name="username"
                    autoComplete="username"
                    value={username}
                    maxLength={32}
                    disabled={submitting}
                    onChange={(e) => {
                      setUsername(e.target.value);
                      clearFieldError('username');
                    }}
                    placeholder="kai_beats (auto if blank)"
                    aria-invalid={Boolean(fieldErrors.username)}
                    className={`w-full rounded-xl bg-[#0D0E14] border pl-8.5 pr-3 py-1.5 text-sm text-white placeholder:text-zinc-500 focus:outline-none transition-colors ${
                      fieldErrors.username
                        ? 'border-red-500/60 focus:border-red-400'
                        : 'border-white/12 focus:border-[#EA843D]'
                    }`}
                  />
                </div>
                {fieldErrors.username && (
                  <p className="mt-0.5 text-[11px] text-red-300">{fieldErrors.username}</p>
                )}
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full mt-1 inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#EA843D] to-[#FF6B1A] hover:brightness-110 text-[#08080A] font-bold text-sm py-2 px-4 cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed transition-all"
            >
              {submitting && !googleSubmitting && <Loader2 className="w-4 h-4 animate-spin" />}
              <span>
                {submitting && !googleSubmitting
                  ? serverWake.active
                    ? 'Waking up server...'
                    : isSignup
                      ? 'Creating account...'
                      : 'Logging in...'
                  : isSignup
                    ? 'Create Account'
                    : 'Login'}
              </span>
            </button>
            </form>
          </div>

          <p className="text-center text-[10px] text-zinc-500 leading-tight">
            Your session stays saved in this browser after refreshing.
          </p>
        </div>
      </div>
    </div>
  );
}
