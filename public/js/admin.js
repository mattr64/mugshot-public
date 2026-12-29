// MUGSHOT control room. One draft copy of the config is edited in place;
// "Save & go live" pushes it to the server and the kiosk picks it up within seconds.
import { api, applyColors, esc } from './shared/api.js';
import { KINDS, ENERGY, MOOD, ITEMS, TIMES, composeLines, lineProblem, importLines, writerBrief } from './shared/lines.js';
import { THEMES, DEFAULT_THEME, themeId, WORD_LABELS } from './shared/themes.js';

const $ = (s, root = document) => root.querySelector(s);
const clone = (v) => structuredClone(v);

let saved;
let draft;
let meta = {};
let models = {};
let localModels = [];
let geminiModels = [];
let modeTemplate = {};
let factoryLines = {};
let section = location.hash.slice(1) || 'overview';
const openModes = new Set();
let pageTimers = [];

// ------------------------------------------------------------ helpers

const getPath = (path) => path.split('.').reduce((o, k) => o?.[k], draft);
function setPath(path, value) {
  const keys = path.split('.');
  const last = keys.pop();
  keys.reduce((o, k) => o[k], draft)[last] = value;
}

function toast(msg, err = false) {
  const t = $('#toast');
  t.textContent = msg;
  t.classList.toggle('err', err);
  t.classList.add('in');
  clearTimeout(toast.t);
  toast.t = setTimeout(() => t.classList.remove('in'), 3200);
}

const isDirty = () => JSON.stringify(draft) !== JSON.stringify(saved);
function refreshSavebar() {
  $('#savebar').classList.toggle('in', isDirty());
}

// The control room keeps its own look; it only follows the colours of the original theme.
const tintAdmin = () => applyColors(themeId(draft.brand.theme) === DEFAULT_THEME ? draft.brand.colors : THEMES[DEFAULT_THEME].colors);

const uid = () => Math.random().toString(36).slice(2, 7);

// ------------------------------------------------------------ field builders

const hint = (h) => (h ? `<small>${h}</small>` : '');
const F = {
  // Saved secrets are never shown, not even as dots: a new key pasted next to dots used to be saved with them
  secret: (label, path, o = {}) =>
    `<label class="field"><span>${label}</span><input type="password" autocomplete="new-password" data-path="${path}" data-kind="secret" value="${/^[^\x21-\x7e]*$/.test(getPath(path) || '') ? '' : esc(getPath(path))}" placeholder="${esc(getPath(path) && !o.disabled ? 'Saved. Paste a new one to replace it' : o.placeholder || '')}" ${o.disabled ? 'disabled' : ''}>${hint(o.hint)}</label>`,
  text: (label, path, o = {}) =>
    `<label class="field ${o.wide ? 'wide' : ''}"><span>${label}</span><input type="${o.type || 'text'}" data-path="${path}" value="${esc(getPath(path))}" placeholder="${esc(o.placeholder || '')}" ${o.disabled ? 'disabled' : ''}>${hint(o.hint)}</label>`,
  area: (label, path, o = {}) =>
    `<label class="field ${o.wide !== false ? 'wide' : ''}"><span>${label}</span><textarea data-path="${path}" rows="${o.rows || 4}">${esc(getPath(path))}</textarea>${hint(o.hint)}</label>`,
  lines: (label, path, o = {}) =>
    `<label class="field ${o.wide !== false ? 'wide' : ''}"><span>${label}</span><textarea data-path="${path}" data-kind="lines" rows="${o.rows || 5}">${esc((getPath(path) || []).join('\n'))}</textarea>${hint(o.hint || 'One per line.')}</label>`,
  range: (label, path, o) => {
    const v = getPath(path);
    return `<label class="field"><span>${label}<output>${o.fmt ? o.fmt(v) : v}</output></span><input type="range" data-path="${path}" data-kind="num" min="${o.min}" max="${o.max}" step="${o.step}" value="${v}" data-fmt="${o.fmtKey || ''}">${hint(o.hint)}</label>`;
  },
  num: (label, path, o = {}) =>
    `<label class="field"><span>${label}</span><input type="number" data-path="${path}" data-kind="num" min="${o.min ?? ''}" max="${o.max ?? ''}" step="${o.step || 1}" value="${getPath(path)}">${hint(o.hint)}</label>`,
  toggle: (label, path, h = '', o = {}) =>
    `<label class="toggle ${o.wide ? 'wide' : ''}"><input type="checkbox" data-path="${path}" data-kind="bool" ${getPath(path) ? 'checked' : ''} ${o.rerender ? 'data-rerender' : ''}><span><b>${label}</b>${h ? `<small>${h}</small>` : ''}</span></label>`,
  select: (label, path, options, o = {}) =>
    `<label class="field ${o.wide ? 'wide' : ''}"><span>${label}</span><select data-path="${path}" ${o.rerender ? 'data-rerender' : ''}>${options
      .map(([v, l]) => `<option value="${esc(v)}" ${String(getPath(path)) === String(v) ? 'selected' : ''}>${esc(l)}</option>`)
      .join('')}</select>${hint(o.hint)}</label>`,
  color: (label, path) => `<label class="field"><span>${label}</span><input type="color" data-path="${path}" value="${esc(getPath(path))}"></label>`,
};

const FORMATS = {
  sec: (v) => `${(+v).toFixed(1)}s`,
  pct: (v) => `${Math.round(v * 100)}%`,
};

// ------------------------------------------------------------ sections

const PROCESSING_SOUNDS = [
  ['typing-brief', 'Computer beeps, first few seconds only'],
  ['typing', 'Computer beeps, the whole time'],
  ['sonar', 'Sonar ping every few seconds'],
  ['tick', 'Soft clock tick'],
  ['hum', 'Low machine hum'],
  ['off', 'Silence'],
];

const TONES = [['gentle', 'Gentle'], ['cheeky', 'Cheeky'], ['deadpan', 'Deadpan'], ['hype', 'Hype']];
const PRESETS = {
  'Acid Roast': { accent: '#D7FF1F', hot: '#FF4D2E', ink: '#100C0A', paper: '#F2EADC', shadow: '#2B140A', light: '#F7B98A' },
  'Mint Espresso': { accent: '#6CFFC4', hot: '#FF5C8A', ink: '#08110F', paper: '#EAF4EE', shadow: '#0E2A23', light: '#BFE8D6' },
  'Cherry Cola': { accent: '#FFD23F', hot: '#FF2E63', ink: '#12060A', paper: '#FBEFE8', shadow: '#3A0716', light: '#F7A1A8' },
  Blueprint: { accent: '#7DF9FF', hot: '#FF8A3D', ink: '#050B18', paper: '#E8EEF9', shadow: '#0A1F44', light: '#9DB8E8' },
  Newsprint: { accent: '#FFFFFF', hot: '#FF3B30', ink: '#0B0B0B', paper: '#F4F1EA', shadow: '#1A1A1A', light: '#D9D4C7' },
};

// Rough tokens per verdict: ~800 image + ~1,600 prompt in; ~900 out (JSON + low-effort thinking)
const EST = { input: 2400, output: 900 };
const perVerdict = (m) => (EST.input * m.input + EST.output * m.output) / 1e6;
const usd = (n) => (n < 0.01 ? `$${n.toFixed(4)}` : `$${n.toFixed(2)}`);

