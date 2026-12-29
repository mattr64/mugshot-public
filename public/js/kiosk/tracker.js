// Lightweight multi-object tracking + "who is the main character" attention.
// All boxes are {x,y,w,h} normalised to the displayed (mirrored) frame.

const cx = (b) => b.x + b.w / 2;
const cy = (b) => b.y + b.h / 2;
const lerp = (a, b, t) => a + (b - a) * t;

function iou(a, b) {
  const x1 = Math.max(a.x, b.x);
  const y1 = Math.max(a.y, b.y);
  const x2 = Math.min(a.x + a.w, b.x + b.w);
  const y2 = Math.min(a.y + a.h, b.y + b.h);
  const inter = Math.max(0, x2 - x1) * Math.max(0, y2 - y1);
  return inter / (a.w * a.h + b.w * b.h - inter || 1);
}

export const inZones = (b, zones) => zones.some((z) => cx(b) >= z.x && cx(b) <= z.x + z.w && cy(b) >= z.y && cy(b) <= z.y + z.h);

export class Tracker {
  constructor({ ttl = 700, confirmMs = 1000, onConfirm } = {}) {
    this.tracks = [];
    this.nextId = 1;
    this.ttl = ttl;
    this.confirmMs = confirmMs;
    this.onConfirm = onConfirm;
  }

  update(dets, now) {
    const unmatched = new Set(this.tracks);
    for (const d of dets) {
      let best = null;
      let bestScore = 0.15;
      for (const t of unmatched) {
        const score = iou(t.box, d) + (Math.hypot(cx(t.box) - cx(d), cy(t.box) - cy(d)) < Math.max(d.w, d.h) * 0.6 ? 0.2 : 0);
        if (score > bestScore) [best, bestScore] = [t, score];
      }
      if (best) {
        unmatched.delete(best);
        const prev = { x: cx(best.box), y: cy(best.box) };
        for (const k of ['x', 'y', 'w', 'h']) best.box[k] = lerp(best.box[k], d[k], 0.55);
        const dt = Math.max(1, now - best.seen);
        best.speed = lerp(best.speed, Math.hypot(cx(best.box) - prev.x, cy(best.box) - prev.y) / dt * 1000, 0.2);
        best.seen = now;
        best.score = d.score;
        if (!best.confirmed && now - best.born > this.confirmMs) {
          best.confirmed = true;
          this.onConfirm?.(best);
        }
      } else {
        this.tracks.push({ id: this.nextId++, box: { ...d }, born: now, seen: now, score: d.score, speed: 0, confirmed: false });
      }
    }
    this.tracks = this.tracks.filter((t) => now - t.seen < this.ttl);
    return this.tracks;
  }

  get visible() {
    return this.tracks.filter((t) => t.confirmed);
  }
}

// Picks the most prominent face and measures how long it has held still.
export class Attention {
  constructor() {
    this.candidate = null;
  }

  reset() {
    this.candidate = null;
  }

  update(faces, now, cfg) {
    const minH = cfg.minFaceSize;
    const eligible = faces.filter((f) => f.h >= minH && !inZones(f, cfg.zones));
    let best = null;
    let bestScore = 0;
    for (const f of eligible) {
      const centrality = 1.25 - Math.hypot(cx(f) - 0.5, cy(f) - 0.45);
      const score = f.w * f.h * centrality * (this.candidate && iou(f, this.candidate.box) > 0.3 ? 1.6 : 1); // stickiness
      if (score > bestScore) [best, bestScore] = [f, score];
    }

    const c = this.candidate;
    if (!best) {
      if (c && now - c.seen > 900) this.candidate = null;
      else if (c) {
        c.held = Math.max(0, c.held - 32);
        c.progress = Math.min(1, c.held / (cfg.fixateSeconds * 1000));
      }
      return this.candidate;
    }

    const dt = c ? Math.min(250, now - c.last) : 0;
    const jump = c ? Math.hypot(cx(best) - c.ax, cy(best) - c.ay) : Infinity;
    if (!c || jump > 0.22) {
      this.candidate = { box: { ...best }, ax: cx(best), ay: cy(best), held: 0, progress: 0, seen: now, last: now, born: now };
      return this.candidate;
    }
    for (const k of ['x', 'y', 'w', 'h']) c.box[k] = lerp(c.box[k], best[k], 0.5);
    // Small drift is fine; fidgeting drains the meter instead of hard-resetting it.
    if (jump < cfg.stability) c.held += dt;
    else c.held = Math.max(0, c.held - dt * 2.5);
    c.ax = lerp(c.ax, cx(best), 0.04);
    c.ay = lerp(c.ay, cy(best), 0.04);
    c.seen = now;
    c.last = now;
    c.progress = Math.min(1, c.held / (cfg.fixateSeconds * 1000));
    return c;
  }
}
