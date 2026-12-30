import { presets } from './methods.ts';
import type { Hand, Path, PathFor, PerHand, PlanItem, Preset, Role } from './types.ts';

/** What a path is for; every lift takes the one for its own purpose. */
export const PATH_FOR: [PathFor, string][] = [['strength', 'Siła'], ['size', 'Hipertrofia'], ['iso', 'Iso']];
export const DEFAULT_PATHS: Path[] = [
  { id: 'strength', name: 'Siła', for: 'strength', steps: ['classic', 'double', 'heavy'], after: 2 },
  { id: 'size', name: 'Hipertrofia', for: 'size', steps: ['double', 'sets'], after: 2 },
  { id: 'iso', name: 'Iso', for: 'iso', steps: ['hold', 'sets'], after: 2 },
];
/** Strength used to end with more sets. A list saved then has it word for word; every path saved since carries `back`. */
const renewed = (p: Path): Path => (p.id === 'strength' && !p.back && p.steps.join() === 'classic,double,sets' ? { ...p, steps: DEFAULT_PATHS[0].steps } : p);
let list = DEFAULT_PATHS;
/** The store puts the user's own list here. */
export const setPaths = (own?: Path[] | null) => { list = own?.length ? own.map(renewed) : DEFAULT_PATHS; };
export const paths = (): Path[] => list;
/** What the sets are for: picked by hand, else told by the repetitions. „Maintain” of older plans means nothing was picked: how much is done of a thing is seen in the plan. */
export const roleOf = (i: PlanItem): Role => (i.role && i.role !== 'maintain' ? i.role : !i.key && (i.protocol.type === 'free' || (i.protocol.type === 'reps' && (i.protocol.reps ?? 0) >= 8)) ? 'size' : 'progress');
export const purposeOf = (i: PlanItem): PathFor => (i.protocol.type === 'iso' ? 'iso' : roleOf(i) === 'size' ? 'size' : 'strength');
/** The path picked for the exercise, else the first one for this purpose. */
export const pathOf = (i: PlanItem, picked?: Partial<Record<PathFor, string>>): Path | undefined => { const f = purposeOf(i), own = list.filter((p) => p.for === f); return own.find((p) => p.id === picked?.[f]) ?? own[0]; };
/** Fewer repetitions with more weight: a short step, it ends when it stands or after `MOST_HEAVY` sessions. */
export const isHeavy = (id: string) => presets().find((x) => x.id === id)?.rule.kind === 'heavy';
export const MOST_HEAVY = 4;
/** Steps on which more weight closes a round, so it can be a reason to go back. */
export const canGoBack = (p: Path, id: string) => p.steps.indexOf(id) > 0 && ['sets', 'double', 'hold', 'heavy'].includes(presets().find((x) => x.id === id)?.rule.kind ?? '');
/** The step to go back to once the weight has grown. Not chosen: from more sets, the most tiring way, back to repetitions or seconds. */
export function backOf(p: Path, id: string): string | null {
  if (!canGoBack(p, id)) return null;
  const kind = (x?: string) => presets().find((y) => y.id === x)?.rule.kind ?? '', before = p.steps.slice(0, p.steps.indexOf(id)), own = p.back?.[id], prev = before.at(-1)!;
  if (own != null && (!own || before.includes(own))) return own || null;
  return kind(id) === 'heavy' || kind(id) === 'sets' && ['double', 'hold'].includes(kind(prev)) ? prev : null;
}
export const toLimit = (p: Path) => p.limit ?? p.for === 'size';
/** Repetitions to keep in reserve in every set. */
export const reserveText = (limit: boolean) => (limit ? '0–1' : '1–2');
export const stepNames = (p: Path): string[] => p.steps.flatMap((id) => presets().find((x) => x.id === id)?.name ?? []);
/** Its steps that make sense for these sets. A range of repetitions has its climb built in; a big step of weight has to be earned first. */
export function stepsOf(path: Path, i: PlanItem, kinds: string[], big: boolean): Preset[] {
  const all = presets(), climb = all.find((x) => x.rule.kind === 'double');
  let out = path.steps.flatMap((id) => all.find((x) => x.id === id) ?? []).filter((x) => kinds.includes(x.rule.kind!));
  if (i.protocol.type === 'reps' && climb && i.protocol.repsMax) out = out.map((x) => (x.rule.kind === 'weight' ? climb : x));
  if (big && i.protocol.type === 'reps') { const n = out.findIndex((x) => x.rule.kind !== 'weight'); out = n > 0 ? out.slice(n) : n < 0 && climb ? [climb, ...out] : out; }
  return out.filter((x, n) => out.indexOf(x) === n);
}

