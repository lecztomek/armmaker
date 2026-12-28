import test from 'node:test';
import assert from 'node:assert/strict';
import { analyse, character, methodsOf, effective, muscleDays, musclesOf, around, freshOf, roleOf, styleOf, volume, weights, withDirection, withMethod } from '../src/analysis.ts';
import { firstProtocol, hasWeight, progressionLabel, protocolLabel, setKind, warmupOf } from '../src/logic.ts';
import { decodePlan, encodePlan, mergePlan } from '../src/share.ts';
import { starterPlan } from '../src/seed.ts';

const { block, exercises } = starterPlan(0);

import type { Exercise, PlanItem } from '../src/types.ts';

test('sets go to main muscles in full and to secondary by half, scaled to a week', () => {
  const v = volume(block.days[0].items, exercises); // 4 pronation + 3 engin + 3 hammer + 4 facepull
  assert.equal(v.sets, 14);
  assert.deepEqual(v.muscles.Pronatory, { strength: 4, mass: 3, endurance: 0 });
  assert.deepEqual(v.muscles['Ramienno-promieniowy'], { strength: 5, mass: 1.5, endurance: 0 });
  const w = analyse(block, exercises).weeks.Pronatory;
  assert.equal(w.sets, 16.3); // 4 + 3 + 4 + 3 in 6 days
  assert.deepEqual((['strength', 'both', 'mass'] as const).map((aim) => analyse({ ...block, aim }, exercises).weeks.Pronatory.level), ['high', 'ok', 'ok'], 'the range follows the aim');
  assert.equal(w.priority, true);
  assert.equal(analyse(block, exercises).weeks.Triceps.level, 'none');
});