const sections = {
  overview: {
    label: 'Overview',
    render: () => {
      const enabled = draft.modes.filter((m) => m.enabled);
      return `
      ${head('Overview', 'The booth at a glance. Changes you make anywhere in here go live on the kiosk a few seconds after you save.')}
      ${meta.demo ? `<div class="banner">Demo mode is on — the kiosk invents verdicts without calling the AI. Choose an engine under <b>&nbsp;AI model&nbsp;</b> to go live.</div>` : `<div class="banner ok">Live: verdicts come from ${{ local: `${esc(draft.llm.local.model)}, running on this machine`, gemini: `${esc(draft.llm.gemini.model)} (Google)`, claude: esc(models[draft.llm.model]?.label || draft.llm.model) }[draft.llm.provider]}${draft.llm.fallback ? ', with fallback to the other engine' : ''}.</div>`}
      ${meta.persistent === false ? `<div class="banner">Settings can't be written to disk (${esc(meta.dataDir)}). They'll work until the server restarts — export a backup.</div>` : ''}
      ${meta.pinIsDefault ? `<div class="banner">You're using the default PIN (1234). Change it under <b>&nbsp;Backup &amp; PIN</b>.</div>` : ''}
      <div class="tiles" id="ov-tiles"><div class="tile"><span class="spinner"></span></div></div>
      <div class="card"><h2>Live modes</h2><p class="sub">Visitors choose between enabled modes with the arrow keys or by tapping. With one mode on, there's no choice screen.</p>
        <div class="grid">${draft.modes.map((m, i) => F.toggle(esc(m.name), `modes.${i}.enabled`, `${m.items.filter((x) => x.enabled).length} items · ${m.sendToBarista ? 'goes to barista' : 'display only'}`, { rerender: true })).join('')}</div>
        ${enabled.length ? '' : '<p class="sub" style="color:var(--hot);margin-top:12px">No modes are enabled — the kiosk will only show the attract screen.</p>'}
      </div>
      <div class="card"><h2>Kiosk shortcuts</h2><p class="sub">Most USB arcade buttons can be set to send Space or Enter.</p>${shortcuts()}</div>`;
    },
    mount: async () => {
      const s = await api('/api/admin/stats').catch(() => null);
      if (!s) return;
      $('#ov-tiles').innerHTML = [
        [s.peopleToday, 'Visitors today'],
        [`${s.turnsToday} / ${s.dailyLimit}`, 'AI photos today / limit'],
        [s.verdicts, 'Verdicts in total'],
        [s.errors, 'Errors in total', s.errors > 0],
      ]
        .map(([v, l, warn]) => `<div class="tile ${warn ? 'warn' : ''}"><b>${esc(v)}</b><span>${l}</span></div>`)
        .join('');
    },
  },

  brand: {
    label: 'Brand',
    render: () => `
      ${head('Brand', 'Logo, words and colours. Wrap one word of the headline in *asterisks* to highlight it.')}
      <div class="card"><h2>Theme</h2><p class="sub">Changes the layout, lettering, colours and camera overlay on the kiosk and barista screens. "Try it" opens the kiosk in that theme without saving.</p>
        <div class="themes">${Object.entries(THEMES)
          .map(([id, t]) => {
            const on = themeId(draft.brand.theme) === id;
            return `<div class="theme ${on ? 'on' : ''}"><img src="/img/themes/${id}.jpg" alt="${esc(t.name)} theme"><b>${esc(t.name)}</b><p>${esc(t.blurb)}</p>
              <div><button class="btn small ${on ? 'solid' : ''}" data-action="theme" data-theme-id="${id}" ${on ? 'disabled' : ''}>${on ? 'Selected' : 'Use this'}</button><a class="btn small" href="/?theme=${id}" target="_blank">Try it</a></div></div>`;
          })
          .join('')}</div>
        ${THEMES[themeId(draft.brand.theme)].copy ? '<p class="sub" style="margin:18px 0 12px">Your headline, tagline and ticker messages stay as you wrote them. You can swap them for wording that suits this theme, then edit it below.</p><button class="btn small" data-action="theme-copy">Use this theme\'s wording</button>' : ''}
      </div>
      <div class="card"><h2>Words</h2><div class="grid two">
        ${F.text('Title', 'brand.title')}
        ${F.text('Language for AI replies', 'brand.locale', { hint: 'e.g. British English, American English, Deutsch' })}
        ${F.text('Headline', 'brand.headline', { wide: true, hint: 'Example: Let the machine *judge* your face.' })}
        ${F.text('Tagline', 'brand.tagline', { wide: true })}
        ${F.text('Footer line (shown in the ticker)', 'brand.footer', { wide: true })}
        ${F.lines('Ticker messages', 'brand.ticker', { rows: 6 })}
      </div></div>
      <div class="card"><h2>On-screen phrases</h2><p class="sub">Every short message in the ${esc(THEMES[themeId(draft.brand.theme)].name)} theme. Leave one empty to use the wording shown in grey. Drinks and button words are under Modes, jokes under Jokes.</p>
        <div class="grid two">${Object.entries(WORD_LABELS).filter(([k]) => THEMES[themeId(draft.brand.theme)].words[k]).map(([k, label]) => F.text(label, `brand.words.${themeId(draft.brand.theme)}.${k}`, { placeholder: THEMES[themeId(draft.brand.theme)].words[k] })).join('')}</div>
      </div>
      <div class="card"><h2>Logo</h2><p class="sub">PNG or SVG with a transparent background works best. It replaces the title on the kiosk and is printed on receipts.</p>
        <div class="logo-box">
          <div class="logo-prev">${draft.brand.logo ? `<img src="${esc(draft.brand.logo)}" alt="Logo">` : 'No logo'}</div>
          <label class="btn small">Upload<input type="file" accept="image/*" id="logo-file" hidden></label>
          ${draft.brand.logo ? '<button class="btn small hot" data-action="logo-remove">Remove</button>' : ''}
        </div>
      </div>
      <div class="card"><h2>Colours</h2><p class="sub">${themeId(draft.brand.theme) === DEFAULT_THEME ? 'The camera feed is tinted between <b>Shadow</b> and <b>Light</b>. Pick a preset, then fine-tune.' : 'Fine-tune this theme. Camera shadow and light only tint the photo when the mugshot is set to duotone.'}</p>
        ${themeId(draft.brand.theme) === DEFAULT_THEME ? '' : '<button class="btn small" style="margin-bottom:18px" data-action="theme-colors">Reset to theme colours</button>'}
        <div class="swatches" style="margin-bottom:18px" ${themeId(draft.brand.theme) === DEFAULT_THEME ? '' : 'hidden'}>${Object.entries(PRESETS)
          .map(([n, c]) => `<button class="swatch" data-action="preset" data-preset="${esc(n)}"><i>${['shadow', 'light', 'accent', 'hot'].map((k) => `<b style="background:${c[k]}"></b>`).join('')}</i>${esc(n)}</button>`)
          .join('')}</div>
        <div class="grid">${['accent', 'hot', 'ink', 'paper', 'shadow', 'light'].map((k) => F.color({ accent: 'Accent', hot: 'Hot (button, warnings)', ink: 'Ink (background)', paper: 'Paper (text, receipt)', shadow: 'Camera shadow', light: 'Camera light' }[k], `brand.colors.${k}`)).join('')}</div>
      </div>`,
    mount: () => {
      $('#logo-file')?.addEventListener('change', async (e) => {
        const file = e.target.files[0];
        if (!file) return;
        draft.brand.logo = await shrinkImage(file, 640);
        changed(true);
      });
    },
  },

  modes: {
    label: 'Modes',
    render: () => `
      ${head('Modes', 'Each mode is a menu plus a personality. The AI only ever picks from the items you list, and scores the metrics you define. The privacy rules are built in and can\'t be switched off here.')}
      ${draft.modes.map(modeCard).join('')}
      <button class="btn" data-action="mode-add">+ Add a mode</button>`,
  },

  detection: {
    label: 'Camera & zones',
    render: () => `
      ${head('Camera & zones', 'How the kiosk decides someone is ready, and where it should not look.')}
      <div class="card"><h2>Lock-on</h2><div class="grid two">
        ${F.range('Hold still for', 'detection.fixateSeconds', { min: 0.5, max: 6, step: 0.1, fmt: FORMATS.sec, fmtKey: 'sec', hint: 'How long a face must hold still before the kiosk locks on.' })}
        ${F.range('Minimum face size', 'detection.minFaceSize', { min: 0.05, max: 0.45, step: 0.01, fmt: FORMATS.pct, fmtKey: 'pct', hint: 'Face height as a share of the frame. Higher = people must stand closer.' })}
        ${F.range('Wobble allowance', 'detection.stability', { min: 0.02, max: 0.2, step: 0.01, fmt: FORMATS.pct, fmtKey: 'pct', hint: 'How much a face can drift and still count as "still".' })}
      </div></div>
      <div class="card"><h2>Look &amp; feel</h2><div class="grid two">
        ${F.toggle('Track bodies', 'detection.personTracking', 'Boxes and IDs for people further away. Uses a little more processing power.')}
        ${F.toggle('Motion shimmer', 'detection.motionFx', 'Highlights movement on the camera feed. Only used by the Surveillance theme.')}
        ${F.toggle('Mirror the camera', 'detection.mirror', 'Feels natural to visitors — like a mirror.')}
        ${F.toggle('Show zones on the kiosk', 'detection.showZones', 'Draws exclusion zones on screen. Handy during setup. Press Z on the kiosk to toggle locally.')}
      </div></div>
      <div class="card"><h2>Exclusion zones</h2><p class="sub">Drag on the picture to draw a zone. Faces and people inside a zone are ignored — use it for walkways, the next stand or a poster with faces on it. This picture is a live frame from the kiosk camera.</p>
        <div class="zone-stage" id="zone-stage"><div class="empty" id="zone-empty">Waiting for a frame from the kiosk… make sure the kiosk page is open.</div><img id="zone-img" alt="" hidden></div>
        <div style="margin-top:12px;display:flex;gap:10px;flex-wrap:wrap"><button class="btn small hot" data-action="zones-clear">Clear all zones</button></div>
      </div>`,
    mount: mountZones,
  },

  kiosk: {
    label: 'Kiosk',
    render: () => `
      ${head('Kiosk', 'Timings and behaviour on the big screen.')}
      <div class="card"><h2>Timings</h2><div class="grid">
        ${F.num('Delay before the photo (milliseconds)', 'kiosk.captureDelayMs', { min: 0, max: 5000, hint: '500 is half a second.' })}
        ${F.num('Give up on a locked face after (seconds)', 'kiosk.idleResetSeconds', { min: 10, max: 300 })}
      </div></div>
      <div class="card"><h2>Result screen</h2><div class="grid two">
        ${F.toggle('Keep the last order on screen', 'kiosk.holdResult', 'It stays, photo included, until someone presses "Next customer" or the big button. Off: it clears by itself.', { rerender: true })}
        ${draft.kiosk.holdResult ? '' : F.num('Clear after (seconds)', 'kiosk.resultSeconds', { min: 8, max: 120 })}
        ${F.select('Mugshot photo', 'kiosk.resultPhoto', [['develop', 'Develops from duotone into colour'], ['colour', 'Full colour straight away'], ['duotone', 'Duotone, matching the camera feed']], { hint: 'How the photo looks on the result screen. The analysing screen stays duotone.' })}
      </div></div>
      <div class="card"><h2>Sound</h2><div class="grid two">
        ${F.toggle('Sound effects', 'kiosk.sound', 'Master switch for every sound on the kiosk.', { rerender: true })}
        ${draft.kiosk.sound ? `
        ${F.range('Volume', 'kiosk.volume', { min: 0, max: 1, step: 0.05, fmt: FORMATS.pct, fmtKey: 'pct' })}
        ${F.select('While the AI thinks', 'kiosk.processingSound', PROCESSING_SOUNDS, { hint: 'The sound under the "analysing" screen. Local AI takes 10–15 s, so pick something you can stand hearing all day.' })}
        ${F.toggle('Tracking & lock-on', 'kiosk.soundTracking', 'Blips when someone enters, the rising tone while they hold still, the lock-on chirp.')}
        ${F.toggle('Shutter', 'kiosk.soundCapture', 'The camera click.')}
        ${F.toggle('Receipt printer & ding', 'kiosk.soundReceipt', 'Printer chatter, the stamp and the ding when the verdict lands.')}` : ''}
      </div></div>
      <div class="card"><h2>Behaviour</h2><div class="grid two">
        ${F.toggle('Show the JSON', 'kiosk.showJson', 'Shows visitors what is sent to the AI and what comes back, including the start of its instructions. The photo appears only as a file size, and API keys are never shown.')}
        ${F.toggle('Hide mouse cursor', 'kiosk.hideCursor', 'Hides after a few seconds without movement.')}
        ${F.toggle('On-screen button', 'kiosk.onScreenButton', 'Lets people tap the screen. Turn off if you only use a physical button.')}
        ${F.toggle('"What else did it see?" reveal', 'kiosk.showReveal', 'The marketing vs creepy breakdown on the result screen.')}
      </div></div>
      <div class="card"><h2>Shortcuts</h2>${shortcuts()}</div>`,
  },

  jokes: {
    label: 'Jokes',
    render: () => {
      const total = KINDS.reduce((n, k) => n + draft.lines[k].length, 0);
      const problems = KINDS.flatMap((k) => draft.lines[k].map((l) => [k, l, lineProblem(l, k, draft.modes)]).filter((p) => p[2]));
      const box = (k, label, rows, h) => F.lines(`${label} (${draft.lines[k].length})`, `lines.${k}`, { rows, hint: h });
      return `
      ${head('Jokes', 'Ready-made lines for the receipt. The AI only reports what it sees (how awake, smile, what they are wearing) and the kiosk picks lines that match. Quicker, and you can read every joke first. Only the clothing words, such as "blue hoodie", come from the AI.')}
      <div class="card">${F.toggle('Use ready-made jokes', 'lines.enabled', 'Off: the AI writes every verdict from scratch. Slower, and it may surprise you.', { rerender: true })}</div>
      ${problems.length ? `<div class="banner">${problems.length} line${problems.length > 1 ? 's' : ''} will be skipped:<br>${problems.slice(0, 6).map(([k, l, why]) => `${esc(k)}: “${esc(l.slice(0, 60))}” ${esc(why)}`).join('<br>')}${problems.length > 6 ? '<br>…' : ''}</div>` : ''}
      <div class="card"><h2>Try the mix</h2>
        <div class="grid">
          ${jokeSelect('energy', 'Looks', ENERGY)}${jokeSelect('mood', 'Expression', MOOD)}${jokeSelect('item', 'Wearing', ['', ...ITEMS])}${jokeSelect('time', 'Time', TIMES)}
        </div>
        <div id="joke-preview" style="margin:16px 0"></div>
        <button class="btn small solid" data-action="joke-shuffle">Another one</button>
      </div>
      <div class="card"><h2>Add more from any AI</h2>
        <p class="sub">1. Copy the brief. 2. Paste it into Copilot, Claude, Gemini or anything else. 3. Paste what it writes below. Lines that break the format or the privacy rules are left out and listed.</p>
        <button class="btn small" data-action="joke-brief">Copy the brief</button>
        <label class="field wide" style="margin-top:14px"><span>Paste new lines here</span><textarea id="joke-import" rows="6" placeholder="# reasons&#10;[sleepy] Your eyes are open, but only on a technicality."></textarea></label>
        <button class="btn small solid" data-action="joke-import">Check and add</button>
        <div id="joke-import-result"></div>
      </div>
      <div class="card"><h2>All the lines (${total})</h2>
        <p class="sub">One per line. Tags in square brackets decide who sees it; no tags means anyone. <b>{item}</b> becomes what they are wearing, <b>{pick}</b> becomes the drink.</p>
        <div class="grid">
          ${box('reasons', 'Reasons', 16, 'The main joke.')}
          ${box('headlines', 'Headlines', 12, 'Short and punchy, about six words.')}
          ${box('notes', 'Little notes', 10, 'The "what gave it away" rows. Each needs the tag eyes, smile, wearing or moment.')}
          ${box('vibes', 'Vibes', 7)}
          ${box('segments', 'Marketing segments', 7)}
        </div>
        <button class="btn small danger" data-action="joke-reset">Back to the original lines</button>
      </div>`;
    },
    mount: () => showJoke(),
  },

  content: {
    label: 'Words & modals',
    render: () => `
      ${head('Words & modals', 'The small print, the "?" explainer and the reveal screen.')}
      <div class="card"><h2>Terms and conditions</h2>${F.area('Small print in the bottom bar', 'content.terms', { rows: 2, hint: 'Leave empty to hide it.' })}</div>
      <div class="card"><h2>Learn more</h2><div class="grid">
        ${F.text('Title', 'content.learnMoreTitle', { wide: true })}
        ${F.area('Body', 'content.learnMore', { rows: 10, hint: 'Leave a blank line between paragraphs.' })}
      </div></div>
      <div class="card"><h2>Reveal screen</h2><div class="grid">
        ${F.text('Title', 'content.revealTitle', { wide: true })}
        ${F.lines('"Creepy version" — things it could have done', 'content.revealSinister', { rows: 7, hint: 'Each line is shown with a NOT COLLECTED stamp.' })}
      </div></div>`,
  },

  ai: {
    label: 'AI model',
    render: () => {
      const L = draft.llm.local;
      const local = draft.llm.provider === 'local';
      const prov = draft.llm.provider;
      const G = draft.llm.gemini;
      const gPreset = geminiModels.find((m) => m.id === G.model);
      const preset = localModels.find((m) => m.id === L.model);
      const rows = Object.entries(models)
        .map(([id, m]) => {
          const c = perVerdict(m);
          return `<tr class="${id === draft.llm.model ? 'sel' : ''}"><td>${esc(m.label)}</td><td>$${m.input} / $${m.output}</td><td>${usd(c)}</td><td>${usd(c * 500)}</td><td>${usd(c * 2000)}</td></tr>`;
        })
        .join('');
      return `
      ${head('AI model', 'Choose where the photo is judged: by a model running on this machine, or in the cloud by Claude or Gemini.')}
      ${meta.demo ? '<div class="banner">Demo mode is on — verdicts are random and no AI is called.</div>' : ''}
      <div class="choice">
        <label class="choice-card ${local ? 'sel' : ''}">
          <input type="radio" name="provider" value="local" data-path="llm.provider" data-rerender ${local ? 'checked' : ''}>
          <span class="choice-tag">ON THIS MACHINE</span>
          <b>Run inference on the Mac</b>
          <span>A vision model runs right here with Ollama or LM Studio. Free, private, works offline — the photo never leaves the building.</span>
          <em>~5–15 s per verdict · $0</em>
        </label>
        <label class="choice-card ${prov === 'claude' ? 'sel' : ''}">
          <input type="radio" name="provider" value="claude" data-path="llm.provider" data-rerender ${prov === 'claude' ? 'checked' : ''}>
          <span class="choice-tag">CLOUD · ANTHROPIC</span>
          <b>Run inference on Claude</b>
          <span>Sharpest wit and best at following the rules. Needs internet and an Anthropic API key.</span>
          <em>~2–4 s per verdict · from $0.0007</em>
        </label>
        <label class="choice-card ${prov === 'gemini' ? 'sel' : ''}">
          <input type="radio" name="provider" value="gemini" data-path="llm.provider" data-rerender ${prov === 'gemini' ? 'checked' : ''}>
          <span class="choice-tag">CLOUD · GOOGLE</span>
          <b>Run inference on Gemini</b>
          <span>Google's vision models. Needs internet and a Gemini API key from Google AI Studio.</span>
          <em>~5–10 s per verdict · Google pricing</em>
        </label>
      </div>
      <div class="card"><div class="grid two">
        ${F.toggle('If it fails, use a backup', 'llm.fallback', local ? 'If the local model is down or too slow, ask Claude (or Gemini) instead — whichever has a key.' : 'If the cloud is unreachable — say the venue Wi-Fi dies — use the model on this machine.')}
        ${F.select('Demo mode', 'llm.demoMode', [['auto', 'Auto — demo only if the chosen cloud has no key'], ['on', 'Always demo (no AI calls)'], ['off', 'Never demo']], { rerender: true })}
      </div></div>

      <div class="card ${local ? 'active' : 'dim'}"><h2>On this machine</h2>
        <p class="sub">Install <b>Ollama</b> (ollama.com) or <b>LM Studio</b> (lmstudio.ai), open it, then pick a model below. MUGSHOT checks the connection and can download Ollama models for you.</p>
        <div class="local-status" id="local-status"><span class="spinner"></span> Checking…</div>
        <div class="grid two" style="margin-top:18px">
          ${F.select('Engine', 'llm.local.engine', [['ollama', 'Ollama (recommended)'], ['openai', 'LM Studio / any OpenAI-compatible server']], { rerender: true })}
          ${F.text('Server address', 'llm.local.baseUrl', { hint: L.engine === 'ollama' ? 'Ollama normally runs at http://localhost:11434' : 'LM Studio normally runs at http://localhost:1234' })}
          <label class="field"><span>Model</span><input type="text" list="local-model-list" data-path="llm.local.model" value="${esc(L.model)}" spellcheck="false"><datalist id="local-model-list">${localModels.map((m) => `<option value="${esc(m.id)}">${esc(m.label)} · ${esc(m.size)}</option>`).join('')}</datalist><small>${preset ? `${esc(preset.label)} · ${esc(preset.size)} · ${esc(preset.note)}` : L.engine === 'openai' ? 'Use the model id shown in LM Studio, e.g. qwen/qwen3-vl-8b.' : 'Any Ollama vision model tag.'}</small></label>
          ${F.select('Photo size', 'llm.local.imageSize', [[384, '384 px — fastest'], [512, '512 px — recommended'], [768, '768 px — more detail, slower']])}
          ${F.num('Give up after (seconds)', 'llm.local.timeoutSeconds', { min: 10, max: 600 })}
          ${L.engine === 'openai' ? F.secret('API key (hosted services only)', 'llm.local.apiKey', { placeholder: 'Leave empty for LM Studio' }) : ''}
          ${F.text('Keep model loaded for', 'llm.local.keepAlive', { hint: 'e.g. 4h — so the first visitor of the day doesn\'t wait for it to load.' })}
        </div>
        ${L.engine === 'ollama' ? `<div class="sec-label" style="margin-top:22px">Models that fit a 16 GB Mac</div>
        <div class="model-cards">${localModels
          .map((m) => `<button class="model-card ${m.id === L.model ? 'sel' : ''}" data-action="local-pick" data-id="${esc(m.id)}"><b>${esc(m.label)}</b><span>${esc(m.size)}</span><small>${esc(m.note)}</small></button>`)
          .join('')}</div>` : ''}
      </div>

      <div class="card ${prov === 'gemini' ? 'active' : 'dim'}"><h2>Gemini (cloud)</h2>
        ${meta.hasGeminiKey ? `<div class="banner ok">A Gemini API key is set${meta.geminiKeyFromEnv ? ' (from the server environment)' : ''}.</div>` : '<div class="banner">No Gemini API key yet — get one at aistudio.google.com.</div>'}
        <div class="grid two">
          <label class="field"><span>Model</span><input type="text" list="gemini-model-list" data-path="llm.gemini.model" value="${esc(G.model)}" spellcheck="false"><datalist id="gemini-model-list">${geminiModels.map((m) => `<option value="${esc(m.id)}">${esc(m.label)}</option>`).join('')}</datalist><small>${gPreset ? `${esc(gPreset.label)} · ${esc(gPreset.note)}` : 'Any Gemini model id with vision.'}</small></label>
          ${F.select('Photo size', 'llm.gemini.imageSize', [[512, '512 px — fastest'], [768, '768 px — recommended'], [1024, '1024 px — most detail']])}
          ${F.secret('Gemini API key', 'llm.gemini.apiKey', { placeholder: meta.geminiKeyFromEnv ? 'Set on the server' : 'AIza…', disabled: meta.geminiKeyFromEnv, hint: meta.geminiKeyFromEnv ? 'Using GEMINI_API_KEY from the server environment.' : 'Stored only on this server, never sent to the kiosk.' })}
        </div>
        <div class="model-cards" style="margin-top:16px">${geminiModels
          .map((m) => `<button class="model-card ${m.id === G.model ? 'sel' : ''}" data-action="gemini-pick" data-id="${esc(m.id)}"><b>${esc(m.label)}</b><small>${esc(m.note)}</small></button>`)
          .join('')}</div>
      </div>

      <div class="card ${prov === 'claude' ? 'active' : 'dim'}"><h2>Claude (cloud)</h2>
        ${meta.hasKey ? `<div class="banner ok">An API key is set${meta.keyFromEnv ? ' (from the server environment)' : ''}.</div>` : '<div class="banner">No API key yet.</div>'}
        <div class="grid two">
          ${F.select('Model', 'llm.model', Object.entries(models).map(([id, m]) => [id, m.label]), { rerender: true })}
          ${F.select('Thinking effort', 'llm.effort', [['low', 'Low — fastest, recommended'], ['medium', 'Medium'], ['high', 'High — slower, more considered']])}
          ${F.select('Photo size', 'llm.imageSize', [[512, '512 px — cheapest'], [768, '768 px — recommended'], [1024, '1024 px — most detail']])}
          ${F.secret('Anthropic API key', 'llm.apiKey', { placeholder: meta.keyFromEnv ? 'Set on the server' : 'sk-ant-…', disabled: meta.keyFromEnv, hint: meta.keyFromEnv ? 'Using ANTHROPIC_API_KEY from the server environment.' : 'Stored only on this server, never sent to the kiosk.' })}
          ${F.text('Gateway base URL (optional)', 'llm.baseUrl', { type: 'url', placeholder: 'https://api.anthropic.com', hint: 'Only if you route through an Anthropic-compatible gateway or proxy.' })}
        </div>
        <table class="cost-table" style="margin-top:22px"><thead><tr><th>Model</th><th>$ per 1M tokens in / out</th><th>Per verdict</th><th>500 visitors</th><th>2,000 visitors</th></tr></thead><tbody>${rows}</tbody></table>
        <p class="sub" style="margin-top:10px">Estimates assume ~${EST.input.toLocaleString()} tokens in and ~${EST.output} out per verdict. The Stats page shows what you actually spend.</p>
      </div>`;
    },
    mount: () => checkLocal(),
  },

  test: {
    label: 'Test lab',
    render: () => `
      ${head('Test lab', 'Try a photo against any mode — even switched-off ones — and see exactly what goes to the AI and what comes back.')}
      ${isDirty() ? '<div class="banner">You have unsaved changes. The test uses the saved settings — save first to test your edits.</div>' : ''}
      <div class="lab">
        <div class="card" style="display:grid;gap:14px">
          ${`<label class="field"><span>Mode</span><select id="lab-mode">${draft.modes.map((m) => `<option value="${esc(m.id)}">${esc(m.name)}${m.enabled ? '' : ' (off)'}</option>`).join('')}</select></label>`}
          <label class="field"><span>Run on</span><select id="lab-provider">
            <option value="">Current setting (${{ local: 'this machine', claude: 'Claude', gemini: 'Gemini' }[draft.llm.provider]})</option>
            <option value="local">This machine — ${esc(draft.llm.local.model)}</option>
            <option value="claude">Claude — ${esc(models[draft.llm.model]?.label.split(' —')[0] || draft.llm.model)}</option>
            <option value="gemini">Gemini — ${esc(draft.llm.gemini.model)}</option>
            <option value="all">All three, side by side</option>
          </select></label>
          <div class="lab-photo" id="lab-photo">Upload a photo or grab one from the kiosk camera</div>
          <div style="display:flex;gap:10px;flex-wrap:wrap">
            <label class="btn small">Upload<input type="file" accept="image/*" id="lab-file" hidden></label>
            <button class="btn small" data-action="lab-grab">Kiosk camera</button>
          </div>
          <button class="btn solid" data-action="lab-run">Run verdict</button>
        </div>
        <div id="lab-out"><div class="card"><p class="sub" style="margin:0">Results appear here.</p></div></div>
      </div>`,
  },

  stats: {
    label: 'Stats',
    render: () => `${head('Stats', 'Anonymous counts only. No photos are ever stored.')}<div id="stats-out"><span class="spinner"></span></div>`,
    mount: renderStats,
  },

  log: {
    label: 'Activity log',
    render: () => `${head('Activity log', 'Every photo sent for a verdict, and every wrong code. The newest 200 are shown and the last 1,000 are kept. No photos, but IP addresses count as personal data, so clear it when you no longer need it.')}<div id="log-out"><span class="spinner"></span></div>`,
    mount: renderLog,
  },

  access: {
    label: 'Access & limits',
    render: () => `
      ${head('Access & limits', 'Who can open the kiosk, and how much AI it may use.')}
      <div class="card"><h2>Daily limit</h2><p class="sub">Counts every photo sent to Gemini or Claude, Test lab included. When it runs out the kiosk says so and nothing more is spent until midnight, UK time.</p>
        <div class="grid">${F.num('AI photos a day', 'security.dailyLimit', { min: 0, max: 100000, hint: '0 pauses the AI. There is also a fixed limit of 20 a minute from any one connection.' })}</div></div>
      <div class="card"><h2>Access code</h2><p class="sub">${meta.hosted ? 'Anyone opening the web address has to type this once per browser. It lasts 30 days. Changing it signs every other screen out.' : 'Only used by the copy on the web. This copy runs on your own machine, so it never asks.'}</p>
        ${meta.hosted && !meta.hasAccessCode ? '<div class="banner">No code is set, so only someone signed in here can open the kiosk.</div>' : ''}
        <div class="grid two">
          ${F.toggle('Ask for the access code', 'security.requireCode', 'Off: anyone with the address can use the kiosk, up to the daily limit.')}
          ${F.secret('New access code', 'security.accessCode', { placeholder: meta.hasAccessCode ? 'Leave blank to keep the current code' : 'At least 6 characters' })}
        </div></div>`,
  },

  backup: {
    label: 'Backup & PIN',
    render: () => `
      ${head('Backup & PIN', 'Move a setup between laptops, or start again.')}
      <div class="card"><h2>Backup</h2><p class="sub">Exports everything except keys and the PIN.</p>
        <div style="display:flex;gap:12px;flex-wrap:wrap">
          <button class="btn" data-action="export">Export settings</button>
          <label class="btn">Import settings<input type="file" accept="application/json" id="import-file" hidden></label>
          <button class="btn hot" data-action="reset">Reset to factory defaults</button>
        </div></div>
      <div class="card"><h2>Admin PIN</h2>
        ${meta.pinFromEnv ? '<p class="sub">The PIN is set by ADMIN_PIN on the server and can\'t be changed here.</p>' : `<div class="grid">${F.text('New PIN', 'security.adminPin', { type: 'password', placeholder: 'Leave blank to keep the current PIN' })}</div>`}
      </div>`,
    mount: () => {
      $('#import-file')?.addEventListener('change', async (e) => {
        try {
          const data = JSON.parse(await e.target.files[0].text());
          draft = { ...clone(saved), ...data, llm: { ...saved.llm, ...data.llm, apiKey: saved.llm.apiKey, local: { ...saved.llm.local, ...data.llm?.local, apiKey: saved.llm.local.apiKey }, gemini: { ...saved.llm.gemini, ...data.llm?.gemini, apiKey: saved.llm.gemini.apiKey } }, security: saved.security };
          draft.brand = { ...saved.brand, ...data.brand, words: { ...saved.brand.words, ...data.brand?.words } };
          changed(true);
          toast('Imported — review, then Save & go live');
        } catch {
          toast('That file is not a MUGSHOT backup', true);
        }
      });
    },
  },
};

function head(title, sub) {
  return `<div class="page-head"><div><h1>${esc(title)}</h1><p>${sub}</p></div></div>`;
}

function shortcuts() {
  return `<div class="kbd">
    <kbd>Space</kbd><span>Big button: take photo / dismiss result</span>
    <kbd>← →</kbd><span>Switch mode while locked on</span>
    <kbd>Esc</kbd><span>Cancel and go back to attract mode</span>
    <kbd>F</kbd><span>Toggle fullscreen (or double-click)</span>
    <kbd>C</kbd><span>Cycle cameras (remembered on that browser)</span>
    <kbd>Z</kbd><span>Show / hide exclusion zones</span>
    <kbd>Ctrl Shift A</kbd><span>Open this control room (or tap the logo 5×)</span>
  </div>`;
}

function modeCard(m, i) {
  const open = openModes.has(m.id);
  const p = `modes.${i}`;
  return `
  <div class="mode ${m.enabled ? 'on' : ''}">
    <div class="mode-head">
      <label class="toggle"><input type="checkbox" data-path="${p}.enabled" data-kind="bool" data-rerender ${m.enabled ? 'checked' : ''}></label>
      <h3>${esc(m.name)}</h3>
      <span class="pill">${m.items.filter((x) => x.enabled).length} ITEMS</span>
      <span class="pill">${esc(m.tone.toUpperCase())}</span>
      <button class="icon-btn" title="Move up" data-action="mode-move" data-i="${i}" data-dir="-1">↑</button>
      <button class="icon-btn" title="Move down" data-action="mode-move" data-i="${i}" data-dir="1">↓</button>
      <button class="icon-btn" title="Duplicate" data-action="mode-dup" data-i="${i}">⧉</button>
      <button class="icon-btn danger" title="Delete" data-action="mode-del" data-i="${i}">✕</button>
      <button class="btn small" data-action="mode-open" data-id="${esc(m.id)}">${open ? 'Close' : 'Edit'}</button>
    </div>
    <div class="mode-body" ${open ? '' : 'hidden'}>
      <div class="grid">
        ${F.text('Name', `${p}.name`, { hint: 'Shown on the mode chooser.' })}
        ${F.text('Button word', `${p}.verb`, { hint: 'On the big button and the receipt stamp, e.g. BREW.' })}
        ${F.text('What it gives', `${p}.noun`, { hint: 'e.g. brew, scoop, prediction.' })}
        ${F.select('Tone', `${p}.tone`, TONES)}
        ${F.text('Last line of the receipt', `${p}.resultCta`, { wide: true, placeholder: 'Leave empty for none' })}
        ${F.toggle('Send to barista screen', `${p}.sendToBarista`, 'Orders appear on /barista with a description of what the visitor is wearing.', { wide: true })}
      </div>
      <div class="grid">
        ${F.area('Story — who the AI is pretending to be', `${p}.story`, { rows: 5 })}
        ${F.area('House notes — extra guidance for picking', `${p}.extraRules`, { rows: 4, hint: 'e.g. "Push the seasonal special on Fridays."' })}
      </div>
      <div class="items">
        <div class="sec-label">Menu <button class="btn small" data-action="item-add" data-i="${i}">+ Item</button></div>
        <div class="table">
          <div class="table-row head"><span>On</span><span>Name</span><span>Description</span><span>Tags (comma separated)</span><span></span></div>
          ${m.items
            .map(
              (it, j) => `<div class="table-row">
            <input type="checkbox" data-path="${p}.items.${j}.enabled" data-kind="bool" ${it.enabled ? 'checked' : ''} title="Available">
            <input type="text" data-path="${p}.items.${j}.name" value="${esc(it.name)}" placeholder="Name">
            <input type="text" data-path="${p}.items.${j}.description" value="${esc(it.description)}" placeholder="Short description">
            <input type="text" data-path="${p}.items.${j}.tags" data-kind="tags" value="${esc(it.tags.join(', '))}" placeholder="strong, comforting">
            <button class="icon-btn danger" data-action="item-del" data-i="${i}" data-j="${j}" title="Remove">✕</button>
          </div>`,
            )
            .join('')}
        </div>
        <small style="color:var(--muted);font-size:12px;display:block;margin-top:8px">Tags describe what an item is <i>for</i> (refreshing, rescue, treat) — the AI matches them to the moment, not to the person.</small>
      </div>
      <div class="metrics">
        <div class="sec-label">Metrics (0–100, max 6) <button class="btn small" data-action="metric-add" data-i="${i}">+ Metric</button></div>
        <div class="table">
          <div class="table-row head"><span>Label</span><span>0 means</span><span>100 means</span><span></span></div>
          ${m.metrics
            .map(
              (mt, j) => `<div class="table-row">
            <input type="text" data-path="${p}.metrics.${j}.label" value="${esc(mt.label)}">
            <input type="text" data-path="${p}.metrics.${j}.low" value="${esc(mt.low)}">
            <input type="text" data-path="${p}.metrics.${j}.high" value="${esc(mt.high)}">
            <button class="icon-btn danger" data-action="metric-del" data-i="${i}" data-j="${j}" title="Remove">✕</button>
          </div>`,
            )
            .join('')}
        </div>
      </div>
      <div class="grid">
        ${F.text('Overall score — name', `${p}.overall.label`, { hint: 'One big number: the average of the metrics above. Leave empty for none. Make every metric point the same way.' })}
        ${F.text('0 means', `${p}.overall.low`)}
        ${F.text('Middle means', `${p}.overall.mid`)}
        ${F.text('100 means', `${p}.overall.high`)}
      </div>
      ${F.lines('"Analysing" lines shown while the AI thinks', `${p}.scanLines`, { rows: 5 })}
    </div>
  </div>`;
}

// ------------------------------------------------------------ jokes

const jokeTry = { energy: 'flagging', mood: 'smiling', item: 'hoodie', time: 'afternoon' };
const jokeRecent = new Map();
const jokeSelect = (key, label, options) =>
  `<label class="field"><span>${label}</span><select data-joke="${key}">${options.map((o) => `<option value="${o}" ${jokeTry[key] === o ? 'selected' : ''}>${o || 'nothing on the list'}</option>`).join('')}</select></label>`;

function showJoke() {
  const el = $('#joke-preview');
  const mode = draft.modes.find((m) => m.enabled && m.items.some((i) => i.enabled)) || draft.modes[0];
  const items = mode?.items.filter((i) => i.enabled) || [];
  if (!el || !items.length) return;
  const pick = items[Math.floor(Math.random() * items.length)];
  const r = composeLines({ bank: draft.lines, mode, modes: draft.modes, pick, seen: { ...jokeTry, itemWords: jokeTry.item }, time: jokeTry.time, recent: jokeRecent });
  el.innerHTML = `<small>${esc(pick.name)}</small><h3 style="margin:4px 0">${esc(r.headline)}</h3><p style="margin:0 0 8px">${esc(r.reason)}</p>
    <small>${r.observations.map((o) => `${esc(o.cue)}: ${esc(o.reading)}`).join(' · ')}<br>${esc(r.vibe)} · ${esc(r.segment)}</small>`;
}

// ------------------------------------------------------------ zones

function mountZones() {
  const stage = $('#zone-stage');
  const img = $('#zone-img');
  const draw = () => {
    stage.querySelectorAll('.zone').forEach((z) => z.remove());
    draft.detection.zones.forEach((z, i) => {
      const el = document.createElement('div');
      el.className = 'zone';
      Object.assign(el.style, { left: `${z.x * 100}%`, top: `${z.y * 100}%`, width: `${z.w * 100}%`, height: `${z.h * 100}%` });
      el.innerHTML = `<button data-action="zone-del" data-i="${i}" title="Delete zone">✕</button>`;
      stage.append(el);
    });
  };
  draw();

  const fetchFrame = async () => {
    await api('/api/admin/preview/request', { method: 'POST' }).catch(() => {});
    const { preview } = await api('/api/admin/preview').catch(() => ({}));
    if (preview?.dataUrl) {
      img.src = preview.dataUrl;
      img.hidden = false;
      $('#zone-empty').hidden = true;
      img.onload = () => (stage.style.aspectRatio = `${img.naturalWidth} / ${img.naturalHeight}`);
    }
  };
  fetchFrame();
  pageTimers.push(setInterval(fetchFrame, 2500));

  let start = null;
  let ghost = null;
  const pt = (e) => {
    const r = stage.getBoundingClientRect();
    return { x: Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)), y: Math.min(1, Math.max(0, (e.clientY - r.top) / r.height)) };
  };
  stage.addEventListener('pointerdown', (e) => {
    if (e.target.closest('button')) return;
    start = pt(e);
    ghost = document.createElement('div');
    ghost.className = 'zone drawing';
    stage.append(ghost);
    stage.setPointerCapture(e.pointerId);
  });
  stage.addEventListener('pointermove', (e) => {
    if (!start) return;
    const p = pt(e);
    Object.assign(ghost.style, {
      left: `${Math.min(start.x, p.x) * 100}%`, top: `${Math.min(start.y, p.y) * 100}%`,
      width: `${Math.abs(p.x - start.x) * 100}%`, height: `${Math.abs(p.y - start.y) * 100}%`,
    });
  });
  stage.addEventListener('lostpointercapture', () => {
    if (start) ghost?.remove();
    start = null;
  });
  stage.addEventListener('pointerup', (e) => {
    if (!start) return;
    const p = pt(e);
    const z = { x: Math.min(start.x, p.x), y: Math.min(start.y, p.y), w: Math.abs(p.x - start.x), h: Math.abs(p.y - start.y) };
    start = null;
    ghost.remove();
    if (z.w > 0.02 && z.h > 0.02) {
      draft.detection.zones.push(z);
      changed();
      draw();
    }
  });
  mountZones.redraw = draw;
}

// ------------------------------------------------------------ local AI status

let pullTimer;
async function checkLocal() {
  const box = $('#local-status');
  if (!box) return;
  const L = draft.llm.local;
  const name = L.engine === 'ollama' ? 'Ollama' : 'the local server';
  const st = await api('/api/admin/local/status', { method: 'POST', body: { engine: L.engine, baseUrl: L.baseUrl, model: L.model } }).catch((e) => ({ ok: false, error: e.message }));
  if (!$('#local-status')) return;
  if (!st.ok) {
    box.className = 'local-status bad';
    box.innerHTML = `<b>✕ Can't reach ${name} at ${esc(L.baseUrl)}</b>
      <span>${L.engine === 'ollama' ? 'Install Ollama from ollama.com and open it (on Linux: <code>ollama serve</code>).' : 'Open LM Studio, load a vision model and start the local server (Developer tab).'}</span>
      <div class="ls-actions"><button class="btn small" data-action="local-check">Check again</button></div>`;
    return;
  }
  const installed = st.models.map((m) => `<button class="chip ${m.name === L.model ? 'sel' : ''}" data-action="local-pick" data-id="${esc(m.name)}">${esc(m.name)}${m.size ? ` · ${(m.size / 1e9).toFixed(1)} GB` : ''}</button>`).join('');
  box.className = `local-status ${st.hasModel ? 'good' : 'warn'}`;
  box.innerHTML = `
    <b>● Connected to ${name}${st.version ? ` ${esc(st.version)}` : ''}</b>
    <span>${st.hasModel ? `<b>${esc(L.model)}</b> is installed${st.loaded ? ' and loaded in memory — ready.' : '. It loads on first use (or press Load now).'}` : `<b>${esc(L.model)}</b> isn't downloaded yet.`}</span>
    ${installed ? `<div class="chips"><small>Installed:</small>${installed}</div>` : ''}
    <div class="ls-actions">
      ${!st.hasModel && L.engine === 'ollama' ? '<button class="btn small solid" data-action="local-pull">Download model</button>' : ''}
      ${st.hasModel && !st.loaded && L.engine === 'ollama' ? '<button class="btn small" data-action="local-warm">Load now</button>' : ''}
      <button class="btn small" data-action="local-check">Check again</button>
    </div>
    <div id="pull-progress"></div>`;
  watchPull();
}

async function watchPull() {
  clearTimeout(pullTimer);
  const p = await api('/api/admin/local/pull').catch(() => null);
  const el = $('#pull-progress');
  if (!p || !el) return;
  if (p.state === 'pulling') {
    const pct = p.total ? Math.round((p.completed / p.total) * 100) : 0;
    el.innerHTML = `<div class="pull"><span>Downloading ${esc(p.model)} · ${esc(p.status)} ${p.total ? `· ${pct}% of ${(p.total / 1e9).toFixed(1)} GB` : ''}</span><i style="width:${pct}%"></i></div>`;
    pullTimer = setTimeout(watchPull, 1000);
  } else if (p.state === 'done' && p.model === draft.llm.local.model && el.dataset.wasPulling) {
    toast(`${p.model} downloaded`);
    checkLocal();
  } else if (p.state === 'error') {
    el.innerHTML = `<div class="banner">Download failed: ${esc(p.status)}</div>`;
  }
  if (p.state === 'pulling') el.dataset.wasPulling = '1';
}

let checkDebounce;
const scheduleLocalCheck = () => {
  clearTimeout(checkDebounce);
  checkDebounce = setTimeout(checkLocal, 700);
};

// ------------------------------------------------------------ test lab

let labImage = null;

async function labGrab() {
  await api('/api/admin/preview/request', { method: 'POST' });
  toast('Asking the kiosk for a frame…');
  for (let i = 0; i < 8; i++) {
    await new Promise((r) => setTimeout(r, 1000));
    const { preview } = await api('/api/admin/preview');
    if (preview && Date.now() - preview.at < 6000) return setLabImage(preview.dataUrl);
  }
  toast('No frame from the kiosk. Is it open?', true);
}

function setLabImage(dataUrl) {
  labImage = dataUrl;
  $('#lab-photo').innerHTML = `<img src="${dataUrl}" alt="Test photo">`;
}

function verdictHtml(r, m, debug) {
  const cost = m.provider === 'local' ? 'free' : m.costUsd == null ? 'see Google pricing' : usd(m.costUsd);
  const where = m.demo ? 'DEMO VERDICT (no AI called)' : `${{ local: 'THIS MACHINE', claude: 'CLAUDE', gemini: 'GEMINI' }[m.provider] || ''} · ${esc(m.model)} · ${(m.latencyMs / 1000).toFixed(1)}s · ${cost}`;
  return `
    <div class="verdict">
      <span class="sec-label" style="margin:0">${where}${m.fallbackFrom ? ` · FELL BACK FROM ${esc(m.fallbackFrom.toUpperCase())}` : ''}</span>
      <div class="display">${esc(r.pick.name)}</div>
      <b>“${esc(r.headline)}”</b>
      <p style="margin:0">${esc(r.reason)}</p>
      <dl class="kv">
        ${r.observations.map((o) => `<dt>${esc(o.cue)}</dt><dd>${esc(o.reading)}</dd>`).join('')}
        ${r.overall ? `<dt>${esc(r.overall.label)}</dt><dd><b>${r.overall.value}</b> (average)</dd>` : ''}
        ${r.metrics.map((x) => `<dt>${esc(x.label)}</dt><dd>${x.value}</dd>`).join('')}
        <dt>Vibe</dt><dd>${esc(r.vibe)}</dd><dt>Segment</dt><dd>${esc(r.segment)}</dd>
        ${r.confidence != null ? `<dt>Confidence</dt><dd>${Math.round(r.confidence * 100)}%</dd>` : ''}
        ${r.runnerUp ? `<dt>Runner-up</dt><dd>${esc(r.runnerUp.name)}</dd>` : ''}
        ${r.facts ? `<dt>Saw</dt><dd>${esc([...r.facts.clothing.map((c) => c.words), r.facts.eyes && `eyes ${r.facts.eyes}`, r.facts.expression, r.facts.posture && `posture ${r.facts.posture}`, r.facts.lighting && `${r.facts.lighting} lighting`].filter(Boolean).join(', '))}</dd>` : ''}
        <dt>Serve to</dt><dd>${esc(r.serveNote)}</dd><dt>Caveat</dt><dd>${esc(r.caveat)}</dd>
        ${m.usage ? `<dt>Tokens</dt><dd>${m.usage.input_tokens} in · ${m.usage.output_tokens} out${m.usage.cache_read_input_tokens ? ` · ${m.usage.cache_read_input_tokens} cached` : ''}</dd>` : ''}
        ${m.timings?.loadMs > 500 ? `<dt>Model load</dt><dd>${(m.timings.loadMs / 1000).toFixed(1)}s (first run only)</dd>` : ''}
      </dl>
    </div>
    ${debug ? `<details style="margin-top:14px"><summary>System prompt</summary><pre>${esc(debug.system)}</pre></details>
    <details style="margin-top:8px"><summary>Output schema</summary><pre>${esc(JSON.stringify(debug.schema, null, 2))}</pre></details>
    <details style="margin-top:8px"><summary>Raw reply</summary><pre>${esc(debug.raw)}</pre></details>` : ''}`;
}

async function labRun() {
  if (!labImage) return toast('Add a photo first', true);
  const out = $('#lab-out');
  const choice = $('#lab-provider').value;
  const runs = choice === 'all' ? ['local', 'claude', 'gemini'] : [choice];
  const label = (p) => ({ local: 'This machine', claude: 'Claude', gemini: 'Gemini' })[p] || 'Current setting';
  out.innerHTML = `<div class="${runs.length > 1 ? 'lab-compare' : ''}">${runs.map((p, i) => `<div id="lab-run-${i}"><div class="card"><span class="spinner"></span> ${label(p)}: asking the AI…</div></div>`).join('')}</div>`;
  await Promise.all(
    runs.map(async (provider, i) => {
      const t0 = performance.now();
      try {
        const { result, meta: m, debug } = await api('/api/admin/test', { method: 'POST', body: { modeId: $('#lab-mode').value, image: labImage, provider: provider || undefined } });
        $(`#lab-run-${i}`).innerHTML = verdictHtml(result, m, debug);
      } catch (err) {
        $(`#lab-run-${i}`).innerHTML = `<div class="banner">${label(provider)}: ${esc(err.message)} (${((performance.now() - t0) / 1000).toFixed(1)}s)</div>`;
      }
    }),
  );
}

