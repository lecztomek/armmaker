import type { Block, Exercise, Hand, Workout } from './types.ts';
import { roleOf } from './analysis.ts';
import { addDays, blockWorkouts, daysBetween, handsOf, newestFirst, protocolLabel, topValue, variantKey } from './logic.ts';

export interface Point { date: string; kg: Partial<Record<Hand, number>> }
export interface Series { key: string; exerciseId: string; name: string; detail: string; direction: string; kind: 'max' | 'work'; hands: Hand[]; points: Point[] }

/** Tested maxes and working weights over time; only comparable results share a line. */
export function allSeries(ws: Workout[], exercises: Exercise[]): Series[] {
  const map = new Map<string, Series>();
  for (const w of ws.filter((x) => x.status === 'done').sort(newestFirst).reverse()) for (const i of w.items) {
    const ex = exercises.find((e) => e.id === i.exerciseId), max = i.protocol.type === 'test', hands = handsOf(i.twoHanded);
    if (i.skipped) continue;
    const kg = Object.fromEntries(hands.flatMap((h) => { const v = topValue(i, h); return v ? [[h, v]] : []; })) as Point['kg'];
    if (!Object.keys(kg).length) continue;
    const place = ex?.perLocation ? w.location : '', key = `${variantKey(i)}|${place}`;
    const s = map.get(key) ?? {
      key, exerciseId: i.exerciseId, name: ex?.name ?? i.name, direction: ex?.direction ?? '', kind: max ? 'max' : 'work', hands, points: [],
      detail: [max ? 'maks' : protocolLabel(i.protocol), i.intensity, place].filter(Boolean).join(' · '),
    } satisfies Series;
    const same = s.points.find((p) => p.date === w.date);
    if (same) for (const h of hands) same.kg[h] = Math.max(same.kg[h] ?? 0, kg[h] ?? 0) || undefined;
    else s.points.push({ date: w.date, kg });
    map.set(key, s);
  }
  return [...map.values()];
}

export interface Phase { id: string; name: string; from: string; to: string; future: boolean; focus: (direction: string) => 'progress' | 'maintain' | 'none' }
const spanDays = (b: Block, trainings: number) => Math.ceil((Math.max(0, trainings) / Math.max(1, b.days.filter((d) => !d.rest).length)) * Math.max(1, b.days.length));

/** Finished blocks, the running one and, after it, the planned ones in their order. */
export function phases(ws: Workout[], blocks: Block[], exercises: Exercise[], now: string): Phase[] {
  const make = (b: Block, from: string, to: string, future: boolean): Phase => {
    const roles = b.days.flatMap((d) => (d.rest ? [] : d.items)).flatMap((i) => { const e = exercises.find((x) => x.id === i.exerciseId); return e ? [{ dir: e.direction, role: roleOf(i, e, b) }] : []; });
    return { id: b.id, name: b.name, from, to, future, focus: (dir) => {
      const r = roles.filter((x) => x.dir === dir).map((x) => x.role);
      return r.includes('progress') ? 'progress' : r.includes('maintain') ? 'maintain' : 'none';
    } };
  };
  const first = (b: Block) => blockWorkouts(ws, b).at(-1)?.date ?? b.startedAt ?? null;
  const out: Phase[] = [];
  for (const b of blocks) if (b.status === 'done' && first(b)) out.push(make(b, first(b)!, b.finishedAt ?? now, false));
  out.sort((a, b) => a.from.localeCompare(b.from));
  const active = blocks.find((b) => b.status === 'active');
  if (!active) return out;
  let end = addDays(now, spanDays(active, active.length - blockWorkouts(ws, active).length));
  out.push(make(active, first(active) ?? now, end, false));
  for (const b of blocks.filter((x) => x.status === 'planned' && x.days.some((d) => !d.rest)).sort((a, z) => a.order - z.order)) {
    const from = addDays(end, 1);
    end = addDays(end, spanDays(b, b.length));
    out.push(make(b, from, end, true));
  }
  return out;
}

