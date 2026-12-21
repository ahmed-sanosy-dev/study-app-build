// بيقرا ملف صورة واحد وبيطبع النص، عشان نقيس تجهيزات الصورة اللي بتتعمل برّه Node.
import fs from 'node:fs';
import { createWorker } from 'tesseract.js';
const [file, psm = '3'] = process.argv.slice(2);
const worker = await createWorker('ara', 1, { langPath: './assets/tessdata', gzip: true, cachePath: './bench/tess-cache/fast', errorHandler: () => {} });
await worker.setParameters({ tessedit_pageseg_mode: psm });
const { data } = await worker.recognize(fs.readFileSync(file));
process.stdout.write(data.text || '');
await worker.terminate();
process.exit(0);
