import test from 'node:test';
import assert from 'node:assert/strict';
import { roleOf } from '../src/analysis.ts';
import { allSeries, at, forecast, ownSlope, phases, stagnation, TYPICAL_GAIN } from '../src/forecast.ts';
import { addDays, makeItem, progressionLabel } from '../src/logic.ts';
import { starterPlan } from '../src/seed.ts';
import type { Block, Exercise, Workout } from '../src/types.ts';

const { block, exercises: base } = starterPlan(1);
const max = (id: string, direction: string): Exercise => ({ id, name: id, direction, description: '', perLocation: false, twoHanded: false, step: 0.5 });
const exercises = [...base, max('pronMax', 'Pronacja'), max('sideMax', 'Side pressure')];
let n = 0;
const result = (id: string, date: string, P: number, L: number): Workout => {
  const item = makeItem({ id: 'x', exerciseId: id, protocol: { type: 'test', sets: 1 }, restSec: 0, optional: false, note: '' }, exercises.find((e) => e.id === id)!);
  item.sets = [{ done: true, w: { P, L }, r: { P: 1, L: 1 } }];
  return { id: `t${n++}`, kind: 'test', blockId: null, blockName: '', dayIndex: null, title: '', date, location: 'Dom', startedAt: n, status: 'done', items: [item] };
};
const now = '2026-12-28';
const active: Block = { ...block, status: 'active', startedAt: '2026-12-24' };
const side: Block = { ...block, id: 'next', name: 'Side', priorities: 'side pressure', order: 2 };
const ws = [result('sideMax', '2026-09-14', 40, 38), result('sideMax', '2026-10-12', 47, 43), result('sideMax', '2026-11-16', 50, 45), result('pronMax', '2026-12-21', 50, 45)];
const series = (id: string) => allSeries(ws, exercises).find((s) => s.exerciseId === id)!;

test('finished plans, then the running one that goes on until changed; planned ones wait outside', () => {
  const p = phases(ws, [{ ...side, status: 'done', startedAt: '2026-10-01', finishedAt: '2026-12-20' }, active, { ...side, id: 'later' }], exercises, now);
  assert.deepEqual(p.map((x) => [x.name, x.from, x.to]), [['Side', '2026-10-01', '2026-12-20'], [block.name, '2026-12-24', addDays(now, 240)]]);
  assert.deepEqual(p.map((x) => x.focus('Side pressure')), ['progress', 'maintain']);
});

test('a lift grows only in plans that develop it', () => {
  const v = (id: string, b: Block) => { const f = forecast(series(id), 'P', phases(ws, [b], exercises, now), now)!; return { f, mid: at(f, addDays(now, 56))!.mid }; };
  assert.equal(v('sideMax', active).mid, 50, 'maintenance is flat');
  const grown = v('sideMax', { ...side, status: 'active', startedAt: '2026-12-24' });
  assert.equal(grown.f.basis, 'own');
  assert.ok(grown.mid > 51 && grown.mid <= 50 * 1.1, `${grown.mid}`);
  const end = grown.f.points.at(-1)!;
  assert.ok(end.lo < end.mid && end.hi > end.mid);
  const pron = v('pronMax', active);
  assert.equal(pron.f.basis, 'typical');
  assert.ok(pron.mid > 52 && pron.mid < 52.8, `about 5%: ${pron.mid}`);
});

test('without a plan the curve still runs and slows down; falling results never give a rising line', () => {
  const free = forecast(series('sideMax'), 'P', [], now)!, v = (n: number) => at(free, addDays(now, n * 7))!.mid;
  assert.equal(free.points.at(-1)!.date, addDays(now, 240));
  assert.ok(v(4) - v(0) > v(8) - v(4) && v(8) - v(4) > v(12) - v(8) && v(12) > v(8), 'logarithmic');
  assert.deepEqual(free.gains.map((g) => Math.round(g.kg * 10) / 10), [7, 3]);
  const down = [result('pronMax', '2026-11-01', 50, 45), result('pronMax', '2026-12-20', 47, 45)];
  const f = forecast(allSeries(down, exercises)[0], 'P', phases(down, [active], exercises, now), now)!;
  assert.equal(f.points.at(-1)!.mid, 47);
});

test('the pace follows past gains: more gained, more promised; few results borrow from other lifts', () => {
  const run = (kg: number[]) => forecast(allSeries(kg.map((k, i) => result('pronMax', addDays('2026-08-01', i * 42), k, 30)), exercises)[0], 'P', [], now)!.points.at(-1)!.mid - kg.at(-1)!;
  assert.ok(run([30, 33, 35]) > run([30, 31, 31.5]));
  const pace = ownSlope(allSeries(ws, exercises), series('pronMax'), [])!;
  assert.ok(pace > 0.0228);
  const own = forecast(series('pronMax'), 'P', [], now, null, pace)!;
  assert.equal(own.basis, 'others');
  assert.ok(own.points.at(-1)!.mid > forecast(series('pronMax'), 'P', [], now)!.points.at(-1)!.mid);
});

test('stagnation counts sessions since the last rise on any hand', () => {
  const s = series('sideMax');
  assert.equal(stagnation(s), 0);
  assert.equal(stagnation({ ...s, points: [30, 31, 31, 30.5, 31].map((P, i) => ({ date: `2026-01-0${i + 1}`, kg: { P } })) }), 3);
});

test('role comes from priorities unless set, and only rehab never suggests more weight', () => {
  const [pron, , hammer] = block.days[0].items;
  assert.equal(roleOf(pron, { id: 'x', direction: 'Pronacja' }, block), 'progress');
  assert.equal(roleOf(hammer, { id: 'x', direction: 'Riser' }, block), 'maintain');
  assert.equal(roleOf({ ...pron, role: 'rehab' }, { id: 'x', direction: 'Pronacja' }, block), 'rehab');
  assert.equal(roleOf(hammer, { id: 'x', direction: 'Riser' }, { ...block, priorities: '' }), 'progress');
  assert.equal(progressionLabel({ ...pron, role: 'rehab' }), '');
  assert.equal(progressionLabel({ ...pron, role: 'maintain' }), 'do 15 s, potem +2,5%, jeśli nie ledwo', 'maintaining is fewer sets, not a frozen weight');
  assert.equal(progressionLabel({ ...pron, role: 'progress' }), 'do 15 s, potem +2,5%, jeśli nie ledwo');
});

test('the range allows for the error of a test, and a year brings what studies saw in trained lifters', () => {
  const p = series('pronMax'), f = forecast(p, 'P', [], now)!, week = at(f, '2026-12-28')!;
  assert.ok((week.hi - week.lo) / 2 / 50 >= 0.042);
  assert.ok(TYPICAL_GAIN / Math.log(9) * Math.log(53) > 0.075 && TYPICAL_GAIN / Math.log(9) * Math.log(53) < 0.125);
});
