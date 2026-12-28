import test from 'node:test';
import assert from 'node:assert/strict';
import { chosen, focusReport, toggleDirection } from '../src/focus.ts';
import { modern, starterPlan } from '../src/seed.ts';
import type { Exercise } from '../src/types.ts';

const { block, exercises: base } = starterPlan(1);
const lift = (id: string, direction: string, goal?: number): Exercise => ({ id, name: id, direction, description: '', perLocation: false, twoHanded: false, step: 0.5, ...(goal ? { goals: { P: goal, L: goal } } : {}) });

test('choosing directions keeps their names in the priorities', () => {
  assert.deepEqual(chosen(block), ['Pronacja', 'Cup', 'Back drag']);
  assert.equal(toggleDirection(block, 'Cup'), 'Pronacja, Back drag');
  assert.equal(toggleDirection({ ...block, priorities: 'Cup' }, 'Palce / ścisk'), 'Cup, Palce / ścisk');
});

test('the plan is checked against the choice', () => {
  const r = focusReport(block, base);
  assert.deepEqual(r.goals.map((g) => [g.direction, g.ok]), [['Pronacja', true], ['Cup', true], ['Back drag', true]]);
  assert.ok(r.hints.some((h) => /Back drag to priorytet, a ma mniej serii \(3,5\) niż Side pressure/.test(h)), r.hints.join());
  const none = focusReport({ ...block, priorities: 'Riser' , days: [block.days[1]] }, base);
  assert.deepEqual(none.goals[0].issues, ['nie ma żadnego ćwiczenia w planie']);
  assert.match(focusReport({ ...block, priorities: '' }, base).hints[0], /Zaznacz 1–3 kierunki/);
  assert.ok(focusReport({ ...block, priorities: 'Pronacja, Cup, Back drag, Riser' }, base).hints.some((h) => /4 priorytety to za dużo/.test(h)));
});

test('„Backpressure” saved before it was divided still works', () => {
  const old = { ...lift('s', 'Backpressure'), goals: { P: 50 } };
  assert.deepEqual([modern(old).direction, modern(old).split, modern(old).goals], ['Back drag', true, { P: 50 }]);
  assert.equal(modern(lift('x', 'Plecy / drag')).direction, 'Plecy');
  const plan = { ...block, priorities: 'Pronacja, backpressure, cup' };
  assert.deepEqual(chosen(plan), ['Pronacja', 'Cup', 'Back drag', 'Kąt łokcia']);
  const goals = (list: typeof base) => focusReport(plan, list).goals.map((g) => g.direction);
  assert.deepEqual(goals(base), ['Pronacja', 'Cup', 'Back drag']);
  assert.deepEqual(goals(base.map((e) => (e.id === 'devon' ? { ...e, direction: 'Kąt łokcia' } : e))), ['Pronacja', 'Cup', 'Kąt łokcia']);
  assert.equal(toggleDirection(plan, 'Kąt łokcia'), 'Pronacja, Cup, Back drag');
  assert.deepEqual(chosen({ ...block, priorities: 'Back drag' }), ['Back drag'], 'does not also mean the back');
});
