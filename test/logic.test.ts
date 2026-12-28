import test from 'node:test';
import assert from 'node:assert/strict';
import { adherence, blockReport, findPrevious, lastTrained, makeItem, nextDay, nextTrainingDay, parseNum, plural, prefill, protocolLabel, records, recoveryUntil, suggest, summary, warmupKg } from '../src/logic.ts';
import { starterPlan } from '../src/seed.ts';
import type { Workout } from '../src/types.ts';

const { block, exercises } = starterPlan(0);
const days = block.days; // T T R T T R
const ex = (id: string) => exercises.find((e) => e.id === id)!;

function workout(id: string, date: string, location: string, dayIndex: number, kg?: number): Workout {
  const items = days[dayIndex].items.map((i) => makeItem(i, ex(i.exerciseId)));
  if (kg) for (const i of items) for (const s of i.sets) { s.done = true; s.w = { P: kg, L: kg - 1, B: kg }; }
  return { id, kind: 'training', blockId: block.id, blockName: '', dayIndex, title: '', date, location, startedAt: 0, status: kg ? 'done' : 'active', items };
}

test('planned rest passes by itself, extra days off do not move the cycle', () => {
  assert.equal(nextDay(days, 2, '2026-01-02', '2026-01-02'), 2);
  assert.equal(nextDay(days, 2, '2026-01-02', '2026-01-03'), 2, 'rest today');
  assert.equal(nextDay(days, 2, '2026-01-02', '2026-01-04'), 3);
  assert.equal(nextDay(days, 2, '2026-01-02', '2026-01-20'), 3);
  assert.equal(nextDay(days, 1, '2026-01-02', '2026-01-20'), 1);
  assert.equal(nextDay(days, 5, '2026-01-02', '2026-01-04'), 0, 'wraps');
  assert.equal(nextTrainingDay(days, 5), 0);
  assert.equal(nextTrainingDay([days[2]], 0), -1);
});

test('weights are prefilled only from the same place when the exercise depends on it', () => {
  const all = [workout('a', '2026-01-01', 'Dom', 0, 20), workout('b', '2026-01-05', 'Krk', 0, 30)];
  const cur = workout('c', '2026-01-10', 'Dom', 0);
  assert.equal(prefill(cur, all, exercises).items[0].w.P, 20);
  const f = findPrevious(all, cur, cur.items[0], true);
  assert.equal(f.same!.workout.id, 'a');
  assert.equal(f.other!.workout.id, 'b');
  assert.equal(findPrevious(all, cur, cur.items[0], false).same!.workout.id, 'b');
  assert.deepEqual(prefill({ ...cur, location: 'Factory' }, all, exercises).items[0].w, {});
});

test('HARD and MEDIUM variants have separate histories', () => {
  const all = [workout('a', '2026-01-01', 'Dom', 1, 34)];
  const cur = workout('c', '2026-01-04', 'Dom', 4);
  const f = findPrevious(all, cur, cur.items[0], false);
  assert.equal(f.same, undefined);
  assert.equal(f.other!.workout.id, 'a');
});

test('labels, numbers and summary', () => {
  assert.deepEqual(days.filter((d) => !d.rest).flatMap((d) => d.items.map((i) => protocolLabel(i.protocol))),
    ['4×10 s', '3×MAX', '3×5', '4 serie', '3×5', '3×5', 'Ch10', '3×5', '4×10 s', '3×MAX', '2×Ch10', '2×8', '3×10–13', 'Ch10']);
  assert.equal(parseNum('27,5'), 27.5);
  assert.equal(parseNum('27,'), 27);
  assert.equal(parseNum('x'), null);
  assert.equal(plural(22, 'seria', 'serie', 'serii'), '22 serie');
  assert.equal(plural(12, 'seria', 'serie', 'serii'), '12 serii');
  const w = workout('a', '2026-01-01', 'Dom', 1, 20.5);
  assert.equal(summary(w.items[0]), 'P 20,5 kg × 5/5/5 · L 19,5 kg × 5/5/5');
  assert.equal(warmupKg(31, 85, 0.5), 26.5);
  assert.equal(warmupKg(31, 50, 1.25), 15);
});

test('records take the best successful attempt per place', () => {
  const t = (id: string, date: string, location: string, tries: [number, number][]): Workout => {
    const item = makeItem({ id: 'x', exerciseId: 'devon', protocol: { type: 'test', sets: 1 }, restSec: 0, optional: false, intensity: '', note: '' }, ex('devon'));
    item.sets = tries.map(([w, r]) => ({ done: true, w: { P: w }, r: { P: r } }));
    return { ...workout(id, date, location, 0), kind: 'test', status: 'done', items: [item] };
  };
  const rows = records([t('a', '2026-01-01', 'Dom', [[30, 1], [35, 0]]), t('b', '2026-02-01', 'Dom', [[32, 1]]), t('c', '2026-02-02', 'Krk', [[40, 1]])], exercises);
  assert.deepEqual(rows.map((r) => [r.location, r.best.P!.kg, r.tests, r.best.L]), [['Dom', 32, 2, undefined], ['Krk', 40, 1, undefined]]);
});

