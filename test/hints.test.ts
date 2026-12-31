import test from 'node:test';
import assert from 'node:assert/strict';
import { answered, easing, GO_ON, lightHint, NOT_TIRED, REST, pastHints, restAnswer, stuckHint, tiredHint } from '../src/hints.ts';
import { addDays, makeItem } from '../src/logic.ts';
import { hold, plateaus, stuckOnes } from '../src/plateau.ts';
import type { Block, Exercise, PlanItem, Workout } from '../src/types.ts';

const ex: Exercise = { id: 'press', name: 'Press', direction: 'Cup', description: '', perLocation: true, twoHanded: true, step: 0.5 };
const item: PlanItem = { id: 'i', exerciseId: 'press', protocol: { type: 'reps', sets: 3, reps: 5, repsMax: null, secs: null }, restSec: 180, optional: false, note: '', role: 'progress', progression: { on: true, kind: 'weight', step: 0.5, sessions: 1, preset: 'classic' } };
const b: Block = { id: 'b', name: 'B', priorities: '', pos: 0, status: 'active', order: 1, days: [{ id: 'd', name: 'D', rest: false, items: [item] }] };
const run = (...kg: number[]): Workout[] => kg.map((k, n) => ({ id: `w${n}`, kind: 'training', blockId: 'b', blockName: 'B', dayIndex: 0, title: 'D', date: addDays('2026-01-01', n * 6), location: 'Dom', startedAt: n, finishedAt: n, status: 'done', items: [{ ...makeItem(item, ex), sets: [5, 5, 5].map((r) => ({ done: true, w: { B: k }, r: { B: r } })) }] }));

test('says what was best, what came after and which rule', () => {
  const h = stuckHint(stuckOnes(plateaus(run(30, 31, 31, 31, 31), b, [ex]))[0]);
  assert.deepEqual([h.title, h.why.length, h.why[0], h.why.at(-1)], ['Stoi: Press, 3×5', 5, 'Najlepiej 07.01.2026: 31\u00a0kg, 3×5', '3 treningi bez więcej kg i bez więcej powtórzeń']);
});
test('a lift that moved on its own is remembered, one still standing is not in the past', () => {
  assert.deepEqual(pastHints(run(30, 31, 31, 31, 31), [b], [ex]), []);
  assert.deepEqual(pastHints(run(30, 31, 31, 31, 31, 32), [b], [ex]).map((h) => [h.date, h.answer]), [['2026-01-31', 'Ruszyło bez zmian w planie']]);
});
test('a choice is kept once, with its reasons, also after the plan', () => {
  const p = stuckOnes(plateaus(run(30, 31, 31, 31, 31), b, [ex]))[0], next = answered(hold(b, p, '2026-01-25'), stuckHint(p), 'Jeszcze 2', '2026-01-25');
  const list = pastHints(run(30, 31, 31, 31, 31, 32), [next], [ex]);
  assert.deepEqual(list.map((h) => [h.answer, h.why.length]), [['Jeszcze 2', 5]]);
  assert.equal(pastHints([], [{ ...next, status: 'done' }], [ex]).length, 1);
});
test('length: only what was advised, not changes made by hand', () => {
  const lengths = [{ date: '2026-02-01', from: 8, to: 10, why: 'Rośnie' }, { date: '2026-02-02', from: 10, to: 10, why: 'Rośnie' }, { date: '2026-02-03', from: 10, to: 6, why: '' }];
  assert.deepEqual(pastHints([], [{ ...b, lengths }], [ex]).map((h) => h.answer), ['Zostaje 10 tygodni', 'Wydłużony z 8 do 10 tygodni']);
});
test('most standing at once points at tiredness, and the answer holds two weeks', () => {
  const one = plateaus(run(30, 31, 31, 31, 31), b, [ex])[0], up = { ...one, exerciseId: 'up', state: 'up' as const, stands: false }, belt = { ...one, exerciseId: 'belt', name: 'Belt', falling: true }, curl = { ...one, exerciseId: 'curl', name: 'Curl' };
  assert.equal(tiredHint([one, belt, up]), null);
  assert.equal(tiredHint([one, belt, curl, up, { ...up, exerciseId: 'v' }, { ...up, exerciseId: 'w' }]), null);
  const h = tiredHint([one, belt, curl, up])!;
  assert.deepEqual([h.why[0], h.why[1], h.why[2]], ['Stoi albo słabnie naraz 3 z 4 ćwiczeń, które plan rozwija', 'Press, Belt, Curl', 'W tym słabszy wynik mimo dużego wysiłku: 1']);
  const next = answered(b, h, NOT_TIRED, '2026-02-01');
  assert.deepEqual([restAnswer(next, '2026-02-14'), restAnswer(next, '2026-02-15')], [NOT_TIRED, undefined]);
});
test('long weeks at the limit: a lighter one is offered, not after a break and not over and over', () => {
  const at = (n: number, step = 3, effort = (k: number) => (k % 4 ? 'hard' : 'ok')) => run(...Array.from({ length: n }, () => 30)).map((w, k) => ({ ...w, date: addDays('2026-01-01', k * step), items: w.items.map((i) => ({ ...i, effort: effort(k) as never })) }));
  const long = at(17), now = '2026-02-19', ask = (ws: Workout[], day = now, blocks = [b]) => lightHint(ws, blocks, [], day);
  assert.match(ask(long)!.why[1], /„Ledwo” w 7\d% /);
  assert.equal(ask(at(13), '2026-02-07'), null, 'not six weeks yet');
  assert.equal(ask(at(17, 3, (k) => (k % 2 ? 'hard' : 'ok'))), null, 'half of it is not most');
  assert.equal(ask(long.filter((_, k) => k < 7 || k > 9)), null, 'a break was a rest');
  assert.equal(ask(long, '2026-03-05'), null, 'not trained lately');
  const more = at(60), said = (x: string) => [answered(b, ask(long)!, x, now)];
  assert.deepEqual(['2026-03-11', '2026-03-12'].map((d) => !!ask(more, d, said(GO_ON))), [false, true]);
  assert.deepEqual(['2026-04-08', '2026-04-09'].map((d) => !!ask(more, d, said(REST))), [false, true]);
  assert.deepEqual([easing(said(REST), '2026-02-25'), easing(said(REST), '2026-02-26'), easing(said(GO_ON), now)], [true, false, false]);
});
