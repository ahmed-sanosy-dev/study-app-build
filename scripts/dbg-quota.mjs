// تشخيص: أول خطأ حقيقي في مسار الحصص جوه معاملة مستخدم.
import { asUser } from '../lib/db.mjs';
import { readUsage, reserve, clearCache } from '../lib/models/quota.mjs';

const userId = process.argv[2];
const dayKey = new Date().toISOString().slice(0, 10);
clearCache();
const out = await asUser(userId, async () => {
  const steps = {};
  try {
    steps.read = await readUsage({ provider: 'gemini', modelId: 'gemini-3.5-flash-lite', dayKey, fresh: true });
  } catch (e) {
    steps.readError = String(e.message || e);
    return steps;
  }
  try {
    steps.reserve = await reserve({ provider: 'gemini', modelId: 'gemini-3.5-flash-lite', purpose: 'chat', dayKey });
  } catch (e) {
    steps.reserveError = String(e.message || e);
  }
  return steps;
});
console.log(JSON.stringify(out, null, 2));
process.exit(0);
