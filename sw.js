// 離線快取：第一次打開時把整個遊戲存在手機上，之後沒網路也能玩。
// 策略：先拿快取（立刻開），同時在背景向伺服器要新版，下次打開就是新版。
const CACHE = 'lanternhand-v7';
const FILES = [
  './',
  'index.html',
  'style.css',
  'manifest.json',
  'js/data.js',
  'js/engine.js',
  'js/audio.js',
  'js/fx.js',
  'js/ui.js',
  'icons/icon-180.png',
  'icons/icon-192.png',
  'icons/icon-512.png',
];

self.addEventListener('install', (e) => {
  e.waitUntil(
    caches
      .open(CACHE)
      .then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: 'reload' }))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('lanternhand-') && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  // 主畫面捷徑可能帶不同網址，都當成首頁
  const key = req.mode === 'navigate' ? 'index.html' : req;
  e.respondWith(
    caches.open(CACHE).then(async (cache) => {
      const cached = await cache.match(key, { ignoreSearch: true });
      const update = fetch(req, { cache: 'no-cache' })
        .then((res) => {
          if (res.ok) cache.put(key, res.clone());
          return res;
        })
        .catch(() => null);
      if (cached) {
        e.waitUntil(update);
        return cached;
      }
      return (await update) || new Response('離線中，而且這個檔案還沒存到手機上', { status: 503 });
    })
  );
});
