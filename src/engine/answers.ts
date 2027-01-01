import { asPlanned, effortOf, fmt, handsOf, lastWeights, plural, RESERVE } from '../base.ts';
import { roleOf } from '../path.ts';
import type { Exercise, Hand, PlanItem, Progression, Protocol, SetLog, WorkoutItem } from '../types.ts';
import { addKg, isKg, moved, onGrid, progressionLabel, stepOf, lowSecs, topSecs, topSets, secsBy } from './rule.ts';
import type { PathState } from './path.ts';
import type { Input, State, Suggestion } from './types.ts';

/*
 * What the last training means and what to do next. ANSWERS are asked one after another; the first one that has something to say wins.
 * Adding a new behaviour = one function here and one row in docs/silnik.md.
 */
const PAIN = 'ostatnio ból: nie dokładaj, najpierw oceń przyczynę';
const reps = (n: number) => plural(n, 'powtórzenia', 'powtórzeń', 'powtórzeń');

/** What all the answers need, worked out once. */
export interface Facts {
  /** Trainings of these sets, newest first; there is at least one. */ past: WorkoutItem[]; last: WorkoutItem; hands: Hand[];
  /** The rule now; `heavy` steps are followed as „repetitions, then weight” with their own range. */ g: Progression; heavy: boolean;
  /** The sets to be done now, and as the plan has them. */ p: Protocol; plan: Protocol; baseSets: number;
  item: PlanItem; ex?: Exercise; path: PathState | null; label: string; pain: boolean; need: number; /** The smallest step of weight. */ step: number;
}
export function factsOf(input: Input, on: { item: PlanItem; ex?: Exercise; path: PathState | null }, rule: Progression): Facts {
  const heavy = rule.kind === 'heavy', plan = asPlanned(input.item), p: Protocol = heavy ? { ...plan, reps: rule.goal!, repsMax: rule.top! } : rule.kind === 'hold' ? { ...plan, secs: lowSecs(rule, plan.secs ?? 10) } : plan, g: Progression = heavy ? { ...rule, kind: 'double' } : rule, past = input.past.map((x) => x.item);
  return { past, last: past[0], hands: handsOf(input.item.twoHanded ?? past[0].twoHanded), g, heavy, p, plan, baseSets: input.item.baseSets ?? p.sets, item: { ...on.item, protocol: p }, ex: on.ex, path: on.path, label: progressionLabel(on.item, on.ex), pain: past[0].effort === 'pain', need: rule.sessions, step: stepOf(g, on.ex) };
}

/* ---------- small measurements ---------- */
const done = (i: WorkoutItem) => i.sets.filter((s) => s.done);
const sum = (r: number[]) => r.reduce((a, b) => a + b, 0);
/** Repetitions of the sets done with this very weight. */
const at = (i: WorkoutItem, h: Hand, kg: number | null) => done(i).filter((s) => (s.w[h] ?? null) === kg).map((s) => s.r[h] ?? 0);
const lowest = (i: WorkoutItem, h: Hand) => Math.min(...done(i).map((s) => s.r[h] ?? 0));
/** A hold that failed by the timer has no seconds, only the time it was going for. */
const went = (s: SetLog, h: Hand) => s.r[h] || (s.aim?.[h] ?? 0);
/** The trainings in a row with the present weight, newest first. */
const sameWeight = ({ past }: Facts, h: Hand, kg: number) => { const end = past.findIndex((i) => lastWeights(i)[h] !== kg); return end < 0 ? past : past.slice(0, end); };
/** Successful trainings in a row: every planned set with this weight, and good enough. */
function streak({ past, need }: Facts, h: Hand, kg: number | null, good: (r: number[], i: WorkoutItem) => boolean): number {
  let ok = 0;
  for (const i of past) {
    const r = at(i, h, kg);
    if (ok >= need || r.length < i.protocol.sets || !good(r, i)) break;
    ok++;
  }
  return ok;
}
const heavier = (f: Facts, kg: number, times = 1) => moved(kg, addKg(kg, f.g, f.ex) * times, f.step);
/** About a twentieth off. */
const lighter = (f: Facts, kg: number) => moved(kg, -addKg(kg, { ...f.g, pct: 5 }, f.ex), f.step);
const withWeight = ({ last, hands }: Facts) => hands.flatMap((hand) => { const kg = lastWeights(last)[hand]; return kg == null ? [] : [{ hand, kg }]; });

