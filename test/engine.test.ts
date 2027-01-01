import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { addDays } from '../src/base.ts';
import { decide } from '../src/engine/index.ts';
import { advance, START, type Mark, type PathRules } from '../src/engine/path.ts';
import type { Input, State } from '../src/engine/types.ts';
import { DEFAULT_PRESETS } from '../src/methods.ts';
import type { Effort, Exercise, PlanItem, Protocol, Role, WorkoutItem } from '../src/types.ts';

/** One training: weight, what was done in each set, and how it felt. `low`: with fewer repetitions than the plan has. */
type Row = [kg: number, done: number[], effort?: Effort, low?: true];
interface Case { rows: Row[]; reps?: number; top?: number; secs?: number; rule?: string; role?: Role; step?: number; /** Days since the last training. */ away?: number; hands?: 2 }
const DAY = '2026-01-01';
function input({ rows, reps = 5, top, secs, rule, role, step = 1.25, away = 6 }: Case): Input {
  const protocol: Protocol = { type: secs ? 'iso' : 'reps', sets: 3, reps: secs ? null : reps, repsMax: top ?? null, secs: secs ?? null }, preset = DEFAULT_PRESETS.find((p) => p.id === rule);
  const item: PlanItem = { id: 'i', exerciseId: 'e', protocol, restSec: 120, optional: false, note: '', ...(role && { role }), ...(preset && { progression: preset.rule }) };
  const ex: Exercise = { id: 'e', name: 'Curl', twoHanded: true, perLocation: false, step } as Exercise;
  const past = rows.map(([kg, done, effort, low], n) => ({
    date: addDays(DAY, n * 6), here: true,
    item: { ...item, name: '', twoHanded: true, skipped: false, log: '', w: { B: kg }, effort, protocol: { ...protocol, sets: Math.max(3, done.length), ...(low && { reps: reps - 2, repsMax: reps }) }, ...(low && { baseReps: { reps, repsMax: null } }), sets: done.map((r) => ({ done: true, w: { B: kg }, r: { B: r } })) } as WorkoutItem,
  })).reverse();
  return { today: addDays(past[0]?.date ?? DAY, away), item: { ...item, twoHanded: true }, ex, past };
}
const say = (c: Case) => { const [a] = decide(input(c)).hands; return a && [a.state, a.from, a.to, a.unit]; };

