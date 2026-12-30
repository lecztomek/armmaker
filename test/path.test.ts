import test from 'node:test';
import assert from 'node:assert/strict';
import { addDays, addKg, makeItem, markOf, protocolLabel, variantKey, moved, nextWorkout, onPath, pickPreset, prefill, progressionLabel, progressionName, progressionOf, shifted, suggest, tried, warmText } from '../src/logic.ts';
import { keptBy, partOf } from '../src/analysis.ts';
import { DEFAULT_METHODS, setMethods } from '../src/methods.ts';
import { DEFAULT_PATHS, paths, setPaths, walk } from '../src/path.ts';
import { pastHints } from '../src/hints.ts';
import { plateaus } from '../src/plateau.ts';
import type { Block, Effort, Exercise, PlanItem, Protocol, Workout, WorkoutItem } from '../src/types.ts';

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
  const a = next([[30, five], [31, five], [32, bad], [32, bad], [32, bad]]);
  assert.equal(a.on.item.at, 1);
  assert.deepEqual([a.tip.from, a.tip.to], [32, 30.5]);
  assert.match(a.tip.why!, /^2 treningi bez poprawy, teraz: do 8 powt\., potem/);
  assert.deepEqual([a.set.w.B, a.set.sets[0].r.B], [30.5, 5]);
  const b = next([[30, five], [31, five], [32, bad], [32, bad], [32, bad], [30.5, five]]);
  assert.deepEqual([b.on.item.at, b.tip.unit, b.tip.to, b.set.sets[0].r.B, b.set.w.B], [1, 'powt.', 6, 6, 30.5]);
  const c = next([[30, five], [31, five], [32, bad], [32, bad], [32, bad], [30.5, five], [30.5, [8, 8, 8]]]);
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
  assert.deepEqual(pastHints(all, [block()], [E()]).map((h) => h.answer), ['Apka przeszła na „Ciężej, mniej powtórzeń”', 'Apka przeszła na „Powtórzenia, potem ciężar”']);
});
test('strength that stands goes heavier with fewer repetitions, then back to the plain sets with more weight', () => {
  const e = E(1.25, 40), i = I(), ws: Workout[] = [], heavy = () => ws.filter((w) => w.items[0].baseReps).length;
  // Does what the app writes in; `reps` are the sets really done, missing: all of them.
  const go = (reps?: number[], effort: Effort = 'ok') => {
    const n = ws.length, w = prefill({ ...nextWorkout('b', 'Dom', addDays('2026-01-01', n * 6)), id: `w${n}`, startedAt: n, finishedAt: n, items: [makeItem(i, e)] }, ws, [e]), it = w.items[0];
    if (!n) it.w = { B: 40 };
    ws.push({ ...w, status: 'done', items: [{ ...it, effort, sets: it.sets.map((s, k) => ({ ...s, done: true, w: { B: it.w.B }, r: { B: reps?.[k] ?? s.r.B } })) }] });
    return [it.w.B, it.protocol.reps, it.sets[0].r.B];
  };
  go([5, 5, 5], 'hard'); go([5, 5, 5], 'hard'); go([5, 5, 5], 'hard');
  while (onPath(ws, { ...nextWorkout('b', 'Dom', '2026-12-31'), items: [] }, makeItem(i, e), e).item.at !== 2) { assert.ok(ws.length < 20); go([6, 6, 6], 'hard'); }
  assert.deepEqual(go(), [41.25, 3, 3], '40 kg for 6 is a bit over 41 kg for 3 with some reserve');
  assert.equal(protocolLabel(ws.at(-1)!.items[0].protocol), '3×3');
  assert.equal(variantKey(ws.at(-1)!.items[0]), variantKey(i), 'still the same sets of the plan');
  assert.deepEqual(go(), [42.5, 3, 3]);
  assert.deepEqual(go([3, 3, 2], 'hard'), [43.75, 3, 3]);
  assert.deepEqual(go([3, 2, 2], 'hard'), [43.75, 3, 3]);
  const back = go();
  assert.deepEqual([back[1], back[2], heavy()], [5, 5, 4]);
  assert.ok((back[0] ?? 0) >= 41.25, 'more than before that step');
  assert.match(pastHints(ws, [block()], [e]).map((h) => h.answer).join(), /wróciła do „Powtórzenia, potem ciężar”/);
  // Fewer repetitions that brought nothing do not go round in circles.
  const none = run([[40, five], [40, bad], [40, bad]], i, e);
  const w = walk([...none, ...[1, 2, 3, 4, 5, 6].map((n) => ({ ...none[0], date: `2026-03-0${n}`, items: [{ ...none[0].items[0], sets: [3, 2, 2].map((r) => ({ done: true, w: { B: 42.5 }, r: { B: r } })) }] }))].map((x) => markOf(x, x.items[0])), ['B'], false, 3, 2, 2, { 1: 0 }, { at: 1, reps: 3 });
  assert.deepEqual([w.at, w.moves.length], [1, 1]);
});
test('a strength list saved before gets the new step, one saved since stays', () => {
  const old = { ...DEFAULT_PATHS[0], steps: ['classic', 'double', 'sets'] };
  try { setPaths([old]); assert.equal(paths()[0].steps.at(-1), 'heavy'); setPaths([{ ...old, back: {} }]); assert.equal(paths()[0].steps.at(-1), 'sets'); } finally { setPaths(); }
});
test('more weight on added sets leads back to repetitions, unless the path says otherwise', () => {
  const i = I({ reps: 8, repsMax: 11 }, { role: 'size' }), n9 = [9, 9, 9], rows: Row[] = [[20, [8, 8, 8]], [20, n9], [20, n9], [20, n9], [20, [9, 9, 9, 9, 9]], [20.5, [8, 8, 8]]];
  const at = (more: Row[] = []) => next([...rows, ...more], i).on.item.at;
  assert.equal(next(rows.slice(0, 5), i).on.item.at, 1);
  assert.equal(at(), 0);
  assert.equal(at([[20.5, n9]]), 0, 'and stays there while it works');
  assert.match(pastHints(run(rows, i, E()), [block(i)], [E()]).map((h) => h.answer).join(), /wróciła do „Powtórzenia, potem ciężar”/);
  const size = DEFAULT_PATHS.find((p) => p.for === 'size')!, own = (back: Record<string, string>) => setPaths(DEFAULT_PATHS.map((p) => (p === size ? { ...p, back } : p)));
  try { own({ sets: '' }); assert.equal(at(), 1); own({ sets: 'gone' }); assert.equal(at(), 0, 'a step no longer on the path: the usual way'); } finally { setPaths(); }
});
test('own paths: a list from the settings, one picked for an exercise, a fixed rule in the plan', () => {
  try {
    setPaths([...DEFAULT_PATHS, { id: 'my', name: 'Moja', for: 'strength', steps: ['feel', 'gone'], after: 4 }]);
    const g = progressionOf(I(), { ...E(), paths: { strength: 'my' } });
    assert.deepEqual([g.kind, g.path], ['feel', { name: 'Moja', at: 0, of: 1, after: 4, limit: false }]);
    assert.equal(progressionOf(I(), E()).path!.name, 'Siła');
  } finally { setPaths(); }
  const fixed = pickPreset(I(), 'classic', E()), off = pickPreset(I(), null, E());
  assert.deepEqual([progressionName(I(), E()), progressionName(fixed, E()), progressionName(off, E())], ['Automatyczna', 'Klasyczna', 'Bez progresji']);
  assert.ok(!JSON.stringify([fixed, off]).includes('path'), 'only the choice is saved');
  assert.equal(progressionName(I({}, { progression: { on: true, step: 1, sessions: 1, kind: 'double', auto: { repsMax: null } } }), E()), 'Automatyczna');
});
const rated = (e: Exercise, i: PlanItem, rows: Row[], effort: Effort) => { const ws = run(rows, i, e); ws.at(-1)!.items[0].effort = effort; const cur = { ...nextWorkout('b', 'Dom', '2026-12-31'), items: [makeItem(i, e)] }; return suggest(ws, cur, cur.items[0], e)[0]; };
test('only just: strength waits, muscle goes on', () => {
  assert.equal(rated(E(), I(), [[40, five]], 'hard').to, 40);
  assert.equal(rated(E(), I({}, { role: 'size' }), [[40, [8, 8, 8]]], 'hard').to, 41);
  assert.equal(rated(E(), I(), [[40, five]], 'ok').to, 41);
  assert.match(progressionLabel(I(), E()), /jeśli nie ledwo$/);
  assert.doesNotMatch(progressionLabel(I({}, { role: 'size' }), E()), /ledwo/);
});
test('too light: a bigger step, as big as the reserve allows', () => {
  assert.deepEqual([rated(E(), I(), [[40, five]], 'easy').to, rated(E(), I(), [[40, [10, 10, 10]]], 'ok').to], [42.5, 43.5]);
  assert.match(rated(E(), I(), [[40, five]], 'easy').why!, /za lekko/);
  assert.deepEqual([rated(E(5), I(), [[20, five]], 'easy').unit, rated(E(5), I(), [[20, five]], 'easy').to], ['powt.', 7], 'one step is more than the reserve');
  const ten = I({ reps: 10, repsMax: 13 }), size = I({ reps: 10, repsMax: 13 }, { role: 'size' });
  assert.deepEqual([rated(E(1.25), ten, [[20, [10, 10, 10]]], 'easy').to, rated(E(1.25), size, [[20, [10, 10, 10]]], 'easy').to, rated(E(1.25), ten, [[20, [10, 10, 10]]], 'ok').to], [12, 21.25, 11]);
  assert.deepEqual(rated(E(), I(iso), [[40, [10, 10, 10]]], 'easy').secs, { from: 10, to: 10 });
  assert.equal(rated(E(), pickPreset(I(), 'classic', E()), [[40, five]], 'easy').to, 42.5, 'also with a fixed rule');
});
test('a fixed step in kilograms is never smaller than the equipment allows', () => {
  assert.equal(rated(E(1.25), pickPreset(I(), 'slow', E(1.25)), [[40, five], [40, five]], 'ok').to, 41.25);
});
test('during the training the weight changes by about a tenth, at least one step', () => {
  assert.deepEqual([shifted(40, 1, E()), shifted(40, -1, E()), shifted(8, 1, E(2)), shifted(1, -1, E(2))], [44, 36, 10, 0]);
});
test('MAX sets add weight from the number set for them, also one set before the paths', () => {
  const max = I({ type: 'max', reps: null });
  try {
    setMethods(DEFAULT_METHODS.map((m) => (m.type === 'max' ? { ...m, progression: { on: true, kind: 'weight', step: 0.5, sessions: 1, goal: 20 } } : m)));
    assert.equal(progressionOf(max, E()).goal, 20);
    setMethods(DEFAULT_METHODS.map((m) => (m.type === 'max' ? { ...m, goal: 15 } : m)));
    assert.equal(progressionOf(max, E()).goal, 15);
  } finally { setMethods(); }
});
test('the first time: tries lead to the working weight and are not work', () => {
  let i = { ...makeItem(I(), E()), w: { B: 20 } } as WorkoutItem;
  i = tried(i, 'B', 25, 5, E()); assert.equal(i.w.B, 25);
  i = tried(i, 'B', 10, 5, E()); assert.equal(i.w.B, 27.5);
  i = tried(i, 'B', 0, 5, E());
  assert.deepEqual([i.w.B, i.found, warmText(i), i.sets.some((s) => s.done)], [27.5, { B: true }, '20/25/27,5 kg', false]);
  const two = tried(tried({ ...makeItem(I(), { ...E(), twoHanded: false }), w: { P: 20, L: 10 } } as WorkoutItem, 'P', 25, 5, E()), 'L', -10, 5, E());
  assert.deepEqual([two.warm!.length, two.w, two.found, warmText(two)], [1, { P: 25, L: 9 }, { L: true }, 'P 20 · L 10 kg']);
});
test('weight raised during the session: the last one counts', () => {
  const go = (effort: Effort) => { const i = I({ reps: 8, repsMax: 11 }, { role: 'size' }), e = E(1.25), ws = run([[29, [8, 8, 8]]], i, e), it = ws[0].items[0]; it.sets[0].w.B = 26.5; it.sets[1].w.B = 27.5; it.effort = effort; const cur = { ...nextWorkout('b', 'Dom', '2026-12-31'), items: [makeItem(i, e)] }; return suggest(ws, cur, cur.items[0], e)[0]; };
  assert.deepEqual([go('easy').from, go('easy').to], [29, 31.25]);
  assert.deepEqual([go('ok').to, go('ok').why], [29, 'najpierw wszystkie serie tym ciężarem']);
});
test('every new weight can be loaded, also after one that could not', () => {
  assert.deepEqual([moved(29, 1.25, 1.25), moved(30, 1.25, 1.25), moved(29, -1.25, 1.25), moved(26.5, 0.5, 5), moved(40, 1, 0.5), moved(1, -5, 5)], [30, 31.25, 27.5, 30, 41, 0]);
  assert.equal(rated(E(1.25), I(), [[29, five], [29, five]], 'ok').to, 30);
  assert.equal(shifted(29, 1, E(1.25)) % 1.25, 0);
  assert.equal(addKg(40, { on: true, step: 1, pct: 2.5, round: 0.5, sessions: 1 }, E(1.25)), 1.25, 'an old rounding is not finer than the equipment');
});
test('nobody marks what is only kept up: few sets outside the priorities say it', () => {
  const other: Exercise = { ...E(), id: 'o', direction: 'Riser' }, all = [E(), other], b = (sets: number, priorities = 'cup') => ({ ...block(), priorities, days: [{ id: 'd', name: 'D', rest: false, items: [I(), I({ sets }, { id: 'o', exerciseId: 'o' })] }, { id: 'r', name: '', rest: true, items: [] }] });
  const part = (x: Block) => partOf(x.days[0].items[1], other, keptBy(x, all));
  assert.deepEqual([part(b(1)), part(b(3)), part(b(1, ''))], ['maintain', 'progress', 'progress']);
  assert.equal(progressionOf(I({ reps: 10, repsMax: 13 }, { role: 'maintain' }), E(1.25, 20)).path!.name, 'Hipertrofia');
});
