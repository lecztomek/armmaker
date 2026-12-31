import { adds, keptBy, partOf, roleOf } from './analysis.ts';
import { allSeries, at, forecast, ownSlope, phases, TEST_ERROR, TYPICAL_GAIN, type Series } from './forecast.ts';
import { addDays, addKg, fmt, hasResult, moved, newestFirst, plural, presetsFor, progressionOf, stepOf, secsBy, lowSecs, topSecs, topSets, usualPct, variantKey } from './logic.ts';
import type { Block, Exercise, Hand, PlanItem, Preset, Progression, Workout } from './types.ts';

/** One rule of adding weight: the same sets of the same exercise count together, whatever the session. */
export interface Rule { /** The plan only keeps it up. */ kept: boolean; key: string; ids: string[]; item: PlanItem; ex: Exercise; days: number[]; perWeek: number }
export function rules(b: Block, exercises: Exercise[]): { list: Rule[]; still: string[] } {
  const map = new Map<string, Rule>(), still = new Set<string>(), kept = keptBy(b, exercises);
  b.days.forEach((d, i) => { if (!d.rest) for (const x of d.items) {
    const ex = exercises.find((e) => e.id === x.exerciseId);
    if (!ex) continue;
    const item = x, down = partOf(x, ex, kept) === 'maintain';
    if (!adds(roleOf(item)) || !progressionOf(item, ex).on) { still.add(ex.name); continue; }
    // Rules set differently on purpose stay apart.
    const g = progressionOf(item, ex), key = [variantKey(x), g.kind, g.pct ?? `${g.step} kg`, stepOf(g, ex), g.sessions, g.kind !== 'weight' || x.protocol.type === 'max' ? g.goal ?? '' : '', g.by ?? '', !!g.spare, down].join('|'), r = map.get(key) ?? { key, kept: down, ids: [], item, ex, days: [], perWeek: 0 };
    r.ids.push(x.id); if (!r.days.includes(i)) r.days.push(i);
    r.perWeek += 7 / b.days.length;
    map.set(key, r);
  } });
  const list = [...map.values()];
  return { list, still: [...still].filter((n) => !list.some((r) => r.ex.name === n)) };
}

/** Sessions spent on climbing in reps or sets before the weight grows. */
const climbOf = (item: PlanItem, g: Progression) => { const p = item.protocol; const top = g.top ?? p.repsMax; return g.kind === 'double' && top ? Math.max(0, top - (p.reps ?? top)) : g.kind === 'heavy' && g.top ? g.top - (g.goal ?? g.top) : g.kind === 'sets' ? (topSets(g, p.sets) - p.sets) * g.sessions : g.kind === 'hold' ? Math.ceil((topSecs(g, p.secs ?? 10) - lowSecs(g, p.secs ?? 10)) / secsBy(g)) * g.sessions : 0; };
/**
 * Weight after some weeks, session by session: a full session adds what the rule says. Up to what the strength surely
 * allows every session succeeds, and the higher above it, the more of them fail; at the upper bound all do.
 */
export function likely(kg: number, item: PlanItem, g: Progression, ex: Exercise, perWeek: number, weeks: number, pace: Pace): { kg: number; tries: number; done: number; /** Weeks until the first added weight. */ first: number | null } {
  const need = climbOf(item, g) + g.sessions, start = kg, tries = Math.min(200, Math.floor((perWeek * weeks) / need + 1e-6));
  let done = 0, first: number | null = null;
  for (let n = 1; n <= tries; n++) {
    const week = (n * need) / perWeek, line = pace.at(week), sure = start * line.mid, top = start * line.hi, add = addKg(kg, g, ex);
    const p = pace.why?.stands ? (kg + add <= sure ? 1 : 0) : Math.min(1, Math.max(0, (top - kg - add) / Math.max(1e-9, top - sure)));
    kg += add * p; done += p;
    if (first == null && done >= 0.99) first = Math.ceil(week);
  }
  return { kg, tries, done, first };
}
/** Weight after some weeks if every single session succeeds. */
export function ifAllGoesWell(kg: number, item: PlanItem, g: Progression, ex: Exercise, perWeek: number, weeks: number): number {
  const climb = climbOf(item, g);
  for (let n = Math.min(200, Math.floor((perWeek * weeks) / (climb + g.sessions) + 1e-6)); n > 0; n--) kg = moved(kg, addKg(kg, g, ex), stepOf(g, ex));
  return Math.round(kg * 100) / 100;
}

