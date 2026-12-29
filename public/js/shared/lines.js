// Ready-made lines: the AI only returns a few tags about the photo, and this file
// turns those tags into a full verdict using lines written (and approved) beforehand.
// Shared by the server (real verdicts) and the control room (live preview, import checks).
//
// A line looks like:  [sleepy hoodie] That {item} is doing more work than you are.
// Tags in the same group mean "either"; tags from different groups mean "both".
// {item} is what they're wearing, {pick} is what was chosen. No tags = fits anyone.

export const ENERGY = ['wide-awake', 'steady', 'flagging', 'sleepy'];
export const MOOD = ['beaming', 'smiling', 'straight-faced'];
export const ITEMS = ['hoodie', 'jumper', 't-shirt', 'shirt', 'blazer', 'coat', 'tie', 'scarf', 'hat', 'glasses', 'headphones', 'lanyard', 'bag', 'phone', 'cup'];
// Plain facts the AI reports about the photo. Fixed choices, so nothing personal can slip in.
export const EYES = ['wide open', 'open', 'half closed', 'closed'];
export const POSTURE = ['upright', 'relaxed', 'leaning', 'slumped'];
export const LIGHTING = ['bright', 'normal', 'dim'];
export const TIMES = ['morning', 'afternoon', 'evening'];
export const CUES = ['eyes', 'smile', 'wearing', 'moment'];
export const KINDS = ['headlines', 'reasons', 'notes', 'vibes', 'segments'];
export const MAX = { headlines: 60, reasons: 150, notes: 40, vibes: 32, segments: 40 };

const GROUPS = { energy: ENERGY, mood: MOOD, item: ITEMS, time: TIMES, crowd: ['crowd'], cue: CUES };
const slugTag = (t) => t.trim().toLowerCase().replace(/\s+/g, '-');

// Words that break the fixed "never profile, never embarrass" rules. Checked on every
// line and on every word the AI sends back, whoever wrote it.
const BANNED = new RegExp(
  `\\b(${[
    'guys?', 'girls?', 'boys?', 'lad(y|ies)', 'lads?', 'gentlem[ae]n', 'wom[ae]n', 'm[ae]n', 'males?', 'females?', 'bros?', 'sis', 'king', 'queen', 'goddess', 'prince(ss)?', 'sir', 'madam', 'mum', 'dad',
    'age(d|ing)?', 'teen(age|ager)?s?', 'young(er|est)?', 'elderly', 'middle-aged', 'pensioners?', 'wrinkl\\w*',
    'fat', 'thin', 'skinny', 'chubby', 'overweight', 'slim', 'bald(ing)?', 'ugly', 'pretty face', 'handsome', 'beautiful', 'gorgeous', 'sexy', 'hot stuff', 'attractive',
    'hair\\w*', 'beards?', 'bearded', 'moustaches?', 'mustaches?', 'stubble', 'skin', 'freckles?', 'tattoos?', 'make-?up', 'lipstick', 'nose', 'teeth', 'chin', 'body',
    'race', 'ethnic\\w*', 'religio\\w*', 'disab\\w*', 'pregnant', 'hijab', 'niqab', 'bur[qk]a', 'veil', 'head ?scar(f|ves)', 'turban', 'kippah', 'yarmulke', 'skullcap', 'crucifix', 'cross necklace', 'rosary', 'wheelchair', 'crutch(es)?', 'walking stick', 'hearing aids?', 'plaster cast', 'bra', 'underwear', 'cleavage',
  ].join('|')})\\b`,
  'i',
);
export const bannedWord = (text) => BANNED.exec(String(text || ''))?.[0] || '';

export function parseLine(line) {
  const m = /^\s*(?:\[([^\]]*)\])?\s*(.*?)\s*$/.exec(String(line || ''));
  return { tags: (m[1] || '').split(/[\s,]+/).map(slugTag).filter(Boolean), text: m[2] };
}

const groupOf = (tag, modes = []) => {
  for (const [g, list] of Object.entries(GROUPS)) if (list.includes(tag)) return g;
  if (modes.some((m) => m.id === tag)) return 'mode';
  if (modes.some((m) => m.items?.some((i) => i.id === tag))) return 'pick';
  return '';
};

// Why a line can't be used, in plain words ('' = fine)
export function lineProblem(line, kind, modes) {
  const { tags, text } = parseLine(line);
  if (!text) return 'empty';
  if (text.length > (MAX[kind] || 150)) return `too long (${text.length} characters, ${MAX[kind]} is the limit)`;
  const bad = bannedWord(text);
  if (bad) return `uses "${bad}"`;
  const slot = /\{(?!item\}|pick\})[^}]*\}?/.exec(text);
  if (slot) return `unknown blank ${slot[0]}`;
  const unknown = modes && tags.find((t) => !groupOf(t, modes));
  if (unknown) return `unknown tag "${unknown}"`;
  if (kind === 'notes' && !tags.some((t) => CUES.includes(t))) return 'needs one of these tags: ' + CUES.join(', ');
  return '';
}

