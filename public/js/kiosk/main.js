// MUGSHOT kiosk — state machine:
// boot → attract ⇄ locked → countdown → analysing → result → attract
//                                              ↘ error ↗
import { api, apiStream, applyTheme, pad } from '../shared/api.js';
import { getTheme } from '../shared/themes.js';
import { createVision } from './vision.js';
import { Tracker, Attention, inZones } from './tracker.js';
import { Hud } from './hud.js';
import { Eye } from './eye.js';
import { sfx, unlockAudio, setSound } from './sfx.js';
import { setWordmark, playWordmark } from './wordmark.js';
import * as S from './screens.js';

const $ = (s) => document.querySelector(s);
const body = document.body;
const video = $('#cam');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const store = {
  get: (k) => { try { return localStorage.getItem(k); } catch { return null; } },
  set: (k, v) => { try { localStorage.setItem(k, v); } catch { /* private mode */ } },
};

const app = {
  cfg: null,
  revision: '',
  state: 'boot',
  modeId: null,
  serverPeople: 0,
  nextOrder: 0,
  candidate: null,
  lockedAt: 0,
  lastFace: 0,
  showZones: false,
  resultTimer: null,
  lastInput: performance.now(),
};
const pending = { people: 0, locks: 0 };

// ?theme=chalkboard previews a theme on this screen without saving it
const PREVIEW_THEME = new URLSearchParams(location.search).get('theme');
let theme = getTheme(PREVIEW_THEME);
let W = theme.words;

const hud = new Hud($('#hud'), video);
const eye = new Eye($('#eye'));
const attention = new Attention();
const people = new Tracker({
  onConfirm: (t) => {
    pending.people++;
    sfx.blip();
    logEvent(`HUMAN #${pad(t.id, 3)} ENTERED FRAME`);
  },
});

// ---------------------------------------------------------------- state

function setState(s) {
  app.state = s;
  body.dataset.state = s;
  if (s !== 'attract') delete body.dataset.locking;
}

const demo = () => app.cfg.engine === 'demo';
const mode = () => app.cfg.modes.find((m) => m.id === app.modeId) || app.cfg.modes[0];

function toast(msg, ms = 2200) {
  const t = $('#toast');
  t.textContent = msg;
  t.classList.add('in');
  clearTimeout(toast.t);
  toast.t = setTimeout(() => t.classList.remove('in'), ms);
}

function logEvent(msg) {
  const d = new Date();
  app.events = [`${pad(d.getHours(), 2)}:${pad(d.getMinutes(), 2)}:${pad(d.getSeconds(), 2)}  ${msg}`, ...(app.events || [])].slice(0, 5);
  $('#events').innerHTML = app.events.map((e, i) => `<div style="opacity:${1 - i * 0.18}">${e}</div>`).join('');
}

// ---------------------------------------------------------------- config

function applyConfig(cfg) {
  app.cfg = cfg;
  const { brand, content, kiosk, detection } = cfg;
  theme = applyTheme(brand, PREVIEW_THEME);
  W = theme.words;
  hud.cafe = !!theme.cafe;
  hud.framed = !!theme.framed;
  hud.words = W;
  hud.resize(); // the camera area differs per theme
  $('#t-live').textContent = W.live;
  $('#t-people-label').textContent = W.people;
  $('#error-title').textContent = W.error;
  document.title = brand.title;
  $('#t-inview-label').textContent = W.inView;
  $('#reveal-btn').textContent = W.reveal;
  if (theme.id !== 'dashboard') $('#title').textContent = brand.title;
  else if ($('#title').getAttribute('aria-label') !== brand.title) setWordmark($('#title'), brand.title);
  $('#title').hidden = !!brand.logo;
  const logo = brand.logo || theme.logo; // an uploaded logo replaces the title; a theme's logo sits beside it
  $('#logo').hidden = !logo;
  if (logo) $('#logo').src = logo;
  if (app.state !== 'locked') S.renderHeadline($('#headline'), brand.headline);
  $('#tagline').textContent = brand.tagline;
  $('#terms').textContent = content.terms;
  $('#terms').hidden = !content.terms;
  S.renderTicker($('#ticker'), [...brand.ticker, brand.footer].filter(Boolean));
  S.renderLearn(content);
  const badge = $('#demo-badge');
  badge.hidden = cfg.engine === 'claude' || cfg.engine === 'gemini';
  badge.textContent = cfg.engine === 'local' ? W.localAi : 'DEMO';
  badge.classList.toggle('local', cfg.engine === 'local');
  body.classList.toggle('mirror', detection.mirror);
  $('#done-btn').textContent = kiosk.holdResult ? W.next : 'Done';
  body.classList.toggle('show-json', kiosk.showJson);
  body.classList.toggle('onscreen-button', kiosk.onScreenButton);
  app.showZones = detection.showZones;
  setSound(kiosk);
  body.dataset.mugPhoto = kiosk.resultPhoto;
  if (!cfg.modes.some((m) => m.id === app.modeId)) app.modeId = cfg.modes[0]?.id;
  renderLockPanel();
}