/** Where the exercise is known: with weights kept per place, a max or sets from another place still tell more than nothing. */
export function placeOf(ws: Workout[], ex: Exercise, last: string): string {
  if (!ex.perLocation) return last;
  const done = ws.filter((w) => w.status === 'done' && w.items.some((i) => i.exerciseId === ex.id && hasResult(i))).sort(newestFirst);
  return done.some((w) => w.location === last) ? last : done[0]?.location ?? last;
}

export interface Pace { /** Growth as a multiple of today's weight, weeks ahead. */ at: (weeks: number) => { mid: number; hi: number }; own: boolean; why?: PaceWhy }
/** The numbers behind a pace, for the user to check. */
export interface PaceWhy { max: number; /** What the max is guessed from when this exercise has none: the first weights or the working sets. */ guess: 'start' | 'sets' | null; /** What it allows today on these sets. */ allows: number; /** Growth over the first 8 weeks, before the room is counted in. */ grows: number; /** The user's own sets stand still, so the room does not count. */ stands: boolean; /** The room under the max decides, not the pace of the sets. */ byRoom: boolean }
/** Share of the max that all sets can reach with one repetition left; holds are counted in seconds, like in `mark`. */
export function reach(item: PlanItem, g: Progression): number {
  const p = item.protocol, reps = p.type === 'max' ? g.goal ?? 10 : g.top ?? p.repsMax ?? p.reps ?? 5;
  return p.type === 'iso' ? 1 / (1 + ((g.kind === 'hold' ? topSecs(g, p.secs ?? 10) : p.secs ?? 10) + 1) / 60) : 1 / (1 + (reps + 1) / 30);
}
/**
 * The pace this user really gets on these sets; without results the usual one. Sets that start well under
 * what the max allows have room, so they first catch up with it: `max` is what the max is worth today.
 */
export function paceOf(ws: Workout[], blocks: Block[], b: Block, r: Rule, hand: Hand, exercises: Exercise[], place: string, now: string, kg = 0, max: number | null = null): Pace {
  const all = allSeries(ws, exercises), at0 = r.ex.perLocation ? place : '', s = all.find((x) => x.key === `${variantKey(r.item)}|${at0}`);
  // This plan is taken as the running one, and this exercise as developed.
  const plan = phases(ws, blocks.map((x) => (x.id === b.id ? { ...x, status: 'active' as const } : x.status === 'active' ? { ...x, status: 'done' as const } : x)), exercises, now)
    .map((p) => (p.id === b.id ? { ...p, focus: () => 'progress' as const } : p));
  const grow = (x: Series | undefined): Pace | null => {
    const f = x && forecast(x, hand, plan, now, null, ownSlope(all, x, plan)), start = f && at(f, now);
    return f && start ? { own: f.basis === 'own', at: (w) => { const z = at(f, addDays(now, w * 7))!; return { mid: z.mid / start.mid, hi: z.hi / start.mid }; } } : null;
  };
  // Few sets keep the strength and add to it more slowly.
  const usual: Pace = { own: false, at: (w) => { const g = ((r.kept ? 0.5 : 1) * TYPICAL_GAIN * Math.log(1 + w)) / Math.log(9); return { mid: 1 + g, hi: 1 + g * 1.5 + TEST_ERROR }; } };
  // Tests are rare and only confirm the level, so gains between them say nothing about the pace of the sets.
  // A maintained lift that stood still was often just kept there, so that is no sign of its limit.
  const shown = grow(s), pace = !shown || (r.kept && shown.at(8).mid < usual.at(8).mid) ? usual : shown;
  // Without a max the first weight tells about it: it is picked as the usual share of the max for such sets.
  // One exercise has one max, so the best of its sets in the plan speaks for the others too.
  const worth = (x: PlanItem, v?: number | null) => (v && x.protocol.type !== 'test' ? (v * 100) / usualPct(x.protocol) : 0);
  const known = max != null;
  max ??= Math.max(worth(r.item, s ? null : kg), ...b.days.flatMap((d) => (d.rest ? [] : d.items)).filter((x) => x.exerciseId === r.ex.id).map((x) => worth(x, x.start?.kg?.[hand]))) || null;
  if (!kg) return pace;
  const share = reach(r.item, progressionOf(r.item, r.ex)), guess = known ? null : max ? 'start' as const : 'sets' as const;
  max ??= kg / share;
  const allows = max * share, room = allows / kg, grows = pace.at(8).mid - 1, /* Own results that stand still say more than the max does, unless they stand far below it: then it is the rule that was slow. */ stands = pace.own && grows < 0.02 && room < 1.15, why = { max, guess, allows, grows, stands, byRoom: !stands && guess !== 'sets' && room * usual.at(8).mid > 1 + grows };
  if (stands || guess === 'sets') return { ...pace, why };
  return { own: pace.own, why, at: (w) => { const p = pace.at(w), m = usual.at(w); return { mid: Math.max(p.mid, room * m.mid), hi: Math.max(p.hi, room * m.hi) }; } };
}

