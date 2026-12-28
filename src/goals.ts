import type { Exercise, Hand, PerHand } from './types.ts';
import { at, type Forecast, type Series } from './forecast.ts';
import { addDays, daysBetween } from './logic.ts';

export type GoalState = 'reached' | 'onTrack' | 'late' | 'open' | 'noMax';
export interface HandGoal { hand: Hand; goal: number; start: number | null; last: number | null; /** What the trainings since the last test say it is today. */ today: number | null; todayPart: number; /** Part of the way from the start to the goal, 0–1. */ part: number; reached: string | null; hit: string | null; /** Forecast on the deadline. */ byThen: number | null; /** Chance, 0–1, that a test on the deadline reaches the goal. */ chance: number | null }
export interface GoalView { exercise: Exercise; series: Series | null; hands: HandGoal[]; state: GoalState; by: string | null; part: number }

/** Stores a goal and, the first time, where it started from. An emptied goal forgets its start. */
export function withGoals(ex: Exercise, goals: PerHand, now: string, last: PerHand = {}): Exercise {
  const { goalInfo: old, ...rest } = ex, any = Object.values(goals).some(Boolean);
  if (!any) return { ...rest, goals, ...(old?.done?.length && { goalInfo: { done: old.done } }) };
  return { ...ex, goals, goalInfo: { ...old, since: old?.since ?? now, start: { ...last, ...old?.start } } };
}
/** The latest result of each hand. */
export const lastOf = (s: Series | null | undefined): PerHand => Object.fromEntries((s?.hands ?? []).flatMap((h) => { const p = s!.points.filter((q) => q.kg[h] != null).at(-1); return p ? [[h, p.kg[h]!]] : []; }));
/** One exercise may be tested in several places; the goal follows the one tested last. */
export const maxSeries = (all: Series[], ex: Exercise): Series | null =>
  all.filter((s) => s.kind === 'max' && s.exerciseId === ex.id).sort((a, b) => b.points.at(-1)!.date.localeCompare(a.points.at(-1)!.date))[0] ?? null;

/** Normal curve around the forecast (logistic approximation), in steps of 5%, never certain. */
function chanceOf(p: ReturnType<typeof at>, goal: number): number | null {
  if (!p || p.hi <= p.lo) return null;
  const z = (p.mid - goal) / ((p.hi - p.lo) / 2);
  return Math.min(0.95, Math.max(0.05, Math.round(20 / (1 + Math.exp(-1.7 * z))) / 20));
}
export function goalView(ex: Exercise, series: Series | null, forecasts: Forecast[], ests: { hand: Hand; y: number }[] = []): GoalView | null {
  const info = ex.goalInfo, by = info?.by ?? null;
  const hands = (Object.keys(ex.goals ?? {}) as Hand[]).filter((h) => ex.goals![h]).sort((a) => (a === 'P' ? -1 : 1)).map((hand): HandGoal => {
    const goal = ex.goals![hand]!, pts = series?.points.filter((p) => p.kg[hand] != null) ?? [], last = pts.at(-1)?.kg[hand] ?? null;
    const start = info?.start?.[hand] ?? pts[0]?.kg[hand] ?? null, best = pts.length ? Math.max(...pts.map((p) => p.kg[hand]!)) : 0;
    const reached = pts.find((p) => p.kg[hand]! >= goal)?.date ?? null, f = forecasts.find((x) => x.hand === hand);
    const way = (kg: number) => (start == null ? 0 : goal <= start ? 1 : Math.max(0, Math.min(1, (kg - start) / (goal - start)))), e = reached ? undefined : ests.find((x) => x.hand === hand)?.y;
    return { hand, goal, start, last, reached, part: reached ? 1 : way(best), today: e == null ? null : Math.round(e * 10) / 10, todayPart: e == null ? 0 : way(e),
      hit: reached ?? f?.points.find((p) => p.date >= (f.from ?? '') && p.mid >= goal)?.date ?? null, byThen: by && f ? at(f, by)?.mid ?? null : null, chance: reached || !by || !f ? null : chanceOf(at(f, by), goal) };
  });
  if (!hands.length) return null;
  const state: GoalState = hands.every((h) => h.reached) ? 'reached' : hands.some((h) => h.last == null) ? 'noMax' : !by ? 'open' : hands.every((h) => h.hit && h.hit <= by) ? 'onTrack' : 'late';
  return { exercise: ex, series, hands, state, by, part: hands.reduce((n, h) => n + h.part, 0) / hands.length };
}

/** A goal within reach in 12 weeks: the forecast rounded down to the exercise's step, at least one step up. */
export function realistic(ex: Exercise, series: Series | null, forecasts: Forecast[], now: string): PerHand {
  const step = ex.step || 0.5;
  return Object.fromEntries(forecasts.flatMap((f) => { const v = at(f, addDays(now, 84))?.mid, last = lastOf(series)[f.hand]; return v && last ? [[f.hand, Math.max(last + step, Math.floor(v / step + 1e-6) * step)]] : []; }));
}
export const weeksTo = (now: string, by: string) => Math.max(0, Math.round(daysBetween(now, by) / 7));
