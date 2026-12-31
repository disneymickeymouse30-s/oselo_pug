/* PUG REVERSI Service Worker (自動生成) */
const VERSION = "1.0.0-1hsgq8q";
const PREFIX = 'pug-reversi-';
const CACHE = PREFIX + VERSION;
const PRECACHE = ["./","./assets/AchievementScreen-BmtCvOAx.js","./assets/ChallengeScreen-r80kYZED.js","./assets/CupScreen-CuJPGCsR.js","./assets/DressScreen-CoRVS4wu.js","./assets/GardenScreen-DdBq0RQF.js","./assets/IkuseiScreen-BZz57950.js","./assets/MissionScreen-BYPyX7Xe.js","./assets/ProfileScreen-8s9KRUGS.js","./assets/SettingsScreen-B6SmsXyN.js","./assets/StatsScreen-DyCztXfV.js","./assets/ZukanScreen-CfWVLOaH.js","./assets/ai.worker-Z0sWdOn8.js","./assets/conditions-C__t7bVm.js","./assets/index-Aq-8WwXG.css","./assets/index-gxL9bcgx.js","./assets/modes-jwcFbIoB.js","./favicon.svg","./icons/apple-touch-icon.png","./icons/icon-192.png","./icons/icon-512.png","./icons/icon-maskable-512.png","./icons/icon.svg","./index.html","./manifest.webmanifest"];

// no-cache：ブラウザに古い index.html が残っていても、サーバーに確かめて新しいほうを入れる（使うと古い版のままになる）
self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(PRECACHE.map((f) => new Request(f, { cache: 'no-cache' })))));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith(PREFIX) && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('message', (e) => {
  if (e.data === 'SKIP_WAITING') self.skipWaiting();
  if (e.data === 'GET_VERSION' && e.source) e.source.postMessage({ type: 'VERSION', version: VERSION });
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (req.mode === 'navigate') {
    e.respondWith(
      caches.match('./index.html', { ignoreSearch: true })
        .then((hit) => hit || fetch(req))
        .catch(() => caches.match('./', { ignoreSearch: true })),
    );
    return;
  }
  e.respondWith(
    caches.match(req, { ignoreSearch: true }).then((hit) => hit || fetch(req).then((res) => {
      if (res.ok && res.type === 'basic') {
        const copy = res.clone();
        caches.open(CACHE).then((c) => c.put(req, copy));
      }
      return res;
    })),
  );
});
