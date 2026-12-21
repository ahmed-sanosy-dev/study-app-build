// قياس دقة القراءة: نفس الصفحة الممسوحة بتتقرا بإعدادات مختلفة، وكل نسخة بتتقارن
// بالنص المعروف. القياس على مستوى الحرف (CER) والكلمة (WER) بعد تطبيع عربي بسيط.
import fs from 'node:fs';
import path from 'node:path';
import * as mupdf from 'mupdf';
import { createWorker } from 'tesseract.js';
import { score } from './score.mjs';

const dir = path.join(process.cwd(), 'bench');
const pdf = fs.readFileSync(path.join(dir, 'scan.pdf'));
const gt = fs.readFileSync(path.join(dir, 'gt.txt'), 'utf8');

const DATASETS = {
  fast: { langPath: path.join(process.cwd(), 'assets', 'tessdata'), gzip: true },
  standard: { langPath: path.join(dir, 'td-standard'), gzip: false },
  best: { langPath: path.join(dir, 'td-best'), gzip: false },
};

const VARIANTS = [
  { name: 'baseline (scale 2, rgb, psm 3, fast)', scale: 2 },
  { name: 'scale 3', scale: 3 },
  { name: 'scale 4', scale: 4 },
  { name: 'gray', scale: 2, gray: true },
  { name: 'gray + otsu', scale: 2, gray: true, otsu: true },
  { name: 'deskew', scale: 2, gray: true, deskew: true },
  { name: 'scale 3 + gray', scale: 3, gray: true },
  { name: 'scale 3 + otsu', scale: 3, gray: true, otsu: true },
  { name: 'scale 3 + unsharp', scale: 3, gray: true, unsharp: true },
  { name: 'scale 6', scale: 6 },
  { name: 'psm 6', scale: 2, psm: '6' },
  { name: 'psm 4', scale: 2, psm: '4' },
  { name: 'psm 1', scale: 2, psm: '1' },
  { name: 'data: standard', scale: 2, data: 'standard' },
  { name: 'data: best', scale: 2, data: 'best' },
  ...(process.env.EXTRA ? JSON.parse(process.env.EXTRA) : []),
];

// عتبة Otsu على تدرّج رمادي
function otsu(samples) {
  const hist = new Uint32Array(256);
  for (let i = 0; i < samples.length; i++) hist[samples[i]]++;
  const total = samples.length;
  let sum = 0;
  for (let i = 0; i < 256; i++) sum += i * hist[i];
  let sumB = 0;
  let wB = 0;
  let best = 0;
  let threshold = 127;
  for (let t = 0; t < 256; t++) {
    wB += hist[t];
    if (!wB) continue;
    const wF = total - wB;
    if (!wF) break;
    sumB += t * hist[t];
    const mB = sumB / wB;
    const mF = (sum - sumB) / wF;
    const between = wB * wF * (mB - mF) * (mB - mF);
    if (between > best) {
      best = between;
      threshold = t;
    }
  }
  return threshold;
}

function deskewAngle(samples, width, height) {
  // بنجرّب زوايا صغيرة ونختار اللي بيخلي توزيع الحبر على السطور أحدّ
  let bestAngle = 0;
  let bestScore = -1;
  for (let angle = -3; angle <= 3; angle += 0.5) {
    const rad = (angle * Math.PI) / 180;
    const rows = new Float64Array(height);
    for (let y = 0; y < height; y += 2) {
      for (let x = 0; x < width; x += 2) {
        if (samples[y * width + x] > 128) continue;
        const yy = Math.round(y + x * Math.tan(rad));
        if (yy >= 0 && yy < height) rows[yy]++;
      }
    }
    let variance = 0;
    let mean = 0;
    for (let y = 0; y < height; y++) mean += rows[y];
    mean /= height;
    for (let y = 0; y < height; y++) variance += (rows[y] - mean) * (rows[y] - mean);
    if (variance > bestScore) {
      bestScore = variance;
      bestAngle = angle;
    }
  }
  return bestAngle;
}

const results = [];
const workers = new Map();

