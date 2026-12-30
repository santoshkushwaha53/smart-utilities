/**
 * SmartUtilitiesAI — Custom Service Worker
 * Strategy: no Workbox, no external deps, minimal footprint.
 *
 * Cache buckets:
 *   suai-shell-v1   → app shell (index.html, offline.html)
 *   suai-static-v1  → hashed JS/CSS chunks (cache-first, immutable)
 *   suai-assets-v1  → favicons, brand images (cache-first)
 *   suai-pages-v1   → navigation pages (network-first, 4 s timeout)
 *   suai-fonts-v1   → Google Fonts (stale-while-revalidate, max 30)
 *
 * Never cached: /api/*, /admin/*, ffmpeg, pdfjs, sql-wasm, wasm, TF.js,
 *               analytics, AdSense, any cross-origin resource not whitelisted.
 *
 * Bump CACHE_VERSION on every production deploy.
 */

const CACHE_VERSION = 'v10';
const SHELL   = `suai-shell-${CACHE_VERSION}`;
const STATIC  = `suai-static-${CACHE_VERSION}`;
const ASSETS  = `suai-assets-${CACHE_VERSION}`;
const PAGES   = `suai-pages-${CACHE_VERSION}`;
const FONTS   = `suai-fonts-${CACHE_VERSION}`;

const ALL_CACHES = [SHELL, STATIC, ASSETS, PAGES, FONTS];

/** App shell pre-cache list. Keep short — only what every page needs. */
const SHELL_PRECACHE = [
  '/',
  '/offline.html',
];

/** Max entries per cache bucket (oldest evicted first). */
const CACHE_LIMITS = {
  [PAGES]: 30,
  [FONTS]: 30,
  [ASSETS]: 80,
};

// ─── Helpers ────────────────────────────────────────────────────────────────

function isNavigationRequest(req) {
  return req.mode === 'navigate';
}

function isHashedAsset(url) {
  // Angular outputs hashed filenames: chunk-HASH.js, styles-HASH.css, main-HASH.js etc.
  return /\.[0-9a-f]{8,}\.(js|css|mjs)$/i.test(url.pathname);
}

function isFaviconOrBrandAsset(url) {
  return url.pathname.startsWith('/assets/favicon/') ||
         url.pathname.startsWith('/assets/brand/') ||
         url.pathname.startsWith('/assets/animation-templates/');
}

function isGoogleFont(url) {
  return url.hostname === 'fonts.googleapis.com' ||
         url.hostname === 'fonts.gstatic.com';
}

function isNeverCache(url) {
  // Sensitive / oversized / cross-origin analytic endpoints
  return url.pathname.startsWith('/api/')            ||
         url.pathname.startsWith('/admin/')           ||
         url.pathname.includes('ffmpeg')              ||
         url.pathname.includes('pdfjs')               ||
         url.pathname.includes('sql-wasm')            ||
         url.pathname.includes('sql.wasm')            ||
         url.pathname.includes('magick')              ||
         url.pathname.includes('tensorflow')          ||
         url.pathname.includes('tfjs')                ||
         url.pathname.includes('.wasm')               ||
         url.hostname.includes('google-analytics')    ||
         url.hostname.includes('googletagmanager')    ||
         url.hostname.includes('googlesyndication')   ||
         url.hostname.includes('doubleclick')         ||
         url.hostname.includes('adsbygoogle');
}

/** Network-first with timeout. Falls back to cache, then offline page. */
async function networkFirst(req, cacheName, timeoutMs = 4000) {
  const cache = await caches.open(cacheName);

  const controller = new AbortController();
  const tid = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const networkRes = await fetch(req, { signal: controller.signal });
    clearTimeout(tid);

    if (networkRes.ok) {
      // Clone before consuming
      cache.put(req, networkRes.clone());
      await trimCache(cacheName);
    }
    return networkRes;
  } catch {
    clearTimeout(tid);
    const cached = await cache.match(req);
    if (cached) return cached;

    if (isNavigationRequest(req)) {
      const offlineShell = await caches.match('/offline.html');
      return offlineShell || new Response('Offline', { status: 503 });
    }
    return new Response('Offline', { status: 503 });
  }
}

/** Cache-first. Network fallback, then offline page for navigations. */
async function cacheFirst(req, cacheName) {
  const cached = await caches.match(req);
  if (cached) return cached;

  try {
    const networkRes = await fetch(req);
    if (networkRes.ok) {
      const cache = await caches.open(cacheName);
      cache.put(req, networkRes.clone());
      await trimCache(cacheName);
    }
    return networkRes;
  } catch {
    if (isNavigationRequest(req)) {
      const offlineShell = await caches.match('/offline.html');
      return offlineShell || new Response('Offline', { status: 503 });
    }
    return new Response(null, { status: 503 });
  }
}

/** Stale-while-revalidate. Returns cache immediately, refreshes in background. */
async function staleWhileRevalidate(req, cacheName) {
  const cache = await caches.open(cacheName);
  const cached = await cache.match(req);

  const fetchPromise = fetch(req).then(networkRes => {
    if (networkRes.ok) {
      cache.put(req, networkRes.clone());
      trimCache(cacheName);
    }
    return networkRes;
  }).catch(() => null);

  return cached || await fetchPromise || new Response(null, { status: 503 });
}

