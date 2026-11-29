/* Offline support: caches the app itself (records are stored in IndexedDB) */
const CACHE = 'aimycoach-v1';
const CORE = ['./', 'index.html', 'coach.css', 'icon.svg', 'manifest.webmanifest',
  'js/app.js', 'js/config.js', 'js/core/db.js', 'js/core/ui.js', 'js/core/plan.js', 'js/core/license.js', 'js/core/ai.js',
  'js/verticals/registry.js', 'js/verticals/golf/index.js', 'js/verticals/golf/pose.js', 'js/verticals/golf/swing-metrics.js',
  'js/verticals/golf/coach-engine.js', 'js/verticals/golf/round-stats.js', 'js/verticals/golf/planner.js', 'js/verticals/golf/prompts.js',
  'js/verticals/golf/views-swing.js', 'js/verticals/golf/views-round.js', 'js/verticals/golf/views-plan.js'];

self.addEventListener('install', (e) => { e.waitUntil(caches.open(CACHE).then((c) => c.addAll(CORE)).then(() => self.skipWaiting())); });
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  // Don't touch the AI API
  if (url.hostname.endsWith('anthropic.com')) return;
  // CDN (pose estimation model and libraries) is pinned by version, so cache-first
  if (url.origin !== location.origin) {
    e.respondWith(caches.open(CACHE + '-cdn').then(async (c) => (await c.match(req)) || fetch(req).then((res) => { if (res.ok) c.put(req, res.clone()); return res; })));
    return;
  }
  // The app itself: network-first (get the latest when online, use cache when offline)
  e.respondWith(fetch(req).then((res) => { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(req, copy)); return res; }).catch(() => caches.match(req)));
});
