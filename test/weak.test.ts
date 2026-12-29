import test from 'node:test';
import assert from 'node:assert/strict';
import { ratioFixes, weakLinks, withFixes } from '../src/weak.ts';
import type { RatioView } from '../src/ratios.ts';
import { starterPlan } from '../src/seed.ts';
import { roleOf } from '../src/analysis.ts';
import type { Block } from '../src/types.ts';

const { exercises } = starterPlan(0), ex = (id: string) => exercises.find((e) => e.id === id)!, base = ex('wrist');
const view = (id: string, target: number, ...pct: number[]) => ({ exercise: ex(id), target, hands: pct.map((p, n) => ({ hand: n ? 'L' : 'P', pct: p, gap: p - target, missing: p < target ? target - p : null, move: 'same' })) }) as unknown as RatioView;
const item = (id: string, more = {}) => ({ id: `${id}${Math.random()}`, exerciseId: id, protocol: { type: 'reps', sets: 3, reps: 5 }, restSec: 180, optional: false, note: '', ...more });
const plan = (...days: ReturnType<typeof item>[][]) => ({ id: 'b', name: 'B', priorities: '', order: 1, pos: 0, status: 'planned', days: days.map((items, n) => ({ id: `d${n}`, name: '', rest: !items.length, items })) }) as unknown as Block;
const fix = (b: Block, ...list: RatioView[]) => ratioFixes(b, exercises, [], { base, list });

test('the furthest behind first, by the worse hand; near the target is fine', () => {
  const r = weakLinks({ base, list: [view('pron', 100, 95, 90), view('todd', 100, 99, 97), view('engin', 100, 100, 70)] });
  assert.deepEqual(r.weak.map((w) => [w.exercise.id, Math.round(w.lag)]), [['engin', 30], ['pron', 10]]);
  assert.deepEqual(r.strong, []);
});
test('all behind means the base runs ahead, all ahead means the base is weak', () => {
  assert.deepEqual(weakLinks({ base, list: [view('pron', 100, 80)] }).strong.map((e) => e.id), ['wrist']);
  assert.deepEqual(weakLinks({ base, list: [view('pron', 100, 120)] }).weak.map((w) => w.exercise.id), ['wrist']);
  assert.deepEqual(weakLinks({ base, list: [{ ...view('pron', 100, 80), target: null }] }), { weak: [], strong: [] });
});
test('one step at a time: add, progress, second day, one more set', () => {
  const v = [view('pron', 100, 80), view('todd', 100, 100)], w = () => item('wrist');
  const added = fix(plan([w()], [], [w()], []), ...v)[0].next!;
  assert.ok(added.days.some((d) => d.items[0]?.exerciseId === 'pron' && d.items[0].role === 'progress'));
  const role = fix(plan([item('pron', { role: 'maintain', optional: true })], [], []), ...v)[0].next!.days[0].items[0];
  assert.deepEqual([role.role, role.optional], ['progress', false]);
  const twice = fix(plan([item('pron')], [], [w()], [], []), ...v)[0].next!;
  assert.equal(twice.days[2].items[0].exerciseId, 'pron');
  assert.notEqual(twice.days[2].items[0].id, twice.days[0].items[0].id);
  const more = fix(plan([item('pron')], [], [], [item('pron')], [], [], []), ...v)[0].next!;
  assert.deepEqual([more.days[0].items[0].protocol.sets, more.days[3].items[0].protocol.sets], [4, 3]);
  assert.equal(fix(plan([item('pron', { protocol: { type: 'reps', sets: 5, reps: 5 } })], [item('pron', { protocol: { type: 'reps', sets: 5, reps: 5 } })], []), ...v)[0].next, undefined);
});
test('what runs ahead goes to maintenance, and the plan given stays as it was', () => {
  const b = plan([item('wrist')], [], [item('pron')], []), was = JSON.stringify(b), next = withFixes(b, exercises, [], { base, list: [view('pron', 100, 80)] });
  const i = next.days.flatMap((d) => d.items).find((x) => x.exerciseId === 'wrist')!;
  assert.deepEqual([roleOf(i, base, next), i.protocol.sets], ['maintain', 2]);
  assert.equal(JSON.stringify(b), was);
});
