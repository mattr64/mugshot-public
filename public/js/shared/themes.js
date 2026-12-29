// Themes: palette + wording + how the camera overlay behaves.
// Layout, lettering and textures for each one live in /css/themes.css.

const ORIGINAL_WORDS = {
  live: 'LIVE · CAM 01',
  people: 'HUMANS TODAY',
  localAi: 'ON-DEVICE AI',
  stepUp: 'STEP UP · LOOK AT THE CAMERA',
  closer: 'COME CLOSER · LOOK AT ME',
  holdStill: 'HOLD STILL',
  acquired: 'Subject *acquired*.',
  comeBack: 'COME BACK! I WAS JUST GETTING TO KNOW YOU',
  cantSee: "I CAN'T SEE YOU! STEP CLOSER",
  captured: 'PHOTO CAPTURED',
  thinkingLocal: 'THINKING ON THIS MACHINE…',
  thinkingCloud: 'SENDING TO THE AI…',
  ready: 'VERDICT READY',
  caseNo: 'CASE #',
  prescribes: 'THE MACHINE PRESCRIBES',
  evidence: 'EVIDENCE',
  serveTo: 'SERVE TO',
  error: 'MY BRAIN IS BUFFERING',
  hudHold: 'ACQUIRING',
  hudSubject: 'SUBJECT',
  hudLocked: 'ACQUIRED',
  inView: 'IN VIEW',
  next: 'Next customer',
  saw: 'What the AI saw',
  reveal: 'What else did it see?',
};

// Friendlier, but still upfront that a camera and an AI are involved.
const CAFE_WORDS = {
  live: 'Camera on',
  people: 'Guests today',
  localAi: 'AI runs on this machine',
  stepUp: 'Step up and say hello',
  closer: 'Come a little closer',
  holdStill: 'Hold still',
  acquired: 'What can we *get you*?',
  smile: 'Say *cheese*!',
  comeBack: "Come back, we'd just put the kettle on",
  cantSee: "We can't quite see you. Step a bit closer",
  captured: 'Photo taken',
  thinkingLocal: 'Our AI barista is having a think…',
  thinkingCloud: 'Asking our AI barista…',
  ready: 'Order up!',
  caseNo: 'Order #',
  prescribes: 'Our AI barista suggests',
  evidence: 'What gave it away',
  serveTo: 'Serve to',
  error: 'We spilled something',
  hudHold: 'Hold still',
  inView: 'In view',
  next: 'Next customer',
  saw: 'What the AI saw',
  reveal: 'What else did it see?',
};

// The camera and AI details are on show here, so the wording stays plain.
const DASHBOARD_WORDS = {
  ...CAFE_WORDS,
  people: 'Visitors today',
  stepUp: 'Step up and look at the camera',
  acquired: 'Found you. Ready to *brew*?',
  smile: 'Hold *still*…',
  comeBack: 'Come back! We were just getting started',
  captured: 'Photo captured',
  thinkingLocal: 'Request sent to the AI on this machine…',
  thinkingCloud: 'Request sent to the AI…',
  ready: 'Verdict in',
  prescribes: 'We recommend',
  evidence: 'Diagnostics',
  hudHold: 'LOOKING',
  hudSubject: 'VISITOR',
  hudLocked: 'FOUND',
};

export const DEFAULT_THEME = 'original';

// Optional wording for the parts the owner writes themselves (Control room → Brand).
const CAFE_COPY = {
  headline: 'We know your *order*.',
  tagline: 'One photo, one quick look, and our AI barista picks the coffee you actually need.',
  ticker: [
    'Freshly ground opinions, served all day',
    'Step up to the camera and say hello',
    'Ask us how this works',
  ],
};

const DASHBOARD_COPY = {
  headline: 'You look like you need a *coffee*.',
  tagline: 'Look at the camera. Our AI barista scores how tired you are, then picks the right brew.',
  footer: 'Coffee is free either way. The robot is optional.',
  ticker: [
    'Tiredness is a known issue. We have a workaround',
    'No faces were harmed in the making of this flat white',
    'Watch the live data, then ask us how this works',
  ],
};

