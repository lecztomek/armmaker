import { daysBetween, handsOf, isTimed, lastWeights, leastSecs } from '../base.ts';
import type { Exercise, Hand, PerHand, PlanItem, WorkoutItem } from '../types.ts';
import { progressionOf } from './rule.ts';
import type { Input, Session } from './types.ts';

/*
 * The state machine of a path (e.g. „classic → heavier with fewer repetitions”). State: PathState. Event: one training.
 * Transitions: no gain for `after` trainings → the next step; more weight on a step with a way back → that step; a long break → START.
 * It is never saved: always worked out from the trainings.
 */

/** A break this long starts the path anew and takes some weight off; after a shorter one nothing is added. */
export const BREAK = 21, PAUSE = 14;

/** One training as the machine sees it. */
export interface Mark { date: string; kg: PerHand; reps: Partial<Record<Hand, number[]>> }
export const markOf = ({ date, item }: Pick<Session, 'date' | 'item'>): Mark => {
  const kg: PerHand = {}, reps: Mark['reps'] = {};
  for (const h of handsOf(item.twoHanded)) {
    const done = item.sets.filter((s) => s.done && (s.w[h] != null || s.r[h] != null));
    if (done.length) { kg[h] = Math.max(...done.map((s) => s.w[h] ?? 0)); reps[h] = done.map((s) => s.r[h] ?? 0); }
  }
  return { date, kg, reps };
};

/** One repetition more in one set already counts, rounding does not. */
export const GAIN = 0.005;
export const mean = (l: number[]) => l.reduce((a, b) => a + b, 0) / Math.max(1, l.length);
/** Repetitions or seconds that a heavier or lighter weight is worth. */
export const worth = (r: number, timed: boolean) => 1 + r / (timed ? 60 : 30);
/** The best so far, per hand. */
export type Top = Partial<Record<Hand, { kg: number; r: number }>>;
export interface Measure { hands: Hand[]; timed: boolean; sets: number }
/** Whether any hand did better than before; more weight always counts, repetitions only at the same weight. */
export function gained(top: Top, m: Mark, { hands, timed, sets }: Measure): { top: Top; up: boolean } {
  const out = { ...top };
  let up = false;
  for (const h of hands) {
    const kg = m.kg[h], t = top[h];
    if (kg == null || !m.reps[h]) continue;
    // More sets are a step forward too, but only as a sum.
    const r = mean(m.reps[h]!) * (1 + 0.012 * Math.max(0, m.reps[h]!.length - sets));
    if (r > 0 && (!t || kg > t.kg || (kg === t.kg && worth(r, timed) > worth(t.r, timed) * (1 + GAIN)))) { out[h] = { kg, r }; up = true; }
  }
  return { top: out, up };
}

export interface PathState {
  /** The step it is on. */ at: number; /** Trainings without a gain on this step. */ since: number;
  /** The last training was the one that ended the step before. */ fresh: boolean; /** The last training took it back to an earlier step. */ back: boolean;
  /** When each next step began. */ moves: { date: string; at: number; back?: true }[];
  /** The best on this step. */ top: Top; /** Weight was already taken off once on this step. */ eased: boolean; last: Mark | null;
}
export const START: PathState = { at: 0, since: 0, fresh: false, back: false, moves: [], top: {}, eased: false, last: null };
export interface PathRules extends Measure { /** How many steps. */ of: number; /** Trainings without a gain that end a step. */ after: number; /** Step → where more weight takes it back to. */ back?: Record<number, number> }
/** One transition: the state before and a training give the state after. */
export function advance(was: PathState, m: Mark, rules: PathRules): PathState {
  const s: PathState = { ...was, last: m, fresh: false, back: false }, all = (is: (now: number, then: number) => boolean) => !!was.last && rules.hands.every((h) => m.kg[h] != null && was.last!.kg[h] != null && is(m.kg[h]!, was.last!.kg[h]!));
  const enter = (at: number, back?: true) => { s.at = at; s.eased = false; s.top = {}; s.moves = [...s.moves, { date: m.date, at, ...(back && { back }) }]; };
  // Taking weight off is a new start, once on each step: otherwise nothing would count until the old weight is back.
  if (!s.eased && all((now, then) => now < then)) { s.top = {}; s.eased = true; }
  const to = rules.back?.[s.at];
  if (to != null && all((now, then) => now > then)) { enter(to, true); s.back = true; }
  const { top, up } = gained(s.top, m, rules);
  s.top = top; s.since = up ? 0 : s.since + 1;
  // A step lasts as long as it works; the last one stays.
  if (s.since >= rules.after && s.at < rules.of - 1) { enter(s.at + 1); s.since = 0; s.fresh = true; }
  return s;
}