/** Evict oldest entries beyond limit. */
async function trimCache(cacheName) {
  const limit = CACHE_LIMITS[cacheName];
  if (!limit) return;

  const cache = await caches.open(cacheName);
  const keys  = await cache.keys();
  if (keys.length > limit) {
    await cache.delete(keys[0]);
  }
}

// ─── Install ─────────────────────────────────────────────────────────────────

self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(SHELL)
      .then(cache => cache.addAll(SHELL_PRECACHE))
      .then(() => self.skipWaiting())
  );
});

// ─── Activate ────────────────────────────────────────────────────────────────

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys().then(keys =>
      Promise.all(
        keys
          // Only our own old buckets. Speech models (transformers-cache, 75-300 MB) must survive
          // site updates, or people would download them again after every deploy.
          .filter(k => k.startsWith('suai-') && !ALL_CACHES.includes(k))
          .map(k => caches.delete(k))
      )
    ).then(() => self.clients.claim())
      .then(() => self.clients.matchAll({ type: 'window', includeUncontrolled: true }))
      .then(clients => Promise.all(clients.map(client => (
        typeof client.navigate === 'function'
          ? client.navigate(client.url).catch(() => undefined)
          : undefined
      ))))
  );
});

// ─── Fetch ───────────────────────────────────────────────────────────────────

self.addEventListener('fetch', event => {
  const req = event.request;

  // Only handle GET requests
  if (req.method !== 'GET') return;

  const url = new URL(req.url);

  // Only handle same-origin + whitelisted cross-origin
  const isSameOrigin = url.origin === self.location.origin;
  const isFont = isGoogleFont(url);
  if (!isSameOrigin && !isFont) return;

  // Never cache these
  if (isNeverCache(url)) return;

  // ── Google Fonts — stale-while-revalidate ──────────────────────────────
  if (isFont) {
    event.respondWith(staleWhileRevalidate(req, FONTS));
    return;
  }

  // ── Hashed JS/CSS chunks — cache-first (immutable) ────────────────────
  if (isHashedAsset(url)) {
    event.respondWith(cacheFirst(req, STATIC));
    return;
  }

  // ── Favicon / brand / illustration assets — cache-first ───────────────
  if (isFaviconOrBrandAsset(url)) {
    event.respondWith(cacheFirst(req, ASSETS));
    return;
  }

  // ── Other assets/images — stale-while-revalidate ──────────────────────
  if (url.pathname.startsWith('/assets/')) {
    event.respondWith(staleWhileRevalidate(req, ASSETS));
    return;
  }

  // ── Navigation — network-first (4 s), fallback offline.html ───────────
  if (isNavigationRequest(req)) {
    event.respondWith(networkFirst(req, PAGES));
    return;
  }

  // ── Everything else same-origin — network-first ────────────────────────
  event.respondWith(networkFirst(req, PAGES, 6000));
});

// ─── Messages from app ───────────────────────────────────────────────────────

self.addEventListener('message', event => {
  if (!event.data) return;

  switch (event.data.type) {
    case 'skip-waiting':
      self.skipWaiting();
      break;

    case 'ping':
      event.ports[0]?.postMessage({ type: 'pong' });
      break;

    case 'clear-sensitive-cache':
      // Called on logout — evict pages cache (may hold auth'd HTML snapshots)
      caches.delete(PAGES).then(() => {
        event.ports[0]?.postMessage({ type: 'cleared' });
      });
      break;

    case 'show-notification': {
      const payload = event.data.payload || {};
      const title = payload.title || 'SmartUtilitiesAI';
      const options = {
        body: payload.body || '',
        icon: payload.icon || '/assets/favicon/android-chrome-192x192.png',
        badge: payload.badge || '/assets/favicon/favicon-32x32.png',
        tag: payload.tag || 'suai-alert',
        renotify: payload.renotify !== false,
        requireInteraction: !!payload.requireInteraction,
        data: payload.data || {},
      };

      event.waitUntil(self.registration.showNotification(title, options));
      break;
    }
  }
});

// ─── Push (stub — wire up when server infra is ready) ────────────────────────
// self.addEventListener('push', event => { ... });

self.addEventListener('notificationclick', event => {
  event.notification.close();

  const targetUrl = event.notification.data?.url || '/';

  event.waitUntil((async () => {
    const allClients = await self.clients.matchAll({
      type: 'window',
      includeUncontrolled: true,
    });

    for (const client of allClients) {
      const clientUrl = new URL(client.url);
      const target = new URL(targetUrl, self.location.origin);
      if (clientUrl.origin === target.origin) {
        await client.focus();
        if ('navigate' in client) {
          await client.navigate(target.href);
        }
        return;
      }
    }

    await self.clients.openWindow(targetUrl);
  })());
});
// self.addEventListener('notificationclick', event => { ... });
