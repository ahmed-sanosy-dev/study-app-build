// بوابة الـPWA: بتفشل البناء لو المانيفست ناقص، أو أي أيقونة مش موجودة/مقاسة غلط/فاضية،
// أو الـservice worker مش بيحفظ القشرة. زي بوابة الدقة بالظبط: بتقيس الحاجة الحقيقية،
// مش بتعدّ ملفات.
//
//   node scripts/check-pwa.mjs
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import manifest from '../app/manifest.js';
import {
  APP_NAME,
  APP_SHORT_NAME,
  APP_THEME_COLOR,
  APP_BACKGROUND_COLOR,
  APP_CACHE_VERSION,
} from '../lib/app-identity.mjs';

const root = process.cwd();
const problems = [];
const fail = (message) => problems.push(message);
const ok = (message) => console.log('pwa: ' + message);

// ---------- قارئ PNG صغير (مفيش مكتبات) ----------
function decodePng(buffer) {
  if (buffer.readUInt32BE(0) !== 0x89504e47) throw new Error('مش PNG');
  let pos = 8;
  let width = 0;
  let height = 0;
  let colorType = 0;
  let bitDepth = 0;
  const idat = [];
  while (pos < buffer.length) {
    const length = buffer.readUInt32BE(pos);
    const type = buffer.toString('ascii', pos + 4, pos + 8);
    const data = buffer.subarray(pos + 8, pos + 8 + length);
    if (type === 'IHDR') {
      width = data.readUInt32BE(0);
      height = data.readUInt32BE(4);
      bitDepth = data[8];
      colorType = data[9];
    } else if (type === 'IDAT') {
      idat.push(data);
    }
    pos += 12 + length;
  }
  if (bitDepth !== 8) throw new Error('عمق لون غير متوقع: ' + bitDepth);
  const channels = { 0: 1, 2: 3, 4: 2, 6: 4 }[colorType];
  if (!channels) throw new Error('نوع لون غير متوقع: ' + colorType);

  const raw = zlib.inflateSync(Buffer.concat(idat));
  const stride = width * channels;
  const out = Buffer.alloc(width * height * channels);
  let prev = Buffer.alloc(stride);

  for (let y = 0; y < height; y += 1) {
    const filter = raw[y * (stride + 1)];
    const line = raw.subarray(y * (stride + 1) + 1, y * (stride + 1) + 1 + stride);
    const cur = Buffer.alloc(stride);
    for (let x = 0; x < stride; x += 1) {
      const a = x >= channels ? cur[x - channels] : 0;
      const b = prev[x];
      const c = x >= channels ? prev[x - channels] : 0;
      let value = line[x];
      if (filter === 1) value = (value + a) & 255;
      else if (filter === 2) value = (value + b) & 255;
      else if (filter === 3) value = (value + ((a + b) >> 1)) & 255;
      else if (filter === 4) {
        const p = a + b - c;
        const pa = Math.abs(p - a);
        const pb = Math.abs(p - b);
        const pc = Math.abs(p - c);
        value = (value + (pa <= pb && pa <= pc ? a : pb <= pc ? b : c)) & 255;
      } else if (filter !== 0) throw new Error('فلتر غير معروف: ' + filter);
      cur[x] = value;
    }
    cur.copy(out, y * stride);
    prev = cur;
  }
  return { width, height, channels, pixels: out };
}

function pixel(image, x, y) {
  const index = (y * image.width + x) * image.channels;
  const [r, g, b] = [image.pixels[index], image.pixels[index + 1], image.pixels[index + 2]];
  const a = image.channels === 4 ? image.pixels[index + 3] : 255;
  return { r, g, b, a };
}

const isCream = ({ r, g, b, a }) => a > 200 && r > 228 && g > 222 && b > 210;
const isMaroon = ({ r, g, b, a }) => a > 200 && r > 70 && r < 205 && g < 90 && b < 110;