/* ---------- answers for the whole exercise ---------- */
/** Between the plain sets and fewer repetitions with more weight the kilograms are counted anew, as everywhere: 1 + reps / 30. */
function switched(f: Facts): Suggestion[] | null {
  const { last, heavy, pain, p, plan, step, need } = f, base = p.reps ?? 5, top = p.repsMax!;
  if (!!last.baseReps === heavy || (pain && !last.baseReps)) return null;
  return withWeight(f).flatMap(({ hand, kg }): Suggestion[] => {
    if (!kg) return [];
    const r = lowest(last, hand), same = { hand, from: kg, ok: 0, need };
    if (!heavy) return [{ ...same, state: pain ? 'pain' : 'switch', unit: 'kg', to: onGrid((kg * (30 + Math.max(r, 1))) / (30 + base), step), why: pain ? PAIN : `wracasz do ${reps(base)}` }];
    // One repetition is kept in reserve, but one step up is worth it also without any. A step that does not fit yet has to be earned with repetitions.
    const felt = effortOf(last, hand), can = (kg * (30 + r + (RESERVE[felt!] ?? 0))) / (30 + base), up = moved(kg, step, step), fits = Math.floor((can * (30 + base)) / (31 + base) / step + 1e-9) * step;
    if (up <= can * 1.005) return [{ ...same, state: 'switch', unit: 'kg', to: Math.max(up, onGrid(fits, step)), why: `teraz ciężej, od ${base} do ${reps(top)}` }];
    if (r >= (plan.reps ?? 5) && r < top) return [{ ...same, state: 'climb', unit: 'powt.', from: r, to: Math.min(top, r + (felt === 'easy' ? 2 : 1)), why: `${fmt(step)} kg to jeszcze za dużo, najpierw do ${reps(top)}` }];
    return [{ ...same, state: 'switch', unit: 'kg', to: r >= base ? kg : onGrid(fits, step) || kg, why: `teraz od ${base} do ${reps(top)}` }];
  });
}
/** A step of the path has just ended. Whoever could not do the plain sets takes a little off, and builds up again the new way. */
function stepEnded(f: Facts): Suggestion[] | null {
  const { p, g, last, need } = f, least = p.type === 'max' ? 0 : p.type === 'iso' ? p.secs ?? 0 : p.reps ?? 0;
  if (!f.path?.fresh || f.pain) return null;
  const list = withWeight(f).filter((x) => x.kg).map((x) => ({ ...x, short: lowest(last, x.hand) < least }));
  const why = `${plural(g.path!.after, 'trening', 'treningi', 'treningów')} bez poprawy, teraz: ${f.label}`;
  return list.some((x) => x.short) ? list.map(({ hand, kg, short }) => ({ hand, state: 'step', unit: 'kg', from: kg, to: short ? lighter(f, kg) : kg, ok: 0, need, why })) : null;
}
/** „Sets, then weight”: both hands move together, because they share the number of sets. */
function moreSets(f: Facts): Suggestion[] | null {
  const { g, p, past, last, need, baseSets: base } = f, wrong = f.hands.map((h) => misjudged(f, h));
  if (g.kind !== 'sets' || f.pain || wrong.every(Boolean)) return null;
  const most = topSets(g, base), was = Math.max(base, last.protocol.sets), least = p.type === 'iso' ? p.secs ?? 0 : p.reps ?? 0;
  // More sets keep the repetitions or seconds reached before, one step less, instead of starting from the bottom.
  const aim = (hand: Hand, kg: number) => {
    const lows = sameWeight(f, hand, kg).flatMap((i) => { const r = at(i, hand, kg); return i.protocol.sets === base && r.length >= base ? [Math.min(...r)] : []; });
    return Math.max(least, Math.min(p.repsMax ?? Infinity, Math.max(0, ...lows) - (p.type === 'iso' ? 2 : 1)));
  };
  const list = withWeight(f);
  if (!list.length) return [];
  const ok = Math.min(...list.map(({ hand, kg }) => streak(f, hand, kg, (r, i) => i.protocol.sets >= was && r.filter((n) => n >= aim(hand, kg)).length >= was)));
  const tight = !!g.spare && past[0].effort === 'hard' && !(g.path && was >= most), won = ok >= need && !tight, up = won && was >= most;
  const sets = up ? base : won ? was + 1 : was, say = plural(sets, 'seria', 'serie', 'serii');
  return list.map(({ hand, kg }): Suggestion => {
    const other = wrong[f.hands.indexOf(hand)];
    if (other) return { ...other, sets, ok, need };
    return { hand, state: up ? 'up' : won ? 'climb' : 'repeat', unit: 'kg', sets, ...(!up && aim(hand, kg) > least ? { reps: aim(hand, kg) } : {}), from: kg, to: up ? heavier(f, kg) : kg, ok, need, why: up ? `było ${was} serii, wracasz do ${base}` : won ? `ale dziś ${say}` : `${tight && ok >= need ? 'komplet, ale ledwo, ' : ''}nadal ${say}` };
  });
}

