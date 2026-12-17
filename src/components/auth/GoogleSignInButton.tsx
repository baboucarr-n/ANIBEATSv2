import { useEffect, useRef, useState } from 'react';

const GSI_SCRIPT_SRC = 'https://accounts.google.com/gsi/client';
const GSI_LOAD_TIMEOUT_MS = 10_000;
const GSI_MIN_BUTTON_WIDTH = 200;
const GSI_MAX_BUTTON_WIDTH = 400;
const RESIZE_DEBOUNCE_MS = 150;

interface GoogleCredentialResponse {
  credential?: string;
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
}

interface GoogleRenderButtonOptions {
  type?: 'standard' | 'icon';
  theme?: 'outline' | 'filled_blue' | 'filled_black';
  size?: 'large' | 'medium' | 'small';
  text?: 'signin_with' | 'signup_with' | 'continue_with' | 'signin';
  shape?: 'rectangular' | 'pill' | 'circle' | 'square';
  logo_alignment?: 'left' | 'center';
  width?: number;
}

interface GoogleAccountsId {
  initialize: (config: GoogleIdInitializeConfig) => void;
  renderButton: (parent: HTMLElement, options: GoogleRenderButtonOptions) => void;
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

interface MappedGsiError {
  code: string;
  friendly: string;
  persistent: boolean;
}

function mapGsiLoggerMessage(message: string): MappedGsiError | null {
  if (!message.includes('[GSI_LOGGER]')) {
    return null;
  }
  const origin = typeof window !== 'undefined' ? window.location.origin : 'this site';
  if (/popup window|blocked by the browser/i.test(message)) {
    return {
      code: 'popup_blocked',
      friendly:
        'Google sign-in popup was blocked by your browser. Please allow popups for this site and try again.',
      persistent: false,
    };
  }
  if (/origin is not allowed/i.test(message)) {
    return {
      code: 'origin_not_allowed',
      friendly: `Google sign-in is not allowed for ${origin}. Add this origin in Google Cloud Console or sign in with email.`,
      persistent: true,
    };
  }
  if (/client id is not found|not allowed to use google sign in/i.test(message)) {
    return {
      code: 'invalid_client_id',
      friendly: 'Google sign-in is not configured properly for this site. Please use email login.',
      persistent: true,
    };
  }
  if (/does not support web view/i.test(message)) {
    return {
      code: 'webview_unsupported',
      friendly:
        'Google sign-in is not supported in this in-app browser. Open this site in your main browser or use email.',
      persistent: true,
    };
  }
  if (/only allowed with https/i.test(message)) {
    return {
      code: 'https_required',
      friendly: 'Google sign-in requires a secure HTTPS connection. Please use email login.',
      persistent: true,
    };
  }
  if (/browser is not supported/i.test(message)) {
    return {
      code: 'browser_unsupported',
      friendly:
        'Google sign-in is not supported in this browser. Please try another browser or use email.',
      persistent: true,
    };
  }
  if (/button entry was not found/i.test(message)) {
    return {
      code: 'button_not_registered',
      friendly: 'Google sign-in button was reset. Please try clicking again or use email.',
      persistent: false,
    };
  }
  return null;
}

// Module-level singletons so google.accounts.id.initialize() runs strictly once per page load.
// Calling initialize() repeatedly wipes Google's internal button registry and breaks clicks.
let gsiScriptPromise: Promise<GoogleAccountsId> | null = null;
let initializedClientId: string | null = null;
let activeCredentialHandler: ((idToken: string) => void) | null = null;
let activeErrorHandler: ((message: string, persistent: boolean) => void) | null = null;
let lastPersistentError: string | null = null;

let consoleListenerCount = 0;
let originalConsoleError: typeof console.error | null = null;
let originalConsoleWarn: typeof console.warn | null = null;

function reportGsiError(code: string, reason: string, friendly: string, persistent: boolean) {
  const logger = originalConsoleError ?? console.error.bind(console);
  logger('[ANIBEATS Auth] Google Sign-In error:', {
    code,
    reason: sanitizeGsiText(reason),
    origin: typeof window !== 'undefined' ? window.location.origin : '',
  });
  if (persistent) {
    lastPersistentError = friendly;
  }
  queueMicrotask(() => {
    activeErrorHandler?.(friendly, persistent);
  });
}

function subscribeGsiLogger(): () => void {
  if (typeof console === 'undefined') {
    return () => {};
  }
  consoleListenerCount += 1;
  if (consoleListenerCount === 1) {
    originalConsoleError = console.error.bind(console);
    originalConsoleWarn = console.warn.bind(console);

    const inspectArgs = (args: unknown[]) => {
      const joined = args.map((arg) => (typeof arg === 'string' ? arg : '')).join(' ');
      const mapped = mapGsiLoggerMessage(joined);
      if (mapped) {
        reportGsiError(mapped.code, joined, mapped.friendly, mapped.persistent);
      }
    };

    console.error = (...args: unknown[]) => {
      originalConsoleError?.(...args);
      inspectArgs(args);
    };
    console.warn = (...args: unknown[]) => {
      originalConsoleWarn?.(...args);
      inspectArgs(args);
    };
  }

  return () => {
    consoleListenerCount = Math.max(0, consoleListenerCount - 1);
    if (consoleListenerCount === 0) {
      if (originalConsoleError) {
        console.error = originalConsoleError;
        originalConsoleError = null;
      }
      if (originalConsoleWarn) {
        console.warn = originalConsoleWarn;
        originalConsoleWarn = null;
      }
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
    callback: (response) => {
      const token = typeof response?.credential === 'string' ? response.credential.trim() : '';
      if (!token) {
        reportGsiError(
          'empty_credential',
          'Google Sign-In callback returned an empty credential',
          'Google did not return a sign-in credential. Please try again.',
          false
        );
        return;
      }
      activeCredentialHandler?.(token);
    },
  });
  initializedClientId = clientId;
}

interface GoogleSignInButtonProps {
  disabled?: boolean;
  onCredential: (idToken: string) => void;
  onError?: (message: string) => void;
  onInteractionStart?: () => void;
}

export function GoogleSignInButton({
  disabled = false,
  onCredential,
  onError,
  onInteractionStart,
}: GoogleSignInButtonProps) {
  const clientId = getGoogleClientId();
  const slotRef = useRef<HTMLDivElement | null>(null);
  const buttonHostRef = useRef<HTMLDivElement | null>(null);
  const lastRenderedWidthRef = useRef<number>(0);
  const onCredentialRef = useRef(onCredential);
  const onErrorRef = useRef(onError);
  const onInteractionStartRef = useRef(onInteractionStart);
  const [hidden, setHidden] = useState<boolean>(() => !clientId);

  onCredentialRef.current = onCredential;
  onErrorRef.current = onError;
  onInteractionStartRef.current = onInteractionStart;

  useEffect(() => {
    if (!clientId) return;

    const credHandler = (token: string) => onCredentialRef.current(token);
    const errHandler = (message: string) => onErrorRef.current?.(message);
    activeCredentialHandler = credHandler;
    activeErrorHandler = errHandler;

    if (lastPersistentError) {
      errHandler(lastPersistentError);
    }

    const unsubscribeLogger = subscribeGsiLogger();
    return () => {
      unsubscribeLogger();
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

      const measured = Math.floor(slot.getBoundingClientRect().width || slot.clientWidth);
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
        });
        if (host.childElementCount > 0) {
          lastRenderedWidthRef.current = targetWidth;
        } else {
          reportGsiError(
            'render_empty',
            'google.accounts.id.renderButton produced no DOM nodes',
            'Unable to display the Google sign-in button. Please use email login.',
            false
          );
          setHidden(true);
        }
      } catch (err) {
        reportGsiError(
          'render_exception',
          err instanceof Error ? err.message : 'Unknown renderButton error',
          'Unable to display the Google sign-in button. Please use email login.',
          false
        );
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
          reportGsiError(
            'initialize_exception',
            err instanceof Error ? err.message : 'Unknown initialize error',
            'Google sign-in could not be initialized. Please use email login.',
            true
          );
          setHidden(true);
          return;
        }
        renderOfficialButton(true);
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
      observer?.disconnect();
      if (resizeTimer !== null) {
        window.clearTimeout(resizeTimer);
      }
      buttonHostRef.current?.replaceChildren();
    };
  }, [clientId]);

  if (!clientId || hidden) {
    return null;
  }

  return (
    <div className="w-full mb-2.5 space-y-2">
      <div
        className={`w-full flex justify-center transition-opacity ${
          disabled ? 'opacity-60 pointer-events-none' : 'opacity-100'
        }`}
      >
        <div
          ref={slotRef}
          onPointerDownCapture={() => {
            if (disabled) return;
            if (lastPersistentError) {
              onErrorRef.current?.(lastPersistentError);
              return;
            }
            onInteractionStartRef.current?.();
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