function renderLockPanel() {
  const m = mode();
  S.renderModes($('#modes'), app.cfg.modes, app.modeId);
  $('#bb-label').textContent = m?.verb || 'GO';
  $('#bigbutton').dataset.mode = m?.id || '';
}

async function loadConfig() {
  const { revision, config } = await api('/api/config');
  app.revision = revision;
  applyConfig(config);
}

// Keep the kiosk in sync with the admin panel without reloads.
async function poll() {
  try {
    const p = await api('/api/ping');
    app.build ??= p.build;
    if (p.build !== app.build && app.state === 'attract' && !document.querySelector('dialog[open]')) return location.reload();
    app.serverPeople = p.people;
    app.nextOrder = p.nextOrder;
    if (p.revision !== app.revision) await loadConfig();
    if (p.wantPreview && video.videoWidth) sendPreview();
    if (pending.people || pending.locks) {
      const batch = { ...pending };
      pending.people = pending.locks = 0;
      api('/api/events', { method: 'POST', body: batch }).catch(() => {
        pending.people += batch.people;
        pending.locks += batch.locks;
      });
    }
  } catch {
    /* server blip — try again next tick */
  }
}

function sendPreview() {
  const c = document.createElement('canvas');
  c.width = 640;
  c.height = Math.round((640 * video.videoHeight) / video.videoWidth);
  const g = c.getContext('2d');
  if (app.cfg.detection.mirror) {
    g.translate(c.width, 0);
    g.scale(-1, 1);
  }
  g.drawImage(video, 0, 0, c.width, c.height);
  api('/api/preview', { method: 'POST', body: { image: c.toDataURL('image/jpeg', 0.7) } }).catch(() => {});
}

// ---------------------------------------------------------------- camera

async function listCameras() {
  return (await navigator.mediaDevices.enumerateDevices()).filter((d) => d.kind === 'videoinput');
}

async function startCamera(deviceId = store.get('mugshot.camera')) {
  video.srcObject?.getTracks().forEach((t) => t.stop());
  const phone = matchMedia('(pointer: coarse)').matches && Math.min(screen.width, screen.height) < 700;
  const constraints = { ...(phone ? { facingMode: 'user' } : {}), width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { ideal: 30 } };
  let stream;
  try {
    stream = await navigator.mediaDevices.getUserMedia({ video: deviceId ? { ...constraints, deviceId: { exact: deviceId } } : constraints, audio: false });
  } catch (err) {
    if (!deviceId) throw err;
    stream = await navigator.mediaDevices.getUserMedia({ video: constraints, audio: false });
  }
  video.srcObject = stream;
  await video.play().catch(() => {});
  const track = stream.getVideoTracks()[0];
  track.addEventListener('ended', () => recoverCamera('Camera disconnected'));
  return track.label;
}

// An upright camera (a phone, or a turned webcam) has the face above the middle, so keep more of the top
const framing = () => (video.style.objectPosition = video.videoHeight > video.videoWidth ? '50% 30%' : '');
video.addEventListener('resize', framing);
video.addEventListener('loadedmetadata', framing);

