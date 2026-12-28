import { grows, roleOf } from './analysis.ts';
import { allSeries, at, forecast, ownSlope, phases, TEST_ERROR, TYPICAL_GAIN } from './forecast.ts';
import { addDays, addKg, fmt, plural, progressionOf, stepOf, topSets, variantKey } from './logic.ts';
import type { Block, Exercise, Hand, PlanItem, Progression, Workout } from './types.ts';

/** One rule of adding weight: the same sets of the same exercise count together, whatever the session. */
export interface Rule { key: string; ids: string[]; item: PlanItem; ex: Exercise; days: number[]; perWeek: number }
export function rules(b: Block, exercises: Exercise[]): { list: Rule[]; still: string[] } {
  const map = new Map<string, Rule>(), still = new Set<string>();
  b.days.forEach((d, i) => { if (!d.rest) for (const x of d.items) {
    const ex = exercises.find((e) => e.id === x.exerciseId);
    if (!ex) continue;
    const role = roleOf(x, ex, b), item = { ...x, role };
    if (!grows(role) || !progressionOf(item, ex).on) { still.add(ex.name); continue; }
    // Rules set differently on purpose stay apart.
    const key = `${variantKey(x)}|${JSON.stringify(x.progression ?? '')}`, r = map.get(key) ?? { key, ids: [], item, ex, days: [], perWeek: 0 };
    r.ids.push(x.id); if (!r.days.includes(i)) r.days.push(i);
    r.perWeek += 7 / b.days.length;
    map.set(key, r);
  } });
  const list = [...map.values()];
  return { list, still: [...still].filter((n) => !list.some((r) => r.ex.name === n)) };
}

/** Weight after some weeks if every single session succeeds. */
export function ifAllGoesWell(kg: number, item: PlanItem, g: Progression, ex: Exercise, perWeek: number, weeks: number): number {
  // Sessions spent on climbing in reps or sets before the weight grows.
  const p = item.protocol, climb = g.kind === 'double' && p.repsMax ? Math.max(0, p.repsMax - (p.reps ?? p.repsMax)) : g.kind === 'sets' ? (topSets(g, p.sets) - p.sets) * g.sessions : 0;
  for (let n = Math.min(200, Math.floor((perWeek * weeks) / (climb + g.sessions) + 1e-6)); n > 0; n--) kg += addKg(kg, g, ex);
  return Math.round(kg * 100) / 100;
}

export interface Pace { /** Growth as a multiple of today's weight, weeks ahead. */ at: (weeks: number) => { mid: number; hi: number }; own: boolean }
/** The pace this user really gets on these sets; without results a typical one. */
export function paceOf(ws: Workout[], blocks: Block[], b: Block, r: Rule, hand: Hand, exercises: Exercise[], place: string, now: string): Pace {
  const all = allSeries(ws, exercises), key = `${variantKey(r.item)}|${r.ex.perLocation ? place : ''}`, s = all.find((x) => x.key === key);
  // This plan is taken as the running one, and this exercise as developed.
  const plan = phases(ws, blocks.map((x) => (x.id === b.id ? { ...x, status: 'active' as const } : x.status === 'active' ? { ...x, status: 'done' as const } : x)), exercises, now)
    .map((p) => (p.id === b.id ? { ...p, focus: () => 'progress' as const } : p));
  const f = s && forecast(s, hand, plan, now, null, ownSlope(all, s, plan)), start = f && at(f, now);
  if (!f || !start) return { own: false, at: (w) => { const g = (TYPICAL_GAIN * Math.log(1 + w)) / Math.log(9); return { mid: 1 + g, hi: 1 + g * 1.5 + TEST_ERROR }; } };
  return { own: f.basis === 'own', at: (w) => { const z = at(f, addDays(now, w * 7))!; return { mid: z.mid / start.mid, hi: z.hi / start.mid }; } };
}

export interface Judged { verdict: 'fits' | 'fast' | 'self'; text: string; /** When the weight will probably stop. */ week?: number; /** A rule that keeps to the real pace. */ better?: Progression }
/** Compares the rule with the real pace over 8 weeks. */
export function judge(kg: number, r: Rule, pace: Pace): Judged {
  const g = progressionOf(r.item, r.ex), plan = (x: Progression, w: number) => ifAllGoesWell(kg, r.item, x, r.ex, r.perWeek, w), top = (w: number) => kg * pace.at(w).hi;
  if (g.kind === 'feel') return { verdict: 'self', text: 'Dopasuje się sama: dokładasz tylko z zapasem' };
  if (plan(g, 8) <= top(8)) return { verdict: 'fits', text: 'Realna' };
  const week = Array.from({ length: 8 }, (_, i) => i + 1).find((w) => plan(g, w) > top(w)) ?? 8, step = stepOf(g, r.ex);
  // The smallest step first, then rarer; a rule for reps under it stays.
  const better = Array.from({ length: 12 }, (_, i): Progression => ({ ...g, pct: null, step, sessions: i + 1 })).find((x) => plan(x, 8) <= top(8));
  return { verdict: 'fast', week, text: `Za szybka: ciężar pewnie stanie po ok. ${plural(week, 'tygodniu', 'tygodniach', 'tygodniach')}`, ...(better ? { better } : {}) };
}
export const ruleText = (g: Progression, p?: { type: string; sets?: number; repsMax?: number | null }): string => {
  const kg = g.kind !== 'reps' && g.kind !== 'time', add = kg ? (g.pct ? `+${fmt(g.pct)}%` : `+${fmt(g.step)} kg`) : `+${fmt(g.step)} ${g.kind === 'time' ? 's' : 'powt.'}`;
  const after = g.sessions === 1 ? 'co udaną sesję' : `co ${g.sessions} udane sesje`.replace(/(\d+) udane sesje/, (_, n) => plural(Number(n), 'udaną sesję', 'udane sesje', 'udanych sesji'));
  return (g.kind === 'feel' ? `${add}, zależnie jak ciężko poszło` : g.kind === 'sets' ? `do ${topSets(g, p?.sets ?? 3)} serii, potem ${add}` : g.kind === 'double' ? `do ${p?.repsMax ?? '?'} powt., potem ${add}` : `${add} ${after}${p?.type === 'max' && kg && g.goal ? `, od ${g.goal} powt.` : ''}`) + (g.spare && g.kind !== 'feel' && kg ? ', jeśli nie ledwo' : '');
};
