import { useEffect, useRef, useState } from 'react';

const GSI_SCRIPT_SRC = 'https://accounts.google.com/gsi/client';
const GSI_LOAD_TIMEOUT_MS = 10_000;

interface GoogleCredentialResponse {
  credential?: string;
}

interface GoogleIdInitializeConfig {
  client_id: string;
  callback: (response: GoogleCredentialResponse) => void;
  context?: 'signin' | 'signup' | 'use';
  ux_mode?: 'popup' | 'redirect';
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

let gsiScriptPromise: Promise<GoogleAccountsId> | null = null;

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
      finishReject('Google Identity Services timed out');
    }, GSI_LOAD_TIMEOUT_MS);

    const handleLoad = () => {
      const api = getGoogleAccountsId();
      if (api) {
        finishResolve(api);
      } else {
        finishReject('Google Identity Services API unavailable');
      }
    };

    const handleError = () => {
      finishReject('Failed to load Google Identity Services');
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

interface GoogleSignInButtonProps {
  mode: 'login' | 'signup';
  disabled?: boolean;
  onCredential: (idToken: string) => void;
}

export function GoogleSignInButton({
  mode,
  disabled = false,
  onCredential,
}: GoogleSignInButtonProps) {
  const clientId = getGoogleClientId();
  const wrapperRef = useRef<HTMLDivElement | null>(null);
  const buttonHostRef = useRef<HTMLDivElement | null>(null);
  const onCredentialRef = useRef(onCredential);
  onCredentialRef.current = onCredential;

  const [status, setStatus] = useState<'loading' | 'ready' | 'hidden'>(() =>
    clientId ? 'loading' : 'hidden'
  );

  useEffect(() => {
    if (!clientId) {
      setStatus('hidden');
      return;
    }

    let cancelled = false;
    setStatus('loading');

    loadGoogleIdentityServices()
      .then((googleId) => {
        if (cancelled) return;
        const host = buttonHostRef.current;
        if (!host) {
          setStatus('hidden');
          return;
        }
        try {
          googleId.initialize({
            client_id: clientId,
            context: mode === 'signup' ? 'signup' : 'signin',
            ux_mode: 'popup',
            cancel_on_tap_outside: true,
            callback: (response) => {
              const token = typeof response?.credential === 'string' ? response.credential.trim() : '';
              if (token) {
                onCredentialRef.current(token);
              } else {
                console.warn('[ANIBEATS Auth] Google Sign-In returned an empty credential.');
              }
            },
          });

          host.replaceChildren();
          const measuredWidth =
            wrapperRef.current?.clientWidth ||
            host.parentElement?.clientWidth ||
            360;
          const buttonWidth = Math.min(400, Math.max(200, Math.floor(measuredWidth)));

          googleId.renderButton(host, {
            type: 'standard',
            theme: 'filled_black',
            size: 'large',
            text: 'continue_with',
            shape: 'rectangular',
            logo_alignment: 'left',
            width: buttonWidth,
          });

          if (host.childElementCount > 0) {
            setStatus('ready');
          } else {
            setStatus('hidden');
          }
        } catch (err) {
          console.warn('[ANIBEATS Auth] Failed to render Google Sign-In button:', {
            message: err instanceof Error ? err.message : 'Unknown error',
          });
          setStatus('hidden');
        }
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          console.warn('[ANIBEATS Auth] Google Identity Services unavailable:', {
            message: err instanceof Error ? err.message : 'Unknown error',
          });
          setStatus('hidden');
        }
      });

    return () => {
      cancelled = true;
      buttonHostRef.current?.replaceChildren();
    };
  }, [clientId, mode]);

  if (!clientId || status === 'hidden') {
    return null;
  }

  return (
    <div
      ref={wrapperRef}
      className={
        status === 'ready'
          ? 'w-full mb-2.5 space-y-2'
          : 'w-full h-0 overflow-hidden opacity-0 pointer-events-none'
      }
      aria-hidden={status !== 'ready'}
    >
      <div
        className={`flex justify-center transition-opacity ${
          disabled ? 'opacity-60 pointer-events-none' : ''
        }`}
      >
        <div ref={buttonHostRef} className="w-full flex justify-center min-h-[40px]" />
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
