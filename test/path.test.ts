import test from 'node:test';
import assert from 'node:assert/strict';
import { addDays, addKg, makeItem, protocolLabel, variantKey, moved, nextWorkout, nextFor, pickPreset, prefill, progressionLabel, progressionName, progressionOf, shifted, suggest, tried, tryReps, warmText } from '../src/logic.ts';
import { keptBy, partOf } from '../src/analysis.ts';
import { DEFAULT_METHODS, setMethods } from '../src/methods.ts';
import { DEFAULT_PATHS, paths, setPaths } from '../src/path.ts';
import { pastHints } from '../src/hints.ts';
import { plateaus } from '../src/plateau.ts';
import type { Block, Effort, Exercise, PlanItem, Protocol, Workout, WorkoutItem } from '../src/types.ts';

const E = (step = 0.5, work?: number): Exercise => ({ id: 'e', name: 'E', direction: 'Cup', description: '', perLocation: false, twoHanded: true, step, ...(work ? { work: { B: work } } : {}) });
const I = (p: Partial<Protocol> = {}, more: Partial<PlanItem> = {}): PlanItem => ({ id: 'i', exerciseId: 'e', protocol: { type: 'reps', sets: 3, reps: 5, repsMax: null, secs: null, ...p }, restSec: 180, optional: false, note: '', role: 'progress', ...more });
const iso = { type: 'iso' as const, reps: null, secs: 10 };
const kind = (e: Exercise, i = I()) => { const g = progressionOf(i, e); return [g.kind, g.top ?? g.goal]; };
type Row = [kg: number, reps: number[]];
const run = (rows: Row[], i: PlanItem, e: Exercise): Workout[] => rows.map(([kg, r], n) => ({ ...nextWorkout('b', 'Dom', addDays('2026-01-01', n * 6)), id: `w${n}`, startedAt: n, finishedAt: n, status: 'done', items: [{ ...makeItem(i, e), sets: r.map((x) => ({ done: true, w: { B: kg }, r: { B: x } })) }] }));
const next = (rows: Row[], i = I(), e = E()) => { const ws = run(rows, i, e), cur = { ...nextWorkout('b', 'Dom', addDays('2026-01-01', rows.length * 6)), items: [makeItem(i, e)] }; return { ws, cur, tip: suggest(ws, cur, cur.items[0], e)[0], on: nextFor(ws, cur, cur.items[0], e), set: prefill(cur, ws, [e]).items[0] }; };
const block = (i = I()): Block => ({ id: 'b', name: 'B', priorities: '', pos: 0, status: 'active', order: 1, days: [{ id: 'd', name: 'D', rest: false, items: [i] }] });
const five = [5, 5, 5], bad = [5, 4, 4];

