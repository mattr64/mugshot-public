// Where counters, orders and the activity log live. One small set of Redis commands, two homes:
// Upstash Redis when hosted (several copies of the server share it), or data/state.json on a Mac.
import fs from 'node:fs';
import path from 'node:path';

export const HOSTED = !!process.env.VERCEL;
const URL_ = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL || '';
export const TOKEN = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN || '';
export const REMOTE = !!(URL_ && TOKEN);
// On Vercel with no database: a free showcase. Made-up verdicts, no AI, and nothing kept beyond this copy's memory
export const SHOWCASE = HOSTED && !REMOTE;
export const DATA_DIR = path.resolve(process.env.DATA_DIR || 'data');

async function remote(commands) {
  const res = await fetch(`${URL_}/pipeline`, {
    method: 'POST',
    headers: { authorization: `Bearer ${TOKEN}`, 'content-type': 'application/json' },
    body: JSON.stringify(commands),
    signal: AbortSignal.timeout(5000),
  });
  if (!res.ok) throw new Error(`Storage replied ${res.status}`);
  return (await res.json()).map((r) => {
    if (r.error) throw new Error(`Storage: ${r.error}`);
    return r.result;
  });
}

// ---- The same commands, in memory and on disk ----
const FILE = path.join(DATA_DIR, 'state.json');
const mem = new Map(); // key → { v, exp }
let loaded = false;
let timer;

function loadLocal() {
  loaded = true;
  try {
    for (const [k, e] of JSON.parse(fs.readFileSync(FILE, 'utf8'))) mem.set(k, e);
  } catch {
    try {
      importOldStats(JSON.parse(fs.readFileSync(path.join(DATA_DIR, 'stats.json'), 'utf8')));
    } catch { /* a fresh start */ }
  }
}
// Totals saved before counters moved here
function importOldStats(s) {
  const f = { since: s.since };
  for (const k of ['people', 'locks', 'captures', 'verdicts', 'errors', 'costUsd']) f[k] = String(s[k] || 0);
  for (const [m, picks] of Object.entries(s.picks || {})) for (const [name, n] of Object.entries(picks)) f[`pick|${m}|${name}`] = String(n);
  for (const [m, ms] of Object.entries(s.metrics || {})) for (const [k, x] of Object.entries(ms)) Object.assign(f, { [`sum|${m}|${k}`]: String(x.sum), [`n|${m}|${k}`]: String(x.n), [`label|${m}|${k}`]: x.label });
  mem.set('stats', { v: f });
}
function persist() {
  if (SHOWCASE) return;
  clearTimeout(timer);
  timer = setTimeout(() => {
    try {
      fs.mkdirSync(DATA_DIR, { recursive: true });
      // Camera frames for the zone editor are never written to disk
      fs.writeFileSync(`${FILE}.tmp`, JSON.stringify([...mem].filter(([k]) => k !== 'preview')));
      fs.renameSync(`${FILE}.tmp`, FILE);
    } catch { /* counters are best-effort */ }
  }, 1000);
  timer.unref?.();
}
const entry = (k, blank) => {
  const e = mem.get(k);
  if (e && !(e.exp < Date.now())) return e;
  mem.delete(k);
  if (blank === undefined) return null;
  const fresh = { v: blank };
  mem.set(k, fresh);
  return fresh;
};
const ops = {
  GET: (k) => entry(k)?.v ?? null,
  SET: (k, v, ex, s) => { mem.set(k, { v: String(v), ...(ex ? { exp: Date.now() + s * 1000 } : {}) }); return 'OK'; },
  DEL: (...ks) => ks.filter((k) => mem.delete(k)).length,
  INCR: (k) => { const e = entry(k, '0'); return +(e.v = String(+e.v + 1)); },
  EXPIRE: (k, s) => { const e = entry(k); if (e) e.exp = Date.now() + s * 1000; return e ? 1 : 0; },
  HSET: (k, ...fv) => { const h = entry(k, {}).v; for (let i = 0; i < fv.length; i += 2) h[fv[i]] = String(fv[i + 1]); return fv.length / 2; },
  HSETNX: (k, f, v) => { const h = entry(k, {}).v; if (f in h) return 0; h[f] = String(v); return 1; },
  HINCRBY: (k, f, n) => { const h = entry(k, {}).v; return +(h[f] = String((+h[f] || 0) + +n)); },
  HINCRBYFLOAT: (k, f, n) => { const h = entry(k, {}).v; return (h[f] = String(Math.round(((+h[f] || 0) + +n) * 1e6) / 1e6)); },
  HMGET: (k, ...fs_) => { const h = entry(k)?.v || {}; return fs_.map((f) => h[f] ?? null); },
  HGETALL: (k) => Object.entries(entry(k)?.v || {}).flat(),
  HDEL: (k, ...fs_) => { const h = entry(k)?.v || {}; return fs_.filter((f) => f in h && delete h[f]).length; },
  LPUSH: (k, v) => entry(k, []).v.unshift(String(v)),
  LTRIM: (k, a, b) => { const e = entry(k); if (e) e.v = e.v.slice(a, b + 1); return 'OK'; },
  LRANGE: (k, a, b) => (entry(k)?.v || []).slice(a, b + 1),
};
function local(commands) {
  if (!loaded && !SHOWCASE) loadLocal();
  const out = commands.map(([op, ...args]) => ops[op](...args));
  if (commands.some(([op]) => !/^(GET|HMGET|HGETALL|LRANGE)$/.test(op))) persist();
  return out;
}

export const run = async (...commands) => {
  if (REMOTE) return remote(commands);
  return local(commands);
};
export const pairs = (flat) => Object.fromEntries(Array.from({ length: flat.length / 2 }, (_, i) => [flat[i * 2], flat[i * 2 + 1]]));
