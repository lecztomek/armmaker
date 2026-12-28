import test from 'node:test';
import assert from 'node:assert/strict';
import { chosen, focusReport, toggleDirection, weakLinks } from '../src/focus.ts';
import { makeItem } from '../src/logic.ts';
import { starterPlan } from '../src/seed.ts';
import type { Exercise, PerHand, Workout } from '../src/types.ts';

const { block, exercises: base } = starterPlan(1), now = '2026-12-28';
const lift = (id: string, direction: string, goal?: number): Exercise => ({ id, name: id, direction, description: '', perLocation: false, twoHanded: false, step: 0.5, ...(goal ? { goals: { P: goal, L: goal } } : {}) });
let n = 0;
const tested = (ex: Exercise, date: string, w: PerHand): Workout => {
  const item = makeItem({ id: 'x', exerciseId: ex.id, protocol: { type: 'test', sets: 1 }, restSec: 0, optional: false, intensity: '', note: '' }, ex);
  item.sets = [{ done: true, w, r: { P: 1, L: 1 } }];
  return { id: `t${n++}`, kind: 'test', blockId: null, blockName: '', dayIndex: null, title: '', date, location: 'Dom', startedAt: n, status: 'done', items: [item] };
};

test('weak links: distance to the goal, slow growth, difference between hands', () => {
  const side = lift('side', 'Side pressure', 40), pron = lift('pron1', 'Pronacja', 40);
  const byGoal = weakLinks([tested(side, '2026-12-01', { P: 20, L: 20 }), tested(pron, '2026-12-01', { P: 36, L: 36 })], [side, pron], now);
  assert.deepEqual(byGoal.map((l) => [l.exercise.id, l.weak]), [['side', true], ['pron1', false]]);
  const a = lift('a', 'Cup'), b = lift('b', 'Riser');
  const slow = weakLinks([tested(a, '2026-10-01', { P: 30, L: 30 }), tested(a, '2026-12-01', { P: 36, L: 36 }), tested(b, '2026-10-01', { P: 20, L: 20 }), tested(b, '2026-12-01', { P: 20.2, L: 20.2 })], [a, b], now);
  assert.deepEqual(slow.map((l) => [l.exercise.id, l.weak]), [['b', true], ['a', false]]);
  assert.match(slow[0].reasons[0], /rośnie najwolniej/);
  const hands = weakLinks([tested(a, '2026-12-01', { P: 35, L: 30 }), tested(b, '2026-12-01', { P: 60, L: 59 })], [a, b], now);
  assert.deepEqual(hands.map((l) => [l.exercise.id, l.weak, l.reasons]), [['a', true, ['lewa słabsza o 14%']], ['b', false, []]], 'kilograms alone say nothing');
});

test('choosing directions keeps their names in the priorities', () => {
  assert.deepEqual(chosen(block), ['Pronacja', 'Cup', 'Backpressure']);
  assert.equal(toggleDirection(block, 'Cup'), 'Pronacja, Backpressure');
  assert.equal(toggleDirection({ ...block, priorities: 'Cup' }, 'Palce / ścisk'), 'Cup, Palce / ścisk');
});

test('the plan is checked against the choice', () => {
  const links = weakLinks([tested(lift('s', 'Side pressure'), '2026-12-01', { P: 35, L: 30 })], [lift('s', 'Side pressure')], now);
  const r = focusReport(block, base, links);
  assert.deepEqual(r.goals.map((g) => [g.direction, g.ok]), [['Pronacja', false], ['Cup', true], ['Backpressure', false]]);
  assert.match(r.goals[0].issues.join(), /dużo serii: 16/);
  assert.match(r.goals[2].issues.join(), /za mało serii: 3,5.*tylko raz w cyklu/);
  assert.ok(r.hints.some((h) => /Rozważ skupienie na: Side pressure/.test(h)), r.hints.join());
  assert.ok(r.hints.some((h) => /Backpressure to priorytet, a ma mniej serii \(3,5\) niż Side pressure/.test(h)), r.hints.join());
  const none = focusReport({ ...block, priorities: 'Riser' , days: [block.days[1]] }, base, links);
  assert.deepEqual(none.goals[0].issues, ['nie ma żadnego ćwiczenia w planie']);
  assert.match(focusReport({ ...block, priorities: '' }, base, links).hints[0], /Zaznacz 1–3 kierunki.*Side pressure/);
  assert.ok(focusReport({ ...block, priorities: 'Pronacja, Cup, Backpressure, Riser' }, base, []).hints.some((h) => /4 priorytety to za dużo/.test(h)));
});