// Small models describe clothes well but file them under the wrong type, so the type
// is worked out here from their own words ("green cap" → hat). First match wins.
const KIND_WORDS = [
  ['headphones', /\b(headphones|headset|earphones|earbuds|ear defenders)\b/],
  ['glasses', /\b(glasses|sunglasses|spectacles)\b/],
  ['lanyard', /\b(lanyard|badge|name tag)\b/],
  ['scarf', /\bscarf\b/],
  ['hat', /\b(hat|cap|beanie|bobble hat|beret)\b/],
  ['tie', /\b(tie|bow tie)\b/],
  ['hoodie', /\b(hoodie|hooded top|sweatshirt)\b/],
  ['blazer', /\b(blazer|suit|suit jacket|waistcoat)\b/],
  ['jumper', /\b(jumper|sweater|pullover|cardigan|fleece)\b/],
  ['coat', /\b(coat|jacket|parka|raincoat|gilet)\b/],
  ['t-shirt', /\b(t-shirt|tee|tshirt|polo( shirt)?|top)\b/],
  ['shirt', /\b(shirt|blouse)\b/],
  ['bag', /\b(bag|backpack|rucksack|tote|handbag)\b/],
  ['phone', /\b(phone|smartphone)\b/],
  ['cup', /\b(cup|mug)\b/],
];
export const ITEM_RANK = KIND_WORDS.map(([k]) => k); // accessories first, plain tops later
export const itemKind = (words) => KIND_WORDS.find(([, re]) => re.test(words))?.[0] || '';

const isPlural = (s) => /[^s]s$/i.test(s);

