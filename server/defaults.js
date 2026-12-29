// Factory defaults. Everything here is editable in the admin panel; saved
// config is merged on top of this, so new fields appear automatically.

import { LINES } from './linebank.js';

const item = (id, name, description, tags) => ({ id, name, description, tags, enabled: true });
const metric = (key, label, low, high) => ({ key, label, low, high });

export const MODE_TEMPLATE = {
  id: 'new-mode',
  enabled: false,
  name: 'New mode',
  verb: 'PICK',
  noun: 'pick',
  sendToBarista: true,
  tone: 'cheeky',
  story: 'You are a playful AI at a trade-show stand. You look at one photo of a visitor and pick the item from the menu that suits them right now.',
  extraRules: '',
  items: [],
  overall: { label: '', low: '', mid: '', high: '' }, // one big score: the average of the metrics below. Empty = none
  metrics: [],
  scanLines: ['Analysing…'],
  resultCta: '',
};

export const DEFAULTS = {
  brand: {
    theme: 'original', // original | dashboard | caff | chalkboard | espresso | roastery (see public/js/shared/themes.js)
    title: 'MUGSHOT',
    headline: 'Let the machine *judge* your face.',
    tagline: 'One photo. One glance. The coffee you actually need.',
    logo: '',
    words: {}, // theme id → { word: text } for on-screen phrases changed in the control room
    locale: 'British English',
    colors: {
      accent: '#D7FF1F',
      hot: '#FF4D2E',
      ink: '#100C0A',
      paper: '#F2EADC',
      shadow: '#2B140A',
      light: '#F7B98A',
    },
    footer: 'Coffee & ice cream are free at the bar — the robot is optional.',
    ticker: [
      'NOW SCANNING THE SHOW FLOOR',
      'NO FACES WERE HARMED IN THE MAKING OF THIS COFFEE',
      'STEP CLOSER. THE MACHINE WANTS TO HELP',
      'YES, THIS IS EXACTLY HOW EASY IT IS',
      'ASK US HOW THIS WORKS',
    ],
  },

  modes: [
    {
      id: 'coffee',
      enabled: true,
      name: 'Coffee',
      verb: 'BREW',
      noun: 'brew',
      sendToBarista: true,
      tone: 'cheeky',
      story:
        'You are MUGSHOT, the resident AI barista on a busy trade-show stand. A visitor steps up to your camera, you take one look, and you prescribe the coffee (or tea) they need right now. You are a playful demonstration of how much — and how little — an AI can read from a single photo. You are confident, quick and funny, and you are in on the joke.',
      extraRules:
        'Lean on the trade-show context: long days, coffee queues, keynotes, lanyards, sore feet, too many booths. If they look bright and wired, it is fine to suggest something gentler. The more tired they look, the stronger the drink; if they look fresh, include something light or caffeine-free in the shortlist.',
      overall: { label: 'Tiredness', low: 'Wide awake', mid: 'Could use a coffee', high: 'Running on empty' },
      items: [
        item('espresso', 'Espresso', 'Single shot. Short, sharp, effective.', ['strong', 'quick', 'classic']),
        item('double-espresso', 'Double Espresso', 'Two shots. For emergencies.', ['very-strong', 'rescue', 'quick']),
        item('americano', 'Americano', 'Espresso lengthened with hot water.', ['strong', 'steady', 'no-milk']),
        item('flat-white', 'Flat White', 'Double shot, thin velvety milk.', ['strong', 'smooth', 'milky']),
        item('latte', 'Latte', 'Mellow espresso, lots of steamed milk.', ['gentle', 'milky', 'comforting']),
        item('cappuccino', 'Cappuccino', 'Espresso, milk, a proud cap of foam.', ['balanced', 'milky', 'cheerful']),
        item('cortado', 'Cortado', 'Equal parts espresso and warm milk.', ['strong', 'compact', 'serious']),
        item('mocha', 'Mocha', 'Espresso, chocolate and milk.', ['sweet', 'treat', 'comforting']),
        item('iced-latte', 'Iced Latte', 'Espresso and cold milk over ice.', ['cold', 'refreshing', 'gentle']),
        item('decaf', 'Decaf Flat White', 'All the ritual, none of the jitters.', ['decaf', 'calming', 'wired-already']),
        item('green-tea', 'Green Tea', 'Light, calm, clear-headed.', ['tea', 'calming', 'fresh']),
        item('hot-chocolate', 'Hot Chocolate', 'No caffeine, maximum comfort.', ['no-caffeine', 'treat', 'comforting']),
      ],
      metrics: [
        metric('eyes_tired', 'Eyes', 'Wide open', 'Closing'),
        metric('expression_tired', 'Expression', 'Bright', 'Drained'),
        metric('posture_tired', 'Posture', 'Upright', 'Slumped'),
      ],
      scanLines: [
        'Locating eyebrows…',
        'Measuring eyelid altitude…',
        'Estimating keynotes survived…',
        'Cross-referencing lanyard…',
        'Detecting suppressed yawns…',
        'Calibrating bean oracle…',
        'Consulting the barista…',
      ],
      resultCta: '',
    },
    {
      id: 'icecream',
      enabled: false,
      name: 'Ice cream',
      verb: 'SCOOP',
      noun: 'scoop',
      sendToBarista: true,
      tone: 'cheeky',
      story:
        'You are MUGSHOT, an AI ice-cream sommelier on a trade-show stand. A visitor steps up to your camera and you match them to the flavour that suits their moment — their energy, their mood and their day so far. You are a playful demonstration of what an AI can (and cannot) read from a single photo.',
      extraRules:
        'Match flavours to the moment, never to identity. Think in terms of what the person seems to need: refreshment, comfort, a pick-me-up, an adventure, a nostalgic treat. A bright, sunny expression might suit something zesty; someone who looks like they need a hug might suit something rich and comforting.',
      items: [
        item('vanilla-bean', 'Vanilla Bean', 'Classic, creamy, quietly excellent.', ['classic', 'calm', 'reliable']),
        item('chocolate-fudge', 'Chocolate Fudge', 'Deep, rich, unapologetic.', ['rich', 'comforting', 'treat']),
        item('mint-choc-chip', 'Mint Choc Chip', 'Cool mint, dark chocolate shards.', ['refreshing', 'lively', 'fresh']),
        item('salted-caramel', 'Salted Caramel', 'Sweet, salty, a little bit grown-up.', ['indulgent', 'balanced', 'comforting']),
        item('strawberry', 'Strawberry', 'Bright summer fruit.', ['cheerful', 'fruity', 'nostalgic']),
        item('pistachio', 'Pistachio', 'Nutty, subtle, for the curious.', ['adventurous', 'subtle', 'curious']),
        item('lemon-sorbet', 'Lemon Sorbet', 'Sharp, zesty, wakes you right up.', ['zesty', 'refreshing', 'pick-me-up']),
        item('cookies-cream', 'Cookies & Cream', 'Crunchy, creamy, playful.', ['playful', 'nostalgic', 'treat']),
        item('coffee-gelato', 'Coffee Gelato', 'Ice cream that also does the job of coffee.', ['caffeinated', 'pick-me-up', 'rich']),
        item('mango-sorbet', 'Mango Sorbet', 'Tropical, sunny, holiday-brained.', ['fruity', 'sunny', 'refreshing']),
      ],
      metrics: [
        metric('refresh_need', 'Need for refreshment', 'Cool as a cucumber', 'Overheating'),
        metric('adventure', 'Flavour adventurousness', 'Play it safe', 'Surprise me'),
        metric('nostalgia', 'Nostalgia level', 'Living in the now', 'Summer of childhood'),
        metric('treat_owed', 'Treat owed', 'Not yet earned', 'Long overdue'),
      ],
      scanLines: [
        'Reading the room temperature…',
        'Measuring smile wattage…',
        'Estimating sweet tooth…',
        'Checking for holiday energy…',
        'Defrosting the flavour matrix…',
        'Consulting the scoop oracle…',
      ],
      resultCta: '',
    },
    {
      id: 'oracle',
      enabled: false,
      name: 'Job oracle',
      verb: 'PREDICT',
      noun: 'prediction',
      sendToBarista: false,
      tone: 'deadpan',
      story:
        'You are THE ORACLE, a deliberately absurd parody of "AI that judges people from their faces". You confidently assign each visitor a ridiculous, flattering made-up job title based on one photo. The point of this mode is satire: it shows how silly — and how dangerous — face-based judgement systems are. Be obviously tongue-in-cheek.',
      extraRules:
        'Every result must be flattering and obviously fictional. In the caveat, say plainly that judging people from faces (physiognomy) is pseudoscience, and real systems that claim to do this cause real harm.',
      items: [
        item('cvo', 'Chief Vibes Officer', 'Keeps the energy up.', ['warm', 'social']),
        item('keynote', 'Keynote Closer', 'Gets the standing ovation.', ['confident', 'bold']),
        item('spreadsheet', 'Spreadsheet Whisperer', 'Speaks fluent pivot table.', ['focused', 'calm']),
        item('wizard', 'Infrastructure Wizard', 'Nobody knows what they do. Everything works.', ['mysterious', 'calm']),
        item('futurist', 'Professional Futurist', 'Has seen 2035. It is fine.', ['curious', 'bold']),
        item('fixer', 'Office Fixer', 'Knows where the good stapler is.', ['practical', 'warm']),
        item('founder', 'Serial Founder', 'Has three ideas before lunch.', ['restless', 'bold']),
        item('diplomat', 'Meeting Diplomat', 'Ends every meeting five minutes early.', ['calm', 'social']),
      ],
      metrics: [
        metric('leadership', 'Leadership aura', 'Mysterious', 'Blinding'),
        metric('meetings', 'Meetings survived', 'A few', 'Thousands'),
        metric('inbox', 'Inbox zero likelihood', 'Never', 'Daily'),
      ],
      scanLines: ['Reading career lines…', 'Measuring LinkedIn energy…', 'Detecting ambition…', 'Consulting the oracle…'],
      resultCta: 'Add it to your LinkedIn (please don\'t)',
    },
  ],

  // Ready-made jokes: the AI only tags what it sees, the words come from this bank
  lines: { enabled: true, ...LINES },

  detection: {
    fixateSeconds: 2,
    minFaceSize: 0.14, // fraction of frame height
    stability: 0.07, // how far a face may drift (fraction of frame width) and still count as "still"
    personTracking: true,
    motionFx: true,
    mirror: true,
    zones: [], // [{x,y,w,h}] in 0..1 display (mirrored) coordinates
    showZones: false,
  },

  kiosk: {
    captureDelayMs: 500, // pause between pressing the button and the photo
    showJson: true, // show what is sent to and received from the AI
    holdResult: true, // keep the last order up until "Next customer" is pressed
    resultSeconds: 30, // otherwise clear it after this long
    resultPhoto: 'develop', // duotone | colour | develop (duotone fading into colour)
    idleResetSeconds: 40,
    sound: true,
    volume: 0.8,
    processingSound: 'typing-brief', // typing | typing-brief | sonar | tick | hum | off
    soundTracking: true,
    soundCapture: true,
    soundReceipt: true,
    hideCursor: true,
    onScreenButton: true,
    showReveal: true,
    requireConsentTap: false,
  },

  content: {
    terms: 'Pressing the button takes one photo, which is sent to an AI. Event terms and conditions apply.',
    learnMoreTitle: 'How does it know?',
    learnMore:
      'It doesn\'t — not really. A camera on this screen runs a small face-detection model right here in the browser. It only finds where faces are; it doesn\'t know who anyone is.\n\nWhen you press the button, one photo goes to a large AI model with a list of drinks and a set of rules. It looks at things you can see — your expression, how awake you seem, what you\'re wearing — and writes a confident guess.\n\nThat\'s the point. The same few lines of code could be used to count shoppers, guess moods, or score people for things that matter far more than coffee. We think you should see how easy it is.',
    revealTitle: 'What else could it have done?',
    revealSinister: [
      'Estimate your age band',
      'Guess your gender',
      'Score your mood minute-by-minute',
      'Recognise you next time you walk past',
      'Match you against a social profile',
      'Sell this as "audience insight"',
    ],
  },

  llm: {
    provider: 'local', // 'local' = on this machine (Ollama / LM Studio), 'claude' = Anthropic, 'gemini' = Google
    fallback: true, // if the chosen provider fails, try the other one
    local: {
      engine: 'ollama', // 'ollama' or 'openai' (LM Studio, llama.cpp server, mlx-vlm…)
      baseUrl: 'http://localhost:11434',
      model: 'qwen3-vl:8b-instruct',
      imageSize: 512,
      keepAlive: '4h',
      timeoutSeconds: 60,
      apiKey: '', // only for hosted OpenAI-compatible services
    },
    gemini: {
      model: 'gemini-3.5-flash-lite',
      apiKey: '',
      imageSize: 768,
    },
    model: 'claude-opus-5-5',
    effort: 'low',
    apiKey: '',
    baseUrl: '',
    demoMode: 'auto', // auto = demo when there is no API key
    imageSize: 768,
  },

  security: {
    adminPin: '1234',
    requireCode: true, // hosted copies only: visitors to the web address need the access code
    accessCode: '',
    dailyLimit: 500, // photos a day that may go to a paid AI. 0 pauses it
  },
};

