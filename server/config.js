import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { DEFAULTS, MODE_TEMPLATE } from './defaults.js';
import { KINDS } from '../public/js/shared/lines.js';
import { cleanWords, THEMES } from '../public/js/shared/themes.js';
import { DATA_DIR, HOSTED, REMOTE, SHOWCASE } from './db.js';
import { bumpConfig, readConfig } from './state.js';

export { DATA_DIR };
const FILE = path.join(DATA_DIR, 'config.json');
const MASK = '••••••••';

// Keys are plain characters. Anything else, such as the dots of a masked key pasted along with
// a real one, would break every request, so it goes.
const cleanKey = (s) => String(s || '').replace(/[^\x21-\x7e]/g, '');

const clone = (v) => structuredClone(v);
const isObj = (v) => v && typeof v === 'object' && !Array.isArray(v);

// Objects merge key-by-key against the defaults; arrays and scalars from the
// saved copy replace the default outright. Unknown keys are dropped.
function merge(base, over) {
  if (over === undefined) return clone(base);
  if (isObj(base)) {
    if (!isObj(over)) return clone(base);
    const out = {};
    for (const k of Object.keys(base)) out[k] = merge(base[k], over[k]);
    return out;
  }
  if (Array.isArray(base)) return Array.isArray(over) ? clone(over) : clone(base);
  if (typeof base === 'number') return Number.isFinite(+over) ? +over : base;
  if (typeof base === 'boolean') return typeof over === 'boolean' ? over : base;
  if (typeof base === 'string') return typeof over === 'string' ? over : base;
  return over;
}

const slug = (s, fallback) =>
  String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || fallback;

function normaliseMode(m, i) {
  const mode = merge(MODE_TEMPLATE, m);
  mode.id = slug(mode.id, `mode-${i + 1}`);
  const seen = new Set();
  mode.items = (Array.isArray(m?.items) ? m.items : [])
    .map((it, j) => ({
      id: slug(it?.id || it?.name, `item-${j + 1}`),
      name: String(it?.name || 'Unnamed').slice(0, 60),
      description: String(it?.description || '').slice(0, 200),
      tags: (Array.isArray(it?.tags) ? it.tags : String(it?.tags || '').split(','))
        .map((t) => String(t).trim())
        .filter(Boolean)
        .slice(0, 8),
      enabled: it?.enabled !== false,
    }))
    .filter((it) => (seen.has(it.id) ? false : seen.add(it.id)));
  const keys = new Set();
  mode.metrics = (Array.isArray(m?.metrics) ? m.metrics : [])
    .map((mt, j) => ({
      key: slug(mt?.key || mt?.label, `metric_${j + 1}`).replace(/-/g, '_'),
      label: String(mt?.label || 'Metric').slice(0, 40),
      low: String(mt?.low || 'Low').slice(0, 40),
      high: String(mt?.high || 'High').slice(0, 40),
    }))
    .filter((mt) => (keys.has(mt.key) ? false : keys.add(mt.key)))
    .slice(0, 6);
  if (/^Show this (to the (barista|team)|at the ice-cream bar)$/.test(mode.resultCta)) mode.resultCta = ''; // the old default line, now dropped
  mode.scanLines = mode.scanLines.map(String).filter(Boolean).slice(0, 20);
  return mode;
}

