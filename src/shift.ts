import type { Block, Exercise } from './types.ts';
import { grows, keptBy, partOf } from './analysis.ts';
import type { Span } from './length.ts';
import { addDays } from './logic.ts';
import type { RatioView } from './ratios.ts';
import type { Verdict } from './status.ts';
import { weakLinks, type Weak } from './weak.ts';

type Ratios = { base: Exercise; list: RatioView[] };
/**
 * Slow on purpose: a lift counts as behind from 3 points, but only this much (% of the target) is worth a new plan, and only when it is
 * clearly further behind than what the plan works on, has been behind for a while and the plan had its time.
 */
const FAR = 8, AHEAD = 4, LASTING = 14, WEEKS = 4, ENDING = 14, SILENCE = 28;

/** The ratios as they were on that day, from tests alone. */
const asOf = (r: Ratios, date: string): Ratios => ({ ...r, list: r.list.map((v) => ({ ...v, hands: v.hands.flatMap((h) => { const p = h.history.filter((x) => x.date <= date).at(-1); return p ? [{ ...h, pct: p.pct, gap: v.target == null ? null : p.pct - v.target, missing: null }] : []; }) })) });

export interface Shift { weak: Weak; why: 'ending' | 'stopped' }
/** The weak link is now something the running plan does not develop, so the next one should. While the plan works it is not told before its end. */
export function focusShift(b: Block, exercises: Exercise[], r: Ratios | null | undefined, span: Span | null, verdict: Verdict, now: string): Shift | null {
  if (!r || !span || span.week <= WEEKS || (b.stay && addDays(b.stay, SILENCE) > now)) return null;
  const ending = span.left <= ENDING;
  if (!ending && !['stuck', 'down'].includes(verdict)) return null;
  const kept = keptBy(b, exercises), items = b.days.flatMap((d) => (d.rest ? [] : d.items)).flatMap((i) => { const e = exercises.find((x) => x.id === i.exerciseId); return e && grows(partOf(i, e, kept)) ? [e] : []; });
  const developed = (e: Exercise) => items.some((x) => x.id === e.id || x.direction === e.direction);
  const { weak } = weakLinks(r), other = weak.find((w) => !developed(w.exercise)), own = Math.max(0, ...weak.filter((w) => developed(w.exercise)).map((w) => w.lag));
  if (!other || other.lag < FAR || other.lag < own + AHEAD) return null;
  return weakLinks(asOf(r, addDays(now, -LASTING))).weak.some((w) => w.exercise.id === other.exercise.id) ? { weak: other, why: ending ? 'ending' : 'stopped' } : null;
}
