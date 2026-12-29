// DOM renderers for the kiosk's screens. Pure-ish: data in, markup out.
import { esc, pad } from '../shared/api.js';

const $ = (s) => document.querySelector(s);

// "Let the machine *judge* your face." -> highlighted word, staggered entrance
export function renderHeadline(el, text) {
  const words = String(text || '').split(/\s+/).filter(Boolean);
  el.innerHTML = words
    .map((w, i) => {
      const mark = /^\*.+\*[.,!?]*$/.test(w);
      const clean = w.replace(/\*/g, '');
      return `<span class="w${mark ? ' mark' : ''}" style="animation-delay:${0.08 * i}s">${esc(clean)}</span>`;
    })
    .join(' ');
}

export function renderTicker(el, lines, live = []) {
  const items = [...live.map((l) => `<span class="live">${esc(l)}</span>`), ...lines.map((l) => `<span>${esc(l)}</span>`)];
  if (!items.length) items.push('<span>&nbsp;</span>');
  el.innerHTML = items.join('') + items.join(''); // doubled for a seamless loop
  el.style.setProperty('--ticker-dur', `${Math.max(30, items.length * 9)}s`);
}

export function renderModes(el, modes, activeId) {
  el.innerHTML =
    modes.length > 1
      ? modes.map((m) => `<button class="mode-chip" role="radio" aria-checked="${m.id === activeId}" data-mode="${esc(m.id)}">${esc(m.name)}</button>`).join('')
      : '';
}

export function renderLearn(content) {
  $('#learn-title').textContent = content.learnMoreTitle;
  $('#learn-body').innerHTML = String(content.learnMore || '')
    .split(/\n\s*\n/)
    .map((p) => `<p>${esc(p.trim())}</p>`)
    .join('');
}

const stamp = (d = new Date()) =>
  `${pad(d.getDate(), 2)}.${pad(d.getMonth() + 1, 2)}.${String(d.getFullYear()).slice(2)} ${pad(d.getHours(), 2)}:${pad(d.getMinutes(), 2)}`;

export function fillMug(fig, photo, caseNo, words) {
  fig.querySelector('.shot').src = photo;
  fig.querySelector(".case-no").textContent = `${words.caseNo}${pad(caseNo, 4)}`;
  fig.querySelector('.case-date').textContent = stamp();
}

// Landmark dots that pop onto the photo while "analysing"
export function sprinkleDots(host, labels) {
  host.innerHTML = '';
  const spots = [
    [38, 40, 'L.EYE'], [62, 40, 'R.EYE'], [50, 55, 'NOSE'], [50, 68, 'MOUTH'], [30, 30, 'BROW'], [70, 30, 'BROW'],
    [50, 88, 'COLLAR'], [22, 56, 'EAR'], [78, 56, 'EAR'], [50, 20, 'HAIRLINE'],
  ];
  const timers = [];
  spots.forEach(([x, y, l], i) => {
    timers.push(
      setTimeout(() => {
        const d = document.createElement('i');
        d.style.left = `${x + (Math.random() * 6 - 3)}%`;
        d.style.top = `${y + (Math.random() * 6 - 3)}%`;
        d.dataset.l = labels?.[i] || l;
        host.append(d);
      }, 250 + i * 260),
    );
  });
  return () => timers.forEach(clearTimeout);
}

// One short remark per gauge, and only when the score is extreme enough to earn it
// Same cut-offs as the jokes use (see fromTags in server/llm.js)
const band = (v) => (v <= 30 ? 'good' : v <= 50 ? 'fair' : v < 70 ? 'warn' : 'poor');

