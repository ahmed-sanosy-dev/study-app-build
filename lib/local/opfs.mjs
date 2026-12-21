// ملفات الـPDF على الجهاز: OPFS (نظام الملفات الخاص بالأصل) وفهرسه في IndexedDB.
// لو المتصفح مابيدعمش OPFS بنقولها صريحة بدل ما ندوّر على حل تاني في السر.
const ROOT = 'pdfs';

export function opfsSupported() {
  return typeof navigator !== 'undefined' && !!navigator.storage && !!navigator.storage.getDirectory;
}

async function rootDir() {
  if (!opfsSupported()) {
    throw new Error('المتصفح ده مابيدعمش التخزين المحلي (OPFS). جرّب كروم أو سفاري حديث.');
  }
  const root = await navigator.storage.getDirectory();
  return root.getDirectoryHandle(ROOT, { create: true });
}

export async function writePdf(id, blob) {
  const dir = await rootDir();
  const handle = await dir.getFileHandle(id + '.pdf', { create: true });
  const writable = await handle.createWritable();
  await writable.write(blob);
  await writable.close();
  return ROOT + '/' + id + '.pdf';
}

export async function readPdf(id) {
  const dir = await rootDir();
  try {
    const handle = await dir.getFileHandle(id + '.pdf');
    return await handle.getFile();
  } catch {
    return null;
  }
}

export async function deletePdf(id) {
  const dir = await rootDir();
  try {
    await dir.removeEntry(id + '.pdf');
    return true;
  } catch {
    return false;
  }
}

export async function listPdfs() {
  const dir = await rootDir();
  const names = [];
  for await (const name of dir.keys()) names.push(name);
  return names;
}

export async function clearPdfs() {
  const dir = await rootDir();
  for await (const name of dir.keys()) await dir.removeEntry(name).catch(() => {});
}

// طلب تخزين مستقر أول مرة. المتصفح ممكن يرفض (خصوصًا لو التبويب مش متفاعل)،
// فبنرجّع الحقيقة زي ما هي بدل ما نقول «اتظبط».
export async function persistStorage() {
  if (typeof navigator === 'undefined' || !navigator.storage) {
    return { supported: false, persisted: false };
  }
  const supported = typeof navigator.storage.persist === 'function';
  let persisted = supported && typeof navigator.storage.persisted === 'function'
    ? await navigator.storage.persisted()
    : false;
  if (supported && !persisted) persisted = await navigator.storage.persist();
  const estimate = typeof navigator.storage.estimate === 'function' ? await navigator.storage.estimate() : null;
  return {
    supported,
    persisted: !!persisted,
    usage: estimate ? estimate.usage : null,
    quota: estimate ? estimate.quota : null,
  };
}