/** One table with everything the engine can say. */
const TABLE: [why: string, c: Case, expected: [State, number, number, string]][] = [
  ['all sets done: more weight', { rows: [[40, [5, 5, 5], 'ok']] }, ['up', 40, 41.25, 'kg']],
  ['a repetition missing: the same again', { rows: [[40, [5, 5, 4]]] }, ['repeat', 40, 40, 'kg']],
  ['only just: the same again', { rows: [[40, [5, 5, 5], 'hard']] }, ['repeat', 40, 40, 'kg']],
  ['much in reserve: a bigger jump', { rows: [[40, [5, 5, 5], 'easy']] }, ['light', 40, 42.5, 'kg']],
  ['far from the goal: weight off', { rows: [[40, [3, 3, 2]]] }, ['heavy', 40, 35, 'kg']],
  ['pain comes before everything', { rows: [[40, [5, 5, 5], 'pain']] }, ['pain', 40, 40, 'kg']],
  ['2 trainings without a gain: fewer repetitions with more weight', { rows: [[40, [5, 5, 5]], [41.25, [5, 5, 4]], [41.25, [5, 5, 4]], [41.25, [5, 5, 4]]] }, ['switch', 41.25, 42.5, 'kg']],
  ['on that step: one repetition more', { rows: [[40, [5, 5, 5]], [41.25, [5, 5, 4]], [41.25, [5, 5, 4]], [41.25, [5, 5, 4]], [42.5, [3, 3, 3], 'ok', true]] }, ['climb', 3, 4, 'powt.']],
  ['a step of the path has ended with sets missing: a little off', { role: 'size', reps: 10, rows: [[40, [10, 9, 9]], [40, [10, 9, 9]], [40, [10, 9, 9]]] }, ['step', 40, 37.5, 'kg']],
  ['repetitions, then weight: one more', { rule: 'double', top: 8, rows: [[40, [6, 6, 6]]] }, ['climb', 6, 7, 'powt.']],
  ['repetitions, then weight: at the top', { rule: 'double', top: 8, rows: [[40, [8, 8, 8]]] }, ['up', 40, 41.25, 'kg']],
  ['sets, then weight: one more set', { rule: 'sets', rows: [[40, [5, 5, 5]]] }, ['climb', 40, 40, 'kg']],
  ['sets, then weight: at the top', { rule: 'sets', rows: [[40, [5, 5, 5, 5, 5]]] }, ['up', 40, 41.25, 'kg']],
  ['time, then weight', { rule: 'hold', secs: 10, rows: [[40, [10, 10, 10]]] }, ['climb', 10, 12, 's']],
  ['time, then weight: at the top the weight grows', { rule: 'hold', secs: 10, rows: [[40, [12, 12, 12]]] }, ['up', 40, 41.25, 'kg']],
  ['and starts again a step below the plan', { rule: 'hold', secs: 10, rows: [[41.25, [8, 8, 8]]] }, ['climb', 8, 10, 's']],
  ['two steps, when the weight grows by much', { rule: 'hold', secs: 10, rows: [[15, [6, 6, 6]]] }, ['climb', 6, 8, 's']],
  ['much in reserve skips a step', { rule: 'hold', secs: 10, rows: [[15, [6, 6, 6], 'easy']] }, ['light', 6, 10, 's']],
  ['by feel: twice as much', { rule: 'feel', rows: [[40, [5, 5, 5], 'easy']] }, ['up', 40, 42.5, 'kg']],
  ['13 days change nothing', { away: 13, rows: [[40, [5, 5, 5]]] }, ['up', 40, 41.25, 'kg']],
  ['2 weeks: the same again', { away: 14, rows: [[40, [5, 5, 5]]] }, ['pause', 40, 40, 'kg']],
  ['3 weeks: about 5% off', { away: 21, rows: [[40, [5, 5, 5]]] }, ['back', 40, 37.5, 'kg']],
  ['6 weeks: about 10% off', { away: 42, rows: [[40, [5, 5, 5]]] }, ['back', 40, 36.25, 'kg']],
  ['pain and 2 weeks off: the same weight', { away: 15, rows: [[40, [5, 5, 5], 'pain']] }, ['pain', 40, 40, 'kg']],
  ['pain and a long break: no less careful than without it', { away: 30, rows: [[40, [5, 5, 5], 'pain']] }, ['back', 40, 37.5, 'kg']],
  ['a lighter week changes nothing: on from the last full training', { rows: [[40, [5, 5, 5]], [40, [5, 5]]] }, ['up', 40, 41.25, 'kg']],
  ['also with less weight', { rows: [[40, [5, 5, 5]], [35, [5, 5]]] }, ['up', 40, 41.25, 'kg']],
  ['and it is no reason to go to the next step', { rows: [[40, [5, 5, 5]], [41.25, [5, 5, 5]], [41.25, [5, 5]], [41.25, [5, 5]]] }, ['up', 41.25, 42.5, 'kg']],
  ['a set left out because it failed still counts', { rows: [[40, [5, 5, 5]], [41.25, [5, 3]]] }, ['repeat', 41.25, 41.25, 'kg']],
  ['a careful day after pain counts', { rows: [[40, [5, 5, 5], 'pain'], [40, [5, 5]]] }, ['repeat', 40, 40, 'kg']],
  ['always one set less: this is how it is trained', { rows: [[40, [5, 5, 5]], [45, [5, 5]], [45, [5, 5]], [45, [5, 5]]] }, ['switch', 45, 46.25, 'kg']],
];
for (const [why, c, expected] of TABLE) test(`engine: ${why}`, () => assert.deepEqual(say(c), expected));

