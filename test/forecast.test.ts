import test from 'node:test';
import assert from 'node:assert/strict';
import { roleOf } from '../src/analysis.ts';
import { allSeries, at, forecast, phases, stagnation } from '../src/forecast.ts';
import { addDays, makeItem, progressionLabel } from '../src/logic.ts';
import { starterPlan } from '../src/seed.ts';
import type { Block, Exercise, Workout } from '../src/types.ts';

const { block, exercises: base } = starterPlan(1);
const max = (id: string, direction: string): Exercise => ({ id, name: id, direction, description: '', perLocation: false, twoHanded: false, step: 0.5 });
const exercises = [...base, max('pronMax', 'Pronacja'), max('sideMax', 'Side pressure')];
let n = 0;
const result = (id: string, date: string, P: number, L: number): Workout => {
  const item = makeItem({ id: 'x', exerciseId: id, protocol: { type: 'test', sets: 1 }, restSec: 0, optional: false, intensity: '', note: '' }, exercises.find((e) => e.id === id)!);
  item.sets = [{ done: true, w: { P, L }, r: { P: 1, L: 1 } }];
  return { id: `t${n++}`, kind: 'test', blockId: null, blockName: '', dayIndex: null, title: '', date, location: 'Dom', startedAt: n, status: 'done', items: [item] };
};
const now = '2026-12-28';
const active: Block = { ...block, status: 'active', startedAt: '2026-12-24' };
const side: Block = { ...block, id: 'next', name: 'Side', priorities: 'side pressure', order: 2 };
const ws = [result('sideMax', '2026-09-21', 27.7, 27.5), result('sideMax', '2026-10-14', 33, 31), result('sideMax', '2026-11-19', 35.5, 32), result('pronMax', '2026-12-23', 36, 32)];
const series = (id: string) => allSeries(ws, exercises).find((s) => s.exerciseId === id)!;

test('blocks follow each other: the running one, then the queue', () => {
  const p = phases(ws, [side, active], exercises, now);
  assert.deepEqual(p.map((x) => [x.name, x.from, x.to, x.future]), [[block.name, '2026-12-24', addDays(now, 54), false], ['Side', addDays(now, 55), addDays(now, 108), true]]);
  assert.deepEqual(p.map((x) => x.focus('Side pressure')), ['maintain', 'progress']);
});

test('a lift grows only in blocks that develop it', () => {
  const p = phases(ws, [active, side], exercises, now);
  const f = forecast(series('sideMax'), 'P', p, now)!;
  assert.equal(f.basis, 'own');
  assert.equal(at(f, p[0].to)!.mid, 35.5, 'maintenance is flat');
  const end = at(f, p[1].to)!;
  assert.ok(end.mid > 36.5 && end.mid <= 35.5 * 1.1, `${end.mid}`);
  assert.ok(end.lo < end.mid && end.hi > end.mid);
  const pron = forecast(series('pronMax'), 'P', p, now)!;
  assert.equal(pron.basis, 'typical');
  const mid = at(pron, p[0].to)!.mid;
  assert.ok(mid > 37.5 && mid < 38, `about 5%: ${mid}`);
  assert.equal(at(pron, p[1].to)!.mid, at(pron, p[0].to)!.mid);
});

test('no running block, no forecast; falling results never give a rising line', () => {
  assert.equal(forecast(series('sideMax'), 'P', phases(ws, [side], exercises, now), now), null);
  const down = [result('pronMax', '2026-11-01', 36, 32), result('pronMax', '2026-12-20', 34, 32)];
  const f = forecast(allSeries(down, exercises)[0], 'P', phases(down, [active], exercises, now), now)!;
  assert.equal(f.points.at(-1)!.mid, 34);
});

test('stagnation counts sessions since the last rise on any hand', () => {
  const s = series('sideMax');
  assert.equal(stagnation(s), 0);
  assert.equal(stagnation({ ...s, points: [30, 31, 31, 30.5, 31].map((P, i) => ({ date: `2026-01-0${i + 1}`, kg: { P } })) }), 3);
});

test('role comes from priorities unless set, and only progress suggests more weight', () => {
  const [pron, , hammer] = block.days[0].items;
  assert.equal(roleOf(pron, { id: 'x', direction: 'Pronacja' }, block), 'progress');
  assert.equal(roleOf(hammer, { id: 'x', direction: 'Riser' }, block), 'maintain');
  assert.equal(roleOf({ ...pron, role: 'rehab' }, { id: 'x', direction: 'Pronacja' }, block), 'rehab');
  assert.equal(roleOf(hammer, { id: 'x', direction: 'Riser' }, { ...block, priorities: '' }), 'progress');
  assert.equal(progressionLabel({ ...pron, role: 'maintain' }), '');
  assert.equal(progressionLabel({ ...pron, role: 'progress' }), '+2,5% po udanej sesji');
});
