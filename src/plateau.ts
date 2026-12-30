import type { Block, Exercise, Hand, PerHand, PlanItem, Workout, WorkoutItem } from './types.ts';
import { grows, roleOf } from './analysis.ts';
import { blockWorkouts, daysBetween, handsOf, hasResult, hasWeight, isTimed, progressionOf, stepOf, variantKey } from './logic.ts';

/** few: too early to tell; up: a new best in the last two trainings; check: two without one; stuck: time to decide. */
export type State = 'few' | 'up' | 'check' | 'stuck';
export const STATE: Record<State, [icon: string, text: string]> = { few: ['', 'za mało treningów'], up: ['▲', 'rośnie'], check: ['●', 'sprawdzamy'], stuck: ['■', 'stoi'] };
export interface Session { date: string; kg: PerHand; reps: Partial<Record<Hand, number[]>> }
export interface Plateau {
  /** The same key as in `allSeries`. */ key: string; exerciseId: string; name: string; item: PlanItem; place: string; hands: Hand[]; state: State;
  sessions: Session[]; /** Index of the best session. */ best: number; /** Trainings since then. */ since: number; /** This many decide. */ after: number; /** The last two were each weaker than the one before. */ falling: boolean;
}

/** Trainings that decide; the best one also has to have something after it. */
const LEAST = 3, STUCK = 3, /** Days without the exercise after which it starts from scratch. */ BREAK = 21;
/** One repetition more in one set already counts, rounding does not. */
const GAIN = 0.005;

const session = (w: Workout, i: WorkoutItem): Session => {
  const kg: PerHand = {}, reps: Session['reps'] = {};
  for (const h of handsOf(i.twoHanded)) {
    const done = i.sets.filter((s) => s.done && (s.w[h] != null || s.r[h] != null));
    if (done.length) { kg[h] = Math.max(...done.map((s) => s.w[h] ?? 0)); reps[h] = done.map((s) => s.r[h] ?? 0); }
  }
  return { date: w.date, kg, reps };
};
const mean = (l: number[]) => l.reduce((a, b) => a + b, 0) / Math.max(1, l.length);
/** Repetitions or seconds that a heavier or lighter weight is worth, as in `mark`. */
const worth = (r: number, timed: boolean) => 1 + r / (timed ? 60 : 30);

/**
 * How the exercises that the running plan develops are doing, by trainings of this plan. More weight is a step forward even with fewer
 * repetitions, because progressions work that way; at the same weight only repetitions count. Trainings with pain do not count.
 */
