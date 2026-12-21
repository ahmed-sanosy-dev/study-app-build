// قاعدة تطوير محلية: PGlite بيفتح سوكيت ببروتوكول Postgres،
// فالتطبيق بيتكلم مع pg زي ما بيكلم Supabase بالظبط.
import { PGlite } from '@electric-sql/pglite';
import { PGLiteSocketServer } from '@electric-sql/pglite-socket';

const dir = process.env.PGLITE_DIR || './data/pg';
const port = Number(process.env.DEV_DB_PORT || 5433);
const db = new PGlite(dir);
await db.waitReady;
const server = new PGLiteSocketServer({ db, port, host: '127.0.0.1' });
await server.start();
console.log('pglite socket ready on 127.0.0.1:' + port);

for (const sig of ['SIGTERM', 'SIGINT']) {
  process.on(sig, async () => {
    await server.stop().catch(() => {});
    await db.close().catch(() => {});
    process.exit(0);
  });
}