test('character follows reps and time', () => {
  assert.deepEqual(block.days.flatMap((d) => d.items).map(styleOf),
    ['strength', 'mass', 'strength', 'endurance', 'strength', 'strength', 'strength', 'strength', 'strength', 'mass', 'strength', 'mass', 'mass', 'strength']);
  assert.equal(character({ strength: 5, mass: 5, endurance: 0 }), 'ciężko i średnio');
  assert.equal(character({ strength: 9, mass: 1, endurance: 0 }), 'głównie ciężko');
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

test('the number of sets and the type are separate choices', () => {
  const by = (id: string) => exercises.find((e) => e.id === id)!, p = { type: 'reps' as const, sets: 4, reps: 5 };
  assert.deepEqual(methodsOf(by('wrist'), p), ['5', '8', '10', '8–12', 'MAX', 'Iso10', 'Ch10', 'Same serie']);
  assert.deepEqual(methodsOf(by('wrist'), p).map((m) => protocolLabel(withMethod(p, m))), ['4×5', '4×8', '4×10', '4×8–12', '4×MAX', '4×Iso10', '4×Ch10', '4 serie']);
  const range = { ...p, reps: 10, repsMax: 13 };
  assert.equal(methodsOf(by('wrist'), range)[0], '10–13');
  assert.equal(withMethod(range, '10–13'), range);
  assert.deepEqual(methodsOf(by('wojnar'), withMethod(p, 'Ch10')), ['Iso10', 'Ch10']);
});

test('muscles in a shared plan', async () => {
  const got = (await decodePlan(await encodePlan(block, exercises)))!;
  for (const e of got.exercises) assert.deepEqual(musclesOf(e).main.sort(), musclesOf(exercises.find((x) => x.name === e.name)!).main.sort());
});

test('optional and rehab change the weight, the order does not; a late priority lift is pointed out', () => {
  const [a, b, c, d] = block.days[0].items;
  assert.deepEqual(weights([a, b, c, d, a, b]), [1, 1, 1, 1, 1, 1]);
  assert.deepEqual(weights([{ ...a, role: 'rehab' }, b, { ...c, optional: true }, d]), [0, 1, 0.5, 1]);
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
  assert.deepEqual(see({ ...reps, role: 'maintain', progression: { on: true, step: 1, sessions: 1 } }, machine), [true, 'maintain', true, true], 'a filler with weight');
  assert.equal(protocolLabel(firstProtocol(by('wojnar'))), '3×Ch10');
});

test('another direction marks its own muscles, also in a saved exercise', () => {
  const saved = { ...exercises.find((e) => e.id === 'wrist')!, main: ['Triceps'], secondary: [] };
  assert.deepEqual(musclesOf(withDirection(saved, 'Pronacja')), { main: ['Pronatory'], secondary: ['Ramienno-promieniowy'] });
  assert.deepEqual(musclesOf(withDirection(exercises.find((e) => e.id === 'hammer')!, 'Cup')).main, ['Zginacze nadgarstka'], 'over the default of the exercise');
  assert.deepEqual(musclesOf(withDirection(saved, 'Inne')).main, ['Triceps']);
});

test('muscles meet on days in a row, over the end of the cycle too', () => {
  const [one, two, rest] = block.days, days = (d: typeof block.days) => muscleDays({ ...block, days: d }, exercises), row = (d: typeof block.days, k: string) => days(d).find((r) => r.name === k);
  assert.deepEqual(row([one, rest, one, rest], 'Pronatory')!.next, [null, null, null, null], 'a free day between');
  assert.deepEqual(row([one, one, rest], 'Pronatory')!.next, ['heavy', null, null]);
  assert.deepEqual(row([one, rest, one], 'Pronatory')!.next, [null, null, 'heavy'], 'the last day meets the first');
  assert.deepEqual(row([one, one, rest], 'Pronatory')!.sets, [7, 7, 0]);
  assert.equal(row([one, two], 'Pronatory')?.next[0], null);
  assert.deepEqual(new Set(days([one]).flatMap((r) => r.next)), new Set([null]), 'a cycle of one day');
});

test('the colour of a muscle on a day', () => {
  const [one, two, rest] = block.days, pro = ['Pronatory'], empty = { ...two, items: [] };
  assert.deepEqual(around({ ...block, days: [one, empty, rest] }, two.id, pro, exercises), { level: 'heavy', text: 'wczoraj 7' });
  assert.deepEqual(around({ ...block, days: [rest, empty, one] }, two.id, pro, exercises), { level: 'heavy', text: 'jutro 7' });
  assert.equal(around({ ...block, days: [one, rest, empty, { ...rest, id: 'r2' }] }, two.id, pro, exercises).level, 'fresh');
  const r = muscleDays({ ...block, days: [one, one, rest, one, rest] }, exercises).find((x) => x.name === 'Pronatory')!;
  assert.deepEqual([0, 1, 3].map((d) => freshOf(r, d)), ['heavy', 'heavy', 'fresh']);
});

test('one set counts for strength and for size', () => {
  const wrist = { ...block.days[1].items[0], role: 'progress' as const, optional: false }, day = (p: object) => ({ ...block.days[1], items: [{ ...wrist, protocol: { type: 'reps' as const, sets: 3, ...p } }] });
  const of = (p: object) => effective(day(p), exercises, 'Zginacze nadgarstka');
  assert.deepEqual(of({ reps: 5 }), { strong: 3, big: 2.5 });
  assert.deepEqual(of({ reps: 10 }), { strong: 1.5, big: 3 });
  assert.deepEqual(of({ reps: 2 }), { strong: 3, big: 1.5 });
  assert.deepEqual(of({ type: 'iso', secs: 10 }), { strong: 3, big: 1 });
});
test('tests of a plan travel in the link and become the receiver\'s own exercises', async () => {
  const outside = { ...exercises[0], id: 'outside', name: 'Tylko test' }, got = (await decodePlan(await encodePlan({ ...block, tests: ['outside', block.days.find((d) => d.items.length)!.items[0].exerciseId] }, [...exercises, outside])))!;
  assert.equal(got.block.tests!.length, 2);
  assert.equal(got.exercises.find((e) => e.id === got.block.tests![0])!.name, 'Tylko test');
  assert.equal(mergePlan(got, [{ ...outside, id: 'mine' }], 1).block.tests![0], 'mine');
});
