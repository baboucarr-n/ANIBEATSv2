import { useEffect, useRef, useState } from 'react';

const GSI_SCRIPT_SRC = 'https://accounts.google.com/gsi/client';
const GSI_LOAD_TIMEOUT_MS = 10_000;
const GSI_MIN_BUTTON_WIDTH = 200;
const GSI_MAX_BUTTON_WIDTH = 400;
const RESIZE_DEBOUNCE_MS = 150;
const BUTTON_CLICK_ERROR_WINDOW_MS = 1500;
const POPUP_BLOCKED_CONFIRM_DELAY_MS = 120;
const POPUP_BLOCKED_MESSAGE =
  'Google sign-in popup was blocked by your browser. Please allow popups for this site and try again.';

export type GoogleAuthErrorSource = 'one_tap' | 'button' | 'passive';

interface GoogleCredentialResponse {
  credential?: string;
  select_by?: string;
}

interface GoogleIdInitializeConfig {
  client_id: string;
  callback: (response: GoogleCredentialResponse) => void;
  context?: 'signin' | 'signup' | 'use';
  ux_mode?: 'popup' | 'redirect';
  auto_select?: boolean;
  itp_support?: boolean;
  color_scheme?: 'light' | 'dark';
  cancel_on_tap_outside?: boolean;
  use_fedcm_for_prompt?: boolean;
}

interface GoogleRenderButtonOptions {
  type?: 'standard' | 'icon';
  theme?: 'outline' | 'filled_blue' | 'filled_black';
  size?: 'large' | 'medium' | 'small';
  text?: 'signin_with' | 'signup_with' | 'continue_with' | 'signin';
  shape?: 'rectangular' | 'pill' | 'circle' | 'square';
  logo_alignment?: 'left' | 'center';
  width?: number;
  click_listener?: () => void;
}

interface GooglePromptMomentNotification {
  isDisplayMoment?: () => boolean;
  isDisplayed?: () => boolean;
  isNotDisplayed?: () => boolean;
  getNotDisplayedReason?: () => string;
  isSkippedMoment?: () => boolean;
  getSkippedReason?: () => string;
  isDismissedMoment?: () => boolean;
  getDismissedReason?: () => string;
}

interface GoogleAccountsId {
  initialize: (config: GoogleIdInitializeConfig) => void;
  renderButton: (parent: HTMLElement, options: GoogleRenderButtonOptions) => void;
  prompt?: (momentListener?: (notification: GooglePromptMomentNotification) => void) => void;
  cancel?: () => void;
}

interface WindowWithGoogle extends Window {
  google?: {
    accounts?: {
      id?: GoogleAccountsId;
    };
  };
}

function getGoogleClientId(): string {
  const raw = (import.meta.env.VITE_GOOGLE_CLIENT_ID as string | undefined) ?? '';
  return raw.trim();
}

function getGoogleAccountsId(): GoogleAccountsId | null {
  if (typeof window === 'undefined') return null;
  const g = (window as WindowWithGoogle).google;
  return g?.accounts?.id ?? null;
}

