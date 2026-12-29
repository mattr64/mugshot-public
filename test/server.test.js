// Runs the API as Vercel would, against a pretend Redis, and as the Mac does.
import test from 'node:test';
import assert from 'node:assert/strict';
import { start } from './support/start.js';

const PHOTO = 'data:image/jpeg;base64,AAAA';

const client = (server, ip = '1.2.3.4') => {
  const jar = {};
  return async (p, body, method = body ? 'POST' : 'GET') => {
    const res = await server(p, { method, headers: { 'x-real-ip': ip, 'content-type': 'application/json', cookie: Object.entries(jar).map((e) => e.join('=')).join('; ') }, body: body && JSON.stringify(body) });
    for (const c of res.cookies) { const [k, v] = c.split(';')[0].split('='); jar[k] = v; }
    return res;
  };
};

test('hosted: locked, capped, logged and shared between copies', async (t) => {
  const server = await start({ VERCEL: '1', FAKE_REDIS: '1', ADMIN_PIN: 'a-long-pin-9' });
  t.after(server.stop);
  const stranger = client(server, '6.6.6.6');
  for (const [p, b] of [['/api/config'], ['/api/analyse', { modeId: 'coffee', image: PHOTO }], ['/api/orders'], ['/api/preview', { image: PHOTO }]]) assert.equal((await stranger(p, b)).status, 401, p);
  assert.equal((await stranger('/api/admin/log')).status, 401);
  assert.equal((await stranger('/api/gate', { code: '' })).status, 401, 'no code set must not mean an empty code works');

  const admin = client(server);
  assert.equal((await admin('/api/admin/login', { pin: 'nope' })).status, 401);
  assert.equal((await admin('/api/admin/login', { pin: 'a-long-pin-9' })).status, 200);
  const { config } = (await admin('/api/admin/config')).json;
  assert.equal(config.brand.theme, 'dashboard');
  assert.equal(config.llm.provider, 'gemini');
  config.llm.gemini.apiKey = 'GOODKEY••••••••';
  config.security.accessCode = 'espresso7';
  config.security.dailyLimit = 2;
  config.brand.words = { dashboard: { ready: 'Hot stuff', nonsense: 'x' } };
  assert.equal((await admin('/api/admin/config', config, 'PUT')).status, 200);

  const kiosk = client(server, '5.5.5.5');
  assert.equal((await kiosk('/api/gate', { code: 'wrong1' })).status, 401);
  assert.equal((await kiosk('/api/gate', { code: 'espresso7' })).status, 200);
  assert.deepEqual((await kiosk('/api/config')).json.config.brand.words, { dashboard: { ready: 'Hot stuff' } });
  assert.doesNotMatch((await kiosk('/api/config')).text, /GOODKEY|espresso7|a-long-pin/);
  assert.equal((await kiosk('/api/admin/config')).status, 401, 'the kiosk code is not an admin code');

  for (const want of ['OK', 'OK', 'limit']) {
    const r = await kiosk('/api/analyse', { modeId: 'coffee', image: PHOTO });
    if (want === 'OK') assert.match(r.text, /"pick"/, r.text.slice(-300));
    else assert.match(r.text, /limit of AI photos/);
  }
  assert.equal((await server.aiCalls()).length, 2);
  assert.ok((await server.aiCalls()).every((a) => a === 'Bearer GOODKEY'), 'the pasted dots are gone');

  await admin('/api/events', { people: 3 });
  const stats = (await admin('/api/admin/stats')).json;
  assert.deepEqual([stats.verdicts, stats.errors, stats.peopleToday, stats.turnsToday], [2, 1, 3, 2]);
  assert.equal((await admin('/api/admin/people', { people: 40 })).json.peopleToday, 40);
  assert.equal((await kiosk('/api/ping')).json.people, 40);
  assert.equal((await admin('/api/orders')).json.orders.length, 2);
  const { log } = (await admin('/api/admin/log')).json;
  assert.deepEqual(log.map((l) => [l.ok, l.ip]), [[false, '5.5.5.5'], [true, '5.5.5.5'], [true, '5.5.5.5'], [false, '5.5.5.5'], [false, '1.2.3.4'], [false, '6.6.6.6']]);

  const again = (await admin('/api/admin/config')).json.config;
  assert.doesNotMatch(JSON.stringify(again), /GOODKEY|espresso7/);
  again.security.accessCode = 'flatwhite8';
  await admin('/api/admin/config', again, 'PUT');
  assert.equal((await kiosk('/api/ping')).status, 401, 'a new code signs the old kiosk out');
  assert.equal((await admin('/api/ping')).status, 200);

  let last;
  for (let i = 0; i < 11; i++) last = await stranger('/api/admin/login', { pin: `guess${i}` });
  assert.equal(last.status, 429);
});