// ------------------------------------------------------------ stats

async function renderLog() {
  const { log } = await api('/api/admin/log');
  const out = $('#log-out');
  if (!out) return;
  const ok = log.filter((l) => l.ok).length;
  out.innerHTML = `
    <div class="card">
      <p class="sub">${log.length ? `${log.length} shown: ${ok} worked, ${log.length - ok} failed.` : 'Nothing yet.'}</p>
      ${log.length ? `<div style="overflow-x:auto"><table class="cost-table"><thead><tr><th>When</th><th>Result</th><th>What</th><th>From</th><th>IP address</th><th>Took</th><th>Model</th><th>Tokens</th></tr></thead><tbody>${log
        .map((l) => `<tr><td style="white-space:nowrap">${esc(new Date(l.t).toLocaleString('en-GB'))}</td><td style="font-weight:700;color:${l.ok ? '#3ddc84' : 'var(--hot)'}">${l.ok ? 'OK' : 'Failed'}</td><td>${l.ok ? `${l.order ? `#${esc(l.order)} ` : ''}${esc(l.pick)}${l.score == null ? '' : ` (score ${esc(l.score)})`}` : esc(`${l.mode ? `${l.mode}: ` : ''}${l.note || l.code}`)}</td><td>${esc(l.source)}</td><td>${esc(l.ip)}</td><td>${l.ms ? `${(l.ms / 1000).toFixed(1)} s` : ''}</td><td>${esc(l.model || '')}</td><td>${l.tokens ? l.tokens.toLocaleString() : ''}</td></tr>`)
        .join('')}</tbody></table></div>` : ''}
    </div>
    <div style="display:flex;gap:12px"><button class="btn" data-action="log-refresh">Refresh</button>${log.length ? '<button class="btn hot" data-action="log-clear">Clear the log</button>' : ''}</div>`;
}