function normalise(raw) {
  const cfg = merge(DEFAULTS, raw);
  const ids = new Set();
  cfg.modes = (Array.isArray(raw?.modes) ? raw.modes : DEFAULTS.modes)
    .map(normaliseMode)
    .filter((m) => (ids.has(m.id) ? false : ids.add(m.id)));
  cfg.detection.zones = cfg.detection.zones
    .map((z) => ({ x: +z.x || 0, y: +z.y || 0, w: +z.w || 0, h: +z.h || 0 }))
    .filter((z) => z.w > 0.01 && z.h > 0.01)
    .slice(0, 12);
  for (const k of KINDS) cfg.lines[k] = cfg.lines[k].map((l) => String(l).trim()).filter(Boolean).slice(0, 2000);
  cfg.brand.ticker = cfg.brand.ticker.map(String).filter(Boolean).slice(0, 30);
  cfg.content.revealSinister = cfg.content.revealSinister.map(String).filter(Boolean).slice(0, 10);
  cfg.brand.words = cleanWords(raw?.brand?.words);
  for (const o of [cfg.llm, cfg.llm.local, cfg.llm.gemini]) o.apiKey = cleanKey(o.apiKey);
  // Settings saved before the photo small print moved to the footer
  delete cfg.content.consent;
  cfg.content.learnMore = cfg.content.learnMore.replace(/\s*Your photo is deleted as soon as the verdict is back\. We keep the drink and the scores, never the image\.\s*$/, '');
  return cfg;
}

let config;
let persistent = !SHOWCASE;
let revision = '';

function stamp() {
  revision = crypto.createHash('sha1').update(JSON.stringify(publicConfig())).digest('hex').slice(0, 12);
}

// A new hosted copy starts with the look that also fits phones, on Gemini
function firstRun() {
  const c = clone(DEFAULTS);
  const { copy, colors } = THEMES.dashboard;
  Object.assign(c.brand, clone(copy), { theme: 'dashboard', colors: { ...colors } });
  Object.assign(c.llm, { provider: 'gemini', fallback: false });
  Object.assign(c.detection, { fixateSeconds: 1.4, minFaceSize: 0.22 });
  for (const m of c.modes) m.enabled = true;
  return c;
}

export function load() {
  let raw;
  try {
    raw = HOSTED ? firstRun() : JSON.parse(fs.readFileSync(FILE, 'utf8'));
  } catch {
    raw = undefined;
  }
  config = normalise(raw);
  stamp();
  return config;
}

// Hosted: several copies of the server share one set of settings. `version` says which one is loaded.
let version = '';
export async function sync(latest) {
  if (!REMOTE || latest === version) return;
  const raw = await readConfig();
  if (raw) {
    config = normalise(JSON.parse(raw));
    stamp();
  }
  version = latest;
}
export async function publish() {
  if (REMOTE) version = await bumpConfig(JSON.stringify(config));
}

export function get() {
  return config || load();
}

export function save(incoming) {
  const current = get();
  // The admin UI only ever sees a masked key: keep the stored one unless a new value was typed.
  // Secrets: keep the stored value unless a new one was typed
  const keep = (obj, cur, k) => {
    // Nothing but dots means "unchanged"
    if (obj && (obj[k] === undefined || (obj[k] && !cleanKey(obj[k])))) obj[k] = cur[k];
  };
  keep(incoming?.llm, current.llm, 'apiKey');
  keep(incoming?.llm?.local, current.llm.local, 'apiKey');
  keep(incoming?.llm?.gemini, current.llm.gemini, 'apiKey');
  for (const k of ['adminPin', 'accessCode']) if (incoming?.security) incoming.security[k] = String(incoming.security[k] || '').trim() || current.security[k];
  config = normalise(incoming);
  stamp();
  if (REMOTE) return config; // publish() stores it
  try {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    fs.writeFileSync(FILE + '.tmp', JSON.stringify(config, null, 2));
    fs.renameSync(FILE + '.tmp', FILE);
    persistent = !SHOWCASE;
  } catch {
    persistent = false;
  }
  return config;
}

export function reset() {
  const keep = get();
  return save({
    ...clone(DEFAULTS),
    llm: {
      ...clone(DEFAULTS.llm),
      apiKey: keep.llm.apiKey,
      local: { ...DEFAULTS.llm.local, apiKey: keep.llm.local.apiKey },
      gemini: { ...DEFAULTS.llm.gemini, apiKey: keep.llm.gemini.apiKey },
    },
    security: keep.security,
  });
}

