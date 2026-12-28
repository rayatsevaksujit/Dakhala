/* Dakhala PWA service worker — app shell only; never cache Firebase/API data. */
const CACHE_PREFIX = 'dakhala-shell-';
const CACHE_NAME = CACHE_PREFIX + 'v1';
const BASE = new URL('./', self.location).pathname;
const APP_SHELL = [
  BASE,
  BASE + 'index.html',
  BASE + 'student-entry.html',
  BASE + 'student-data.js',
  BASE + 'school-logo.png',
  BASE + 'fonts/SakalMarathi.ttf',
  BASE + 'icons/dakhala-icon.svg',
  BASE + 'manifest.webmanifest'
];
const STATIC_HOSTS = new Set([
  'www.gstatic.com',
  'cdnjs.cloudflare.com',
  'cdn.jsdelivr.net',
  'fonts.googleapis.com',
  'fonts.gstatic.com'
]);
self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_NAME);
    await cache.addAll(APP_SHELL.map(path => new Request(path, {cache:'reload'})));
    await self.skipWaiting();
  })());
});
self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter(key => key.startsWith(CACHE_PREFIX) && key !== CACHE_NAME).map(key => caches.delete(key)));
    await self.clients.claim();
  })());
});
self.addEventListener('fetch', event => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  // Never intercept/cache Firebase, authentication, Firestore, or other API traffic.
  if (url.hostname.includes('firestore.googleapis.com') ||
      url.hostname.includes('identitytoolkit.googleapis.com') ||
      url.hostname.includes('securetoken.googleapis.com') ||
      url.hostname.includes('firebaseio.com') ||
      url.hostname.includes('googleapis.com') && !STATIC_HOSTS.has(url.hostname)) return;

  if (url.origin === self.location.origin && url.pathname.startsWith(BASE)) {
    if (req.mode === 'navigate') {
      event.respondWith((async () => {
        try {
          const fresh = await fetch(req);
          if (fresh && fresh.ok) {
            const cache = await caches.open(CACHE_NAME);
            cache.put(req, fresh.clone()).catch(() => {});
          }
          return fresh;
        } catch (_) {
          return (await caches.match(req)) || (await caches.match(BASE + 'index.html')) || Response.error();
        }
      })());
      return;
    }
    event.respondWith((async () => {
      const cached = await caches.match(req);
      if (cached) return cached;
      const fresh = await fetch(req);
      if (fresh && fresh.ok) {
        const cache = await caches.open(CACHE_NAME);
        cache.put(req, fresh.clone()).catch(() => {});
      }
      return fresh;
    })());
    return;
  }
  if (STATIC_HOSTS.has(url.hostname) && /\.(js|css|woff2?|ttf)(\?|$)/i.test(url.href)) {
    event.respondWith((async () => {
      const cache = await caches.open(CACHE_NAME);
      const cached = await cache.match(req);
      if (cached) return cached;
      const fresh = await fetch(req);
      if (fresh && (fresh.ok || fresh.type === 'opaque')) cache.put(req, fresh.clone()).catch(() => {});
      return fresh;
    })());
  }
});