async function renderStats() {
  const s = await api('/api/admin/stats');
  const modeBlocks = Object.entries(s.picks)
    .map(([modeId, picks]) => {
      const name = draft.modes.find((m) => m.id === modeId)?.name || modeId;
      const total = Object.values(picks).reduce((a, b) => a + b, 0);
      const rows = Object.entries(picks).sort((a, b) => b[1] - a[1]);
      const metrics = Object.values(s.metrics[modeId] || {});
      return `<div class="card"><h2>${esc(name)}</h2><p class="sub">${total} verdicts</p>
        <div class="bars">${rows.map(([k, v]) => `<div class="bar-row"><span>${esc(k)}</span><i style="width:${(v / rows[0][1]) * 100}%"></i><em>${v}</em></div>`).join('')}</div>
        ${metrics.length ? `<div class="sec-label" style="margin-top:20px">Average scores</div><div class="bars">${metrics.map((m) => `<div class="bar-row"><span>${esc(m.label)}</span><i style="width:${Math.round(m.sum / m.n)}%;background:var(--paper)"></i><em>${Math.round(m.sum / m.n)}</em></div>`).join('')}</div>` : ''}
      </div>`;
    })
    .join('');
  $('#stats-out').innerHTML = `
    <div class="tiles">
      ${[[s.people, 'Visitors in total'], [s.locks, 'Faces locked'], [s.captures, 'Photos taken'], [s.verdicts, 'Verdicts'], [s.errors, 'Errors'], ...(s.costUsd ? [[usd(s.costUsd), 'Claude spend']] : [])]
        .map(([v, l]) => `<div class="tile"><b>${esc(v)}</b><span>${l}</span></div>`)
        .join('')}
    </div>
    <div class="card"><h2>Visitors today</h2><p class="sub">The number on the kiosk. It starts again at midnight, UK time. The camera can't tell people apart, so someone who leaves and comes back counts twice.</p>
      <div style="display:flex;gap:12px;flex-wrap:wrap;align-items:center"><input type="number" id="people-today" min="0" max="999999" value="${s.peopleToday}" aria-label="Visitors today" style="width:140px"><button class="btn small solid" data-action="people-set">Set</button><button class="btn small" data-action="people-zero">Reset to 0</button></div></div>
    ${modeBlocks || '<div class="card"><p class="sub" style="margin:0">No verdicts yet.</p></div>'}
    <p class="sub" style="color:var(--muted);font-size:12px">Counting since ${new Date(s.since).toLocaleString()}.</p>
    <button class="btn hot" data-action="stats-reset">Reset stats</button>`;
}