async function cycleCamera() {
  const cams = await listCameras();
  if (cams.length < 2) return toast('ONLY ONE CAMERA FOUND');
  const current = video.srcObject?.getVideoTracks()[0]?.getSettings().deviceId;
  const next = cams[(cams.findIndex((c) => c.deviceId === current) + 1) % cams.length];
  store.set('mugshot.camera', next.deviceId);
  const label = await startCamera(next.deviceId);
  toast(`CAMERA: ${label || 'switched'}`.toUpperCase(), 3000);
}

async function recoverCamera(reason) {
  setState('boot');
  $('#boot-title').textContent = 'WHERE DID MY EYES GO?';
  $('#boot-text').textContent = `${reason}. Plug the USB webcam back in — retrying…`;
  for (;;) {
    await sleep(3000);
    try {
      await startCamera();
      setState('attract');
      return;
    } catch {
      /* keep trying */
    }
  }
}

// ---------------------------------------------------------------- main loop

let vision;
let lastVideoTime = -1;
let frameNo = 0;
let lastAcquireStep = 0;
let faces = [];
let tracks = [];

function toDisplay(b, mirror) {
  return mirror ? { ...b, x: 1 - b.x - b.w } : b;
}

const DEBUG = new URLSearchParams(location.search).has('debug');
document.documentElement.toggleAttribute('data-debug', DEBUG);
let fps = 0;
let lastDetectAt = 0;

function frame(now) {
  requestAnimationFrame(frame);
  if (!vision || video.readyState < 2 || !app.cfg) return;
  const d = app.cfg.detection;
  const tracking = ['attract', 'locked', 'countdown'].includes(app.state);

  if (tracking && video.currentTime !== lastVideoTime) {
    lastVideoTime = video.currentTime;
    fps = fps * 0.9 + (1000 / Math.max(1, now - lastDetectAt)) * 0.1;
    lastDetectAt = now;
    const res = vision.detect(video, { people: d.personTracking });
    faces = res.faces.map((b) => toDisplay(b, d.mirror));
    const bodies = d.personTracking ? res.people.map((b) => toDisplay(b, d.mirror)) : [];
    const crowd = (bodies.length ? bodies : faces).filter((b) => !inZones(b, d.zones));
    tracks = people.update(crowd, now);
    if (app.state !== 'countdown') app.candidate = attention.update(faces, now, d);
    if (app.candidate) app.lastFace = now;
    if (d.motionFx && !theme.cafe && frameNo++ % 2 === 0) hud.updateMotion(d.mirror);
    stepState(now);
    renderLive(now);
  }

  // Mascot follows the candidate, else the busiest person
  const target = app.candidate?.box || tracks.find((t) => t.confirmed)?.box;
  if (target) eye.look((target.x + target.w / 2 - 0.5) * 2.2, (target.y + target.h / 2 - 0.45) * 2.4);
  eye.tick(now);

  if (tracking) {
    hud.draw({
      people: people.visible,
      faces,
      candidate: app.candidate && (app.candidate.progress > 0.02 || app.state !== 'attract') ? app.candidate : null,
      locked: app.state !== 'attract',
      zones: d.zones,
      showZones: app.showZones,
      motion: d.motionFx,
      now,
      subjectNo: app.nextOrder,
    });
  }
}

// What the browser itself is measuring, live, before anything is sent anywhere
let lastLive = 0;
function renderLive(now) {
  if (!theme.framed || now - lastLive < 200) return;
  lastLive = now;
  const c = app.candidate;
  const n = (v) => Math.round(v * 100) / 100;
  S.renderJson($('#live-json'), {
    people_in_view: people.visible.length,
    faces: faces.length,
    ...(c ? { face: { x: n(c.box.x), y: n(c.box.y), size: n(c.box.h) }, holding_still: `${Math.round((app.state === 'attract' ? c.progress : 1) * 100)}%` } : {}),
    sent_to_ai: false,
  });
}

