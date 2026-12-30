import test from 'node:test';
import assert from 'node:assert/strict';
import { addDays, makeItem, nextWorkout, prefill } from '../src/logic.ts';
import type { Effort, Exercise, PlanItem, Protocol, Workout } from '../src/types.ts';

/** Someone made up trains for 20 sessions and does what the app writes in, as far as the strength goes that day. All numbers are invented. */
interface Who { kg: number; max: number; step?: number; gain?: number; size?: boolean; p?: Partial<Protocol>; steady?: boolean }
function train({ kg: start, max: from, step = 1.25, gain = 0.005, size, p, steady }: Who, seed: number) {
  let s = seed, max = from;
  const rnd = () => (s = (s * 1103515245 + 12345) % 2147483648) / 2147483648, ex: Exercise = { id: 'e', name: 'E', direction: 'Cup', description: '', perLocation: false, twoHanded: true, step, work: { B: start } };
  const item: PlanItem = { id: 'i', exerciseId: 'e', protocol: { type: 'reps', sets: 3, reps: 5, repsMax: null, secs: null, ...p }, restSec: 180, optional: false, note: '', role: size ? 'size' : 'progress' };
  const ws: Workout[] = [], timed = item.protocol.type === 'iso', open = item.protocol.type === 'max', log: { kg: number; reps: number[] }[] = [];
  for (let k = 0; k < 20; k++) {
    const w = prefill({ ...nextWorkout('b', 'Dom', addDays('2026-01-01', k * 6)), id: `w${k}`, startedAt: k, finishedAt: k, items: [makeItem(item, ex)] }, ws, [ex]), it = w.items[0], kg = it.w.B || start;
    const day = max * (steady ? 1 : 1 + (rnd() + rnd() + rnd() - 1.5) * 0.03);
    let left = 99;
    it.sets = it.sets.map((x, n) => { const can = Math.max(0, Math.floor((timed ? 60 : 30) * (day / kg - 1) - n * (timed ? 1.2 : open ? 2 : 0.6))), want = open ? 99 : x.r.B || (timed ? item.protocol.secs! : item.protocol.reps!); left = Math.min(left, (can - want) / (timed ? 2 : 1)); return { ...x, done: true, w: { B: kg }, r: { B: Math.min(can, want) } }; });
    it.w = { B: kg }; it.effort = (open || left < 1 ? 'hard' : left < 3 ? 'ok' : 'easy') as Effort; w.status = 'done'; ws.push(w);
    log.push({ kg, reps: it.sets.map((x) => x.r.B ?? 0) }); max *= 1 + gain;
  }
  return log;
}
const seeds = Array.from({ length: 30 }, (_, k) => k * 97 + 7), end = (who: Who) => seeds.map((n) => train(who, n).at(-1)!.kg).sort((a, b) => a - b)[15];
const KINDS: Record<string, Who> = { strength: { kg: 40, max: 50 }, light: { kg: 20, max: 25 }, size: { kg: 26.5, max: 37, size: true, p: { reps: 8, repsMax: 11 } }, long: { kg: 20, max: 30, size: true, p: { reps: 10, repsMax: 13 } }, iso: { kg: 40, max: 48, p: { type: 'iso', sets: 4, reps: null, secs: 8 } }, max: { kg: 25, max: 40, p: { type: 'max', reps: null } } };

test('whoever gets stronger lifts more after 20 trainings, in every kind of sets', () => {
  for (const [name, who] of Object.entries(KINDS)) assert.ok(end(who) > who.kg, `${name}: ${who.kg} → ${end(who)}`);
});
test('a weight far too big goes down after the first training', () => {
  for (const n of seeds) { const l = train({ kg: 45, max: 50 }, n); if (l[0].reps.reduce((a, b) => a + b, 0) <= 10) assert.ok(l[1].kg < 45); }
  assert.ok(train({ kg: 45, max: 50, steady: true }, 1)[1].kg < 45);
});
test('a weight far too small gets to the right one in a few trainings', () => {
  for (const n of seeds) assert.ok(train({ kg: 30, max: 50 }, n)[4].kg >= 37.5);
});
test('without any gain the weight stays about where it fits', () => {
  for (const n of seeds) for (const x of train({ kg: 40, max: 50, gain: 0 }, n).slice(1)) assert.ok(x.kg >= 35 && x.kg <= 45, `${x.kg}`);
});
