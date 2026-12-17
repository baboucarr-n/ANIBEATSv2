import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
  type ReactNode,
} from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { ArrowRight, Check, Eye, EyeOff, X } from 'lucide-react';
import { useAnibeatsAuth } from '../../context/AnibeatsAuthContext';
import { BACKEND_API_URL } from '../../services/anibeatsBackendApi';
import { cancelGoogleOneTap, GoogleSignInButton } from './GoogleSignInButton';
import { AfricanGradedRule, OrbitalIdentityMark } from './OrbitalIdentityMark';

const USERNAME_PATTERN = /^[a-zA-Z0-9_.-]+$/;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const HEALTH_PROBE_TIMEOUT_MS = 7000;

type ActiveAuthMode = 'login' | 'signup';
type ServerHealthState = 'checking' | 'online' | 'waking' | 'offline';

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

function getPasswordStrength(value: string): 0 | 1 | 2 | 3 | 4 {
  if (value.length === 0) return 0;
  if (value.length < 6) return 1;
  let score = 1;
  if (value.length >= 8) score += 1;
  if ((/[a-z]/.test(value) && /[A-Z]/.test(value)) || /\d/.test(value)) score += 1;
  if (/[^a-zA-Z0-9]/.test(value) || value.length >= 14) score += 1;
  return Math.min(4, score) as 0 | 1 | 2 | 3 | 4;
}

function getClientRegionLabel(): string {
  try {
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
    if (!tz) return 'UTC';
    const formatted = tz.replace(/_/g, ' ').split('/').slice(0, 2).join(' · ').toUpperCase();
    return formatted || 'UTC';
  } catch {
    return 'UTC';
  }
}

function getSessionSecurityLabel(): string {
  if (typeof window === 'undefined') return 'JWT';
  return window.location.protocol === 'https:' ? 'SECURE · TLS' : 'LOCAL · JWT';
}

interface EngineeredFieldProps {
  id: string;
  label: string;
  optionalTag?: string;
  type: 'email' | 'password' | 'text';
  name: string;
  autoComplete: string;
  value: string;
  maxLength?: number;
  disabled?: boolean;
  error?: string;
  isValid?: boolean;
  onChange: (value: string) => void;
  trailingAction?: ReactNode;
}

function EngineeredField({
  id,
  label,
  optionalTag,
  type,
  name,
  autoComplete,
  value,
  maxLength,
  disabled = false,
  error,
  isValid = false,
  onChange,
  trailingAction,
}: EngineeredFieldProps) {
  const [focused, setFocused] = useState(false);
  const isFloated = focused || value.length > 0;
  const hasTrailing = Boolean(trailingAction);

  return (
    <div className="min-w-0">
      <div className="relative">
        <input
          id={id}
          type={type}
          name={name}
          autoComplete={autoComplete}
          value={value}
          maxLength={maxLength}
          disabled={disabled}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          onChange={(e) => onChange(e.target.value)}
          aria-invalid={Boolean(error)}
          aria-describedby={error ? `${id}-error` : undefined}
          className={`anibeats-auth-input w-full bg-transparent pt-3.5 pb-1.5 text-[13.5px] leading-snug text-[#F4F2EE] caret-[#3EB46D] focus:outline-none disabled:opacity-50 ${
            hasTrailing ? 'pr-12' : 'pr-6'
          }`}
        />
        <label
          htmlFor={id}
          className={`anibeats-auth-label pointer-events-none absolute left-0 top-[14px] origin-left text-[13px] leading-none transition-[transform,color,letter-spacing] duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] ${
            isFloated
              ? '-translate-y-[13px] scale-[0.74] tracking-[0.06em] uppercase font-medium'
              : 'translate-y-0 scale-100 tracking-normal font-normal'
          } ${
            error
              ? 'text-red-400'
              : focused
                ? 'text-[#3EB46D]'
                : 'text-zinc-400'
          }`}
        >
          {label}
          {optionalTag && (
            <span className="ml-1 text-zinc-500 normal-case tracking-normal font-normal">
              {optionalTag}
            </span>
          )}
        </label>

        {/* Right-side valid checkmark & optional visibility toggle */}
        <div className="absolute right-0 bottom-1.5 flex items-center gap-0.5">
          <span
            aria-hidden="true"
            className={`inline-flex items-center justify-center w-5 h-5 text-[#3EB46D] transition-[opacity,transform] duration-150 ${
              isValid && !error ? 'opacity-100 scale-100' : 'opacity-0 scale-75 pointer-events-none'
            }`}
          >
            <Check className="w-3.5 h-3.5" strokeWidth={2.4} />
          </span>
          {trailingAction}
        </div>

        {/* Base thin hairline + animated focus draw underline */}
        <span
          aria-hidden="true"
          className="pointer-events-none absolute bottom-0 inset-x-0 h-px bg-white/[0.14]"
        />
        <span
          aria-hidden="true"
          className={`pointer-events-none absolute bottom-0 inset-x-0 h-[1.5px] origin-left transition-transform duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] ${
            error
              ? 'bg-red-400 scale-x-100'
              : focused
                ? 'bg-[#2E9E5B] scale-x-100'
                : isValid
                  ? 'bg-[#2E9E5B]/50 scale-x-100'
                  : 'bg-[#2E9E5B] scale-x-0'
          }`}
        />
      </div>
      {error && (
        <p id={`${id}-error`} className="mt-0.5 text-[10.5px] leading-tight text-red-300">
          {error}
        </p>
      )}
    </div>
  );
}