function sanitizeGsiText(raw: string): string {
  return raw
    .replace(/[0-9]+-[a-zA-Z0-9_-]+\.apps\.googleusercontent\.com/g, '[GOOGLE_CLIENT_ID]')
    .replace(/\?[^\s)'"]+/g, '')
    .trim();
}

interface CachedConfigError {
  code: string;
  friendly: string;
}

interface ReportedGsiError {
  source: GoogleAuthErrorSource;
  code: string;
  reason: string;
  friendly?: string;
}

function stripUrls(raw: string): string {
  return raw.replace(/https?:\/\/\S+/gi, ' ').trim();
}

function isOneTapOrFedCmLog(messageWithoutUrls: string): boolean {
  return /fedcm|one[\s_-]?tap|credential_picker|check credential status|user is not signed in|opted out|prompt ui status|cool down|rrm/i.test(
    messageWithoutUrls
  );
}

function matchConfigGsiError(messageWithoutUrls: string): CachedConfigError | null {
  const origin = typeof window !== 'undefined' ? window.location.origin : 'this site';
  if (/origin is not allowed/i.test(messageWithoutUrls)) {
    return {
      code: 'origin_not_allowed',
      friendly: `Google sign-in is not allowed for ${origin}. Add this origin in Google Cloud Console or sign in with email.`,
    };
  }
  if (/client id is not found|not allowed to use google sign in/i.test(messageWithoutUrls)) {
    return {
      code: 'invalid_client_id',
      friendly: 'Google sign-in is not configured properly for this site. Please use email login.',
    };
  }
  if (/only allowed with https/i.test(messageWithoutUrls)) {
    return {
      code: 'https_required',
      friendly: 'Google sign-in requires a secure HTTPS connection. Please use email login.',
    };
  }
  if (/does not support web view/i.test(messageWithoutUrls)) {
    return {
      code: 'webview_unsupported',
      friendly:
        'Google sign-in is not supported in this in-app browser. Open this site in your main browser or use email.',
    };
  }
  if (/browser is not supported/i.test(messageWithoutUrls)) {
    return {
      code: 'browser_unsupported',
      friendly:
        'Google sign-in is not supported in this browser. Please try another browser or use email.',
    };
  }
  return null;
}

// Module-level singletons so google.accounts.id.initialize() runs strictly once per page load.
// Calling initialize() repeatedly wipes Google's internal button registry and breaks clicks.
let gsiScriptPromise: Promise<GoogleAccountsId> | null = null;
let initializedClientId: string | null = null;
let activeCredentialHandler: ((idToken: string) => void) | null = null;
let activeErrorHandler: ((message: string, source: GoogleAuthErrorSource) => void) | null = null;
let cachedConfigError: CachedConfigError | null = null;

// One Tap lifecycle guards: respect dismissal cooldown and prevent duplicate prompts across tab switches.
let oneTapSuppressedThisSession = false;
let oneTapCurrentlyActive = false;
let oneTapCancelGeneration = 0;

// Explicit button-click tracking & error-reset generation so passive/One Tap logs never surface as UI errors.
let errorResetGeneration = 0;
let lastConfirmedButtonClickAt = 0;
let lastConfirmedButtonClickGeneration = -1;
let lastSlotInteractionAt = 0;
let lastSlotInteractionGeneration = -1;
let pendingPopupErrorTimer: number | null = null;

const ONE_TAP_PROMPT_DELAY_MS = 100;

function cancelPendingPopupError(): void {
  if (pendingPopupErrorTimer !== null && typeof window !== 'undefined') {
    window.clearTimeout(pendingPopupErrorTimer);
    pendingPopupErrorTimer = null;
  }
}

export function clearGoogleAuthErrorState(): void {
  errorResetGeneration += 1;
  lastConfirmedButtonClickAt = 0;
  lastConfirmedButtonClickGeneration = -1;
  lastSlotInteractionAt = 0;
  lastSlotInteractionGeneration = -1;
  cancelPendingPopupError();
}

function recordConfirmedButtonClick(): void {
  lastConfirmedButtonClickAt = Date.now();
  lastConfirmedButtonClickGeneration = errorResetGeneration;
  lastSlotInteractionAt = lastConfirmedButtonClickAt;
  lastSlotInteractionGeneration = errorResetGeneration;
}

function recordSlotInteraction(): void {
  lastSlotInteractionAt = Date.now();
  lastSlotInteractionGeneration = errorResetGeneration;
}

export function cancelGoogleOneTap(): void {
  oneTapCancelGeneration += 1;
  oneTapCurrentlyActive = false;
  const api = getGoogleAccountsId();
  if (!api || typeof api.cancel !== 'function') return;
  try {
    api.cancel();
  } catch {
    // Ignore cancellation errors when no prompt is currently open.
  }
}

let consoleListenerCount = 0;
let originalConsoleError: typeof console.error | null = null;

function reportGsiError({ source, code, reason, friendly }: ReportedGsiError) {
  const payload = {
    source,
    code,
    reason: sanitizeGsiText(reason),
    origin: typeof window !== 'undefined' ? window.location.origin : '',
  };

  if (source === 'one_tap') {
    console.debug('[ANIBEATS Auth] Google One Tap event (silent):', payload);
    return;
  }

  const logger = originalConsoleError ?? console.error.bind(console);
  logger('[ANIBEATS Auth] Google Sign-In error:', payload);

  // Only explicit user-triggered official button errors may display in the modal UI.
  if (source !== 'button' || !friendly) {
    return;
  }

  const capturedGeneration = errorResetGeneration;
  queueMicrotask(() => {
    if (capturedGeneration !== errorResetGeneration) return;
    activeErrorHandler?.(friendly, 'button');
  });
}

function schedulePopupBlockedCheck(rawMessage: string): void {
  if (typeof window === 'undefined') return;
  const capturedAt = Date.now();
  const capturedGeneration = errorResetGeneration;
  cancelPendingPopupError();

  // Delay briefly so renderButton's synchronous click_listener (and any fallback popup focus) settles first.
  pendingPopupErrorTimer = window.setTimeout(() => {
    pendingPopupErrorTimer = null;
    if (capturedGeneration !== errorResetGeneration) return;

    const confirmedByButtonClick =
      lastConfirmedButtonClickGeneration === capturedGeneration &&
      lastConfirmedButtonClickAt > 0 &&
      Math.abs(lastConfirmedButtonClickAt - capturedAt) <= BUTTON_CLICK_ERROR_WINDOW_MS;

    if (!confirmedByButtonClick) {
      reportGsiError({
        source: oneTapCurrentlyActive ? 'one_tap' : 'passive',
        code: 'popup_blocked_without_button_click',
        reason: rawMessage,
      });
      return;
    }

    // If a fallback popup window actually opened and received focus, do not show a false popup-blocked error.
    if (typeof document !== 'undefined' && typeof document.hasFocus === 'function' && !document.hasFocus()) {
      console.debug('[ANIBEATS Auth] Google popup window already took focus; suppressing popup-blocked alert.');
      return;
    }

    reportGsiError({
      source: 'button',
      code: 'popup_blocked',
      reason: rawMessage,
      friendly: POPUP_BLOCKED_MESSAGE,
    });
  }, POPUP_BLOCKED_CONFIRM_DELAY_MS);
}

function handleGsiConsoleError(joined: string): void {
  if (!joined.includes('[GSI_LOGGER]')) {
    return;
  }
  const withoutUrls = stripUrls(joined);

  if (isOneTapOrFedCmLog(withoutUrls)) {
    reportGsiError({
      source: 'one_tap',
      code: 'one_tap_log',
      reason: joined,
    });
    return;
  }

  // Only match Google's exact window.open failure message; require explicit button click confirmation.
  if (/failed to open popup window/i.test(withoutUrls)) {
    schedulePopupBlockedCheck(joined);
    return;
  }

  if (/button entry was not found/i.test(withoutUrls)) {
    const clickedSlotRecently =
      lastSlotInteractionGeneration === errorResetGeneration &&
      lastSlotInteractionAt > 0 &&
      Date.now() - lastSlotInteractionAt <= BUTTON_CLICK_ERROR_WINDOW_MS;

    reportGsiError({
      source: clickedSlotRecently ? 'button' : 'passive',
      code: 'button_not_registered',
      reason: joined,
      friendly: clickedSlotRecently
        ? 'Google sign-in button was reset. Please try clicking again or use email.'
        : undefined,
    });
    return;
  }

  const configError = matchConfigGsiError(withoutUrls);
  if (configError) {
    const isOneTapUnsupported =
      oneTapCurrentlyActive &&
      (configError.code === 'browser_unsupported' || configError.code === 'webview_unsupported');
    if (isOneTapUnsupported) {
      reportGsiError({
        source: 'one_tap',
        code: configError.code,
        reason: joined,
      });
      return;
    }

    // Cache silently; only show in UI if the user explicitly clicks the official Continue with Google button.
    cachedConfigError = configError;
    reportGsiError({
      source: 'passive',
      code: configError.code,
      reason: joined,
    });
  }
}

function subscribeGsiLogger(): () => void {
  if (typeof console === 'undefined') {
    return () => {};
  }
  consoleListenerCount += 1;
  if (consoleListenerCount === 1) {
    originalConsoleError = console.error.bind(console);

    console.error = (...args: unknown[]) => {
      originalConsoleError?.(...args);
      const joined = args.map((arg) => (typeof arg === 'string' ? arg : '')).join(' ');
      handleGsiConsoleError(joined);
    };
  }

  return () => {
    consoleListenerCount = Math.max(0, consoleListenerCount - 1);
    if (consoleListenerCount === 0 && originalConsoleError) {
      console.error = originalConsoleError;
      originalConsoleError = null;
    }
  };
}

function loadGoogleIdentityServices(): Promise<GoogleAccountsId> {
  const existingApi = getGoogleAccountsId();
  if (existingApi) {
    return Promise.resolve(existingApi);
  }
  if (gsiScriptPromise) {
    return gsiScriptPromise;
  }
  if (typeof document === 'undefined') {
    return Promise.reject(new Error('Document unavailable'));
  }

  gsiScriptPromise = new Promise<GoogleAccountsId>((resolve, reject) => {
    let settled = false;
    const finishResolve = (api: GoogleAccountsId) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timeoutId);
      resolve(api);
    };
    const finishReject = (reason: string) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timeoutId);
      gsiScriptPromise = null;
      reject(new Error(reason));
    };

    const timeoutId = window.setTimeout(() => {
      finishReject('Google Identity Services script timed out');
    }, GSI_LOAD_TIMEOUT_MS);

    const handleLoad = () => {
      const api = getGoogleAccountsId();
      if (api) {
        finishResolve(api);
      } else {
        finishReject('Google Identity Services API unavailable after script load');
      }
    };

    const handleError = () => {
      finishReject('Failed to load Google Identity Services script');
    };

    const existingScript = document.querySelector<HTMLScriptElement>(
      `script[src="${GSI_SCRIPT_SRC}"]`
    );
    if (existingScript) {
      if (getGoogleAccountsId()) {
        handleLoad();
        return;
      }
      existingScript.addEventListener('load', handleLoad, { once: true });
      existingScript.addEventListener('error', handleError, { once: true });
      return;
    }

    const script = document.createElement('script');
    script.src = GSI_SCRIPT_SRC;
    script.async = true;
    script.defer = true;
    script.addEventListener('load', handleLoad, { once: true });
    script.addEventListener('error', handleError, { once: true });
    document.head.appendChild(script);
  });

  return gsiScriptPromise;
}