// Vision models that run comfortably on a 16 GB Apple Silicon Mac (sizes are 4-bit downloads)
export const LOCAL_MODELS = [
  // Use the -instruct tags: the plain qwen3-vl tags are "thinking" models and are far slower
  { id: 'qwen3-vl:8b-instruct', label: 'Qwen3-VL 8B', size: '~6 GB', note: 'Recommended. Best all-rounder for a 16 GB Mac.' },
  { id: 'qwen3-vl:4b-instruct', label: 'Qwen3-VL 4B', size: '~3.5 GB', note: 'Fastest. A little blunter.' },
  { id: 'gemma3:4b', label: 'Gemma 3 4B', size: '~3.3 GB', note: 'Fast, friendly tone.' },
  { id: 'qwen2.5vl:7b', label: 'Qwen2.5-VL 7B', size: '~6 GB', note: 'Older, well-tested.' },
  { id: 'gemma3:12b', label: 'Gemma 3 12B', size: '~8 GB', note: 'Better wit, needs a 24 GB+ machine.' },
];

export const GEMINI_MODELS = [
  { id: 'gemini-3.5-flash-lite', label: 'Gemini 3.5 Flash-Lite', note: 'Recommended. Verdicts in 1–2 seconds.' },
  { id: 'gemini-3.1-flash-lite', label: 'Gemini 3.1 Flash-Lite', note: 'Nearly as quick. Used as the backup.' },
  { id: 'gemini-4-hydrogen', label: 'Gemini 4 Hydrogen', note: 'Cleverer, but 10 seconds or more when tested.' },
];
export const GEMINI_BASE = 'https://generativelanguage.googleapis.com/v1beta/openai';

export const MODELS = {
  'claude-haiku-5-5': { label: 'Claude Haiku 5.5 — fastest, cheapest', input: 0.1, output: 0.5, cacheRead: 0.01, fallbacks: false },
  'claude-sonnet-5-5': { label: 'Claude Sonnet 5.5 — balanced', input: 2, output: 10, cacheRead: 0.1, fallbacks: true },
  'claude-opus-5-5': { label: 'Claude Opus 5.5 — sharpest wit', input: 4, output: 20, cacheRead: 0.2, fallbacks: true },
};
