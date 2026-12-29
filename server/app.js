// Everything under /api. server/index.js runs it on a Mac, api/index.js runs it on Vercel.
import { Hono } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import * as config from './config.js';
import * as state from './state.js';
import * as auth from './auth.js';
import { HOSTED, SHOWCASE } from './db.js';
import { analyse, demoAnalyse, recall, FriendlyError } from './llm.js';
import { localStatus, startPull, pullState, warm } from './local.js';
import { LINES } from './linebank.js';
import { MODELS, LOCAL_MODELS, GEMINI_MODELS, MODE_TEMPLATE } from './defaults.js';

config.load();
const app = new Hono();

const parseImage = (dataUrl) => {
  const m = /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/.exec(dataUrl || '');
  return m ? { mediaType: m[1], data: m[2] } : null;
};

// Vercel sets x-real-ip itself, so visitors can't fake it. On a Mac, index.js passes the connection's address.
const ipOf = (c) => String((HOSTED ? c.req.header('x-real-ip') : c.env?.ip) || 'unknown').replace(/^::ffff:/, '').slice(0, 45);
const isAdmin = (c) => !config.pinTooWeak() && auth.valid(c, 'admin', config.adminPin());
const log = async (entry) => SHOWCASE || state.addLog(entry).catch((err) => console.error('[log]', err.message));

app.onError((err, c) => {
  console.error('[api]', err);
  return c.json({ error: 'The server had a problem. Try again.', code: err.code || 'internal' }, 503);
});

// Load the latest settings before anything else
app.use('/api/*', async (c, next) => {
  const now = await state.live();
  await config.sync(now.cfg);
  c.set('live', now);
  c.header('cache-control', 'no-store');
  return next();
});

// ---------- Access code (hosted copies) ----------

app.get('/api/gate', (c) => {
  if (!config.gated()) auth.issue(c, 'site', config.accessCode());
  return c.json({ open: !config.gated(), hasCode: !!config.accessCode(), pinTooWeak: config.pinTooWeak() });
});

app.post('/api/gate', async (c) => {
  const { code } = await c.req.json().catch(() => ({}));
  const ip = ipOf(c);
  if (!(await state.tryAllowed(ip))) return c.json({ error: 'Too many tries. Wait 15 minutes.' }, 429);
  if (!config.accessCode() || !auth.same(String(code || '').trim(), config.accessCode())) {
    await log({ ip, source: 'access code', ok: false, note: 'Wrong access code' });
    return c.json({ error: 'That code is not right.' }, 401);
  }
  await state.clearTries(ip);
  auth.issue(c, 'site', config.accessCode());
  return c.json({ ok: true });
});

const OPEN = ['/api/gate', '/api/admin/login'];
app.use('/api/*', async (c, next) => {
  if (!config.gated() || OPEN.includes(c.req.path)) return next();
  if ((config.accessCode() && auth.valid(c, 'site', config.accessCode())) || isAdmin(c)) return next();
  return c.json({ error: 'This page needs the access code.', code: c.req.path.startsWith('/api/admin/') ? 'admin' : 'gate' }, 401);
});

// ---------- Kiosk API ----------

app.get('/api/config', (c) => c.json({ revision: config.getRevision(), config: config.publicConfig() }));

// Changes with every new version (or restart, on a Mac), so an open kiosk knows to reload itself
const BUILD = process.env.VERCEL_DEPLOYMENT_ID || Date.now().toString(36);
app.get('/api/ping', (c) => {
  const { wantPreview, nextOrder, people } = c.get('live');
  return c.json({ build: BUILD, revision: config.getRevision(), wantPreview, nextOrder, people });
});

app.post('/api/events', async (c) => {
  await state.countEvents(await c.req.json().catch(() => ({})));
  return c.json({ ok: true });
});

app.post('/api/preview', bodyLimit({ maxSize: 1024 * 1024 }), async (c) => {
  const { image } = await c.req.json().catch(() => ({}));
  if (c.get('live').wantPreview && parseImage(image)) await state.setPreview(image);
  return c.json({ ok: true });
});