function ensureGoogleInitialized(googleId: GoogleAccountsId, clientId: string) {
  if (initializedClientId === clientId) {
    return;
  }
  googleId.initialize({
    client_id: clientId,
    context: 'use',
    ux_mode: 'popup',
    auto_select: false,
    itp_support: true,
    color_scheme: 'dark',
    cancel_on_tap_outside: true,
    use_fedcm_for_prompt: true,
    callback: (response) => {
      oneTapCurrentlyActive = false;
      cancelPendingPopupError();
      const selectBy = typeof response?.select_by === 'string' ? response.select_by : '';
      const isButtonFlow =
        selectBy.startsWith('btn') ||
        (lastConfirmedButtonClickGeneration === errorResetGeneration &&
          lastConfirmedButtonClickAt > 0 &&
          Date.now() - lastConfirmedButtonClickAt <= 60_000);
      lastConfirmedButtonClickAt = 0;

      const token = typeof response?.credential === 'string' ? response.credential.trim() : '';
      if (!token) {
        reportGsiError({
          source: isButtonFlow ? 'button' : 'one_tap',
          code: 'empty_credential',
          reason: 'Google Sign-In callback returned an empty credential',
          friendly: isButtonFlow
            ? 'Google did not return a sign-in credential. Please try again.'
            : undefined,
        });
        return;
      }
      activeCredentialHandler?.(token);
    },
  });
  initializedClientId = clientId;
}

