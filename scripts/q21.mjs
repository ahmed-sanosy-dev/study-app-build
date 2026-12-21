import { query } from '../lib/db.mjs';
const one = async (s) => (await query(s))[0];
console.log(JSON.stringify({
  tombstones: (await one('select count(*)::int c from deleted_accounts')).c,
  userRow: (await one("select count(*)::int c from local_users where email='only21@test.local'")).c,
  passkeys: (await one('select count(*)::int c from passkeys')).c,
  profiles: (await one('select count(*)::int c from profiles')).c,
}));
process.exit(0);
