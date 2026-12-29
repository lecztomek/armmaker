import type { Exercise, Hand, Settings } from './types.ts';
import { lastOf, maxSeries } from './goals.ts';
import type { Series } from './forecast.ts';
import { addDays, handsOf } from './logic.ts';

/** Within this many points of the target the ratio is right. */
export const CLOSE = 3;
const BACK = 90, MOVED = 1;

export interface RatioPoint { date: string; pct: number }
export interface HandRatio {
  hand: Hand; kg: number; baseKg: number; pct: number; /** From trainings, not from tests alone. */ estimated: boolean;
  /** From the target, in points; below 0 this lift is behind the base. */ gap: number | null; /** kg missing to the target with the base as it is now. */ missing: number | null;
  /** The ratio about three months ago, or the earliest known. */ was: RatioPoint | null; move: 'closer' | 'farther' | 'same' | null; history: RatioPoint[];
}
export interface RatioView { exercise: Exercise; target: number | null; hands: HandRatio[] }
/** A max today by hand, estimated from trainings; empty when only the test is known. */
export type Today = (ex: Exercise) => { hand: Hand; y: number }[];

type Kg = Partial<Record<Hand, number | null>>;
/** A two-handed lift stands against the mean of both hands, a one-handed one against the same hand. */
const against = (kg: Kg, hand: Hand): number | null => kg[hand] ?? kg.B ?? (hand === 'B' && kg.P && kg.L ? (kg.P + kg.L) / 2 : null);
const upTo = (s: Series, date: string): Series => ({ ...s, points: s.points.filter((p) => p.date <= date) });
const round = (n: number) => Math.round(n * 10) / 10;

export function ratioViews(settings: Settings, exercises: Exercise[], series: Series[], today: Today, now: string): { base: Exercise; hasMax: boolean; list: RatioView[] } | null {
  const set = settings.ratios, base = exercises.find((e) => e.id === set?.base && !e.archived);
  if (!set || !base) return null;
  const bs = maxSeries(series, base), bToday = Object.fromEntries(today(base).map((e) => [e.hand, e.y])) as Kg;
  return { base, hasMax: !!bs, list: set.items.flatMap(({ id, pct: target }): RatioView[] => {
    const exercise = exercises.find((e) => e.id === id && !e.archived);
    if (!exercise || id === base.id) return [];
    const s = maxSeries(series, exercise), view = { exercise, target: target ?? null };
    if (!s || !bs) return [{ ...view, hands: [] }];
    const eToday = Object.fromEntries(today(exercise).map((e) => [e.hand, e.y])) as Kg, dates = [...new Set([...s.points, ...bs.points].map((p) => p.date))].filter((d) => d <= now).sort();
    return [{ ...view, hands: handsOf(exercise.twoHanded).flatMap((hand): HandRatio[] => {
      const history = dates.flatMap((date) => { const v = lastOf(upTo(s, date))[hand], b = against(lastOf(upTo(bs, date)), hand); return v && b ? [{ date, pct: round((v / b) * 100) }] : []; });
      const v = lastOf(s)[hand], b = against(lastOf(bs), hand);
      if (!v || !b) return [];
      // An estimate of one lift against an old test of the other would show a change that is not there.
      const ev = eToday[hand], eb = against(bToday, hand), estimated = !!ev && !!eb, kg = estimated ? ev! : v, baseKg = estimated ? eb! : b, pct = round((kg / baseKg) * 100);
      const line = history.at(-1)?.pct === pct ? history : [...history, { date: now, pct }], before = line.slice(0, -1), was = before.filter((p) => p.date <= addDays(now, -BACK)).at(-1) ?? before[0] ?? null;
      const step = was && target != null ? Math.abs(was.pct - target) - Math.abs(pct - target) : null;
      return [{ hand, kg: round(kg), baseKg: round(baseKg), pct, estimated, gap: target == null ? null : round(pct - target), missing: target == null || pct >= target ? null : round((baseKg * target) / 100 - kg), was, move: step == null ? null : step >= MOVED ? 'closer' : step <= -MOVED ? 'farther' : 'same', history: line }];
    }) }];
  }) };
}
export const isClose = (v: RatioView) => v.hands.length > 0 && v.hands.every((h) => h.gap != null && Math.abs(h.gap) <= CLOSE);