// ------------------------------------------------------------ rendering & events

function renderNav() {
  $('#nav').innerHTML = Object.entries(sections)
    .map(([id, s]) => `<button data-section="${id}" aria-current="${id === section}">${s.label}${id === 'ai' && meta.demo ? '<i class="dot" title="Demo mode"></i>' : ''}</button>`)
    .join('');
}

function render() {
  pageTimers.forEach(clearInterval);
  pageTimers = [];
  if (!sections[section]) section = 'overview';
  renderNav();
  const scroll = scrollY;
  $('#main').innerHTML = sections[section].render();
  sections[section].mount?.();
  scrollTo(0, scroll);
  tintAdmin();
  refreshSavebar();
}

function changed(rerender = false) {
  refreshSavebar();
  if (rerender) render();
}

function parseValue(el) {
  switch (el.dataset.kind) {
    case 'bool': return el.checked;
    case 'num': return +el.value;
    case 'secret': return el.value.trim() || el.dataset.path.split('.').reduce((o, k) => o?.[k], saved);
    case 'lines': return el.value.split('\n').map((s) => s.trim()).filter(Boolean);
    case 'tags': return el.value.split(',').map((s) => s.trim()).filter(Boolean);
    default: return el.value;
  }
}

function onInput(e) {
  const el = e.target;
  if (!el.dataset?.path) return;
  setPath(el.dataset.path, parseValue(el));
  if (el.type === 'range') {
    const out = el.closest('.field')?.querySelector('output');
    const fmt = FORMATS[el.dataset.fmt];
    if (out) out.textContent = fmt ? fmt(+el.value) : el.value;
  }
  if (el.dataset.path.startsWith('brand.colors')) tintAdmin();
  if (el.dataset.path === 'llm.local.engine') {
    const defaults = { ollama: 'http://localhost:11434', openai: 'http://localhost:1234' };
    if (Object.values(defaults).includes(draft.llm.local.baseUrl)) draft.llm.local.baseUrl = defaults[el.value];
  }
  if (/^llm\.local\.(baseUrl|model)$/.test(el.dataset.path)) scheduleLocalCheck();
  changed(e.type === 'change' && el.hasAttribute('data-rerender'));
}

