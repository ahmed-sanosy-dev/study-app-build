// مكتبة الجهاز: IndexedDB (Dexie) بنفس شكل جداول السيرفر، ومفيش أي صف بيتبعت لـSupabase.
// subjects و sources و pages و artifacts زي ما هي، وفوقهم progress و quizzes محليين.
// كل الملف ده بيشتغل في المتصفح بس.
import Dexie from 'dexie';

export const DB_NAME = 'thakir-local';

export const localDb = new Dexie(DB_NAME);
localDb.version(2).stores({
  subjects: 'id, name, mode, scope, createdAt',
  sources: 'id, subjectId, status, createdAt',
  pages: '[sourceId+number], sourceId',
  artifacts: 'id, sourceId, createdAt',
  progress: 'id, sourceId, updatedAt',
  quizzes: 'id, sourceId, createdAt',
  study_sessions: 'id, sourceId, level',
  attempts: 'id, sessionId, questionId',
  weak_points: 'id, sourceId, page',
});

localDb.version(1).stores({
  subjects: 'id, name, mode, scope, createdAt',
  sources: 'id, subjectId, status, createdAt',
  pages: '[sourceId+number], sourceId',
  artifacts: 'id, sourceId, createdAt',
  progress: 'id, sourceId, updatedAt',
  quizzes: 'id, sourceId, createdAt',
});

export function newId() {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) return crypto.randomUUID();
  return 'l-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 10);
}

// ---------- مواد ----------

export async function listLocalSubjects() {
  const subjects = await localDb.subjects.toArray();
  const out = [];
  for (const subject of subjects) {
    const count = await localDb.sources.where('subjectId').equals(subject.id).count();
    out.push({ ...subject, source_count: count });
  }
  return out.sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
}

export async function createLocalSubject({ name, scope = 'private' }) {
  const subject = {
    id: newId(),
    name: String(name || '').trim(),
    mode: 'local',
    scope: scope === 'team' ? 'team' : 'private',
    createdAt: new Date().toISOString(),
  };
  await localDb.subjects.put(subject);
  return subject;
}

export async function getLocalSubject(id) {
  return (await localDb.subjects.get(id)) || null;
}

export async function setLocalSubjectMode(id, mode) {
  await localDb.subjects.update(id, { mode });
}

export async function deleteLocalSubject(id) {
  const sources = await localDb.sources.where('subjectId').equals(id).toArray();
  for (const source of sources) await deleteLocalSource(source.id);
  await localDb.subjects.delete(id);
}

// ---------- محاضرات ----------

export async function listLocalSources(subjectId) {
  const rows = await localDb.sources.where('subjectId').equals(subjectId).toArray();
  return rows.sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
}

export async function createLocalSource({ subjectId, title, checksum, pageCount = 0, filePath = null }) {
  const source = {
    id: newId(),
    subjectId,
    title: String(title || 'محاضرة'),
    kind: 'pdf',
    storage: 'local',
    status: 'uploaded',
    pageCount,
    cursor: 0,
    checksum: checksum || null,
    filePath,
    createdAt: new Date().toISOString(),
  };
  await localDb.sources.put(source);
  return source;
}

export async function getLocalSource(id) {
  return (await localDb.sources.get(id)) || null;
}

export async function updateLocalSource(id, patch) {
  await localDb.sources.update(id, patch);
}

export async function deleteLocalSource(id) {
  await localDb.pages.where('sourceId').equals(id).delete();
  await localDb.artifacts.where('sourceId').equals(id).delete();
  await localDb.progress.where('sourceId').equals(id).delete();
  await localDb.quizzes.where('sourceId').equals(id).delete();
  await localDb.sources.delete(id);
}

export async function findByChecksum(subjectId, checksum) {
  const rows = await localDb.sources.where('subjectId').equals(subjectId).toArray();
  return rows.find((row) => row.checksum && row.checksum === checksum) || null;
}

// ---------- صفحات ----------

export async function putLocalPages(sourceId, pages) {
  const rows = pages.map((page) => ({
    sourceId,
    number: Number(page.number),
    text: String(page.text || ''),
    ocrUsed: !!page.ocrUsed,
  }));
  if (rows.length) await localDb.pages.bulkPut(rows);
  return rows.length;
}

export async function getLocalPages(sourceId) {
  const rows = await localDb.pages.where('sourceId').equals(sourceId).toArray();
  return rows.sort((a, b) => a.number - b.number);
}

export async function pageStats(sourceId) {
  const rows = await getLocalPages(sourceId);
  return {
    pages: rows.length,
    withText: rows.filter((row) => row.text.trim().length >= 40).length,
    ocrPages: rows.filter((row) => row.ocrUsed).length,
  };
}

// ---------- التقدم والكويزات (محليين، زي الخطة) ----------

export async function saveLocalProgress({ sourceId, page, note = null }) {
  const id = sourceId + ':' + page;
  await localDb.progress.put({ id, sourceId, page, note, updatedAt: new Date().toISOString() });
}

export async function listLocalProgress(sourceId) {
  return localDb.progress.where('sourceId').equals(sourceId).toArray();
}

export async function saveLocalQuiz({ sourceId, payload }) {
  const row = { id: newId(), sourceId, payload, createdAt: new Date().toISOString() };
  await localDb.quizzes.put(row);
  return row;
}

// ---------- مخرجات التوليد على الجهاز ----------
// مخرج واحد لكل (محاضرة + مستوى)، زي فهرس السيرفر بالظبط: نفس المدخل بيرجع المخزن.

export async function saveLocalArtifact({ sourceId, level, payload }) {
  const row = {
    id: sourceId + ':' + level,
    sourceId,
    level,
    payload,
    createdAt: new Date().toISOString(),
  };
  await localDb.artifacts.put(row);
  return row;
}

export async function listLocalArtifactLevels(sourceId) {
  const rows = await localDb.artifacts.where('sourceId').equals(sourceId).toArray();
  return rows
    .map((row) => ({ level: row.level || 'standard', at: row.createdAt || '' }))
    .sort((a, b) => String(b.at).localeCompare(String(a.at)));
}

export async function getLocalArtifact(sourceId, level) {
  const row = await localDb.artifacts.get(sourceId + ':' + level);
  return row?.payload || null;
}

export async function localCounts() {
  return {
    subjects: await localDb.subjects.count(),
    sources: await localDb.sources.count(),
    pages: await localDb.pages.count(),
    artifacts: await localDb.artifacts.count(),
  };
}

export async function wipeLocal() {
  await Promise.all([
    localDb.subjects.clear(),
    localDb.sources.clear(),
    localDb.pages.clear(),
    localDb.artifacts.clear(),
    localDb.progress.clear(),
    localDb.quizzes.clear(),
  ]);
}
