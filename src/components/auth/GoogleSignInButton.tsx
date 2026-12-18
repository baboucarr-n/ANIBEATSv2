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
  use_fedcm_for_button?: boolean;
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

// Module-level singletons so google.accounts.id.initialize() runs strictly once per page load.
let gsiScriptPromise: Promise<GoogleAccountsId> | null = null;
let initializedClientId: string | null = null;
let activeCredentialHandler: ((idToken: string) => void) | null = null;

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
    use_fedcm_for_button: false,
    callback: (response) => {
      const token = typeof response?.credential === 'string' ? response.credential.trim() : '';
      if (!token) {
        console.error('[ANIBEATS Auth] Google Sign-In callback returned an empty credential.');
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
}

export function GoogleSignInButton({
  disabled = false,
  onCredential,
}: GoogleSignInButtonProps) {
  const clientId = getGoogleClientId();
  const slotRef = useRef<HTMLDivElement | null>(null);
  const buttonHostRef = useRef<HTMLDivElement | null>(null);
  const lastRenderedWidthRef = useRef<number>(0);
  const onCredentialRef = useRef(onCredential);
  const [hidden, setHidden] = useState<boolean>(() => !clientId);

  onCredentialRef.current = onCredential;

  useEffect(() => {
    if (!clientId) return;

    const credHandler = (token: string) => onCredentialRef.current(token);
    activeCredentialHandler = credHandler;
    return () => {
      if (activeCredentialHandler === credHandler) {
        activeCredentialHandler = null;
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
        // Render into a fresh child container on every modal open / resize.
        const freshContainer = document.createElement('div');
        freshContainer.className = 'w-full h-[40px] flex items-center justify-center';
        host.replaceChildren(freshContainer);
        googleApi.renderButton(freshContainer, {
          type: 'standard',
          theme: 'filled_black',
          size: 'large',
          text: 'continue_with',
          shape: 'rectangular',
          logo_alignment: 'left',
          width: targetWidth,
        });
        if (freshContainer.childElementCount > 0) {
          lastRenderedWidthRef.current = targetWidth;
        } else {
          console.error('[ANIBEATS Auth] google.accounts.id.renderButton produced no DOM nodes.');
          setHidden(true);
        }
      } catch (err) {
        console.error('[ANIBEATS Auth] Google button render failed:', {
          reason: sanitizeGsiText(err instanceof Error ? err.message : 'Unknown renderButton error'),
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
          console.error('[ANIBEATS Auth] Google Sign-In initialization failed:', {
            reason: sanitizeGsiText(err instanceof Error ? err.message : 'Unknown initialize error'),
          });
          setHidden(true);
          return;
        }
        renderOfficialButton(true);
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        console.error('[ANIBEATS Auth] Google Identity Services unavailable:', {
          reason: sanitizeGsiText(err instanceof Error ? err.message : 'Unknown error'),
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
    <div className="w-full mb-1.5 space-y-2">
      <div
        aria-disabled={disabled || undefined}
        className={`w-full flex justify-center transition-opacity ${
          disabled ? 'opacity-60 pointer-events-none' : 'opacity-100 pointer-events-auto'
        }`}
      >
        <div
          ref={slotRef}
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
