import test from 'node:test';
import assert from 'node:assert/strict';
import { lessons, planChanges } from '../src/changes.ts';
import { addDays, makeItem } from '../src/logic.ts';
import type { Block, Exercise, PlanItem, Workout } from '../src/types.ts';

const ex: Exercise = { id: 'curl', name: 'Curl', direction: 'Cup', description: '', perLocation: false, twoHanded: true, step: 0.5 };
const two: Exercise = { ...ex, id: 'belt', name: 'Belt' }, all = [ex, two];
const plan = (reps: number, sets = 3, more: Partial<PlanItem> = {}): PlanItem => ({ id: 'i1', exerciseId: 'curl', protocol: { type: 'reps', sets, reps, repsMax: null, secs: null }, restSec: 180, optional: false, note: '', role: 'progress', ...more });
const block = (items: PlanItem[]): Block => ({ id: 'b', name: 'B', priorities: '', pos: 0, status: 'active', order: 1, days: [{ id: 'd', name: 'D', rest: false, items }] } as unknown as Block);
const run = (list: [PlanItem, number][]): Workout[] => list.map(([p, kg], n) => ({
  id: `w${n}`, kind: 'training', blockId: 'b', blockName: 'B', dayIndex: 0, title: 'D', date: addDays('2026-01-01', n * 3), location: 'Dom', startedAt: n, finishedAt: n, status: 'done', plan: [p],
  items: [{ ...makeItem(p, all.find((e) => e.id === p.exerciseId)!), sets: Array.from({ length: p.protocol.sets }, () => ({ done: true, w: { B: kg }, r: { B: p.protocol.reps } })) }],
}));
const see = (list: [PlanItem, number][]) => planChanges(run(list), [block([list.at(-1)![0]])], all);

test('no change, no entry; ordinary progress is not a change', () => {
  assert.deepEqual(see([[plan(5), 40], [plan(5), 41], [plan(5), 42]]), []);
});
test('another rep range is judged after four sessions against the level before', () => {
  const stuck: [PlanItem, number][] = [[plan(5), 40], [plan(5), 40], [plan(5), 40], [plan(5), 40]];
  const [early] = see([...stuck, [plan(8), 37], [plan(8), 38]]);
  assert.deepEqual([early.what, early.kinds, early.stuck, early.before, early.outcome, early.sessions], [['3×5 → 3×8'], ['moreReps'], 3, 0, 'wait', 2]);
  const [c] = see([...stuck, [plan(8), 37], [plan(8), 38], [plan(8), 39], [plan(8), 40]]);
  assert.equal(c.outcome, 'helped');
  assert.equal(c.rough, true);
  assert.ok(c.after! > 0.08 && c.after! < 0.09);
  assert.deepEqual(lessons([c]).map((l) => [l.kind, l.helped, l.tried]), [['moreReps', 1, 1]]);
});
test('changed again too soon', () => {
  const [last, first] = see([[plan(5), 40], [plan(5), 40], [plan(5, 4), 40], [plan(5, 5), 40]]);
  assert.deepEqual([first.kinds, first.outcome, last.kinds, last.outcome], [['moreSets'], 'short', ['moreSets'], 'wait']);
});
test('a step back in weight is found and judged', () => {
  const [c, ...rest] = see([[plan(5), 40], [plan(5), 40], [plan(5), 40], [plan(5), 36], [plan(5), 38], [plan(5), 40], [plan(5), 41]]);
  assert.deepEqual([rest.length, c.what, c.kinds, c.outcome], [0, ['ciężar 40 → 36 kg'], ['lighter'], 'helped']);
});
test('an exercise replaced for the same direction is a swap; others are added or removed', () => {
  const other = plan(5, 3, { id: 'i2', exerciseId: 'belt' });
  const [c] = see([[plan(5), 40], [plan(5), 40], [other, 60], [other, 60], [other, 61], [other, 62]]);
  assert.deepEqual([c.name, c.what, c.kinds, c.outcome], ['Belt', ['zamiast: Curl'], ['swap'], 'helped']);
  const apart = all.map((e) => (e.id === 'belt' ? { ...e, direction: 'Pronacja' } : e)), ws = run([[plan(5), 40], [other, 60]]);
  assert.deepEqual(planChanges(ws, [block([other])], apart).map((x) => x.what[0]).sort(), ['dodane do planu', 'usunięte z planu']);
});
test('two changes at once teach nothing', () => {
  const p = plan(5), q = plan(5, 3, { restSec: 240, progression: { on: false, sessions: 1, step: 1, unit: 'kg' } as PlanItem['progression'] });
  const [c] = see([[p, 40], [p, 40], [q, 41], [q, 42], [q, 42], [q, 43]]);
  assert.deepEqual(c.kinds, ['progression', 'rest']);
  assert.deepEqual(lessons([c]), []);
});
