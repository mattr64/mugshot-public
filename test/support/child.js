// One copy of the API in its own process, with a pretend Redis and a pretend Gemini.
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { getRequestListener } from '@hono/node-server';

const calls = [];
if (process.env.OLD_STATS) fs.writeFileSync(path.join(process.env.DATA_DIR, 'stats.json'), JSON.stringify({ since: '2026-11-23T00:00:00Z', people: 96, picks: { coffee: { 'Flat White': 2 } }, metrics: { coffee: { x: { label: 'X', sum: 30, n: 2 } } } }));
if (process.env.FAKE_REDIS) {
  const vercel = process.env.VERCEL;
  delete process.env.VERCEL;
  const store = await import('../../server/db.js?store');
  process.env.VERCEL = vercel;
  Object.assign(process.env, { KV_REST_API_URL: 'https://redis.test', KV_REST_API_TOKEN: 'token' });
  globalThis.fakeRedis = store.run;
}
const json = (v, status = 200) => new Response(JSON.stringify(v), { status, headers: { 'content-type': 'application/json' } });
globalThis.fetch = async (url, init) => {
  if (String(url).startsWith('https://redis.test')) return json((await globalThis.fakeRedis(...JSON.parse(init.body))).map((result) => ({ result })));
  if (init.method !== 'POST') return new Response(''); // the connection-speed check, which carries no photo
  calls.push(new Headers(init.headers).get('authorization'));
  const answer = { clothing: [{ item: 'hoodie', colour: 'navy' }], eyes: 'open', expression: 'smiling', posture: 'upright', lighting: 'normal', scores: { eyes_tired: 20, expression_tired: 30, posture_tired: 40 }, shortlist: { first: 'flat-white', second: 'americano', third: 'mocha' } };
  return json({ model: 'fake', choices: [{ message: { content: JSON.stringify(answer) } }], usage: { prompt_tokens: 10, completion_tokens: 5 } });
};
const { default: app } = await import('../../server/app.js');
const server = http.createServer((req, res) => (req.url === '/__calls' ? res.end(JSON.stringify(calls)) : getRequestListener((r) => app.fetch(r))(req, res)));
server.listen(0, '127.0.0.1', () => process.send(server.address().port));
