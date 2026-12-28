import type { Block, Exercise, PlanItem } from './types.ts';
import { analyse, grows, MUSCLES, musclesOf, repsOf, roleOf } from './analysis.ts';
import { chosen } from './focus.ts';

/**
 * How much of what training can give a plan delivers, separately for strength and for size, because studies show they
 * follow different rules (sources in RatingCard):
 * - strength is specific: it counts heavy sets of the direction itself, levels off after a few sets, gains from
 *   training it more often and from doing it early in the session;
 * - size counts all sets of the muscle, half when it only helps, at nearly any load, and keeps growing with more sets;
 *   frequency and order hardly matter.
 * The shapes come from the studies; the exact constants are our estimate, as nobody has measured armwrestlers.
 */
export type Aim = 'strength' | 'mass' | 'both';
export const AIMS: [Aim, string][] = [['strength', 'Siła'], ['both', 'Siła i masa'], ['mass', 'Masa']];
export interface Part { name: string; score: number; dose: number; perWeek: number }
export interface Effect { strength: number; mass: number; directions: Part[]; muscles: Part[]; /** All directions the plan develops. */ dirs: string[] }

/** How well one set builds maximal strength: the heavier the better. */
export function heavySet(i: PlanItem): number {
  const p = i.protocol, secs = p.secs ?? 10;
  if (p.type === 'free') return 0.15;
  if (p.type === 'iso' || p.type === 'over') return secs <= 12 ? 1 : secs <= 30 ? 0.6 : 0.3;
  const r = repsOf(i);
  return r <= 5 ? 1 : r <= 8 ? 0.75 : r <= 12 ? 0.5 : r <= 20 ? 0.3 : 0.15;
}
/** How well one set builds size: from 5 to 30 reps much the same; very short work gives less. */
export function sizeSet(i: PlanItem): number {
  const p = i.protocol, secs = p.secs ?? 10;
  if (p.type === 'free') return 0.5;
  if (p.type === 'over' || p.type === 'iso') return secs <= 12 ? 0.5 : secs <= 60 ? 1 : 0.7;
  const r = repsOf(i);
  return r < 5 ? 0.7 : r <= 30 ? 1 : 0.5;
}
/** Diminishing returns, 1 at the dose where more gives next to nothing. */
const curve = (dose: number, k: number, full: number) => Math.min(1, (1 - Math.exp(-dose / k)) / (1 - Math.exp(-full / k)));
const strengthOf = (dose: number, perWeek: number) => curve(dose, 3, 10) * (perWeek >= 1.9 ? 1 : 0.8 + 0.2 * Math.max(0, perWeek - 1) / 0.9);
const massOf = (dose: number) => curve(dose, 8, 20);
/** More than this for one muscle in one session is mostly fatigue. */
export const SESSION_CAP = 10;

export function planEffect(b: Block, exercises: Exercise[]): Effect | null {
  const week = 7 / Math.max(1, b.days.length), picked = chosen(b);
  const rows = b.days.flatMap((d, day) => {
    let place = 0;
    return d.rest ? [] : d.items.flatMap((i) => {
      const ex = exercises.find((e) => e.id === i.exerciseId), role = roleOf(i, ex, b);
      return ex && role !== 'rehab' ? [{ day, i, ex, role, place: place++, sets: i.protocol.sets * (i.optional ? 0.5 : 1) }] : [];
    });
  });
  const grow = rows.filter((r) => grows(r.role));
  const dirs = picked.length ? picked.filter((d) => rows.some((r) => r.ex.direction === d)) : [...new Set(grow.map((r) => r.ex.direction))];
  if (!dirs.length) return null;
  // A direction with hypertrophy only is not judged by strength, unless nothing else is left.
  const strong = dirs.filter((d) => { const own = grow.filter((r) => r.ex.direction === d); return !own.length || own.some((r) => r.role === 'progress'); });
  const directions = (strong.length ? strong : dirs).map((name): Part => {
    const mine = rows.filter((r) => r.ex.direction === name), perWeek = new Set(mine.map((r) => r.day)).size * week;
    const dose = mine.reduce((n, r) => n + r.sets * heavySet(r.i) * (r.place < 2 ? 1 : 0.8), 0) * week;
    return { name, dose, perWeek, score: strengthOf(dose, perWeek) };
  });
  const wanted = new Set<string>(rows.filter((r) => dirs.includes(r.ex.direction) || r.role === 'size').flatMap((r) => musclesOf(r.ex).main));
  const muscles = [...wanted].map((name): Part => {
    const byDay = new Map<number, number>();
    for (const r of rows) {
      const m = musclesOf(r.ex) as { main: string[]; secondary: string[] }, share = m.main.includes(name) ? 1 : m.secondary.includes(name) ? 0.5 : 0;
      if (share) byDay.set(r.day, (byDay.get(r.day) ?? 0) + r.sets * sizeSet(r.i) * share);
    }
    const dose = [...byDay.values()].reduce((n, x) => n + Math.min(SESSION_CAP, x), 0) * week;
    return { name, dose, perWeek: byDay.size * week, score: massOf(dose) };
  });
  const mean = (l: Part[]) => (l.length ? l.reduce((n, x) => n + x.score, 0) / l.length : 0);
  return { directions, muscles, dirs, strength: mean(directions), mass: mean(muscles) };
}
export const aimed = (e: Effect, aim: Aim) => (aim === 'strength' ? 0.85 * e.strength + 0.15 * e.mass : aim === 'mass' ? 0.15 * e.strength + 0.85 * e.mass : (e.strength + e.mass) / 2);

