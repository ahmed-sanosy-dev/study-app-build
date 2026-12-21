// لقطات المرحلة 4: التطبيق مسطّب على شاشة موبايل، شاشة التسطيب، القشرة من غير نت،
// والمكتبة المحفوظة من غير نت، والأيقونة على حجم الشاشة الحقيقي.
//
//   node scripts/pwa-shots.mjs        (بيحتاج السيرفر شغال على 3100)
import fs from 'node:fs';
import path from 'node:path';
import puppeteer from 'puppeteer-core';

const APP = process.env.APP || 'http://127.0.0.1:3100';
const EMAIL = process.env.SEED_EMAIL || 'ahmed@example.com';
const PASSWORD = process.env.SEED_PASSWORD || 'study-app-2026';
const OUT = process.env.OUT || '/downloads/pwa-shots';

fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(OUT, { recursive: true });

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

const browser = await puppeteer.launch({
  executablePath: process.env.CHROME || '/usr/bin/google-chrome',
  headless: 'new',
  args: ['--no-sandbox', '--disable-gpu', '--hide-scrollbars', '--font-render-hinting=none'],
});

const page = await browser.newPage();
await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 3, isMobile: true, hasTouch: true });
// زي ما التطبيق بيفتح مسطّب: من غير شريط متصفح
const cdp = await page.createCDPSession();
await cdp.send('Emulation.setEmulatedMedia', { features: [{ name: 'display-mode', value: 'standalone' }] });

await page.goto(APP + '/login', { waitUntil: 'networkidle2' });
await page.type('#email', EMAIL);
await page.type('#password', PASSWORD);
await Promise.all([page.waitForNavigation({ waitUntil: 'networkidle2' }), page.click('button[type="submit"]')]);
await page.evaluate(async () => {
  await navigator.serviceWorker.ready;
});
await new Promise((resolve) => setTimeout(resolve, 1500));

await page.goto(APP + '/', { waitUntil: 'networkidle2' });
await page.screenshot({ path: path.join(OUT, '1-installed-home.png') });

// شاشة التسطيب
await page.goto(APP + '/settings', { waitUntil: 'networkidle2' });
const installHeading = await page.evaluateHandle(() =>
  Array.from(document.querySelectorAll('h2')).find((heading) => heading.textContent.includes('سطّب التطبيق'))
);
if (installHeading && installHeading.asElement()) {
  await installHeading.asElement().scrollIntoView();
  await new Promise((resolve) => setTimeout(resolve, 400));
}
await page.screenshot({ path: path.join(OUT, '2-install-instructions.png') });
const sectionText = await page.evaluate(() => document.body.innerText);

// المكتبة وانت متصل (بتتحفظ)
await page.goto(APP + '/library', { waitUntil: 'networkidle2' });
await page.screenshot({ path: path.join(OUT, '3-library-online.png') });

// النت اتقطع: نفس المكتبة من الكاش
const worker = await serviceWorkerSession(browser);
if (worker) {
  await worker.send('Network.emulateNetworkConditions', {
    offline: true,
    latency: 0,
    downloadThroughput: 0,
    uploadThroughput: 0,
  });
}
await page.setOfflineMode(true);
await page.reload({ waitUntil: 'domcontentloaded' });
await new Promise((resolve) => setTimeout(resolve, 400));
await page.screenshot({ path: path.join(OUT, '4-library-offline-cached.png') });

// صفحة مش محفوظة: القشرة
await page.goto(APP + '/plan?probe=' + Date.now(), { waitUntil: 'domcontentloaded' });
await new Promise((resolve) => setTimeout(resolve, 400));
await page.screenshot({ path: path.join(OUT, '5-offline-shell.png') });
const shellText = await page.evaluate(() => document.body.innerText);

await page.setOfflineMode(false);
if (worker) {
  await worker.send('Network.emulateNetworkConditions', {
    offline: false,
    latency: 0,
    downloadThroughput: -1,
    uploadThroughput: -1,
  });
}

// الأيقونة على حجم الشاشة الحقيقي: 60 بكسل جوه شبكة زي شاشة الآيفون، وكمان 40 و120
const icon = fs.readFileSync(path.join(process.cwd(), 'public/icons/icon-512.png')).toString('base64');
const maskable = fs.readFileSync(path.join(process.cwd(), 'public/icons/maskable-512.png')).toString('base64');
const sheet = await browser.newPage();
await sheet.setViewport({ width: 420, height: 300, deviceScaleFactor: 3 });
await sheet.setContent(
  `<html dir="rtl"><head><meta charset="utf-8"><style>
   body{margin:0;background:#FBF8F3;color:#0D0E10;font-family:system-ui,sans-serif;padding:18px}
   .home{display:grid;grid-template-columns:repeat(4,1fr);gap:22px 10px;justify-items:center;padding:6px 0 14px}
   .app{display:flex;flex-direction:column;align-items:center;gap:6px}
   .icon{width:60px;height:60px;border-radius:14px;background:url(data:image/png;base64,${icon}) center/cover;box-shadow:0 6px 14px rgba(63,45,25,.18)}
   .lbl{font-size:11px;color:#0D0E10;font-weight:500}
   .row{display:flex;align-items:flex-end;gap:22px;padding-top:10px;border-top:1px solid #E4DED2;margin-top:6px}
   .cell{display:flex;flex-direction:column;align-items:center;gap:6px}
   .cell span{font-size:10px;color:#6F6A60}
   .sq{border-radius:0;background-image:url(data:image/png;base64,${maskable});background-size:cover}
   </style></head><body>
   <div class="home">
     <div class="app"><div class="icon"></div><div class="lbl">المذاكرة</div></div>
     <div class="app"><div class="icon" style="filter:grayscale(.15)"></div><div class="lbl">المذاكرة</div></div>
   </div>
   <div class="row">
     <div class="cell"><div class="icon" style="width:40px;height:40px;border-radius:9px"></div><span>40</span></div>
     <div class="cell"><div class="icon"></div><span>60</span></div>
     <div class="cell"><div class="icon" style="width:120px;height:120px;border-radius:28px"></div><span>120</span></div>
     <div class="cell"><div class="icon sq" style="border-radius:50%"></div><span>دائري</span></div>
   </div></body></html>`,
  { waitUntil: 'load' }
);
await sheet.screenshot({ path: path.join(OUT, '6-icon-sizes.png') });

await browser.close();

console.log('install section:', sectionText.includes('سطّب التطبيق على الشاشة') ? 'موجودة' : 'مش موجودة');
console.log('offline shell:', shellText.split('\n').slice(0, 3).join(' | '));
console.log('shots in ' + OUT);