// The overall score (if the mode has one) comes first, with the sum that produced it.
export function renderGauges(el, metrics, overall) {
  const big = overall
    ? `
    <div class="gauge overall ${band(overall.value)}">
      <div class="gauge-top"><span>${esc(overall.label)}</span><em>${esc(overall.value <= 30 ? overall.low : overall.value >= 70 ? overall.high : overall.mid)}</em><b data-to="${overall.value}">0</b></div>
      <svg class="ring" viewBox="0 0 120 120" aria-hidden="true">
        <circle cx="60" cy="60" r="52"/><circle class="ring-fill" cx="60" cy="60" r="52" pathLength="100" style="--v:${overall.value}"/>
      </svg>
      <div class="gauge-bar"><i class="${overall.value > 75 ? 'hot' : ''}" data-w="${overall.value}"></i></div>
      <p class="sum">(${metrics.map((m) => m.value).join(' + ')}) ÷ ${metrics.length} = ${overall.value}</p>
    </div>`
    : '';
  el.classList.toggle('has-overall', !!overall);
  el.innerHTML = big + metrics
    .map(
      (m) => `
    <div class="gauge ${overall ? band(m.value) : ''}">
      <div class="gauge-top"><span>${esc(m.label)}</span><em>${esc(m.value <= 30 ? m.low : m.value >= 70 ? m.high : '')}</em><b data-to="${m.value}">0</b></div>
      <div class="gauge-bar"><i class="${m.value > 75 ? 'hot' : ''}" data-w="${m.value}"></i></div>
      <div class="ends"><span>${esc(m.low)}</span><span>${esc(m.high)}</span></div>
    </div>`,
    )
    .join('');
}

// Everything the AI reported seeing, in plain words, with a swatch for each clothing colour
const SWATCHES = {
  black: '#111', white: '#fff', grey: '#8b9096', gray: '#8b9096', charcoal: '#3a3f45', silver: '#c3c8cd', navy: '#1b2a4f', blue: '#2f6fd6', teal: '#1c8a8a', turquoise: '#35c3bd',
  green: '#3b8f4a', olive: '#6b7034', khaki: '#8a8258', yellow: '#f2cf3a', mustard: '#d09a1f', gold: '#cfa53a', orange: '#ee8026', red: '#cc2b2b', burgundy: '#6d1a2d', maroon: '#6d1a2d',
  pink: '#ef8fb4', purple: '#7a4bb0', lilac: '#b9a2dd', brown: '#74492c', tan: '#c49a6c', camel: '#c19a6b', beige: '#dccbb0', cream: '#f3ead3', denim: '#4a6a94',
};
const swatch = (colour) => {
  const base = SWATCHES[colour.split(/[ -]/).reverse().find((w) => SWATCHES[w])];
  if (!base) return '';
  return /\bdark\b/.test(colour) ? `color-mix(in oklab, ${base}, black 40%)` : /\b(light|pale)\b/.test(colour) ? `color-mix(in oklab, ${base}, white 50%)` : base;
};
const upper = (s) => s.charAt(0).toUpperCase() + s.slice(1);

export function renderFacts(el, facts, title) {
  const f = facts || {};
  const rows = [
    ...(f.clothing || []).map((c) => [upper(c.item), upper(c.colour) || 'Colour unclear', swatch(c.colour)]),
    ['Eyes', f.eyes], ['Expression', f.expression], ['Posture', f.posture], ['Lighting', f.lighting],
  ].filter(([, v]) => v);
  el.innerHTML = `<h3>${esc(title)}</h3><dl>${rows
    .map(([k, v, colour]) => `<div><dt>${esc(k)}</dt><dd>${colour ? `<i style="background:${colour}"></i>` : ''}${esc(upper(v))}</dd></div>`)
    .join('')}</dl>`;
}