function readIcon(file) {
  const full = path.join(root, 'public', file.replace(/^\//, ''));
  if (!fs.existsSync(full)) {
    fail('أيقونة ناقصة: ' + file);
    return null;
  }
  try {
    return decodePng(fs.readFileSync(full));
  } catch (error) {
    fail('أيقونة مش PNG صالحة: ' + file + ' (' + error.message + ')');
    return null;
  }
}

// ---------- 1) المانيفست ----------
const data = manifest();
const expect = (condition, message) => {
  if (!condition) fail(message);
};

expect(data.name === APP_NAME, 'name في المانيفست مش جاي من ملف الهوية');
expect(data.short_name === APP_SHORT_NAME, 'short_name في المانيفست مش جاي من ملف الهوية');
expect(Boolean(data.name && data.name.trim()), 'المانيفست من غير name');
expect(Boolean(data.short_name && data.short_name.trim()), 'المانيفست من غير short_name');
expect((data.short_name || '').length <= 12, 'short_name أطول من 12 حرف وهيتقص تحت الأيقونة');
expect(data.start_url === '/', 'start_url لازم يكون / عشان يفتح على الرئيسية');
expect(data.scope === '/', 'scope لازم يكون /');
expect(data.display === 'standalone', 'display لازم يكون standalone');
expect(data.theme_color === APP_THEME_COLOR, 'theme_color مش مطابق لتوكن الخلفية');
expect(data.background_color === APP_BACKGROUND_COLOR, 'background_color مش مطابق لتوكن الخلفية');
expect(data.dir === 'rtl' && data.lang === 'ar', 'المانيفست لازم يكون عربي و RTL');
expect(fs.existsSync(path.join(root, 'app', 'page.jsx')), 'start_url بيشاور على / ومفيش app/page.jsx');

const icons = Array.isArray(data.icons) ? data.icons : [];
const sizes = new Set(icons.filter((icon) => (icon.purpose || 'any') === 'any').map((icon) => icon.sizes));
expect(sizes.has('192x192'), 'مفيش أيقونة 192x192 للشاشة');
expect(sizes.has('512x512'), 'مفيش أيقونة 512x512 للشاشة');
expect(icons.some((icon) => icon.purpose === 'maskable'), 'مفيش أيقونة maskable (أندرويد بيقصها دايرة)');

// ---------- 2) الأيقونات نفسها ----------
for (const icon of icons) {
  const image = readIcon(icon.src);
  if (!image) continue;
  const [wantWidth, wantHeight] = icon.sizes.split('x').map(Number);
  if (image.width !== wantWidth || image.height !== wantHeight) {
    fail(`${icon.src}: المقاس ${image.width}x${image.height} مش ${icon.sizes}`);
    continue;
  }
  // الرسم: نسبة الكريمي بتمسك الأيقونة الفاضية، وحدود الرسم بتمسك العلامة الصغيرة
  // اللي مش هتتقري على 60 بكسل (الحرف رفيع بطبيعته، فالنسبة لوحدها مش كفاية).
  let cream = 0;
  let maroon = 0;
  let minX = image.width;
  let maxX = 0;
  let minY = image.height;
  let maxY = 0;
  for (let y = 0; y < image.height; y += 2) {
    for (let x = 0; x < image.width; x += 2) {
      const px = pixel(image, x, y);
      if (isCream(px)) {
        cream += 1;
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
      if (isMaroon(px)) maroon += 1;
    }
  }
  const total = Math.ceil(image.height / 2) * Math.ceil(image.width / 2);
  const creamShare = cream / total;
  const spanX = (maxX - minX) / image.width;
  const spanY = (maxY - minY) / image.height;
  if (creamShare < 0.012) fail(`${icon.src}: الرسم مش باين (${(creamShare * 100).toFixed(1)}% كريمي)`);
  if (creamShare > 0.62) fail(`${icon.src}: الرسم كبير أوي ومش هيتقري (${(creamShare * 100).toFixed(1)}% كريمي)`);
  if (spanX < 0.22 || spanY < 0.2) {
    fail(`${icon.src}: العلامة صغيرة على البلاطة (${(spanX * 100).toFixed(0)}%×${(spanY * 100).toFixed(0)}%)`);
  }
  if (maroon / total < 0.2) fail(`${icon.src}: البلاطة المارون مش هي الخلفية`);

  if (icon.purpose === 'maskable') {
    // المنطقة الآمنة: الرسم كله لازم يبقى جوه 80% من النص
    const margin = Math.round(image.width * 0.1);
    let outside = 0;
    for (let y = 0; y < image.height; y += 2) {
      for (let x = 0; x < image.width; x += 2) {
        const inside = x >= margin && x < image.width - margin && y >= margin && y < image.height - margin;
        if (!inside && isCream(pixel(image, x, y))) outside += 1;
      }
    }
    if (outside > 0) fail(`${icon.src}: الرسم خارج المنطقة الآمنة للـmaskable (${outside} بكسل)`);
    const corner = pixel(image, 1, 1);
    if (corner.a < 250) fail(`${icon.src}: الـmaskable لازم يكون مليان من غير شفافية`);
  }
}

// ---------- 3) أيقونة آيفون ----------
const apple = readIcon('/icons/apple-touch-icon.png');
if (apple) {
  if (apple.width !== 180 || apple.height !== 180) fail('apple-touch-icon لازم يكون 180x180');
  const corner = pixel(apple, 2, 2);
  if (corner.a < 250 || isCream(corner)) fail('apple-touch-icon لازم يكون مليان بلون البلاطة (iOS بيدوّر الزوايا بنفسه)');
}

// ---------- 4) الـservice worker ----------
const swPath = path.join(root, 'public', 'sw.js');
if (!fs.existsSync(swPath)) {
  fail('مفيش public/sw.js — التطبيق مش هيفتح من غير نت');
} else {
  const sw = fs.readFileSync(swPath, 'utf8');
  expect(sw.includes("addEventListener('install'"), 'الـservice worker من غير install handler');
  expect(sw.includes("addEventListener('activate'"), 'الـservice worker من غير activate handler');
  expect(sw.includes("addEventListener('fetch'"), 'الـservice worker من غير fetch handler');
  expect(sw.includes("request.mode === 'navigate'"), 'الـservice worker مش بيتعامل مع فتح الصفحات');
  expect(sw.includes("'/offline'"), 'الـservice worker مش بيحفظ قشرة /offline');
  expect(sw.includes(`'${APP_CACHE_VERSION}'`), 'نسخة الكاش في sw.js مش مطابقة لـAPP_CACHE_VERSION');
  for (const icon of icons) {
    if (!sw.includes(icon.src) && !icon.src.includes('maskable')) {
      fail('الـservice worker مش بيحفظ الأيقونة ' + icon.src);
    }
  }
}

// ---------- 5) صفحة القشرة ----------
const offlinePage = path.join(root, 'app', 'offline', 'page.jsx');
if (!fs.existsSync(offlinePage)) fail('مفيش app/offline/page.jsx — القشرة اللي بتظهر من غير نت');
else if (!fs.readFileSync(offlinePage, 'utf8').includes('export default')) fail('صفحة /offline مش بتصدّر مكوّن');

// ---------- 6) الاسم في مكان واحد ----------
const roots = ['app', 'components', 'lib'];
const identityFile = path.join('lib', 'app-identity.mjs');
function walk(dir) {
  const out = [];
  for (const entry of fs.readdirSync(path.join(root, dir), { withFileTypes: true })) {
    const rel = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...walk(rel));
    else if (/\.(jsx?|mjs)$/.test(entry.name)) out.push(rel);
  }
  return out;
}
for (const file of roots.flatMap(walk)) {
  if (file === identityFile) continue;
  const text = fs.readFileSync(path.join(root, file), 'utf8');
  const quoted = [APP_NAME, APP_SHORT_NAME].flatMap((name) => ["'" + name + "'", '"' + name + '"']);
  if (quoted.some((literal) => text.includes(literal))) {
    fail(`اسم التطبيق مكتوب في ${file} — لازم ييجي من lib/app-identity.mjs`);
  }
}

// ---------- النتيجة ----------
if (problems.length) {
  console.error('pwa: ' + problems.length + ' مشكلة');
  for (const problem of problems) console.error('  - ' + problem);
  process.exit(1);
}
ok(`المانيفست سليم (${APP_NAME})، و${icons.length} أيقونات مقاسة، والقشرة متحفوظة`);
