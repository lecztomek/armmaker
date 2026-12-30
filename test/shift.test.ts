import test from 'node:test';
import assert from 'node:assert/strict';
import type { RatioView } from '../src/ratios.ts';
import { focusShift } from '../src/shift.ts';
import type { Block, Exercise } from '../src/types.ts';

const ex = (id: string, direction: string): Exercise => ({ id, name: id, direction, description: '', perLocation: false, twoHanded: true, step: 0.5 });
const pron = ex('pron', 'Pronacja'), cup = ex('cup', 'Cup'), side = ex('side', 'Side pressure'), all = [pron, cup, side];
const b = { id: 'b', name: 'B', priorities: 'Cup', order: 1, pos: 0, status: 'active', days: [{ id: 'd', name: '', rest: false, items: [{ id: 'i', exerciseId: 'cup', protocol: { type: 'reps', sets: 3, reps: 5 }, restSec: 1, optional: false, note: '', role: 'progress' }, { id: 'j', exerciseId: 'side', protocol: { type: 'reps', sets: 3, reps: 5 }, restSec: 1, optional: false, note: '', role: 'progress' }] }, ...[1, 2, 3].map((n) => ({ id: `r${n}`, name: '', rest: true, items: [] }))] } as Block;
const view = (e: Exercise, pct: number, was = pct, day = '2026-01-01') => ({ exercise: e, target: 100, hands: [{ hand: 'B', pct, gap: pct - 100, missing: null, history: [{ date: day, pct: was }] }] }) as unknown as RatioView;
const now = '2026-03-01', span = (week: number, left: number) => ({ from: '2026-01-10', end: '', weeks: 8, week, left });
const see = (list: RatioView[], week = 6, left = 20, verdict: 'good' | 'stuck' = 'stuck', block = b) => focusShift(block, all, { base: pron, list }, span(week, left), verdict, now);

test('another weak link is told when the plan no longer works or ends', () => {
  const list = [view(cup, 99), view(side, 85)];
  assert.deepEqual([see(list)!.weak.exercise.id, see(list)!.why], ['side', 'stopped']);
  assert.equal(see(list, 6, 20, 'good'), null, 'the plan works: no jumping');
  assert.equal(see(list, 7, 10, 'good')!.why, 'ending');
  assert.equal(see(list, 3), null, 'too early');
});
test('small, fresh or already trained differences are not enough', () => {
  assert.equal(see([view(cup, 99), view(side, 94)]), null, 'too small');
  assert.equal(see([view(cup, 85), view(side, 99)]), null, 'the plan works on it');
  assert.equal(see([view(cup, 87), view(side, 85)]), null, 'hardly worse than what is trained');
  assert.equal(see([view(cup, 99), view(side, 85, 99)]), null, 'was fine two weeks ago');
  assert.equal(see([view(cup, 99), view(side, 85, 85, '2026-02-25')]), null, 'known for a few days');
});
test('turned down: quiet for four weeks', () => {
  const list = [view(cup, 99), view(side, 85)];
  assert.equal(see(list, 6, 20, 'stuck', { ...b, stay: '2026-02-10' }), null);
  assert.ok(see(list, 6, 20, 'stuck', { ...b, stay: '2026-02-01' }));
});
