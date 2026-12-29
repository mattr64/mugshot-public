// Runtime state: barista queue, anonymous counts, the activity log and the zone-editor preview.
// Photos are never stored, apart from the zone editor's camera frame, which expires after 30 seconds.
import crypto from 'node:crypto';
import { run, pairs } from './db.js';

const ZONE = 'Europe/London'; // when "today" rolls over
export const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: ZONE }).format(new Date());
const whole = (v, max = 50) => Math.max(0, Math.min(max, v | 0));

// ---- What an open kiosk asks for every few seconds, in one read ----
export async function live() {
  const day = today();
  const [[cfg, order, preview, people, turns]] = await run(['HMGET', 'live', 'cfg', 'order', 'preview', `people|${day}`, `turns|${day}`]);
  return { cfg: cfg || '0', nextOrder: 101 + (+order || 0), wantPreview: +preview > Date.now(), people: +people || 0, turns: +turns || 0 };
}
export const bumpConfig = async (json) => String((await run(['SET', 'config', json], ['HINCRBY', 'live', 'cfg', 1]))[1]);
export const readConfig = async () => (await run(['GET', 'config']))[0];

// ---- Anonymous stats (counts only) ----
const COUNTS = ['people', 'locks', 'captures', 'verdicts', 'errors', 'costUsd'];

export async function countEvents({ people = 0, locks = 0 } = {}) {
  const p = whole(people);
  const l = whole(locks);
  await run(['HSETNX', 'stats', 'since', new Date().toISOString()], ['HINCRBY', 'stats', 'people', p], ['HINCRBY', 'stats', 'locks', l], ['HINCRBY', 'live', `people|${today()}`, p]);
}
export const setPeopleToday = (n) => run(['HSET', 'live', `people|${today()}`, whole(n, 999999)]);

export async function getStats() {
  const [flat] = await run(['HGETALL', 'stats']);
  const f = pairs(flat || []);
  const out = { since: f.since || new Date().toISOString(), picks: {}, metrics: {} };
  for (const k of COUNTS) out[k] = +f[k] || 0;
  for (const [key, v] of Object.entries(f)) {
    const [kind, mode, ...rest] = key.split('|');
    const name = rest.join('|');
    if (kind === 'pick') (out.picks[mode] ||= {})[name] = +v;
    if (kind === 'n') (out.metrics[mode] ||= {})[name] = { label: f[`label|${mode}|${name}`] || name, sum: +f[`sum|${mode}|${name}`] || 0, n: +v };
  }
  return out;
}
export const resetStats = () => run(['DEL', 'stats'], ['HSET', 'stats', 'since', new Date().toISOString()], ['HSET', 'live', `people|${today()}`, 0]);

const scores = (result) => [...(result.overall ? [{ ...result.overall, key: 'overall' }] : []), ...result.metrics];

// ---- Turns: one per photo sent to the AI ----
export async function startTurn(modeId, ip) {
  const minute = `rate|${ip}|${Math.floor(Date.now() / 60000)}`;
  const [turns, perMinute, , recent] = await run(['HINCRBY', 'live', `turns|${today()}`, 1], ['INCR', minute], ['EXPIRE', minute, 120], ['LRANGE', `recent|${modeId}`, 0, 5]);
  return { turns, perMinute, recent };
}
export const cancelTurn = () => run(['HINCRBY', 'live', `turns|${today()}`, -1]);

const LOG_MAX = 1000;
export const addLog = (entry) => run(['LPUSH', 'log', JSON.stringify({ t: Date.now(), ...entry })], ['LTRIM', 'log', 0, LOG_MAX - 1]);
export const readLog = async (n = 200) => (await run(['LRANGE', 'log', 0, Math.min(n, LOG_MAX) - 1]))[0].map((l) => JSON.parse(l));
export const clearLog = () => run(['DEL', 'log']);

export const recordError = () => run(['HINCRBY', 'stats', 'captures', 1], ['HINCRBY', 'stats', 'errors', 1]);