function stepState(now) {
  const c = app.candidate;
  if (app.state === 'attract') {
    if (c && c.progress > 0.02) {
      body.dataset.locking = '';
      $('#prompt-text').textContent = `${W.holdStill} · ${Math.round(c.progress * 100)}%`;
      const step = Math.floor(c.progress * 10);
      if (step !== lastAcquireStep) {
        lastAcquireStep = step;
        sfx.acquire(c.progress);
      }
      eye.setMood('focus');
      if (c.progress >= 1) lock(now);
    } else {
      delete body.dataset.locking;
      $('#prompt-text').textContent = tracks.some((t) => t.confirmed) ? W.closer : W.stepUp;
      eye.setMood('idle');
      lastAcquireStep = 0;
    }
  } else if (app.state === 'locked') {
    if (!c && now - app.lastFace > 1500) unlock(W.comeBack);
    else if (now - app.lockedAt > app.cfg.kiosk.idleResetSeconds * 1000) unlock();
  }
}

function lock(now) {
  setState('locked');
  app.lockedAt = now;
  pending.locks++;
  sfx.lock();
  eye.setMood('focus');
  S.renderHeadline($('#headline'), W.acquired);
  renderLockPanel();
  logEvent(`SUBJECT #${pad(app.nextOrder, 4)} ACQUIRED`);
}

function unlock(message) {
  setState('attract');
  attention.reset();
  app.candidate = null;
  S.renderHeadline($('#headline'), app.cfg.brand.headline);
  playWordmark($('#title'));
  if (message) toast(message);
}

// ---------------------------------------------------------------- capture → verdict

function grabFrame(box) {
  const vw = video.videoWidth;
  const vh = video.videoHeight;
  const mirror = app.cfg.detection.mirror;
  let sx, sy, side;
  if (box) {
    const raw = mirror ? { ...box, x: 1 - box.x - box.w } : box;
    side = Math.min(Math.max(raw.h * vh, raw.w * vw) * 2.5, vw, vh);
    const cx = (raw.x + raw.w / 2) * vw;
    const cy = (raw.y + raw.h / 2) * vh + raw.h * vh * 0.32; // include shoulders & clothes
    sx = Math.min(Math.max(0, cx - side / 2), vw - side);
    sy = Math.min(Math.max(0, cy - side / 2), vh - side);
  } else {
    side = Math.min(vw, vh);
    sx = (vw - side) / 2;
    sy = (vh - side) / 2;
  }
  const n = Math.max(384, Math.min(1024, app.cfg.imageSize || 768));
  const c = document.createElement('canvas');
  c.width = c.height = n;
  const g = c.getContext('2d');
  if (mirror) {
    g.translate(n, 0);
    g.scale(-1, 1);
  }
  g.drawImage(video, sx, sy, side, side, 0, 0, n, n);
  return c.toDataURL('image/jpeg', 0.75); // smaller file, quicker to send on weak Wi-Fi
}