export interface Mark { date: string; kg: PerHand; reps: Partial<Record<Hand, number[]>> }
/** One repetition more in one set already counts, rounding does not. */
export const GAIN = 0.005;
export const mean = (l: number[]) => l.reduce((a, b) => a + b, 0) / Math.max(1, l.length);
/** Repetitions or seconds that a heavier or lighter weight is worth, as in `mark`. */
export const worth = (r: number, timed: boolean) => 1 + r / (timed ? 60 : 30);
/** Tells of each next session whether any hand did better than before; more weight always counts, repetitions only at the same weight. */
export function better(hands: Hand[], timed: boolean, sets: number): (s: Mark) => boolean {
  const top: Partial<Record<Hand, { kg: number; r: number }>> = {};
  return (s) => {
    let up = false;
    for (const h of hands) {
      const kg = s.kg[h], t = top[h];
      if (kg == null || !s.reps[h]) continue;
      // More sets are a step forward too, but only as a sum.
      const r = mean(s.reps[h]!) * (1 + 0.012 * Math.max(0, s.reps[h]!.length - sets));
      if (r > 0 && (!t || kg > t.kg || (kg === t.kg && worth(r, timed) > worth(t.r, timed) * (1 + GAIN)))) { top[h] = { kg, r }; up = true; }
    }
    return up;
  };
}
export interface Walk { /** The step it is on. */ at: number; /** The last session was the one that ended the step before. */ fresh: boolean; /** Sessions without a gain on this step. */ since: number; /** When each next step began. */ moves: { date: string; at: number; back?: true }[]; /** The last session took it back to an earlier step. */ back: boolean }
/**
 * Goes through the sessions, oldest first: a step lasts as long as it works, then comes the next one. The last one stays.
 * More weight on a step with a way `back` takes it there. The step with fewer repetitions goes back at its end,
 * when all sets went with more weight than at its beginning; else it did not help and only the user can tell what next. */
export function walk(list: Mark[], hands: Hand[], timed: boolean, sets: number, of: number, after: number, ways?: Record<number, number>, heavy?: { at: number; reps: number }): Walk {
  let at = 0, since = 0, fresh = false, is = better(hands, timed, sets), last: Mark | null = null, eased = false, back = false, count = 0, from: PerHand | null = null, best: PerHand = {};
  const moves: Walk['moves'] = [];
  for (const s of list) {
    // Taking weight off is a new start, once on each step: otherwise nothing would count until the old weight is back.
    if (!eased && last && hands.every((h) => s.kg[h] != null && last!.kg[h] != null && s.kg[h]! < last!.kg[h]!)) { is = better(hands, timed, sets); eased = true; }
    const to = ways?.[at];
    back = to != null && at !== heavy?.at && !!last && hands.every((h) => s.kg[h] != null && last!.kg[h] != null && s.kg[h]! > last!.kg[h]!);
    if (back) { at = to!; eased = false; is = better(hands, timed, sets); moves.push({ date: s.date, at, back: true }); }
    since = is(s) ? 0 : since + 1; fresh = false; last = s;
    if (to != null && at === heavy?.at) {
      from ??= s.kg; count++;
      for (const h of hands) if (s.kg[h] && (s.reps[h]?.length ?? 0) >= sets && Math.min(...s.reps[h]!) >= heavy.reps) best[h] = Math.max(best[h] ?? 0, s.kg[h]!);
      if ((since >= after || count >= MOST_HEAVY) && hands.some((h) => (best[h] ?? 0) > (from![h] ?? Infinity))) { at = to; since = 0; back = true; eased = false; from = null; best = {}; count = 0; is = better(hands, timed, sets); moves.push({ date: s.date, at, back: true }); continue; }
    }
    if (since >= after && at < of - 1) { at++; since = 0; fresh = true; eased = false; is = better(hands, timed, sets); moves.push({ date: s.date, at }); }
  }
  return { at, fresh, since, moves, back };
}
