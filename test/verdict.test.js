import test from 'node:test';
import assert from 'node:assert/strict';
import { choosePick } from '../server/llm.js';
import { DEFAULTS } from '../server/defaults.js';
import { LINES } from '../server/linebank.js';
import { cleanClothing, composeLines, lineProblem, KINDS } from '../public/js/shared/lines.js';

const items = DEFAULTS.modes.find((m) => m.id === 'icecream').items;

test('the same shortlist every time still gives varied picks', () => {
  const recent = [];
  const tally = {};
  let repeats = 0;
  for (let i = 0; i < 600; i++) {
    const { id } = choosePick(['coffee-gelato', 'salted-caramel', 'pistachio'], items, recent);
    if (id === recent[0]) repeats++;
    recent.unshift(id);
    recent.length = Math.min(recent.length, 6);
    tally[id] = (tally[id] || 0) + 1;
  }
  assert.equal(Object.keys(tally).length, 3);
  for (const n of Object.values(tally)) assert.ok(n > 120 && n < 300, JSON.stringify(tally));
  assert.ok(repeats < 180, `${repeats} back-to-back repeats`);
});

test('the first choice is the likeliest when nothing was served yet', () => {
  assert.equal(choosePick(['pistachio', 'strawberry', 'mango-sorbet'], items, [], () => 0.3).id, 'pistachio');
});

test('a nonsense shortlist still serves something', () => {
  assert.ok(items.includes(choosePick(['nope', undefined], items)));
  assert.ok(items.includes(choosePick([], items)));
});

test('clothing keeps colours, drops duplicates and anything personal', () => {
  const words = cleanClothing([
    { item: 'zip hoodie', colour: 'Navy' }, { item: 'black glasses', colour: 'black' }, { item: 'zip hoodie', colour: 'navy' },
    { item: 'headscarf', colour: 'blue' }, { item: 'hair tie', colour: 'black' }, { item: 'cross-body bag', colour: 'unknown' }, { item: '<b>hat</b>', colour: 'red' },
  ]).map((c) => c.words);
  assert.deepEqual(words, ['navy zip hoodie', 'black glasses', 'bag']);
  assert.deepEqual(cleanClothing('rubbish'), []);
});

test('a remark about the eyes matches the eyes, whatever the overall score', () => {
  const mode = DEFAULTS.modes[0];
  for (let i = 0; i < 100; i++) {
    const out = composeLines({ bank: LINES, mode, modes: DEFAULTS.modes, pick: mode.items[0], seen: { energy: 'steady', eyes: 'sleepy', mood: 'smiling', item: '', itemWords: '' }, time: 'morning' });
    const eyes = out.observations.find((o) => o.cue === 'Eyes').reading;
    assert.ok(LINES.notes.includes(`[eyes sleepy] ${eyes}`), eyes);
  }
});

test('every built-in joke is usable', () => {
  for (const kind of KINDS) for (const line of LINES[kind]) assert.equal(lineProblem(line, kind, DEFAULTS.modes), '', line);
});