/** Fewer sets than planned, but nothing failed in them: a lighter day, not a weaker one. */
export function isLight(i: WorkoutItem): boolean {
  const p = i.protocol, sets = i.sets.filter((s) => s.done), least = p.type === 'reps' ? p.reps ?? 0 : isTimed(p) ? leastSecs(p) : 0;
  return i.effort !== 'pain' && sets.length > 0 && sets.length < p.sets && handsOf(i.twoHanded).every((h) => sets.every((s) => s.r[h] == null || s.r[h]! >= least));
}
/** A lighter week holds a training or two; whoever always does fewer sets trains that way, and then they count. */
const RESTING = 2;
/** Without the lighter days, in whichever order. When there is nothing else, they stay. */
export function withoutLight<T extends { item: WorkoutItem }>(list: T[]): T[] {
  const light = list.map((x) => isLight(x.item)), out = list.filter((_, n) => {
    if (!light[n]) return true;
    let a = n, b = n;
    while (light[a - 1]) a--;
    while (light[b + 1]) b++;
    return b - a + 1 > RESTING;
  });
  return out.length ? out : list;
}
/** Trainings that tell something, oldest first: since the last long break, without pain, lighter days and trainings cut in half. */
export function telling<T extends { date: string; item: WorkoutItem }>(list: T[]): T[] {
  const out = withoutLight(list).filter((x) => x.item.effort !== 'pain' && x.item.sets.filter((s) => s.done).length * 2 > x.item.protocol.sets);
  for (let n = out.length - 1; n > 0; n--) if (daysBetween(out[n - 1].date, out[n].date) >= BREAK) return out.slice(n);
  return out;
}
export interface Placed<T extends PlanItem> { item: T; ex: Exercise | undefined; path: PathState | null }
/** Runs the machine over the trainings, oldest first. Without a rough weight in the exercise the first one lifted, or `other`, tells how big a step of weight is. */
export function placed<T extends PlanItem>(list: { date: string; item: WorkoutItem }[], item: T, ex: Exercise | undefined, other?: PerHand): Placed<T> {
  const told = telling(list), sized = ex && !Object.values(ex.work ?? {}).some(Boolean) ? { ...ex, work: told[0] ? lastWeights(told[0].item) : other } : ex, g = progressionOf(item, sized);
  if (!g.path || !g.on) return { item, ex: sized, path: null };
  const rules: PathRules = { hands: handsOf(!!ex?.twoHanded), timed: isTimed(item.protocol), sets: item.protocol.sets, ...g.path }, path = told.map(markOf).reduce((s, m) => advance(s, m, rules), START);
  return { item: { ...item, at: path.at }, ex: sized, path };
}
/** Where the exercise is for the training that comes. */
export function placeNow<T extends Input['item']>({ today, item, ex, past }: Input & { item: T }): Placed<T> {
  const { baseReps, baseSets, protocol } = item, last = past[0];
  // The path starts anew after a break, already in the first training back.
  const list = last && daysBetween(last.date, today) >= BREAK ? [] : past.filter((x) => x.here).reverse();
  return placed(list, { ...item, protocol: { ...protocol, ...baseReps, ...(baseSets ? { sets: baseSets } : {}) } }, ex, last && lastWeights(last.item));
}
