// بيولّد مجموعة أيقونات التطبيق (PNG حقيقية) من رسم واحد في assets/icon-art.mjs.
// الرندر بـChrome نفسه، فالناتج مضبوط بالبكسل، والحرف بيتوسّط بصريًا قبل التصوير.
//
//   node scripts/pwa-icons.mjs
import fs from 'node:fs';
import path from 'node:path';
import puppeteer from 'puppeteer-core';
import { iconSvg } from '../assets/icon-art.mjs';

const OUT = path.join(process.cwd(), 'public', 'icons');
fs.mkdirSync(OUT, { recursive: true });

// المقاسات: اللوك-أب «من ADSY» بيبان على 512 بس؛ الأصغر بياخد الحرف لوحده
// لأن أي حاجة تحت كده بتتحول لبقعة.
const JOBS = [
  { file: 'icon-512.png', size: 512, svg: iconSvg({ lockup: true }) },
  { file: 'icon-192.png', size: 192, svg: iconSvg({ glyphScale: 1.04 }) },
  { file: 'maskable-512.png', size: 512, bleed: true, svg: iconSvg({ glyphScale: 0.9 }) },
  { file: 'maskable-192.png', size: 192, bleed: true, svg: iconSvg({ glyphScale: 0.9 }) },
  { file: 'apple-touch-icon.png', size: 180, bleed: true, svg: iconSvg({ glyphScale: 1 }) },
  { file: 'favicon-32.png', size: 32, svg: iconSvg({ glyphScale: 1.12 }) },
  { file: 'favicon-16.png', size: 16, svg: iconSvg({ glyphScale: 1.16 }) },
];

const browser = await puppeteer.launch({
  executablePath: process.env.CHROME || '/usr/bin/google-chrome',
  headless: 'new',
  args: ['--no-sandbox', '--disable-gpu', '--font-render-hinting=none'],
});

for (const job of JOBS) {
  const page = await browser.newPage();
  await page.setViewport({ width: job.size, height: job.size, deviceScaleFactor: 1 });
  const svg = job.svg
    .replace('width="512" height="512"', `width="${job.size}" height="${job.size}"`)
    // الآيفون والـmaskable بيملوا المربع كله؛ iOS هو اللي بيدوّر الزوايا
    .replace('rx="112"', job.bleed ? 'rx="0"' : 'rx="112"');
  await page.setContent(
    `<html><head><style>
      html,body{margin:0;padding:0;background:transparent;overflow:hidden}
      svg{display:block;width:${job.size}px;height:${job.size}px}
    </style></head><body>${svg}</body></html>`,
    { waitUntil: 'load' }
  );
  await page.evaluate(async () => {
    await document.fonts.ready;
    const letter = document.querySelector('#letter');
    if (!letter) return;
    const box = letter.getBBox();
    letter.setAttribute(
      'transform',
      `translate(${256 - (box.x + box.width / 2)} ${256 - (box.y + box.height / 2) + box.height * 0.05})`
    );
  });
  await page.screenshot({
    path: path.join(OUT, job.file),
    omitBackground: true,
    clip: { x: 0, y: 0, width: job.size, height: job.size },
  });
  await page.close();
  console.log('icons:', job.file, job.size + 'px');
}

await browser.close();

// نسخة SVG للعرض والمراجعة بس (التطبيق بيستخدم الـPNG)
fs.writeFileSync(path.join(process.cwd(), 'assets', 'icon.svg'), iconSvg({ lockup: true }) + '\n');
console.log('icons: assets/icon.svg');
