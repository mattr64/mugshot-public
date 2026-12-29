// Tiny synthesised sound effects — no audio files to ship or license.
// Settings come from Control room → Kiosk → Sound.
let ctx;
let master;
let settings = { sound: true, volume: 0.8, processingSound: 'typing-brief', soundTracking: true, soundCapture: true, soundReceipt: true };

export const setSound = (s) => {
  settings = typeof s === 'object' ? { ...settings, ...s } : { ...settings, sound: !!s };
  if (master) master.gain.value = Math.max(0, Math.min(1, +settings.volume || 0));
};

export function unlockAudio() {
  try {
    if (!ctx) {
      ctx = new AudioContext();
      master = ctx.createGain();
      master.connect(ctx.destination);
      setSound({});
    }
    if (ctx.state === 'suspended') ctx.resume();
  } catch {
    /* no audio available */
  }
}

const ready = () => settings.sound && ctx && ctx.state === 'running';

function tone({ f = 440, to, dur = 0.1, type = 'square', vol = 0.06, delay = 0 }) {
  if (!ready()) return;
  const t = ctx.currentTime + delay;
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  o.type = type;
  o.frequency.setValueAtTime(f, t);
  if (to) o.frequency.exponentialRampToValueAtTime(to, t + dur);
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(master);
  o.start(t);
  o.stop(t + dur + 0.02);
}

function noise({ dur = 0.15, vol = 0.2, delay = 0, hp = 1200 }) {
  if (!ready()) return;
  const t = ctx.currentTime + delay;
  const buf = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * dur), ctx.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length) ** 2;
  const src = ctx.createBufferSource();
  const f = ctx.createBiquadFilter();
  const g = ctx.createGain();
  f.type = 'highpass';
  f.frequency.value = hp;
  g.gain.value = vol;
  src.buffer = buf;
  src.connect(f).connect(g).connect(master);
  src.start(t);
}

// Each sound belongs to a group that can be switched off on its own.
const group = (key, fn) => (...a) => settings[key] !== false && fn(...a);
const typing = () => {
  for (let k = 0; k < 6; k++) tone({ f: 1800 + Math.random() * 600, dur: 0.015, vol: 0.02, delay: k * 0.04 });
};

// Sounds while the AI thinks. Called once per log line (about every 0.6 s);
// `tick` counts lines, `elapsed` is ms since the photo.
const PROCESSING = {
  typing: () => typing(),
  'typing-brief': (tick, elapsed) => elapsed < 3500 && typing(),
  sonar: (tick) => {
    if (tick % 4) return;
    tone({ f: 1046, to: 990, dur: 0.9, type: 'sine', vol: 0.05 });
    tone({ f: 1046, to: 990, dur: 0.6, type: 'sine', vol: 0.015, delay: 0.35 });
  },
  tick: (tick) => tone({ f: tick % 2 ? 2400 : 2000, dur: 0.008, type: 'square', vol: 0.012 }),
  hum: (tick) => {
    if (tick % 3) return;
    tone({ f: 82, to: 98, dur: 1.6, type: 'triangle', vol: 0.07 });
    tone({ f: 164, to: 196, dur: 1.2, type: 'sine', vol: 0.02, delay: 0.1 });
  },
  off: () => {},
};

export const PROCESSING_SOUNDS = Object.keys(PROCESSING);

export const sfx = {
  blip: group('soundTracking', () => tone({ f: 1320, dur: 0.05, vol: 0.025 })),
  acquire: group('soundTracking', (p) => tone({ f: 300 + p * 600, dur: 0.05, type: 'triangle', vol: 0.03 })),
  lock: group('soundTracking', () => {
    tone({ f: 660, dur: 0.08, vol: 0.05 });
    tone({ f: 990, dur: 0.14, vol: 0.05, delay: 0.08 });
  }),
  shutter: group('soundCapture', () => {
    noise({ dur: 0.08, vol: 0.35, hp: 2500 });
    noise({ dur: 0.12, vol: 0.25, hp: 900, delay: 0.07 });
  }),
  processing: (tick, elapsed) => (PROCESSING[settings.processingSound] || PROCESSING['typing-brief'])(tick, elapsed),
  print: group('soundReceipt', () => {
    for (let i = 0; i < 22; i++) noise({ dur: 0.04, vol: 0.05, hp: 3000, delay: i * 0.1 });
  }),
  stamp: group('soundReceipt', () => {
    tone({ f: 120, to: 50, dur: 0.2, type: 'sine', vol: 0.3 });
    noise({ dur: 0.06, vol: 0.2, hp: 400 });
  }),
  ding: group('soundReceipt', () => {
    tone({ f: 1568, dur: 0.6, type: 'sine', vol: 0.06 });
    tone({ f: 2093, dur: 0.8, type: 'sine', vol: 0.04, delay: 0.09 });
  }),
  error: () => tone({ f: 200, to: 90, dur: 0.35, type: 'sawtooth', vol: 0.06 }),
};
