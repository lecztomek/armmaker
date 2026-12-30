import test from 'node:test';
import assert from 'node:assert/strict';
import { adherence, blockReport, findPrevious, firstWeight, lastNote, lastTrained, addKg, makeItem, maxFor, maxHistory, pctOf, maxWorkout, nextDay, nextTrainingDay, parseNum, plural, prefill, protocolLabel, records, recoveryUntil, setKind, suggest, summary, trainMax, warmText, warmupKg } from '../src/logic.ts';
import { starterPlan } from '../src/seed.ts';
import type { Effort, Exercise, PlanItem, ProgressionKind, Protocol, Workout } from '../src/types.ts';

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

test('different kinds of sets have separate histories', () => {
  const all = [workout('a', '2026-01-01', 'Dom', 1, 34)];
  const cur = workout('c', '2026-01-04', 'Dom', 4);
  const f = findPrevious(all, cur, cur.items[0], false);
  assert.equal(f.same, undefined);
  assert.equal(f.other!.workout.id, 'a');
});

test('labels, numbers and summary', () => {
  assert.deepEqual(days.filter((d) => !d.rest).flatMap((d) => d.items.map((i) => protocolLabel(i.protocol))),
    ['4×Iso10', '3×MAX', '3×5', '4 serie', '3×5', '3×5', '1×Ch10', '3×5', '4×Iso10', '3×MAX', '2×Ch10', '2×8', '3×10–13', '1×Ch10']);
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
    const item = makeItem({ id: 'x', exerciseId: 'devon', protocol: { type: 'test', sets: 1 }, restSec: 0, optional: false, note: '' }, ex('devon'));
    item.sets = tries.map(([w, r]) => ({ done: true, w: { P: w }, r: { P: r } }));
    return { ...workout(id, date, location, 0), kind: 'test', status: 'done', items: [item] };
  };
  const rows = records([t('a', '2026-01-01', 'Dom', [[30, 1], [35, 0]]), t('b', '2026-02-01', 'Dom', [[32, 1]]), t('c', '2026-02-02', 'Krk', [[40, 1]])], exercises);
  assert.deepEqual(rows.map((r) => [r.location, r.best.P!.kg, r.tests, r.best.L]), [['Dom', 32, 2, undefined], ['Krk', 40, 1, undefined]]);
});

