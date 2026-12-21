/* eslint-disable no-restricted-globals */
// الـservice worker: بيخلي التطبيق يفتح من غير نت بدل صفحة خطأ من المتصفح.
//
// إيه اللي بيتحفظ:
// 1) القشرة /offline وكل ملفاتها (CSS وJS والخطوط) أول ما التطبيق يتسطّب.
// 2) أي صفحة بتتفتح وانت متصل — نسخة منها بتتحفظ، فبترجع تفتح من غير نت.
// 3) ملفات البناء الثابتة (_next/static) والأيقونات: بتتخدم من الكاش الأول.
// اللي مش بيتحفظ: أي حاجة محتاجة السيرفر (رفع، قراءة صفحات، تسجيل دخول، أي POST).

const VERSION = 'pwa-v1';
const SHELL_URL = '/offline';
const SHELL_CACHE = VERSION + '-shell';
const PAGE_CACHE = VERSION + '-pages';
const ASSET_CACHE = VERSION + '-assets';
const KEEP_CACHES = [SHELL_CACHE, PAGE_CACHE, ASSET_CACHE];

const PRECACHE = [
  '/manifest.webmanifest',
  '/icons/icon-192.png',
  '/icons/icon-512.png',
  '/icons/apple-touch-icon.png',
  '/icons/favicon-32.png',
];

const MAX_PAGES = 24;

// آخر حل: لو القشرة نفسها مش في الكاش لأي سبب، ده بيظهر بدل صفحة المتصفح
const FALLBACK = `<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>مفيش نت</title>
<style>body{margin:0;min-height:100vh;display:grid;place-items:center;background:#FBF8F3;color:#0D0E10;
font-family:system-ui,-apple-system,"Segoe UI",sans-serif;padding:24px;text-align:center}
h1{font-size:22px;margin:0 0 8px}p{margin:0;color:#5F6167;line-height:1.8;font-size:15px}</style></head>
<body><div><h1>مفيش نت دلوقتي</h1><p>افتح التطبيق تاني لما النت يرجع.</p></div></body></html>`;

self.addEventListener('install', (event) => {
  event.waitUntil(
    cacheShell()
      .then(() => self.skipWaiting())
      .catch(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const names = await caches.keys();
      await Promise.all(names.filter((name) => !KEEP_CACHES.includes(name)).map((name) => caches.delete(name)));
      await self.clients.claim();
    })()
  );
});

self.addEventListener('message', (event) => {
  if (event.data === 'skip-waiting') self.skipWaiting();
});

async function cacheShell() {
  const cache = await caches.open(SHELL_CACHE);
  await Promise.all(PRECACHE.map((url) => cache.add(url).catch(() => {})));

  const response = await fetch(SHELL_URL, { cache: 'reload', credentials: 'same-origin' });
  if (!response || !response.ok) throw new Error('shell fetch failed');
  const html = await response.clone().text();
  await cache.put(SHELL_URL, response);

  // كل ملفات البناء اللي الصفحة بتحتاجها عشان تشتغل من غير نت
  const assets = new Set();
  for (const match of html.matchAll(/(?:src|href)="(\/_next\/[^"]+)"/g)) {
    assets.add(match[1].replace(/&amp;/g, '&'));
  }
  await Promise.all([...assets].map((url) => cache.add(url).catch(() => {})));

  // الخطوط اللي جوه ملفات الـCSS (next/font بيخدمها من /_next/static/media،
  // ومكتوبة في الـCSS بمسار نسبي زي ../media/x.woff2)
  const fonts = new Set();
  for (const url of assets) {
    if (!url.endsWith('.css')) continue;
    const stored = await cache.match(url);
    if (!stored) continue;
    const css = await stored.text();
    for (const match of css.matchAll(/url\(["']?([^)"']+\.woff2?)["']?\)/g)) {
      fonts.add(new URL(match[1], new URL(url, self.location.origin)).href);
    }
  }
  await Promise.all([...fonts].map((url) => cache.add(url).catch(() => {})));
}

async function trimPages(cache) {
  const keys = await cache.keys();
  if (keys.length <= MAX_PAGES) return;
  await Promise.all(keys.slice(0, keys.length - MAX_PAGES).map((key) => cache.delete(key)));
}

async function cacheFirst(request, cacheName) {
  const cache = await caches.open(cacheName);
  const cached = (await cache.match(request)) || (await (await caches.open(SHELL_CACHE)).match(request));
  if (cached) return cached;
  try {
    const response = await fetch(request);
    if (response && response.ok) cache.put(request, response.clone());
    return response;
  } catch (error) {
    return Response.error();
  }
}

async function navigationResponse(request) {
  const pages = await caches.open(PAGE_CACHE);
  try {
    const response = await fetch(request);
    if (response && response.ok && response.type === 'basic') {
      await pages.put(request, response.clone());
      await trimPages(pages);
    }
    return response;
  } catch (error) {
    const cached = await pages.match(request);
    if (cached) return cached;
    const shell = await caches.open(SHELL_CACHE);
    const offline = await shell.match(SHELL_URL);
    if (offline) return offline;
    return new Response(FALLBACK, {
      status: 200,
      headers: { 'Content-Type': 'text/html; charset=utf-8' },
    });
  }
}

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  if (request.mode === 'navigate') {
    event.respondWith(navigationResponse(request));
    return;
  }

  if (
    url.pathname.startsWith('/_next/static/') ||
    url.pathname.startsWith('/icons/') ||
    url.pathname === '/manifest.webmanifest'
  ) {
    event.respondWith(cacheFirst(request, ASSET_CACHE));
  }
});