interface StepHeadingProps {
  index: string;
  label: string;
  className?: string;
}

function StepHeading({ index, label, className = '' }: StepHeadingProps) {
  return (
    <div className={`flex items-center gap-2 ${className}`}>
      <span className="font-data text-[10px] font-semibold tracking-[0.14em] text-[#3EB46D]">
        {index}
      </span>
      <span className="font-data text-[10px] font-medium uppercase tracking-[0.18em] text-zinc-400">
        {label}
      </span>
      <span className="h-px flex-1 bg-white/[0.08]" aria-hidden="true" />
    </div>
  );
}

function PasswordStrengthMeter({ strength }: { strength: 0 | 1 | 2 | 3 | 4 }) {
  const activeColor =
    strength <= 1
      ? 'bg-red-500/90'
      : strength === 2
        ? 'bg-amber-500/90'
        : strength === 3
          ? 'bg-[#2E9E5B]'
          : 'bg-[#3EB46D]';

  return (
    <div
      role="meter"
      aria-label="Password strength"
      aria-valuemin={0}
      aria-valuemax={4}
      aria-valuenow={strength}
      className="grid grid-cols-4 gap-1.5 mt-1.5"
    >
      {[0, 1, 2, 3].map((segment) => {
        const filled = segment < strength;
        return (
          <span
            key={segment}
            className="h-[2.5px] w-full rounded-[1px] bg-white/[0.09] overflow-hidden"
          >
            <span
              className={`block h-full w-full origin-left transition-[transform,background-color] duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] ${
                filled ? `${activeColor} scale-x-100` : 'bg-transparent scale-x-0'
              }`}
            />
          </span>
        );
      })}
    </div>
  );
}

interface AuthModalDialogProps {
  mode: ActiveAuthMode;
  isOpen: boolean;
}

