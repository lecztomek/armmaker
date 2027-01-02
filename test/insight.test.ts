import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Block, Exercise, PlanItem, Workout } from '../src/types.ts';
import { allSeries, at, forecast, phases } from '../src/forecast.ts';
import { builders, builtPace, confirmed, drift, estimateMax, estimateTrack, firstLook, lifts, planResults, reality, weekly } from '../src/insight.ts';
import { addDays, makeItem, maxWorkout } from '../src/logic.ts';

const ex = (id: string, direction: string): Exercise => ({ id, name: id, direction, twoHanded: false, perLocation: false, step: 1, types: [], description: '', archived: false }) as unknown as Exercise;
const exercises = [ex('curl', 'Cup'), ex('pron', 'Pronacja'), ex('pronMax', 'Pronacja')];
const item = (exerciseId: string, sets: number, reps: number): PlanItem => ({ id: exerciseId, exerciseId, protocol: { type: 'reps', sets, reps, repsMax: null, secs: null }, restSec: 180, optional: false, note: '' }) as PlanItem;
const plan: Block = { id: 'b', name: 'A', priorities: 'Cup', pos: 0, order: 1, status: 'active', startedAt: '2026-10-05', days: [{ id: '1', name: 'x', rest: false, items: [item('curl', 4, 5), item('pron', 2, 10)] }, { id: '2', name: '', rest: true, items: [] }] } as unknown as Block;
/** Every second day; the second exercise is always skipped. */
const training = (n: number, kg: number): Workout => ({ id: `w${n}`, kind: 'training', blockId: 'b', blockName: 'A', dayIndex: 0, title: 'x', date: addDays('2026-10-05', n * 2), location: 'Dom', startedAt: n, finishedAt: n, status: 'done', items: plan.days[0].items.map((p, k) => {
  const i = makeItem(p, exercises[k]);
  return k ? { ...i, skipped: true } : { ...i, sets: i.sets.map(() => ({ done: true, r: { P: 5, L: 5 }, w: { P: kg, L: kg } })) };
}) });
const ws = Array.from({ length: 12 }, (_, n) => training(n, 40 + Math.floor(n / 3) * 2)), now = '2026-10-28', ph = phases(ws, [plan], exercises, now);

test('sets are counted by week and kind next to what the plan defines', () => {
  const w = weekly(ws, [plan], exercises, ph, now);
  assert.equal(w[0].from, '2026-10-05');
  assert.deepEqual(w[0].split, { strength: 16, mass: 0, endurance: 0 });
  assert.equal(w[0].target, 21);
});
test('the drift from the definition is found', () => {
  const r = reality(plan, ws, exercises, ph[0], now)!;
  assert.deepEqual(r.trainings, { done: 12, planned: 12 });
  assert.deepEqual(r.sets, { done: 48, planned: 72 });
  assert.deepEqual(r.exercises.map((e) => [e.key, e.done, e.planned]), [['pron', 0, 24], ['curl', 48, 48]]);
  assert.match(drift(r).join(' '), /pron.*siłę to 100% pracy, a w planie 67%/);
});
test('a plan that develops what it should is rated good, one that stalls is not', () => {
  const rate = (list: Workout[]) => planResults(list, [plan], exercises, ph, lifts(list, exercises), allSeries(list, exercises), now)[0];
  assert.equal(rate(ws).grade, 'good');
  assert.equal(Math.round(rate(ws).gain!), 15);
  assert.equal(rate(ws.map((_, n) => training(n, 40))).grade, 'stuck');
  assert.equal(rate(ws.slice(0, 2)).grade, 'wait');
});
test('working sets since the last test move the estimated max and its forecast', () => {
  const at = (id: string) => { const list = [...ws, maxWorkout(exercises.find((e) => e.id === id)!, '2026-10-05', 'Dom', { P: 60, L: 60 })]; return { s: allSeries(list, exercises).find((x) => x.kind === 'max')!, l: lifts(list, exercises) }; };
  const same = at('curl'), e = estimateMax(same.s, 'P', same.l, now)!;
  assert.ok(e.same && e.y > 62 && e.y <= 67.2, String(e.y));
  assert.equal(estimateMax(at('pron').s, 'P', at('pron').l, now), null);
  const f = forecast(same.s, 'P', [{ ...ph[0], to: '2026-12-01' }], now, e)!;
  assert.equal(f.points[0].mid, 60);
  assert.equal(f.points[1].mid, e.y);
  assert.ok(f.points.at(-1)!.mid > e.y);
});

