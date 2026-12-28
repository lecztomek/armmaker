import test from 'node:test';
import assert from 'node:assert/strict';
import { ratePlan } from '../src/rating.ts';
import { planEffect } from '../src/effect.ts';
import { makeItem, nextKg, progressionLabel } from '../src/logic.ts';
import { analyse } from '../src/analysis.ts';
import { starterPlan } from '../src/seed.ts';
import type { Block, Workout } from '../src/types.ts';

const { block, exercises } = starterPlan(0), now = '2026-03-01';
const rate = (b: Block, ws: Workout[] = []) => ratePlan(b, exercises, ws, [], now)!;
const area = (b: Block, id: string, ws: Workout[] = []) => rate(b, ws).areas.find((a) => a.id === id)!;
const text = (b: Block, id: string, ws: Workout[] = []) => area(b, id, ws).tips.join(' | ');

test('a sensible plan scores well, a careless one badly', () => {
  const day = block.days[0], careless = { ...block, priorities: '', days: [day, day, day, day] };
  const good = rate(block), bad = rate(careless);
  assert.ok(good.score > 6 && good.score <= 10, `${good.score}`);
  assert.ok(bad.score < good.score - 1.5, `${bad.score} against ${good.score}`);
  assert.ok(good.first.length <= 3);
  assert.equal(ratePlan({ ...block, days: [] }, exercises, [], [], now), null);
});

test('every area says what to change', () => {
  const only = { ...block, priorities: 'Cup', days: [block.days[1]] };
  assert.match(text(only, 'balance'), /Pronacja: nie ma w planie.*Back drag albo Kąt łokcia: nie ma w planie/);
  assert.match(text(only, 'balance'), /tył barku/);
  assert.match(text(only, 'rest'), /co najmniej 2 dni wolne/);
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
  assert.deepEqual(nextKg([done(40)], block, { ...item, role: 'maintain' }, exercises, 'Dom', now), { P: 41, L: 41 });
  assert.deepEqual(nextKg([done(40)], block, { ...item, role: 'rehab' }, exercises, 'Dom', now), { P: 40, L: 40 });
  const holds = nextKg([done(40)], block, { ...item, protocol: { type: 'iso', sets: 3, secs: 10 } }, exercises, 'Dom', now)!;
  assert.ok(holds.P! > 33 && holds.P! < 37, `${holds.P}`);
});

test('strength and size follow different rules', () => {
  const ex = exercises.filter((e) => e.id === 'wrist'), rest = { id: 'r', name: '', rest: true, items: [] };
  const plan = (reps: number, sets: number, days: number): Block => ({ ...block, priorities: 'Cup', days: Array.from({ length: 7 }, (_, n) => (n % 2 === 0 && n / 2 < days ? { id: `d${n}`, name: '', rest: false, items: [{ ...block.days[1].items[0], id: `i${n}`, protocol: { type: 'reps' as const, sets, reps, repsMax: null } }] } : rest)) });
  const e = (r: number, s: number, d: number) => planEffect(plan(r, s, d), ex)!;
  assert.ok(e(5, 3, 2).strength > e(12, 3, 2).strength + 0.15, 'heavy work for strength');
  assert.equal(e(6, 3, 2).mass, e(12, 3, 2).mass, 'any load for size');
  const five = e(5, 3, 2).mass / e(12, 3, 2).mass, three = e(3, 3, 2).mass / e(12, 3, 2).mass;
  assert.ok(five > 0.85 && five < 1 && three < 0.7, `very short sets give less: ${five} ${three}`);
  assert.ok(e(5, 3, 2).strength > e(5, 6, 1).strength, 'more often for strength');
  assert.ok(Math.abs(e(10, 4, 2).mass - e(10, 8, 1).mass) < 1e-9, 'not for size');
  const more = (k: 'strength' | 'mass') => e(5, 5, 3)[k] - e(5, 3, 3)[k];
  assert.ok(more('mass') > 2 * more('strength'), 'strength levels off sooner');
});

test('the aim changes the verdict, and the suggested changes really help', () => {
  const rest = block.days[2], few = { ...block.days[1], items: block.days[1].items.slice(0, 1) }, cup = { ...block, priorities: 'Cup', days: [few, rest, few, rest, few, rest, rest] } /* 9 heavy sets */, heavy = rate({ ...cup, aim: 'strength' }), light = rate({ ...cup, aim: 'mass' }), size = rate({ ...block, aim: 'mass' });
  assert.ok(heavy.score > light.score, `${heavy.score} ${light.score}`);
  assert.ok(size.changes.length > 0 && size.changes.every((c) => c.gain > 0 && c.mass > size.effect!.mass));
  assert.match(text({ ...block, aim: 'mass' }, 'mass'), /Masa rośnie od liczby serii/);
});

test('sparrings load the arm like trainings', () => {
  const fight = (n: number): Workout => ({ id: `s${n}`, kind: 'sparring', blockId: null, blockName: '', dayIndex: null, title: 'Sparing', date: `2026-02-${n}`, location: '', startedAt: 1, finishedAt: 1, status: 'done', items: [], recoveryDays: 2, log: '' });
  assert.equal(area(block, 'rest').tips.length, 0);
  assert.match(text(block, 'rest', [10, 15, 20, 25].map(fight)), /sparing licz jak trening/);
});

test('hypertrophy is a role of its own', () => {
  const wrist = block.days[1].items[0], as = (role: 'progress' | 'size', reps: number): Block => ({ ...block, aim: 'strength', priorities: '', days: [{ ...block.days[1], items: [{ ...wrist, role, protocol: { type: 'reps', sets: 4, reps } }] }, block.days[2]] });
  const min = (b: Block) => analyse(b, exercises).weeks['Zginacze nadgarstka'].min;
  assert.deepEqual([min(as('progress', 5)), min(as('size', 10))], [5, 10], 'size needs more sets, whatever the plan is for');
  assert.match(text(as('size', 3), 'mass'), /rola „Hipertrofia”, a 4×3 daje mało masy/);
  assert.doesNotMatch(text(as('size', 10), 'mass'), /rola „Hipertrofia”/);
  assert.ok(progressionLabel({ ...wrist, role: 'size', protocol: { type: 'reps', sets: 3, reps: 8, repsMax: 12 } }, exercises.find((e) => e.id === 'wrist')).startsWith('do 12 powt., potem'));
  assert.ok(!rate(as('size', 10)).changes.some((c) => /po 5 powtórzeń/.test(c.text)));
});