export function renderReceipt(el, { result, order, brand, mode, words, logo }) {
  const r = result;
  const rows = (pairs) =>
    pairs
      .filter(([, v]) => v)
      .map(([k, v, cls = '']) => `<div class="r-row ln"><span class="k">${esc(k)}</span><span class="fill"></span><span class="v ${cls}">${esc(v)}</span></div>`)
      .join('');
  el.innerHTML = `
    <div class="r-head ln">
      ${brand.logo ? `<img src="${esc(brand.logo)}" alt="">` : `${logo ? `<img class="theme-logo" src="${esc(logo)}" alt="">` : ''}<span class="display">${esc(brand.title)}</span>`}
      <span>ORDER #${pad(order.no, 4)}<br>${stamp()}</span>
    </div>
    <hr class="r-sep">
    <div class="r-label ln">${esc(words.prescribes)}</div>
    <div class="r-pick ln${r.pick.name.length > 12 ? ' long' : ''}"><span class="display">${esc(r.pick.name)}</span><span class="r-stamp"></span></div>
    <div class="r-headline ln">“${esc(r.headline)}”</div>
    <p class="r-reason ln">${esc(r.reason)}</p>
    <hr class="r-sep">
    <div class="r-label ln">${esc(words.evidence)}</div>
    ${rows(r.observations.map((o) => [o.cue, o.reading]))}
    <hr class="r-sep">
    ${rows([
      ['Vibe', r.vibe],
      ['Segment', r.segment, 'r-segment'],
      ['Confidence', r.confidence == null ? '' : `${Math.round(r.confidence * 100)}%`],
      ['Runner-up', r.runnerUp?.name],
    ])}
    ${mode.sendToBarista && r.serveNote && order.queued ? `<hr class="r-sep"><div class="r-label ln">${esc(words.serveTo)}</div><div class="r-serve ln">${esc(r.serveNote)}</div>` : ''}
    <div class="r-barcode ln"></div>
    <p class="r-fine ln">${esc(r.caveat)}</p>
    ${mode.resultCta ? `<div class="r-cta ln">${esc(mode.resultCta)}</div>` : ''}`;
  // Stamped verb: BREW -> BREWED, SCOOP -> SCOOPED, PREDICT -> PREDICTED
  const v = (mode.verb || 'VERDICT').toUpperCase();
  el.querySelector('.r-stamp').textContent = v.endsWith('E') ? `${v}D` : `${v}ED`;
}

export function renderReveal({ result, insights, content, mode, demo }) {
  $('#reveal-title').textContent = content.revealTitle;
  const ins = insights || {};
  const tiles = [
    ['Visitors seen today', ins.people ?? '—'],
    ['Verdicts issued', ins.verdicts ?? '—'],
    ...(ins.top ? [[`Chose ${ins.top.name}`, `${ins.top.share}%`]] : []),
    ...(ins.metrics || []).slice(0, 3).map((m) => [`Avg. ${m.label}`, m.avg]),
  ].slice(0, 6);
  $('#reveal-grid').innerHTML = `
    <div class="rv rv-friendly">
      <span class="rv-tag">THE FUN VERSION</span>
      <h3>What you got</h3>
      <div class="rv-big">${esc(result.pick.name)}</div>
      <p>${esc(result.reason)}</p>
      <p>${demo ? 'This demo made all of that up. A real one works from one photo and a handful of visible cues, and it is still a guess dressed up as a verdict.' : 'Everything above came from one photo and a handful of visible cues. It is a guess dressed up as a verdict.'}</p>
    </div>
    <div class="rv rv-market">
      <span class="rv-tag">THE MARKETING VERSION</span>
      <h3>What a dashboard sees</h3>
      <p>Your segment: <b style="color:var(--paper)">${esc(result.segment)}</b>. Multiply you by every visitor and it starts to look like "audience insight":</p>
      <div class="rv-stats">${tiles.map(([k, v]) => `<div class="rv-stat"><b>${esc(v)}</b><span>${esc(k)}</span></div>`).join('')}</div>
      <p>${demo ? 'The scores here are made up. Real ones would be anonymous, but useful to someone planning staffing, stock or ads.' : 'These are real, live numbers from this stand. Anonymous — but useful to someone planning staffing, stock or ads.'}</p>
    </div>
    <div class="rv rv-sinister">
      <span class="rv-tag">THE CREEPY VERSION</span>
      <h3>What it could have done</h3>
      <div class="redact">${content.revealSinister.map((s) => `<div><span>${esc(s)}</span><em>NOT COLLECTED</em></div>`).join('')}</div>
      <p>The same camera, the same AI and a different prompt. That is the whole difference.</p>
    </div>`;
  $('#reveal-foot').innerHTML = demo ? '<span>YOUR PHOTO: <b>NEVER LEFT THIS PAGE</b></span>' : `<span>JUDGED FROM: <b>ONE PHOTO</b></span><span>WE KEPT: <b>THE ${esc(mode.noun || 'pick').toUpperCase()}, THE SCORES</b></span>`;
}

