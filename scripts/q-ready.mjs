import { getClient } from '../lib/db.mjs';
const c = await getClient();
const r = await c.query("select status, count(*)::int n, min(created_at)::text first, max(created_at)::text last from sources group by 1 order by 2 desc");
console.log(JSON.stringify(r.rows, null, 1));
const t = await c.query("select id, title, status, created_at::text from sources where status = 'ready' order by created_at desc limit 5");
console.log(JSON.stringify(t.rows, null, 1));
await c.close();