interface GoogleSignInButtonProps {
  disabled?: boolean;
  enableOneTap?: boolean;
  onCredential: (idToken: string) => void;
  onError?: (message: string, source: GoogleAuthErrorSource) => void;
  onInteractionStart?: () => void;
}

export function GoogleSignInButton({
  disabled = false,
  enableOneTap = false,
  onCredential,
  onError,
  onInteractionStart,
}: GoogleSignInButtonProps) {
  const clientId = getGoogleClientId();
  const slotRef = useRef<HTMLDivElement | null>(null);
  const buttonHostRef = useRef<HTMLDivElement | null>(null);
  const lastRenderedWidthRef = useRef<number>(0);
  const oneTapAttemptedRef = useRef<boolean>(false);
  const disabledRef = useRef<boolean>(disabled);
  const onCredentialRef = useRef(onCredential);
  const onErrorRef = useRef(onError);
  const onInteractionStartRef = useRef(onInteractionStart);
  const [hidden, setHidden] = useState<boolean>(() => !clientId);
  const [gsiReady, setGsiReady] = useState<boolean>(false);

  disabledRef.current = disabled;
  onCredentialRef.current = onCredential;
  onErrorRef.current = onError;
  onInteractionStartRef.current = onInteractionStart;

  useEffect(() => {
    if (!clientId) return;

    clearGoogleAuthErrorState();

    const credHandler = (token: string) => onCredentialRef.current(token);
    const errHandler = (message: string, source: GoogleAuthErrorSource) => {
      if (source !== 'button') return;
      onErrorRef.current?.(message, source);
    };
    activeCredentialHandler = credHandler;
    activeErrorHandler = errHandler;

    // Detect explicit focus entering the cross-origin Google button iframe (e.g. when origin is blocked and click_listener cannot fire).
    const handleWindowBlur = () => {
      if (disabledRef.current) return;
      const slot = slotRef.current;
      const active = document.activeElement;
      if (slot && active instanceof HTMLIFrameElement && slot.contains(active)) {
        recordSlotInteraction();
        if (cachedConfigError) {
          reportGsiError({
            source: 'button',
            code: cachedConfigError.code,
            reason: 'Google button iframe interacted while cached config error is active',
            friendly: cachedConfigError.friendly,
          });
        }
      }
    };

    window.addEventListener('blur', handleWindowBlur);
    const unsubscribeLogger = subscribeGsiLogger();
    return () => {
      window.removeEventListener('blur', handleWindowBlur);
      unsubscribeLogger();
      clearGoogleAuthErrorState();
      if (activeCredentialHandler === credHandler) {
        activeCredentialHandler = null;
      }
      if (activeErrorHandler === errHandler) {
        activeErrorHandler = null;
      }
    };
  }, [clientId]);

  useEffect(() => {
    if (!clientId) {
      setHidden(true);
      return;
    }

    let cancelled = false;
    let googleApi: GoogleAccountsId | null = null;
    let resizeTimer: number | null = null;
    lastRenderedWidthRef.current = 0;

    const renderOfficialButton = (force = false) => {
      if (cancelled || !googleApi) return;
      const slot = slotRef.current;
      const host = buttonHostRef.current;
      if (!slot || !host) return;

      const measured = Math.floor(slot.clientWidth || slot.getBoundingClientRect().width);
      if (measured <= 0) return;

      const targetWidth = Math.min(
        GSI_MAX_BUTTON_WIDTH,
        Math.max(GSI_MIN_BUTTON_WIDTH, measured)
      );
      if (!force && Math.abs(targetWidth - lastRenderedWidthRef.current) < 2) {
        return;
      }

      try {
        host.replaceChildren();
        googleApi.renderButton(host, {
          type: 'standard',
          theme: 'filled_black',
          size: 'large',
          text: 'continue_with',
          shape: 'rectangular',
          logo_alignment: 'left',
          width: targetWidth,
          click_listener: () => {
            if (disabledRef.current) return;
            recordConfirmedButtonClick();
            cancelGoogleOneTap();
            onInteractionStartRef.current?.();
            if (cachedConfigError) {
              reportGsiError({
                source: 'button',
                code: cachedConfigError.code,
                reason: 'Official Google button clicked while cached config error is active',
                friendly: cachedConfigError.friendly,
              });
            }
          },
        });
        if (host.childElementCount > 0) {
          lastRenderedWidthRef.current = targetWidth;
        } else {
          reportGsiError({
            source: 'passive',
            code: 'render_empty',
            reason: 'google.accounts.id.renderButton produced no DOM nodes',
          });
          setHidden(true);
        }
      } catch (err) {
        reportGsiError({
          source: 'passive',
          code: 'render_exception',
          reason: err instanceof Error ? err.message : 'Unknown renderButton error',
        });
        setHidden(true);
      }
    };

    const observer =
      typeof ResizeObserver !== 'undefined'
        ? new ResizeObserver(() => {
            if (cancelled || !googleApi) return;
            if (resizeTimer !== null) {
              window.clearTimeout(resizeTimer);
            }
            resizeTimer = window.setTimeout(() => {
              resizeTimer = null;
              renderOfficialButton(false);
            }, RESIZE_DEBOUNCE_MS);
          })
        : null;

    if (observer && slotRef.current) {
      observer.observe(slotRef.current);
    }

    loadGoogleIdentityServices()
      .then((api) => {
        if (cancelled) return;
        googleApi = api;
        try {
          ensureGoogleInitialized(api, clientId);
        } catch (err) {
          reportGsiError({
            source: 'passive',
            code: 'initialize_exception',
            reason: err instanceof Error ? err.message : 'Unknown initialize error',
          });
          setHidden(true);
          return;
        }
        renderOfficialButton(true);
        setGsiReady(true);
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        const logger = originalConsoleError ?? console.error.bind(console);
        logger('[ANIBEATS Auth] Google Identity Services unavailable:', {
          reason: err instanceof Error ? err.message : 'Unknown error',
        });
        setHidden(true);
      });

    return () => {
      cancelled = true;
      setGsiReady(false);
      observer?.disconnect();
      if (resizeTimer !== null) {
        window.clearTimeout(resizeTimer);
      }
      buttonHostRef.current?.replaceChildren();
    };
  }, [clientId]);

  // Cancel One Tap on unmount (modal close).
  useEffect(() => {
    return () => {
      cancelGoogleOneTap();
    };
  }, []);

  // Trigger Google One Tap at most once per modal open while logged out, reusing the same single initialize().
  useEffect(() => {
    if (!enableOneTap || disabled || hidden) {
      if (oneTapCurrentlyActive) {
        cancelGoogleOneTap();
      }
      return;
    }
    if (
      !clientId ||
      !gsiReady ||
      oneTapSuppressedThisSession ||
      oneTapAttemptedRef.current ||
      oneTapCurrentlyActive ||
      cachedConfigError !== null
    ) {
      return;
    }

    const generation = oneTapCancelGeneration;
    const timer = window.setTimeout(() => {
      if (
        generation !== oneTapCancelGeneration ||
        oneTapSuppressedThisSession ||
        oneTapAttemptedRef.current ||
        oneTapCurrentlyActive ||
        cachedConfigError !== null
      ) {
        return;
      }

      const api = getGoogleAccountsId();
      if (!api || typeof api.prompt !== 'function') {
        return;
      }

      oneTapAttemptedRef.current = true;
      oneTapCurrentlyActive = true;

      try {
        api.prompt((notification) => {
          try {
            if (notification?.isNotDisplayed?.()) {
              oneTapCurrentlyActive = false;
              const reason = notification.getNotDisplayedReason?.() ?? 'unknown';
              if (
                reason === 'suppressed_by_user' ||
                reason === 'browser_not_supported' ||
                reason === 'unregistered_origin' ||
                reason === 'secure_http_required'
              ) {
                oneTapSuppressedThisSession = true;
              }
              reportGsiError({
                source: 'one_tap',
                code: 'not_displayed',
                reason,
              });
              return;
            }

            if (notification?.isSkippedMoment?.()) {
              oneTapCurrentlyActive = false;
              oneTapSuppressedThisSession = true;
              reportGsiError({
                source: 'one_tap',
                code: 'skipped',
                reason: notification.getSkippedReason?.() ?? 'unknown',
              });
              return;
            }

            if (notification?.isDismissedMoment?.()) {
              oneTapCurrentlyActive = false;
              const reason = notification.getDismissedReason?.() ?? 'unknown';
              if (reason !== 'credential_returned') {
                oneTapSuppressedThisSession = true;
              }
              reportGsiError({
                source: 'one_tap',
                code: 'dismissed',
                reason,
              });
            }
          } catch {
            oneTapCurrentlyActive = false;
          }
        });
      } catch (err) {
        oneTapCurrentlyActive = false;
        reportGsiError({
          source: 'one_tap',
          code: 'prompt_exception',
          reason: err instanceof Error ? err.message : 'unknown',
        });
      }
    }, ONE_TAP_PROMPT_DELAY_MS);

    return () => {
      window.clearTimeout(timer);
    };
  }, [clientId, gsiReady, enableOneTap, disabled, hidden]);

  if (!clientId || hidden) {
    return null;
  }

  return (
    <div className="w-full mb-1.5 space-y-2">
      <div
        className={`w-full flex justify-center transition-opacity ${
          disabled ? 'opacity-60 pointer-events-none' : 'opacity-100'
        }`}
      >
        <div
          ref={slotRef}
          onPointerDownCapture={() => {
            if (disabled) return;
            cancelPendingPopupError();
            recordSlotInteraction();
            cancelGoogleOneTap();
            onInteractionStartRef.current?.();
            if (cachedConfigError) {
              reportGsiError({
                source: 'button',
                code: cachedConfigError.code,
                reason: 'Google button slot clicked while cached config error is active',
                friendly: cachedConfigError.friendly,
              });
            }
          }}
          className="anibeats-gsi-button-slot relative w-full max-w-[400px] h-[40px] rounded-[4px] overflow-hidden bg-[#202124] ring-1 ring-white/15 flex items-center justify-center"
        >
          <div
            ref={buttonHostRef}
            className="w-full h-[40px] flex items-center justify-center"
          />
        </div>
      </div>

      <div className="flex items-center gap-3" role="separator">
        <span className="h-px flex-1 bg-white/10" />
        <span className="font-data text-[10px] font-semibold uppercase tracking-[0.16em] text-zinc-500">
          or
        </span>
        <span className="h-px flex-1 bg-white/10" />
      </div>
    </div>
  );
}
