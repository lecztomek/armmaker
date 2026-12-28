import test from 'node:test';
import assert from 'node:assert/strict';
import { phases } from '../src/forecast.ts';
import { addDays, makeItem, maxFor, maxWorkout, suggest } from '../src/logic.ts';
import { lastTraining, weekReview } from '../src/review.ts';
import { starterPlan } from '../src/seed.ts';
import type { Block, Workout } from '../src/types.ts';

const { block: b0, exercises } = starterPlan(1), now = '2026-12-28' /* Monday */, block: Block = { ...b0, status: 'active', startedAt: '2026-11-20' };
const wrist = exercises.find((e) => e.id === 'wrist')!, item = block.days[1].items[0];
const did = (date: string, kg: number, reps = [5, 5, 5], plan = item): Workout => {
  const it = makeItem(plan, exercises.find((e) => e.id === plan.exerciseId)!);
  return { id: date + plan.exerciseId, kind: 'training', blockId: block.id, blockName: '', dayIndex: 1, title: '', date, location: 'Dom', startedAt: 1, finishedAt: 1, status: 'done', items: [{ ...it, sets: reps.map((r) => ({ done: true, r: { P: r, L: r }, w: { P: kg, L: kg } })) }] };
};
const review = (ws: Workout[], day = now) => weekReview(ws, [block], exercises, phases(ws, [block], exercises, day), day);

test('the week just ended is told in facts; on Sunday it is the current one', () => {
  const todd = block.days[1].items[1], ws = [did('2026-12-15', 30), did('2026-12-23', 31), did('2026-12-15', 40, [5, 5, 5], todd), did('2026-12-24', 36, [5, 5, 5], todd), { ...did('2026-12-26', 0), id: 's', kind: 'sparring' as const, items: [] }];
  const r = review(ws)!;
  assert.deepEqual([r.from, r.to, r.trainings, r.sparrings, r.sets], ['2026-12-21', '2026-12-27', 2, 1, 6]);
  assert.deepEqual([r.up.map((m) => m.name), r.down.map((m) => m.name)], [[wrist.name], [exercises.find((e) => e.id === todd.exerciseId)!.name]]);
  assert.match(r.up[0].text, /30 kg × 5 → 31 kg × 5/);
  assert.equal(review(ws, '2026-12-27')!.from, '2026-12-21');
  assert.equal(review(ws, '2026-12-26')!.from, '2026-12-14');
  assert.equal(review([did('2026-11-25', 30)]), null, 'nothing done that week');
});

test('percent of the max follows the working sets done since the test, only of the same exercise', () => {
  const max = maxWorkout(wrist, '2026-11-01', 'Dom', { P: 40, L: 40 }), later = ['2026-11-25', '2026-12-05', '2026-12-15'];
  const ref = (ws: Workout[], on = now) => maxFor(ws, wrist, exercises, 'Dom', on)!;
  const grown = ref([max, did('2026-11-01', 30), ...later.map((d) => did(d, 33))]);
  assert.deepEqual([grown.tested.P, grown.est, grown.kg.P], [40, true, 44]);
  assert.deepEqual([ref([max]).kg.P, ref([max]).est], [40, false]);
  assert.equal(ref([max, did('2026-11-01', 30), ...later.map((d) => did(d, 33))], '2026-11-10').kg.P, 40, 'later sessions say nothing about an earlier day');
});

test('missed repetitions keep the weight and say why', () => {
  const next = (reps: number[]) => { const cur: Workout = { ...did(now, 0), id: 'c', status: 'active', items: [makeItem({ ...item, role: 'progress' }, wrist)] }; return suggest([did(addDays(now, -3), 30, reps, { ...item, role: 'progress' })], cur, cur.items[0], wrist)[0]; };
  assert.ok(next([5, 5, 5]).to > 30);
  assert.deepEqual([next([5, 5, 4]).to, next([5, 5, 4]).why], [30, 'ostatnio 5/5/4, a cel to 5 w każdej serii']);
});

test('the last training is told by how much was done and against the time before', () => {
  const plan = [item], a = { ...did('2026-12-20', 30), plan }, how = (w: Workout) => lastTraining({ ...w, plan }, [a, w], exercises);
  const better = how(did('2026-12-23', 32));
  assert.deepEqual([better.word, better.done, better.planned, better.rows[0].trend], ['Weszło lepiej niż poprzednio', item.protocol.sets, item.protocol.sets, 'up']);
  assert.equal(how(did('2026-12-23', 30)).word, 'Weszło tak jak poprzednio');
  assert.equal(how(did('2026-12-23', 27)).word, 'Weszło słabiej niż poprzednio');
  assert.equal(how(did('2026-12-23', 32, [5])).word, 'Trening niepełny');
  assert.deepEqual(how(did('2026-12-23', 30, [5, 4])).rows[0].sets.slice(0, 3), ['hit', 'short', 'none']);
  const gone = { ...did('2026-12-23', 30), plan: [item, block.days[1].items[1]] };
  assert.deepEqual([lastTraining(gone, [gone], exercises).rows[1].did, new Set(lastTraining(gone, [gone], exercises).rows[1].sets)], ['pominięte', new Set(['none'])]);
  assert.equal(lastTraining(a, [a], exercises).word, 'Trening zrobiony', 'nothing to compare with');
});
