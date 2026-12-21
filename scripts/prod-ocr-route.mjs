// نداء حقيقي لمسار الـOCR على سيرفر البناء (next start)، بنفس اللي بيحصل على فيرسل:
// دخول، POST للمسار على المحاضرة الممسوحة، والتأكد إنه رجّع صفحات، وإن النداء التاني بيكمّل.
import fs from 'node:fs';
import puppeteer from 'puppeteer-core';

const APP = process.env.APP || 'http://127.0.0.1:3100';
const gate = JSON.parse(fs.readFileSync('/tmp/gate-state.json', 'utf8'));
const EMAIL = process.env.SEED_EMAIL || 'ahmed@example.com';
const PASSWORD = process.env.SEED_PASSWORD || 'study-app-2026';
const id = gate.ocrId;

const browser = await puppeteer.launch({
  executablePath: '/usr/bin/google-chrome',
  headless: 'new',
  args: ['--no-sandbox', '--disable-dev-shm-usage'],
});
const page = await browser.newPage();
await page.setViewport({ width: 1280, height: 900 });

await page.goto(APP + '/login', { waitUntil: 'networkidle2' });
await page.type('input[name="email"]', EMAIL);
await page.type('input[name="password"]', PASSWORD);
await Promise.all([page.waitForNavigation({ waitUntil: 'networkidle2', timeout: 30000 }), page.click('button[type="submit"]')]);

async function callOcr(chunk) {
  return page.evaluate(
    async (sourceId, chunkSize) => {
      const res = await fetch('/api/sources/' + sourceId + '/ocr', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ chunk: chunkSize }),
      });
      return { status: res.status, body: await res.json().catch(() => null) };
    },
    id,
    chunk,
  );
}

const first = await callOcr(2);
console.log('route #1', JSON.stringify(first));
const second = await callOcr(2);
console.log('route #2', JSON.stringify(second));

let failed = false;
const need = (cond, message) => {
  if (!cond) {
    console.error('FAIL: ' + message);
    failed = true;
  }
};

need(first.status === 200, 'النداء الأول رجّع ' + first.status + ' مش 200');
need(first.body && first.body.ok === true, 'النداء الأول مش ok');
need(first.body && first.body.read >= 1, 'النداء الأول مقراش ولا صفحة');
need(first.body && first.body.pageCount === 5, 'عدد الصفحات ' + (first.body && first.body.pageCount) + ' مش 5');
need(second.status === 200, 'النداء التاني رجّع ' + second.status + ' مش 200');
need(second.body && second.body.cursor > (first.body ? first.body.cursor : 0), 'المؤشر ماتقدمش في النداء التاني');
need(
  first.body && second.body && first.body.read + second.body.read <= 5,
  'القراءة كررت صفحات: ' + (first.body && first.body.read) + ' + ' + (second.body && second.body.read),
);
need(
  second.body && second.body.remaining < first.body.remaining,
  'الفاضل ماتقلش: ' + (first.body && first.body.remaining) + ' → ' + (second.body && second.body.remaining),
);

await browser.close();
if (failed) process.exit(1);
console.log('route ok — النداء الأول قرا ' + first.body.read + '، التاني قرا ' + second.body.read + '، فاضل ' + second.body.remaining + '، والمؤشر ' + second.body.cursor);
process.exit(0);
