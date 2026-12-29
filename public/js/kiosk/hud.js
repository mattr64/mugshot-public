// Canvas HUD: motion shimmer, people tracking, face acquisition and lock-on.
import { pad } from '../shared/api.js';

const MW = 64;
const MH = 36;

export class Hud {
  constructor(canvas, video) {
    this.canvas = canvas;
    this.video = video;
    this.ctx = canvas.getContext('2d');
    this.motionCanvas = new OffscreenCanvas(MW, MH);
    this.mctx = this.motionCanvas.getContext('2d', { willReadFrequently: true });
    this.mctx.imageSmoothingQuality = 'high';
    this.prev = null;
    this.heat = new Float32Array(MW * MH);
    this.activity = 0;
    this.colors = {};
    this.framed = false; // the camera sits in its own card, so marks can use all of it
    this.cafe = false; // café themes draw a friendlier overlay
    this.words = {};
    this.resize();
    new ResizeObserver(() => this.resize()).observe(canvas);
  }

  setColors() {
    const s = getComputedStyle(document.documentElement);
    this.font = s.getPropertyValue('--mono').trim() || 'monospace';
    for (const k of ['accent', 'hot', 'paper', 'ink']) this.colors[k] = s.getPropertyValue(`--${k}`).trim();
  }

  resize() {
    const dpr = Math.min(devicePixelRatio || 1, 1.5);
    this.dpr = dpr;
    this.W = this.canvas.clientWidth || innerWidth;
    this.H = this.canvas.clientHeight || innerHeight;
    this.canvas.width = Math.round(this.W * dpr);
    this.canvas.height = Math.round(this.H * dpr);
    this.setColors();
  }

  // object-fit: cover mapping from normalised frame coords to screen pixels
  get map() {
    const vw = this.video.videoWidth || 16;
    const vh = this.video.videoHeight || 9;
    const s = Math.max(this.W / vw, this.H / vh);
    const w = vw * s;
    const h = vh * s;
    return { ox: (this.W - w) / 2, oy: (this.H - h) * (vh > vw ? 0.3 : 0.5), w, h }; // matches framing() in main.js
  }

  toScreen(b) {
    const m = this.map;
    return { x: m.ox + b.x * m.w, y: m.oy + b.y * m.h, w: b.w * m.w, h: b.h * m.h };
  }

  updateMotion(mirror) {
    const { mctx } = this;
    mctx.save();
    if (mirror) {
      mctx.translate(MW, 0);
      mctx.scale(-1, 1);
    }
    mctx.drawImage(this.video, 0, 0, MW, MH);
    mctx.restore();
    const px = mctx.getImageData(0, 0, MW, MH).data;
    const n = MW * MH;
    const lum = new Uint8Array(n);
    const diff = new Float32Array(n);
    let mean = 0;
    for (let i = 0; i < n; i++) {
      lum[i] = (px[i * 4] * 3 + px[i * 4 + 1] * 6 + px[i * 4 + 2]) / 10;
      diff[i] = this.prev ? Math.abs(lum[i] - this.prev[i]) : 0;
      mean += diff[i] / n;
    }
    // Only movement that stands out from the frame-wide noise floor counts
    const floor = mean * 2 + 14;
    let total = 0;
    for (let i = 0; i < n; i++) {
      const v = diff[i] > floor ? Math.min(1, (diff[i] - floor) / 45) : 0;
      this.heat[i] = Math.max(this.heat[i] * 0.86, v);
      total += v;
    }
    this.prev = lum;
    this.activity = this.activity * 0.9 + (total / lum.length) * 0.1;
  }

