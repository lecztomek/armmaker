import test from 'node:test';
import assert from 'node:assert/strict';
import { guessTests, planTests, testAdvice, uncovered } from '../src/advice.ts';
import { addDays, makeItem } from '../src/logic.ts';
import { starterPlan } from '../src/seed.ts';
import type { Exercise, Workout } from '../src/types.ts';

const { block, exercises: base } = starterPlan(0); // priorities: Pronacja, back drag, cup
const max = (id: string, direction: string): Exercise => ({ id, name: id, direction, description: '', perLocation: false, twoHanded: false, step: 0.5 });
const exercises = [...base, max('pronMax', 'Pronacja'), max('sideMax', 'Side pressure')];
let n = 0;
const tested = (id: string, date: string, P: number, L: number): Workout => {
  const item = makeItem({ id: 'x', exerciseId: id, protocol: { type: 'test', sets: 1 }, restSec: 0, optional: false, note: '' }, exercises.find((e) => e.id === id)!);
  item.sets = [{ done: true, w: { P, L }, r: { P: 1, L: 1 } }, { done: true, w: { P: P + 5 }, r: { P: 0 } }];
  return { id: `t${n++}`, kind: 'test', blockId: null, blockName: '', dayIndex: null, title: '', date, location: 'Dom', startedAt: n, status: 'done', items: [item] };
};
const trained = (date: string, day: number, kg: number): Workout => {
  const items = block.days[day].items.map((i) => makeItem(i, exercises.find((e) => e.id === i.exerciseId)!));
  for (const i of items) for (const s of i.sets) { s.done = true; s.w = { P: kg, L: kg, B: kg }; }
  return { id: `w${n++}`, kind: 'training', blockId: block.id, blockName: '', dayIndex: day, title: '', date, location: 'Dom', startedAt: n, status: 'done', items };
};
const get = (ws: Workout[], now: string, id: string, b = block) => testAdvice(ws, b, exercises, now).find((a) => a.exercise.id === id);

test('only exercises marked for tests are proposed, also ones outside the plan', () => {
  const ws = [tested('pronMax', '2025-12-30', 50, 45)], due = (list: Exercise[]) => testAdvice(ws, block, list, '2026-01-01').filter((x) => x.level === 'due').map((x) => x.exercise.id);
  assert.deepEqual(due(exercises), [], 'nothing marked, nothing guessed');
  const other = { ...max('cupBelt', 'Cup'), testable: true };
  assert.deepEqual(due([...exercises, other]), ['cupBelt']);
  assert.equal(testAdvice(ws, block, exercises.map((e) => (e.id === 'pronMax' ? { ...e, testable: false } : e)), '2026-06-01').length, 0, 'unmarked although tested once');
});

test('a fresh baseline waits 8 weeks, an old one is due', () => {
  const fresh = get([tested('pronMax', '2025-12-30', 50, 45), trained('2026-01-01', 1, 30)], '2026-01-02', 'pronMax')!;
  assert.equal(fresh.level, 'later');
  assert.equal(fresh.from, addDays('2025-12-30', 56));
  assert.equal(get([tested('pronMax', '2025-10-01', 50, 45), trained('2026-01-01', 1, 30)], '2026-01-02', 'pronMax')!.level, 'due');
});

test('higher working weights raise the goal; rest and sparring move the date', () => {
  const ws = [tested('pronMax', '2025-12-30', 50, 45), trained('2026-01-01', 0, 20), trained('2026-02-01', 0, 21.4)];
  const a = get(ws, '2026-02-02', 'pronMax')!;
  assert.equal(a.level, 'optional');
  assert.equal(a.from, '2026-02-04', 'two full days off');
  assert.deepEqual(a.last!.targets, [{ hand: 'P', last: 50, target: 53 }, { hand: 'L', last: 45, target: 48 }]);
  const sparring: Workout = { ...trained('2026-02-02', 0, 1), kind: 'sparring', items: [], recoveryDays: 4 };
  assert.equal(get([...ws, sparring], '2026-02-02', 'pronMax')!.from, '2026-02-07');
});

test('every 8 weeks priorities are due, the others only for control after 12', () => {
  const ws = [tested('pronMax', '2025-12-30', 50, 45), tested('sideMax', '2025-12-30', 48, 44), trained('2026-01-01', 1, 30), trained('2026-02-20', 1, 30)];
  assert.equal(get(ws, '2026-02-23', 'pronMax')!.level, 'later');
  assert.equal(get(ws, '2026-02-24', 'pronMax')!.level, 'due');
  assert.equal(get(ws, '2026-02-24', 'sideMax')!.level, 'later');
  assert.equal(get(ws, '2026-03-24', 'sideMax')!.level, 'optional');
  assert.deepEqual(get(ws, '2026-02-24', 'pronMax')!.last!.targets.map((t) => t.target), [50.5, 45.5]);
  assert.equal(get([...ws, tested('pronMax', '2026-02-24', 52, 46)], '2026-02-25', 'pronMax')!.level, 'later');
});

test('a plan with its own tests asks only for them, also outside the plan', () => {
  const ws = [tested('pronMax', '2025-12-30', 50, 45)], cup: Exercise = { ...exercises.find((e) => e.direction === 'Cup')!, id: 'cupX', name: 'Cup X' }, all = [...exercises, cup];
  assert.deepEqual(guessTests(ws, block, exercises).map((e) => e.id), ['pronMax']);
  const own = { ...block, tests: ['cupX', 'gone'] };
  assert.deepEqual(planTests(own, all).map((e) => e.id), ['cupX']);
  assert.deepEqual(testAdvice(ws, own, all, '2026-06-01').map((x) => [x.exercise.id, x.level]), [['cupX', 'due']]);
  assert.ok(!uncovered(own, all).includes('Cup') && uncovered(own, all).includes('Pronacja'));
});
