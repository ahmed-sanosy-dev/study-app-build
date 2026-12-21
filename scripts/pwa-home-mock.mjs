import fs from 'node:fs';
import path from 'node:path';
import puppeteer from 'puppeteer-core';

const OUT = '/downloads/pwa-shots';
const ICON = path.join('public/icons/icon-192.png');
const b64 = (f) => fs.readFileSync(f).toString('base64');

const browser = await puppeteer.launch({
  executablePath: '/usr/bin/google-chrome',
  headless: 'new',
  args: ['--no-sandbox', '--font-render-hinting=none'],
});

const page = await browser.newPage();
await page.setViewport({ width: 390, height: 460, deviceScaleFactor: 3 });
const icon = `<div class="tile"><img src="data:image/png;base64,${b64(ICON)}" width="60" height="60"><span>ذاكر</span></div>`;
const plain = (bg, label, glyph) =>
  `<div class="tile"><div class="ph" style="background:${bg}">${glyph}</div><span>${label}</span></div>`;
await page.setContent(
  `<html dir="rtl"><head><meta charset="utf-8"><style>
   body{margin:0;background:linear-gradient(160deg,#E9DFCB 0%,#DCCFB6 55%,#CDBFA2 100%);font-family:system-ui,-apple-system,"Segoe UI",sans-serif;padding:26px 18px}
   .grid{display:grid;grid-template-columns:repeat(4,1fr);gap:22px 14px;justify-items:center}
   .tile{display:flex;flex-direction:column;align-items:center;gap:5px}
   .tile img{border-radius:14px;box-shadow:0 4px 10px rgba(63,45,25,.18);display:block}
   .tile span{font-size:11px;color:#1A1A1A}
   .ph{width:60px;height:60px;border-radius:14px;display:grid;place-items:center;color:#fff;font-size:24px;box-shadow:0 4px 10px rgba(63,45,25,.18)}
  </style></head><body><div class="grid">
   ${icon}
   ${plain('#3B7A57', 'الرسائل', '✉')}
   ${plain('#2E5E8C', 'الكاميرا', '◎')}
   ${plain('#C9A227', 'التقويم', '▤')}
   ${plain('#8C3B4A', 'الصور', '▣')}
   ${plain('#4A4A55', 'الإعدادات', '⚙')}
   ${plain('#1F7A6B', 'واتساب', '✆')}
   ${plain('#6E5AA8', 'الخريطة', '◆')}
  </div></body></html>`,
  { waitUntil: 'load' }
);
await page.screenshot({ path: path.join(OUT, 'home-mock.png') });

const strip = await browser.newPage();
await strip.setViewport({ width: 420, height: 150, deviceScaleFactor: 3 });
const cell = (px) => `<div class="c"><img src="data:image/png;base64,${b64(ICON)}" width="${px}" height="${px}"><span>${px} px</span></div>`;
await strip.setContent(
  `<html dir="rtl"><head><meta charset="utf-8"><style>
   body{margin:0;background:#F4EFE6;font-family:system-ui,sans-serif;padding:22px 18px;color:#0D0E10}
   .row{display:flex;align-items:flex-end;gap:30px}
   .c{display:flex;flex-direction:column;align-items:center;gap:8px}
   .c img{display:block}
   .c span{font-size:11px;color:#6F6A60}
  </style></head><body><div class="row">${cell(60)}${cell(40)}${cell(32)}${cell(16)}</div></body></html>`,
  { waitUntil: 'load' }
);
await strip.screenshot({ path: path.join(OUT, 'final-A-real-sizes.png') });

await browser.close();
console.log('mock ok');