// The AI's own words about clothing: keep them only if they are short, plain and safe.
export function cleanItem(words, kind) {
  const label = ITEMS.includes(kind) ? kind : '';
  const w = String(words || '').toLowerCase().replace(/^(a|an|the|their|with|wearing)\s+/, '').replace(/[.]+$/, '').replace(/\bcross-?body\s+/, '').trim();
  // ("cross-body bag" is a bag, and must not trip the word check on "body")
  const ok = /^[a-zé' -]{3,28}$/.test(w) && w.split(/\s+/).length <= 4 && !bannedWord(w) && !/\b(no|not|none|nothing|unknown|visible|eyes?|face)\b/.test(w);
  return ok ? w : label;
}

// "navy" + "zip hoodie" → checked separately, then joined without repeating the colour
const COLOUR = /^[a-z]+(?:[ -][a-z]+){0,2}$/;
export function cleanClothing(list) {
  const seen = new Set();
  return (Array.isArray(list) ? list : [])
    .map((c) => {
      const item = cleanItem(c?.item);
      const said = String(c?.colour || '').toLowerCase().trim();
      const colour = said.length <= 24 && COLOUR.test(said) && !bannedWord(said) && !/^(unknown|none|unclear|n-?a)$/.test(said) ? said : '';
      const words = colour && !item.includes(colour) ? cleanItem(`${colour} ${item}`) || item : item;
      return { item, colour, words };
    })
    .filter((c) => c.item && !seen.has(c.words) && seen.add(c.words))
    .slice(0, 5);
}

const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const fill = (text, { item, pick }) =>
  cap(
    text
      .replace(/\b([Aa]) \{item\}/g, (_, a) => `${a}${/^[aeiou]/i.test(item) ? 'n' : ''} ${item}`)
      .replace(/\{item\}/g, item)
      .replace(/\{pick\}/g, pick),
  );

// seen: what the AI reported, e.g. { energy, mood, item, itemWords }
// recent: Map the caller keeps, so the same joke doesn't come round twice in a row
export function composeLines({ bank, mode, modes, pick, seen, time, crowd, recent = new Map(), random = Math.random }) {
  const item = seen.item ? cleanItem(seen.itemWords, seen.item) : '';
  const plural = isPlural(item);
  const facts = { energy: seen.energy, mood: seen.mood, item: seen.item || '', time, crowd: crowd ? 'crowd' : '', mode: mode.id, pick: pick.id };

  const eligible = (kind, { cue, noItem } = {}) => {
    // A remark about the eyes follows the eyes themselves, not how awake the person seems overall
    const known = cue === 'eyes' && seen.eyes ? { ...facts, energy: seen.eyes } : facts;
    return (bank[kind] || []).flatMap((line) => {
      const { tags, text } = parseLine(line);
      if (lineProblem(line, kind, modes)) return [];
      const usesItem = text.includes('{item}') || tags.some((t) => ITEMS.includes(t));
      if (usesItem && (noItem || !item)) return [];
      const byGroup = {};
      for (const t of tags) (byGroup[groupOf(t, modes)] ||= []).push(t);
      // "comes with {pick}" only makes sense when something is actually served
      if (text.includes('{pick}') && !mode.sendToBarista && !byGroup.mode && !byGroup.pick) return [];
      if (text.includes('{item}') && plural && !byGroup.item) return []; // "that glasses is…"
      if (cue && !byGroup.cue?.includes(cue)) return [];
      let weight = 1;
      for (const [g, wanted] of Object.entries(byGroup)) {
        if (g === 'cue') continue;
        if (!wanted.includes(known[g])) return [];
        weight += { pick: 3, item: 3, energy: 2, mood: 2, time: 1, crowd: 1, mode: 1 }[g] || 0;
      }
      if (text.includes('{item}')) weight += 2;
      return [{ line, text, weight, usesItem }];
    });
  };

  const choose = (kind, opts = {}) => {
    const all = eligible(kind, opts);
    if (!all.length) return null;
    const key = kind + (opts.cue || '');
    const used = recent.get(key) || [];
    const avoid = new Set(used.slice(0, Math.min(60, Math.floor(all.length * 0.7))));
    const pool = all.filter((c) => !avoid.has(c.line));
    let r = random() * pool.reduce((n, c) => n + c.weight, 0);
    const c = pool.find((x) => (r -= x.weight) <= 0) || pool.at(-1);
    recent.set(key, [c.line, ...used].slice(0, 60));
    return { ...c, out: fill(c.text, { item, pick: pick.name }) };
  };

  const reason = choose('reasons');
  const headline = choose('headlines', { noItem: reason?.usesItem });
  const note = (cue, label) => {
    const n = choose('notes', { cue });
    return n && { cue: label, reading: n.out };
  };
  const third = item ? note('wearing', cap(seen.item)) : null;
  return {
    headline: headline?.out || '',
    reason: reason?.out || '',
    observations: [note('eyes', 'Eyes'), note('smile', 'Smile'), third || note('moment', 'Timing')].filter(Boolean),
    vibe: choose('vibes')?.out || '',
    segment: choose('segments')?.out || '',
    item,
  };
}

// Pasted text from any AI or document: headings choose the list, everything else is a line.
export function importLines(text, modes) {
  const added = Object.fromEntries(KINDS.map((k) => [k, []]));
  const rejected = [];
  let kind = 'reasons';
  for (const rawLine of String(text || '').split('\n')) {
    const line = rawLine.replace(/^\s*(?:[-*•]|\d+[.)])\s+/, '').replace(/^`+|`+$/g, '').replace(/[“”]/g, '"').trim();
    if (!line) continue;
    const head = KINDS.find((k) => new RegExp(`^[#*\\s]*${k}[*:\\s]*$`, 'i').test(rawLine));
    if (head) {
      kind = head;
      continue;
    }
    if (/^#/.test(line) || /^[-=]{3,}$/.test(line)) continue;
    const why = lineProblem(line, kind, modes);
    if (why) rejected.push({ kind, line, why });
    else added[kind].push(line);
  }
  return { added, rejected };
}

// The brief to paste into any other AI to get more lines in the right format
export function writerBrief(modes) {
  const on = modes.filter((m) => m.enabled);
  return `Write ready-made jokes for MUGSHOT, a playful trade-show kiosk. An AI looks at one photo of a visitor, picks a drink, and reports a few simple tags. The kiosk then shows jokes from this list that match the tags.

Write in British English. Voice: cheeky, quick, warm. Tease the trade show, the queue, the hour, the lanyard or the coffee. Never tease the person.

Write 100 reasons, 60 headlines, 40 notes, 25 vibes and 25 segments. Reply with plain text only, one per line, under these exact headings:

# headlines   (max 6 words, the punchy verdict)
# reasons     (one sentence, max 18 words)
# notes       (max 5 words, must include one tag from: ${CUES.join(', ')})
# vibes       (2-3 words)
# segments    (made-up marketing segment, 2-4 words, Title Case)

Start a line with tags in square brackets when it only suits some people. Two tags from the same row mean "either"; tags from different rows mean "both". No tags means it suits anyone. Include plenty of untagged lines, and make sure every tag is covered.
- How awake: ${ENERGY.join(', ')}
- Expression: ${MOOD.join(', ')}
- Wearing or holding: ${ITEMS.join(', ')}
- Time of day: ${TIMES.join(', ')}
- Busy stand: crowd
${on.map((m) => `- Chosen from "${m.name}": ${m.items.filter((i) => i.enabled).map((i) => i.id).join(', ')}`).join('\n')}

You can use two blanks: {item} becomes what they are wearing, such as "blue hoodie", and {pick} becomes the drink, as in "one {pick}". Only use {item} where a single thing fits ("that {item} is"), except on lines tagged glasses or headphones, which are plural. Lines about a specific drink must be tagged with it.

Examples:
[sleepy] Your eyes are open, but only on a technicality.
[hoodie flagging] That {item} is holding this whole operation together.
[eyes wide-awake] Suspiciously alert

Never mention or hint at age, gender, race, religion, disability, health, body, hair, skin, looks or attractiveness. Use gender-neutral words only. Nothing that could embarrass someone in front of a crowd.`;
}