async function workerFor(data) {
  if (workers.has(data)) return workers.get(data);
  const conf = DATASETS[data];
  const worker = await createWorker('ara', 1, {
    langPath: conf.langPath,
    gzip: conf.gzip,
    cachePath: path.join(dir, 'tess-cache', data),
    errorHandler: () => {},
  });
  workers.set(data, worker);
  return worker;
}

for (const variant of VARIANTS) {
  const data = variant.data || 'fast';
  const doc = mupdf.Document.openDocument(new Uint8Array(pdf), 'application/pdf');
  let matrix = mupdf.Matrix.scale(variant.scale || 2, variant.scale || 2);
  if (variant.deskew) {
    const probe = doc.loadPage(0).toPixmap(mupdf.Matrix.scale(1, 1), mupdf.ColorSpace.DeviceGray, false, true);
    const angle = deskewAngle(probe.getPixels(), probe.getWidth(), probe.getHeight());
    if (angle) matrix = matrix.concat(mupdf.Matrix.rotate(angle));
    variant.angle = angle;
  }
  const t0 = Date.now();
  const pix = doc.loadPage(0).toPixmap(matrix, variant.gray || variant.otsu || variant.deskew ? mupdf.ColorSpace.DeviceGray : mupdf.ColorSpace.DeviceRGB, false, true);
  let png;
  if (variant.otsu) {
    const samples = pix.getPixels();
    const threshold = otsu(samples);
    for (let i = 0; i < samples.length; i++) samples[i] = samples[i] > threshold ? 255 : 0;
    png = new mupdf.Pixmap(mupdf.ColorSpace.DeviceGray, [pix.getX(), pix.getY(), pix.getX() + pix.getWidth(), pix.getY() + pix.getHeight()], false, samples).asPNG();
  } else {
    png = pix.asPNG();
  }
  if (variant.unsharp) {
    const samples = pix.getPixels();
    const w = pix.getWidth();
    const h = pix.getHeight();
    const copy = Uint8ClampedArray.from(samples);
    for (let y = 1; y < h - 1; y++) {
      for (let x = 1; x < w - 1; x++) {
        const i = y * w + x;
        const blur = (copy[i - w - 1] + copy[i - w] + copy[i - w + 1] + copy[i - 1] + copy[i] + copy[i + 1] + copy[i + w - 1] + copy[i + w] + copy[i + w + 1]) / 9;
        samples[i] = Math.max(0, Math.min(255, copy[i] + 1.2 * (copy[i] - blur)));
      }
    }
    png = new mupdf.Pixmap(mupdf.ColorSpace.DeviceGray, [pix.getX(), pix.getY(), pix.getX() + w, pix.getY() + h], false, samples).asPNG();
  }
  const renderMs = Date.now() - t0;

  const worker = await workerFor(data);
  if (variant.psm) await worker.setParameters({ tessedit_pageseg_mode: variant.psm });
  else await worker.setParameters({ tessedit_pageseg_mode: '3' });

  const t1 = Date.now();
  const { data: out } = await worker.recognize(png);
  const ocrMs = Date.now() - t1;
  const s = score(out.text || '', gt);
  results.push({
    name: variant.name,
    cer: +(s.cer * 100).toFixed(1),
    wer: +(s.wer * 100).toFixed(1),
    renderMs,
    ocrMs,
    px: pix.getWidth() + 'x' + pix.getHeight(),
    conf: Math.round(out.confidence || 0),
    angle: variant.angle,
  });
  console.log(JSON.stringify(results[results.length - 1]));
  doc.destroy();
}

fs.writeFileSync(path.join(dir, 'results.json'), JSON.stringify(results, null, 1));
for (const w of workers.values()) await w.terminate().catch(() => {});
console.log('\nname'.padEnd(34), 'CER%', 'WER%', 'render', 'ocr', 'size', 'conf');
for (const r of results) {
  console.log(r.name.padEnd(34), String(r.cer).padStart(5), String(r.wer).padStart(5), String(r.renderMs).padStart(6), String(r.ocrMs).padStart(5), r.px.padStart(10), String(r.conf).padStart(4));
}
process.exit(0);