let inFlight = 0;
async function runAnalysis({ modeId, image, context, provider }, { allowDisabled = false, trace, ip = 'unknown' } = {}) {
  const cfg = config.get();
  const mode = cfg.modes.find((m) => m.id === modeId && (allowDisabled || m.enabled));
  if (!mode || !mode.items.some((i) => i.enabled)) throw new FriendlyError('That mode is switched off.', 'mode');
  const forced = ['claude', 'local', 'gemini'].includes(provider) ? provider : undefined;
  const demo = config.isDemo() && !forced;
  if (SHOWCASE && forced) throw new FriendlyError('Connect a database first, so AI use can be counted and capped.', 'mode');
  const img = parseImage(image);
  if (!img && !demo) throw new FriendlyError('No usable photo arrived.', 'image');
  if (inFlight >= 3) throw new FriendlyError('Too many people at once! Try again in a second.', 'busy');
  inFlight++;
  try {
    if (!demo && (forced || cfg.llm.provider) !== 'local') await reserve(cfg, mode, ip);
    return demo
      ? { mode, ...(await demoAnalyse({ mode })) }
      : { mode, ...(await analyse({ cfg, mode, image: img, context, key: config.apiKey(), geminiKey: config.geminiKey(), provider: forced, trace })) };
  } finally {
    inFlight--;
  }
}

// Keeps the bill bounded, whoever is pressing the button
async function reserve(cfg, mode, ip) {
  const { turns, perMinute, recent } = await state.startTurn(mode.id, ip);
  const stop = async (message, code) => {
    await state.cancelTurn();
    throw new FriendlyError(message, code);
  };
  if (turns > cfg.security.dailyLimit) await stop(cfg.security.dailyLimit ? "That's today's limit of AI photos. The stand team can raise it in the control room." : 'AI photos are paused. The stand team can switch them back on in the control room.', 'daily_limit');
  if (perMinute > 20) await stop('That was a lot of photos in one minute. Give it a moment.', 'too_fast');
  recall(mode.id, recent);
}

app.post('/api/analyse', bodyLimit({ maxSize: 4 * 1024 * 1024 }), async (c) => {
  const body = await c.req.json().catch(() => ({}));
  delete body.provider; // only the Test lab may choose the engine
  const ip = ipOf(c);
  if (!config.get().kiosk.showJson) {
    const { status, data } = await verdict(body, ip);
    return c.json(data, status);
  }
  // JSON view on: one line per message as it happens, then the verdict on the last line
  const enc = new TextEncoder();
  return new Response(
    new ReadableStream({
      async start(ctl) {
        const send = (o) => { try { ctl.enqueue(enc.encode(`${JSON.stringify(o)}\n`)); } catch { /* kiosk went away */ } };
        send({ final: await verdict(body, ip, (t) => send({ trace: t })) });
        try { ctl.close(); } catch { /* already closed */ }
      },
    }),
    { headers: { 'content-type': 'application/x-ndjson', 'cache-control': 'no-store' } },
  );
});

const logged = (out, started) => ({ ok: true, mode: out.mode.name, pick: out.result.pick.name, score: out.result.overall?.value, ms: Date.now() - started, model: out.meta.model, tokens: out.meta.usage ? (out.meta.usage.input_tokens || 0) + (out.meta.usage.output_tokens || 0) : 0 });
const failed = (err, body, started) => ({ ok: false, mode: config.get().modes.find((m) => m.id === body.modeId)?.name || '', ms: Date.now() - started, code: err.code || 'internal', note: err instanceof FriendlyError ? err.message : 'Internal error' });

async function verdict(body, ip, trace) {
  const started = Date.now();
  try {
    // The photo lives only inside this request; nothing below stores it.
    const out = await runAnalysis(body, { trace, ip });
    const { mode, result, meta } = out;
    const order = await state.recordVerdict(mode, result, meta.costUsd);
    const [insights] = await Promise.all([state.insights(mode), log({ ip, source: 'kiosk', order: order.no, ...logged(out, started) })]);
    return { status: 200, data: { result, meta, order, insights } };
  } catch (err) {
    await Promise.all([state.recordError().catch(() => {}), log({ ip, source: 'kiosk', ...failed(err, body, started) })]);
    const friendly = err instanceof FriendlyError;
    if (!friendly) console.error('[analyse]', err);
    return { status: friendly ? 422 : 500, data: { error: friendly ? err.message : 'Something went wrong in the machine.', code: err.code || 'internal' } };
  }
}

// ---------- Barista ----------

app.get('/api/orders', async (c) => c.json({ orders: await state.listOrders() }));
app.post('/api/orders/:id/done', async (c) => c.json({ ok: await state.completeOrder(c.req.param('id')) }));

// ---------- Admin ----------

app.post('/api/admin/login', async (c) => {
  const { pin } = await c.req.json().catch(() => ({}));
  const ip = ipOf(c);
  if (config.pinTooWeak()) return c.json({ error: 'Set ADMIN_PIN (8 characters or more) in Vercel, then redeploy.' }, 403);
  if (!(await state.tryAllowed(ip))) return c.json({ error: 'Too many tries. Wait 15 minutes.' }, 429);
  if (!auth.same(String(pin || ''), config.adminPin())) {
    await log({ ip, source: 'control room', ok: false, note: 'Wrong PIN' });
    await new Promise((r) => setTimeout(r, 600));
    return c.json({ error: 'Wrong PIN' }, 401);
  }
  await state.clearTries(ip);
  auth.issue(c, 'admin', config.adminPin());
  auth.issue(c, 'site', config.accessCode()); // signing in here opens the kiosk too
  return c.json({ ok: true });
});