test('hosted: a key set in Vercel is used, under either name', async (t) => {
  const server = await start({ VERCEL: '1', FAKE_REDIS: '1', ADMIN_PIN: 'a-long-pin-9', GEMINI_KEY: 'FROMVERCEL\n' });
  t.after(server.stop);
  const admin = client(server);
  await admin('/api/admin/login', { pin: 'a-long-pin-9' });
  assert.equal((await admin('/api/admin/config')).json.meta.hasGeminiKey, true);
  assert.match((await admin('/api/analyse', { modeId: 'coffee', image: PHOTO })).text, /"pick"/);
  assert.deepEqual(await server.aiCalls(), ['Bearer FROMVERCEL']);
});

test('hosted: refuses the default PIN', async (t) => {
  const weak = await start({ VERCEL: '1', FAKE_REDIS: '1' });
  t.after(weak.stop);
  const res = await client(weak)('/api/admin/login', { pin: '1234' });
  assert.equal(res.status, 403);
});

test('hosted with no storage: a free showcase that never calls an AI, even with a key', async (t) => {
  const server = await start({ VERCEL: '1', GEMINI_KEY: 'K', ADMIN_PIN: 'a-long-pin-9' });
  t.after(server.stop);
  const visitor = client(server);
  const { config } = (await visitor('/api/config')).json;
  assert.equal(config.engine, 'demo');
  assert.match(config.content.terms, /never leaves this page/);
  assert.match((await visitor('/api/analyse', { modeId: 'coffee' })).text, /"pick"/, 'no photo needed');
  assert.deepEqual(await server.aiCalls(), []);
  assert.equal((await visitor('/api/admin/log')).status, 401);
  await visitor('/api/admin/login', { pin: 'a-long-pin-9' });
  assert.deepEqual((await visitor('/api/admin/log')).json.log, [], 'no addresses are kept');
  assert.equal((await visitor('/api/admin/test', { modeId: 'coffee', image: PHOTO, provider: 'gemini' })).status, 422);
  assert.deepEqual(await server.aiCalls(), [], 'nor through the Test lab');
});

test('with an AI connected, a photo is still required', async (t) => {
  const server = await start({ VERCEL: '1', FAKE_REDIS: '1', ADMIN_PIN: 'a-long-pin-9', GEMINI_KEY: 'K' });
  t.after(server.stop);
  const admin = client(server);
  await admin('/api/admin/login', { pin: 'a-long-pin-9' });
  assert.match((await admin('/api/analyse', { modeId: 'coffee' })).text, /No usable photo/);
  assert.deepEqual(await server.aiCalls(), []);
});

test('on a Mac: no access code, old totals kept', async (t) => {
  const mac = await start({ OLD_STATS: '1' });
  t.after(mac.stop);
  const kiosk = client(mac);
  assert.equal((await kiosk('/api/config')).status, 200);
  assert.equal((await kiosk('/api/ping')).json.people, 0, 'today starts at nought');
  assert.equal((await kiosk('/api/admin/login', { pin: '1234' })).status, 200);
  const s = (await kiosk('/api/admin/stats')).json;
  assert.deepEqual([s.people, s.picks.coffee['Flat White'], s.metrics.coffee.x.sum], [96, 2, 30]);
});
