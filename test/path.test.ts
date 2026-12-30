import test from 'node:test';
import assert from 'node:assert/strict';
import { addDays, makeItem, nextWorkout, onPath, pickPreset, prefill, progressionLabel, progressionName, progressionOf, suggest } from '../src/logic.ts';
import { DEFAULT_PATHS, setPaths } from '../src/path.ts';
import { pastHints } from '../src/hints.ts';
import { plateaus } from '../src/plateau.ts';
import type { Block, Exercise, PlanItem, Protocol, Workout } from '../src/types.ts';

const E = (step = 0.5, work?: number): Exercise => ({ id: 'e', name: 'E', direction: 'Cup', description: '', perLocation: false, twoHanded: true, step, ...(work ? { work: { B: work } } : {}) });
const I = (p: Partial<Protocol> = {}, more: Partial<PlanItem> = {}): PlanItem => ({ id: 'i', exerciseId: 'e', protocol: { type: 'reps', sets: 3, reps: 5, repsMax: null, secs: null, ...p }, restSec: 180, optional: false, note: '', role: 'progress', ...more });
const iso = { type: 'iso' as const, reps: null, secs: 10 };
const kind = (e: Exercise, i = I()) => { const g = progressionOf(i, e); return [g.kind, g.top ?? g.goal]; };
type Row = [kg: number, reps: number[]];
const run = (rows: Row[], i: PlanItem, e: Exercise): Workout[] => rows.map(([kg, r], n) => ({ ...nextWorkout('b', 'Dom', addDays('2026-01-01', n * 6)), id: `w${n}`, startedAt: n, finishedAt: n, status: 'done', items: [{ ...makeItem(i, e), sets: r.map((x) => ({ done: true, w: { B: kg }, r: { B: x } })) }] }));
const next = (rows: Row[], i = I(), e = E()) => { const ws = run(rows, i, e), cur = { ...nextWorkout('b', 'Dom', '2026-12-31'), items: [makeItem(i, e)] }; return { ws, cur, tip: suggest(ws, cur, cur.items[0], e)[0], on: onPath(ws, cur, cur.items[0], e), set: prefill(cur, ws, [e]).items[0] }; };
const block = (i = I()): Block => ({ id: 'b', name: 'B', priorities: '', pos: 0, status: 'active', order: 1, days: [{ id: 'd', name: 'D', rest: false, items: [i] }] });
const five = [5, 5, 5], bad = [5, 4, 4];

