import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Exercise } from '../src/types.ts';
import { forecast, type Series } from '../src/forecast.ts';
import { goalView, realistic, withGoals } from '../src/goals.ts';
import { encodePlan } from '../src/share.ts';
import { starterPlan } from '../src/seed.ts';

const now = '2026-12-01', ex: Exercise = { id: 'x', name: 'x', direction: 'Cup', description: '', perLocation: false, twoHanded: false, step: 0.5 };
const s = (...kg: number[]): Series => ({ key: 'x|', exerciseId: 'x', name: 'x', detail: '', direction: 'Cup', kind: 'max', hands: ['P'], points: kg.map((P, i) => ({ date: `2026-${String(12 - kg.length + i).padStart(2, '0')}-20`, kg: { P } })) });
const view = (e: Exercise, x: Series | null) => goalView(e, x, x ? [forecast(x, 'P', [], now)!] : []);

test('a goal remembers its start and shows how much of the way is done', () => {
  const e = withGoals(ex, { P: 50 }, now, { P: 40 });
  assert.deepEqual(e.goalInfo, { since: now, start: { P: 40 } });
  assert.deepEqual(withGoals(e, { P: 55 }, now, { P: 45 }).goalInfo!.start, { P: 40 }, 'changing the goal keeps the start');
  assert.equal(withGoals(e, { P: null }, now).goalInfo, undefined);
  const v = view(e, s(40, 45))!;
  assert.deepEqual([v.state, v.part, v.hands[0].last], ['open', 0.5, 45]);
  assert.equal(view(ex, s(40)), null);
  assert.equal(view(e, null)!.state, 'noMax');
  assert.equal(view(e, s(40, 51, 48))!.state, 'reached', 'a later weaker day takes nothing back');
});
test('the deadline is judged by the forecast', () => {
  const by = (P: number, date: string) => { const e = withGoals(ex, { P }, now, { P: 40 }); return view({ ...e, goalInfo: { ...e.goalInfo, by: date } }, s(40, 43, 45))!.state; };
  assert.equal(by(45.5, '2027-02-20'), 'onTrack');
  assert.equal(by(60, '2027-01-10'), 'late');
  const x = s(40, 43, 45), r = realistic(ex, x, [forecast(x, 'P', [], now)!], now).P!;
  assert.ok(r > 45 && r < 48 && r % 0.5 === 0, String(r));
});
test('goals stay out of a shared plan', async () => {
  const { block, exercises } = starterPlan(1), clean = await encodePlan(block, exercises);
  assert.equal(await encodePlan(block, exercises.map((e) => ({ ...withGoals(e, { P: 50 }, now, { P: 40 }) }))), clean);
});
test('a goal with a deadline has a chance: an easy one bigger than a hard one, never certain', () => {
  const c = (P: number) => { const e = withGoals(ex, { P }, now, { P: 40 }); return view({ ...e, goalInfo: { ...e.goalInfo, by: '2027-02-20' } }, s(40, 43, 45))!.hands[0].chance!; };
  assert.ok(c(45.5) > c(48) && c(48) > c(60) && c(60) === 0.05 && c(45.5) <= 0.95, `${c(45.5)} ${c(48)} ${c(60)}`);
});

test('training moves the goal between tests, but only a test reaches it', () => {
  const s = { key: 'k', exerciseId: 'x', name: 'x', detail: '', direction: '', kind: 'max' as const, hands: ['P' as const], points: [{ date: '2026-10-01', kg: { P: 40 } }] };
  const e = { id: 'x', name: 'x', direction: '', description: '', perLocation: false, twoHanded: false, step: 0.5, goals: { P: 50 }, goalInfo: { start: { P: 40 } } };
  const h = goalView(e, s, [], [{ hand: 'P', y: 45 }])!.hands[0];
  assert.deepEqual([h.part, h.today, h.todayPart, h.reached], [0, 45, 0.5, null]);
  assert.equal(goalView(e, s, [], [{ hand: 'P', y: 52 }])!.state === 'reached', false);
});
