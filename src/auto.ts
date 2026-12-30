import type { Exercise, Hand, PlanItem } from './types.ts';
import { addKg, fmt, handsOf, hasWeight, kindsOf, progressionOf } from './logic.ts';

export interface Fit { item: PlanItem; /** What to do, in words. */ how: string; /** The numbers behind it. */ why: string }
/** Up to this share of the weight one step can be added straight away: about a repetition and a half. */
const SMALL = 0.045, MOST = 6, /** A smaller share than this would take ages, so heavy lifts go by percent. */ TINY = 0.0125;

/**
 * The progression picked by how big the smallest step is for this lift: a small one goes straight on the bar, a big one has to be
 * earned with repetitions (or seconds) first. The weight in the exercise is a rough one and serves only for this.
 */
export function autoFit(was: PlanItem, ex: Exercise | undefined): Fit | null {
  const own = was.progression?.auto, item: PlanItem = own ? { ...was, protocol: { ...was.protocol, repsMax: own.repsMax } } : was, p = item.protocol;
  const kgs = ex ? handsOf(ex.twoHanded).map((h: Hand) => ex.work?.[h]).filter((n): n is number => !!n) : [];
  if (!ex || !kgs.length || !hasWeight(p, ex) || !kindsOf(item, ex).includes('weight')) return null;
  // The weaker hand has the harder step.
  const kg = Math.min(...kgs), rule = { on: true, step: ex.step || 0.5, pct: (ex.step || 0.5) / kg < TINY ? 2.5 : null, sessions: 1, goal: null as number | null, auto: { repsMax: p.repsMax ?? null } }, add = addKg(kg, { ...rule, kind: 'weight' }, ex);
  const timed = p.type === 'iso', base = timed ? p.secs ?? 10 : p.type === 'max' ? 10 : p.reps ?? 5, jump = add / kg, small = jump <= SMALL;
  // The same trade of weight for repetitions as everywhere: 1 + reps / 30, or seconds / 60.
  const need = jump * ((timed ? 60 : 30) + base), more = timed ? Math.min(MOST * 2, Math.ceil(need / 2) * 2) : small ? 0 : Math.min(MOST, Math.ceil(need)), plus = `+${fmt(add)} kg`;
  const why = `${plus} to ${fmt(Math.round(jump * 1000) / 10)}% z ${fmt(kg)} kg, ${small && !timed ? 'czyli mały skok' : `czyli tyle, co ${need % 1 ? `${Math.floor(need)}–${Math.ceil(need)}` : need} ${timed ? 's trzymania' : 'powt.'}`}${jump > 0.15 ? ' To bardzo dużo, przydałby się mniejszy odważnik' : ''}`;
  if (p.type === 'max') return { item: { ...item, progression: { ...rule, kind: 'weight', goal: base + more } }, how: `Gdy w każdej serii zrobisz ${base + more} powtórzeń, następnym razem ${plus}`, why };
  // Holds are not sets of repetitions: time always comes first, only for how long depends on the step.
  if (timed) return { item: { ...item, progression: { ...rule, kind: 'hold', goal: base + more, by: 2 } }, how: `Najpierw dojdź z ${base} do ${base + more} s, potem ${plus} i znowu ${base} s`, why };
  if (small && !p.repsMax) return { item: { ...item, progression: { ...rule, kind: 'weight', goal: 10 } }, how: `Po każdej udanej sesji ${plus}`, why };
  const top = Math.max(p.repsMax ?? 0, base + more);
  return { item: { ...item, protocol: { ...p, repsMax: top }, progression: { ...rule, kind: 'double' } }, how: `Najpierw dojdź z ${base} do ${top} powtórzeń, potem ${plus} i znowu od ${base}`, why };
}
/** Sets changed by hand get the progression fitted again; one picked from the list stays. */
export function refit(was: PlanItem, next: PlanItem, ex: Exercise | undefined): PlanItem {
  const auto = was.progression?.auto;
  if (!auto || !next.progression?.auto) return next;
  const a = was.protocol, z = next.protocol;
  if (a.type === z.type && a.reps === z.reps && a.repsMax === z.repsMax && a.secs === z.secs && was.exerciseId === next.exerciseId) return next;
  const { progression: _, ...rest } = next, clean = { ...rest, protocol: { ...z, repsMax: z.repsMax !== a.repsMax ? z.repsMax ?? null : auto.repsMax } };
  return autoFit(clean, ex)?.item ?? clean;
}
/** Is the plan exactly on what fits now? */
export const isAuto = (item: PlanItem, ex: Exercise | undefined): boolean => {
  const f = item.progression?.auto && autoFit(item, ex), g = progressionOf(item, ex);
  if (!f) return false;
  const x = progressionOf(f.item, ex);
  return g.on && g.kind === x.kind && (g.goal ?? null) === (x.goal ?? null) && f.item.protocol.repsMax === item.protocol.repsMax;
};
