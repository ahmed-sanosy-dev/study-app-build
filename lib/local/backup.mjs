// تصدير واستيراد المكتبة المحلية: ملف واحد فيه البيانات JSON والـPDF جوّه zip.
// ده البند الأساسي اللي بيخلي المكتبة تتنقل لجهاز تاني (الخطة §9.5).
import { zipSync, unzipSync, strToU8, strFromU8 } from 'fflate';
import { localDb, wipeLocal, newId } from './db.mjs';
import { writePdf, readPdf, clearPdfs } from './opfs.mjs';

export const BACKUP_VERSION = 1;
const APP_TAG = 'thakir-local';

export async function buildBackup() {
  const subjects = await localDb.subjects.toArray();
  const sources = await localDb.sources.toArray();
  const pages = await localDb.pages.toArray();
  const artifacts = await localDb.artifacts.toArray();
  const progress = await localDb.progress.toArray();
  const quizzes = await localDb.quizzes.toArray();

  const files = {};
  const missing = [];
  for (const source of sources) {
    const blob = await readPdf(source.id);
    if (!blob) {
      missing.push(source.id);
      continue;
    }
    files['pdfs/' + source.id + '.pdf'] = [new Uint8Array(await blob.arrayBuffer()), { level: 0 }];
  }

  const manifest = {
    app: APP_TAG,
    version: BACKUP_VERSION,
    exportedAt: new Date().toISOString(),
    counts: { subjects: subjects.length, sources: sources.length, pages: pages.length },
    missingFiles: missing,
    subjects,
    sources,
    pages,
    artifacts,
    progress,
    quizzes,
  };
  files['manifest.json'] = [strToU8(JSON.stringify(manifest)), { level: 6 }];

  const bytes = zipSync(files, { level: 0 });
  const stamp = new Date().toISOString().slice(0, 10);
  return { bytes, filename: 'thakir-backup-' + stamp + '.zip', manifest, missing };
}

// بيقرا الملف ويرجّع البيانات من غير ما يلمس المكتبة (للمعاينة والفحص)
export function readBackupBytes(arrayBuffer) {
  const files = unzipSync(new Uint8Array(arrayBuffer));
  const raw = files['manifest.json'];
  if (!raw) throw new Error('الملف مش نسخة من المكتبة: مفيش manifest.json');
  const manifest = JSON.parse(strFromU8(raw));
  if (manifest.app !== APP_TAG) throw new Error('الملف ده مش نسخة من مكتبة ذاكر');
  if (Number(manifest.version) > BACKUP_VERSION) throw new Error('النسخة دي أحدث من التطبيق');
  return { manifest, files };
}

export async function restoreBackup(arrayBuffer, { replace = true } = {}) {
  const { manifest, files } = readBackupBytes(arrayBuffer);
  if (replace) {
    await wipeLocal();
    await clearPdfs();
  }

  const subjectIds = new Set((manifest.subjects || []).map((row) => row.id));
  for (const subject of manifest.subjects || []) {
    await localDb.subjects.put({ ...subject, id: subject.id || newId() });
  }
  let restoredFiles = 0;
  for (const source of manifest.sources || []) {
    if (!subjectIds.has(source.subjectId)) continue;
    await localDb.sources.put(source);
    const entry = files['pdfs/' + source.id + '.pdf'];
    if (entry) {
      await writePdf(source.id, new Blob([entry], { type: 'application/pdf' }));
      restoredFiles++;
    }
  }
  if (manifest.pages?.length) await localDb.pages.bulkPut(manifest.pages);
  if (manifest.artifacts?.length) await localDb.artifacts.bulkPut(manifest.artifacts);
  if (manifest.progress?.length) await localDb.progress.bulkPut(manifest.progress);
  if (manifest.quizzes?.length) await localDb.quizzes.bulkPut(manifest.quizzes);

  return {
    ok: true,
    subjects: (manifest.subjects || []).length,
    sources: (manifest.sources || []).length,
    pages: (manifest.pages || []).length,
    files: restoredFiles,
    exportedAt: manifest.exportedAt,
  };
}
