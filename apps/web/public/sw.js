const CACHE_NAME = 'forma-pwa-v3';
const APP_SHELL = [
  '/',
  '/index.html',
  '/manifest.webmanifest',
  '/favicon.ico',
  '/favicon.svg',
  '/icons/icon-192.png',
  '/icons/icon-512.png',
];

const IS_TAURI_ORIGIN =
  self.location.hostname === 'tauri.localhost' || self.location.protocol === 'tauri:';

function isStaticAssetPath(pathname) {
  return (
    pathname.startsWith('/assets/') ||
    /\.(?:js|mjs|css|woff2?|ttf|otf|png|jpe?g|webp|svg|ico|json|webmanifest)$/i.test(pathname)
  );
}

function isScriptOrStylePath(pathname) {
  return pathname.startsWith('/assets/') || /\.(?:js|mjs|css)$/i.test(pathname);
}

async function isPoisonedHtmlAsset(pathname, response) {
  if (!isStaticAssetPath(pathname)) return false;
  const ct = (response.headers.get('content-type') || '').toLowerCase();
  if (ct.includes('text/html') || ct.includes('application/xhtml')) {
    return true;
  }
  if (isScriptOrStylePath(pathname)) {
    try {
      const sample = (await response.clone().text()).slice(0, 64).trimStart().toLowerCase();
      if (sample.startsWith('<!doctype') || sample.startsWith('<html') || sample.startsWith('<')) {
        return true;
      }
    } catch {
      return true;
    }
  }
  return false;
}

self.addEventListener('install', (event) => {
  if (IS_TAURI_ORIGIN) {
    event.waitUntil(self.skipWaiting());
    return;
  }
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) => cache.addAll(APP_SHELL))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  if (IS_TAURI_ORIGIN) {
    // Self-destruct inside Tauri WebView2 / Android WebView to heal any legacy cached shell
    event.waitUntil(
      caches
        .keys()
        .then((keys) => Promise.all(keys.map((k) => caches.delete(k))))
        .then(() => self.registration.unregister())
        .then(() => self.clients.matchAll({ type: 'window' }))
        .then((clients) => {
          for (const client of clients) {
            if ('navigate' in client && typeof client.navigate === 'function') {
              client.navigate(client.url).catch(() => {});
            }
          }
        })
        .catch(() => {}),
    );
    return;
  }

  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k))),
      )
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  if (IS_TAURI_ORIGIN) return;

  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);
  // Never intercept API calls or cross-origin model/sync traffic
  if (url.origin !== self.location.origin || url.pathname.startsWith('/api/')) {
    return;
  }

  // Navigation requests: network-first with offline app-shell fallback
  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req)
        .then((res) => {
          if (res.ok && res.type === 'basic') {
            const copy = res.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put('/index.html', copy)).catch(() => {});
          }
          return res;
        })
        .catch(() => caches.match('/index.html')),
    );
    return;
  }

  // Hashed static assets & fonts: cache-first, guard strictly against HTML SPA-fallback poisoning
  event.respondWith(
    caches.match(req).then(async (cached) => {
      if (cached) {
        const poisoned = await isPoisonedHtmlAsset(url.pathname, cached);
        if (!poisoned) return cached;
        caches.open(CACHE_NAME).then((cache) => cache.delete(req)).catch(() => {});
      }

      const res = await fetch(req);
      if (res.ok && res.type === 'basic') {
        const poisoned = await isPoisonedHtmlAsset(url.pathname, res);
        if (!poisoned) {
          const copy = res.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(req, copy)).catch(() => {});
        }
      }
      return res;
    }),
  );
});
