import type { Block, Exercise, PerHand, PlanItem, Workout } from './types.ts';
import { roleOf } from './analysis.ts';
import { blockWorkouts, hasResult, newestFirst, nextDay, nextKg, nextTime, nextTrainingDay, variantKey } from './logic.ts';

export interface NextItem { item: PlanItem; exercise: Exercise | undefined; kg: PerHand | null; /** What changes from the last time, as in the history. */ change: string[] }
export interface NextSession { /** Index of the day in the plan. */ day: number; name: string; items: NextItem[] }
/** Each session of the plan as it will come up next, the nearest first: the same weights that the training itself will offer. */
export function sessionsAhead(ws: Workout[], b: Block, exercises: Exercise[], place: string, now: string): NextSession[] {
  if (!b.days.some((d) => !d.rest)) return [];
  const first = nextTrainingDay(b.days, nextDay(b.days, b.pos, blockWorkouts(ws, b)[0]?.date ?? null, now)), done = ws.filter((w) => w.status === 'done').sort(newestFirst);
  return b.days.map((_, n) => (first + n) % b.days.length).filter((n) => !b.days[n].rest).map((day) => ({ day, name: b.days[day].name, items: b.days[day].items.map((item): NextItem => {
    const exercise = exercises.find((e) => e.id === item.exerciseId), key = variantKey(item);
    const w = done.find((x) => (!exercise?.perLocation || x.location === place) && x.items.some((i) => variantKey(i) === key && hasResult(i))), was = w?.items.find((i) => variantKey(i) === key && hasResult(i));
    return { item, exercise, kg: nextKg(ws, b, { ...item, role: roleOf(item, exercise, b) }, exercises, place, now), change: w && was ? nextTime(ws, w, was, exercises, [b]).map((l) => l.text) : [exercise?.perLocation ? 'pierwszy raz w tym miejscu' : 'pierwszy raz'] };
  }) }));
}
