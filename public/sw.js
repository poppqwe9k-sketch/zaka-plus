const SW_BUILD_VERSION = '__PLUS_AI_SW_VERSION__';
const IS_DEV_SW = SW_BUILD_VERSION === '__PLUS_AI_SW_VERSION__';
const CACHE_NAME = 'zaka-plus-v31';
const APP_CACHE_PREFIX = 'zaka-plus-';
const APP_SHELL = [
  '/manifest.json?v=7',
  '/privacy.html',
  '/terms.html',
  '/logo.png?v=7',
  '/pwa-192x192.png?v=5',
  '/pwa-512x512.png?v=5',
  '/apple-touch-icon.png?v=5',
  '/favicon-32x32.png?v=5',
  '/favicon.ico?v=5'
];
const PRECACHE_ASSETS = [];

self.addEventListener('install', (event) => {
  if (IS_DEV_SW) {
    event.waitUntil(Promise.resolve());
    return;
  }
  const urlsToCache = Array.from(new Set([...APP_SHELL, ...PRECACHE_ASSETS]));
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => Promise.allSettled(
        urlsToCache.map((url) => cache.add(new Request(url, { cache: 'reload' })))
      ))
  );
});

self.addEventListener('message', (event) => {
  if (event?.data?.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});

self.addEventListener('activate', (event) => {
  const expectedPrecacheSet = new Set(PRECACHE_ASSETS);
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(
      keys
        .filter((key) => key.startsWith(APP_CACHE_PREFIX) && (IS_DEV_SW || key !== CACHE_NAME))
        .map((key) => caches.delete(key))
    );

    if (!IS_DEV_SW && expectedPrecacheSet.size > 0) {
      const cache = await caches.open(CACHE_NAME);
      const cachedReqs = await cache.keys();
      await Promise.all(
        cachedReqs
          .filter((req) => {
            const reqPath = new URL(req.url).pathname;
            return reqPath.startsWith('/assets/') && !expectedPrecacheSet.has(reqPath);
          })
          .map((req) => cache.delete(req))
      );
    }

    await self.clients.claim();
  })());
});

function resolveNavigationCacheTarget(pathname) {
  const parts = pathname.split('/').filter(Boolean);
  const tail = parts.length > 0 ? parts[parts.length - 1].toLowerCase() : '';
  if (tail === 'privacy' || tail === 'privacy-policy' || tail === 'privacy.html') {
    return '/privacy.html';
  }
  if (tail === 'terms' || tail === 'terms-of-service' || tail === 'terms.html') {
    return '/terms.html';
  }
  return '/index.html';
}

self.addEventListener('fetch', (event) => {
  if (IS_DEV_SW) {
    return;
  }

  const request = event.request;
  const url = new URL(request.url);

  if (
    request.method !== 'GET'
    || url.origin !== self.location.origin
    || url.pathname.startsWith('/api/')
    || url.pathname.startsWith('/__/')
    || url.pathname.startsWith('/@')
    || url.pathname.startsWith('/node_modules/')
    || url.pathname.startsWith('/src/')
    || url.pathname === '/sw.js'
  ) {
    return;
  }

  if (request.mode === 'navigate') {
    const cacheTarget = resolveNavigationCacheTarget(url.pathname);
    event.respondWith(
      fetch(new Request(request, { cache: 'no-store' })).then((response) => {
        const contentType = response.headers.get('content-type') || '';
        if (response.ok && contentType.includes('text/html')) {
          const copy = response.clone();
          event.waitUntil(caches.open(CACHE_NAME).then((cache) => cache.put(cacheTarget, copy)));
        }
        return response;
      }).catch(async () => (await caches.match(cacheTarget)) || Response.error())
    );
    return;
  }

  if (url.pathname.startsWith('/assets/')) {
    event.respondWith(
      caches.match(request).then((cached) => cached || fetch(request).then((response) => {
        if (response.ok) {
          const copy = response.clone();
          event.waitUntil(caches.open(CACHE_NAME).then((cache) => cache.put(request, copy)));
        }
        return response;
      }))
    );
    return;
  }

  if (
    url.pathname.startsWith('/src/')
    || url.pathname.endsWith('.js')
    || url.pathname.endsWith('.jsx')
    || url.pathname.endsWith('.css')
  ) {
    event.respondWith(
      fetch(request).catch(async () => (await caches.match(request)) || Response.error())
    );
    return;
  }

  if (
    url.pathname === '/manifest.json'
    || url.pathname.endsWith('.png')
    || url.pathname.endsWith('.ico')
    || url.pathname.endsWith('.svg')
  ) {
    event.respondWith(
      caches.match(request).then((cached) => cached || fetch(request).then((response) => {
        if (response.ok) {
          const copy = response.clone();
          event.waitUntil(caches.open(CACHE_NAME).then((cache) => cache.put(request, copy)));
        }
        return response;
      }))
    );
  }
});

void SW_BUILD_VERSION;
