import test from 'node:test';
import assert from 'node:assert/strict';
import { addDays, makeItem } from '../src/logic.ts';
import { starterPlan } from '../src/seed.ts';
import { counts, status } from '../src/status.ts';
import type { Block, PlanItem, Role, Workout } from '../src/types.ts';

const { block: b0, exercises } = starterPlan(1);
const now = '2026-12-28', block: Block = { ...b0, status: 'active', startedAt: '2026-11-20' };
const all = b0.days.flatMap((d) => d.items), curl = all.find((i) => i.exerciseId === exercises.find((e) => e.name === 'Wrist curl')!.id && i.protocol.reps === 5)!;
const other = all.filter((i) => i.protocol.type === 'reps' && i.exerciseId !== curl.exerciseId);
/** One session every `gap` days ending today; rows are [kg, reps] for both hands. */
function log(rows: [number, number][], opts: { plan?: PlanItem; role?: Role; gap?: number } = {}): Workout[] {
  const plan = opts.plan ?? curl;
  return rows.map(([kg, r], i) => {
    const item = { ...makeItem(plan, exercises.find((e) => e.id === plan.exerciseId)!), role: opts.role ?? 'progress' as Role };
    item.sets = [1, 2, 3].map(() => ({ done: true, w: { P: kg, L: kg, B: kg }, r: { P: r, L: r, B: r } }));
    return { id: `${plan.id}${i}`, kind: 'training', blockId: block.id, blockName: '', dayIndex: 0, title: '', date: addDays(now, -(rows.length - 1 - i) * (opts.gap ?? 2)), location: 'Dom', startedAt: i, status: 'done', items: [item] };
  });
}
const run = (ws: Workout[], b = block) => status(ws, b, exercises, now);

test('rising weight or repetitions is progress, the same result is not', () => {
  assert.equal(run(log([[30, 5], [31, 5], [32, 5], [33, 5]])).verdict, 'good');
  assert.equal(run(log([[30, 5], [30, 6], [30, 7]])).verdict, 'good');
  const s = run(log([[30, 5], [30, 5], [30, 5], [30, 5], [30, 5], [30, 5]]));
  assert.equal(s.verdict, 'stuck');
  assert.equal(counts(s), '1 stoi');
  assert.equal(s.lifts[0].since, 5);
  assert.ok(s.notes.some((n) => /Wrist curl: bez poprawy od 5/.test(n)), s.notes.join());
});

test('too few sessions give no verdict, one weak day changes nothing', () => {
  assert.equal(run(log([[30, 5]])).verdict, 'wait');
  assert.equal(run(log([[30, 5], [30, 5]])).verdict, 'wait', 'standing still for two sessions means nothing');
  assert.equal(run(log([[30, 5], [31, 5]])).verdict, 'good', 'a rise shows at once');
  assert.equal(run(log([[30, 5], [31, 5], [32, 5], [33, 5], [34, 5], [28, 5]])).verdict, 'good');
  assert.equal(run([]).lifts.length, 0);
});

test('several lifts falling despite regular training means fatigue', () => {
  const rows: [number, number][] = [[34, 5], [34, 5], [34, 5], [31, 5], [31, 5], [30, 5]];
  const s = run([...log(rows), ...log(rows, { plan: other[0] })], { ...block, priorities: '' });
  assert.equal(s.verdict, 'down');
  assert.ok(s.notes.some((n) => /zmęczenie/.test(n)), s.notes.join());
});

test('maintained lifts only have to hold, rehab is not judged', () => {
  const flat: [number, number][] = [[30, 5], [30, 5], [30, 5], [30, 5], [30, 5]];
  const s = run([...log([[30, 5], [31, 5], [32, 5], [33, 5]]), ...log(flat, { plan: other[0], role: 'maintain' }), ...log(flat, { plan: other[1], role: 'rehab' })]);
  assert.equal(s.verdict, 'good');
  assert.deepEqual(s.lifts.map((l) => [l.role, l.trend]), [['progress', 'up'], ['maintain', 'flat']]);
});

test('missed sessions are named as the likely reason', () => {
  const s = run(log([[30, 5], [30, 5], [30, 5], [30, 5]], { gap: 9 }));
  assert.ok(s.notes.some((n) => /zaplanowanych treningów. To może być główny powód/.test(n)), s.notes.join());
  assert.ok(!s.notes.some((n) => /Zejdź o 5/.test(n)));
});
