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
export interface Forecast { hand: Hand; basis: 'own' | 'typical'; points: FPoint[] }
/** Assumed gain over the first 8 weeks of focus when there is no own trend yet. */
export const TYPICAL_GAIN = 0.05;
/** No forecast promises more than this per 8 weeks, whatever the first jumps looked like. */
const GAIN_CAP = 0.1;
const HORIZON = 240;

/**
 * Logarithmic progress, y = a + b·ln(1 + weeks), where the clock only runs while the direction is
 * being developed. In blocks that merely maintain it the line stays flat.
 */
export function forecast(s: Series, hand: Hand, plan: Phase[], now: string, est?: { date: string; y: number } | null): Forecast | null {
  const pts = s.points.filter((p) => p.kg[hand] != null).map((p) => ({ date: p.date, y: p.kg[hand]! }));
  const tested = pts.at(-1);
  // Working sets since the last test move the starting point.
  if (tested && est && est.date > tested.date) pts.push(est);
  const last = pts.at(-1), end = plan.at(-1)?.to;
  if (!last || !end || end <= now) return null;
  const stage = (d: string) => plan.find((p) => d >= p.from && d <= p.to);
  /** Days outside known blocks count only between results; later nothing suggests training. */
  const runs = (d: string) => { const p = stage(d); return p ? p.focus(s.direction) === 'progress' : d <= last.date; };
  const until = addDays(now, Math.min(HORIZON, daysBetween(now, end)));

  // Focused weeks elapsed at each date since the first result of the recent half-year.
  const recent = pts.filter((p) => daysBetween(p.date, last.date) <= 180), clock = new Map<string, number>();
  let days = 0;
  for (let d = recent[0].date; d <= until; d = addDays(d, 1)) {
    if (d > recent[0].date && runs(d)) days++;
    clock.set(d, days / 7);
  }
  const x = (d: string) => Math.log(1 + clock.get(d)!);
  const enough = clock.get(last.date)! >= 2 && recent.length >= (s.kind === 'max' ? 2 : 3);
  let b = 0;
  if (enough) {
    const mx = recent.reduce((a, p) => a + x(p.date), 0) / recent.length, my = recent.reduce((a, p) => a + p.y, 0) / recent.length;
    const sxx = recent.reduce((a, p) => a + (x(p.date) - mx) ** 2, 0);
    b = sxx ? Math.max(0, recent.reduce((a, p) => a + (x(p.date) - mx) * (p.y - my), 0) / sxx) : 0;
  }
  const w0 = clock.get(last.date)!;
  const gain = (d: string) => {
    const w = clock.get(d)! - w0;
    const g = enough ? b * (Math.log(1 + w0 + w) - Math.log(1 + w0)) : (TYPICAL_GAIN * last.y * Math.log(1 + w)) / Math.log(9);
    return Math.min(g, last.y * GAIN_CAP * (w / 8));
  };
  const points: FPoint[] = tested && tested !== last ? [{ date: tested.date, mid: tested.y, lo: tested.y, hi: tested.y }] : [];
  const unsure = tested !== last ? 0.02 : 0;
  points.push({ date: last.date, mid: last.y, lo: last.y * (1 - unsure), hi: last.y * (1 + unsure) });
  const add = (d: string) => {
    const g = gain(d), noise = last.y * Math.min(0.05, unsure + 0.01 * Math.sqrt(daysBetween(last.date, d) / 7));
    points.push({ date: d, mid: last.y + g, lo: last.y + g * 0.5 - noise, hi: last.y + g * 1.5 + noise });
  };
  // Weekly, plus block borders so that every change of direction is visible.
  const stops = new Set(plan.flatMap((p) => [p.from, p.to]));
  for (let d = addDays(last.date, 1), n = 1; d <= until; d = addDays(d, 1), n++) if (n % 7 === 0 || stops.has(d) || d === until) add(d);
  return points.length > 1 ? { hand, basis: enough ? 'own' : 'typical', points } : null;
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
