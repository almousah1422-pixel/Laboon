/* Build stamps this revision. Never cache the app shell, games, or user data. */
const REVISION = '__LABOON_PWA_REVISION__';
const CACHE = 'laboon-pwa-offline-' + REVISION;
const OFFLINE = '/offline.html';
self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const response = await fetch(OFFLINE, {cache: 'reload', credentials: 'omit'});
    if (!response.ok || !response.headers.get('Content-Type')?.includes('text/html')) throw Error('Offline page unavailable');
    await (await caches.open(CACHE)).put(OFFLINE, response);
  })());
  // No skipWaiting: updates must never replace a worker during an active match.
});
self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    for (const key of await caches.keys()) {
      if (key.startsWith('laboon-pwa-offline-') && key !== CACHE) await caches.delete(key);
    }
    // Do not claim or reload existing tabs. The next navigation gets this worker.
  })());
});
self.addEventListener('fetch', event => {
  const request = event.request;
  const url = new URL(request.url);
  // Auth, API, Firestore, Storage, assets, game requests and non-GET traffic pass
  // through unchanged. No response from them is ever added to Cache Storage.
  if (request.method !== 'GET' || request.mode !== 'navigate' || url.origin !== self.location.origin) return;
  // Firebase authentication helpers must retain their exact network semantics.
  if (url.pathname.startsWith('/__/')) return;
  event.respondWith((async () => {
    try {
      return await fetch(request, {cache: 'no-store'});
    } catch {
      const offline = await (await caches.open(CACHE)).match(OFFLINE);
      return offline || new Response('انقطع الاتصال بالإنترنت. أعد المحاولة عند عودة الاتصال.', {
        status: 503, headers: {'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store'}
      });
    }
  })());
});
