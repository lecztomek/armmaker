import test from 'node:test';
import assert from 'node:assert/strict';
import { addDays, makeItem } from '../src/logic.ts';
import { hold, mostStuck, newStart, plateaus, replaceIn, standing } from '../src/plateau.ts';
import type { Block, Effort, Exercise, PlanItem, Workout } from '../src/types.ts';

const ex: Exercise = { id: 'press', name: 'Press', direction: 'Cup', description: '', perLocation: true, twoHanded: true, step: 0.5 };
const item = (more: Partial<PlanItem> = {}): PlanItem => ({ id: 'i', exerciseId: 'press', protocol: { type: 'reps', sets: 3, reps: 5, repsMax: null, secs: null }, restSec: 180, optional: false, note: 'n', role: 'progress', progression: { on: true, kind: 'weight', step: 0.5, sessions: 1, preset: 'classic' }, ...more });
const block = (i = item()): Block => ({ id: 'b', name: 'B', priorities: '', pos: 0, status: 'active', order: 1, days: [{ id: 'd', name: 'D', rest: false, items: [i] }, { id: 'e', name: 'E', rest: false, items: [{ ...i, id: 'j' }] }] });
type Row = [kg: number, reps: number[], more?: { place?: string; day?: number; effort?: Effort }];
const run = (rows: Row[], i = item()): Workout[] => rows.map(([kg, reps, m], n) => ({
  id: `w${n}`, kind: 'training', blockId: 'b', blockName: 'B', dayIndex: 0, title: 'D', date: addDays('2026-01-01', m?.day ?? n * 6), location: m?.place ?? 'Dom', startedAt: n, finishedAt: n, status: 'done',
  items: [{ ...makeItem(i, ex), effort: m?.effort, sets: reps.map((r) => ({ done: true, w: { B: kg }, r: { B: r } })) }],
}));
const see = (rows: Row[], b = block(), i?: PlanItem) => plateaus(run(rows, i), b, [ex])[0];
const five = [5, 5, 5];

