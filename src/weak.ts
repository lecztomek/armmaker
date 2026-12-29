import type { Block, Exercise, PlanItem, Workout } from './types.ts';
import { analyse, MUSCLES, roleOf } from './analysis.ts';
import { firstProtocol, isWeighted, uid, usualPlan } from './logic.ts';
import { methodFor } from './methods.ts';
import { CLOSE, type RatioView } from './ratios.ts';

type Ratios = { base: Exercise; list: RatioView[] };
export interface Weak { exercise: Exercise; /** How far below the target the worse hand is, in % of the target. */ lag: number; missing: number | null; improving: boolean }
/** Lifts behind the wanted ratio, the furthest first, and those ahead of it, which can wait. */
export function weakLinks(r: Ratios | null | undefined): { weak: Weak[]; strong: Exercise[] } {
  if (!r) return { weak: [], strong: [] };
  const judged = r.list.filter((v) => v.target != null && v.hands.length), weak: Weak[] = [], strong: Exercise[] = [];
  for (const v of judged) {
    const worst = [...v.hands].sort((a, b) => a.gap! - b.gap!)[0];
    if (worst.gap! < -CLOSE) weak.push({ exercise: v.exercise, lag: (-worst.gap! / v.target!) * 100, missing: worst.missing, improving: v.hands.every((h) => h.move === 'closer') });
    else if (v.hands.every((h) => h.gap! > CLOSE)) strong.push(v.exercise);
  }
  // All behind: the base itself is what runs ahead. All ahead: the base is the weak link.
  if (judged.length && weak.length === judged.length) strong.push(r.base);
  if (judged.length && strong.length === judged.length && !weak.length) weak.push({ exercise: r.base, lag: Math.min(...judged.map((v) => Math.min(...v.hands.map((h) => (h.gap! / v.target!) * 100)))), missing: null, improving: false });
  return { weak: weak.sort((a, b) => b.lag - a.lag), strong };
}

export interface Fix { exercise: Exercise; why: 'weak' | 'strong'; text: string; /** Missing: nothing to change, only a word why. */ next?: Block }
/** Enough direct sets a week for one lift; more is mostly fatigue. */
const PLENTY = 10;
/** The next step for each weak link in this plan, and less work for what is ahead. */
export function ratioFixes(b: Block, exercises: Exercise[], ws: Workout[], r: Ratios | null | undefined): Fix[] {
  const { weak, strong } = weakLinks(r), week = 7 / Math.max(1, b.days.length), full = analyse(b, exercises).weeks, exOf = (i: PlanItem) => exercises.find((e) => e.id === i.exerciseId);
  const change = (fn: (i: PlanItem) => PlanItem, id: string): Block => ({ ...b, days: b.days.map((d) => ({ ...d, items: d.items.map((i) => (i.exerciseId === id && i.role !== 'rehab' ? fn(i) : i)) })) });
  const insert = (day: number, item: PlanItem): Block => ({ ...b, days: b.days.map((d, n) => (n === day ? { ...d, items: [{ ...item, id: uid() }, ...d.items] } : d)) });
  const tooMuch = (next: Block) => { const w = analyse(next, exercises).weeks; return MUSCLES.some((k) => w[k].level === 'high' && w[k].sets > full[k].sets); };
  const apart = (a: number, n: number) => Math.min(Math.abs(a - n), b.days.length - Math.abs(a - n));
  /** The training day furthest from those that already hold such work, then the shortest one. */
  const freeDay = (busy: number[], least: number) => b.days.map((d, n) => ({ d, n, far: busy.length ? Math.min(...busy.map((x) => apart(x, n))) : 99 })).filter((x) => !x.d.rest && x.far >= least).sort((x, y) => Math.min(y.far, 3) - Math.min(x.far, 3) || x.d.items.length - y.d.items.length)[0]?.n;
  const fixes = weak.flatMap(({ exercise: ex }): Fix[] => {
    const say = (text: string, next?: Block): Fix[] => [next && tooMuch(next) ? { exercise: ex, why: 'weak', text: 'Te mięśnie mają już w planie dużo serii. Zamień na to coś innego na te same mięśnie, zamiast dokładać.' } : { exercise: ex, why: 'weak', text, next }];
    const mine = b.days.flatMap((d, day) => (d.rest ? [] : d.items.filter((i) => i.exerciseId === ex.id && i.role !== 'rehab').map((i) => ({ i, day }))));
    if (!mine.length) {
      const near = b.days.flatMap((d, n) => (!d.rest && d.items.some((i) => exOf(i)?.direction === ex.direction) ? [n] : [])), to = freeDay(near, 0), usual = usualPlan(ws, b, ex.id), protocol = usual?.protocol ?? firstProtocol(ex);
      if (to == null) return [];
      return say(`Nie ma go w planie. Dzień ${to + 1}: dodaj na początek, 3 serie`, insert(to, { restSec: methodFor(protocol)?.restSec ?? (isWeighted(ex) ? 180 : 90), note: '', ...usual, protocol: { ...protocol, sets: 3 }, optional: false, role: 'progress', id: '', exerciseId: ex.id }));
    }
    if (mine.some(({ i }) => roleOf(i, ex, b) === 'maintain' || i.optional)) return say('Jest tylko na utrzymanie albo opcjonalnie. Zmień rolę na „Siła”', change((i) => ({ ...i, role: roleOf(i, ex, b) === 'maintain' ? 'progress' : i.role, optional: false }), ex.id));
    const days = [...new Set(mine.map((m) => m.day))], sets = mine.reduce((n, m) => n + m.i.protocol.sets, 0) * week, to = days.length * week < 1.5 ? freeDay(days, 2) : undefined;
    if (sets < PLENTY && to != null) return say(`Robisz to raz w cyklu. Dzień ${to + 1}: dodaj drugi raz, 2 serie`, insert(to, { ...mine[0].i, group: undefined, key: undefined, protocol: { ...mine[0].i.protocol, sets: 2 } }));
    const least = [...mine].sort((x, y) => x.i.protocol.sets - y.i.protocol.sets)[0];
    if (sets < PLENTY && least.i.protocol.sets < 5) return say(`Dzień ${least.day + 1}: o 1 serię więcej (${least.i.protocol.sets + 1})`, { ...b, days: b.days.map((d) => ({ ...d, items: d.items.map((i) => (i.id === least.i.id ? { ...i, protocol: { ...i.protocol, sets: i.protocol.sets + 1 } } : i)) })) });
    return say('W planie ma już dużo pracy. Teraz potrzeba czasu');
  });
  const ease = strong.flatMap((ex): Fix[] => (b.days.some((d) => !d.rest && d.items.some((i) => i.exerciseId === ex.id && ['progress', 'size'].includes(roleOf(i, ex, b))))
    ? [{ exercise: ex, why: 'strong', text: 'Wyprzedza resztę. Zmień na utrzymanie, o 1 serię mniej', next: change((i) => ({ ...i, role: 'maintain', key: undefined, protocol: { ...i.protocol, sets: Math.min(i.protocol.sets, Math.max(2, i.protocol.sets - 1)) } }), ex.id) }] : []));
  return [...fixes, ...ease];
}
/** One step for every link; each is worked out on the plan already changed by the one before. */
export function withFixes(b: Block, exercises: Exercise[], ws: Workout[], r: Ratios | null | undefined): Block {
  const done = new Set<string>();
  for (;;) {
    const f = ratioFixes(b, exercises, ws, r).find((x) => x.next && !done.has(x.exercise.id));
    if (!f) return b;
    done.add(f.exercise.id);
    b = f.next!;
  }
}