function AuthModalDialog({ mode, isOpen }: AuthModalDialogProps) {
  const {
    isAuthenticated,
    isRestoring,
    authModalNotice,
    authModalPrefillEmail,
    pendingPlaybackTrack,
    isConfigured,
    backendUnavailable,
    serverWake,
    openLogin,
    openSignup,
    closeAuthModal,
    login,
    loginWithGoogle,
    signup,
  } = useAnibeatsAuth();

  const [username, setUsername] = useState('');
  const [email, setEmail] = useState(() => authModalPrefillEmail || '');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [googleSubmitting, setGoogleSubmitting] = useState(false);
  const [healthState, setHealthState] = useState<ServerHealthState>(() =>
    isConfigured ? 'checking' : 'offline'
  );
  const submittingRef = useRef(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  const regionLabel = useMemo(() => getClientRegionLabel(), []);
  const sessionLabel = useMemo(() => getSessionSecurityLabel(), []);
  const isSignup = mode === 'signup';
  const passwordStrength = useMemo(
    () => (isSignup ? getPasswordStrength(password) : 0),
    [isSignup, password]
  );

  const handleClose = useCallback(() => {
    setFormError(null);
    setFieldErrors({});
    cancelGoogleOneTap();
    closeAuthModal();
  }, [closeAuthModal]);

  const handleSelectMode = useCallback(
    (nextMode: ActiveAuthMode) => {
      setFormError(null);
      setFieldErrors({});
      if (nextMode === 'login') {
        openLogin(authModalNotice ?? undefined);
      } else {
        openSignup(authModalNotice ?? undefined);
      }
    },
    [authModalNotice, openLogin, openSignup]
  );

  useEffect(() => {
    setPassword('');
    setConfirmPassword('');
    setFormError(null);
    setFieldErrors({});
    if (authModalPrefillEmail) {
      setEmail(authModalPrefillEmail);
    }
    return () => {
      setFormError(null);
      setFieldErrors({});
    };
  }, [mode, isOpen, authModalPrefillEmail]);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && (!submitting || serverWake.active)) {
        handleClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [submitting, serverWake.active, handleClose]);

  // Real lightweight /api/health check so the left-panel SERVER readout reflects actual backend state.
  useEffect(() => {
    if (!isConfigured || !BACKEND_API_URL) {
      setHealthState('offline');
      return;
    }

    let unmounted = false;
    const controller = new AbortController();
    const timeoutId = window.setTimeout(() => controller.abort(), HEALTH_PROBE_TIMEOUT_MS);
    setHealthState('checking');

    fetch(`${BACKEND_API_URL}/api/health`, {
      method: 'GET',
      credentials: 'omit',
      cache: 'no-store',
      signal: controller.signal,
    })
      .then((res) => {
        if (unmounted) return;
        if (res.ok) {
          setHealthState('online');
        } else if (res.status === 429 || res.status === 503) {
          setHealthState('waking');
        } else {
          setHealthState('offline');
        }
      })
      .catch(() => {
        if (unmounted) return;
        setHealthState('offline');
      })
      .finally(() => {
        window.clearTimeout(timeoutId);
      });

    return () => {
      unmounted = true;
      window.clearTimeout(timeoutId);
      controller.abort();
    };
  }, [isConfigured]);

  const resolvedServerStatus = useMemo(() => {
    if (!isConfigured) {
      return { glyph: '—', label: 'UNCONFIGURED', tone: 'text-amber-400' };
    }
    if (serverWake.active || healthState === 'waking') {
      return { glyph: '▲', label: 'WAKING', tone: 'text-amber-400' };
    }
    if (healthState === 'online') {
      return { glyph: '●', label: 'ONLINE', tone: 'text-[#3EB46D]' };
    }
    if (healthState === 'offline' || backendUnavailable) {
      return { glyph: '✕', label: 'OFFLINE', tone: 'text-red-400' };
    }
    return { glyph: '○', label: 'CHECKING', tone: 'text-zinc-400' };
  }, [isConfigured, serverWake.active, healthState, backendUnavailable]);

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
            result.error || 'Google sign-in failed. Please try again or use email.'
          );
        } else {
          cancelGoogleOneTap();
        }
      } finally {
        submittingRef.current = false;
        setGoogleSubmitting(false);
        setSubmitting(false);
      }
    },
    [loginWithGoogle]
  );

  const handleGoogleInteractionStart = useCallback(() => {
    setFormError(null);
  }, []);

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
        } else {
          cancelGoogleOneTap();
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
      } else {
        cancelGoogleOneTap();
      }
    } finally {
      setSubmitting(false);
    }
  };

  const trimmedEmail = email.trim();
  const trimmedUsername = username.trim();
  const emailValid =
    trimmedEmail.length > 0 && trimmedEmail.length <= 254 && EMAIL_PATTERN.test(trimmedEmail);
  const usernameValid =
    trimmedUsername.length >= 3 &&
    trimmedUsername.length <= 32 &&
    USERNAME_PATTERN.test(trimmedUsername);
  const passwordValid =
    isSignup && password.length >= 8 && utf8ByteLength(password) <= 72;
  const confirmPasswordValid =
    isSignup && confirmPassword.length > 0 && confirmPassword === password;

  const isPrimaryLoading = submitting && !googleSubmitting;
  const canClose = !submitting || serverWake.active;

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.14, ease: [0.16, 1, 0.3, 1] }}
      className="fixed inset-0 z-[90] flex items-center justify-center bg-black/75 backdrop-blur-[6px] p-2 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="anibeats-auth-modal-title"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && canClose) {
          handleClose();
        }
      }}
    >
      <motion.div
        initial={{ opacity: 0, y: 8, scale: 0.986 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, y: 6, scale: 0.988 }}
        transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
        className="w-full max-w-[420px] md:max-w-[754px] max-h-[96dvh] flex flex-col rounded-[12px] border border-white/[0.12] bg-[#090A0D] text-[#F4F2EE] shadow-[0_32px_90px_rgba(0,0,0,0.88)] overflow-hidden"
      >
        {/* Top African graded green architectural weave rule */}
        <AfricanGradedRule variant="band" />

        {/* Mobile compact identity header */}
        <div className="flex md:hidden items-center justify-between gap-2 px-4 py-2 bg-[#060709] border-b border-white/[0.08] shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <OrbitalIdentityMark compact />
            <div className="flex items-baseline gap-2 min-w-0">
              <span className="text-[12px] font-bold tracking-[0.2em] text-[#F4F2EE]">
                ANIBEATS
              </span>
              <span className={`font-data text-[9px] tracking-[0.12em] uppercase ${resolvedServerStatus.tone}`}>
                {resolvedServerStatus.glyph} {resolvedServerStatus.label}
              </span>
            </div>
          </div>
          <button
            type="button"
            onClick={handleClose}
            disabled={!canClose}
            aria-label="Close authentication modal"
            className="w-7 h-7 rounded-[6px] border border-white/[0.1] inline-flex items-center justify-center text-zinc-400 hover:text-[#F4F2EE] hover:border-white/25 hover:bg-white/[0.04] cursor-pointer disabled:opacity-40 transition-colors focus-visible:outline-2 focus-visible:outline-[#3EB46D] focus-visible:outline-offset-2 shrink-0"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Main split frame */}
        <div className="grid grid-cols-1 md:grid-cols-[296px_1fr] min-h-0 flex-1 overflow-y-auto md:overflow-hidden">
          {/* Desktop Left Panel: Orbital identity instrument & live readouts */}
          <aside className="hidden md:flex md:flex-col md:justify-between p-6 bg-[#060709] border-r border-white/[0.08] bg-[linear-gradient(to_right,rgba(255,255,255,0.022)_1px,transparent_1px),linear-gradient(to_bottom,rgba(255,255,255,0.022)_1px,transparent_1px)] bg-[size:28px_28px]">
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="text-[13px] font-bold tracking-[0.22em] text-[#F4F2EE] leading-none">
                  ANIBEATS
                </p>
                <p className="mt-1 font-data text-[9.5px] uppercase tracking-[0.16em] text-zinc-500">
                  Identity System
                </p>
              </div>
              <span className="font-data text-[9.5px] tracking-[0.1em] text-zinc-500 tabular-nums">
                00°N 20°E
              </span>
            </div>

            <div className="flex flex-col items-center text-center my-3">
              <OrbitalIdentityMark />
              <p className="mt-4 font-data text-[10px] uppercase tracking-[0.18em] text-zinc-400">
                ANIBEATS ID
              </p>
              <p className="mt-1 max-w-[210px] text-[11.5px] leading-relaxed text-zinc-400">
                One account for liked tracks, playlists, and live POPs.
              </p>
            </div>

            <div className="space-y-2.5">
              <AfricanGradedRule variant="hairline" />
              <dl className="divide-y divide-white/[0.07] font-data text-[10px] uppercase tracking-[0.12em] tabular-nums">
                <div className="flex items-center justify-between gap-2 py-1.5">
                  <dt className="text-zinc-500">Server</dt>
                  <dd className={`font-medium ${resolvedServerStatus.tone}`}>
                    {resolvedServerStatus.glyph} {resolvedServerStatus.label}
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-2 py-1.5">
                  <dt className="text-zinc-500 shrink-0">Region</dt>
                  <dd className="text-zinc-300 truncate text-right" title={regionLabel}>
                    {regionLabel}
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-2 py-1.5">
                  <dt className="text-zinc-500 shrink-0">Session</dt>
                  <dd className="text-zinc-300 text-right">{sessionLabel}</dd>
                </div>
              </dl>
            </div>
          </aside>

          {/* Right Panel: Engineered auth form */}
          <div className="flex flex-col justify-center px-4 py-3 sm:px-6 sm:py-4 md:px-7 md:py-5 bg-[#090A0D] min-w-0 md:overflow-y-auto">
            {/* Heading + desktop close button */}
            <div className="flex items-start justify-between gap-3 mb-2.5 sm:mb-3">
              <div className="min-w-0">
                <h2
                  id="anibeats-auth-modal-title"
                  className="text-[16px] sm:text-[19px] font-semibold tracking-[-0.025em] text-[#F4F2EE] leading-tight"
                >
                  {isSignup ? 'Create your account' : 'Log in to ANIBEATS'}
                </h2>
                <p className="hidden sm:block mt-0.5 text-[11.5px] text-zinc-400">
                  {isSignup
                    ? 'Save likes, organize playlists, and drop POPs.'
                    : 'Continue with your saved library and session.'}
                </p>
              </div>
              <button
                type="button"
                onClick={handleClose}
                disabled={!canClose}
                aria-label="Close authentication modal"
                className="hidden md:inline-flex w-7 h-7 rounded-[6px] border border-white/[0.1] items-center justify-center text-zinc-400 hover:text-[#F4F2EE] hover:border-white/25 hover:bg-white/[0.04] cursor-pointer disabled:opacity-40 transition-colors focus-visible:outline-2 focus-visible:outline-[#3EB46D] focus-visible:outline-offset-2 shrink-0"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>

            {/* Sliding segmented control: Login / Sign Up */}
            <div
              className="grid grid-cols-2 p-0.5 mb-3 rounded-[6px] bg-[#050608] border border-white/[0.09]"
              role="tablist"
              aria-label="Authentication mode"
            >
              <button
                type="button"
                role="tab"
                aria-selected={!isSignup}
                disabled={submitting}
                onClick={() => handleSelectMode('login')}
                className={`relative py-1.5 rounded-[4px] text-[12px] font-medium cursor-pointer transition-colors focus-visible:outline-2 focus-visible:outline-[#3EB46D] focus-visible:outline-offset-1 ${
                  !isSignup ? 'text-[#F4F2EE]' : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                {!isSignup && (
                  <motion.span
                    layoutId="anibeats-auth-tab-indicator"
                    transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
                    className="absolute inset-0 rounded-[4px] bg-[#14171D] border border-white/[0.12] overflow-hidden"
                  >
                    <span className="absolute bottom-0 inset-x-5 h-[1.5px] bg-[#2E9E5B]" />
                  </motion.span>
                )}
                <span className="relative z-10">Login</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={isSignup}
                disabled={submitting}
                onClick={() => handleSelectMode('signup')}
                className={`relative py-1.5 rounded-[4px] text-[12px] font-medium cursor-pointer transition-colors focus-visible:outline-2 focus-visible:outline-[#3EB46D] focus-visible:outline-offset-1 ${
                  isSignup ? 'text-[#F4F2EE]' : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                {isSignup && (
                  <motion.span
                    layoutId="anibeats-auth-tab-indicator"
                    transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
                    className="absolute inset-0 rounded-[4px] bg-[#14171D] border border-white/[0.12] overflow-hidden"
                  >
                    <span className="absolute bottom-0 inset-x-5 h-[1.5px] bg-[#2E9E5B]" />
                  </motion.span>
                )}
                <span className="relative z-10">Sign Up</span>
              </button>
            </div>

            {/* Inline status & validation notices */}
            {(!isConfigured ||
              pendingPlaybackTrack ||
              authModalNotice ||
              (submitting && serverWake.active) ||
              (googleSubmitting && !serverWake.active) ||
              formError) && (
              <div className="space-y-1.5 mb-2.5">
                {!isConfigured && (
                  <div className="rounded-[6px] border border-amber-500/35 bg-amber-500/[0.08] px-3 py-1.5 text-[11px] text-amber-300">
                    Backend API is not connected yet. Set{' '}
                    <span className="font-data font-semibold">VITE_API_URL</span> to enable login.
                  </div>
                )}

                {pendingPlaybackTrack && (
                  <div
                    role="status"
                    className="rounded-[6px] border border-[#2E9E5B]/35 bg-[#2E9E5B]/[0.08] px-3 py-1.5 text-[11px] text-[#E6ECE8]"
                  >
                    <p className="font-semibold text-[#F4F2EE] leading-snug">
                      Login to play this track
                    </p>
                    {(pendingPlaybackTrack.title || pendingPlaybackTrack.artist) && (
                      <p className="text-[10.5px] text-zinc-300 truncate leading-snug mt-0.5">
                        {pendingPlaybackTrack.title}
                        {pendingPlaybackTrack.title && pendingPlaybackTrack.artist ? ' — ' : ''}
                        {pendingPlaybackTrack.artist}
                      </p>
                    )}
                  </div>
                )}

                {authModalNotice && (
                  <div className="rounded-[6px] border border-[#2E9E5B]/35 bg-[#2E9E5B]/[0.08] px-3 py-1.5 text-[11px] text-[#E6ECE8]">
                    {authModalNotice}
                  </div>
                )}

                {submitting && serverWake.active && (
                  <div
                    role="status"
                    className="relative overflow-hidden rounded-[6px] border border-amber-500/35 bg-amber-500/[0.08] px-3 py-1.5 text-[11px] text-amber-300"
                  >
                    <span className="font-medium tabular-nums">
                      Waking up server... retrying ({serverWake.secondsRemaining}s)
                    </span>
                    <span className="absolute bottom-0 inset-x-0 h-[1.5px] bg-amber-500/20 overflow-hidden">
                      <span className="block h-full bg-amber-400 anibeats-loading-bar" />
                    </span>
                  </div>
                )}

                {googleSubmitting && !serverWake.active && (
                  <div
                    role="status"
                    className="relative overflow-hidden rounded-[6px] border border-[#2E9E5B]/35 bg-[#2E9E5B]/[0.08] px-3 py-1.5 text-[11px] text-[#E6ECE8]"
                  >
                    <span className="font-medium">Signing in with Google...</span>
                    <span className="absolute bottom-0 inset-x-0 h-[1.5px] bg-[#2E9E5B]/20 overflow-hidden">
                      <span className="block h-full bg-[#3EB46D] anibeats-loading-bar" />
                    </span>
                  </div>
                )}

                {formError && (
                  <div
                    role="alert"
                    className="rounded-[6px] border border-red-500/40 bg-red-500/[0.09] px-3 py-1.5 text-[11px] text-red-200"
                  >
                    {formError}
                  </div>
                )}
              </div>
            )}

            {/* Step 01: Identity */}
            <StepHeading index="01" label="Identity" className="mb-2" />

            {/* Keep GoogleSignInButton mounted across Login/Sign Up switches so One Tap is never re-triggered */}
            <GoogleSignInButton
              disabled={submitting}
              enableOneTap={Boolean(
                isOpen && !isAuthenticated && !isRestoring && isConfigured && !submitting
              )}
              onCredential={handleGoogleCredential}
              onInteractionStart={handleGoogleInteractionStart}
            />

            <form onSubmit={handleSubmit} noValidate>
              <div className="space-y-2">
                <EngineeredField
                  id="anibeats-auth-email"
                  label="Email"
                  type="email"
                  name="email"
                  autoComplete="email"
                  value={email}
                  maxLength={254}
                  disabled={submitting}
                  isValid={emailValid}
                  error={fieldErrors.email}
                  onChange={(val) => {
                    setEmail(val);
                    clearFieldError('email');
                  }}
                />

                {isSignup && (
                  <EngineeredField
                    id="anibeats-auth-username"
                    label="Username"
                    optionalTag="(optional)"
                    type="text"
                    name="username"
                    autoComplete="username"
                    value={username}
                    maxLength={32}
                    disabled={submitting}
                    isValid={usernameValid}
                    error={fieldErrors.username}
                    onChange={(val) => {
                      setUsername(val);
                      clearFieldError('username');
                    }}
                  />
                )}
              </div>

              {/* Step 02: Access */}
              <StepHeading index="02" label="Access" className="mt-3 mb-1.5" />

              <div className="space-y-2">
                <div>
                  <EngineeredField
                    id="anibeats-auth-password"
                    label="Password"
                    type={showPassword ? 'text' : 'password'}
                    name="password"
                    autoComplete={isSignup ? 'new-password' : 'current-password'}
                    value={password}
                    disabled={submitting}
                    isValid={passwordValid}
                    error={fieldErrors.password}
                    onChange={(val) => {
                      setPassword(val);
                      clearFieldError('password');
                    }}
                    trailingAction={
                      <button
                        type="button"
                        onClick={() => setShowPassword((prev) => !prev)}
                        aria-label={showPassword ? 'Hide password' : 'Show password'}
                        className="w-6 h-6 rounded-[4px] inline-flex items-center justify-center text-zinc-400 hover:text-[#F4F2EE] cursor-pointer transition-colors focus-visible:outline-2 focus-visible:outline-[#3EB46D]"
                      >
                        {showPassword ? (
                          <EyeOff className="w-3.5 h-3.5" />
                        ) : (
                          <Eye className="w-3.5 h-3.5" />
                        )}
                      </button>
                    }
                  />
                  {isSignup && <PasswordStrengthMeter strength={passwordStrength} />}
                </div>

                {isSignup && (
                  <EngineeredField
                    id="anibeats-auth-confirm-password"
                    label="Confirm password"
                    type={showConfirmPassword ? 'text' : 'password'}
                    name="confirmPassword"
                    autoComplete="new-password"
                    value={confirmPassword}
                    disabled={submitting}
                    isValid={confirmPasswordValid}
                    error={fieldErrors.confirmPassword}
                    onChange={(val) => {
                      setConfirmPassword(val);
                      clearFieldError('confirmPassword');
                    }}
                    trailingAction={
                      <button
                        type="button"
                        onClick={() => setShowConfirmPassword((prev) => !prev)}
                        aria-label={
                          showConfirmPassword ? 'Hide confirm password' : 'Show confirm password'
                        }
                        className="w-6 h-6 rounded-[4px] inline-flex items-center justify-center text-zinc-400 hover:text-[#F4F2EE] cursor-pointer transition-colors focus-visible:outline-2 focus-visible:outline-[#3EB46D]"
                      >
                        {showConfirmPassword ? (
                          <EyeOff className="w-3.5 h-3.5" />
                        ) : (
                          <Eye className="w-3.5 h-3.5" />
                        )}
                      </button>
                    }
                  />
                )}
              </div>

              {/* Primary submit button: gliding arrow on hover, progress line while loading */}
              <button
                type="submit"
                disabled={submitting}
                className="group relative mt-3.5 h-[40px] w-full overflow-hidden rounded-[6px] bg-[#F4F2EE] hover:bg-white text-[#07080A] font-semibold text-[13px] tracking-[-0.01em] px-4 inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-75 disabled:cursor-not-allowed transition-colors focus-visible:outline-2 focus-visible:outline-[#3EB46D] focus-visible:outline-offset-2"
              >
                <span>
                  {isPrimaryLoading
                    ? serverWake.active
                      ? 'Waking up server'
                      : isSignup
                        ? 'Creating account'
                        : 'Logging in'
                    : isSignup
                      ? 'Create Account'
                      : 'Login'}
                </span>
                {!isPrimaryLoading && (
                  <ArrowRight className="w-4 h-4 transition-transform duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:translate-x-1" />
                )}

                {/* Bottom progress / accent line */}
                {isPrimaryLoading ? (
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute bottom-0 inset-x-0 h-[2.5px] bg-black/15 overflow-hidden"
                  >
                    <span className="block h-full bg-[#166534] anibeats-loading-bar" />
                  </span>
                ) : (
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute bottom-0 inset-x-0 h-[2px] bg-[#2E9E5B] origin-left scale-x-0 group-hover:scale-x-100 transition-transform duration-200 ease-[cubic-bezier(0.16,1,0.3,1)]"
                  />
                )}
              </button>
            </form>

            <p className="mt-2 text-center font-data text-[9.5px] tracking-[0.06em] text-zinc-500 leading-tight">
              Session stays saved in this browser after refresh.
            </p>
          </div>
        </div>
      </motion.div>
    </motion.div>
  );
}

export function AnibeatsAuthModal() {
  const { authModalMode, isAuthenticated } = useAnibeatsAuth();

  // Immediately cancel Google One Tap whenever the modal closes or the user logs in.
  useEffect(() => {
    if (!authModalMode || isAuthenticated) {
      cancelGoogleOneTap();
    }
  }, [authModalMode, isAuthenticated]);

  return (
    <AnimatePresence>
      {authModalMode && (
        <AuthModalDialog
          key="anibeats-auth-dialog"
          mode={authModalMode}
          isOpen={Boolean(authModalMode)}
        />
      )}
    </AnimatePresence>
  );
}
