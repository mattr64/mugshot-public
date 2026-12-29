import net from 'node:net';
import Anthropic from '@anthropic-ai/sdk';
import { MODELS, GEMINI_BASE } from './defaults.js';
import { buildSchema, buildSystem, buildTagSchema, buildTagSystem, buildUserText, enabledItems } from './prompt.js';
import { composeLines, cleanClothing, itemKind, ITEM_RANK, ENERGY, MOOD, EYES, POSTURE, LIGHTING } from '../public/js/shared/lines.js';
import { callLocal, withoutPhoto } from './local.js';

// Node gives each of a site's addresses half a second to pick up, then reports "could not
// connect". On a phone hotspot or busy show Wi-Fi that is too short, so allow time for a
// lost packet to be sent again.
net.setDefaultAutoSelectFamilyAttemptTimeout(2500);

let client;
let clientKey = '';

function getClient(key, baseURL) {
  const id = `${key}|${baseURL}`;
  if (!client || clientKey !== id) {
    client = new Anthropic({ apiKey: key, baseURL: baseURL || undefined, timeout: 45_000, maxRetries: 1 });
    clientKey = id;
  }
  return client;
}

export function estimateCost(model, usage = {}) {
  const p = MODELS[model];
  if (!p) return null;
  const write = usage.cache_creation_input_tokens || 0;
  const read = usage.cache_read_input_tokens || 0;
  const usd =
    ((usage.input_tokens || 0) * p.input + write * p.input * 1.25 + read * p.cacheRead + (usage.output_tokens || 0) * p.output) / 1e6;
  return Math.round(usd * 1e5) / 1e5;
}

const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, n));
const str = (v, max, fallback = '') => (typeof v === 'string' && v.trim() ? v.trim().slice(0, max) : fallback);

const oneOf = (v, list, fallback = '') => (list.includes(v) ? v : fallback);
const score = (v) => (Number.isFinite(+v) && v !== null && v !== '' ? clamp(Math.round(+v), 0, 100) : 50);

// The big number is simply the average of the scores under it, so anyone can check the sum.
const overallOf = (mode, metrics) =>
  mode.overall.label && metrics.length ? { ...mode.overall, value: Math.round(metrics.reduce((n, m) => n + m.value, 0) / metrics.length) } : null;

const factsOf = (raw) => ({
  clothing: cleanClothing(raw.clothing).map(({ item, colour, words }) => ({ item, colour, words })),
  eyes: oneOf(raw.eyes, EYES),
  expression: oneOf(raw.expression, MOOD),
  posture: oneOf(raw.posture, POSTURE),
  lighting: oneOf(raw.lighting, LIGHTING),
});

// The AI gives the same face the same answer every time, so left alone it hands out one
// favourite all day. It therefore offers three, and this picks one: its first choice is the
// likeliest, and anything served in the last few orders becomes much less likely.
const served = new Map(); // mode id → most recent picks first
const MEMORY = 6;
export const recentPicks = (modeId) => served.get(modeId) || [];
export const remember = (modeId, id) => served.set(modeId, [id, ...recentPicks(modeId)].slice(0, MEMORY));
// Hosted: another copy of the server may have served the last few
export const recall = (modeId, ids) => ids?.length && served.set(modeId, ids.slice(0, MEMORY));
export function choosePick(shortlist, items, recent = [], random = Math.random) {
  const offered = [...new Set(shortlist)].map((id) => items.find((i) => i.id === id)).filter(Boolean);
  const from = offered.length ? offered : items;
  const weighed = from.map((item, i) => ({ item, w: (offered.length ? [4, 3, 2][i] : 1) * 0.25 ** recent.filter((r) => r === item.id).length }));
  let r = random() * weighed.reduce((n, x) => n + x.w, 0);
  return (weighed.find((x) => (r -= x.w) <= 0) || weighed.at(-1)).item;
}