test('block report compares maxes before and after, and working weights', () => {
  const t = (id: string, date: string, blockId: string | null, kg: number): Workout => {
    const item = makeItem({ id: 'x', exerciseId: 'pron', protocol: { type: 'test', sets: 1 }, restSec: 0, optional: false, note: '' }, ex('pron'));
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
  assert.deepEqual(kg([a], cur), [['P', 34, 35, 1], ['L', 33, 34, 1]]);
  b.items[0].sets[2].r.L = 4;
  assert.deepEqual(kg([a, b], cur), [['P', 34, 35, 1], ['L', 33, 33, 0]], 'left missed a rep');
  cur.items[0].progression = { on: true, step: 1, sessions: 2 };
  assert.deepEqual(kg([a], cur), [['P', 34, 34, 1], ['L', 33, 33, 1]]);
  assert.deepEqual(kg([a, b], cur), [['P', 34, 35, 2], ['L', 33, 33, 0]]);
  cur.items[0].progression.on = false;
  assert.deepEqual(kg([a, b], cur), []);
  assert.deepEqual(kg([a], { ...cur, location: 'Krk' }, 1), [], 'other pulley');
  const m = workout('m', '2026-01-01', 'Dom', 0, 12), now = workout('n', '2026-01-07', 'Dom', 0);
  for (const s of m.items[1].sets) s.r = { P: 10, L: 9 };
  now.items[1].progression = { on: true, kind: 'weight', step: 0.5, sessions: 1, preset: 'classic' };
  assert.deepEqual(kg([m], now, 1), [['P', 12, 12.5, 1], ['L', 11, 11, 0]], 'the goal of MAX comes from the settings');
  now.items[1].progression = { on: true, step: 0.5, sessions: 1, goal: null };
  assert.deepEqual(kg([m], now, 1), [], 'MAX needs a goal');
  now.items[1].progression = { on: true, step: 0.5, sessions: 1, goal: 10 };
  now.items[1].progression = { on: true, kind: 'weight', step: 0.5, sessions: 1, preset: 'classic' };
  assert.deepEqual(kg([m], now, 1), [['P', 12, 12.5, 1], ['L', 11, 11, 0]]);
});

test('kinds of progression: range then weight, reps, seconds, beating MAX', () => {
  const machine: Exercise = { id: 'm', name: 'M', direction: 'Cup', description: '', perLocation: false, twoHanded: true, step: 1 }, band = { ...machine, weighted: false };
  const make = (p: Protocol, e: Exercise, kind: ProgressionKind, r: number[] | null, date: string, kg?: number): Workout => {
    const plan = setKind({ id: 'p', exerciseId: 'm', protocol: p, restSec: 60, optional: false, note: '', role: 'progress' }, kind, e), item = makeItem(plan, e);
    if (r) item.sets = r.map((n) => ({ done: true, w: kg ? { B: kg } : {}, r: { B: n } }));
    return { id: date, kind: 'training', blockId: null, blockName: '', dayIndex: 0, title: '', date, location: 'Dom', startedAt: 0, status: r ? 'done' : 'active', items: [item] };
  };
  const go = (p: Protocol, e: Exercise, kind: ProgressionKind, r: number[], kg?: number) => {
    const last = make(p, e, kind, r, '2026-01-01', kg), cur = prefill(make(p, e, kind, null, '2026-01-05'), [last], [e]), [s] = suggest([last], cur, cur.items[0], e);
    return [s.from, s.to, s.unit, cur.items[0].sets[0].r.B, cur.items[0].w.B];
  };
  const range: Protocol = { type: 'reps', sets: 3, reps: 8, repsMax: 12 };
  assert.deepEqual(go(range, machine, 'double', [10, 9, 9], 40), [9, 10, 'powt.', 10, 40]);
  assert.deepEqual(go(range, machine, 'double', [12, 12, 12], 40), [40, 41, 'kg', 8, 41]);
  assert.deepEqual(go({ type: 'reps', sets: 3, reps: 15 }, band, 'reps', [17, 17, 17]), [17, 18, 'powt.', 18, undefined]);
  assert.deepEqual(go({ type: 'over', sets: 2, secs: 10 }, band, 'time', [15, 15]), [15, 20, 's', 20, undefined]);
  assert.deepEqual(go({ type: 'over', sets: 2, secs: 10 }, band, 'time', [15]), [15, 15, 's', 15, undefined], 'a set is missing');
  assert.deepEqual(go({ type: 'max', sets: 3 }, band, 'reps', [12, 9, 7]), [28, 29, 'powt.', null, undefined]);
  assert.equal(setKind({ ...make({ type: 'reps', sets: 3, reps: 5 }, machine, 'weight', null, 'x').items[0] }, 'double', machine).protocol.repsMax, 8);
});

test('progression by reserve, in percent rounded to the step', () => {
  const e: Exercise = { id: 'm', name: 'M', direction: 'Cup', description: '', perLocation: false, twoHanded: true, step: 0.5 };
  const plan = setKind({ id: 'p', exerciseId: 'm', protocol: { type: 'reps', sets: 4, reps: 5 }, restSec: 60, optional: false, note: '', role: 'progress' }, 'feel', e);
  const next = (r: number[], effort?: Effort, kg = 34, step = 0.5) => {
    const x = { ...e, step }, base = { kind: 'training' as const, blockId: null, blockName: '', dayIndex: 0, title: '', location: 'Dom', startedAt: 0 };
    const last: Workout = { ...base, id: 'a', date: '2026-01-01', status: 'done', items: [{ ...makeItem(plan, x), effort, sets: r.map((n) => ({ done: true, w: { B: kg }, r: { B: n } })) }] };
    const cur: Workout = { ...base, id: 'b', date: '2026-01-04', status: 'active', items: [makeItem(plan, x)] };
    return suggest([last], cur, cur.items[0], x)[0].to;
  };
  assert.equal(next([5, 5, 5, 5], 'ok'), 35);
  assert.equal(next([5, 5, 5, 5], 'easy'), 36);
  assert.equal(next([5, 5, 5, 5], 'hard'), 34);
  assert.equal(next([5, 5, 5, 5]), 34, 'not rated');
  assert.equal(next([5, 5, 5, 4], 'hard'), 34);
  assert.equal(next([5, 4, 3, 3], 'hard'), 32.5);
  assert.equal(next([5, 5], 'ok'), 34, 'two sets left out');
  assert.equal(next([5, 5, 5, 5], 'pain'), 34);
  assert.equal(next([5, 5, 5, 5], 'ok', 10), 10.5, 'at least one step');
  assert.equal(next([5, 5, 5, 5], 'ok', 100, 5), 105, 'what the machine allows');
});

test('maxes typed in by hand join the tested ones, newest first', () => {
  const e = { ...ex('wrist'), perLocation: false }, list = [maxWorkout(e, '2026-09-01', 'Dom', { P: 30, L: 28 }), maxWorkout(e, '2026-11-01', 'Krk', { P: 34, L: null }), maxWorkout(e, '2026-10-01', 'Dom', { P: 32, L: 29 })];
  const [g] = maxHistory(list, [e]);
  assert.deepEqual(g.entries.map((x) => [x.date, x.kg]), [['2026-11-01', { P: 34 }], ['2026-10-01', { P: 32, L: 29 }], ['2026-09-01', { P: 30, L: 28 }]]);
  assert.deepEqual(g.best, { P: 34, L: 29 });
  assert.equal(maxHistory(list, [{ ...e, perLocation: true }]).length, 2);
  assert.equal(records(list, [e])[0].best.P!.kg, 34);
});

test('rounding of added weight belongs to the progression in the plan', () => {
  const g = { on: true, kind: 'weight' as const, step: 0.5, pct: 2.5, sessions: 1 };
  assert.equal(addKg(34, g), 1);
  assert.equal(addKg(34, { ...g, round: 5 }), 5);
  assert.equal(addKg(34, { ...g, round: 0.25 }), 0.75);
});

test('starting weight from the plan: a share of the max or kilograms, only for the first time in the plan', () => {
  const press: Exercise = { ...exercises[0], id: 'press', name: 'Press', direction: 'Cup', perLocation: false, twoHanded: false }, belt: Exercise = { ...press, id: 'belt', name: 'Belt', testable: true };
  const list = [press, belt], plan = { id: 'p', exerciseId: 'press', protocol: { type: 'reps' as const, sets: 3, reps: 5 }, restSec: 60, optional: false, note: '', start: { pct: 80 } };
  const base = { kind: 'training' as const, blockName: '', dayIndex: 0, title: '', location: 'Dom', startedAt: 1, finishedAt: 1, status: 'done' as const };
  const tested: Workout = { ...maxWorkout(press, '2026-01-01', 'Dom', { P: 41, L: 38 }), id: 't' };
  const now = (id: string, blockId: string, date: string, start: PlanItem['start'] = plan.start): Workout => ({ ...base, id, blockId, date, items: [makeItem({ ...plan, start }, press)] });
  const done = (w: Workout, kg: number): Workout => ({ ...w, items: w.items.map((i) => ({ ...i, sets: i.sets.map((x) => ({ ...x, done: true, r: { P: 5, L: 5 }, w: { P: kg, L: kg } })) })) });
  const old = done(now('o', 'before', '2026-01-02'), 20), first = now('a', 'b', '2026-01-05');
  assert.deepEqual(prefill(first, [tested, old], list).items[0].w, { P: 33, L: 30.5 }, 'over the history of the previous plan');
  assert.deepEqual(prefill(now('a', 'b', '2026-01-05', { kg: { P: 25 } }), [tested, old], list).items[0].w, { P: 25, L: 20.5 }, 'the hand without a start goes on');
  assert.deepEqual(prefill(first, [old], list).items[0].w, { P: 20.5, L: 20.5 }, 'no max: on from the last time');
  assert.deepEqual(prefill(now('c', 'b', '2026-01-08'), [tested, old, done(first, 34)], list).items[0].w, { P: 35, L: 35 }, 'then the progression, already taken');
  const m = maxFor([tested], press, list, 'Dom', '2026-02-01')!;
  assert.equal(pctOf(34, m.kg.P), 83);
  assert.equal(maxFor([tested], belt, list, 'Dom', '2026-02-01'), null, 'a max belongs to one exercise');
  assert.equal(maxFor([tested], press, list, 'Dom', '2025-12-01'), null, 'a later test does not count');
});

test('a weight is proposed the first time also without a setting in the plan', () => {
  const press: Exercise = { ...exercises[0], id: 'press', name: 'Press', direction: 'Cup', perLocation: true, twoHanded: false }, belt: Exercise = { ...press, id: 'belt', name: 'Belt', perLocation: false, testable: true };
  const list = [press, belt], sets = (reps: number) => ({ type: 'reps' as const, sets: 3, reps });
  const make = (id: string, date: string, reps: number, kg?: number, location = 'Dom'): Workout => {
    const i = makeItem({ id: 'p', exerciseId: 'press', protocol: sets(reps), restSec: 60, optional: false, note: '' }, press);
    return { id, kind: 'training', blockId: 'b', blockName: '', dayIndex: 0, title: '', date, location, startedAt: 1, finishedAt: 1, status: 'done', items: [kg ? { ...i, sets: i.sets.map((x) => ({ ...x, done: true, r: { P: reps, L: reps }, w: { P: kg, L: kg } })) } : i] };
  };
  const max = (ex: Exercise, kg: number, place = 'Dom'): Workout => ({ ...maxWorkout(ex, '2026-01-01', place, { P: kg, L: kg }), id: `t-${ex.id}` });
  const cur = make('c', '2026-02-01', 5), see = (all: Workout[]) => { const f = firstWeight(all, cur, cur.items[0], list); return f && [f.kg.P, f.pct, prefill(cur, all, list).items[0].w.P]; };
  assert.equal(see([]), null, 'nothing to count from');
  assert.deepEqual(see([max(press, 40), max(belt, 60)]), [32, 80, 32]);
  assert.equal(see([max(belt, 60)]), null, 'another lift');
  assert.equal(see([max(press, 40, 'Krk')]), null, 'another pulley');
  assert.equal(see([make('o', '2026-01-10', 10, 30, 'Krk')]), null, 'sets on another pulley');
  assert.deepEqual(see([make('o', '2026-01-10', 10, 30), max(belt, 60)]), [32, 80, 32], 'estimated from sets of 10');
  assert.equal(see([make('o', '2026-01-10', 5, 30), max(press, 40)]), null, 'done before: the last weight and the progression');
});

test('warm-up is kept for the history and counted nowhere', () => {
  const w = workout('a', '2026-01-01', 'Dom', 1, 20), warm = [{ n: 1, reps: 3, w: { P: 95, L: 94 } }, { n: 0, reps: 5, w: { P: 90, L: 89 } }];
  const with_ = { ...w, items: w.items.map((i, k) => (k ? i : { ...i, warm })) }, cur = workout('b', '2026-01-05', 'Dom', 1);
  assert.equal(warmText(with_.items[0]), 'P 90/95 · L 89/94 kg');
  assert.equal(warmText(w.items[0]), '');
  assert.equal(summary(with_.items[0]), summary(w.items[0]));
  assert.deepEqual(prefill(cur, [with_], exercises).items[0].w, prefill(cur, [w], exercises).items[0].w);
  assert.deepEqual(suggest([with_], cur, cur.items[0]), suggest([w], cur, cur.items[0]));
  assert.deepEqual(records([with_], exercises), records([w], exercises));
  assert.deepEqual(adherence([with_]), adherence([w]));
});

test('the newest note of an exercise is there for the next time', () => {
  const all = [workout('a', '2026-01-01', 'Dom', 0, 20), workout('b', '2026-01-05', 'Krk', 0, 30), workout('c', '2026-01-08', 'Dom', 0, 30)], cur = workout('d', '2026-01-10', 'Dom', 0), id = cur.items[0].exerciseId;
  assert.equal(lastNote(all, cur, id), undefined);
  all[0].items[0].log = 'stara'; all[1].items[0].log = ' chwyt niżej '; all[2].items[0].log = ' ';
  assert.deepEqual(lastNote(all, cur, id), { date: '2026-01-05', text: 'chwyt niżej' });
  assert.equal(lastNote(all, all[1], id)!.text, 'stara', 'own and later notes do not count');
  assert.equal(lastNote(all, cur, cur.items[1].exerciseId), undefined);
});

test('the weight of a training is compared with a max from the same equipment', () => {
  const pull: Exercise = { ...exercises[0], id: 'pull', name: 'Pull', perLocation: true, twoHanded: false }, list = [pull];
  const item = (protocol: Protocol, kg: number, r: number, effort?: Effort) => ({ ...makeItem({ id: 'p', exerciseId: 'pull', protocol, restSec: 60, optional: false, note: '' }, pull), effort, sets: [{ done: true, r: { P: r, L: r }, w: { P: kg, L: kg - 5 } }] });
  const at = (id: string, date: string, location: string, items: Workout['items'] = []): Workout => ({ id, kind: 'training', blockId: null, blockName: '', dayIndex: null, title: '', date, location, startedAt: 0, finishedAt: 0, status: 'done', items });
  const five: Protocol = { type: 'reps', sets: 1, reps: 5 }, cur = at('now', '2026-02-01', 'Dom'), away: Workout = { ...maxWorkout(pull, '2026-01-10', 'Krk', { P: 44, L: 40 }), id: 'k' };
  assert.equal(trainMax([], cur, pull, list), null);
  const krk = trainMax([away, at('a', '2026-01-20', 'Dom', [item(five, 30, 5)])], cur, pull, list)!;
  assert.deepEqual([krk.from, krk.place, krk.kg.P], ['away', 'Krk', 44], 'a real test goes before a count from sets');
  const home = trainMax([at('a', '2026-01-20', 'Dom', [item(five, 30, 5)]), at('b', '2026-01-21', 'Krk', [item(five, 60, 5)])], cur, pull, list)!;
  assert.deepEqual([home.from, home.kg], ['sets', { P: 35, L: 29.2 }]);
  assert.equal(trainMax([at('a', '2026-01-20', 'Dom', [item(five, 30, 5, 'easy')])], cur, pull, list)!.kg.P, 38, 'reps in reserve count');
  assert.equal(trainMax([at('a', '2026-01-20', 'Dom', [item({ type: 'max', sets: 1 }, 15, 40), item({ type: 'iso', sets: 1, secs: 8 }, 10, 8)])], cur, pull, list), null, 'long sets and holds tell nothing');
  assert.equal(trainMax([at('a', '2025-11-01', 'Dom', [item(five, 30, 5)])], cur, pull, list), null, 'too old');
  assert.equal(trainMax([{ ...away, location: 'Dom' }, at('a', '2026-01-20', 'Dom', [item(five, 30, 5)])], cur, pull, list)!.from, 'test');
  const free = { ...pull, perLocation: false }, any = trainMax([away], cur, free, [free])!;
  assert.deepEqual([any.from, any.place, any.kg.P], ['test', '', 44], 'the place is not told where it does not matter');
});
