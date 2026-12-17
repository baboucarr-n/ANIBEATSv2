/* ANIBEATS Offline Service Worker
 * Caches ONLY app shell, UI scripts/styles, and downloaded cover artwork.
 * Audio bytes are encrypted and stored strictly inside IndexedDB (never cached as plain HTTP MP3 responses).
 */
const SHELL_CACHE = 'anibeats-shell-v2';
const COVERS_CACHE = 'anibeats-offline-covers-v1';

const APP_SHELL_URLS = [
  '/',
  '/index.html',
  '/manifest.webmanifest',
  '/icon.svg',
  '/pwa-192x192.png',
  '/pwa-512x512.png',
  '/apple-touch-icon.png',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(SHELL_CACHE)
      .then((cache) =>
        Promise.allSettled(
          APP_SHELL_URLS.map((url) =>
            fetch(url, { cache: 'no-cache' }).then((res) => {
              if (res && res.ok) {
                return cache.put(url, res.clone());
              }
              return undefined;
            })
          )
        )
      )
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  const allowed = new Set([SHELL_CACHE, COVERS_CACHE, 'anibeats-offline-meta-v1']);
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys.map((key) => {
            if (!allowed.has(key)) {
              return caches.delete(key);
            }
            return Promise.resolve(false);
          })
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener('message', (event) => {
  const payload = event.data;
  if (!payload || typeof payload !== 'object') return;

  if (payload.type === 'SKIP_WAITING') {
    self.skipWaiting();
    return;
  }

  if (payload.type === 'CACHE_COVER' && typeof payload.url === 'string' && payload.url) {
    event.waitUntil(
      (async () => {
        try {
          const cache = await caches.open(COVERS_CACHE);
          const existing = await cache.match(payload.url);
          if (existing) return;
          const res = await fetch(payload.url, { mode: 'cors' }).catch(() => null);
          if (res && res.ok) {
            await cache.put(payload.url, res);
          } else {
            const opaque = await fetch(payload.url, { mode: 'no-cors' }).catch(() => null);
            if (opaque) {
              await cache.put(payload.url, opaque);
            }
          }
        } catch {
          // cover cache failure is non-fatal
        }
      })()
    );
    return;
  }

  if (payload.type === 'DELETE_COVER' && typeof payload.url === 'string' && payload.url) {
    event.waitUntil(
      caches
        .open(COVERS_CACHE)
        .then((cache) => cache.delete(payload.url))
        .catch(() => false)
    );
  }
});

function isAudioStreamRequest(url, request) {
  if (url.pathname.startsWith('/api/play/stream')) return true;
  if (url.pathname.startsWith('/api/podcasts/stream')) return true;
  if (request.destination === 'audio' || request.destination === 'video') return true;
  return /\.(mp3|m4a|aac|ogg|opus|wav)(\?|$)/i.test(url.pathname);
}

function isViteDevOrBypassRequest(url) {
  const p = url.pathname;
  if (p === '/sw.js') return true;
  if (p.startsWith('/src/') || p.startsWith('/node_modules/') || p.startsWith('/@')) return true;
  if (/\.(tsx?|jsx|mjs\.map|map)$/i.test(p)) return true;
  if (url.searchParams.has('import') || url.searchParams.has('t') || url.searchParams.has('v')) {
    return true;
  }
  return false;
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);

  // Never intercept or cache raw audio media streams in HTTP Cache Storage
  if (isAudioStreamRequest(url, request)) return;

  // Handle cross-origin or same-origin cached covers cleanly
  if (request.destination === 'image') {
    event.respondWith(
      caches.open(COVERS_CACHE).then(async (coverCache) => {
        const cached = await coverCache.match(request);
        if (cached) return cached;
        try {
          const networkRes = await fetch(request);
          if (networkRes && networkRes.ok && url.origin === self.location.origin) {
            const shell = await caches.open(SHELL_CACHE);
            void shell.put(request, networkRes.clone());
          }
          return networkRes;
        } catch {
          const shell = await caches.open(SHELL_CACHE);
          const shellCached = await shell.match(request);
          return shellCached || new Response('', { status: 404 });
        }
      })
    );
    return;
  }

  // Only handle same-origin app requests beyond covers
  if (url.origin !== self.location.origin) return;

  // Never cache dynamic API routes or Vite dev/pre-bundled module requests in SW shell cache
  if (url.pathname.startsWith('/api/') || isViteDevOrBypassRequest(url)) return;

  // Navigation requests: NetworkFirst with cached app shell fallback for offline startup
  if (request.mode === 'navigate') {
    event.respondWith(
      (async () => {
        const shell = await caches.open(SHELL_CACHE);
        try {
          const netRes = await fetch(request);
          if (netRes && netRes.ok) {
            void shell.put('/index.html', netRes.clone());
          }
          return netRes;
        } catch {
          const cachedIndex = (await shell.match('/index.html')) || (await shell.match('/'));
          return (
            cachedIndex ||
            new Response('<!doctype html><html><body style="background:#050507;color:#F4F2EE;font-family:sans-serif;padding:24px;"><h1>ANIBEATS</h1><p>Offline cache unavailable.</p></body></html>', {
              status: 200,
              headers: { 'Content-Type': 'text/html; charset=utf-8' },
            })
          );
        }
      })()
    );
    return;
  }

  // Static app bundles / CSS / fonts / assets: Stale-While-Revalidate
  event.respondWith(
    caches.open(SHELL_CACHE).then(async (shell) => {
      const cached = await shell.match(request);
      const networkPromise = fetch(request)
        .then((res) => {
          if (res && res.ok) {
            void shell.put(request, res.clone());
          }
          return res;
        })
        .catch(() => null);

      if (cached) {
        event.waitUntil(networkPromise);
        return cached;
      }

      const fresh = await networkPromise;
      return fresh || new Response('', { status: 504 });
    })
  );
});