  draw({ people, faces, candidate, locked, zones, showZones, motion, now, subjectNo }) {
    const { ctx, colors: C } = this;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.clearRect(0, 0, this.W, this.H);

    if (this.cafe) return this.drawCafe({ people, faces, candidate, locked, zones, showZones, now });

    if (motion) this.drawMotion(C);
    this.drawFrame(C, now);
    if (showZones) for (const z of zones) this.drawZone(this.toScreen(z), C);

    const near = (b) => candidate && Math.hypot(b.x + b.w / 2 - candidate.box.x - candidate.box.w / 2, b.y + b.h / 2 - candidate.box.y - candidate.box.h / 2) < candidate.box.h;
    for (const p of people) if (!(this.framed && near(p.box))) this.drawPerson(p, C, now); // one label per person
    for (const f of faces) {
      if (candidate && Math.abs(f.x - candidate.box.x) < 0.04 && Math.abs(f.y - candidate.box.y) < 0.04) continue;
      this.drawFace(this.toScreen(f), f.score, C);
    }
    if (candidate) this.drawCandidate(candidate, locked, C, now, subjectNo);
  }

  // Café overlay: a coffee-cup ring that fills as you hold still, with steam.
  drawCafe({ people, faces, candidate, locked, zones, showZones, now }) {
    const { ctx, colors: C } = this;
    if (showZones) for (const z of zones) this.drawZone(this.toScreen(z), C);
    ctx.lineCap = 'round';

    for (const p of people) {
      const r = this.toScreen(p.box);
      if (!candidate) this.pill('Hello!', r.x + r.w / 2, Math.max(40, r.y + 6), '#fff', '#2a1d17', 16);
    }
    for (const f of faces) {
      if (candidate && Math.abs(f.x - candidate.box.x) < 0.04 && Math.abs(f.y - candidate.box.y) < 0.04) continue;
      const r = this.toScreen(f);
      ctx.strokeStyle = '#fff';
      ctx.globalAlpha = 0.8;
      ctx.lineWidth = 3;
      ctx.setLineDash([1, 12]);
      ctx.beginPath();
      ctx.arc(r.x + r.w / 2, r.y + r.h / 2, Math.max(r.w, r.h) * 0.75, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.globalAlpha = 1;
    }

    if (candidate) {
      const r = this.toScreen(candidate.box);
      const p = locked ? 1 : candidate.progress || 0;
      const x = r.x + r.w / 2;
      const y = r.y + r.h / 2;
      const R = Math.max(r.w, r.h) * 0.86 * (locked ? 1 + Math.sin(now / 400) * 0.01 : 1);
      const ring = (color, width, a, from, to) => {
        ctx.strokeStyle = color;
        ctx.lineWidth = width;
        ctx.globalAlpha = a;
        ctx.beginPath();
        ctx.arc(x, y, R, from, to);
        ctx.stroke();
      };
      const w = Math.max(10, R * 0.09);
      ring('#fff', w, 0.45, 0, Math.PI * 2);
      ring('#fff', w + 6, p ? 0.95 : 0, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * p);
      ring('#6b3a1e', w - 2, p ? 1 : 0, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * p);

      // steam
      ctx.strokeStyle = '#fff';
      ctx.lineWidth = w * 0.55;
      ctx.globalAlpha = 0.75 * p;
      const top = y - R - w * 1.6;
      for (let i = -1; i <= 1; i++) {
        ctx.beginPath();
        for (let t = 0; t <= 1; t += 0.1) {
          const sx = x + i * R * 0.3 + Math.sin(t * 6 + now / 450 + i) * R * 0.06;
          const sy = top - t * R * (i ? 0.26 : 0.36);
          t ? ctx.lineTo(sx, sy) : ctx.moveTo(sx, sy);
        }
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
      if (!locked) this.pill(`${this.words.hudHold} · ${Math.round(p * 100)}%`, x, y + R + w + 34, '#fff', '#2a1d17', 18);
    }
    ctx.lineCap = 'butt';
  }

  // Rounded label centred on x, sitting on y
  pill(text, x, y, bg, fg, size) {
    const { ctx } = this;
    ctx.font = `700 ${size}px ${this.font}`;
    const w = ctx.measureText(text).width + size * 1.6;
    const h = size * 1.9;
    ctx.fillStyle = bg;
    ctx.beginPath();
    ctx.roundRect(x - w / 2, y - h, w, h, h / 2);
    ctx.fill();
    ctx.fillStyle = fg;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, x, y - h / 2 + 1);
    ctx.textAlign = 'start';
    ctx.textBaseline = 'alphabetic';
  }

  drawMotion(C) {
    const m = this.map;
    const cw = m.w / MW;
    const ch = m.h / MH;
    const { ctx } = this;
    ctx.fillStyle = C.accent;
    for (let y = 0; y < MH; y++) {
      for (let x = 0; x < MW; x++) {
        const h = this.heat[y * MW + x];
        if (h < 0.12) continue;
        ctx.globalAlpha = h * 0.32;
        const s = Math.max(2, cw * 0.28 * (0.5 + h));
        ctx.fillRect(m.ox + x * cw + (cw - s) / 2, m.oy + y * ch + (ch - s) / 2, s, s);
      }
    }
    ctx.globalAlpha = 1;
  }

  drawFrame(C, now) {
    const { ctx, W, H } = this;
    const inset = 22;
    const L = 34;
    ctx.strokeStyle = C.paper;
    ctx.globalAlpha = 0.5;
    ctx.lineWidth = 2;
    if (this.framed) corners(ctx, inset, inset, W - inset * 2, H - inset * 2, L);
    else corners(ctx, inset, inset + 70, W - inset * 2, H - inset * 2 - 70 - 56, L);
    // slow sweep line
    const y = ((now / 6000) % 1) * H;
    const g = ctx.createLinearGradient(0, y - 60, 0, y);
    g.addColorStop(0, 'transparent');
    g.addColorStop(1, C.accent);
    ctx.globalAlpha = 0.07;
    ctx.fillStyle = g;
    ctx.fillRect(0, y - 60, W, 60);
    ctx.globalAlpha = 1;
  }

  drawZone(r, C) {
    const { ctx } = this;
    ctx.save();
    ctx.beginPath();
    ctx.rect(r.x, r.y, r.w, r.h);
    ctx.clip();
    ctx.strokeStyle = C.hot;
    ctx.globalAlpha = 0.35;
    ctx.lineWidth = 2;
    for (let i = -r.h; i < r.w; i += 18) {
      ctx.beginPath();
      ctx.moveTo(r.x + i, r.y + r.h);
      ctx.lineTo(r.x + i + r.h, r.y);
      ctx.stroke();
    }
    ctx.restore();
    ctx.strokeStyle = C.hot;
    ctx.lineWidth = 2;
    ctx.strokeRect(r.x, r.y, r.w, r.h);
    tag(ctx, 'EXCLUDED', r.x, r.y - 4, C.hot, C.ink);
  }

  drawPerson(t, C, now) {
    const r = this.toScreen(t.box);
    const { ctx } = this;
    const age = (now - t.born) / 1000;
    ctx.strokeStyle = C.paper;
    ctx.globalAlpha = 0.75;
    ctx.lineWidth = 1.5;
    corners(ctx, r.x, r.y, r.w, r.h, Math.min(26, r.w * 0.2));
    ctx.globalAlpha = 1;
    tag(ctx, `#${pad(t.id, 3)}  ${age.toFixed(1)}s`, r.x, r.y - 4, C.paper, C.ink);
    ctx.font = '10px Mono, monospace';
    ctx.fillStyle = C.paper;
    ctx.globalAlpha = 0.8;
    const mx = Math.round((t.box.x + t.box.w / 2) * 1920);
    const my = Math.round((t.box.y + t.box.h / 2) * 1080);
    ctx.fillText(`X${pad(mx, 4)} Y${pad(my, 4)} V${t.speed.toFixed(2)}`, r.x + 2, r.y + r.h + 14);
    ctx.globalAlpha = 1;
  }

  drawFace(r, score, C) {
    const { ctx } = this;
    ctx.strokeStyle = C.paper;
    ctx.lineWidth = 1.5;
    ctx.globalAlpha = 0.85;
    ctx.beginPath();
    ctx.arc(r.x + r.w / 2, r.y + r.h / 2, Math.max(r.w, r.h) * 0.62, 0, Math.PI * 2);
    ctx.setLineDash([4, 6]);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.globalAlpha = 1;
    tag(ctx, `FACE ${score.toFixed(2)}`, r.x, r.y - 10, C.paper, C.ink, 10);
  }

  drawCandidate(c, locked, C, now, subjectNo) {
    const r = this.toScreen(c.box);
    const { ctx, W, H } = this;
    const p = locked ? 1 : c.progress || 0;
    const cxp = r.x + r.w / 2;
    const cyp = r.y + r.h / 2;
    const size = Math.max(r.w, r.h) * (1.6 - 0.45 * easeOut(p)) * (locked ? 1 + Math.sin(now / 160) * 0.015 : 1);
    const x = cxp - size / 2;
    const y = cyp - size / 2;

    if (locked) {
      ctx.strokeStyle = C.accent;
      ctx.globalAlpha = 0.55;
      ctx.lineWidth = 1;
      ctx.setLineDash([6, 8]);
      ctx.beginPath();
      ctx.moveTo(0, cyp); ctx.lineTo(x, cyp);
      ctx.moveTo(x + size, cyp); ctx.lineTo(W, cyp);
      ctx.moveTo(cxp, 0); ctx.lineTo(cxp, y);
      ctx.moveTo(cxp, y + size); ctx.lineTo(cxp, H);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.globalAlpha = 1;
    }

    ctx.strokeStyle = C.accent;
    ctx.lineWidth = locked ? 5 : 3;
    corners(ctx, x, y, size, size, size * 0.18);

    // progress ring
    ctx.lineWidth = 6;
    ctx.globalAlpha = 0.25;
    ctx.beginPath();
    ctx.arc(cxp, cyp, size * 0.62, 0, Math.PI * 2);
    ctx.stroke();
    ctx.globalAlpha = 1;
    ctx.beginPath();
    ctx.arc(cxp, cyp, size * 0.62, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * p);
    ctx.stroke();

    // rotating tick marks
    ctx.save();
    ctx.translate(cxp, cyp);
    ctx.rotate(now / (locked ? 900 : 2400));
    ctx.lineWidth = 2;
    for (let i = 0; i < 24; i++) {
      ctx.rotate(Math.PI / 12);
      ctx.globalAlpha = i % 6 === 0 ? 1 : 0.4;
      ctx.beginPath();
      ctx.moveTo(size * 0.7, 0);
      ctx.lineTo(size * (i % 6 === 0 ? 0.78 : 0.74), 0);
      ctx.stroke();
    }
    ctx.restore();
    ctx.globalAlpha = 1;

    const label = locked ? `${this.words.hudSubject} ${pad(subjectNo, 4)} · ${this.words.hudLocked}` : `${this.words.hudHold} ${Math.round(p * 100)}%`;
    tag(ctx, label, x, y - 8, C.accent, C.ink, Math.round(14 * Math.max(1, H / 1000))); // readable on a 4K screen
  }
}

function corners(ctx, x, y, w, h, l) {
  ctx.beginPath();
  ctx.moveTo(x, y + l); ctx.lineTo(x, y); ctx.lineTo(x + l, y);
  ctx.moveTo(x + w - l, y); ctx.lineTo(x + w, y); ctx.lineTo(x + w, y + l);
  ctx.moveTo(x + w, y + h - l); ctx.lineTo(x + w, y + h); ctx.lineTo(x + w - l, y + h);
  ctx.moveTo(x + l, y + h); ctx.lineTo(x, y + h); ctx.lineTo(x, y + h - l);
  ctx.stroke();
}

function tag(ctx, text, x, y, bg, fg, size = 11) {
  ctx.font = `700 ${size}px Mono, monospace`;
  const w = ctx.measureText(text).width + 12;
  const h = size + 8;
  ctx.fillStyle = bg;
  ctx.fillRect(x, y - h, w, h);
  ctx.fillStyle = fg;
  ctx.fillText(text, x + 6, y - 5);
}

const easeOut = (t) => 1 - Math.pow(1 - t, 3);
