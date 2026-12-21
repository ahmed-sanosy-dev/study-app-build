import fs from 'node:fs';
import { getClient } from '../lib/db.mjs';
const c = await getClient();
const sql = fs.readFileSync('db/migrations/0020_prod_schema_sync.sql', 'utf8');
await c.exec(sql);
console.log('0020 second run: ok');
await c.close();
