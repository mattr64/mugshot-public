// The mascot: a coffee cup seen from above whose crema is an eyeball.
// It follows whoever the HUD is watching, blinks, squints and spins.
export class Eye {
  constructor(host) {
    host.innerHTML = `
<svg viewBox="-110 -110 220 220" aria-hidden="true">
  <defs>
    <radialGradient id="crema" cx="40%" cy="38%" r="70%">
      <stop offset="0" stop-color="#f3c58c"/><stop offset=".55" stop-color="#c98b4b"/><stop offset="1" stop-color="#7a4321"/>
    </radialGradient>
    <clipPath id="cup-clip"><circle r="60"/></clipPath>
  </defs>
  <rect x="62" y="-16" width="44" height="32" rx="16" fill="var(--cup, var(--paper))" stroke="var(--cup-line, var(--ink))" stroke-width="7"/>
  <circle r="100" fill="var(--cup, var(--paper))" stroke="var(--cup-line, var(--ink))" stroke-width="7"/>
  <circle r="84" fill="none" stroke="var(--cup-line, var(--ink))" stroke-width="2" stroke-dasharray="3 7" opacity=".5"/>
  <circle r="72" fill="var(--cup, var(--paper))" stroke="var(--cup-line, var(--ink))" stroke-width="7"/>
  <g clip-path="url(#cup-clip)">
    <circle r="60" fill="#2a140a"/>
    <g class="iris">
      <circle r="33" fill="url(#crema)"/>
      <circle r="33" fill="none" stroke="#5a2e14" stroke-width="3" stroke-dasharray="2 5" opacity=".6"/>
      <circle class="pupil" r="14" fill="var(--cup-line, var(--ink))"/>
      <circle cx="-9" cy="-10" r="6" fill="#fff" opacity=".9"/>
    </g>
    <rect class="lid-top" x="-70" y="-190" width="140" height="130" fill="var(--cup, var(--paper))"/>
    <rect class="lid-bottom" x="-70" y="60" width="140" height="130" fill="var(--cup, var(--paper))"/>
  </g>
  <circle r="60" fill="none" stroke="var(--cup-line, var(--ink))" stroke-width="5"/>
</svg>`;
    const q = (s) => host.querySelector(s);
    this.iris = q('.iris');
    this.pupil = q('.pupil');
    this.lidTop = q('.lid-top');
    this.lidBottom = q('.lid-bottom');
    this.pos = { x: 0, y: 0 };
    this.target = { x: 0, y: 0 };
    this.mood = 'idle';
    this.blinkT = 0;
    this.nextBlink = performance.now() + 2500;
    this.wander = 0;
  }

  look(x, y) {
    this.target.x = Math.max(-1, Math.min(1, x));
    this.target.y = Math.max(-1, Math.min(1, y));
    this.lastLook = performance.now();
  }

  setMood(m) {
    this.mood = m;
  }

  blink() {
    this.blinkT = performance.now();
  }

  tick(now) {
    if (this.mood === 'spin') {
      const a = now / 180;
      this.target.x = Math.cos(a);
      this.target.y = Math.sin(a);
    } else if (!this.lastLook || now - this.lastLook > 1500) {
      if (now > this.wander) {
        this.target.x = Math.random() * 1.6 - 0.8;
        this.target.y = Math.random() * 1 - 0.5;
        this.wander = now + 900 + Math.random() * 1800;
      }
    }
    const k = this.mood === 'spin' ? 0.35 : 0.14;
    this.pos.x += (this.target.x - this.pos.x) * k;
    this.pos.y += (this.target.y - this.pos.y) * k;
    this.iris.setAttribute('transform', `translate(${this.pos.x * 24} ${this.pos.y * 22})`);
    this.pupil.setAttribute('r', this.mood === 'focus' ? 9 : this.mood === 'happy' ? 16 : 14);

    if (now > this.nextBlink) {
      this.blink();
      this.nextBlink = now + 2200 + Math.random() * 3800;
    }
    const b = (now - this.blinkT) / 160;
    const blink = b >= 0 && b < 2 ? 1 - Math.abs(1 - b) : 0;
    const topBase = this.mood === 'focus' ? 26 : this.mood === 'happy' ? 18 : 0;
    const bottomBase = this.mood === 'happy' ? 30 : this.mood === 'focus' ? 14 : 0;
    this.lidTop.setAttribute('y', -190 + topBase + blink * 120);
    this.lidBottom.setAttribute('y', 60 - bottomBase);
  }
}
