import test from 'node:test';
import assert from 'node:assert/strict';
import { planSpan, proposal, withLength } from '../src/length.ts';
import { addDays, blockWorkouts } from '../src/logic.ts';
import type { PlanResult } from '../src/insight.ts';
import type { Block, Workout } from '../src/types.ts';

const b = { id: 'b', name: 'B', status: 'active', startedAt: '2026-01-01', weeks: 8, days: [], pos: 0, order: 1, priorities: '' } as Block;
const res = (more: Partial<PlanResult>) => ({ grade: 'good', sure: 3, fresh: 0.02, kept: 0.9, ...more }) as PlanResult;
const ask = (day: number, more: Partial<PlanResult>, block = b) => { const now = addDays('2026-01-01', day), p = proposal(block, planSpan([], block, now)!, res(more), now); return p && [p.kind, p.weeks]; };

test('where the plan is', () => {
  const s = planSpan([], b, '2026-01-20')!;
  assert.deepEqual([s.week, s.end, s.left], [3, '2026-02-25', 36]);
  assert.equal(planSpan([], { ...b, status: 'planned' }, '2026-01-20'), null);
  const ws = [{ blockId: 'b', kind: 'training', status: 'done', date: '2026-01-08' } as Workout];
  assert.equal(blockWorkouts(ws, b).length, 1);
  assert.equal(planSpan(ws, b, '2026-01-20')!.from, '2026-01-08', 'from the first training');
});
test('longer only near the end and while it still grows', () => {
  assert.equal(ask(28, {}), null);
  assert.deepEqual(ask(45, {}), ['longer', 10]);
  assert.equal(ask(45, { fresh: 0 }), null);
  assert.equal(ask(45, { sure: 2 }), null);
  assert.deepEqual(ask(60, {}), ['longer', 11]);
  assert.equal(ask(105, {}, { ...b, weeks: 16 }), null, 'never above 16');
});
test('shorter when it does not work although it is done', () => {
  assert.deepEqual(ask(24, { grade: 'stuck', fresh: 0 }), ['shorter', 5]);
  assert.deepEqual(ask(24, { grade: 'mixed', fresh: 0 }), ['shorter', 5]);
  assert.equal(ask(24, { grade: 'mixed', fresh: 0.02 }), null);
  assert.equal(ask(24, { grade: 'down', kept: 0.5 }), null, 'then regularity first');
  assert.equal(ask(24, { grade: 'stuck', sure: 2 }), null);
  assert.equal(ask(45, { grade: 'stuck' }), null, 'nearly over anyway');
});
test('the oldest plans hold a number under length', () => {
  const old = { ...b, weeks: undefined, length: 24 } as Block;
  assert.deepEqual(ask(45, {}, old), ['longer', 10]);
  assert.equal(withLength(old, 10, '2026-02-01').lengths!.length, 1);
});
test('over, and quiet after an answer', () => {
  assert.deepEqual(ask(60, { grade: 'stuck' }), ['over', 11]);
  const kept = withLength(b, 8, addDays('2026-01-01', 45));
  assert.equal(ask(50, {}, kept), null);
  assert.deepEqual(ask(55, {}, kept), ['longer', 10]);
});
