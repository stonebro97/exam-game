import { artworkFiles } from './artwork.js';

const scope = self.registration.scope;
const cachePrefix = `exam-quest:${scope}:`;
const cacheName = cachePrefix + 'science-visual-v1';
const bankUrl = new URL('./data/questions.json', scope).href;
const resources = new Set([
  './', './index.html', './style.css', './game.js', './practice-session.js', './cloud-save.js', './cloud-config.json',
  './data/questions.json', './data/korean-subunits.json', './question-types.js', './science-visual.js',
  './assets/science/cells-aiding.svg',
  './assets/science/cells-opposing.svg',
  './assets/science/meter-apparatus.svg',
  './assets/science/meter-correct.svg',
  './assets/science/meter-series.svg',
  './assets/science/meter-swapped.svg',
  './assets/science/parallel-two-lamps.svg',
  './assets/science/series-current.svg',
  './assets/science/series-three-meters.svg',
  './assets/science/series-two-lamps.svg',
  './assets/science/variable-slider.svg',
  './artwork.js', ...artworkFiles,
].map(path => new URL(path, scope).href));

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(cacheName);
    await cache.addAll([...resources].map(url => url === bankUrl ? new Request(url, { cache: 'no-store' }) : url));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    for (const name of await caches.keys()) {
      if (name.startsWith(cachePrefix) && name !== cacheName) await caches.delete(name);
    }
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', event => {
  const request = event.request;
  const url = new URL(request.url);
  url.hash = '';
  const hostedDiagram = url.href.startsWith(new URL('./assets/science/', scope).href) &&
    /^[a-z0-9_-]+\.svg$/i.test(url.pathname.split('/').at(-1));
  if (request.method !== 'GET' || !(resources.has(url.href) || hostedDiagram)) return;
  event.respondWith((async () => {
    const cache = await caches.open(cacheName);
    let response;
    try {
      response = (url.href === bankUrl || url.href.endsWith('/data/korean-subunits.json'))
        ? await fetch(request, { cache: 'no-store' })
        : await fetch(request);
    } catch {
      return (await cache.match(url.href)) ?? Response.error();
    }
    if (response.ok) await cache.put(url.href, response.clone());
    return response;
  })());
});
