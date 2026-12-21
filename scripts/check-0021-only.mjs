// اختبار حقيقي على قاعدة اتبنت من الترحيلات من غير 0015–0018:
// الجداول دي جاية من 0021 لوحده. بنجرب حذف الحساب ومفاتيح الدخول عليها.
import { query } from '../lib/db.mjs';
import { createUser } from '../lib/users.mjs';
import { bootstrapUser } from '../lib/bootstrap.mjs';
import { deleteAccount, accountInventory } from '../lib/account.mjs';
import { listPasskeys, registrationOptions, deletePasskey } from '../lib/passkeys.mjs';

const out = {};
const email = 'only21@test.local';
await query('delete from local_users where email = $1', [email]);
const userId = await createUser({ email, password: 'testtest12', fullName: 'Only21' });
await bootstrapUser({ userId, fullName: 'Only21', email });

// 1) مفاتيح الدخول: الجدول موجود، ونقدر نكتب ونقرا ونمسح
const opts = await registrationOptions({ userId, userName: email });
out.passkeyChallenge = !!opts?.challenge;
await query(
  "insert into passkeys (user_id, credential_id, public_key, label) values ($1,$2,$3,'جهاز الاختبار')",
  [userId, 'cred-21-' + Date.now(), 'pk-test']
);
const list = await listPasskeys({ userId });
out.passkeysAfterInsert = list.length;
if (list[0]) await deletePasskey({ userId, id: list[0].id });
out.passkeysAfterDelete = (await listPasskeys({ userId })).length;

// 2) حذف الحساب: البصمة في deleted_accounts
out.inventory = await accountInventory({ userId });
await deleteAccount({ userId });
const tomb = await query('select count(*)::int c from deleted_accounts where id = $1', [userId]);
out.tombstone = tomb[0].c;
const gone = await query('select count(*)::int c from local_users where id = $1', [userId]);
out.userRowAfterDelete = gone[0].c;

console.log(JSON.stringify(out, null, 1));
process.exit(0);
