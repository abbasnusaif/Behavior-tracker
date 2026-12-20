/* متابع السلوك: يخلي التطبيق يفتح بدون نت، ويجيب آخر نسخة لما يكون فيه نت */
const CACHE = 'bt-v26';
const SHELL = ['./', './index.html', './manifest.webmanifest', './icon-192.png', './icon-512.png', './emblem.png'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL.map((u) => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});

// يجرب النت أول (بحد أقصى ثانيتين ونص)، وإذا ما فيه نت يفتح النسخة المحفوظة
function networkFirst(req, c) {
  return new Promise((resolve) => {
    let done = false;
    const fallback = () => c.match(req, { ignoreSearch: true }).then((hit) => hit || c.match('./index.html'));
    const t = setTimeout(() => { if (!done) { done = true; fallback().then(resolve); } }, 2500);
    fetch(req, { cache: 'no-cache' }).then((res) => {
      if (res.ok) c.put(req, res.clone());
      if (!done) { done = true; clearTimeout(t); resolve(res); }
    }).catch(() => { if (!done) { done = true; clearTimeout(t); fallback().then(resolve); } });
  });
}

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  // البيانات من Google Sheets: دايمًا من النت، ما تنحفظ هنا
  if (/script\.google(usercontent)?\.com$/.test(url.hostname)) return;
  // الخط: من الحفظ أول
  if (/fonts\.(googleapis|gstatic)\.com$/.test(url.hostname)) {
    e.respondWith(caches.open(CACHE).then((c) => c.match(req).then((hit) => hit || fetch(req).then((res) => { c.put(req, res.clone()); return res; }).catch(() => hit))));
    return;
  }
  if (url.origin !== self.location.origin) return;
  // صفحة التطبيق: من النت أول عشان التحديثات تطلع على طول
  if (req.mode === 'navigate' || url.pathname.endsWith('.html') || url.pathname.endsWith('/')) {
    e.respondWith(caches.open(CACHE).then((c) => networkFirst(req, c)));
    return;
  }
  // الأيقونات وباقي الملفات: من الحفظ، وتتحدّث بالخلفية
  e.respondWith(caches.open(CACHE).then((c) => c.match(req, { ignoreSearch: true }).then((hit) => {
    const net = fetch(req, { cache: 'no-cache' }).then((res) => { if (res.ok) c.put(req, res.clone()); return res; }).catch(() => hit);
    return hit || net;
  })));
});