/* ---------- answers for one hand ---------- */
type HandAnswer = (f: Facts, hand: Hand, kg: number) => Suggestion | null;
/** The weight does not fit at all, one way or the other. */
const misjudged = (f: Facts, hand: Hand): Suggestion | null => (f.pain ? null : tooLight(f, hand) ?? tooHeavy(f, hand));
/**
 * Too light: rated so, or done with clearly more repetitions than planned. The reserve tells how much weight fits the plain sets,
 * counted as everywhere: 1 + reps / 30, or seconds / 60. When one step of weight is more than that, the repetitions or seconds go
 * up by the reserve instead of by one.
 */
function tooLight({ past, last, item, g, p, plan, ex, step, need }: Facts, hand: Hand): Suggestion | null {
  const timed = p.type === 'iso', max = p.type === 'max', unit = timed ? 2 : 1, div = 30 * unit, kg = lastWeights(last)[hand];
  if (!isKg(g.kind) || g.kind === 'feel' || !kg) return null;
  const base = timed ? plan.secs ?? 10 : max ? g.goal ?? 10 : p.reps ?? 5, target = g.kind === 'hold' ? topSecs(g, plan.secs ?? 10) : g.top ?? (max ? base : p.repsMax ?? base);
  // A reserve of „3 or more” is taken as 4, and as more each time in a row it stays that easy; some of it is kept, less where sets go to the limit.
  const keep = g.path?.limit ?? roleOf(item) === 'size' ? 1 : 2, sets = done(last), easy = effortOf(last, hand) === 'easy' && !max;
  // The weight may have grown during the session; then the last one tells.
  const r = Math.min(...at(last, hand, kg));
  if (sets.length < last.protocol.sets || sets.some((s) => (s.r[hand] ?? 0) < (timed ? p.secs ?? 10 : base)) || (!easy && r < target + 3 * unit)) return null;
  const row = past.findIndex((x) => effortOf(x, hand) !== 'easy'), left = 4 + 3 * ((row < 0 ? past.length : row) - 1);
  const share = Math.min(1.15, (div + r + (easy ? left * unit : 0)) / (div + base + (max ? 0 : (keep - 0.5) * unit))), add = Math.floor((kg * (share - 1)) / step + 1e-9) * step, say = { hand, state: 'light' as const, ok: need, need };
  // With a big step of the equipment the usual one may already be as much as can be added.
  const to = moved(kg, Math.max(add, addKg(kg, g, ex)), step), usual = moved(kg, addKg(kg, g, ex), step);
  if (add > 0) return { ...say, unit: 'kg', from: kg, to, why: easy ? (to > usual ? 'było za lekko, stąd większy skok' : 'było lekko') : `było za lekko: ${r} zamiast ${base}`, ...(timed ? { secs: { from: r, to: base } } : {}) };
  return easy && r < target && (g.kind === 'double' || g.kind === 'hold') ? { ...say, unit: timed ? 's' : 'powt.', from: r, to: Math.min(target, r + (left - keep) * unit), why: `było za lekko, ale ${fmt(step)} kg to jeszcze za dużo` } : null;
}
/**
 * Too heavy: a third of the repetitions missing with a weight that never went through, or a fifth twice in a row.
 * Sets to failure have no number to miss, and „Jak ciężko poszło” has its own rule.
 */