const actions = {
  'mode-open': (b) => {
    const id = b.dataset.id;
    openModes.has(id) ? openModes.delete(id) : openModes.add(id);
    render();
  },
  'mode-move': (b) => {
    const i = +b.dataset.i;
    const j = i + +b.dataset.dir;
    if (j < 0 || j >= draft.modes.length) return;
    [draft.modes[i], draft.modes[j]] = [draft.modes[j], draft.modes[i]];
    changed(true);
  },
  'mode-dup': (b) => {
    const copy = clone(draft.modes[+b.dataset.i]);
    copy.id = `${copy.id}-${uid()}`;
    copy.name += ' (copy)';
    copy.enabled = false;
    draft.modes.splice(+b.dataset.i + 1, 0, copy);
    openModes.add(copy.id);
    changed(true);
  },
  'mode-del': (b) => {
    const m = draft.modes[+b.dataset.i];
    if (!confirm(`Delete the "${m.name}" mode?`)) return;
    draft.modes.splice(+b.dataset.i, 1);
    changed(true);
  },
  'mode-add': () => {
    const m = { ...clone(modeTemplate), id: `mode-${uid()}`, items: [{ id: '', name: 'First item', description: '', tags: [], enabled: true }], metrics: [{ key: '', label: 'Energy', low: 'Low', high: 'High' }] };
    draft.modes.push(m);
    openModes.add(m.id);
    changed(true);
  },
  'item-add': (b) => {
    draft.modes[+b.dataset.i].items.push({ id: '', name: '', description: '', tags: [], enabled: true });
    changed(true);
  },
  'item-del': (b) => {
    draft.modes[+b.dataset.i].items.splice(+b.dataset.j, 1);
    changed(true);
  },
  'metric-add': (b) => {
    const m = draft.modes[+b.dataset.i];
    if (m.metrics.length >= 6) return toast('Six metrics is the maximum', true);
    m.metrics.push({ key: '', label: '', low: '', high: '' });
    changed(true);
  },
  'metric-del': (b) => {
    draft.modes[+b.dataset.i].metrics.splice(+b.dataset.j, 1);
    changed(true);
  },
  theme: (b) => {
    draft.brand.theme = b.dataset.themeId;
    draft.brand.colors = { ...THEMES[b.dataset.themeId].colors };
    changed(true);
  },
  'theme-colors': () => {
    draft.brand.colors = { ...THEMES[themeId(draft.brand.theme)].colors };
    changed(true);
  },
  'theme-copy': () => {
    Object.assign(draft.brand, structuredClone(THEMES[themeId(draft.brand.theme)].copy));
    changed(true);
  },
  preset: (b) => {
    draft.brand.colors = { ...PRESETS[b.dataset.preset] };
    changed(true);
  },
  'joke-shuffle': showJoke,
  'joke-brief': async () => {
    try {
      await navigator.clipboard.writeText(writerBrief(draft.modes));
      toast('Brief copied. Paste it into your AI of choice');
    } catch {
      $('#joke-import').value = writerBrief(draft.modes);
      toast('Could not reach the clipboard, so the brief is in the box below', true);
    }
  },
  'joke-import': () => {
    const { added, rejected } = importLines($('#joke-import').value, draft.modes);
    let n = 0;
    for (const k of KINDS) {
      const fresh = [...new Set(added[k])].filter((l) => !draft.lines[k].includes(l));
      draft.lines[k] = [...draft.lines[k], ...fresh];
      n += fresh.length;
    }
    changed(true);
    $('#joke-import-result').innerHTML = `<div class="banner ${n ? 'ok' : ''}" style="margin-top:14px"><div>${n} new line${n === 1 ? '' : 's'} added${n ? '. Save to put them live' : ''}.${rejected.length ? `<br>${rejected.length} left out:<br>${rejected.slice(0, 12).map((r) => `“${esc(r.line.slice(0, 80))}” ${esc(r.why)}`).join('<br>')}` : ''}</div></div>`;
  },
  'joke-reset': () => {
    if (!confirm('Replace every line with the original set? Lines you added will go.')) return;
    Object.assign(draft.lines, clone(factoryLines));
    changed(true);
  },
  'logo-remove': () => {
    draft.brand.logo = '';
    changed(true);
  },
  'zone-del': (b) => {
    draft.detection.zones.splice(+b.dataset.i, 1);
    changed();
    mountZones.redraw?.();
  },
  'zones-clear': () => {
    draft.detection.zones = [];
    changed();
    mountZones.redraw?.();
  },
  'local-check': () => checkLocal(),
  'gemini-pick': (b) => {
    draft.llm.gemini.model = b.dataset.id;
    changed(true);
  },
  'local-pick': (b) => {
    draft.llm.local.model = b.dataset.id;
    changed(true);
  },
  'local-pull': async () => {
    const L = draft.llm.local;
    await api('/api/admin/local/pull', { method: 'POST', body: { baseUrl: L.baseUrl, model: L.model } });
    const el = $('#pull-progress');
    if (el) el.dataset.wasPulling = '1';
    watchPull();
  },
  'local-warm': async (b) => {
    b.innerHTML = '<span class="spinner"></span> Loading…';
    await api('/api/admin/local/warm', { method: 'POST' }).catch(() => {});
    checkLocal();
  },
  'lab-grab': labGrab,
  'lab-run': labRun,
  'log-refresh': renderLog,
  'log-clear': async () => {
    if (!confirm('Delete the whole activity log?')) return;
    await api('/api/admin/log/clear', { method: 'POST' });
    renderLog();
  },
  'people-set': (b, n = +$('#people-today').value) => api('/api/admin/people', { method: 'POST', body: { people: n } }).then(() => (toast(`Visitors today is now ${n}`), renderStats()), (err) => toast(err.message, true)),
  'people-zero': (b) => actions['people-set'](b, 0),
  'stats-reset': async () => {
    if (!confirm('Reset all stats to zero?')) return;
    await api('/api/admin/stats/reset', { method: 'POST' });
    renderStats();
  },
  export: () => {
    const data = clone(draft);
    for (const o of [data.llm, data.llm.local, data.llm.gemini]) delete o.apiKey;
    delete data.security;
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }));
    a.download = `mugshot-settings-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
  },
  reset: async () => {
    if (!confirm('Reset every setting to factory defaults? Your API key and PIN are kept.')) return;
    load(await api('/api/admin/reset', { method: 'POST' }));
    toast('Back to factory settings');
  },
};

document.addEventListener('input', onInput);
document.addEventListener('change', (e) => {
  if (e.target.dataset?.joke) {
    jokeTry[e.target.dataset.joke] = e.target.value;
    return showJoke();
  }
  if (e.target.id === 'lab-file' && e.target.files[0]) {
    shrinkImage(e.target.files[0], 1024, 'image/jpeg').then(setLabImage);
    return;
  }
  onInput(e);
});
document.addEventListener('click', (e) => {
  const nav = e.target.closest('[data-section]');
  if (nav) {
    section = nav.dataset.section;
    history.replaceState(null, '', `#${section}`);
    scrollTo(0, 0);
    return render();
  }
  const btn = e.target.closest('[data-action]');
  if (btn && actions[btn.dataset.action]) {
    e.preventDefault();
    actions[btn.dataset.action](btn);
  }
});

