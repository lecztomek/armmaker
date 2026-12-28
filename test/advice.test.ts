import test from 'node:test';
import assert from 'node:assert/strict';
import { testAdvice } from '../src/advice.ts';
import { addDays, makeItem } from '../src/logic.ts';
import { starterPlan } from '../src/seed.ts';
import type { Exercise, Workout } from '../src/types.ts';

const { block, exercises: base } = starterPlan(0); // priorities: Pronacja, backpressure, cup; 36 trainings
const max = (id: string, direction: string): Exercise => ({ id, name: id, direction, description: '', perLocation: false, twoHanded: false, step: 0.5 });
const exercises = [...base, max('pronMax', 'Pronacja'), max('sideMax', 'Side pressure')];
let n = 0;
const tested = (id: string, date: string, P: number, L: number): Workout => {
  const item = makeItem({ id: 'x', exerciseId: id, protocol: { type: 'test', sets: 1 }, restSec: 0, optional: false, intensity: '', note: '' }, exercises.find((e) => e.id === id)!);
  item.sets = [{ done: true, w: { P, L }, r: { P: 1, L: 1 } }, { done: true, w: { P: P + 5 }, r: { P: 0 } }];
  return { id: `t${n++}`, kind: 'test', blockId: null, blockName: '', dayIndex: null, title: '', date, location: 'Dom', startedAt: n, status: 'done', items: [item] };
};
const trained = (date: string, day: number, kg: number): Workout => {
  const items = block.days[day].items.map((i) => makeItem(i, exercises.find((e) => e.id === i.exerciseId)!));
  for (const i of items) for (const s of i.sets) { s.done = true; s.w = { P: kg, L: kg, B: kg }; }
  return { id: `w${n++}`, kind: 'training', blockId: block.id, blockName: '', dayIndex: day, title: '', date, location: 'Dom', startedAt: n, status: 'done', items };
};
const get = (ws: Workout[], now: string, id: string, b = block) => testAdvice(ws, b, exercises, now).find((a) => a.exercise.id === id);

test('priorities without any max are proposed with a lift from the block', () => {
  const a = testAdvice([tested('pronMax', '2025-12-30', 36, 32)], block, exercises, '2026-01-01');
  assert.deepEqual(a.filter((x) => x.level === 'due').map((x) => x.exercise.id).sort(), ['devon', 'wrist']);
});

test('a fresh baseline waits for the middle of the block, an old one is due', () => {
  const fresh = get([tested('pronMax', '2025-12-30', 36, 32), trained('2026-01-01', 1, 30)], '2026-01-02', 'pronMax')!;
  assert.equal(fresh.level, 'later');
  assert.equal(fresh.from, addDays('2026-01-02', Math.ceil((17 / 4) * 6)));
  assert.equal(get([tested('pronMax', '2025-10-01', 36, 32), trained('2026-01-01', 1, 30)], '2026-01-02', 'pronMax')!.level, 'due');
});

test('higher working weights raise the goal; rest and sparring move the date', () => {
  const ws = [tested('pronMax', '2025-12-30', 36, 32), trained('2026-01-01', 0, 20), trained('2026-02-01', 0, 21.4)];
  const a = get(ws, '2026-02-02', 'pronMax')!;
  assert.equal(a.level, 'optional');
  assert.equal(a.from, '2026-02-04', 'two full days off');
  assert.deepEqual(a.last!.targets, [{ hand: 'P', last: 36, target: 38.5 }, { hand: 'L', last: 32, target: 34 }]);
  const sparring: Workout = { ...trained('2026-02-02', 0, 1), kind: 'sparring', items: [], recoveryDays: 4 };
  assert.equal(get([...ws, sparring], '2026-02-02', 'pronMax')!.from, '2026-02-07');
});

test('end of block: priorities are due, others optional, just tested ones are left alone', () => {
  const short = { ...block, length: 2 };
  const ws = [tested('pronMax', '2025-12-30', 36, 32), tested('sideMax', '2025-12-30', 35, 32), trained('2026-01-01', 1, 30), trained('2026-01-20', 1, 30)];
  assert.equal(get(ws, '2026-01-25', 'pronMax', short)!.level, 'due');
  assert.equal(get(ws, '2026-01-25', 'sideMax', short)!.level, 'optional');
  assert.deepEqual(get(ws, '2026-01-25', 'pronMax', short)!.last!.targets.map((t) => t.target), [36.5, 32.5]);
  assert.equal(get([...ws, tested('pronMax', '2026-01-24', 38, 33)], '2026-01-25', 'pronMax', short)!.level, 'later');
});