export interface Change { text: string; strength: number; mass: number; gain: number }
/** Tries small changes one at a time and says which would give most. At most one for a direction. */
export function bestChanges(b: Block, exercises: Exercise[], aim: Aim): Change[] {
  const base = planEffect(b, exercises);
  if (!base) return [];
  const out: (Change & { dir: string })[] = [], one = (d: number) => `Dzień ${d + 1}`;
  const attempt = (dir: string, text: string, day: number, make: (items: PlanItem[]) => PlanItem[]) => {
    const next = { ...b, days: b.days.map((d, n) => (n === day ? { ...d, items: make(d.items) } : d)) }, e = planEffect(next, exercises), weeks = analyse(next, exercises).weeks;
    // Never more of what is already too much.
    if (e && !MUSCLES.some((k) => weeks[k].level === 'high' && weeks[k].sets > full[k].sets)) out.push({ dir, text, strength: e.strength, mass: e.mass, gain: aimed(e, aim) - aimed(base, aim) });
  };
  const full = analyse(b, exercises).weeks, dirs = base.dirs;
  b.days.forEach((d, day) => !d.rest && d.items.forEach((i, n) => {
    const ex = exercises.find((e) => e.id === i.exerciseId), dir = ex?.direction ?? '';
    if (!ex || !dirs.includes(dir) || roleOf(i, ex, b) === 'rehab') return;
    const size = roleOf(i, ex, b) === 'size';
    const put = (x: PlanItem) => (items: PlanItem[]) => items.map((y) => (y.id === i.id ? x : y));
    if (i.protocol.sets < 5) attempt(dir, `${one(day)}: ${ex.name} o 1 serię więcej`, day, put({ ...i, protocol: { ...i.protocol, sets: i.protocol.sets + 1 } }));
    if (i.protocol.type === 'reps' && aim !== 'mass' && !size && repsOf(i) > 5) attempt(dir, `${one(day)}: ${ex.name} po 5 powtórzeń zamiast ${Math.round(repsOf(i))}, ciężej`, day, put({ ...i, protocol: { ...i.protocol, reps: 5, repsMax: null } }));
    if (size && sizeSet(i) < 1 && i.protocol.type === 'reps') attempt(dir, `${one(day)}: ${ex.name} po 8–12 powtórzeń zamiast ${Math.round(repsOf(i))}`, day, put({ ...i, protocol: { ...i.protocol, reps: 8, repsMax: 12 } }));
    if (n > 1 && aim !== 'mass' && !size) attempt(dir, `${one(day)}: ${ex.name} na początek sesji`, day, (items) => [i, ...items.filter((y) => y.id !== i.id)]);
    if (i.optional) attempt(dir, `${one(day)}: ${ex.name} na stałe, nie opcjonalnie`, day, put({ ...i, optional: false }));
  }));
  // A direction trained once a cycle: the same exercise on a second day, away from the first.
  for (const p of base.directions.filter((x) => x.perWeek < 1.9)) {
    const at = b.days.findIndex((d) => !d.rest && d.items.some((i) => exercises.find((e) => e.id === i.exerciseId)?.direction === p.name));
    const i = b.days[at]?.items.find((x) => exercises.find((e) => e.id === x.exerciseId)?.direction === p.name);
    const far = (n: number) => Math.min(Math.abs(n - at), b.days.length - Math.abs(n - at));
    const to = b.days.map((d, n) => ({ d, n })).filter(({ d, n }) => !d.rest && d.items.length > 0 && far(n) > 1 && !d.items.some((x) => exercises.find((e) => e.id === x.exerciseId)?.direction === p.name)).sort((x, y) => far(y.n) - far(x.n))[0];
    if (i && to) attempt(p.name, `${one(to.n)}: dodaj ${exercises.find((e) => e.id === i.exerciseId)!.name}, 2 serie. ${p.name} będzie częściej`, to.n, (items) => [i, ...items].map((x, n) => (n ? x : { ...x, id: 'try', protocol: { ...x.protocol, sets: 2 } })));
  }
  out.sort((x, y) => y.gain - x.gain);
  return out.filter((x, n) => x.gain >= 0.01 && out.findIndex((y) => y.dir === x.dir) === n).slice(0, 3);
}
