import fs from 'node:fs';
import path from 'node:path';
import puppeteer from 'puppeteer-core';

// خط Cairo 900 من بناء التطبيق نفسه (نفس خط العناوين اللي الشاشات بتستخدمه)
const cssFiles = fs.readdirSync('.next/static/chunks').filter((f) => f.endsWith('.css'));
let font = null;
for (const file of cssFiles) {
  const css = fs.readFileSync(path.join('.next/static/chunks', file), 'utf8');
  for (const block of css.match(/@font-face\{[^}]*\}/g) || []) {
    if (!/Cairo/i.test(block)) continue;
    if (!/font-weight:\s*900/.test(block)) continue;
    const url = block.match(/url\(([^)]+\.woff2)\)/);
    if (!url) continue;
    const rel = url[1].replace(/["']/g, '').replace('../media/', '');
    const full = path.join('.next/static/media', rel);
    if (fs.existsSync(full)) font = fs.readFileSync(full).toString('base64');
  }
}
if (!font) throw new Error('مش لاقي خط Cairo 900');

const MAROON = '#830E34';
const CREAM = '#FBF8F3';
const OUT = '/downloads/pwa-shots';

function tile({ direction, size, glyphScale = 1, lockup = false }) {
  const bg = direction === 'A' ? MAROON : CREAM;
  const ink = direction === 'A' ? CREAM : MAROON;
  const radius = size >= 100 ? 112 : 112;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 512 512">
    <rect width="512" height="512" rx="${radius}" fill="${bg}"/>
    <g id="mark" fill="${ink}">
      <text id="letter" x="256" y="290" text-anchor="middle" font-family="CairoX" font-weight="900"
            font-size="${300 * glyphScale}">ذ</text>
    </g>
    ${lockup ? `<text x="256" y="452" text-anchor="middle" font-family="CairoX" font-weight="700" font-size="34" fill="${ink}" opacity=".85">من ADSY</text>` : ''}
  </svg>`;
}

const page = await puppeteer.launch({
  executablePath: '/usr/bin/google-chrome',
  headless: 'new',
  args: ['--no-sandbox', '--font-render-hinting=none'],
});
const sheet = await page.newPage();
await sheet.setViewport({ width: 900, height: 640, deviceScaleFactor: 2 });

async function render(direction, size, { glyphScale = 1, lockup = false } = {}) {
  const svg = tile({ direction, size, glyphScale, lockup });
  const html = `<html><head><style>
    @font-face{font-family:CairoX;font-weight:900;src:url(data:font/woff2;base64,${font}) format('woff2')}
    html,body{margin:0;background:transparent}
    svg{display:block}
  </style></head><body>${svg}</body></html>`;
  const p = await page.newPage();
  await p.setViewport({ width: size, height: size, deviceScaleFactor: 1 });
  await p.setContent(html, { waitUntil: 'load' });
  await p.evaluate(async () => {
    await document.fonts.ready;
    const letter = document.querySelector('#letter');
    if (!letter) return;
    const box = letter.getBBox();
    // توسيط بصري: جسم الحرف هو اللي بيتوسط، والنقطة فوق بتاخد وزن أقل
    const dy = 256 - (box.y + box.height / 2) + box.height * 0.06;
    letter.setAttribute('transform', `translate(${256 - (box.x + box.width / 2)} ${dy})`);
  });
  const file = path.join(OUT, `dir-${direction}-${size}.png`);
  await p.screenshot({ path: file, omitBackground: true, clip: { x: 0, y: 0, width: size, height: size } });
  await p.close();
  return file;
}

for (const direction of ['A', 'B']) {
  await render(direction, 512, { lockup: true });
  await render(direction, 192);
  await render(direction, 60, { glyphScale: 1.06 });
  await render(direction, 40, { glyphScale: 1.1 });
  await render(direction, 32, { glyphScale: 1.12 });
}

// ورقة مقارنة: 512 + 60 + 40 + 32 لكل اتجاه
const b64 = (file) => fs.readFileSync(file).toString('base64');
const cell = (file, label, px) =>
  `<div class="cell"><div class="box" style="width:${px}px;height:${px}px"><img src="data:image/png;base64,${b64(file)}" width="${px}" height="${px}"></div><span>${label}</span></div>`;
const rows = ['A', 'B']
  .map((d) => `<div class="row"><div class="tag">${d === 'A' ? 'اتجاه أ — حرف ذ على المارون' : 'اتجاه ب — حرف ذ على الكريمي'}</div>
    ${cell(`${OUT}/dir-${d}-512.png`, '512', 150)}
    ${cell(`${OUT}/dir-${d}-60.png`, '60', 60)}
    ${cell(`${OUT}/dir-${d}-40.png`, '40', 40)}
    ${cell(`${OUT}/dir-${d}-32.png`, '32', 32)}</div>`)
  .join('');
await sheet.setContent(
  `<html dir="rtl"><head><meta charset="utf-8"><style>
   @font-face{font-family:CairoX;font-weight:900;src:url(data:font/woff2;base64,${font}) format('woff2')}
   body{margin:0;background:#F4EFE6;font-family:CairoX,system-ui;color:#0D0E10;padding:16px}
   .row{display:flex;align-items:flex-end;gap:26px;padding:14px 6px;border-bottom:1px solid #DED6C6}
   .tag{width:210px;font-size:13px;font-weight:700;align-self:center}
   .cell{display:flex;flex-direction:column;align-items:center;gap:6px}
   .box{overflow:hidden}.cell span{font-size:11px;color:#6F6A60}
  </style></head><body>${rows}</body></html>`,
  { waitUntil: 'load' }
);
await sheet.evaluate(() => document.fonts.ready);
await sheet.setViewport({ width: 900, height: 430, deviceScaleFactor: 2 });
await sheet.screenshot({ path: path.join(OUT, 'icon-directions.png') });

// شاشة رئيسية: الأيقونتين على 60 بكسل وسط أيقونات تانية بنفس الحجم
const home = await page.newPage();
await home.setViewport({ width: 390, height: 420, deviceScaleFactor: 3 });
const icon = (file, px = 60) =>
  `<div class="tile"><img src="data:image/png;base64,${b64(file)}" width="${px}" height="${px}"><span>ذاكر</span></div>`;
const plain = (bg, label, glyph) =>
  `<div class="tile"><div class="ph" style="background:${bg}">${glyph}</div><span>${label}</span></div>`;
await home.setContent(
  `<html dir="rtl"><head><meta charset="utf-8"><style>
   @font-face{font-family:CairoX;font-weight:900;src:url(data:font/woff2;base64,${font}) format('woff2')}
   body{margin:0;background:#E8E1D2;font-family:CairoX,system-ui;padding:26px 18px}
   .grid{display:grid;grid-template-columns:repeat(4,1fr);gap:20px 14px;justify-items:center}
   .tile{display:flex;flex-direction:column;align-items:center;gap:5px}
   .tile img{border-radius:14px;box-shadow:0 4px 10px rgba(63,45,25,.18);display:block}
   .tile span{font-size:11px;color:#1A1A1A}
   .ph{width:60px;height:60px;border-radius:14px;display:grid;place-items:center;color:#fff;font-size:24px;box-shadow:0 4px 10px rgba(63,45,25,.18)}
  </style></head><body><div class="grid">
   ${icon(`${OUT}/dir-A-60.png`)}
   ${plain('#3B7A57', 'الرسائل', '✉')}
   ${icon(`${OUT}/dir-B-60.png`)}
   ${plain('#2E5E8C', 'الكاميرا', '◎')}
   ${plain('#C9A227', 'التقويم', '▤')}
   ${plain('#8C3B4A', 'الصور', '▣')}
   ${plain('#4A4A55', 'الإعدادات', '⚙')}
   ${plain('#1F7A6B', 'واتساب', '✆')}
  </div></body></html>`,
  { waitUntil: 'load' }
);
await home.evaluate(() => document.fonts.ready);
await home.screenshot({ path: path.join(OUT, 'home-mock.png') });
await sheet.close();
await home.close();
await page.close();
console.log('done');