function tooHeavy(f: Facts, hand: Hand): Suggestion | null {
  const { item, g, step, need } = f, p = item.protocol, timed = p.type === 'iso', base = (timed ? p.secs : p.reps) ?? 0, div = timed ? 60 : 30, kg = lastWeights(f.last)[hand];
  if (!isKg(g.kind) || g.kind === 'feel' || p.type === 'max' || !base || !kg) return null;
  // Each training is measured by the sets it was planned with, as the plan may have changed since.
  const list = sameWeight(f, hand, kg), full = (r: number[], n: number) => r.length >= Math.min(p.sets, list[n].protocol.sets), did = list.map((i) => i.sets.filter((s) => s.done && s.w[hand] === kg).map((s) => went(s, hand)));
  const missing = did.map((r, n) => (!full(r, n) ? 0 : r.reduce((a, n) => a + Math.max(0, base - n), 0) / (base * r.length)));
  if (!(missing[0] >= 0.33 && !did.some((r, n) => full(r, n) && !missing[n])) && !(missing[0] >= 0.2 && missing[1] >= 0.2)) return null;
  const fits = Math.floor((kg * Math.max(0.85, (div + Math.min(...did[0])) / (div + base + (timed ? 2 : 1)))) / step + 1e-9) * step, to = fits < kg ? onGrid(fits, step) : moved(kg, -step, step);
  return to > 0 ? { hand, state: 'heavy', unit: 'kg', from: kg, to, ok: need, need, why: `było za ciężko: ${did[0].join('/')}, a cel to ${base} w każdej serii`, ...(timed ? { secs: { from: base, to: base } } : {}) } : null;
}
/** „Repetitions” and „time”: only they grow, the weight, if any, stays. */
function moreReps(f: Facts, hand: Hand): Suggestion[] {
  const { g, last, need } = f, kg = lastWeights(last)[hand] ?? null, total = f.p.type === 'max', from = total ? sum(done(last).map((s) => s.r[hand] ?? 0)) : Math.min(...done(last).map((s) => went(s, hand)));
  if (!from) return [];
  const ok = streak(f, hand, kg, (r) => (total ? sum(r) : Math.min(...r)) >= from), to = ok < need ? from : g.goal && !total ? Math.max(from, Math.min(g.goal, from + g.step)) : from + g.step;
  return [{ hand, state: to > from ? 'climb' : 'repeat', unit: g.kind === 'time' ? 's' : 'powt.', ...(total ? { total } : {}), from, to, ok, need }];
}
/** Weight grew on a step with a way back, so the repetitions or seconds grow again. */
const again = ({ path, g }: Facts) => (path?.back ? { why: `ciężar wzrósł, teraz znowu ${g.kind === 'hold' ? 'sekundy' : 'powtórzenia'}` } : {});
/** „Time, then weight”: seconds climb by equal steps, from a little below the plan to a little above; one short set means the same step again. */
const longerHold: HandAnswer = (f, hand, kg) => {
  const { g, p, plan, last, need } = f;
  if (g.kind !== 'hold') return null;
  const base = p.secs!, top = topSecs(g, plan.secs ?? 10), by = secsBy(g), sets = done(last).filter((s) => (s.w[hand] ?? null) === kg), held = sets.length < last.protocol.sets ? 0 : Math.min(...sets.map((s) => went(s, hand)));
  const from = held >= top ? top : base + Math.max(0, Math.floor((held - base) / by)) * by, full = from >= top, ok = streak(f, hand, kg, (r) => Math.min(...r) >= from);
  const tight = !!g.spare && effortOf(last, hand) === 'hard' && !(g.path && full), won = ok >= need && !tight, shown = done(last).map((s) => s.r[hand] || (p.type === 'iso' ? '✗' : 0)).join('/');
  const why = tight && ok >= need ? { why: 'komplet, ale ledwo' } : ok ? {} : { why: `ostatnio ${shown} s, a cel to ${from} s w każdej serii` };
  if (full && won) return { hand, state: 'up', unit: 'kg', secs: { from: top, to: base }, from: kg, to: heavier(f, kg), ok, need, why: `było ${fmt(top)} s, wracasz do ${fmt(base)} s` };
  return { hand, state: won ? 'climb' : 'repeat', unit: 's', from, to: won ? Math.min(top, from + by) : from, ok, need, ...(won ? again(f) : why) };
};
/** Repetitions or seconds that every set has to reach before the weight grows. */
const targetOf = ({ p, g }: Facts) => (p.type === 'max' ? g.goal! : p.type === 'iso' ? p.secs ?? 0 : g.top ?? p.repsMax ?? p.reps ?? 0);
const success = (f: Facts, hand: Hand, kg: number) => streak(f, hand, kg, (r) => r.filter((n) => n >= targetOf(f)).length >= f.p.sets);
/** „Jak ciężko poszło”: only the rating decides. */
const byFeel: HandAnswer = (f, hand, kg) => {
  const { g, last } = f, sets = last.protocol.sets, target = targetOf(f), r = at(last, hand, kg), effort = effortOf(last, hand);
  if (g.kind !== 'feel') return null;
  const missing = target * sets - sum(r.slice(0, sets).map((n) => Math.min(n, target))), say = (state: State, to: number, why: string): Suggestion => ({ hand, state, unit: 'kg', from: kg, to, ok: success(f, hand, kg), need: 1, why });
  if (r.length < sets) return say('repeat', kg, 'ostatnio nie wszystkie serie');
  if (last.sets.some((s) => s.done && s.aim && !s.r[hand]) ? r.every((n) => !n) : missing >= target * sets * 0.2) return say('heavy', lighter(f, kg), 'dużo brakło, rozważ mniej');
  if (missing > 0) return say('repeat', kg, 'trochę brakło, powtórz');
  if (!effort) return say('repeat', kg, 'komplet, ale bez oceny zapasu');
  if (effort === 'hard') return say('repeat', kg, 'komplet, ale ledwo');
  return effort === 'easy' ? say('up', heavier(f, kg, 2), 'duży zapas') : say('up', heavier(f, kg), 'zapas 1–2');
};
/** „Classic” and „repetitions, then weight”: the goal in every set, then more weight. */
const thenWeight: HandAnswer = (f, hand, kg) => {
  const { g, p, last, need } = f, target = targetOf(f), ok = success(f, hand, kg), low = lowest(last, hand), double = g.kind === 'double', same = { hand, state: 'repeat' as const, unit: 'kg' as const, from: kg, to: kg, ok, need };
  if (g.spare && p.type !== 'max' && ok >= need && effortOf(last, hand) === 'hard') return { ...same, ...(double ? { unit: 'powt.', from: target, to: target } : {}), why: 'komplet, ale ledwo' };
  // Raised during the session: first all sets with the new weight.
  if (double && done(last).some((s) => (s.w[hand] ?? kg) < kg) && low >= (p.reps ?? 0)) return { ...same, why: 'najpierw wszystkie serie tym ciężarem' };
  if (double && !ok && low > 0 && low < target) return { ...same, state: 'climb', unit: 'powt.', from: low, to: low + 1, ...again(f) };
  if (ok >= need) return { ...same, state: 'up', to: heavier(f, kg) };
  const shown = done(last).map((s) => s.r[hand] || (p.type === 'iso' ? '✗' : 0)).join('/');
  return { ...same, ...(!ok && low < target ? { why: `ostatnio ${shown}, a cel to ${target} w każdej serii` } : {}) };
};
/** Each hand goes by its own rating. */
function byHand(f: Facts): Suggestion[] {
  return f.hands.flatMap((hand): Suggestion[] => {
    const kg = lastWeights(f.last)[hand] ?? null, hurt = f.g.kind === 'sets' ? f.pain : effortOf(f.last, hand) === 'pain';
    if (hurt) return kg == null ? [] : [{ hand, state: 'pain', unit: 'kg', from: kg, to: kg, ok: 0, need: f.need, why: PAIN }];
    if (f.g.kind === 'reps' || f.g.kind === 'time') return moreReps(f, hand);
    return kg == null ? [] : [(misjudged(f, hand) ?? longerHold(f, hand, kg) ?? byFeel(f, hand, kg) ?? thenWeight(f, hand, kg))!];
  });
}

/** In the order they are asked. */
export const ANSWERS: ((f: Facts) => Suggestion[] | null)[] = [switched, stepEnded, moreSets, byHand];