test('engine: nothing to say without a past, or without a progression', () => {
  assert.deepEqual(decide(input({ rows: [] })).hands, []);
  assert.deepEqual(decide(input({ rows: [[40, [5, 5, 5]]], role: 'rehab' })).hands, []);
});
test('engine: a hand left out the last time goes by its own last training', () => {
  const i = input({ rows: [[40, [5, 5, 5]], [41.25, [5, 5, 5]]] }), both = { ...i, item: { ...i.item, twoHanded: false }, ex: { ...i.ex!, twoHanded: false }, past: i.past.map((x, n) => ({ ...x, item: { ...x.item, twoHanded: false, sets: x.item.sets.map((s) => ({ ...s, w: { P: s.w.B, ...(n && { L: s.w.B }) }, r: { P: s.r.B, ...(n && { L: s.r.B }) } })) } })) };
  const d = decide(both);
  assert.deepEqual(d.hands.map((a) => [a.hand, a.state, a.from, a.to]), [['P', 'up', 41.25, 42.5], ['L', 'up', 40, 41.25]]);
  assert.deepEqual(d.weights, { P: 41.25, L: 40 });
});
test('engine: a set more in the plan does not hide that the weight is too heavy', () => {
  const four = (c: Case) => { const i = input(c); return decide({ ...i, item: { ...i.item, protocol: { ...i.item.protocol, sets: 4 } } }).hands[0]; };
  const a = four({ rows: [[35, [5, 5, 2]], [35, [5, 5, 3, 3]]] });
  assert.deepEqual([a.state, a.to < 35], ['heavy', true]);
  assert.equal(four({ rows: [[35, [5, 5, 2]]] }).state, 'repeat', 'once may be a bad day');
});
test('engine: an easy training is not called a bigger step when it is the usual one', () => {
  const why = (step: number) => { const i = input({ rows: [[35, [5, 5, 5], 'easy']] }); return decide({ ...i, ex: { ...i.ex!, step } }).hands[0]; };
  assert.deepEqual([why(1.25).to, why(1.25).why], [36.25, 'było lekko']);
  assert.ok(why(0.5).to > 36 && why(0.5).why === 'było za lekko, stąd większy skok');
});
test('engine: a big step after a short break is not added by the back door', () => {
  // Without a rough weight in the exercise the size of a step is known only from its trainings.
  const [a] = decide(input({ step: 2.5, away: 14, rows: [[47.5, [5, 5, 5], 'ok', true], [47.5, [5, 5, 5], 'ok', true]] })).hands;
  assert.deepEqual([a.state, a.to], ['pause', 47.5]);
});

test('path: every transition', () => {
  const rules: PathRules = { hands: ['B'], timed: false, sets: 3, of: 3, after: 2, back: { 1: 0 } }, m = (kg: number, r: number): Mark => ({ date: DAY, kg: { B: kg }, reps: { B: [r, r, r] } });
  const run = (...l: [number, number][]) => l.reduce((s, [kg, r]) => advance(s, m(kg, r), rules), START), brief = (s: typeof START) => [s.at, s.since, s.fresh, s.back];
  assert.deepEqual(brief(run([40, 5])), [0, 0, false, false], 'the first training is a gain');
  assert.deepEqual(brief(run([40, 5], [40, 5])), [0, 1, false, false]);
  assert.deepEqual(brief(run([40, 5], [40, 5], [40, 5])), [1, 0, true, false], 'no gain twice: the next step');
  assert.deepEqual(brief(run([40, 5], [40, 5], [40, 5], [41, 5])), [0, 0, false, true], 'more weight on a step with a way back');
  assert.deepEqual(brief(run([40, 5], [40, 5], [40, 5], [40, 5], [40, 5], [40, 5])), [2, 0, true, false]);
  assert.deepEqual(brief(run([40, 5], [40, 5], [40, 5], [40, 5], [40, 5], [40, 5], [40, 5], [40, 5], [40, 5], [40, 5])), [2, 3, false, false], 'the last step stays');
  assert.deepEqual(brief(run([40, 5], [40, 5], [38, 5])), [0, 0, false, false], 'taking weight off is a new start');
  assert.deepEqual(START.moves, [], 'the start is never changed');
});

