import type { Block, Workout } from './types.ts';
import type { PlanResult } from './insight.ts';
import { addDays, blockWorkouts, daysBetween, plural, weeksOf } from './logic.ts';

/** No plan is stretched further: the same work gives less and less. */
export const MOST_WEEKS = 16;
const MORE = 2, ASK_AGAIN = 10, SOON = 14, ENOUGH = 0.7, GROWING = 0.005;

export interface Span { from: string; /** The last planned day. */ end: string; weeks: number; /** Which week it is now, from 1. */ week: number; /** Days to the end; negative when it has passed. */ left: number }
export function planSpan(ws: Workout[], b: Block, now: string): Span | null {
  const from = blockWorkouts(ws, b).at(-1)?.date ?? b.startedAt;
  if (!from || b.status === 'planned') return null;
  const weeks = weeksOf(b), end = addDays(from, weeks * 7 - 1);
  return { from, end, weeks, week: Math.floor(Math.max(0, daysBetween(from, now)) / 7) + 1, left: daysBetween(now, end) };
}
export interface Proposal { kind: 'longer' | 'shorter' | 'over'; weeks: number; why: string }
/** Shorter when the plan does not work although it is being done, longer when it still gives a lot near its end. The user decides. */
export function proposal(b: Block, span: Span, r: PlanResult | undefined, now: string): Proposal | null {
  const asked = b.lengths?.at(-1);
  if (b.status !== 'active' || (asked && daysBetween(asked.date, now) < ASK_AGAIN)) return null;
  const { week, weeks, left } = span, growing = r?.grade === 'good' && r.sure === 3 && r.fresh != null && r.fresh > GROWING, more = Math.min(MOST_WEEKS, Math.max(weeks, left < 0 ? week : 0) + MORE);
  if (left <= SOON && growing && more > weeks) return { kind: 'longer', weeks: more, why: 'Idzie bardzo dobrze i wyniki dalej rosną, szkoda przerywać.' };
  if (left < 0) return { kind: 'over', weeks: Math.min(MOST_WEEKS, week + MORE), why: r?.grade === 'good' ? 'Plan zrobił swoje, ale ostatnio wyniki już nie rosną.' : 'Czas sprawdzić maksy i wybrać następny plan.' };
  const stalled = r?.grade === 'stuck' || r?.grade === 'down' || (r?.grade === 'mixed' && r.fresh != null && r.fresh <= 0);
  // Without the work done, a shorter plan would not help either.
  if (r && r.sure === 3 && stalled && r.kept >= ENOUGH && left > SOON && week + 1 < weeks) return { kind: 'shorter', weeks: week + 1, why: `${r.grade === 'down' ? 'Wyniki spadają' : r.grade === 'stuck' ? 'Wyniki stoją' : 'Wyniki przestały rosnąć'}, choć trzymasz się planu. Jeszcze tydzień, test i zmiana.` };
  return null;
}
/** A new length with its reason; the same number means the proposal was turned down. */
export const withLength = (b: Block, weeks: number, now: string, why = ''): Block => ({ ...b, weeks, lengths: [...(b.lengths ?? []), { date: now, from: weeksOf(b), to: weeks, why }] });
export const weeksText = (n: number) => plural(n, 'tydzień', 'tygodnie', 'tygodni');
