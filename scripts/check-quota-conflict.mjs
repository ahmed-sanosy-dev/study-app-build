import { reserve } from '../lib/models/quota.mjs';
const dayKey = new Date().toISOString().slice(0, 10);
const a = await reserve({ provider: 'gemini', modelId: 'gemini-3.5-flash-lite', purpose: 'chat', dayKey });
const b = await reserve({ provider: 'gemini', modelId: 'gemini-3.5-flash-lite', purpose: 'chat', dayKey });
console.log(JSON.stringify({ first: a, second: b }));
process.exit(0);
