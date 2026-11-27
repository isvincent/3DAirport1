/* Service Worker — 離線快取（App Shell）
 * 更新程式後請把 VERSION 加一，使用者下次開啟就會取得新版。
 * Azure 語音請求（跨網域）一律不經過快取，金鑰也不會被存下來。 */
const VERSION = 'airport3d-v9.0.0';
const SHELL = [
  './',
  './index.html',
  './manifest.webmanifest',
  './css/style.css',
  './js/lib/three.min.js',
  './js/lib/OrbitControls.js',
  './js/lib/Tone.min.js',
  './js/tts.js',
  './js/app.js',
  './js/pwa.js',
  './icons/favicon.svg',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/icon-maskable-512.png',
  './icons/apple-touch-icon.png'
];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(VERSION).then(c => c.addAll(SHELL)));
});

self.addEventListener('activate', e => {
  e.waitUntil((async () => {
    const keys = await caches.keys();
    // 保留語音快取（airport3d-tts-*），刪除舊版 App Shell
    await Promise.all(keys.filter(k => k !== VERSION && !k.startsWith('airport3d-tts')).map(k => caches.delete(k)));
    await self.clients.claim();
  })());
});

self.addEventListener('message', e => {
  if (e.data === 'skipWaiting') self.skipWaiting();
});

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== location.origin) return;           // Azure 等外部請求直接放行
  if (url.pathname.includes('/__tts/')) return;          // 語音快取由 tts.js 自行管理

  // 頁面：網路優先（取得最新版），失敗時用快取
  if (req.mode === 'navigate') {
    e.respondWith(fetch(req).then(res => {
      const copy = res.clone(); caches.open(VERSION).then(c => c.put('./index.html', copy));
      return res;
    }).catch(() => caches.match('./index.html')));
    return;
  }
  // 靜態資源：快取優先，背景更新
  e.respondWith(caches.match(req, { ignoreSearch: true }).then(hit => {
    const net = fetch(req).then(res => {
      if (res && res.ok) { const copy = res.clone(); caches.open(VERSION).then(c => c.put(req, copy)); }
      return res;
    }).catch(() => hit);
    return hit || net;
  }));
});
