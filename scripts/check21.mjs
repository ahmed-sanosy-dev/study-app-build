import { getClient } from '../lib/db.mjs';
const c = await getClient();
const q = async (s) => (await c.query(s)).rows;
console.log('passkeys cols', (await q("select column_name from information_schema.columns where table_name='passkeys' order by 1")).map(r=>r.column_name).join(','));
console.log('deleted_accounts', (await q("select column_name from information_schema.columns where table_name='deleted_accounts'")).map(r=>r.column_name).join(','));
console.log('plan_items new', (await q("select column_name from information_schema.columns where table_name='plan_items' and column_name in ('kind','page_from','page_to')")).map(r=>r.column_name).join(','));
console.log('profiles new', (await q("select column_name from information_schema.columns where table_name='profiles' and column_name in ('is_guest','guest_expires_at','deleted_at')")).map(r=>r.column_name).join(','));
console.log('guest idx', (await q("select indexname from pg_indexes where indexname='profiles_guest_idx'")).length);
await c.close();