export const THEMES = {
  original: {
    name: 'Surveillance',
    blurb: 'The original. Tinted camera, acid yellow, targeting graphics.',
    colors: { accent: '#D7FF1F', hot: '#FF4D2E', ink: '#100C0A', paper: '#F2EADC', shadow: '#2B140A', light: '#F7B98A' },
    words: ORIGINAL_WORDS,
  },
  dashboard: {
    name: 'Dashboard',
    blurb: 'Analytics screen meets coffee shop. Live JSON and the full list of what the AI saw. Also fits portrait screens and phones.',
    colors: { accent: '#FFC53D', hot: '#FF7A59', ink: '#241528', paper: '#FFFFFF', shadow: '#241528', light: '#FFE6B0' },
    framed: true, // café layout, but with the technical camera overlay
    copy: DASHBOARD_COPY,
    words: DASHBOARD_WORDS,
  },
  caff: {
    name: 'The Caff',
    blurb: 'A proper greasy spoon. Red gingham and a laminated menu card.',
    colors: { accent: '#C4281C', hot: '#176B5B', ink: '#FFFBF0', paper: '#2B1B17', shadow: '#3A1A14', light: '#F6D9B8' },
    cafe: true,
    copy: CAFE_COPY,
    words: CAFE_WORDS,
  },
  chalkboard: {
    name: 'Chalkboard',
    blurb: "Today's specials on the blackboard, with the camera in a wooden frame.",
    colors: { accent: '#F7D774', hot: '#F2A093', ink: '#26332E', paper: '#F4F1E6', shadow: '#1B2420', light: '#E9DDC3' },
    cafe: true,
    copy: CAFE_COPY,
    words: { ...CAFE_WORDS, acquired: "Today's special is *you*." },
  },
  espresso: {
    name: 'Espresso Bar',
    blurb: 'An old Italian bar. Striped awning, bottle green and brass.',
    colors: { accent: '#E8B957', hot: '#F58A70', ink: '#0F3B32', paper: '#FBF3DF', shadow: '#0B2A24', light: '#F2D9A6' },
    cafe: true,
    copy: CAFE_COPY,
    words: { ...CAFE_WORDS, stepUp: 'Step up to the bar', acquired: 'Ciao! The *usual*?' },
  },
  roastery: {
    name: 'Roastery',
    blurb: 'A modern coffee-bag label. Pink and cobalt blocks, big plain type.',
    colors: { accent: '#B8200F', hot: '#0B6145', ink: '#F6C9D0', paper: '#1E2A78', shadow: '#1E2A78', light: '#F6C9D0' },
    cafe: true,
    copy: CAFE_COPY,
    words: { ...CAFE_WORDS, evidence: 'Tasting notes' },
  },
};

// The phrases the owner can change (Control room → Brand), in the order a visitor meets them
export const WORD_LABELS = {
  stepUp: 'Waiting for someone', closer: 'Someone is too far away', holdStill: 'Lining up their face', acquired: 'Face found, button showing',
  comeBack: 'They walked off', cantSee: 'Button pressed, no face', smile: 'Just before the photo', captured: 'Photo taken',
  thinkingCloud: 'Waiting for the AI', thinkingLocal: 'Waiting for the AI (on this machine)', ready: 'Answer arrived',
  prescribes: 'Receipt: above the drink', evidence: 'Receipt: list title', serveTo: 'Receipt: who it is for', caseNo: 'Before the order number',
  saw: 'Result: list of what it saw', reveal: 'Result: button for the full story', next: 'Result: button to finish', error: 'When something fails',
  live: 'Top bar: camera', people: 'Top bar: visitor count', inView: 'Top bar: people in view', localAi: 'Top bar: AI on this machine',
  hudHold: 'Camera label: lining up', hudSubject: 'Camera label: visitor', hudLocked: 'Camera label: found',
};
export function cleanWords(raw) {
  const out = {};
  for (const id of Object.keys(THEMES)) {
    const kept = Object.keys(WORD_LABELS).map((k) => [k, typeof raw?.[id]?.[k] === 'string' ? raw[id][k].trim().slice(0, 120) : '']).filter(([, v]) => v);
    if (kept.length) out[id] = Object.fromEntries(kept);
  }
  return out;
}
export const getTheme = (id) => THEMES[id] || THEMES[DEFAULT_THEME];
export const themeId = (id) => (THEMES[id] ? id : DEFAULT_THEME);
