/* What „the rule” of an exercise is: how it grows, by how much, and how that is told in words. */
import { fmt, handsOf, hasWeight } from '../base.ts';
import { current, fewer, goalOf, methodFor, presets } from '../methods.ts';
import { backOf, pathOf, stepsOf, toLimit } from '../path.ts';
import type { Exercise, PlanItem, Progression, ProgressionKind } from '../types.ts';

export const KIND_NAME: Record<ProgressionKind, string> = { feel: 'Jak ciężko poszło', weight: 'Klasyczna', double: 'Powtórzenia, potem ciężar', sets: 'Serie, potem ciężar', heavy: 'Ciężej od mniejszej liczby powtórzeń', hold: 'Czas, potem ciężar', reps: 'Powtórzenia', time: 'Czas' };
/** Progressions that make sense for this kind of sets; the first one is the default. */
export function kindsOf(item: PlanItem, ex?: Exercise): ProgressionKind[] {
  const p = item.protocol, kg = hasWeight(p, ex);
  if (p.type === 'reps') return !kg ? ['reps'] : p.repsMax ? ['double', 'weight', 'sets', 'feel', 'reps'] : ['weight', 'double', 'sets', 'feel', 'reps'];
  if (p.type === 'max') return kg ? ['weight', 'reps'] : ['reps'];
  if (p.type === 'iso') return kg ? ['weight', 'hold', 'sets', 'feel', 'time'] : ['time'];
  return p.type === 'over' ? ['time'] : [];
}
/** The smallest change of weight, set with the progression in the plan. */
export const stepOf = (g?: Progression, ex?: Exercise): number => Math.max(g?.round ?? 0, ex?.step ?? 0) || 0.5;
/** The nearest weight the equipment allows: a multiple of the step. */
export const onGrid = (kg: number, step: number): number => Math.round(Math.round(kg / step + 1e-9) * step * 1000) / 1000;
/** Weight changed by some kilograms, always to one that can be loaded: 29 with a step of 1.25 goes to 30, not to 30.25. */
export function moved(kg: number, by: number, step: number): number {
  const to = onGrid(kg + by, step);
  return by > 0 && to <= kg ? onGrid(to + step, step) : by < 0 && to >= kg ? Math.max(0, onGrid(to - step, step)) : Math.max(0, to);
}
export const firstStep = (kind: ProgressionKind | undefined, ex?: Exercise) => (kind === 'reps' ? 1 : kind === 'time' ? 5 : ex?.step || 0.5);
export const isKg = (kind?: ProgressionKind) => kind !== 'reps' && kind !== 'time';
export const DEFAULT_PCT = 2.5;
/** Weight added next time: a share of the current weight in steps the equipment allows, always at least one step. */
export function addKg(kg: number, g: Progression, ex?: Exercise): number {
  const step = stepOf(g, ex);
  return g.pct ? Math.max(step, Math.round((kg * g.pct) / 100 / step) * step) : isKg(g.kind) ? Math.max(g.step, g.round ?? 0, ex?.step ?? 0) : g.step;
}
export const addLabel = (g: Progression) => (isKg(g.kind) ? (g.pct ? `+${fmt(g.pct)}%` : `+${fmt(g.step)} kg`) : `+${fmt(g.step)} ${g.kind === 'time' ? 's' : 'powt.'}`);
/** The most sets of the growing kind; at least what the plan has. */
export const topSets = (g: Progression, base: number) => Math.max(base, g.goal ?? base + 2);
/** Holds for strength stay between 8 and 12 s, whether the plan says 8 or 10; longer ones move around what the plan says. */
const SHORT = 12;
export const topSecs = (g: Progression, base: number) => (g.goal && g.goal > base ? g.goal : base < SHORT ? Math.min(SHORT, base + 4) : base + secsBy(g));
export const secsBy = (g: Progression) => Math.max(1, g.by ?? 2);
/** Where the holds start again with more weight. */
export const lowSecs = (g: Progression, base: number) => g.low ?? (base <= SHORT ? Math.min(8, base) : base - secsBy(g));
/** The shorter hold has to make up for the added weight, counted as 1 + seconds / 60. When it does not, it starts one step lower, 6 s for strength. */
const backTo = (g: Progression, base: number, jump: number) => { const low = lowSecs({ ...g, low: undefined }, base); return (60 + topSecs(g, base)) / (60 + low) - 1 >= jump ? low : Math.max(Math.ceil(base / 2), low - secsBy(g)); };
/** One step of weight as a share of what the weaker hand lifts; 0 when that is not known. */
export function jumpOf(ex?: Exercise): number {
  const kgs = ex ? handsOf(ex.twoHanded).map((h) => ex.work?.[h]).filter((n): n is number => !!n) : [], kg = Math.min(...kgs);
  return ex && kgs.length ? addKg(kg, { on: true, step: ex.step || 0.5, pct: DEFAULT_PCT, sessions: 1 }, ex) / kg : 0;
}
/** The progression set in the plan. Without one the app leads it by a path; nothing for exercises without weight. */
export function progressionOf(item: PlanItem, ex?: Exercise): Progression {
  const g = ruleOf(item, ex);
  return g.kind === 'hold' ? { ...g, low: backTo(g, item.protocol.secs ?? 10, jumpOf(ex)) } : g;
}
function ruleOf(item: PlanItem, ex?: Exercise): Progression {
  const kinds = kindsOf(item, ex), can = kinds.length > 0 && item.role !== 'rehab';
  const full = (g: Progression) => { const c = current(g); return { ...c, kind: c.kind ?? (item.protocol.repsMax ? 'double' : 'weight') }; };
  const set = item.progression?.auto ? undefined : item.progression, g = set && full(set);
  if (g && kinds.includes(g.kind)) return { ...g, on: g.on && can };
  const path = g ? null : onStep(item, ex, kinds);
  if (path) return { ...path, on: can };
  const on = can && (g?.on ?? hasWeight(item.protocol, ex)), first = presets().find((p) => p.rule.kind === kinds[0]);
  if (first) return { ...first.rule, on, preset: first.id };
  return { on, kind: kinds[0], step: firstStep(kinds[0], ex), pct: isKg(kinds[0]) ? DEFAULT_PCT : null, sessions: 1, goal: null };
}
/** Up to this share of the weight one step can be added straight away: about a repetition and a half. */
const SMALL = 0.045, MOST = 6;
/** The step of the path the exercise is on, with goals as far as its smallest step of weight needs. */
function onStep(item: PlanItem, ex: Exercise | undefined, kinds: ProgressionKind[]): Progression | null {
  const path = kinds.includes('weight') ? pathOf(item, ex?.paths) : undefined, p = item.protocol, timed = p.type === 'iso';
  if (!path) return null;
  const j = jumpOf(ex), light = p.type === 'reps' && (p.reps ?? 0) > 2, steps = stepsOf(path, item, light ? [...kinds, 'heavy'] : kinds, j > SMALL), at = Math.min(item.at ?? 0, steps.length - 1), now = steps[at];
  if (!now) return null;
  const base = timed ? p.secs ?? 10 : p.type === 'max' ? goalOf(methodFor(p)) : p.reps ?? 5, need = j * (30 + base), more = j > SMALL ? Math.min(MOST, Math.ceil(need)) : 0;
  // The step to go back to may stand here in another form, see stepsOf.
  const back = Object.fromEntries(steps.flatMap((x, n) => { const to = backOf(path, x.id), was = to ? steps.findIndex((y) => y.id === to) : -1, k = to && was < 0 ? steps.findIndex((y) => y.rule.kind === 'double') : was; return k >= 0 && k < n ? [[n, k]] : []; }));
  const g: Progression = { ...now.rule, preset: now.id, path: { name: path.name, at, of: steps.length, after: Math.max(path.after, (now.rule.sessions ?? 1) + 1), limit: toLimit(path), ...(Object.keys(back).length ? { back } : {}) } };
  // The path tells how much to keep in reserve, so it also tells what „only just” means.
  // Where the repetitions start again from the bottom the reserve comes back by itself, and sets to failure are always „only just”.
  if (g.kind !== 'feel') g.spare = !toLimit(path) && g.kind !== 'double' && g.kind !== 'heavy' && p.type !== 'max';
  // From fewer repetitions back up to those of the plan; when one step of weight is worth more than that, a bit higher.
  if (g.kind === 'heavy') { g.goal = fewer(base, g); g.top = Math.max(p.repsMax ?? base, Math.min(base + MOST, Math.ceil(g.goal + j * (30 + g.goal) - 0.25))); }
  if (p.type === 'max' && g.kind === 'weight') g.goal = base + more;
  if (g.kind === 'double') g.top = Math.max(p.repsMax ?? base + 3, base + more);
  return g;
}
export function progressionLabel(item: PlanItem, ex?: Exercise): string {
  const g = progressionOf(item, ex), p = item.protocol;
  if (!g.on || p.type === 'test' || (p.type === 'max' && g.kind === 'weight' && !g.goal)) return '';
  const after = `po ${g.sessions === 1 ? 'udanej sesji' : `${g.sessions} udanych sesjach`}`, cap = g.goal ? `, do ${fmt(g.goal)}` : '';
  const spare = g.spare && p.type !== 'max' && !(g.path && g.kind !== 'weight') ? ', jeśli nie ledwo' : '';
  if (g.kind === 'double') return `do ${g.top ?? p.repsMax} powt., potem ${addLabel(g)}${spare}`;
  if (g.kind === 'sets') return `do ${topSets(g, p.sets)} serii, potem ${addLabel(g)}${spare}`;
  if (g.kind === 'heavy') return `ciężej, od ${g.goal ?? fewer(p.reps ?? 5, g)} do ${g.top ?? p.repsMax ?? p.reps} powt., potem ${addLabel(g)}`;
  if (g.kind === 'hold') return `od ${lowSecs(g, p.secs ?? 10)} do ${topSecs(g, p.secs ?? 10)} s, potem ${addLabel(g)}${spare}`;
  if (g.kind === 'feel') return `${addLabel(g)} przy zapasie 1–2, ledwo = bez zmian`;
  return `${addLabel(g)} ${after}${isKg(g.kind) ? spare : cap}`;
}
