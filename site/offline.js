import { artworkFiles } from './artwork.js';

const scope = self.registration.scope;
const cachePrefix = `exam-quest:${scope}:`;
const cacheName = cachePrefix + 'hd-art-v3';
const resources = new Set([
  './', './index.html', './style.css', './game.js', './cloud-save.js', './cloud-config.json',
  './data/questions.json', './question-types.js',
  './artwork.js', ...artworkFiles,
].map(path => new URL(path, scope).href));

self.addEventListener('install', event => {
  event.waitUntil(caches.open(cacheName).then(cache => cache.addAll([...resources])));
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
  if (request.method !== 'GET' || !resources.has(url.href)) return;
  event.respondWith((async () => {
    const cache = await caches.open(cacheName);
    let response;
    try {
      response = await fetch(request);
    } catch {
      return (await cache.match(url.href)) ?? Response.error();
    }
    if (response.ok) await cache.put(url.href, response.clone());
    return response;
  })());
});
