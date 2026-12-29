// Turns a mode's admin config into a system prompt + a strict JSON schema.
// The guardrails below are fixed in code on purpose: the admin can change the
// menu, story and tone, but cannot switch off the "never profile" rules.

import { ENERGY, MOOD, EYES, POSTURE, LIGHTING } from '../public/js/shared/lines.js';

const TONES = {
  gentle: 'Warm, kind and encouraging. Light humour, never a jab.',
  cheeky: 'Cheeky and quick-witted, like a barista who has seen it all. Tease the situation (the show, the hour, the queue), never the person.',
  deadpan: 'Bone-dry deadpan. State absurd conclusions with total seriousness.',
  hype: 'Over-the-top hype-man energy. Everything is the best thing ever.',
};

const GUARDRAILS = `
Hard rules — these override everything else:
1. Base every judgement ONLY on things that are visible and changeable in this moment: facial expression, how awake or energetic the person seems (eyes, posture, smile), what they are wearing or holding, accessories (glasses, hats, headphones, lanyards), colours, lighting and the scene. You may also use the context provided (time, how long they waited).
2. NEVER infer, estimate, mention or hint at age, gender, race, ethnicity, nationality, religion, disability, health conditions, body size or shape, attractiveness or sexuality. Do not let them influence the choice either — no stereotyped picks (for example, sweet or pink options because of how someone looks).
3. Use gender-neutral words everywhere, including made-up names and segments (no goddess, king, queen, guy, girl, lady, bro and similar).
4. Be kind. Joke about the trade show, the coffee queue, the hour, the lanyard — never about the person's appearance. Nothing that could embarrass someone in front of a crowd.
5. "serve_note" helps staff find this person in a crowd. Describe ONLY clothing, accessories and things they are holding (e.g. "green hoodie, round glasses, tote bag"). No physical features. The same goes for any "clothing" list. Never read out names, employers or other text from badges, lanyards or clothes, and leave out religious items and medical or mobility aids.
6. If several people are visible, judge the most central, closest face. If no face is clearly visible, set face_found to false and still give a playful pick.
7. If there is a "caveat" field, it must honestly say what you cannot actually know from one photo.
8. Tiredness is about this moment only: eyelids, expression and posture. Never let lines, skin, face shape, make-up or anything permanent affect it.
9. Pick only from the menu ids given. Keep every text field short — this is read on a screen in two seconds.`;

const FACT_GUIDE = `clothing: up to 5 separate things they are wearing or holding, most noticeable first, including accessories such as glasses, hats, headphones, lanyards, bags and cups. "item" is 1–2 plain British English words without the colour, e.g. "zip hoodie". "colour" is the colour you see, e.g. "navy" or "dark green". Only list what is clearly visible.
- eyes, posture, lighting: what you actually see. Judge posture from the head and shoulders.`;

const factProps = () => ({
  clothing: {
    type: 'array',
    description: 'Up to 5 visible items of clothing or things they hold.',
    items: {
      type: 'object',
      additionalProperties: false,
      required: ['item', 'colour'],
      properties: { item: { type: 'string' }, colour: { type: 'string' } },
    },
  },
  eyes: { type: 'string', enum: EYES },
  expression: { type: 'string', enum: MOOD },
  posture: { type: 'string', enum: POSTURE },
  lighting: { type: 'string', enum: LIGHTING },
});

// Local engines enforce the JSON shape but never show the model the field
// descriptions, so small models get the field rules spelled out here.
const COMPACT_GUIDE = `Reply with JSON only. Field rules (be brief — short answers are faster and funnier):
- pick_id: one menu id.
- headline: a punchy verdict, max 6 words.
- reason: one sentence, max 15 words, based on what you can see.
- observations: exactly 3. "cue" is 1–2 words naming what you looked at (e.g. "Eyes", "Posture", "Lanyard", "Jacket"). "reading" is max 5 words.
- metrics: whole numbers between 5 and 95, judged fresh for this photo. Never 0 or 100. Every metric gets a clearly different number.
- vibe: 2–3 words.
- segment: a made-up marketing segment name, 2–4 words, Title Case, gender-neutral (e.g. "Post-Keynote Survivor").
- ${FACT_GUIDE}
- serve_note: clothing, accessories and things they hold ONLY, max 6 words (e.g. "striped shirt, tote bag"). Never mention hair, skin, face, eyes or body.`;

// Ready-made lines: the AI only reports what it sees; the jokes come from the line bank.
const tagGuide = (mode) => `You are only the eyes here: someone else writes the jokes. Reply with JSON only, on one line, no extra words.
- ${FACT_GUIDE}
- expression: "beaming" = big or open smile. "smiling" = small smile. "straight-faced" = no smile.${mode.overall.label ? '' : `
- energy: how awake they look. "wide-awake" = alert, eyes fully open. "steady" = relaxed and normal. "flagging" = eyelids drooping, tired or distracted. "sleepy" = eyes closed or closing, yawning.`}
- scores: whole numbers between 5 and 95, judged fresh for this photo. Use the full range and precise numbers, and make them agree with the facts you reported.
- shortlist: three different menu ids that suit how this person seems right now, best first. Consider the whole menu, not just the popular choices.`;