export function plateaus(ws: Workout[], b: Block | undefined, exercises: Exercise[]): Plateau[] {
  if (!b) return [];
  const done = blockWorkouts(ws, b).reverse(), out: Plateau[] = [];
  const items = b.days.flatMap((d) => (d.rest ? [] : d.items)), seen = new Set<string>();
  for (const item of items) {
    const ex = exercises.find((e) => e.id === item.exerciseId), key = variantKey(item);
    if (!ex || seen.has(key) || !['reps', 'max', 'iso'].includes(item.protocol.type) || !grows(roleOf(item, ex, b))) continue;
    seen.add(key);
    const all = done.flatMap((w) => w.items.filter((i) => variantKey(i) === key && hasResult(i) && i.effort !== 'pain').map((i) => ({ w, i })));
    const place = ex.perLocation ? all.at(-1)?.w.location ?? '' : '', here = ex.perLocation ? all.filter((x) => x.w.location === place) : all;
    // Only since the last long break, and never one training cut in half.
    let list = here.filter((x) => x.i.sets.filter((s) => s.done).length * 2 > x.i.protocol.sets);
    for (let n = list.length - 1; n > 0; n--) if (daysBetween(list[n - 1].w.date, list[n].w.date) >= BREAK) { list = list.slice(n); break; }
    const sessions = list.map((x) => session(x.w, x.i)), hands = handsOf(ex.twoHanded), timed = isTimed(item.protocol);
    let best = 0;
    const top: Partial<Record<Hand, { kg: number; r: number }>> = {};
    sessions.forEach((s, n) => {
      for (const h of hands) {
        const kg = s.kg[h], t = top[h];
        if (kg == null) continue;
        // More sets are a step forward too, but only as a sum.
        const r = mean(s.reps[h]!) * (1 + 0.012 * Math.max(0, s.reps[h]!.length - item.protocol.sets));
        if (r > 0 && (!t || kg > t.kg || (kg === t.kg && worth(r, timed) > worth(t.r, timed) * (1 + GAIN)))) { top[h] = { kg, r }; best = n; }
      }
    });
    const level = (s: Session) => mean(hands.flatMap((h) => (s.kg[h] == null ? [] : [((s.kg[h] || 1) * worth(mean(s.reps[h]!), timed)) / ((sessions[0].kg[h] || 1) * worth(mean(sessions[0].reps[h] ?? [0]), timed))])));
    const since = Math.max(0, sessions.length - 1 - best), [x, y, z] = sessions.slice(-3).map(level), falling = since >= 2 && y < x * (1 - GAIN) && z < y * (1 - GAIN);
    // Weight that is meant to grow only after a few trainings has the right to stand that long.
    const after = Math.max(STUCK, progressionOf(item, ex).sessions + 1), asked = b.holds?.findLast((h) => h.key === key), waiting = asked && sessions.filter((s) => s.date > asked.date).length < 2;
    const state: State = sessions.length < LEAST ? 'few' : since < 2 ? 'up' : (since >= after || falling) && sessions.length > LEAST && !waiting ? 'stuck' : 'check';
    out.push({ key: `${key}|${place}`, exerciseId: ex.id, name: ex.name, item, place, hands, state, sessions, best, since, after, falling });
  }
  return out;
}
export const stuckOnes = (list: Plateau[]) => list.filter((p) => p.state === 'stuck');
/** Most of the plan standing at once points at tiredness more than at the exercises. */
export const mostStuck = (list: Plateau[]) => { const { stuck, judged } = standing(list); return stuck.length >= 3 && stuck.length * 2 > judged; };
/** By exercise, not by its kinds of sets: it stands only when none of them moves. */
export const standing = (list: Plateau[]) => {
  const known = list.filter((p) => p.state !== 'few'), ids = [...new Set(known.map((p) => p.exerciseId))];
  return { judged: ids.length, stuck: ids.flatMap((id) => { const own = known.filter((p) => p.exerciseId === id); return own.every((p) => p.state === 'stuck') ? [own.find((p) => p.falling) ?? own[0]] : []; }) };
};

/** „Two more trainings”: nothing changes and the question comes back only after them. */
export const hold = (b: Block, p: Plateau, now: string): Block => ({ ...b, holds: [...(b.holds ?? []), { key: variantKey(p.item), date: now }] });
/** Weight for other sets of the same exercise, worked out from the best training, with a repetition or two to spare. */
export function newStart(p: Plateau, next: PlanItem, ex: Exercise): PerHand | null {
  const a = p.item.protocol, z = next.protocol, timed = isTimed(a), best = p.sessions[p.best], target = timed ? z.secs : z.reps, step = stepOf(progressionOf(next, ex), ex);
  if (next.exerciseId !== p.exerciseId || !best || !target || timed !== isTimed(z) || !hasWeight(z, ex) || variantKey(next) === variantKey(p.item)) return null;
  const kg = Object.fromEntries(p.hands.flatMap((h) => (best.kg[h] ? [[h, Math.max(step, Math.round((best.kg[h]! * worth(mean(best.reps[h]!), timed)) / worth(target + (timed ? 2 : 1.5), timed) / step) * step)]] : []))) as PerHand;
  return Object.keys(kg).length ? kg : null;
}
/** Puts the new sets or exercise in place of the old ones, in every session that has them. */
export function replaceIn(b: Block, p: Plateau, next: PlanItem, kg: PerHand | null): Block {
  // A fitted progression belongs to the sets it was fitted to.
  const fitted = (i: PlanItem) => { if (!i.progression?.auto) return i; const { progression: _, ...rest } = i; return next.progression ? { ...rest, progression: next.progression } : rest; };
  const swap = next.exerciseId !== p.exerciseId, same = variantKey(p.item);
  return { ...b, days: b.days.map((d) => ({ ...d, items: d.items.map((i) => (variantKey(i) !== same ? i : { ...fitted(i), exerciseId: next.exerciseId, protocol: { ...next.protocol, sets: i.protocol.sets }, restSec: next.restSec, start: kg ? { kg } : null, ...(swap && { note: '' }) })) })) };
}