test('the least step decides between weight and repetitions', () => {
  assert.equal(kind(E(0.5, 20))[0], 'weight');
  assert.equal(kind(E(1, 24))[0], 'weight');
  assert.deepEqual(kind(E(1, 16)), ['heavy', 5]);
  assert.deepEqual(kind(E(2.5, 20)), ['heavy', 7]);
  assert.deepEqual(kind(E(5, 10)), ['heavy', 11], 'never without end');
  assert.deepEqual([kind(E(0.5, 30), I({ type: 'max', reps: null })), kind(E(1, 16), I({ type: 'max', reps: null }))], [['weight', 10], ['weight', 13]]);
});
test('strength, muscle and holds have their own paths', () => {
  assert.equal(progressionOf(I({ reps: 8, repsMax: 12 }, { role: 'size' }), E(0.5, 30)).path!.name, 'Hipertrofia');
  assert.deepEqual(kind(E(0.5, 30), I({ reps: 8 }, { role: 'size' })), ['double', 11]);
  const secs = (n: number, e: Exercise) => progressionLabel(I({ ...iso, secs: n }), e).split(',')[0];
  assert.deepEqual([secs(8, E(1.25, 10)), secs(8, E(1.25, 40)), secs(5, E(1.25, 40)), secs(20, E(1.25, 40))], ['od 6 do 12 s', 'od 8 do 12 s', 'od 5 do 9 s', 'od 18 do 22 s']);
  // Holds for strength stay short, however big a step of weight is; a big one only starts lower.
  for (const [e, low] of [[E(0.5, 30), 8], [E(1.25, 22), 8], [E(1.25, 20), 6], [E(5, 12), 6]] as const) assert.equal(progressionLabel(I(iso), e).split(',')[0], `od ${low} do 12 s`);
  assert.equal(progressionLabel(I({}, { role: 'rehab' }), E()), '');
});
test('without a typed weight the first trainings tell how big the step is', () => {
  assert.equal(next([[16, five]], I(), E(1)).on.item.at, 0);
  assert.deepEqual([next([[16, five]], I(), E(1)).tip.unit, next([[36, five]], I(), E(1)).tip.unit], ['kg', 'kg']);
  assert.deepEqual([[16, 1], [36, 1]].map(([kg, step]) => next([[kg, five]], I(), E(step)).set.sets[0].r.B), [3, 5], '17 kg from three repetitions, 37 kg straight away');
});
test('goes on by itself: heavier and the next progression, already taken in the training', () => {
  const a = next([[30, five], [31, five], [32, bad], [32, bad], [32, bad]]);
  assert.equal(a.on.item.at, 1);
  assert.deepEqual([a.tip.from, a.tip.to], [32, 32.5]);
  assert.match(a.tip.why!, /^teraz ciężej, od 3 do 5 powtórzeń$/);
  assert.deepEqual([a.set.w.B, a.set.sets[0].r.B], [32.5, 3]);
});
test('a step that works stays, a break and another plan start again', () => {
  assert.equal(next([[30, five], [31, five], [32, five], [33, five], [34, five]]).on.item.at, 0);
  const x = next([[30, five], [30, bad], [30, bad], [30, bad]]);
  assert.equal(x.on.item.at, 1);
  assert.equal(nextFor(x.ws, { ...x.cur, blockId: 'other' }, x.cur.items[0], E()).item.at, 0);
});
test('stands only at the end of the path, and each change is written down', () => {
  const rows: Row[] = [[30, five], ...Array.from({ length: 6 }, (): Row => [30, bad])], ws = run(rows, I(), E());
  const p = plateaus(ws.slice(0, 5), block(), [E()])[0];
  assert.deepEqual([p.state, p.stands, p.path!.at, p.moves.length], ['check', true, 1, 1]);
  const all = run([...rows, ...Array.from({ length: 5 }, (): Row => [30, bad])], I(), E()), q = plateaus(all, block(), [E()])[0];
  assert.deepEqual([q.state, q.path!.at, q.path!.of], ['stuck', 1, 2]);
  assert.deepEqual(pastHints(all, [block()], [E()]).map((h) => h.answer), ['Apka przeszła na „Ciężej od mniejszej liczby powtórzeń”']);
});
test('strength that stands goes heavier from fewer repetitions and climbs back to those of the plan', () => {
  const lab = (step: number, kg: number) => {
    const e = E(step, kg), i = I(), ws: Workout[] = [];
    // Does what the app writes in; `reps` are the sets really done, missing: all of them.
    const go = (reps?: number[], effort: Effort = 'ok') => {
      const n = ws.length, w = prefill({ ...nextWorkout('b', 'Dom', addDays('2026-01-01', n * 6)), id: `w${n}`, startedAt: n, finishedAt: n, items: [makeItem(i, e)] }, ws, [e]), it = w.items[0];
      if (!n) it.w = { B: kg };
      ws.push({ ...w, status: 'done', items: [{ ...it, effort, sets: it.sets.map((s, k) => ({ ...s, done: true, w: { B: it.w.B }, r: { B: reps?.[k] ?? s.r.B } })) }] });
      return [it.w.B, it.sets[0].r.B];
    };
    return { go, ws, i, e };
  };
  const a = lab(1.25, 40);
  for (let n = 0; n < 3; n++) a.go([5, 5, 5], 'hard');
  assert.deepEqual([a.go(), a.go(), a.go(undefined, 'hard'), a.go()], [[41.25, 3], [41.25, 4], [41.25, 5], [42.5, 3]]);
  assert.equal(protocolLabel(a.ws.at(-1)!.items[0].protocol), '3×3–5');
  assert.equal(variantKey(a.ws.at(-1)!.items[0]), variantKey(a.i), 'still the same sets of the plan');
  // Another plan starts from the plain sets, with what fits them.
  const next = prefill({ ...nextWorkout('other', 'Dom', addDays(a.ws.at(-1)!.date, 6)), items: [makeItem(a.i, a.e)] }, a.ws, [a.e]).items[0];
  assert.deepEqual([next.w.B, next.sets[0].r.B, next.baseReps], [40, 5, undefined]);
  // A big step of weight goes this way from the start, and has to be earned with more repetitions.
  const b = lab(1.25, 20), c = lab(2.5, 25);
  assert.deepEqual([b.go(), b.go(), b.go(), b.go(), b.go()], [[20, 5], [21.25, 3], [21.25, 4], [21.25, 5], [22.5, 3]]);
  // 27,5 kg for 3 does not fit yet, so repetitions grow with 25 kg first.
  assert.deepEqual([c.go(undefined, 'hard'), c.go(undefined, 'hard')], [[25, 5], [25, 6]]);
  assert.equal(protocolLabel(c.ws.at(-1)!.items[0].protocol), '3×3–7');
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
const rated = (e: Exercise, i: PlanItem, rows: Row[], effort: Effort) => { const ws = run(rows, i, e); ws.at(-1)!.items[0].effort = effort; const cur = { ...nextWorkout('b', 'Dom', addDays(ws.at(-1)!.date, 6)), items: [makeItem(i, e)] }; return suggest(ws, cur, cur.items[0], e)[0]; };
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
  assert.deepEqual([{ reps: 5 }, { reps: 8, repsMax: 11 }, { type: 'iso', secs: 8 }, { type: 'max' }].map((p) => tryReps({ type: 'reps', sets: 3, ...p } as Protocol)), [3, 4, 4, 4]);
  i = tried(i, 'B', 25, 5, E()); assert.equal(i.w.B, 25);
  i = tried(i, 'B', 10, 5, E()); assert.equal(i.w.B, 27.5);
  i = tried(i, 'B', 0, 5, E());
  assert.deepEqual([i.w.B, i.found, warmText(i), i.sets.some((s) => s.done)], [27.5, { B: true }, '20/25/27,5 kg', false]);
  const two = tried(tried({ ...makeItem(I(), { ...E(), twoHanded: false }), w: { P: 20, L: 10 } } as WorkoutItem, 'P', 25, 5, E()), 'L', -10, 5, E());
  assert.deepEqual([two.warm!.length, two.w, two.found, warmText(two)], [1, { P: 25, L: 9 }, { L: true }, 'P 20 · L 10 kg']);
});
test('weight raised during the session: the last one counts', () => {
  const go = (effort: Effort) => { const i = I({ reps: 8, repsMax: 11 }, { role: 'size' }), e = E(1.25), ws = run([[29, [8, 8, 8]]], i, e), it = ws[0].items[0]; it.sets[0].w.B = 26.5; it.sets[1].w.B = 27.5; it.effort = effort; const cur = { ...nextWorkout('b', 'Dom', addDays(ws.at(-1)!.date, 6)), items: [makeItem(i, e)] }; return suggest(ws, cur, cur.items[0], e)[0]; };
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
test('missed trainings: the same again after two weeks, lighter after three, and nothing grows meanwhile', () => {
  const back = (rows: Row[], days: number, i = I(), e = E(1.25, 40)) => { const ws = run(rows, i, e), cur = { ...nextWorkout('b', 'Dom', addDays(ws.at(-1)!.date, days)), items: [makeItem(i, e)] }, it = prefill(cur, ws, [e]).items[0]; return [it.w.B, it.sets[0].r.B]; };
  const up: Row[] = [[40, five], [41.25, five], [42.5, five]];
  assert.deepEqual([6, 13, 14, 20, 21, 41, 42].map((d) => back(up, d)[0]), [43.75, 43.75, 42.5, 42.5, 40, 40, 38.75]);
  const heavy: Row[] = [[42.5, five], [42.5, bad], [42.5, bad], [43.75, [3, 3, 3]], [43.75, [4, 4, 4]]], ws = run(heavy, I(), E(1.25, 40));
  ws.slice(3).forEach((w) => { w.items[0].baseReps = { reps: 5, repsMax: null }; w.items[0].protocol = { ...w.items[0].protocol, reps: 3, repsMax: 5 }; });
  const at = (d: number) => { const cur = { ...nextWorkout('b', 'Dom', addDays(ws.at(-1)!.date, d)), items: [makeItem(I(), E(1.25, 40))] }, it = prefill(cur, ws, [E(1.25, 40)]).items[0]; return [it.w.B, it.sets[0].r.B, protocolLabel(it.protocol)]; };
  assert.deepEqual([at(6), at(15), at(25)], [[43.75, 5, '3×3–5'], [43.75, 4, '3×3–5'], [40, 5, '3×5']]);
  const size = I({ reps: 8, repsMax: 11 }, { role: 'size' });
  assert.deepEqual([6, 15, 25].map((d) => back([[20, [9, 9, 9]]], d, size, E(1.25, 20))), [[20, 10], [20, 9], [18.75, 8]]);
  const held = I({ ...iso, secs: 10 });
  assert.deepEqual([15, 25].map((d) => back([[30, [12, 12, 12]]], d, held)), [[30, 12], [28.75, 10]]);
  const rare = run(up, I(), E(1.25, 40)).map((w, n) => ({ ...w, date: addDays('2026-01-01', n * 14) }));
  assert.equal(prefill({ ...nextWorkout('b', 'Dom', addDays('2026-01-01', 42)), items: [makeItem(I(), E(1.25, 40))] }, rare, [E(1.25, 40)]).items[0].w.B, 43.75, 'every two weeks is a rhythm, not a break');
});
