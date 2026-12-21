// بيثبت إن التطبيق بيفتح من غير نت على البناء الحقيقي: بيتسجل service worker،
// بيتحفظ المانيفست والأيقونات والخطوط، صفحة اتزرت بتفتح من الكاش، وصفحة جديدة
// بتوري القشرة بدل صفحة خطأ من المتصفح. بيتشغل من gate-prod.sh بعد ما السيرفر يقوم.
//
//   APP=http://127.0.0.1:3100 node scripts/pwa-offline-check.mjs
//
// ملاحظة: قطع النت بيتم على الاتنين — على الصفحة وعلى الـservice worker نفسه.
// صفحة المتصفح لوحدها مش كفاية، لأن الـworker بيجيب من الشبكة في مسار تاني.
import puppeteer from 'puppeteer-core';

const APP = process.env.APP || 'http://127.0.0.1:3100';
const EMAIL = process.env.SEED_EMAIL || 'ahmed@example.com';
const PASSWORD = process.env.SEED_PASSWORD || 'study-app-2026';

const problems = [];
const step = (message) => console.log('pwa-offline: ' + message);
const fail = (message) => problems.push(message);

async function serviceWorkerSession(browser) {
  for (let attempt = 0; attempt < 50; attempt += 1) {
    const target = browser.targets().find((item) => item.type() === 'service_worker');
    if (target) {
      const session = await target.createCDPSession();
      await session.send('Network.enable');
      return session;
    }
    await new Promise((resolve) => setTimeout(resolve, 200));
  }
  return null;
}

async function setNetwork(session, offline) {
  if (!session) return;
  await session.send('Network.emulateNetworkConditions', {
    offline,
    latency: 0,
    downloadThroughput: offline ? 0 : -1,
    uploadThroughput: offline ? 0 : -1,
  });
}

const browser = await puppeteer.launch({
  executablePath: process.env.CHROME || '/usr/bin/google-chrome',
  headless: 'new',
  args: ['--no-sandbox', '--disable-gpu'],
});