// The messages to and from the AI, as they really are, except that the photo becomes its
// size and very long texts (the instructions) are cut short to fit the screen.
const clip = (v) => {
  if (typeof v === 'string' && /^\s*\{/.test(v)) {
    try { return clip(JSON.parse(v)); } catch { /* not JSON after all */ } // the AI's answer arrives as text; unfold it
  }
  if (typeof v === 'string' && /^[\w+/=-]{80,}$/.test(v)) return `${v.slice(0, 24)}… [+${v.length - 24} characters]`;
  if (typeof v === 'string') return v.length > 180 ? `${v.slice(0, 150)}… [+${v.length - 150} characters]` : v;
  if (Array.isArray(v)) return v.map(clip);
  return v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, clip(x)])) : v;
};
// Short pairs such as { "item": …, "colour": … } read better on one line
const tidy = (json) => json.replace(/\{\n\s+("[^"\n]+": [^\n{}[\]]+,)\n\s+("[^"\n]+": [^\n{}[\]]+)\n\s+\}/g, '{ $1 $2 }');
const colourJson = (v) =>
  esc(tidy(JSON.stringify(clip(v), null, 2))).replace(/(&quot;(?:\\.|(?!&quot;).)*?&quot;)(\s*:)?|(-?\b\d+(?:\.\d+)?\b|\b(?:true|false|null)\b)/g, (_, text, colon, value) =>
    value ? `<u>${value}</u>` : colon ? `<b>${text}</b>${colon}` : `<s>${text}</s>`);

export const renderJson = (el, v) => (el.innerHTML = colourJson(v));

// Just the AI's own answer, lifted out of whichever envelope the engine wraps it in
export function renderAnswer(el, wire) {
  const rx = wire.filter((t) => t.rx !== undefined && t.status === 200).at(-1)?.rx;
  const text = rx?.choices?.[0]?.message?.content || rx?.message?.content || (rx?.content || []).filter?.((b) => b.type === 'text').map((b) => b.text).join('');
  el.hidden = !text;
  if (text) el.innerHTML = `<header><b>AI response</b><span>application/json</span></header><pre>${colourJson(text)}</pre>`;
}

export function renderWire(el, wire) {
  const last = (k) => wire.filter((t) => t[k] !== undefined).at(-1);
  const tx = last('tx');
  const rx = wire.at(-1)?.rx !== undefined ? wire.at(-1) : null;
  const fails = wire.filter((t) => t.rx !== undefined && t.status !== 200 && t !== rx);
  const pane = (name, note, v, cls = '') => `<section class="wire-pane ${cls}"><header><b>${name}</b><span>${esc(note)}</span></header><pre>${v === undefined ? '' : colourJson(v)}</pre></section>`;
  el.innerHTML =
    pane('TX', tx ? `sent to ${new URL(tx.url).host}` : 'sending…', tx?.tx) +
    pane('RX', rx ? `${rx.status || 'no reply'} · ${(rx.ms / 1000).toFixed(1)} s` : fails.length ? `${fails.map((f) => f.status || 'no reply').join(', ')} · trying again…` : 'waiting…', rx?.rx, rx && rx.status !== 200 ? 'bad' : '');
}
