// يبني مكتبة عرض نظيفة: مواد واقعية + مادة الفحص (مستخرجة / محتاجة OCR / تالفة).
// يمسح كل المواد السابقة للفريق حتى لا تتراكم بقايا الاختبارات.
import fs from 'node:fs';
import path from 'node:path';
import { verifyLogin } from '../lib/users.mjs';
import { bootstrapUser } from '../lib/bootstrap.mjs';
import { query } from '../lib/db.mjs';
import { saveUpload } from '../lib/upload.mjs';
import { extractSource } from '../lib/extract.mjs';

const EMAIL = process.env.SEED_EMAIL || 'ahmed@example.com';
const PASSWORD = process.env.SEED_PASSWORD || 'study-app-2026';
const fixtures = path.join(process.cwd(), 'test', 'fixtures');

const userId = await verifyLogin({ email: EMAIL, password: PASSWORD });
let teamRow = (await query('select team_id from team_members where user_id = $1 limit 1', [userId]))[0];
if (!teamRow) {
  // قاعدة فاضية: البروفايل والفريق بيتعملوا هنا بدل ما نستنى أول دخول من الويب
  await bootstrapUser({ userId, fullName: 'أحمد', email: EMAIL });
  teamRow = (await query('select team_id from team_members where user_id = $1 limit 1', [userId]))[0];
}
const teamId = teamRow.team_id;

await query('delete from subjects where team_id = $1', [teamId]);

async function makeSubject(name, scope) {
  return (await query(
    'insert into subjects (team_id, owner_id, scope, name) values ($1,$2,$3,$4) returning *',
    [teamId, userId, scope, name],
  ))[0];
}

async function add(subject, name, file) {
  const bytes = fs.readFileSync(path.join(fixtures, file));
  const out = await saveUpload({
    userId,
    teamId,
    subject,
    file: {
      name,
      arrayBuffer: async () => bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength),
    },
  });
  await extractSource({ sourceId: out.source.id });
  const row = (await query('select id, status, page_count from sources where id = $1', [out.source.id]))[0];
  console.log(name, '→', row.status, row.page_count);
  return row.id;
}

const chem = await makeSubject('كيمياء عضوية', 'team');
await add(chem, 'المحاضرة 1 — المركبات العضوية', 'text-lecture.pdf');

const anat = await makeSubject('تشريح', 'team');
await add(anat, 'المحاضرة 1 — الجهاز الهيكلي', 'text-lecture.pdf');

await makeSubject('فيزياء عامة', 'team');

const priv = await makeSubject('ملاحظاتي', 'private');
await add(priv, 'ملخص المحاضرة 3', 'text-lecture.pdf');

const gate = await makeSubject('مادة الفحص', 'team');
const extractedId = await add(gate, 'محاضرة 100 صفحة', 'lecture-100.pdf');
const ocrId = await add(gate, 'محاضرة ممسوحة', 'scanned-lecture.pdf');
const failedId = await add(gate, 'ملف تالف', 'corrupt.pdf');

fs.writeFileSync(
  '/tmp/gate-state.json',
  JSON.stringify({ subjectId: gate.id, extractedId, ocrId, failedId }),
);
console.log('gate state saved');
process.exit(0);