$('#save').addEventListener('click', async () => {
  try {
    load(await api('/api/admin/config', { method: 'PUT', body: draft }));
    toast(meta.persistent ? 'Saved — live on the kiosk in a few seconds' : 'Applied, but could not be written to disk', !meta.persistent);
  } catch (err) {
    toast(err.message, true);
  }
});
$('#discard').addEventListener('click', () => {
  draft = clone(saved);
  render();
});
$('#logout').addEventListener('click', async () => {
  await api('/api/admin/logout', { method: 'POST' });
  location.reload();
});
addEventListener('beforeunload', (e) => {
  if (draft && isDirty()) e.preventDefault();
});

// Downscale uploads so config and requests stay small
function shrinkImage(file, max, type) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      if (!type && file.type === 'image/svg+xml') {
        const r = new FileReader();
        r.onload = () => resolve(r.result);
        r.readAsDataURL(file);
        return;
      }
      const s = Math.min(1, max / Math.max(img.width, img.height));
      const c = document.createElement('canvas');
      c.width = Math.round(img.width * s);
      c.height = Math.round(img.height * s);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      resolve(c.toDataURL(type || 'image/png', 0.88));
      URL.revokeObjectURL(img.src);
    };
    img.onerror = reject;
    img.src = URL.createObjectURL(file);
  });
}