/** Whatever was done, a state means what it says. */
test('engine: the promises hold on random pasts', () => {
  let seed = 7;
  const rnd = () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32, pick = <T,>(l: T[]): T => l[Math.floor(rnd() * l.length)], seen = new Set<State>();
  for (let n = 0; n < 4000; n++) {
    let kg = 40;
    const step = pick([0.5, 1.25, 2.5]), secs = pick([undefined, undefined, 10]), goal = secs ?? pick([5, 8]);
    const c: Case = { step, secs, reps: goal, rule: pick([undefined, undefined, 'classic', 'double', 'sets', 'hold', 'feel']), away: pick([3, 6, 6, 13, 14, 20, 21, 41, 42, 90]), rows: Array.from({ length: 1 + Math.floor(rnd() * 6) }, (): Row => [kg += pick([0, 0, step]), Array.from({ length: 3 }, () => Math.max(1, goal + pick([-3, -1, 0, 0, 0, 1, 4]))), pick<Effort | undefined>([undefined, 'easy', 'ok', 'hard', 'pain'])]) };
    const i = input(c), before = JSON.stringify(i), { hands: [a] } = decide(i), told = JSON.stringify([c, a]);
    assert.equal(JSON.stringify(i), before, 'the input is never changed');
    assert.deepEqual(decide(i).hands[0], a, 'the same input, the same answer');
    if (!a) continue;
    seen.add(a.state);
    const hurt = c.rows.at(-1)![2] === 'pain';
    assert.equal(a.state === 'pain', hurt && c.away! < 21, told);
    if (a.state === 'up' || (a.state === 'light' && a.unit === 'kg')) assert.ok(a.unit === 'kg' && a.to > a.from, told);
    if (a.state === 'climb') assert.ok(a.to > a.from || a.sets, told);
    if (a.state === 'heavy') assert.ok(a.to < a.from, told);
    // The same weight is lighter too, when there are fewer repetitions to do with it.
    if (a.state === 'back') assert.ok(a.to < a.from || (a.to === a.from && decide(i).rule.kind === 'heavy'), told);
    if (a.state === 'repeat' || a.state === 'pain') assert.equal(a.to, a.from, told);
    if (a.state === 'pause') assert.ok(c.away! >= 14 && c.away! < 21, told);
    if (c.away! >= 21) assert.equal(a.state, 'back', told);
    if (a.unit === 'kg' && a.to !== a.from) assert.ok(Math.abs(a.to / step - Math.round(a.to / step)) < 1e-6 && a.to <= a.from * 1.16 + step, told);
  }
  assert.ok(seen.size >= 8, [...seen].join());
});

test('every state is described, and nothing else is', () => {
  const doc = readFileSync(new URL('../docs/silnik.md', import.meta.url), 'utf8'), types = readFileSync(new URL('../src/engine/types.ts', import.meta.url), 'utf8');
  const inCode = [...types.slice(types.indexOf('type State'), types.indexOf('interface Suggestion')).matchAll(/\| '(\w+)'/g)].map((x) => x[1]), part = doc.slice(doc.indexOf('## 3.'), doc.indexOf('## Czego')), inDoc = [...part.matchAll(/^\| `(\w+)` \|/gm)].map((x) => x[1]);
  assert.deepEqual([...inDoc].sort(), [...inCode].sort());
  assert.deepEqual([...new Set(TABLE.map(([, , e]) => e[0]))].sort(), [...inCode].sort(), 'and has its own row in the table of tests');
});