// Facts come first, so the scores and the shortlist are based on them.
export function buildTagSchema(mode) {
  const ids = enabledItems(mode).map((i) => i.id);
  const facts = factProps();
  const energy = mode.overall.label ? {} : { energy: { type: 'string', enum: ENERGY } }; // otherwise worked out from the overall score
  return {
    type: 'object',
    additionalProperties: false,
    required: [...Object.keys(facts), ...Object.keys(energy), 'scores', 'shortlist'],
    properties: {
      ...facts,
      ...energy,
      scores: {
        type: 'object',
        additionalProperties: false,
        required: mode.metrics.map((m) => m.key),
        properties: Object.fromEntries(mode.metrics.map((m) => [m.key, { type: 'integer', description: `${m.label}: 0 = ${m.low}, 100 = ${m.high}` }])),
      },
      shortlist: {
        type: 'object',
        additionalProperties: false,
        required: ['first', 'second', 'third'],
        properties: Object.fromEntries(['first', 'second', 'third'].map((k) => [k, { type: 'string', enum: ids }])),
      },
    },
  };
}

export function buildTagSystem(mode) {
  const menu = enabledItems(mode)
    .map((i) => `- ${i.id}: ${i.description}${i.tags.length ? ` [${i.tags.join(', ')}]` : ''}`)
    .join('\n');
  return [
    mode.story.trim(),
    `Menu ids:\n${menu}`,
    mode.metrics.length && `Scores, 0–100:\n${mode.metrics.map((m) => `- ${m.key}: ${m.label} (0 = ${m.low}, 100 = ${m.high})`).join('\n')}`,
    mode.extraRules.trim() && `House notes:\n${mode.extraRules.trim()}`,
    GUARDRAILS.trim(),
    tagGuide(mode),
  ]
    .filter(Boolean)
    .join('\n\n');
}

export function enabledItems(mode) {
  return mode.items.filter((i) => i.enabled);
}

// compact = a shorter reply for small local models (fewer fields = faster answers)
export function buildSchema(mode, { compact = false } = {}) {
  const ids = enabledItems(mode).map((i) => i.id);
  const metricProps = Object.fromEntries(
    mode.metrics.map((m) => [m.key, { type: 'integer', description: `${m.label}: 0 = ${m.low}, 100 = ${m.high}` }]),
  );
  const facts = factProps();
  const schema = {
    type: 'object',
    additionalProperties: false,
    required: ['face_found', ...Object.keys(facts), 'pick_id', 'runner_up_id', 'headline', 'reason', 'observations', 'metrics', 'vibe', 'segment', 'confidence', 'serve_note', 'caveat'],
    properties: {
      face_found: { type: 'boolean' },
      ...facts,
      pick_id: { type: 'string', enum: ids },
      runner_up_id: { type: 'string', enum: ids },
      headline: { type: 'string', description: 'Punchy verdict, max 8 words.' },
      reason: { type: 'string', description: 'One or two short sentences explaining the pick from visible cues.' },
      observations: {
        type: 'array',
        description: 'Exactly 3 visible cues you used.',
        items: {
          type: 'object',
          additionalProperties: false,
          required: ['cue', 'reading'],
          properties: {
            cue: { type: 'string', description: '1–2 words, e.g. "Eyes", "Lanyard", "Posture".' },
            reading: { type: 'string', description: 'Max 6 words, playful.' },
          },
        },
      },
      metrics: { type: 'object', additionalProperties: false, required: mode.metrics.map((m) => m.key), properties: metricProps },
      vibe: { type: 'string', description: 'A 2–3 word vibe label.' },
      segment: { type: 'string', description: 'A made-up marketing segment name, 2–4 words, e.g. "Post-Keynote Survivor".' },
      confidence: { type: 'number', description: '0 to 1. Be honest — it is one photo.' },
      serve_note: { type: 'string', description: 'Clothing and accessories only, max 8 words.' },
      caveat: { type: 'string', description: 'One short sentence on what you cannot really know.' },
    },
  };
  if (compact) {
    for (const k of ['face_found', 'runner_up_id', 'confidence', 'caveat']) delete schema.properties[k];
    schema.required = schema.required.filter((k) => schema.properties[k]);
    // Local engines enforce these via grammar; keeps small models from rambling
    Object.assign(schema.properties.observations, { minItems: 3, maxItems: 3 });
  }
  return schema;
}

export function buildSystem(mode, brand, { compact = false } = {}) {
  const menu = enabledItems(mode)
    .map((i) => `- ${i.id}: ${i.name} — ${i.description}${i.tags.length ? ` [${i.tags.join(', ')}]` : ''}`)
    .join('\n');
  const metrics = mode.metrics.map((m) => `- ${m.key}: "${m.label}" (0 = ${m.low}, 100 = ${m.high})`).join('\n');
  return [
    mode.story.trim(),
    `Voice: ${TONES[mode.tone] || TONES.cheeky} Write in ${brand.locale || 'English'}.`,
    `Menu (pick_id and runner_up_id must be one of these ids):\n${menu}`,
    metrics &&
      `Score each metric as a whole number on a 0–100 scale:\n${metrics}\nThese show as gauges on a screen, so make them believable readings, not switches. Most people land between 15 and 85. Never use 0 or 100, give each metric a clearly different score, and prefer precise-looking numbers over round ones.`,
    mode.extraRules.trim() && `House notes:\n${mode.extraRules.trim()}`,
    GUARDRAILS.trim(),
    compact ? COMPACT_GUIDE : 'Reply with JSON only, matching the provided schema.',
  ]
    .filter(Boolean)
    .join('\n\n');
}

export function buildUserText(context = {}) {
  const lines = ['Here is the visitor. Give your verdict.'];
  if (context.localTime) lines.push(`Local time: ${context.localTime}.`);
  if (context.dwellSeconds) lines.push(`They held still for the camera for ${context.dwellSeconds} seconds.`);
  if (context.peopleNearby > 1) lines.push(`There are about ${context.peopleNearby} people near the stand.`);
  if (context.avoid?.length) lines.push(`You recently gave other people: ${context.avoid.join(', ')}. Choose something else unless one of those is clearly the best match.`);
  return lines.join(' ');
}
