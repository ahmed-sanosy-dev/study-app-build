// بيبني عيّنة "مسح" من صفحة HTML بنص معروف، عشان نقيس دقة القراءة على أرضية حقيقية.
// الصفحة بتترندر في كروم بلا واجهة، والنص المعروف بيتقرا من نفس الصفحة، وبعدها
// بنصغّر الصورة ونبلّورها شوية عشان تشبه مسح حقيقي مش رندر نضيف.
import fs from 'node:fs';
import path from 'node:path';
import puppeteer from 'puppeteer-core';

const dir = path.join(process.cwd(), 'bench');
const browser = await puppeteer.launch({
  executablePath: '/usr/bin/google-chrome',
  headless: 'new',
  args: ['--no-sandbox', '--disable-dev-shm-usage'],
});
const page = await browser.newPage();
await page.setViewport({ width: 1240, height: 1754, deviceScaleFactor: 2 });
await page.goto('file://' + path.join(dir, 'page.html'), { waitUntil: 'networkidle0' });
const text = await page.evaluate(() => document.querySelector('.page').innerText);
const el = await page.$('.page');
await el.screenshot({ path: path.join(dir, 'raw.png') });
await browser.close();

fs.writeFileSync(path.join(dir, 'gt.txt'), text.trim() + '\n');
console.log('raw.png + gt.txt written');
process.exit(0);
