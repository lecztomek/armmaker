import test from 'node:test';
import assert from 'node:assert/strict';
import { report } from '../src/report.ts';
import { starterPlan } from '../src/seed.ts';
import { makeItem, addDays } from '../src/logic.ts';
import { allSeries } from '../src/forecast.ts';
import { goalView } from '../src/goals.ts';
import type { Workout } from '../src/types.ts';

const { block: raw, exercises } = starterPlan(0), block = { ...raw, status: 'active' as const, startedAt: '2026-01-01' }, now = '2026-03-01';
const day = block.days.findIndex((d) => !d.rest), plan = block.days[day].items.find((i) => i.protocol.type === 'reps')!, ex = exercises.find((e) => e.id === plan.exerciseId)!;
const w = (date: string, more: Partial<Workout> = {}): Workout => {
  const item = makeItem(plan, ex);
  item.sets.forEach((s, n) => { s.done = true; for (const h of item.twoHanded ? ['B'] as const : ['P', 'L'] as const) { s.w[h] = 20.5; s.r[h] = 5 - (n ? 1 : 0); } });
  return { id: date, kind: 'training', blockId: block.id, blockName: '', dayIndex: day, title: 'A', date, location: 'Dom', startedAt: 0, finishedAt: 3600000, status: 'done', items: [item], ...more };
};
const maxed = (n: number): Workout => { const e = { ...exercises[0], id: `m${n}`, name: `Maks ${n}` }, i = makeItem({ ...plan, exerciseId: e.id, protocol: { type: 'test', sets: 1 } }, e); i.sets = [{ done: true, w: { P: 30 + n, L: 30 }, r: { P: 1, L: 0 } }]; return w(addDays('2025-10-01', n), { id: `m${n}`, kind: 'test', items: [i] }); };
const make = (ws: Workout[], blocks = [block], exs = exercises) => report({ exercises: exs, blocks, workouts: ws, goals: exs.flatMap((e) => goalView(e, null, []) ?? []), series: allSeries(ws, exs), results: [], now });

test('the last month only, finished only, sets in one line', () => {
  const r = make([w('2026-01-29'), w('2026-01-30'), w('2026-02-20'), w('2026-02-28', { status: 'active' })]);
  assert.deepEqual(r.treningi.lista.map((x) => x.data), ['2026-02-20', '2026-01-30']);
  const item = (r.treningi.lista[0].cwiczenia as Record<string, string>[])[0];
  assert.match(item.oburacz ?? item.prawa, /^20\.5x5, 20\.5x4/);
  assert.equal(r.treningi.lista[0].minuty, 60);
});
test('at most 15 maxes and goals, the latest first', () => {
  const r = make(Array.from({ length: 20 }, (_, n) => maxed(n)), [block], [...exercises, ...Array.from({ length: 20 }, (_, n) => ({ ...exercises[0], id: `g${n}`, name: `Cel ${n}`, goals: { P: 50 }, goalInfo: { since: addDays('2026-01-01', n) } }))]);
  assert.deepEqual([r.maksy.length, r.maksy[0].cwiczenie, r.maksy[0].prawa], [15, 'Maks 19', 49]);
  assert.deepEqual([r.cele.length, r.cele[0].cwiczenie, r.cele[0].cel], [15, 'Cel 19', { prawa: 50 }]);
});
test('no plan is fine, and no ids leak', () => {
  assert.equal(make([], []).plan, null);
  const text = JSON.stringify(make([w('2026-02-20')]));
  assert.ok(!text.includes(block.id) && !text.includes('exerciseId'));
  assert.equal((make([]).plan!.dni as unknown[]).length, block.days.length);
});