export interface FPoint { date: string; mid: number; lo: number; hi: number }
/** What the pace comes from: this exercise's own results, the user's other exercises, or a typical value. */
export type Basis = 'own' | 'others' | 'typical';
export interface Gain { from: string; to: string; kg: number; weeks: number }
export interface Forecast { hand: Hand; basis: Basis; points: FPoint[]; /** The logarithmic curve through past results. */ curve: { date: string; v: number }[]; gains: Gain[] }
/** Assumed gain over the first 8 weeks of focus when there is no own trend yet. */
export const TYPICAL_GAIN = 0.05;
/** No forecast promises more than this per 8 weeks, whatever the first jumps looked like. */
const GAIN_CAP = 0.1;
const HORIZON = 240;
/** Shown at least this far ahead, also when the plans end sooner. */
const AHEAD = 84;
/** A result this many days old counts half as much for the pace. */
const HALF_LIFE = 180;
const TYPICAL_SLOPE = TYPICAL_GAIN / Math.log(9);

const marks = (s: Series, hand: Hand) => s.points.filter((p) => p.kg[hand] != null).map((p) => ({ date: p.date, y: p.kg[hand]! })).slice(-60);
/** Weeks of developing the direction, day by day. Outside known plans it runs between results and in the future, not from the last result until now. */
function clockOf(s: Series, plan: Phase[], from: string, until: string, last = until, now = until): Map<string, number> {
  const clock = new Map<string, number>();
  let days = 0;
  for (let d = from; d <= until; d = addDays(d, 1)) {
    const p = plan.find((q) => d >= q.from && d <= q.to);
    if (d > from && (p ? p.focus(s.direction) === 'progress' : d <= last || d > now)) days++;
    clock.set(d, days / 7);
  }
  return clock;
}
/** Least squares for y = a + b·ln(1 + weeks), newer results weighing more. */
function fit(pts: { date: string; y: number }[], clock: Map<string, number>): { a: number; b: number } | null {
  const last = pts.at(-1)!, w = pts.map((p) => 0.5 ** (daysBetween(p.date, last.date) / HALF_LIFE)), x = pts.map((p) => Math.log(1 + clock.get(p.date)!)), sum = w.reduce((n, v) => n + v, 0);
  const mx = w.reduce((n, v, i) => n + v * x[i], 0) / sum, my = w.reduce((n, v, i) => n + v * pts[i].y, 0) / sum;
  const sxx = w.reduce((n, v, i) => n + v * (x[i] - mx) ** 2, 0);
  if (sxx < 1e-6) return null;
  const b = w.reduce((n, v, i) => n + v * (x[i] - mx) * (pts[i].y - my), 0) / sxx;
  return { a: my - b * mx, b };
}
const enoughFor = (s: Series, n: number, weeks: number) => weeks >= 2 && n >= (s.kind === 'max' ? 2 : 3);

/** How fast the user gains in general: the middle slope of their other exercises, as a part of the weight. */
export function ownSlope(all: Series[], s: Series, plan: Phase[]): number | null {
  const slopes = all.filter((x) => x.key !== s.key && x.kind === s.kind).flatMap((x) => x.hands.flatMap((h) => {
    const pts = marks(x, h), last = pts.at(-1);
    if (!last) return [];
    const clock = clockOf(x, plan, pts[0].date, last.date), f = enoughFor(x, pts.length, clock.get(last.date)!) ? fit(pts, clock) : null;
    return f ? [Math.max(0, f.b) / last.y] : [];
  })).sort((a, b) => a - b);
  return slopes.length ? slopes[Math.floor(slopes.length / 2)] : null;
}

/**
 * Logarithmic progress, y = a + b·ln(1 + weeks). The pace b comes from past results; the fewer gains there are,
 * the more it leans on the user's other exercises or, without them, on a typical pace. The clock runs only while
 * the direction is being developed, so in plans that merely maintain it the line stays flat.
 */