// The model is constrained by the schema, but never trust a screen-bound payload blindly.
function finalise(raw, mode, { local = false } = {}) {
  const items = enabledItems(mode);
  const byId = new Map(items.map((i) => [i.id, i]));
  const pick = byId.get(raw.pick_id) || items[0];
  const runner = byId.get(raw.runner_up_id);
  const metrics = mode.metrics.map((m) => ({ ...m, value: score(raw.metrics?.[m.key]) }));
  return {
    faceFound: raw.face_found !== false,
    pick: { id: pick.id, name: pick.name, description: pick.description },
    runnerUp: runner && runner.id !== pick.id ? { id: runner.id, name: runner.name } : null,
    headline: str(raw.headline, 80, pick.name),
    reason: str(raw.reason, 280),
    observations: (Array.isArray(raw.observations) ? raw.observations : [])
      .slice(0, 4)
      .map((o) => ({ cue: str(o?.cue, 24, '—'), reading: str(o?.reading, 60, '—') })),
    metrics,
    overall: overallOf(mode, metrics),
    facts: factsOf(raw),
    vibe: str(raw.vibe, 40),
    segment: str(raw.segment, 50),
    confidence: raw.confidence === undefined ? null : clamp(+raw.confidence || 0.5, 0, 1),
    serveNote: str(raw.serve_note, 80),
    caveat: str(raw.caveat, 160, local ? 'Judged by a small AI running on this machine, from one photo. It is guessing.' : 'This is one photo and a confident guess.'),
  };
}

// Ready-made lines: turn the AI's few tags into the same shape a fully written verdict has.
const recent = new Map(); // which lines were used lately, so jokes don't repeat back to back
function fromTags(raw, { cfg, mode, context = {} }) {
  const items = enabledItems(mode);
  const pick = choosePick(Object.values(raw.shortlist || {}), items, recentPicks(mode.id));
  // Lead with the most distinctive thing: a red tie beats a white shirt
  const worn = cleanClothing(raw.clothing).map((c) => c.words);
  const rank = (w) => ITEM_RANK.indexOf(itemKind(w));
  const main = worn.filter(itemKind).sort((a, b) => rank(a) - rank(b))[0] || '';
  const metrics = Object.fromEntries(mode.metrics.map((m) => [m.key, clamp(score(raw.scores?.[m.key]), 5, 95)]));
  // Where there is an overall tiredness score, the jokes follow it, so the two never disagree
  const tired = overallOf(mode, mode.metrics.map((m) => ({ value: metrics[m.key] })))?.value;
  const eyes = EYES.indexOf(raw.eyes); // wide open → closed, in the same order as ENERGY
  const awake = tired === undefined ? -1 : tired <= 30 ? 0 : tired <= 50 ? 1 : tired < 70 ? 2 : 3;
  const seen = {
    eyes: ENERGY[eyes] || '',
    // never joke about bright eyes when they are shut
    energy: tired === undefined ? oneOf(raw.energy, ENERGY, 'steady') : ENERGY[Math.max(awake, eyes - 1)],
    mood: oneOf(raw.expression, MOOD, 'straight-faced'),
    item: itemKind(main),
    itemWords: main,
  };
  const hour = parseInt(context.localTime, 10);
  const time = Number.isFinite(hour) ? (hour < 12 ? 'morning' : hour < 17 ? 'afternoon' : 'evening') : '';
  const out = composeLines({ bank: cfg.lines, mode, modes: cfg.modes, pick, seen, time, crowd: context.peopleNearby > 2, recent });
  return {
    tags: { ...seen, itemWords: out.item, time },
    result: finalise(
      {
        ...raw,
        ...out,
        pick_id: pick.id,
        metrics,
        serve_note: worn.reduce((note, w) => (`${note}, ${w}`.length <= 80 ? [note, w].filter(Boolean).join(', ') : note), ''),
        caveat:
          mode.id === 'oracle'
            ? 'Judging people by their faces is pseudoscience, and real systems that do it cause real harm.'
            : 'The AI made a guess from one photo. The jokes were written before you got here.',
      },
      mode,
    ),
  };
}

// What to ask the AI for, and how to read its answer
const plan = (args, opts = {}) => {
  if (args.cfg.lines.enabled)
    return { system: buildTagSystem(args.mode), schema: buildTagSchema(args.mode), read: (raw) => fromTags(raw, args) };
  return {
    system: buildSystem(args.mode, args.cfg.brand, opts),
    schema: buildSchema(args.mode, opts),
    read: (raw, o) => ({ result: finalise(raw, args.mode, o) }),
  };
};