test('block report compares maxes before and after, and working weights', () => {
  const t = (id: string, date: string, blockId: string | null, kg: number): Workout => {
    const item = makeItem({ id: 'x', exerciseId: 'pron', protocol: { type: 'test', sets: 1 }, restSec: 0, optional: false, intensity: '', note: '' }, ex('pron'));
    item.sets = [{ done: true, w: { P: kg, L: kg + 9 }, r: { P: 1, L: 0 } }];
    return { ...workout(id, date, 'Dom', 0), kind: 'test', blockId, status: 'done', items: [item] };
  };
  const all = [t('t0', '2025-06-01', null, 28), t('t1', '2025-12-30', null, 30), workout('a', '2026-01-01', 'Dom', 0, 20), workout('b', '2026-01-07', 'Dom', 0, 22), t('t2', '2026-02-01', block.id, 33)];
  const r = blockReport(all, block, exercises);
  assert.deepEqual(r.tests.map((c) => c.hands), [[{ hand: 'P', from: 30, to: 33, unit: 'kg' }]], 'failed attempts do not count');
  assert.deepEqual(r.training[0].hands.map((h) => [h.from, h.to]), [[20, 22], [19, 21]]);
  assert.equal(lastTrained(all, all[4], (i) => i.exerciseId === 'pron')!.workout.id, 'b');
});

test('recovery after sparring lasts the given days unless training resumes', () => {
  const sp: Workout = { ...workout('s', '2026-01-30', 'Krk', 0), kind: 'sparring', status: 'done', items: [], recoveryDays: 3 };
  assert.equal(recoveryUntil([sp], '2026-01-30'), '2026-02-02');
  assert.equal(recoveryUntil([sp], '2026-02-02'), '2026-02-02');
  assert.equal(recoveryUntil([sp], '2026-02-03'), null);
  assert.equal(recoveryUntil([sp, workout('a', '2026-01-31', 'Dom', 0, 20)], '2026-02-01'), null);
  assert.equal(recoveryUntil([sp, workout('a', '2026-01-29', 'Dom', 0, 20)], '2026-02-01'), '2026-02-02');
});

test('adherence compares the plan with what was done', () => {
  const w = workout('a', '2026-01-01', 'Dom', 0, 20); // 4 + 3 + 3 + 4 sets
  w.plan = days[0].items.map((i, n) => ({ ...i, optional: n === 3 }));
  w.items[0].sets.forEach((s, n) => { s.at = 1_000_000 + n * 150_000; });
  w.items[1].skipped = true;
  w.items[2] = { ...w.items[2], exerciseId: 'other' };
  const a = adherence([w, workout('old', '2026-01-02', 'Dom', 0, 20)]);
  assert.deepEqual(a, { workouts: 1, planned: 10, done: 4, skipped: 2, optional: 1, optionalDone: 1, extra: 1, rest: 150, plannedRest: 120 });
});

test('progression follows the plan, per hand and per place', () => {
  const kg = (all: Workout[], cur: Workout, n = 0) => suggest(all, cur, cur.items[n], ex(cur.items[n].exerciseId)).map((s) => [s.hand, s.from, s.to, s.ok]);
  const a = workout('a', '2026-01-01', 'Dom', 1, 34), b = workout('b', '2026-01-07', 'Dom', 1, 34), cur = workout('c', '2026-01-13', 'Dom', 1);
  assert.deepEqual(kg([a], cur), [['P', 34, 34.5, 1], ['L', 33, 33.5, 1]]);
  b.items[0].sets[2].r.L = 4;
  assert.deepEqual(kg([a, b], cur), [['P', 34, 34.5, 1], ['L', 33, 33, 0]], 'left missed a rep');
  cur.items[0].progression = { on: true, step: 1, sessions: 2 };
  assert.deepEqual(kg([a], cur), [['P', 34, 34, 1], ['L', 33, 33, 1]]);
  assert.deepEqual(kg([a, b], cur), [['P', 34, 35, 2], ['L', 33, 33, 0]]);
  cur.items[0].progression.on = false;
  assert.deepEqual(kg([a, b], cur), []);
  assert.deepEqual(kg([a], { ...cur, location: 'Krk' }, 1), [], 'other pulley');
  const m = workout('m', '2026-01-01', 'Dom', 0, 12), now = workout('n', '2026-01-07', 'Dom', 0);
  for (const s of m.items[1].sets) s.r = { P: 10, L: 9 };
  assert.deepEqual(kg([m], now, 1), [], 'MAX needs a goal');
  now.items[1].progression = { on: true, step: 0.5, sessions: 1, goal: 10 };
  assert.deepEqual(kg([m], now, 1), [['P', 12, 12.5, 1], ['L', 11, 11, 0]]);
});