export const apiKey = () => process.env.ANTHROPIC_API_KEY || get().llm.apiKey || '';
const geminiEnv = () => cleanKey(process.env.GEMINI_API_KEY || process.env.GEMINI_KEY); // either name works
export const geminiKey = () => geminiEnv() || get().llm.gemini.apiKey || '';
export const hasKeyFor = (p) => (p === 'claude' ? !!apiKey() : p === 'gemini' ? !!geminiKey() : true);
export const adminPin = () => String(process.env.ADMIN_PIN || get().security.adminPin);
export const accessCode = () => String(get().security.accessCode || process.env.ACCESS_CODE || '');
// Only a hosted copy can be reached by strangers, so only that one needs the code
export const gated = () => HOSTED && !SHOWCASE && get().security.requireCode;
// On the open internet a short PIN is a matter of time, so a hosted copy refuses one
export const pinTooWeak = () => HOSTED && adminPin().length < 8;

export function isDemo() {
  if (SHOWCASE) return true; // nowhere to count, so no way to cap the bill
  const m = get().llm.demoMode;
  return m === 'on' || (m === 'auto' && !hasKeyFor(get().llm.provider));
}

// The usual small print says a photo goes to an AI. In a demo it doesn't, so say what does happen.
const DEMO_CONTENT = {
  terms: 'This is a demo. The verdict is made up, and your photo never leaves this page.',
  learnMore: "It doesn't. This demo finds your face with a small model that runs in your browser, then makes up everything else. Your photo is never sent anywhere.\n\nWith an AI connected, one photo goes to a large AI model with a list of drinks and a set of rules. It looks at things you can see, such as your expression and what you're wearing, and writes a confident guess.\n\nThe same few lines of code could be used to count shoppers, guess moods, or score people for things that matter far more than coffee. We think you should see how easy it is.",
};

// What the kiosk is allowed to see: no prompts, no keys, no pins.
export function publicConfig() {
  const c = get();
  return {
    brand: c.brand,
    detection: c.detection,
    kiosk: isDemo() ? { ...c.kiosk, showJson: false } : c.kiosk, // nothing is sent, so there is nothing to show
    content: isDemo() ? { ...c.content, ...DEMO_CONTENT } : c.content,
    modes: c.modes
      .filter((m) => m.enabled && m.items.some((i) => i.enabled))
      .map(({ id, name, verb, noun, scanLines, resultCta, metrics, sendToBarista }) => ({
        id, name, verb, noun, scanLines, resultCta, metrics, sendToBarista,
      })),
    imageSize: { local: c.llm.local.imageSize, gemini: c.llm.gemini.imageSize }[c.llm.provider] || c.llm.imageSize,
    demo: isDemo(),
    engine: isDemo() ? 'demo' : c.llm.provider,
    // How long the kiosk waits for a verdict (local timeout + room for a cloud fallback)
    aiTimeoutSeconds: c.llm.provider === 'local' ? c.llm.local.timeoutSeconds + (c.llm.fallback ? 30 : 0) + 10 : 60 + (c.llm.fallback ? c.llm.local.timeoutSeconds : 0) + 10,
  };
}

export const getRevision = () => revision;

// The admin sees everything except the real key.
export function adminConfig() {
  const c = clone(get());
  c.llm.apiKey = c.llm.apiKey ? MASK : '';
  c.llm.local.apiKey = c.llm.local.apiKey ? MASK : '';
  c.llm.gemini.apiKey = c.llm.gemini.apiKey ? MASK : '';
  c.security.adminPin = '';
  c.security.accessCode = '';
  return {
    config: c,
    meta: {
      persistent,
      keyFromEnv: !!process.env.ANTHROPIC_API_KEY,
      pinFromEnv: !!process.env.ADMIN_PIN,
      pinIsDefault: !process.env.ADMIN_PIN && String(get().security.adminPin) === '1234',
      hasKey: !!apiKey(),
      hasGeminiKey: !!geminiKey(),
      geminiKeyFromEnv: !!geminiEnv(),
      demo: isDemo(),
      hosted: HOSTED,
      hasAccessCode: !!accessCode(),
      dataDir: DATA_DIR,
    },
  };
}