function parseJson(text) {
  try {
    return JSON.parse(text);
  } catch {
    const m = text.match(/\{[\s\S]*\}/);
    if (m) return JSON.parse(m[0]);
    throw new Error('The model did not return JSON');
  }
}

export class FriendlyError extends Error {
  constructor(message, code) {
    super(message);
    this.code = code;
  }
}

async function analyseClaude({ cfg, mode, image, context, key, trace }) {
  if (!key) throw new FriendlyError('No Claude API key is set.', 'no_key');
  const { model, effort, baseUrl } = cfg.llm;
  const { system, schema, read } = plan({ cfg, mode, context });
  const userText = buildUserText(context);
  const anthropic = getClient(key, baseUrl);

  const params = {
    model,
    max_tokens: 8000,
    cache_control: { type: 'ephemeral' },
    system,
    output_config: { effort, format: { type: 'json_schema', schema } },
    messages: [
      {
        role: 'user',
        content: [
          { type: 'image', source: { type: 'base64', media_type: image.mediaType, data: image.data } },
          { type: 'text', text: userText },
        ],
      },
    ],
  };

  const started = Date.now();
  let response;
  trace?.({ tx: withoutPhoto(params), url: `${baseUrl || 'https://api.anthropic.com'}/v1/messages` });
  try {
    // Opus/Sonnet: if a safety classifier declines, the API retries on a fallback model in the same call.
    response = MODELS[model]?.fallbacks
      ? await anthropic.beta.messages.create({ ...params, betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default' })
      : await anthropic.messages.create(params);
    trace?.({ rx: response, status: 200, ms: Date.now() - started });
  } catch (err) {
    trace?.({ rx: err.error || { error: err.message }, status: err.status || 0, ms: Date.now() - started });
    if (err instanceof Anthropic.AuthenticationError) throw new FriendlyError('The AI key was rejected. Check it in the admin panel.', 'auth');
    if (err instanceof Anthropic.RateLimitError) throw new FriendlyError('The AI is busy. Try again in a moment.', 'rate_limit');
    if (err instanceof Anthropic.BadRequestError) throw new FriendlyError(`The AI rejected the request: ${err.message}`, 'bad_request');
    if (err instanceof Anthropic.APIConnectionError) throw new FriendlyError('Cannot reach the AI. Check the internet connection.', 'network');
    if (err instanceof Anthropic.APIError) throw new FriendlyError(`AI error (${err.status ?? '?'}). Try again.`, 'api');
    throw err;
  }

  if (response.stop_reason === 'refusal') throw new FriendlyError('The AI declined that one. Try another photo.', 'refusal');
  const text = response.content.filter((b) => b.type === 'text').map((b) => b.text).join('');
  const { result, tags } = read(parseJson(text));
  return {
    result,
    meta: {
      model: response.model,
      latencyMs: Date.now() - started,
      usage: response.usage,
      costUsd: estimateCost(model, response.usage),
      provider: 'claude',
      demo: false,
    },
    debug: { system, userText, schema, raw: text, tags },
  };
}

// Google's servers are often "experiencing high demand" (503), sometimes after a long wait.
// So: give up on a silent call early, try again, then try the other Flash-Lite.
// A weak connection looks much the same, but there giving up early throws away a photo that
// is still uploading. So time a tiny request first: if that is slow, wait much longer.
// (It costs next to nothing, because the photo then goes over the same open connection.)
const LITE = ['gemini-3.5-flash-lite', 'gemini-3.1-flash-lite'];
const SLOW_MS = 1200;
async function slowLink() {
  const started = Date.now();
  try {
    await (await fetch(GEMINI_BASE, { method: 'HEAD', signal: AbortSignal.timeout(6000) })).text();
  } catch {
    return true;
  }
  return Date.now() - started > SLOW_MS;
}

async function callGemini(opts) {
  const slow = await slowLink();
  if (slow) console.warn('[gemini] the connection is slow; allowing extra time');
  const tries = [opts.model, opts.model, LITE.find((m) => m !== opts.model)];
  for (const [i, model] of tries.entries()) {
    const lite = model.includes('flash-lite');
    try {
      // "minimal" thinking is quickest, but only the Lite models accept it
      return await callLocal({ ...opts, model, reasoning: lite ? 'minimal' : 'low', timeoutSeconds: slow ? 25 : lite ? 8 : 20 });
    } catch (err) {
      const again = err.status === 429 || err.status >= 500 || err.code === 'timeout' || err.code === 'network';
      if (!again || i === tries.length - 1) throw Object.assign(err, { slow });
      console.warn(`[gemini] ${model}: ${err.status || err.detail || err.code}; trying ${tries[i + 1]}`);
      await new Promise((r) => setTimeout(r, (err.code === 'network' ? 700 : 300) + Math.random() * 300));
    }
  }
}

// Ollama / LM Studio on this machine, or Gemini via Google's OpenAI-compatible endpoint
async function analyseLocal({ cfg, mode, image, context, gemini = false, geminiKey = '', trace }) {
  const L = gemini
    ? { engine: 'openai', baseUrl: GEMINI_BASE, model: cfg.llm.gemini.model, apiKey: geminiKey }
    : cfg.llm.local;
  if (gemini && !geminiKey) throw new FriendlyError('No Gemini API key is set.', 'no_key');
  const { system, schema, read } = plan({ cfg, mode, context }, { compact: true });
  const userText = buildUserText(context);
  const started = Date.now();
  let out;
  try {
    out = await (gemini ? callGemini : callLocal)({ ...L, system, userText, image, schema, trace });
  } catch (err) {
    const who = gemini ? 'Gemini' : 'Local AI';
    if (gemini && (err.status === 400 || err.status === 401 || err.status === 403) && /key|auth/i.test(err.message))
      throw new FriendlyError('Gemini rejected the API key. Check it in the admin panel.', 'auth');
    if (gemini && err.code === 'network') throw new FriendlyError('Could not get through to Gemini after three tries. The internet connection is weak or down.', 'network');
    if (gemini && err.code === 'timeout') throw new FriendlyError(err.slow ? 'The internet connection is too slow to send the photo. Try again, or move somewhere with better signal.' : 'Gemini is taking too long to answer. Try again in a moment.', 'timeout');
    if (gemini && (err.status === 429 || err.status >= 500)) throw new FriendlyError('Gemini is busy right now. Try again in a moment.', 'rate_limit');
    throw new FriendlyError(err.friendly && !gemini ? err.message : `${who} error: ${err.message.slice(0, 160)}`, err.code || (gemini ? 'gemini' : 'local'));
  }
  let raw;
  try {
    raw = parseJson(out.text);
  } catch {
    throw new FriendlyError(`${gemini ? 'Gemini' : 'The local AI'} mumbled something that was not JSON. Try again.`, 'local_parse');
  }
  const { result, tags } = read(raw, { local: !gemini });
  return {
    result,
    meta: { model: String(out.model).replace(/^models\//, ''), latencyMs: Date.now() - started, usage: out.usage, timings: out.timings, costUsd: gemini ? null : 0, provider: gemini ? 'gemini' : 'local', demo: false },
    debug: { system, userText, schema, raw: out.text, tags },
  };
}

const run = (provider, args) =>
  provider === 'local' ? analyseLocal(args) : provider === 'gemini' ? analyseLocal({ ...args, gemini: true }) : analyseClaude(args);

// Runs on the chosen provider; if that fails and fallback is on, tries the other one.
// Passing `provider` forces one engine with no fallback (used by the admin test lab).
export async function analyse(args) {
  // Ready-made jokes choose from a shortlist; when the AI writes the verdict itself, it is told what to avoid
  if (!args.cfg.lines.enabled) args = { ...args, context: { ...args.context, avoid: recentPicks(args.mode.id) } };
  const out = await analyseOnce(args);
  remember(args.mode.id, out.result.pick.id);
  return out;
}

async function analyseOnce(args) {
  const { cfg, key, provider } = args;
  const primary = provider || cfg.llm.provider;
  try {
    return await run(primary, args);
  } catch (err) {
    // Cloud fails over to this machine; this machine fails over to whichever cloud has a key
    const other = primary !== 'local' ? 'local' : key ? 'claude' : args.geminiKey ? 'gemini' : null;
    const canFallback = !provider && other && cfg.llm.fallback && err instanceof FriendlyError && err.code !== 'refusal';
    if (!canFallback) throw err;
    console.warn(`[ai] ${primary} failed (${err.message}); falling back to ${other}`);
    const out = await run(other, args);
    out.meta.fallbackFrom = primary;
    return out;
  }
}

// ---- Demo mode: plausible fake verdicts so the booth works with no key ----

const pickOne = (a) => a[Math.floor(Math.random() * a.length)];
const DEMO = {
  headline: ['Respectfully: you need this.', 'The beans have spoken.', 'Prescription filled.', 'Diagnosis: one more booth.', 'Bold. Brave. Under-caffeinated.'],
  reason: [
    'Those eyes are open, but only on a technicality. Something steady will see you through the afternoon.',
    'That posture says "one more keynote" and the smile says "please, no". This should bridge the gap.',
    'You look sharp — suspiciously sharp. Let\'s keep that going without tipping you into orbit.',
    'Lanyard on, game face on, feet probably done. A little comfort in a cup is clearly in order.',
  ],
  obs: [
    ['Eyes', 'Open, mostly'], ['Posture', 'Booth-weary lean'], ['Smile', 'Brave, polite'], ['Lanyard', 'Worn with honour'],
    ['Eyebrows', 'Cautiously optimistic'], ['Jacket', 'Means business'], ['Glasses', 'Seen too many slides'], ['Energy', 'Running on hope'],
  ],
  vibe: ['Quietly heroic', 'Caffeine-curious', 'Post-lunch slump', 'Main character', 'Calm chaos'],
  segment: ['Post-Keynote Survivor', 'Booth-Hopping Optimist', 'Lanyard Loyalist', 'Afternoon Achiever', 'Networking Nomad'],
  facts: [
    { clothing: [['dark grey', 'jacket'], ['blue', 'lanyard']], eyes: 'open', posture: 'relaxed' },
    { clothing: [['light blue', 'shirt'], ['cream', 'tote bag']], eyes: 'half closed', posture: 'leaning' },
    { clothing: [['black', 'glasses'], ['black', 'hoodie']], eyes: 'wide open', posture: 'upright' },
  ],
};

export async function demoAnalyse({ mode }) {
  await new Promise((r) => setTimeout(r, 1600 + Math.random() * 1400));
  const items = enabledItems(mode);
  const pick = pickOne(items);
  const runner = pickOne(items.filter((i) => i !== pick)) || pick;
  const { clothing, eyes, posture } = pickOne(DEMO.facts);
  const obs = [...DEMO.obs].sort(() => Math.random() - 0.5).slice(0, 3);
  const raw = {
    face_found: true,
    pick_id: pick.id,
    runner_up_id: runner.id,
    headline: pickOne(DEMO.headline),
    reason: pickOne(DEMO.reason),
    observations: obs.map(([cue, reading]) => ({ cue, reading })),
    metrics: Object.fromEntries(mode.metrics.map((m) => [m.key, Math.round(15 + Math.random() * 80)])),
    vibe: pickOne(DEMO.vibe),
    segment: pickOne(DEMO.segment),
    confidence: Math.round((0.4 + Math.random() * 0.4) * 100) / 100,
    serve_note: clothing.map(([colour, item]) => `${colour} ${item}`).join(', '),
    clothing: clothing.map(([colour, item]) => ({ colour, item })),
    eyes,
    posture,
    expression: pickOne(MOOD),
    lighting: 'normal',
    caveat: 'Demo mode: no AI looked at this photo. These are random, confident-sounding guesses.',
  };
  return { result: finalise(raw, mode), meta: { model: 'demo', latencyMs: 0, usage: null, costUsd: 0, provider: 'demo', demo: true }, debug: null };
}