// ------------------------------------------------------------ boot

function load(res) {
  saved = res.config;
  for (const id of Object.keys(THEMES)) saved.brand.words[id] ||= {};
  draft = clone(saved);
  meta = res.meta;
  if (res.models) models = res.models;
  if (res.localModels) localModels = res.localModels;
  if (res.geminiModels) geminiModels = res.geminiModels;
  if (res.modeTemplate) modeTemplate = res.modeTemplate;
  if (res.factoryLines) factoryLines = res.factoryLines;
  render();
}

async function boot() {
  try {
    load(await api('/api/admin/config'));
    $('#shell').hidden = false;
    $('#login').hidden = true;
  } catch (err) {
    if (err.status !== 401) throw err;
    showLogin();
  }
}

function showLogin() {
  $('#login').hidden = false;
  const pin = $('#pin');
  $('#pinpad').innerHTML = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '⌫', '0', '↵'].map((k) => `<button type="button" data-k="${k}">${k}</button>`).join('');
  $('#pinpad').addEventListener('click', (e) => {
    const k = e.target.dataset.k;
    if (!k) return;
    if (k === '⌫') pin.value = pin.value.slice(0, -1);
    else if (k === '↵') $('#login-form').requestSubmit();
    else pin.value += k;
    pin.focus();
  });
  $('#login-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      await api('/api/admin/login', { method: 'POST', body: { pin: pin.value } });
      boot();
    } catch (err) {
      $('#login-error').textContent = err.message;
      $('.login-card').classList.remove('shake');
      void $('.login-card').offsetWidth;
      $('.login-card').classList.add('shake');
      pin.value = '';
    }
  });
}

boot();