async function capture() {
  const m = mode();
  const caseNo = app.nextOrder;
  const dwellSeconds = Math.round((performance.now() - (app.candidate?.born || performance.now())) / 1000);
  const peopleNearby = people.visible.length;

  setState('countdown');
  if (W.smile) S.renderHeadline($('#headline'), W.smile);
  await sleep(app.cfg.kiosk.captureDelayMs); // a beat to lower the arm that pressed the button
  const box = app.candidate?.box;
  const photo = grabFrame(box);
  $('#flash').classList.remove('go');
  void $('#flash').offsetWidth;
  $('#flash').classList.add('go');
  sfx.shutter();

  setState('analysing');
  S.fillMug($('#mug-analyse'), photo, caseNo, W);
  app.wire = [];
  S.renderWire($('#wire'), app.wire);
  const stopDots = S.sprinkleDots($('#mug-analyse .dots'));
  const log = $('#log');
  log.innerHTML = '';
  let alive = true;
  const lines = [theme.cafe ? W.captured : `${W.captured} · ${Math.round((photo.length * 0.75) / 1024)} KB`, demo() ? 'Demo: making something up…' : app.cfg.engine === 'local' ? W.thinkingLocal : W.thinkingCloud, ...m.scanLines];
  const progress = document.createElement('div');
  progress.className = 'progress';
  progress.innerHTML = '<i></i>';
  const soundStart = performance.now();
  (async () => {
    let i = 0;
    while (alive) {
      const line = document.createElement('div');
      line.textContent = lines[i % lines.length];
      log.append(line);
      while (log.children.length > (app.cfg.kiosk.showJson ? 4 : 8)) log.firstElementChild.remove();
      log.append(progress);
      sfx.processing(i, performance.now() - soundStart);
      await sleep(620);
      line.classList.add('ok');
      progress.firstElementChild.style.width = `${Math.min(92, 12 + i * 11)}%`;
      i++;
    }
  })();

  const started = performance.now();
  let res;
  try {
    const ctl = new AbortController();
    const to = setTimeout(() => ctl.abort(), (app.cfg.aiTimeoutSeconds || 90) * 1000);
    res = await apiStream('/api/analyse', {
      signal: ctl.signal,
      onTrace: (t) => {
        app.wire.push(t);
        S.renderWire($('#wire'), app.wire);
      },
      body: { modeId: m.id, image: demo() ? undefined : photo, // a demo never looks, so the photo stays here
        context: { localTime: new Date().toTimeString().slice(0, 5), dwellSeconds, peopleNearby } },
    });
    clearTimeout(to);
    // Let the show play even when the model is quick
    await sleep(Math.max(app.wire.length ? 700 : 0, 2800 - (performance.now() - started)));
  } catch (err) {
    alive = false;
    stopDots();
    return showError(err.name === 'AbortError' ? 'The AI took too long. Shall we try that again?' : err.message);
  }
  alive = false;
  stopDots();
  progress.firstElementChild.style.width = '100%';
  const big = document.createElement('div');
  big.className = 'big';
  big.textContent = W.ready;
  log.append(big);
  sfx.lock();
  await sleep(800);
  try {
    showResult({ ...res, photo, mode: m });
  } catch (err) {
    console.error(err);
    showError('The receipt jammed. Shall we try that again?');
  }
}

function showResult({ result, order, insights, meta, photo, mode: m }) {
  setState('result');
  eye.setMood('happy');
  app.last = { result, insights, mode: m };
  S.fillMug($('#mug-result'), photo, order.no, W);
  S.renderGauges($('#gauges'), result.metrics, result.overall);
  S.renderFacts($('#facts'), result.facts, demo() ? 'What it made up' : W.saw);
  S.renderAnswer($('#answer'), app.wire);
  const receipt = $('#receipt');
  S.renderReceipt(receipt, { result, order, brand: app.cfg.brand, mode: m, words: W, logo: theme.receiptLogo });
  logEvent(`VERDICT #${pad(order.no, 4)}: ${result.pick.name.toUpperCase()}${meta.demo ? ' (DEMO)' : ''}`);

  receipt.classList.remove('printing');
  void receipt.offsetWidth;
  receipt.classList.add('printing');
  sfx.print();
  receipt.querySelectorAll('.ln').forEach((el, i) => setTimeout(() => el.classList.add('in'), 120 + i * 95));
  setTimeout(() => {
    receipt.querySelector('.r-stamp')?.classList.add('in');
    sfx.stamp();
  }, 1500);
  document.querySelectorAll('.gauge').forEach((g, i) =>
    setTimeout(() => {
      g.classList.add('in');
      const bar = g.querySelector('.gauge-bar i');
      bar.style.width = `${bar.dataset.w}%`;
      countUp(g.querySelector('b'), +g.querySelector('b').dataset.to);
    }, 900 + i * 260),
  );
  document.querySelectorAll('.result-actions').forEach((el) => el.classList.remove('in'));
  setTimeout(() => {
    document.querySelectorAll('.result-actions').forEach((el) => el.classList.add('in'));
    sfx.ding();
  }, 2600);
  $('#reveal-btn').hidden = !app.cfg.kiosk.showReveal;
  $('#json-btn').hidden = !app.wire?.length;
  startResultTimer(app.cfg.kiosk.resultSeconds);
}