export interface Judged { verdict: 'fits' | 'fast' | 'self'; text: string; /** When the weight will probably stop. */ week?: number; /** A rule that keeps to the real pace. */ better?: Preset }
/** Compares the rule with the real pace over 8 weeks. */
export function judge(kg: number, r: Rule, pace: Pace): Judged {
  const g = progressionOf(r.item, r.ex), plan = (x: Progression, w: number) => ifAllGoesWell(kg, r.item, x, r.ex, r.perWeek, w), top = (w: number) => kg * pace.at(w).hi;
  if (g.kind === 'feel') return { verdict: 'self', text: 'Dopasuje się sama: dokładasz tylko z zapasem' };
  if (plan(g, 8) <= top(8)) return { verdict: 'fits', text: 'Realna' };
  const week = Array.from({ length: 8 }, (_, i) => i + 1).find((w) => plan(g, w) > top(w)) ?? 8;
  // The fastest ready one that holds.
  const better = presetsFor(r.item, r.ex).filter((p) => p.rule.kind !== 'feel' && p.rule.kind !== 'reps' && p.rule.kind !== 'time' && (p.rule.kind !== 'double' || r.item.protocol.repsMax) && plan(p.rule, 8) <= top(8)).sort((x, y) => plan(y.rule, 8) - plan(x.rule, 8))[0];
  return { verdict: 'fast', week, text: `Za szybka: ciężar pewnie stanie po ok. ${plural(week, 'tygodniu', 'tygodniach', 'tygodniach')}`, ...(better && !g.path ? { better } : {}) };
}
export const ruleText = (g: Progression, p?: { type: string; sets?: number; repsMax?: number | null; secs?: number | null }): string => {
  const kg = g.kind !== 'reps' && g.kind !== 'time', add = kg ? (g.pct ? `+${fmt(g.pct)}%` : `+${fmt(g.step)} kg`) : `+${fmt(g.step)} ${g.kind === 'time' ? 's' : 'powt.'}`;
  const after = g.sessions === 1 ? 'co udaną sesję' : `co ${g.sessions} udane sesje`.replace(/(\d+) udane sesje/, (_, n) => plural(Number(n), 'udaną sesję', 'udane sesje', 'udanych sesji'));
  return (g.kind === 'feel' ? `${add}, zależnie jak ciężko poszło` : g.kind === 'sets' ? `do ${topSets(g, p?.sets ?? 3)} serii, potem ${add}` : g.kind === 'heavy' ? g.goal ? `ciężej, od ${g.goal} do ${g.top} powt., potem ${add}` : `ciężej, o ${plural(g.by ?? 2, 'powtórzenie', 'powtórzenia', 'powtórzeń')} mniej, i z powrotem w górę` : g.kind === 'hold' ? `od ${lowSecs(g, p?.secs ?? 10)} do ${topSecs(g, p?.secs ?? 10)} s, potem ${add}` : g.kind === 'double' ? `do ${g.top ?? p?.repsMax ?? '?'} powt., potem ${add}` : `${add} ${after}${p?.type === 'max' && kg && g.goal ? `, od ${g.goal} powt.` : ''}`) + (g.spare && g.kind !== 'feel' && kg ? ', jeśli nie ledwo' : '');
};
