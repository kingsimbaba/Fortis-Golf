const CACHE = 'fortis-golf-2026-12-15-player-tee-order';

const ASSETS = [
  '/index.html',
  '/scripts/weather.js?v=2026.12.07.01',
  '/styles/weather.css?v=2026.12.07.01',
  '/scripts/error-monitor.js?v=2026.12.02.03',
  '/scripts/sync-status.js?v=2026.12.02.02',
  '/scripts/backup-validation.js?v=2026.12.02.02',
  '/scripts/reliable-save.js?v=2026.12.10.03',
  '/scripts/round-security.js?v=2026.12.02.01',
  '/scripts/incremental-sync.js?v=2026.12.01.01',
  '/scripts/high-low.js?v=2026.12.10.03',
  '/scripts/high-low-ui.js?v=2026.12.15.05',
  '/scripts/spectator-scores.js?v=2026.12.15.01',
  '/scripts/game-modes.js?v=2026.12.10.03',
  '/scripts/personal-round-amounts.js?v=2026.11.01.07',
  '/styles/personal-round-amounts.css?v=2026.11.01.07',
  '/scripts/peoria.js?v=2026.10.26.05',
  '/scripts/peoria-ui.js?v=2026.10.26.05',
  '/styles/peoria.css?v=2026.10.26.05',
  '/scripts/vegas.js?v=2026.12.01.01',
  '/scripts/cross-group.js?v=2026.10.24.02',
  '/scripts/tournament.js?v=2026.10.24.02',
  '/styles/fortis-design.css?v=2026.10.03.02',
  '/scripts/course-photos.js?v=2026.10.03.02',
  '/manifest.webmanifest',
  '/icon-192.png',
  '/icon-512.png',
  '/apple-touch-icon.png'
];

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);

    for (const asset of ASSETS) {
      try {
        const response = await fetch(asset, { cache: 'reload' });

        if (response.ok) {
          await cache.put(asset, response.clone());
        }
      } catch (err) {
        console.log('Precache failed:', asset);
      }
    }

    self.skipWaiting();
  })());
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {

    // Delete ALL previous caches
    const keys = await caches.keys();

    await Promise.all(
      keys
        .filter(key => key !== CACHE)
        .map(key => caches.delete(key))
    );

    await self.clients.claim();

    const clients = await self.clients.matchAll({
      includeUncontrolled: true,
      type: 'window'
    });

    clients.forEach(client => {
      client.postMessage({
        type: 'FORTIS_UPDATE_READY'
      });
    });

  })());
});

self.addEventListener('message', event => {

  if (event.data?.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }

});

self.addEventListener('fetch', event => {

  const request = event.request;
  const url = new URL(request.url);

  if (request.method !== 'GET')
    return;

  if (url.pathname.startsWith('/api/'))
    return;

  // Authenticated database responses must never survive in the shared offline cache.
  if (url.pathname.startsWith('/rest/v1/') || url.pathname.startsWith('/auth/v1/')) return;

  // Private user-uploaded course images stay out of the offline cache.
  if (url.pathname.startsWith('/storage/v1/')) return;

  // Never cache videos
  if (
    url.pathname.endsWith('.mp4') ||
    request.headers.has('range')
  ) {
    event.respondWith(
      fetch(request, {
        cache: 'no-store'
      })
    );
    return;
  }

  // ALWAYS get newest HTML
  if (
    request.mode === 'navigate' ||
    url.pathname === '/' ||
    url.pathname === '/index.html'
  ) {

    event.respondWith((async () => {

      try {

        const response = await fetch(request, {
          cache: 'no-store'
        });

        if (response.ok) {

          const cache = await caches.open(CACHE);

          await cache.put('/index.html', response.clone());

        }

        return response;

      } catch (err) {

        return (
          await caches.match('/index.html')
        ) || Response.error();

      }

    })());

    return;

  }

  // Static assets: stale while revalidate
  event.respondWith((async () => {

    const cached = await caches.match(request);

    const network = fetch(request, {
      cache: 'no-cache'
    }).then(async response => {

      if (response.ok && response.status === 200) {

        const cache = await caches.open(CACHE);

        cache.put(request, response.clone());

      }

      return response;

    }).catch(() => null);

    if (cached) {

      event.waitUntil(network);

      return cached;

    }

    return (await network) || Response.error();

  })());

});