function countUp(el, to) {
  const t0 = performance.now();
  const step = (t) => {
    const p = Math.min(1, (t - t0) / 1100);
    el.textContent = Math.round(to * (1 - Math.pow(1 - p, 3)));
    if (p < 1) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}

function startResultTimer(seconds) {
  clearTimeout(app.resultTimer);
  const bar = $('#result-timer');
  bar.style.transition = 'none';
  bar.style.transform = 'scaleX(1)';
  // Usually the result stays until someone presses "Next customer" or the big button
  bar.parentElement.hidden = app.cfg.kiosk.holdResult;
  if (app.cfg.kiosk.holdResult) return;
  void bar.offsetWidth;
  bar.style.transition = `transform ${seconds}s linear`;
  bar.style.transform = 'scaleX(0)';
  app.resultTimer = setTimeout(done, seconds * 1000);
}

function done() {
  clearTimeout(app.resultTimer);
  for (const d of document.querySelectorAll('dialog[open]')) d.close();
  // Forget the photo on this screen too
  document.querySelectorAll('.shot').forEach((img) => img.removeAttribute('src'));
  app.last = null;
  app.wire = [];
  eye.setMood('idle');
  unlock();
}

function showError(message) {
  setState('error');
  sfx.error();
  $('#error-json-btn').hidden = !app.wire?.length;
  $('#error-text').textContent = message || 'Something went wrong.';
  clearTimeout(app.resultTimer);
  app.resultTimer = setTimeout(done, 9000);
}

// ---------------------------------------------------------------- input

function press() {
  unlockAudio();
  app.lastInput = performance.now();
  const btn = $('#bigbutton');
  btn.classList.add('pressed');
  setTimeout(() => btn.classList.remove('pressed'), 150);
  switch (app.state) {
    case 'locked':
      return capture();
    case 'attract':
      // Impatient? If we can see a face, skip the wait.
      if (app.candidate) {
        lock(performance.now());
        return capture();
      }
      return toast(W.cantSee);
    case 'result':
      return done();
    case 'error':
      return done();
  }
}

function cycleMode(dir) {
  const modes = app.cfg.modes;
  if (modes.length < 2) return;
  const i = modes.findIndex((m) => m.id === app.modeId);
  app.modeId = modes[(i + dir + modes.length) % modes.length].id;
  sfx.blip();
  renderLockPanel();
}

addEventListener('keydown', (e) => {
  unlockAudio();
  if (e.repeat) return;
  const k = e.key.toLowerCase();
  if (e.ctrlKey && e.shiftKey && k === 'a') return void (location.href = '/admin');
  if ([' ', 'enter', 'b'].includes(k)) {
    e.preventDefault();
    if (document.querySelector('dialog[open]')) return;
    return press();
  }
  if (k === 'arrowleft' && app.state === 'locked') return cycleMode(-1);
  if (k === 'arrowright' && app.state === 'locked') return cycleMode(1);
  if (k === 'escape' && !document.querySelector('dialog[open]') && ['result', 'error', 'locked'].includes(app.state)) return done();
  if (k === 'f') return toggleFullscreen();
  if (k === 'c') return cycleCamera().catch((err) => toast(err.message));
  if (k === 'z') {
    app.showZones = !app.showZones;
    return toast(app.showZones ? 'SHOWING EXCLUSION ZONES' : 'ZONES HIDDEN');
  }
});

$('#bigbutton').addEventListener('click', (e) => {
  if (e.detail === 0) return; // keyboard "click" already handled by keydown
  press();
});
$('#modes').addEventListener('click', (e) => {
  const chip = e.target.closest('[data-mode]');
  if (!chip) return;
  app.modeId = chip.dataset.mode;
  sfx.blip();
  renderLockPanel();
});
$('#done-btn').addEventListener('click', done);
$('#error-btn').addEventListener('click', done);
$('#info-btn').addEventListener('click', () => $('#learn').showModal());
$('#reveal-btn').addEventListener('click', () => {
  if (!app.last) return;
  clearTimeout(app.resultTimer);
  $('#result-timer').style.transition = 'none';
  S.renderReveal({ ...app.last, content: app.cfg.content, demo: demo() });
  $('#reveal').showModal();
});
$('#reveal').addEventListener('close', () => {
  if (app.state === 'result') startResultTimer(20);
});
const showJson = () => {
  clearTimeout(app.resultTimer);
  $('#result-timer').style.transition = 'none';
  S.renderWire($('#json-body'), app.wire);
  $('#json').showModal();
};
$('#json-btn').addEventListener('click', showJson);
$('#error-json-btn').addEventListener('click', showJson);
$('#json').addEventListener('close', () => {
  if (app.state === 'result') startResultTimer(20);
  else if (app.state === 'error') app.resultTimer = setTimeout(done, 9000);
});
for (const dlg of document.querySelectorAll('dialog')) {
  dlg.addEventListener('click', (e) => {
    if (e.target === dlg || e.target.closest('[data-close]')) dlg.close();
  });
}

// Five quick taps on the brand opens the admin panel (no keyboard needed)
let taps = [];
$('#brand').addEventListener('click', () => {
  const now = Date.now();
  taps = [...taps.filter((t) => now - t < 2500), now];
  if (taps.length >= 5) location.href = '/admin';
});

// ---------------------------------------------------------------- kiosk hardening

function toggleFullscreen() {
  if (document.fullscreenElement) document.exitFullscreen();
  else document.documentElement.requestFullscreen?.().catch(() => {});
}
addEventListener('dblclick', toggleFullscreen);
addEventListener('contextmenu', (e) => e.preventDefault());
addEventListener('pointerdown', () => {
  unlockAudio();
  app.lastInput = performance.now();
});

let cursorTimer;
addEventListener('pointermove', () => {
  body.classList.remove('cursor-hidden');
  clearTimeout(cursorTimer);
  if (app.cfg?.kiosk.hideCursor) cursorTimer = setTimeout(() => body.classList.add('cursor-hidden'), 2500);
});

async function keepAwake() {
  try {
    await navigator.wakeLock?.request('screen');
  } catch {
    /* not supported / not allowed */
  }
}
document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && keepAwake());

