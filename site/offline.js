const scope = self.registration.scope;
const cachePrefix = `exam-quest:${scope}:`;
const cacheName = cachePrefix + 'v3';
const resources = new Set([
  './', './index.html', './style.css', './game.js', './cloud-save.js', './cloud-config.json',
  './data/questions.json', './question-types.js',
  './assets/ces-island.webp', './assets/korean-island.webp',
  './assets/chinese_history_decorative_elements.webp',
  './assets/chinese_inventions_workshop_adventure.webp',
  './assets/english-island.webp',
  './assets/floating_chinese_imperial_island.webp',
  './assets/imperial_government_district_in_motion.webp',
  './assets/mongolian_grasslands_adventure.webp',
  './assets/multicultural_silk_road_marketplace.webp',
  './assets/quest-icon.webp',
  './assets/vibrant_floating_islands_learning_map.webp',
  './assets/yuan_festival_celebration_spectacular.webp',
  './assets/yuan_imperial_palace_celebration.webp',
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