test('a max nobody trains moves with lifts for the same muscles, wherever they are filed', () => {
  const muscles = { main: ['Zginacze nadgarstka'], secondary: [] }, list = [{ ...exercises[0], ...muscles }, exercises[1], { ...ex('cupMax', 'Inne'), ...muscles }, ex('row', 'Plecy')] as Exercise[];
  const all = [...ws, maxWorkout(list[2], '2026-10-05', 'Dom', { P: 60, L: 60 }), maxWorkout(list[3], '2026-10-05', 'Dom', { P: 80, L: 80 })], l = lifts(all, list), s = (id: string) => allSeries(all, list).find((x) => x.kind === 'max' && x.exerciseId === id)!;
  const e = estimateTrack(s('cupMax'), 'P', l, now)!;
  assert.equal(e.same, false);
  assert.equal(e.from[0].part, 0.5);
  assert.ok(Math.abs(e.y - 60 * (1 + e.from[0].gain / 2)) < 0.01, String(e.y));
  assert.ok(e.from[0].gain > 0);
  assert.equal(estimateMax(s('row'), 'P', l, now), null, 'other muscles say nothing');
  const planned = { ...plan, tests: ['cupMax', 'row'] }, l2 = lifts(all, list, [planned]), full = estimateTrack(s('cupMax'), 'P', l2, now)!;
  assert.ok(Math.abs(full.y - 60 * (1 + e.from[0].gain)) < 0.01, 'the plan is measured by it: it grows like the plan');
  assert.deepEqual([full.same, full.from[0].part, full.from[0].own], [false, 1, false]);
  assert.equal(estimateMax(s('row'), 'P', l2, now), null, 'pinned, but nothing trains it');
  const by = (b: Block) => builders(s('cupMax'), b, list, l2, now);
  assert.deepEqual([by(planned)[0].part, by(planned)[0].share, builtPace(by(planned))! / builtPace(by(plan))!].map((x) => Math.round(x * 100) / 100), [1, 1, 2]);
  const lo = (same: boolean) => at(forecast(s('cupMax'), 'P', [], now, { ...full, same })!, addDays(now, 56))!;
  assert.ok(Math.abs(lo(true).lo - lo(false).lo - (full.y - 60) / 2) < 0.01 && lo(true).mid === lo(false).mid);
});

test('what is trained drives the forecast of a max', () => {
  const cup = { main: ['Zginacze nadgarstka'], secondary: [] }, list = [{ ...exercises[0], ...cup }, exercises[1], { ...ex('cupMax', 'Inne'), ...cup }, ex('row', 'Plecy')] as Exercise[];
  const run = (kg: (n: number) => number, id = 'cupMax') => {
    const all = [...Array.from({ length: 12 }, (_, n) => training(n, kg(n))), maxWorkout(list.find((e) => e.id === id)!, '2026-10-20', 'Dom', { P: 60, L: 60 })], s = allSeries(all, list).find((x) => x.kind === 'max')!;
    const by = builders(s, plan, list, lifts(all, list), now), pace = builtPace(by), f = forecast(s, 'P', phases(all, [plan], list, now), now, null, null, pace)!;
    return { by, pace, then: at(f, addDays(now, 56))!.mid, basis: f.basis };
  };
  const grows = run((n) => 40 + n * 0.3), stands = run(() => 40);
  assert.deepEqual(grows.by.map((b) => [b.id, b.part, b.share]), [['curl', 0.5, 1]]);
  assert.ok(grows.by[0].growth! > 0.05 && Math.abs(grows.pace! - grows.by[0].growth! / 2) < 1e-9);
  assert.ok(grows.then > stands.then + 1, `${grows.then} ${stands.then}`);
  assert.equal(grows.basis, 'lifts');
  assert.deepEqual(run(() => 40, 'row').by, [], 'nothing in the plan trains it');
  assert.equal(run(() => 40, 'curl').by[0].same, true);
});

test('a test confirms or corrects what the trainings promised', () => {
  const run = (kg: number) => { const all = [...ws, maxWorkout(exercises[0], '2026-10-05', 'Dom', { P: 60 }), maxWorkout(exercises[0], '2026-10-29', 'Dom', { P: kg })]; return confirmed(allSeries(all, exercises).find((x) => x.kind === 'max')!, 'P', lifts(all, exercises))!; };
  const c = run(64);
  assert.ok(c.expected > 62 && c.expected <= 67.2, String(c.expected));
  assert.deepEqual([c.verdict, run(50).verdict, run(80).verdict], ['as', 'less', 'more']);
});

