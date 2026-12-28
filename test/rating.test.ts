import test from 'node:test';
import assert from 'node:assert/strict';
import { ratePlan } from '../src/rating.ts';
import { makeItem, nextKg } from '../src/logic.ts';
import { starterPlan } from '../src/seed.ts';
import type { Block, Workout } from '../src/types.ts';

const { block, exercises } = starterPlan(0), now = '2026-03-01';
const rate = (b: Block, ws: Workout[] = []) => ratePlan(b, exercises, ws, [], [], now)!;
const area = (b: Block, id: string, ws: Workout[] = []) => rate(b, ws).areas.find((a) => a.id === id)!;
const text = (b: Block, id: string, ws: Workout[] = []) => area(b, id, ws).tips.join(' | ');

test('a sensible plan scores well, a careless one badly', () => {
  const day = block.days[0], careless = { ...block, priorities: '', days: [day, day, day, day] };
  const good = rate(block), bad = rate(careless);
  assert.ok(good.score > 6 && good.score <= 10, `${good.score}`);
  assert.ok(bad.score < good.score - 1.5, `${bad.score} against ${good.score}`);
  assert.ok(good.first.length <= 3);
  assert.equal(ratePlan({ ...block, days: [] }, exercises, [], [], [], now), null);
});

test('every area says what to change', () => {
  const only = { ...block, priorities: 'Cup', days: [block.days[1]] };
  assert.match(text(only, 'balance'), /Pronacja: nie ma w planie.*Back drag albo Kąt łokcia: nie ma w planie/);
  assert.match(text(only, 'balance'), /tył barku/);
  assert.match(text(only, 'rest'), /co najmniej 2 dni wolne/);
  assert.match(text(only, 'kind'), /Prawie sama siła/);
  assert.match(text({ ...block, priorities: '' }, 'goal'), /Zaznacz 1–3 kierunki/);
  const off = { ...block, days: block.days.map((d) => ({ ...d, items: d.items.map((i) => (i.exerciseId === 'devon' ? { ...i, progression: { on: false, step: 1, sessions: 1 } } : i)) })) };
  assert.match(text(off, 'progress'), /progresja wyłączona: Devon/);
});

test('the plan is compared with what was really done', () => {
  const w = (n: number, sets: number): Workout => ({ id: `w${n}`, kind: 'training', blockId: null, blockName: '', dayIndex: 0, title: '', date: `2026-02-${String(n).padStart(2, '0')}`, location: 'Dom', startedAt: 1, finishedAt: 1, status: 'done',
    items: block.days[0].items.slice(0, 1).map((i) => { const it = makeItem(i, exercises.find((e) => e.id === i.exerciseId)!); return { ...it, sets: Array.from({ length: sets }, () => ({ done: true, r: { P: 5 }, w: { P: 20 } })) }; }) });
  assert.equal(rate(block).areas.some((a) => a.id === 'real'), false, 'nothing to compare with');
  assert.match(text(block, 'real', [w(5, 5), w(15, 5), w(25, 5)]), /więcej treningów, niż ostatnio robisz.*% więcej serii/);
  assert.equal(area(block, 'real', [2, 4, 5, 7, 8, 10, 11, 13, 14, 16, 17, 19, 20, 22, 23, 25, 26, 28].map((n) => w(n, 10))).tips.length, 0);
});

test('the plan shows the weight for the next time', () => {
  const item = block.days[3].items[0], ex = exercises.find((e) => e.id === 'devon')!, it = makeItem(item, ex);
  const done = (kg: number): Workout => ({ id: 'd', kind: 'training', blockId: block.id, blockName: '', dayIndex: 3, title: '', date: '2026-02-20', location: 'Dom', startedAt: 1, finishedAt: 1, status: 'done', items: [{ ...it, sets: it.sets.map((s) => ({ ...s, done: true, r: { P: 5, L: 5 }, w: { P: kg, L: kg } })) }] });
  assert.equal(nextKg([], block, item, exercises, 'Dom', now), null);
  assert.deepEqual(nextKg([done(40)], block, { ...item, role: 'progress' }, exercises, 'Dom', now), { P: 41, L: 41 });
  assert.deepEqual(nextKg([done(40)], block, { ...item, role: 'maintain' }, exercises, 'Dom', now), { P: 40, L: 40 });
  const holds = nextKg([done(40)], block, { ...item, protocol: { type: 'iso', sets: 3, secs: 10 } }, exercises, 'Dom', now)!;
  assert.ok(holds.P! > 33 && holds.P! < 37, `${holds.P}`);
});
