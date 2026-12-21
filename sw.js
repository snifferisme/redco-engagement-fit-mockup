/* REDCO Engagement Fit service worker.
   Tujuan: aplikasi bisa dipasang (installable) dan cangkangnya cepat dibuka.
   Data (Firebase/Google) TIDAK pernah dicegat atau disimpan. */
const VERSION = 'redco-v21';
const SHELL = [
  './',
  'index.html',
  'manifest.webmanifest',
  'brand/redco-logo.svg',
  'brand/redco-logo-latar-gelap.svg',
  'brand/redco-simbol.svg',
  'brand/redco-simbol-latar-gelap.svg',
  'icons/favicon.svg',
  'icons/icon-192.png',
  'icons/icon-512.png'
];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(VERSION).then(c => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k !== VERSION).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', e => {
  const req = e.request, url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== self.location.origin) return; // Firebase, Google, fonts: biarkan langsung ke jaringan

  // Halaman: jaringan dulu supaya versi baru langsung terpakai; cadangan dari cache bila offline.
  if (req.mode === 'navigate' || url.pathname.endsWith('/index.html')) {
    e.respondWith(
      fetch(req).then(res => {
        const copy = res.clone();
        caches.open(VERSION).then(c => c.put('index.html', copy));
        return res;
      }).catch(() => caches.match('index.html').then(r => r || caches.match('./')))
    );
    return;
  }

  // Aset statis (logo, ikon): cache dulu, perbarui di latar belakang.
  e.respondWith(
    caches.match(req).then(hit => {
      const net = fetch(req).then(res => {
        if (res.ok) { const copy = res.clone(); caches.open(VERSION).then(c => c.put(req, copy)); }
        return res;
      }).catch(() => hit);
      return hit || net;
    })
  );
});