// Counts the verdict and puts the order in the barista queue
export async function recordVerdict(mode, result, costUsd) {
  const id = mode.id;
  const [order] = await run(
    ['HINCRBY', 'live', 'order', 1],
    ['HINCRBY', 'stats', 'captures', 1],
    ['HINCRBY', 'stats', 'verdicts', 1],
    ['HINCRBYFLOAT', 'stats', 'costUsd', costUsd || 0],
    ['HINCRBY', 'stats', `pick|${id}|${result.pick.name}`, 1],
    ...scores(result).flatMap((m) => [
      ['HINCRBY', 'stats', `sum|${id}|${m.key}`, Math.round(m.value)],
      ['HINCRBY', 'stats', `n|${id}|${m.key}`, 1],
      ['HSET', 'stats', `label|${id}|${m.key}`, m.label],
    ]),
    ['LPUSH', `recent|${id}`, result.pick.id],
    ['LTRIM', `recent|${id}`, 0, 5],
  );
  const no = 100 + order;
  if (mode.sendToBarista) {
    await queueOrder({ id: crypto.randomUUID(), no, at: Date.now(), mode: mode.name, item: result.pick.name, serveNote: result.serveNote, headline: result.headline, done: false });
  }
  return { no, queued: mode.sendToBarista };
}

export async function queueOrder(o) {
  const stale = (await allOrders()).filter((x, i) => i >= 59 || gone(x)).map((x) => x.id);
  await run(['HSET', 'orders', o.id, JSON.stringify(o)], ...(stale.length ? [['HDEL', 'orders', ...stale]] : []));
}

// The kiosk's "marketing view": the same aggregate numbers a real system would sell.
export async function insights(mode) {
  const [stats, now] = await Promise.all([getStats(), live()]);
  const current = new Set(['overall', ...mode.metrics.map((m) => m.key)]); // skip scores that have since been renamed
  const picks = stats.picks[mode.id] || {};
  const total = Object.values(picks).reduce((a, b) => a + b, 0);
  const top = Object.entries(picks).sort((a, b) => b[1] - a[1])[0];
  const metrics = Object.entries(stats.metrics[mode.id] || {}).filter(([key]) => current.has(key)).map(([key, s]) => ({ key, label: s.label, avg: Math.round(s.sum / s.n) }));
  return { people: now.people, verdicts: stats.verdicts, total, top: top ? { name: top[0], share: Math.round((top[1] / total) * 100) } : null, metrics };
}

// ---- Barista queue ----
const gone = (o) => (o.done ? Date.now() - o.doneAt > 60_000 : Date.now() - o.at > 12 * 3600_000);
const allOrders = async () => Object.values(pairs((await run(['HGETALL', 'orders']))[0] || [])).map((v) => JSON.parse(v)).sort((a, b) => b.at - a.at);
export const listOrders = async () => (await allOrders()).filter((o) => !gone(o));
export async function completeOrder(id) {
  const [[raw]] = await run(['HMGET', 'orders', id]);
  if (!raw) return false;
  await run(['HSET', 'orders', id, JSON.stringify({ ...JSON.parse(raw), done: true, doneAt: Date.now() })]);
  return true;
}

// ---- Wrong codes: ten tries per address every 15 minutes ----
export async function tryAllowed(ip) {
  const [n] = await run(['INCR', `tries|${ip}`], ['EXPIRE', `tries|${ip}`, 900]);
  return n <= 10;
}
export const clearTries = (ip) => run(['DEL', `tries|${ip}`]);

// ---- Zone editor preview relay (admin may be on a different device) ----
export const requestPreview = () => run(['HSET', 'live', 'preview', Date.now() + 30_000]);
export const setPreview = (dataUrl) => run(['SET', 'preview', JSON.stringify({ dataUrl, at: Date.now() }), 'EX', 30]);
export const getPreview = async () => JSON.parse((await run(['GET', 'preview']))[0] || 'null');