test('trainings in another place move the max of the same exercise', () => {
  const list = exercises.map((e) => ({ ...e, perLocation: true })), all = [...Array.from({ length: 12 }, (_, n) => ({ ...training(n, 40 + n * 0.5), location: 'Dom' })), maxWorkout(list[0], '2026-10-05', 'Krk', { P: 60, L: 60 })];
  const e = estimateMax(allSeries(all, list).find((x) => x.kind === 'max')!, 'P', lifts(all, list), now)!;
  assert.equal(e.same, true);
  assert.ok(e.y > 60, String(e.y));
});
test('the lifts a plan is measured by decide about it, also from outside the plan', () => {
  const list = [...exercises, { ...ex('row', 'Plecy') }], rate = (tests: string[], more: Workout[] = []) => { const all = [...ws, ...more]; return planResults(all, [{ ...plan, tests }], list, ph, lifts(all, list), allSeries(all, list), now)[0]; };
  const max = (id: string, date: string, kg: number) => maxWorkout(list.find((e) => e.id === id)!, date, 'Dom', { P: kg, L: kg });
  const row = rate(['row'], [max('row', '2026-10-01', 80), max('row', '2026-10-27', 84)]);
  assert.deepEqual([row.measures[0].tested, Math.round(row.gain! * 10) / 10, row.measures[0].hands[0]], [true, 5, { hand: 'P', was: 80, is: 84 }]);
  const guess = rate(['curl'], [max('curl', '2026-10-05', 60)]);
  assert.equal(guess.measures[0].tested, false);
  assert.ok(guess.gain! > 3);
  const still = rate(['row'], [max('row', '2026-10-01', 80)]);
  assert.deepEqual([still.measures[0].pct, still.gain, still.grade], [null, null, 'wait'], 'an old max and no work for it tell nothing');
  assert.ok(rate(['curl']).measures[0].pct! > 5, 'never tested: its working sets');
});
test('a plan is rated from the second training on', () => {
  const max = maxWorkout(exercises.find((e) => e.id === 'curl')!, '2026-10-04', 'Dom', { P: 60, L: 60 }), rate = (kg: number[], tests: string[] = []) => {
    const list = [...kg.map((k, n) => training(n, k)), max], day = kg.map((_, n) => training(n, 1).date).at(-1)!, own = [{ ...plan, tests }], p = phases(list, own, exercises, day);
    return planResults(list, own, exercises, p, lifts(list, exercises), allSeries(list, exercises), day)[0];
  };
  for (const tests of [[], ['curl']]) {
    const good = rate([40, 40, 41, 41, 42, 42], tests);
    assert.deepEqual([good.early, good.grade], [true, 'good'], tests.join());
    assert.equal(rate([40, 40, 40, 40, 40, 40], tests).grade, 'wait');
    assert.equal(rate([40, 40, 38, 38, 38, 38], tests).grade, 'mixed', 'no failure yet');
    assert.deepEqual([rate([40], tests).sure, rate([40, 40], tests).sure, rate([40, 40], tests).grade], [0, 1, 'wait']);
    const second = rate([40, 41], tests);
    assert.deepEqual([second.sure, second.grade, good.sure], [1, 'good', 2]);
  }
});
test('the way to a goal is known from the second training after a test; very long sets say nothing', () => {
  const max = maxWorkout(exercises[0], '2026-10-01', 'Dom', { P: 50, L: 45 });
  const set = (n: number, day: string, kg: number, reps: number): Workout => { const w = training(n, kg); return { ...w, date: day, items: w.items.filter((i) => i.exerciseId === 'curl').map((i) => ({ ...i, sets: i.sets.map((x) => ({ ...x, r: { P: reps, L: reps } })) })) }; };
  const look = (list: Workout[], day: string) => { const all = [max, ...list], s = allSeries(all, exercises).find((x) => x.kind === 'max')!, l = lifts(all, exercises); return [firstLook(s, 'P', l, day), estimateMax(s, 'P', l, day)]; };
  const two = [set(1, '2026-10-03', 40, 5), set(2, '2026-10-08', 41, 5)], [early, sure] = look(two, '2026-10-09');
  assert.ok(Math.abs(early!.y - 51.25) < 0.01);
  assert.equal(sure, null, 'too rough for a forecast');
  assert.equal(look(two.slice(0, 1), '2026-10-04')[0], null);
  assert.equal(look([set(1, '2026-10-03', 15, 40), set(2, '2026-10-08', 20, 14)], '2026-10-09')[0], null, '40 repetitions are no measure of a max');
});