export function forecast(s: Series, hand: Hand, plan: Phase[], now: string, est?: { date: string; y: number } | null, others?: number | null): Forecast | null {
  const pts = marks(s, hand), tested = pts.at(-1);
  if (!tested) return null;
  const end = plan.at(-1)?.to ?? now, until = addDays(now, Math.min(HORIZON, Math.max(AHEAD, daysBetween(now, end))));
  // Working sets since the last test move the starting point; the pace itself comes from the results.
  const last = est && est.date > tested.date ? est : tested, basisPts = pts.length < 2 && last !== tested ? [tested, last] : pts;
  const clock = clockOf(s, plan, pts[0].date, until, last.date, now), ref = basisPts.at(-1)!;
  const own = enoughFor(s, basisPts.length, clock.get(ref.date)!) ? fit(basisPts, clock) : null;
  const usual = (others ?? TYPICAL_SLOPE) * last.y, n = s.kind === 'max' ? basisPts.length - 1 : (basisPts.length - 1) / 3;
  const b = Math.max(0, own ? (own.b * n + usual) / (n + 1) : usual);

  // Without an own curve the start of the clock is unknown, so the pace begins like in a new block of training.
  const w0 = clock.get(last.date)!, base = own ? w0 : 0;
  const gain = (d: string) => { const w = clock.get(d)! - w0; return Math.min(b * Math.log((1 + base + w) / (1 + base)), last.y * GAIN_CAP * (w / 8)); };
  const points: FPoint[] = tested !== last ? [{ date: tested.date, mid: tested.y, lo: tested.y, hi: tested.y }] : [];
  const unsure = tested !== last ? 0.02 : 0;
  points.push({ date: last.date, mid: last.y, lo: last.y * (1 - unsure), hi: last.y * (1 + unsure) });
  // Weekly, plus plan borders so that every change of direction is visible.
  const stops = new Set(plan.flatMap((p) => [p.from, p.to]));
  for (let d = addDays(last.date, 1), k = 1; d <= until; d = addDays(d, 1), k++) if (k % 7 === 0 || stops.has(d) || d === until) {
    const g = gain(d), noise = last.y * Math.min(0.05, unsure + 0.01 * Math.sqrt(daysBetween(last.date, d) / 7));
    points.push({ date: d, mid: last.y + g, lo: last.y + g * 0.5 - noise, hi: last.y + g * 1.5 + noise });
  }
  const curve: Forecast['curve'] = [];
  if (own && pts.length > 2) for (let d = pts[0].date, k = 0; d <= tested.date; d = addDays(d, 1), k++) if (k % 7 === 0 || d === tested.date) curve.push({ date: d, v: own.a + own.b * Math.log(1 + clock.get(d)!) });
  const gains = pts.slice(1).map((p, i) => ({ from: pts[i].date, to: p.date, kg: p.y - pts[i].y, weeks: daysBetween(pts[i].date, p.date) / 7 }));
  return points.length > 1 ? { hand, basis: own ? 'own' : others != null ? 'others' : 'typical', points, curve, gains } : null;
}

/** Interpolated forecast at a date. */
export function at(f: Forecast, date: string): FPoint | null {
  const i = f.points.findIndex((p) => p.date >= date);
  if (i < 0) return null;
  const q = f.points[i], p = f.points[i - 1];
  if (!p || q.date === date) return q;
  const k = daysBetween(p.date, date) / daysBetween(p.date, q.date), mix = (a: number, z: number) => a + (z - a) * k;
  return { date, mid: mix(p.mid, q.mid), lo: mix(p.lo, q.lo), hi: mix(p.hi, q.hi) };
}

/** Sessions in a row since the weight last went up on any hand. */
export function stagnation(s: Series): number {
  let best: Point['kg'] = {}, since = 0;
  for (const p of s.points) {
    const up = s.hands.some((h) => (p.kg[h] ?? 0) > (best[h] ?? 0));
    since = up ? 0 : since + 1;
    best = Object.fromEntries(s.hands.map((h) => [h, Math.max(best[h] ?? 0, p.kg[h] ?? 0)]));
  }
  return since;
}
