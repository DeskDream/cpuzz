const VERSION = '20261225l';
const CACHE = 'cpuzz-' + VERSION;
const PAGES = [
  'index.html', 'screen.html', 'keyboard.html', 'mouse.html', 'touch.html',
  'gamepad.html', 'audio.html', 'camera.html', 'bench.html'
];
const ASSETS = [
  'assets/css/base.css?v=' + VERSION,
  'assets/css/pages.css?v=' + VERSION,
  'assets/js/i18n.js?v=' + VERSION,
  'assets/js/common.js?v=' + VERSION,
  'assets/js/device.js?v=' + VERSION,
  'assets/js/report.js?v=' + VERSION,
  'assets/js/qr.js?v=' + VERSION,
  'assets/js/home.js?v=' + VERSION,
  'assets/js/screen.js?v=' + VERSION,
  'assets/js/keyboard.js?v=' + VERSION,
  'assets/js/mouse.js?v=' + VERSION,
  'assets/js/touch.js?v=' + VERSION,
  'assets/js/gamepad.js?v=' + VERSION,
  'assets/js/audio.js?v=' + VERSION,
  'assets/js/camera.js?v=' + VERSION,
  'assets/js/bench.js?v=' + VERSION,
  'assets/fonts/stack-sans-headline.woff2',
  'assets/fonts/stack-sans-text.woff2',
  'assets/fonts/sometype-mono.woff2',
  'assets/favicon.svg',
  'assets/icon-192.png',
  'assets/icon-512.png',
  'assets/icon-maskable-512.png',
  'assets/apple-touch-icon.png',
  'manifest.webmanifest'
];
const PRECACHE = ['./', ...PAGES.map(p => './' + p), ...ASSETS.map(a => './' + a)];

function normalizePath(pathname) {
  if (!pathname || pathname === '/') return '/index.html';
  if (!/\.[a-z0-9]+$/i.test(pathname)) return pathname.replace(/\/$/, '') + '.html';
  return pathname;
}

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    await Promise.all(PRECACHE.map(async url => {
      try {
        const req = new Request(url, { cache: 'reload' });
        const res = await fetch(req);
        if (!res || !res.ok) return;
        const body = await res.blob();
        const headers = new Headers(res.headers);
        headers.delete('content-encoding');
        headers.delete('content-length');
        headers.delete('transfer-encoding');
        await cache.put(req, new Response(body, { status: 200, statusText: 'OK', headers }));
      } catch (e) {}
    }));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter(k => k.startsWith('cpuzz-') && k !== CACHE).map(k => caches.delete(k)));
    await self.clients.claim();
  })());
});

async function offlinePage(request, cache) {
  const url = new URL(request.url);
  const keys = [
    url.origin + url.pathname + url.search,
    url.origin + url.pathname,
    url.origin + normalizePath(url.pathname),
    './index.html'
  ];
  for (const key of keys) {
    const hit = await cache.match(key, { ignoreSearch: true });
    if (hit) return hit;
  }
  return Response.error();
}

self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname === '/sw.js') return;

  if (request.mode === 'navigate') {
    event.respondWith((async () => {
      const cache = await caches.open(CACHE);
      try {
        const res = await fetch(request);
        if (res && res.ok) {
          cache.put(new Request(url.origin + normalizePath(url.pathname)), res.clone()).catch(() => {});
        }
        return res;
      } catch (e) {
        return offlinePage(request, cache);
      }
    })());
    return;
  }

  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const hit = await cache.match(request);
    if (hit) return hit;
    try {
      const res = await fetch(request);
      if (res && res.ok && res.type === 'basic') cache.put(request, res.clone()).catch(() => {});
      return res;
    } catch (e) {
      const fallback = await cache.match(request, { ignoreSearch: true });
      return fallback || Response.error();
    }
  })());
});
