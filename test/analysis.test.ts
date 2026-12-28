import test from 'node:test';
import assert from 'node:assert/strict';
import { analyse, character, musclesOf, parseProtocol, presetsOf, roleOf, styleOf, volume, weights } from '../src/analysis.ts';
import { firstProtocol, hasWeight, progressionLabel, protocolLabel, setKind, warmupOf } from '../src/logic.ts';
import { decodePlan, encodePlan } from '../src/share.ts';
import { starterPlan } from '../src/seed.ts';

const { block, exercises } = starterPlan(0);

import type { Exercise, PlanItem } from '../src/types.ts';

test('sets go to main muscles in full and to secondary by half, scaled to a week', () => {
  const v = volume(block.days[0].items, exercises); // 4 pronation + 3 engin + 3 hammer + 4 facepull
  assert.equal(v.sets, 14);
  assert.deepEqual(v.muscles.Pronatory, { strength: 4, mass: 3, endurance: 0 });
  assert.deepEqual(v.muscles['Ramienno-promieniowy'], { strength: 4.7, mass: 1.5, endurance: 0 }, 'third exercise counts 90%');
  const w = analyse(block, exercises).weeks.Pronatory;
  assert.equal(w.sets, 16); // 4 + 3 + 4 + 2.7 in 6 days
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
  const read = (s: string) => { const p = parseProtocol(s); return p && `${protocolLabel(p)} ${styleOf({ ...block.days[0].items[0], protocol: p })}`; };
  assert.deepEqual(['3x5', '3 X 10-13', '4x10s', 'ch10', '2×Ch10', '3xmax', '4 serie', '3xCh30', '3xiso20'].map(read),
    ['3×5 strength', '3×10–13 mass', '4×10 s strength', 'Ch10 strength', '2×Ch10 strength', '3×MAX mass', '4 serie endurance', '3×Ch30 mass', '3×20 s mass']);
  for (const bad of ['', '3', '3x', 'x5', '0x5', '3x0', '99x5', 'abc']) assert.equal(parseProtocol(bad), null, bad);
  for (const i of block.days.flatMap((d) => d.items)) assert.equal(protocolLabel(parseProtocol(protocolLabel(i.protocol))!), protocolLabel(i.protocol));
  const got = (await decodePlan(await encodePlan(block, exercises)))!;
  for (const e of got.exercises) assert.deepEqual(musclesOf(e).main.sort(), musclesOf(exercises.find((x) => x.name === e.name)!).main.sort());
});

test('order, optional and rehab change the weight; a late priority lift is pointed out', () => {
  const [a, b, c, d] = block.days[0].items;
  assert.deepEqual(weights([a, b, c, d, a, b]), [1, 1, 0.9, 0.8, 0.7, 0.7]);
  assert.deepEqual(weights([{ ...a, role: 'rehab' }, b, { ...c, optional: true }, d]), [0, 1, 0.5, 0.9]);
  const late = { ...block, days: [{ ...block.days[0], items: [a, b, { ...c, key: true }] }] };
  assert.ok(analyse(late, exercises).notes.some((n) => /priorytetowe „Hammer na kracie siedząc” jest dopiero 3\./.test(n.text)));
  const first = { ...late, days: [{ ...late.days[0], items: [{ ...c, key: true }, a, b] }] };
  assert.ok(!analyse(first, exercises).notes.some((n) => /priorytetowe/.test(n.text)));
  assert.equal(roleOf({ ...c, key: true }, { id: 'x', direction: 'Riser' }, block), 'progress');
});

test('an exercise without weight is never pushed; progression comes from the plan', () => {
  const by = (id: string) => exercises.find((e) => e.id === id)!, item = block.days[0].items[3];
  const band = by('facepull'), machine = { ...band, id: 'machine', weighted: true };
  const reps = { ...item, role: 'progress' as const, protocol: { type: 'reps' as const, sets: 3, reps: 15 } };
  const see = (i: PlanItem, e: Exercise) => [hasWeight(i.protocol, e), roleOf(i, e, block), progressionLabel(i, e) !== '', warmupOf(i, e).length > 0];
  assert.deepEqual(see({ ...reps, role: undefined }, band), [false, 'maintain', false, false]);
  assert.equal(progressionLabel(reps, band), '', 'nothing by itself');
  assert.equal(progressionLabel(setKind(reps, 'reps', band), band), '+1 powt. po udanej sesji');
  assert.deepEqual(see(reps, machine), [true, 'progress', true, true]);
  assert.deepEqual(see({ ...reps, role: 'maintain', progression: { on: true, step: 1, sessions: 1 } }, machine), [true, 'maintain', false, true], 'a filler with weight');
  assert.deepEqual(presetsOf(by('wojnar')), ['4×10 s', 'Ch10', '2×Ch10']);
  assert.equal(protocolLabel(firstProtocol(by('wojnar'))), 'Ch10');
  assert.equal(presetsOf(by('wrist')).length, 10);
});