setInterval(() => {
  const d = new Date();
  $('#t-clock').textContent = `${pad(d.getHours(), 2)}:${pad(d.getMinutes(), 2)}:${pad(d.getSeconds(), 2)}`;
  const seen = app.serverPeople + pending.people;
  $('#t-people').textContent = theme.cafe ? seen : pad(seen, 4);
  $('#t-inview').textContent = pad(people.visible.length, 2);
  if (DEBUG) $('#t-clock').textContent += ` · ${fps.toFixed(0)}FPS`;
}, 500);

// ---------------------------------------------------------------- boot

async function boot() {
  try {
    await loadConfig();
  } catch {
    $('#boot-text').textContent = 'Cannot reach the MUGSHOT server. Retrying…';
    await sleep(3000);
    return boot();
  }
  if (!navigator.mediaDevices?.getUserMedia) {
    $('#boot-title').textContent = 'NO CAMERA ACCESS';
    $('#boot-text').textContent = 'This page needs to be opened on http://localhost or over HTTPS to use the webcam.';
    return;
  }
  try {
    $('#boot-text').textContent = 'Asking for the camera…';
    await startCamera();
  } catch (err) {
    $('#boot-title').textContent = 'I NEED MY EYES';
    $('#boot-text').textContent =
      err.name === 'NotAllowedError' ? 'Allow camera access in the browser, then press Start.' : 'No webcam found. Plug in the USB camera, then press Start.';
    $('#boot-btn').hidden = false;
    $('#boot-btn').onclick = () => location.reload();
    return;
  }
  $('#boot-text').textContent = 'Loading the face detector…';
  try {
    vision = await createVision();
  } catch (err) {
    console.error(err);
    $('#boot-title').textContent = 'DETECTOR FAILED';
    $('#boot-text').textContent = 'The face detector could not start in this browser. Use a recent Chrome or Edge.';
    return;
  }
  setState('attract');
  playWordmark($('#title'));
  setInterval(() => app.state === 'attract' && !app.candidate && playWordmark($('#title')), 30000); // something moving while nobody is there
  keepAwake();
  logEvent('SYSTEM ONLINE');
  requestAnimationFrame(frame);
  poll();
  setInterval(poll, 4000);
}

boot();
