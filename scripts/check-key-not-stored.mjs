// فحص أمني: المفتاح ميتخزنش في القاعدة في أي جدول.
import pg from 'pg';
const c = new pg.Client({ connectionString: 'postgres://postgres@127.0.0.1:5433/postgres' });
await c.connect();
const needle = 'AIzaSyTEST';
const tables = ['chat_messages', 'model_events', 'model_usage', 'settings', 'usage_log', 'profiles'];
const hits = {};
for (const t of tables) {
  try {
    const cols = (await c.query(
      `select column_name from information_schema.columns where table_name = $1 and data_type in ('text','character varying','jsonb','json')`,
      [t]
    )).rows.map((r) => r.column_name);
    let n = 0;
    for (const col of cols) {
      const r = await c.query(`select count(*)::int n from ${t} where ${col}::text like $1`, ['%' + needle + '%']);
      n += r.rows[0].n;
    }
    hits[t] = n;
  } catch (e) {
    hits[t] = 'error: ' + e.message;
  }
}
console.log(JSON.stringify(hits));
await c.end();