try {
  const page = await browser.newPage();
  await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 2 });

  // 1) دخول
  await page.goto(APP + '/login', { waitUntil: 'networkidle2' });
  await page.type('#email', EMAIL);
  await page.type('#password', PASSWORD);
  await Promise.all([
    page.waitForNavigation({ waitUntil: 'networkidle2' }),
    page.click('button[type="submit"]'),
  ]);
  if (!page.url().endsWith('/')) fail('الدخول مش راح للرئيسية: ' + page.url());
  else step('دخلنا على الرئيسية');

  // 2) المانيفست مربوط في الصفحة وأيقوناته بتتحمّل
  const manifest = await page.evaluate(async () => {
    const link = document.querySelector('link[rel="manifest"]');
    if (!link) return { error: 'مفيش <link rel="manifest"> في الصفحة' };
    const response = await fetch(link.href);
    const data = await response.json();
    const icons = await Promise.all(
      (data.icons || []).map(async (icon) => {
        const head = await fetch(icon.src);
        return { src: icon.src, status: head.status, type: head.headers.get('content-type') };
      })
    );
    return { href: link.href, status: response.status, data, icons };
  });
  if (manifest.error) fail(manifest.error);
  else {
    if (manifest.status !== 200) fail('المانيفست بيرجع ' + manifest.status);
    if (manifest.data.display !== 'standalone') fail('display مش standalone');
    if (manifest.data.start_url !== '/') fail('start_url مش /');
    for (const icon of manifest.icons) {
      if (icon.status !== 200) fail(`أيقونة المانيفست مش بتتحمّل: ${icon.src} (${icon.status})`);
      if (!(icon.type || '').includes('png')) fail(`أيقونة مش PNG: ${icon.src}`);
    }
    step(`المانيفست متحمّل من ${manifest.href} و${manifest.icons.length} أيقونات بترجع 200`);
  }

  // 3) الـservice worker اتسجل وبيتحكم في الصفحة
  const registration = await page.evaluate(async () => {
    if (!('serviceWorker' in navigator)) return { error: 'المتصفح مش بيدعم service worker' };
    const reg = await navigator.serviceWorker.ready;
    const start = Date.now();
    while (!navigator.serviceWorker.controller && Date.now() - start < 20000) {
      await new Promise((resolve) => setTimeout(resolve, 200));
    }
    return { scope: reg.scope, active: Boolean(reg.active), controlled: Boolean(navigator.serviceWorker.controller) };
  });
  if (registration.error) fail(registration.error);
  else if (!registration.active || !registration.controlled) fail('الـservice worker مش شغال أو مش بيتحكم في الصفحة');
  else step('الـservice worker شغال ومتحكم في الصفحة (' + registration.scope + ')');

  // 4) إيه اللي اتحفظ في القشرة: الصفحة، ملفاتها، والخطوط
  const shell = await page.evaluate(async () => {
    const cache = await caches.open('pwa-v1-shell');
    const paths = (await cache.keys()).map((request) => new URL(request.url).pathname);
    return {
      hasOffline: paths.includes('/offline'),
      chunks: paths.filter((path) => path.startsWith('/_next/static/chunks')).length,
      fonts: paths.filter((path) => path.includes('/_next/static/media/')).length,
      icons: paths.filter((path) => path.startsWith('/icons/')).length,
    };
  });
  if (!shell.hasOffline) fail('قشرة /offline مش متحفظة');
  if (shell.chunks < 3) fail('ملفات القشرة مش متحفظة (' + shell.chunks + ' ملف)');
  if (shell.fonts < 2) fail('خطوط القشرة مش متحفظة (' + shell.fonts + ' خط)');
  if (shell.icons < 2) fail('أيقونات القشرة مش متحفظة');
  if (!problems.length) step(`القشرة محفوظة: ${shell.chunks} ملف + ${shell.fonts} خط + ${shell.icons} أيقونة`);

  // 5) صفحة المكتبة اتفتحت مرة وانت متصل، فلازم تتفتح من الكاش بعد كده
  await page.goto(APP + '/library', { waitUntil: 'networkidle2' });
  const onlineLibrary = await page.evaluate(() => document.body.textContent);
  if (!onlineLibrary.includes('المكتبة')) fail('صفحة المكتبة مش ظاهرة وانت متصل');

  // 6) النت اتقطع فعلًا (الصفحة والـservice worker)
  const worker = await serviceWorkerSession(browser);
  if (!worker) fail('مش لاقيين الـservice worker عشان نقطع عنه النت');
  await setNetwork(worker, true);
  await page.setOfflineMode(true);

  await page.reload({ waitUntil: 'domcontentloaded' });
  const cached = await page.evaluate(() => ({
    text: document.body.textContent,
    bg: getComputedStyle(document.body).backgroundColor,
    fromSW: performance.getEntriesByType('navigation')[0]?.transferSize === 0,
  }));
  if (!cached.text.includes('المكتبة')) fail('المكتبة اللي اتزرت مش بتفتح من غير نت');
  else if (cached.text.includes('مفيش نت دلوقتي')) fail('المكتبة رجعت قشرة «مفيش نت» بدل الصفحة المحفوظة');
  else step('المكتبة المحفوظة فتحت من الكاش والنت مقطوع');
  if (cached.bg !== 'rgb(251, 248, 243)') fail('الستايل مش متحمّل من الكاش (الخلفية ' + cached.bg + ')');

  // 7) صفحة عمرها ما اتفتحت: القشرة، مش صفحة خطأ
  await page.goto(APP + '/plan?probe=' + Date.now(), { waitUntil: 'domcontentloaded' });
  const offlineShell = await page.evaluate(() => ({
    title: document.title,
    text: document.body.textContent,
    dock: Boolean(document.querySelector('nav.dock')),
    tabs: Array.from(document.querySelectorAll('nav.dock a')).map((anchor) => anchor.textContent.trim()),
    bg: getComputedStyle(document.body).backgroundColor,
    icon: (() => {
      const img = document.querySelector('img.app-icon');
      return img ? img.complete && img.naturalWidth > 0 : false;
    })(),
    fontFamily: getComputedStyle(document.body).fontFamily,
  }));
  if (!offlineShell.text.includes('مفيش نت دلوقتي')) fail('الصفحة اللي مش محفوظة مش بتوري قشرة «مفيش نت»');
  if (!offlineShell.dock || offlineShell.tabs.length !== 4) fail('القشرة مش فيها دوك التطبيق');
  if (!offlineShell.icon) fail('أيقونة القشرة مش متحمّلة من الكاش');
  if (offlineShell.bg !== 'rgb(251, 248, 243)') fail('ستايل القشرة مش متحمّل (' + offlineShell.bg + ')');
  if (offlineShell.text.length < 80) fail('القشرة فاضية تقريبًا');
  if (/ERR_INTERNET_DISCONNECTED|This site can’t be reached/.test(offlineShell.text)) fail('ظهرت صفحة خطأ من المتصفح');
  if (!problems.length) {
    step(`القشرة فتحت من غير نت: «${offlineShell.text.trim().slice(0, 20)}…» ودوك بـ${offlineShell.tabs.length} تابات`);
  }

  // 8) النت رجع: التطبيق شغال عادي
  await page.setOfflineMode(false);
  await setNetwork(worker, false);
  await page.goto(APP + '/', { waitUntil: 'networkidle2' });
  const back = await page.evaluate(() => document.body.textContent);
  if (!back.includes('أهلاً')) fail('التطبيق مش رجع طبيعي بعد ما النت رجع');
  else step('النت رجع والتطبيق شغال');
} finally {
  await browser.close();
}

if (problems.length) {
  console.error('pwa-offline: ' + problems.length + ' مشكلة');
  for (const problem of problems) console.error('  - ' + problem);
  process.exit(1);
}
console.log('pwa-offline: ok — التطبيق بيفتح من غير نت بقشرة كاملة');
