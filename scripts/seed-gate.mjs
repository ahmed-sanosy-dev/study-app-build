// بيهيّئ بيانات بوابة الفحص: مادة فيها محاضرة مستخرجة (100 صفحة)،
// ومحاضرة ممسوحة (محتاجة OCR)، ومحاضرة تالفة (فشلت).
import fs from 'node:fs';
import path from 'node:path';
import { verifyLogin } from '../lib/users.mjs';
import { query } from '../lib/db.mjs';
import { saveUpload } from '../lib/upload.mjs';
import { extractSource } from '../lib/extract.mjs';

const EMAIL = process.env.SEED_EMAIL || 'ahmed@example.com';
const PASSWORD = process.env.SEED_PASSWORD || 'study-app-2026';
const fixtures = path.join(process.cwd(), 'test', 'fixtures');

const userId = await verifyLogin({ email: EMAIL, password: PASSWORD });
const teamId = (await query('select team_id from team_members where user_id = $1 limit 1', [userId]))[0].team_id;

let subject = (await query("select * from subjects where name = 'مادة الفحص' and team_id = $1 limit 1", [teamId]))[0];
if (!subject) {
  subject = (await query("insert into subjects (team_id, owner_id, scope, name) values ($1,$2,'team','مادة الفحص') returning *", [teamId, userId]))[0];
}

async function add(name, file) {
  const bytes = fs.readFileSync(path.join(fixtures, file));
  const blob = new Blob([bytes], { type: 'application/pdf' });
  const out = await saveUpload({ userId, teamId, subject, file: { name, arrayBuffer: async () => bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) } });
  await extractSource({ sourceId: out.source.id });
  const row = (await query('select id, status, page_count from sources where id = $1', [out.source.id]))[0];
  console.log(name, '→', row.status, row.page_count);
  return row.id;
}

const extractedId = await add('محاضرة 100 صفحة', 'lecture-100.pdf');
const ocrId = await add('محاضرة ممسوحة', 'scanned-lecture.pdf');
const failedId = await add('ملف تالف', 'corrupt.pdf');

fs.writeFileSync('/tmp/gate-state.json', JSON.stringify({ subjectId: subject.id, extractedId, ocrId, failedId }));
console.log('gate state saved');
process.exit(0);