app.post('/api/admin/logout', (c) => {
  auth.clear(c, 'admin');
  return c.json({ ok: true });
});

app.use('/api/admin/*', async (c, next) => {
  if (c.req.path === '/api/admin/login') return next();
  if (!isAdmin(c)) return c.json({ error: 'Not signed in' }, 401);
  return next();
});

app.get('/api/admin/config', (c) => c.json({ ...config.adminConfig(), models: MODELS, localModels: LOCAL_MODELS, geminiModels: GEMINI_MODELS, modeTemplate: MODE_TEMPLATE, factoryLines: LINES }));

// Local AI: status uses the values typed in the admin (not yet saved) so you can test before saving
app.post('/api/admin/local/status', async (c) => {
  const body = await c.req.json().catch(() => ({}));
  return c.json(await localStatus({ ...config.get().llm.local, ...body }));
});
app.post('/api/admin/local/pull', async (c) => {
  const body = await c.req.json().catch(() => ({}));
  return c.json(await startPull({ ...config.get().llm.local, ...body }));
});
app.get('/api/admin/local/pull', (c) => c.json(pullState()));
app.post('/api/admin/local/warm', async (c) => {
  await warm(config.get().llm.local);
  return c.json(await localStatus(config.get().llm.local));
});

app.put('/api/admin/config', bodyLimit({ maxSize: 4 * 1024 * 1024 }), async (c) => {
  const body = await c.req.json().catch(() => null);
  if (!body || typeof body !== 'object') return c.json({ error: 'Invalid config' }, 400);
  const typed = String(body.security?.accessCode || '').trim();
  if (HOSTED && typed && typed.length < 6) return c.json({ error: 'Use at least 6 characters for the access code.' }, 400);
  const before = JSON.stringify(config.get().llm.local) + config.get().llm.provider;
  config.save(body);
  await config.publish();
  if (config.accessCode()) auth.issue(c, 'site', config.accessCode()); // a new code signs everyone else out
  if (!config.pinTooWeak()) auth.issue(c, 'admin', config.adminPin());
  const llm = config.get().llm;
  if (!HOSTED && llm.provider === 'local' && before !== JSON.stringify(llm.local) + llm.provider) warm(llm.local);
  return c.json(config.adminConfig());
});

app.post('/api/admin/reset', async (c) => {
  config.reset();
  await config.publish();
  return c.json(config.adminConfig());
});

const statsNow = async () => {
  const [stats, now] = await Promise.all([state.getStats(), state.live()]);
  return { ...stats, peopleToday: now.people, turnsToday: now.turns, dailyLimit: config.get().security.dailyLimit };
};
app.get('/api/admin/stats', async (c) => c.json(await statsNow()));
app.post('/api/admin/stats/reset', async (c) => {
  await state.resetStats();
  return c.json(await statsNow());
});
app.post('/api/admin/people', async (c) => {
  const { people } = await c.req.json().catch(() => ({}));
  await state.setPeopleToday(people);
  return c.json(await statsNow());
});

app.get('/api/admin/log', async (c) => c.json({ log: await state.readLog() }));
app.post('/api/admin/log/clear', async (c) => {
  await state.clearLog();
  return c.json({ log: [] });
});

app.post('/api/admin/preview/request', async (c) => {
  await state.requestPreview();
  return c.json({ ok: true });
});
app.get('/api/admin/preview', async (c) => c.json({ preview: await state.getPreview() }));

app.post('/api/admin/test', bodyLimit({ maxSize: 6 * 1024 * 1024 }), async (c) => {
  const body = await c.req.json().catch(() => ({}));
  const ip = ipOf(c);
  const started = Date.now();
  try {
    const out = await runAnalysis({ ...body, context: { localTime: new Date().toTimeString().slice(0, 5) } }, { allowDisabled: true, ip });
    await log({ ip, source: 'test lab', ...logged(out, started) });
    return c.json({ result: out.result, meta: out.meta, debug: out.debug });
  } catch (err) {
    await log({ ip, source: 'test lab', ...failed(err, body, started) });
    return c.json({ error: err.message, code: err.code || 'internal' }, err instanceof FriendlyError ? 422 : 500);
  }
});

export default app;