test('the least step decides between weight and repetitions', () => {
  assert.equal(kind(E(0.5, 20))[0], 'weight');
  assert.equal(kind(E(1, 24))[0], 'weight');
  assert.deepEqual(kind(E(1, 16)), ['double', 8]);
  assert.deepEqual(kind(E(2.5, 20)), ['double', 10]);
  assert.deepEqual(kind(E(5, 10)), ['double', 11], 'never without end');
  assert.deepEqual([kind(E(0.5, 30), I({ type: 'max', reps: null })), kind(E(1, 16), I({ type: 'max', reps: null }))], [['weight', 10], ['weight', 13]]);
});
test('strength, muscle and holds have their own paths', () => {
  assert.equal(progressionOf(I({ reps: 8, repsMax: 12 }, { role: 'size' }), E(0.5, 30)).path!.name, 'Hipertrofia');
  assert.deepEqual(kind(E(0.5, 30), I({ reps: 8 }, { role: 'size' })), ['double', 11]);
  assert.deepEqual(kind(E(0.5, 30), I(iso)), ['hold', 15], 'time first also with a small step');
  assert.deepEqual(kind(E(1, 16), I(iso)), ['hold', 16]);
  assert.equal(progressionLabel(I({}, { role: 'rehab' }), E()), '');
});
test('without a typed weight the first trainings tell how big the step is', () => {
  assert.equal(next([[16, five]], I(), E(1)).on.item.at, 0);
  assert.deepEqual([next([[16, five]], I(), E(1)).tip.unit, next([[36, five]], I(), E(1)).tip.unit], ['powt.', 'kg']);
  assert.equal(next([[16, five]], I(), E(1)).tip.to, 6);
});
test('goes on by itself: a little lighter and the next progression, already taken in the training', () => {
  const a = next([[30, five], [31, five], [32, bad], [32, bad], [32, bad], [32, bad]]);
  assert.equal(a.on.item.at, 1);
  assert.deepEqual([a.tip.from, a.tip.to], [32, 30.5]);
  assert.match(a.tip.why!, /^3 treningi bez poprawy, teraz: do 8 powt\., potem/);
  assert.deepEqual([a.set.w.B, a.set.sets[0].r.B], [30.5, 5]);
  const b = next([[30, five], [31, five], [32, bad], [32, bad], [32, bad], [32, bad], [30.5, five]]);
  assert.deepEqual([b.on.item.at, b.tip.unit, b.tip.to, b.set.sets[0].r.B, b.set.w.B], [1, 'powt.', 6, 6, 30.5]);
  const c = next([[30, five], [31, five], [32, bad], [32, bad], [32, bad], [32, bad], [30.5, five], [30.5, [8, 8, 8]]]);
  assert.deepEqual([c.tip.unit, c.tip.to, c.set.sets[0].r.B], ['kg', 31.5, 5]);
});
test('a step that works stays, a break and another plan start again', () => {
  assert.equal(next([[30, five], [31, five], [32, five], [33, five], [34, five]]).on.item.at, 0);
  const x = next([[30, five], [30, bad], [30, bad], [30, bad]]);
  assert.equal(x.on.item.at, 1);
  assert.equal(onPath(x.ws, { ...x.cur, blockId: 'other' }, x.cur.items[0], E()).item.at, 0);
});
test('stands only at the end of the path, and each change is written down', () => {
  const rows: Row[] = [[30, five], ...Array.from({ length: 6 }, (): Row => [30, bad])], ws = run(rows, I(), E());
  const p = plateaus(ws.slice(0, 5), block(), [E()])[0];
  assert.deepEqual([p.state, p.stands, p.path!.at, p.moves.length], ['check', true, 1, 1]);
  const all = run([...rows, ...Array.from({ length: 5 }, (): Row => [30, bad])], I(), E()), q = plateaus(all, block(), [E()])[0];
  assert.deepEqual([q.state, q.path!.at, q.path!.of], ['stuck', 2, 3]);
  assert.deepEqual(pastHints(all, [block()], [E()]).map((h) => h.answer), ['Apka przeszła na „Serie, potem ciężar”', 'Apka przeszła na „Powtórzenia, potem ciężar”']);
});
test('own paths: a list from the settings, one picked for an exercise, a fixed rule in the plan', () => {
  try {
    setPaths([...DEFAULT_PATHS, { id: 'my', name: 'Moja', for: 'strength', steps: ['feel', 'gone'], after: 4 }]);
    const g = progressionOf(I(), { ...E(), paths: { strength: 'my' } });
    assert.deepEqual([g.kind, g.path], ['feel', { name: 'Moja', at: 0, of: 1, after: 4 }]);
    assert.equal(progressionOf(I(), E()).path!.name, 'Siła');
  } finally { setPaths(); }
  const fixed = pickPreset(I(), 'classic', E()), off = pickPreset(I(), null, E());
  assert.deepEqual([progressionName(I(), E()), progressionName(fixed, E()), progressionName(off, E())], ['Automatyczna', 'Klasyczna', 'Bez progresji']);
  assert.ok(!JSON.stringify([fixed, off]).includes('path'), 'only the choice is saved');
  assert.equal(progressionName(I({}, { progression: { on: true, step: 1, sessions: 1, kind: 'double', auto: { repsMax: null } } }), E()), 'Automatyczna');
});
