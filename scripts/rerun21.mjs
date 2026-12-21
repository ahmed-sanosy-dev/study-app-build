import fs from 'node:fs';
import { getClient } from '../lib/db.mjs';
const c = await getClient();
await c.exec(fs.readFileSync('db/migrations/0021_prod_features.sql', 'utf8'));
console.log('0021 second run: ok');
await c.close();
