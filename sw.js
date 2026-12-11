/* কান্দাপাড়া স্কুল — Service Worker
   নিয়ম: পেজ সবসময় আগে নেটওয়ার্ক থেকে (যাতে অ্যাডমিনের নতুন তথ্য দেখায়), নেট না থাকলে ক্যাশ থেকে।
   Firebase/ডাটাবেস রিকোয়েস্ট কখনো ক্যাশ হয় না। */
const VERSION = 'v1';
const CACHE = 'knnss-' + VERSION;
const PRECACHE = ['/', '/offline.html', '/shared.js', '/manifest.webmanifest',
                  '/icons/icon-192.png', '/icons/icon-512.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(PRECACHE)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys().then(keys => Promise.all(keys.filter(k => k.startsWith('knnss-') && k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);

  // ডাটাবেস / Auth কল — সরাসরি নেটওয়ার্ক, ক্যাশ নয়
  if (/firebaseio\.com|firebasedatabase\.app|googleapis\.com\/(identitytoolkit|securetoken)/.test(url.hostname + url.pathname)) return;

  // পেজ নেভিগেশন: network-first
  if (req.mode === 'navigate') {
    e.respondWith(
      fetch(req).then(res => {
        const copy = res.clone();
        caches.open(CACHE).then(c => c.put(req, copy));
        return res;
      }).catch(() => caches.match(req).then(r => r || caches.match('/') ).then(r => r || caches.match('/offline.html')))
    );
    return;
  }

  // নিজের সাইটের ফাইল (shared.js ইত্যাদি): network-first, যাতে আপডেট সাথে সাথে আসে
  if (url.origin === location.origin) {
    e.respondWith(
      fetch(req).then(res => {
        if (res && res.status === 200) { const copy = res.clone(); caches.open(CACHE).then(c => c.put(req, copy)); }
        return res;
      }).catch(() => caches.match(req))
    );
    return;
  }

  // বাইরের ফাইল (ফন্ট, Tailwind, Firebase SDK): stale-while-revalidate
  e.respondWith(
    caches.match(req).then(cached => {
      const net = fetch(req).then(res => {
        if (res && (res.status === 200 || res.type === 'opaque')) {
          const copy = res.clone();
          caches.open(CACHE).then(c => c.put(req, copy));
        }
        return res;
      }).catch(() => cached);
      return cached || net;
    })
  );
});