test('grows, is watched and then stands', () => {
  assert.equal(see([[30, five], [31, five]]).state, 'few');
  assert.equal(see([[30, five], [31, five], [32, five]]).state, 'up');
  assert.equal(see([[30, five], [31, five], [31, five], [31, five]]).state, 'check');
  const p = see([[30, five], [31, five], [31, five], [31, five], [31, five]]);
  assert.deepEqual([p.state, p.best, p.since, p.falling], ['stuck', 1, 3, false]);
});
test('two weaker in a row are enough; one weak day is not', () => {
  const up: Row[] = [[27.5, five], [28, five], [29, five], [30, five], [31, five]];
  const p = see([...up, [31, [5, 5, 4]], [31, [5, 4, 3]]]);
  assert.deepEqual([p.state, p.best, p.falling], ['stuck', 4, true]);
  assert.equal(see([...up, [31, [5, 5, 4]]]).state, 'up');
  assert.equal(see([...up, [31, [5, 5, 4]], [31, five]]).state, 'check');
});
test('one more repetition or more weight with fewer of them is a step forward', () => {
  assert.equal(see([[30, [5, 4, 4]], [30, [5, 5, 4]], [30, five], [30.5, [5, 4, 4]], [30.5, [5, 5, 4]]]).state, 'up');
});
test('pain, another place and a long break do not make it stand', () => {
  const s = five, b: Row[] = [[30, s], [31, s], [31, s], [31, s]];
  assert.equal(see([...b, [28, s, { effort: 'pain' }]]).state, 'check');
  assert.equal(see([[35, s, { place: 'Krk' }], [36, s, { place: 'Krk' }], [30, s], [31, s], [31, s]]).sessions.length, 3);
  assert.equal(see([[33, s], [33, s], [33, s], [33, s], [30, s, { day: 60 }]]).state, 'few');
});
test('a progression that waits a few trainings may stand that long', () => {
  const slow = item({ progression: { on: true, kind: 'weight', step: 0.5, pct: null, sessions: 4, goal: null } }), rows: Row[] = [[30, five], [31, five], [31, five], [31, five], [31, five]];
  assert.equal(see(rows, block(slow), slow).state, 'check');
});
test('only rehab is left alone; „maintain” of an older plan is judged as all the rest', () => {
  assert.deepEqual(plateaus(run([[30, five], [30, five], [30, five], [30, five]]), block(item({ role: 'rehab' })), [ex]), []);
  assert.equal(plateaus(run([[30, five], [30, five], [30, five], [30, five]]), block(item({ role: 'maintain' })), [ex]).length, 1);
});
test('two more trainings: asked again only after them', () => {
  const rows: Row[] = [[30, five], [30, five], [30, five], [30, five]], p = see(rows), b = hold(block(), p, '2026-01-20');
  assert.equal(p.state, 'stuck');
  assert.equal(see(rows, b).state, 'check');
  assert.equal(see([...rows, [30, five]], b).state, 'check');
  assert.equal(see([...rows, [30, five], [30, five]], b).state, 'stuck');
});
test('other sets start lighter and change in every session', () => {
  const p = see([[31, five], [31, five], [31, five], [31, five]]), next = item({ protocol: { type: 'reps', sets: 3, reps: 8, repsMax: null, secs: null } }), kg = newStart(p, next, ex);
  assert.deepEqual(kg, { B: 27.5 });
  const items = replaceIn(block(), p, next, kg).days.flatMap((d) => d.items);
  assert.deepEqual(items.map((i) => [i.id, i.protocol.reps, i.start, i.note]), [['i', 8, { kg: { B: 27.5 } }, 'n'], ['j', 8, { kg: { B: 27.5 } }, 'n']]);
  const other = { ...item(), exerciseId: 'belt' }, swapped = replaceIn(block(), p, other, newStart(p, other, { ...ex, id: 'belt' })).days[0].items[0];
  assert.deepEqual([swapped.id, swapped.exerciseId, swapped.start, swapped.note], ['i', 'belt', null, ''], 'nothing carries over to another exercise');
});
test('strained: weaker in spite of the effort, not just only just', () => {
  const hard = { effort: 'hard' as const }, up: Row[] = [[30, five, hard], [31, five, hard]], weak = [5, 4, 3];
  const tired = (...last: Row[]) => see([...up, ...last]).strained;
  assert.equal(tired([31, weak, hard], [31, weak, hard]), true);
  assert.equal(tired([31, five, hard], [31, five, hard]), false, 'the same result is not weaker');
  assert.equal(tired([31, weak, hard], [32, five, hard]), false, 'it grows');
  assert.equal(tired([31, weak, hard], [31, weak, { effort: 'ok' }]), false);
});
test('coming back after a bad day is no tiredness', () => {
  const p = (last: number[]) => see([[30, five], [31, five], [31, [3, 3, 2]], [31, [3, 3, 2]], [31, last]]);
  assert.deepEqual([p([4, 4, 3]), p([3, 3, 2])].map((x) => [x.stands, x.rising, standing([x]).stuck.length]), [[true, true, 0], [true, false, 1]]);
});
test('most of them at once', () => {
  let n = 0;
  const p = (state: 'stuck' | 'up' | 'few', exerciseId = `e${n++}`) => ({ state, stands: state === 'stuck', exerciseId }) as never;
  assert.equal(mostStuck([p('stuck'), p('stuck'), p('stuck'), p('up'), p('few')]), true);
  assert.equal(mostStuck([p('stuck'), p('stuck'), p('up')]), false);
  assert.equal(mostStuck([p('stuck', 'a'), p('stuck', 'a'), p('stuck', 'b')]), false, 'two kinds of sets are one exercise');
  assert.equal(mostStuck([p('stuck', 'a'), p('up', 'a'), p('stuck', 'b'), p('stuck', 'c')]), false, 'one of its kinds moves');
});
