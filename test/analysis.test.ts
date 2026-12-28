import test from 'node:test';
import assert from 'node:assert/strict';
import { analyse, character, musclesOf, parseTarget, styleOf, volume } from '../src/analysis.ts';
import { decodePlan, encodePlan } from '../src/share.ts';
import { starterPlan } from '../src/seed.ts';

const { block, exercises } = starterPlan(0);

test('sets go to main muscles in full and to secondary by half, scaled to a week', () => {
  const v = volume(block.days[0].items, exercises); // 4 pronation + 3 engin + 3 hammer + 4 facepull
  assert.equal(v.sets, 14);
  assert.deepEqual(v.muscles.Pronatory, { strength: 4, mass: 3, endurance: 0 });
  assert.deepEqual(v.muscles['Ramienno-promieniowy'], { strength: 5, mass: 1.5, endurance: 0 });
  const w = analyse(block, exercises).weeks.Pronatory;
  assert.equal(w.sets, 16.3); // 14 sets in 6 days
  assert.equal(w.priority, true);
  assert.equal(analyse(block, exercises).weeks.Triceps.level, 'none');
});

test('character follows reps and time', () => {
  assert.deepEqual(block.days.flatMap((d) => d.items).map(styleOf),
    ['strength', 'mass', 'strength', 'endurance', 'strength', 'strength', 'strength', 'strength', 'strength', 'mass', 'strength', 'mass', 'mass', 'strength']);
  assert.equal(character({ strength: 5, mass: 5, endurance: 0 }), 'mieszanie');
  assert.equal(character({ strength: 9, mass: 1, endurance: 0 }), 'siłowo');
});

test('notes: too little for a priority, heavy days in a row, unmarked muscles', () => {
  const wrist = block.days[1].items[0];
  const b = { ...block, priorities: 'cup', days: [{ ...block.days[1], items: [{ ...wrist, protocol: { ...wrist.protocol, sets: 3 } }] }, block.days[2], block.days[2], block.days[2], block.days[2], block.days[2], block.days[2]] };
  assert.match(analyse(b, exercises).notes[0].text, /Zginacze nadgarstka: za mało jak na priorytet, 3 serii/);
  const row = { ...b, days: [b.days[0], b.days[0], block.days[2]] };
  assert.ok(analyse(row, exercises).notes.some((n) => /Dzień 1 i 2: ciężko dzień po dniu/.test(n.text)));
  const bare = exercises.map((e) => (e.id === 'wrist' ? { ...e, main: [], secondary: [] } : e));
  assert.ok(analyse(b, bare).notes.some((n) => /Zaznacz mięśnie w: Wrist curl/.test(n.text)));
});

test('target field and muscles in a shared plan', async () => {
  assert.deepEqual(parseTarget('10-13'), { a: 10, b: 13 });
  assert.deepEqual(parseTarget('5'), { a: 5, b: null });
  assert.equal(parseTarget('x'), null);
  assert.deepEqual(parseTarget('10-'), null);
  const got = (await decodePlan(await encodePlan(block, exercises)))!;
  for (const e of got.exercises) assert.deepEqual(musclesOf(e).main.sort(), musclesOf(exercises.find((x) => x.name === e.name)!).main.sort());
});
