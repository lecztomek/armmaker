import { current, fewer, goalOf, methodFor, presets } from './methods.ts';
import { backOf, pathOf, roleOf, stepsOf, toLimit, type Mark, type Walk, walk } from './path.ts';
import { supersetOf } from './superset.ts';
import { allSeries } from './forecast.ts';
import { estimateMax, lifts } from './insight.ts';
import type { Effort, Block, Day, Exercise, Hand, PerHand, PlanItem, Preset, Progression, ProgressionKind, Protocol, ProtocolType, SetLog, WarmupStep, Workout, WorkoutItem } from './types.ts';

export const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

export function toISO(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
export const today = () => toISO(new Date());
export const daysBetween = (a: string, b: string) => Math.round((Date.parse(b) - Date.parse(a)) / 86400000);

export const fmt = (n: number | null | undefined) => (n == null ? '–' : String(Math.round(n * 1000) / 1000).replace('.', ','));
export function parseNum(s: string): number | null {
  const t = s.trim().replace(',', '.');
  return /^\d+(\.\d*)?$|^\.\d+$/.test(t) ? Number(t) : null;
}
export const fmtDate = (iso: string) => iso.split('-').reverse().join('.');
export function plural(n: number, one: string, few: string, many: string) {
  const d = n % 10, h = n % 100;
  return `${n} ${n === 1 ? one : d >= 2 && d <= 4 && (h < 12 || h > 14) ? few : many}`;
}

export function protocolLabel(p: Protocol): string {
  switch (p.type) {
    case 'reps': return `${p.sets}×${p.reps ?? '?'}${p.repsMax ? `–${p.repsMax}` : ''}`;
    case 'max': return `${p.sets}×MAX`;
    case 'iso': return `${p.sets}×Iso${p.secs ?? '?'}`;
    case 'over': return `${p.sets}×Ch${p.secs ?? '?'}`;
    case 'free': return plural(p.sets, 'seria', 'serie', 'serii');
    case 'test': return 'test maksa';
  }
}
type Kind = Pick<Exercise, 'id' | 'weighted' | 'types'>;
/** Starter exercises done without weight, for people who added them before this setting existed. */
const NO_WEIGHT: Record<string, ProtocolType[]> = { wojnar: ['over', 'iso'], facepull: ['free', 'reps', 'max'] };
const ALL_TYPES: ProtocolType[] = ['reps', 'max', 'iso', 'over', 'free'];
export const isWeighted = (ex?: Kind): boolean => ex?.weighted ?? !(ex && NO_WEIGHT[ex.id]);
/** Not every exercise suits a max test: marked by the user, else one already tested or named so. */
export const isTestable = (ex: Exercise, ws: Workout[]): boolean =>
  ex.testable ?? (isWeighted(ex) && (/\bmaks/i.test(ex.name) || ws.some((w) => w.kind === 'test' && w.items.some((i) => i.exerciseId === ex.id && i.protocol.type === 'test'))));
export const typesOf = (ex?: Kind): ProtocolType[] => (ex?.types?.length ? ex.types : (ex && ex.weighted == null && NO_WEIGHT[ex.id]) || ALL_TYPES);
/** What a newly added exercise starts with. */
export function firstProtocol(ex?: Kind): Protocol {
  const type = typesOf(ex)[0];
  return { type, sets: 3, reps: type === 'reps' ? 5 : null, repsMax: null, secs: type === 'iso' || type === 'over' ? 10 : null };
}
export const hasWeight = (p: Protocol, ex?: Kind) => p.type !== 'over' && p.type !== 'free' && (p.type === 'test' || isWeighted(ex));
export const isTimed = (p: Protocol) => p.type === 'iso' || p.type === 'over';
export const handsOf = (twoHanded: boolean): Hand[] => (twoHanded ? ['B'] : ['P', 'L']);

/** Results are comparable when the exercise and the protocol target are the same. */
/** Sets as the plan has them, also when a step of the path does fewer repetitions for a while. */
export const asPlanned = (i: PlanItem): Protocol => { const own = (i as Partial<WorkoutItem>).baseReps; return own ? { ...i.protocol, ...own } : i.protocol; };
export const variantKey = (i: PlanItem) => { const p = asPlanned(i); return [i.exerciseId, p.type, p.reps ?? '', p.repsMax ?? '', p.secs ?? ''].join('|'); };

/**
 * The next day to train. Planned rest days pass by themselves: each calendar day without
 * training since the last workout uses up one of them. Extra days off never move the cycle.
 */
export function nextDay(days: Day[], pos: number, lastDate: string | null, now: string): number {
  if (!days.length) return 0;
  let i = ((pos % days.length) + days.length) % days.length;
  let free = lastDate ? daysBetween(lastDate, now) - 1 : 0;
  while (days[i].rest && free > 0) {
    i = (i + 1) % days.length;
    free--;
  }
  return i;
}
export function nextTrainingDay(days: Day[], from: number): number {
  for (let n = 0; n < days.length; n++) {
    const i = (from + n) % days.length;
    if (!days[i].rest) return i;
  }
  return -1;
}

export const newestFirst = (a: Workout, b: Workout) => b.date.localeCompare(a.date) || b.startedAt - a.startedAt;
/** How long a plan has been running, e.g. „3. tydzień · 9 treningów”. */
/** Planned length of a plan in weeks. */
export const weeksOf = (b: Block) => b.weeks ?? 8;
export function runText(ws: Workout[], b: Block, now: string): string {
  const list = blockWorkouts(ws, b), from = list.at(-1)?.date ?? b.startedAt, to = b.status === 'done' ? b.finishedAt ?? list[0]?.date ?? now : now;
  const weeks = from ? Math.floor(Math.max(0, daysBetween(from, to)) / 7) + 1 : 0;
  return [weeks && (b.status === 'done' ? `${weeks} tyg.` : `${weeks}. tydzień z ${weeksOf(b)}`), plural(list.length, 'trening', 'treningi', 'treningów')].filter(Boolean).join(' · ');
}
export const blockWorkouts = (ws: Workout[], b: Block, kind: Workout['kind'] = 'training') =>
  ws.filter((w) => w.blockId === b.id && w.kind === kind && w.status === 'done').sort(newestFirst);

export function addDays(iso: string, n: number): string {
  const d = new Date(`${iso}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}
/** Last day of rest after a sparring, or null when it is over or training has already resumed. */
export function recoveryUntil(ws: Workout[], now: string): string | null {
  const done = ws.filter((w) => w.status === 'done' && w.date <= now);
  const sparring = done.filter((w) => w.kind === 'sparring').sort(newestFirst)[0];
  if (!sparring || !sparring.recoveryDays || done.some((w) => w.kind !== 'sparring' && w.date > sparring.date)) return null;
  const until = addDays(sparring.date, sparring.recoveryDays);
  return now <= until ? until : null;
}
/** The plan of an exercise as it was last done, or as the block has it. */
export function usualPlan(ws: Workout[], block: Block | undefined, exerciseId: string): PlanItem | undefined {
  const is = (i: PlanItem) => i.exerciseId === exerciseId && i.protocol.type !== 'test';
  const used = [...ws].sort(newestFirst).flatMap((w) => w.items).find(is);
  const p = used ?? block?.days.flatMap((d) => d.items).find(is);
  return p && { id: p.id, exerciseId, protocol: { ...asPlanned(p), ...(used?.baseSets ? { sets: used.baseSets } : {}) }, restSec: p.restSec, optional: false, note: p.note, progression: p.progression, warmup: p.warmup, role: p.role };
}

export interface Previous { workout: Workout; item: WorkoutItem }
export const hasResult = (i: WorkoutItem) => !i.skipped && i.sets.some((s) => s.done);

/** Last comparable result, and the last one from elsewhere (other place or protocol) for reference only. */
export function findPrevious(ws: Workout[], cur: Workout, item: WorkoutItem, perLocation: boolean): { same?: Previous; other?: Previous } {
  const out: { same?: Previous; other?: Previous } = {};
  const key = variantKey(item);
  const older = ws.filter((w) => w.id !== cur.id && w.status === 'done' && newestFirst(cur, w) < 0).sort(newestFirst);
  for (const w of older) {
    for (const it of w.items) {
      if (it.exerciseId !== item.exerciseId || !hasResult(it)) continue;
      if (variantKey(it) === key && (!perLocation || w.location === cur.location)) return { ...out, same: { workout: w, item: it } };
      if (it.protocol.type !== 'test') out.other ??= { workout: w, item: it };
    }
  }
  return out;
}

export function lastWeights(item: WorkoutItem): PerHand {
  return [...item.sets].reverse().find((s) => s.done)?.w ?? item.w;
}

export function newSet(p: Protocol, twoHanded: boolean): SetLog {
  const target = p.type === 'reps' ? p.reps ?? null : isTimed(p) ? p.secs ?? null : null;
  return { done: false, w: {}, r: Object.fromEntries(handsOf(twoHanded).map((h) => [h, target])) };
}
export function makeItem(plan: PlanItem, ex: Exercise): WorkoutItem {
  return {
    ...plan, id: uid(), protocol: { ...plan.protocol }, name: ex.name, twoHanded: ex.twoHanded, skipped: false, log: '', w: {},
    sets: Array.from({ length: Math.max(1, plan.protocol.sets) }, () => newSet(plan.protocol, ex.twoHanded)),
  };
}
/** Weights from the last comparable session; items already started are left alone. */
/** `kg` is what the max is worth on that day, `tested` the last test on `date`. */
export interface MaxRef { date: string; kg: PerHand; tested: PerHand; est: boolean }
/** The last tested max of this very exercise, moved by what its own working sets gained or lost since (the same number as on the card of the max). Another handle or pulley means other kilograms, so nothing carries over from other exercises or, where it matters, places. */
export function maxFor(ws: Workout[], ex: Exercise | undefined, exercises: Exercise[], location: string, date: string): MaxRef | null {
  const g = ex && maxHistory(ws.filter((w) => w.date <= date), exercises).find((x) => x.exerciseId === ex.id && (!ex.perLocation || x.location === location));
  if (!ex || !g) return null;
  const { date: on, kg: tested } = g.entries[0], own = ws.filter((w) => w.date <= date).flatMap((w) => { const items = w.items.filter((i) => i.exerciseId === ex.id); return items.length ? [{ ...w, items }] : []; });
  const line = allSeries(own, exercises).find((x) => x.kind === 'max' && x.key.endsWith(`|${ex.perLocation ? location : ''}`)), work = lifts(own, exercises);
  let est = false;
  const kg = Object.fromEntries(Object.entries(tested).map(([h, v]) => { const e = line && v ? estimateMax(line, h as Hand, work, date) : null; if (e?.same) est = true; return [h, e?.same ? Math.round(e.y * 10) / 10 : v]; })) as PerHand;
  return { date: on, kg, tested, est };
}
/** For forecasts only: without a max here, the newest one from another place still tells about the strength. */
export function maxAnywhere(ws: Workout[], ex: Exercise, exercises: Exercise[], location: string, date: string): (MaxRef & { place: string }) | null {
  const here = maxFor(ws, ex, exercises, location, date);
  if (here || !ex.perLocation) return here && { ...here, place: location };
  const place = maxHistory(ws.filter((w) => w.date <= date), exercises).find((x) => x.exerciseId === ex.id)?.location, there = place != null ? maxFor(ws, ex, exercises, place, date) : null;
  return there && { ...there, place: place! };
}
const RESERVE: Partial<Record<Effort, number>> = { easy: 3, ok: 1.5 };
/**
 * What the weight of a training is compared with: the max tested here, else in another place, else one worked out from the sets of the last 8 weeks
 * on the same equipment. Long sets and holds say too little about a max, so they are left out.
 */
export function trainMax(ws: Workout[], cur: Workout, ex: Exercise | undefined, exercises: Exercise[]): (MaxRef & { from: 'test' | 'sets' | 'away'; place: string }) | null {
  const max = ex && maxAnywhere(ws, ex, exercises, cur.location, cur.date);
  if (!ex || max) return max ? { ...max, from: max.place === cur.location ? 'test' : 'away', place: ex.perLocation ? max.place : '' } : null;
  const kg: PerHand = {};
  let date = '';
  for (const w of ws) {
    if (w.id === cur.id || w.status !== 'done' || newestFirst(cur, w) >= 0 || daysBetween(w.date, cur.date) > 56 || (ex.perLocation && w.location !== cur.location)) continue;
    for (const i of w.items) if (i.exerciseId === ex.id && !i.skipped && (i.protocol.type === 'reps' || i.protocol.type === 'max')) for (const h of handsOf(i.twoHanded)) for (const s of i.sets) {
      const reps = s.r[h] ?? 0, v = s.done && s.w[h] && reps > 0 && reps <= 12 ? (reps === 1 && !RESERVE[effortOf(i, h)!] ? s.w[h]! : s.w[h]! * (1 + (reps + (RESERVE[effortOf(i, h)!] ?? 0)) / 30)) : 0;
      if (v > (kg[h] ?? 0)) { kg[h] = Math.round(v * 10) / 10; if (w.date > date) date = w.date; }
    }
  }
  return date ? { date, kg, tested: kg, est: true, from: 'sets', place: cur.location } : null;
}
export const pctOf = (kg: number | null | undefined, max: number | null | undefined): number | null => (kg && max ? Math.round((kg / max) * 100) : null);
/** Starting weights set in the plan, in steps the equipment allows. */
export function startKg(item: PlanItem, ex: Exercise | undefined, max: MaxRef | null): PerHand | null {
  const { start } = item, step = stepOf(progressionOf(item, ex), ex);
  if (!start || !hasWeight(item.protocol, ex)) return null;
  const kg = Object.fromEntries(handsOf(!!ex?.twoHanded).flatMap((h) => {
    const v = start.pct ? max?.kg[h] && Math.round(((max.kg[h]! * start.pct) / 100 / step)) * step : start.kg?.[h];
    return v ? [[h, Math.round(v * 1000) / 1000]] : [];
  })) as PerHand;
  return Object.keys(kg).length ? kg : null;
}
/** Starting weights, but only until these sets were done for the first time in this plan (and place). */
export function planStart(all: Workout[], w: Workout, item: WorkoutItem, exercises: Exercise[]): PerHand | null {
  const ex = exercises.find((e) => e.id === item.exerciseId);
  if (!item.start || !ex) return null;
  const begun = all.some((x) => x.id !== w.id && x.status === 'done' && x.blockId === w.blockId && newestFirst(w, x) < 0 && (!ex.perLocation || x.location === w.location) && x.items.some((i) => variantKey(i) === variantKey(item) && hasResult(i)));
  return begun ? null : startKg(item, ex, maxFor(all, ex, exercises, w.location, w.date));
}
export interface FirstWeight { kg: PerHand; pct: number; /** What it is counted from, in words; empty for kilograms set in the plan. */ from: string }
/**
 * What to lift when these sets were never done here: the plan's share of the max (or the usual one for such sets).
 * The max is a tested one of this exercise, else estimated from its other sets; never from another exercise or pulley.
 */
export function firstWeight(all: Workout[], w: Workout, item: WorkoutItem, exercises: Exercise[]): FirstWeight | null {
  const ex = exercises.find((e) => e.id === item.exerciseId);
  if (!ex || item.protocol.type === 'test' || !hasWeight(item.protocol, ex)) return null;
  const set = planStart(all, w, item, exercises), pct = item.start?.pct ?? usualPct(item.protocol);
  if (set) return { kg: set, pct, from: item.start?.pct ? 'maksa' : '' };
  if (findPrevious(all, w, item, ex.perLocation).same) return null;
  const count = (kg: PerHand, from: string): FirstWeight | null => {
    const v = startKg({ ...item, start: { pct } }, ex, { date: w.date, kg, tested: kg, est: true });
    return v && { kg: v, pct, from };
  };
  const max = maxFor(all, ex, exercises, w.location, w.date);
  if (max) return count(max.kg, max.est ? 'maksa szacowanego na dziś' : 'maksa');
  // Other sets of this exercise. A hold of about 10 s is taken as 75% of the max.
  const others = all.filter((x) => x.id !== w.id && x.status === 'done' && newestFirst(w, x) < 0 && (!ex.perLocation || x.location === w.location)).sort(newestFirst)
    .flatMap((x) => x.items.filter((i) => i.exerciseId === ex.id && ['reps', 'max', 'iso'].includes(i.protocol.type) && hasResult(i)));
  for (const i of others) {
    const kg = Object.fromEntries(handsOf(ex.twoHanded).flatMap((h) => {
      // Epley; beyond 12 repetitions it promises too much.
      const v = i.sets.flatMap((s) => (s.done && s.w[h] && s.r[h] ? [i.protocol.type === 'iso' ? s.w[h]! / 0.75 : s.w[h]! * (1 + Math.min(12, s.r[h]!) / 30)] : []));
      return v.length ? [[h, Math.max(...v)]] : [];
    })) as PerHand, v = count(kg, `maksa szacowanego z serii ${protocolLabel(i.protocol)}`);
    if (v) return v;
  }
  return null;
}
/** Weight for the next training of this plan item: the first one, or the last one with the progression. */
export function nextKg(all: Workout[], block: Block, item: PlanItem, exercises: Exercise[], location: string, date: string): PerHand | null {
  const ex = exercises.find((e) => e.id === item.exerciseId);
  if (!ex || !hasWeight(item.protocol, ex)) return null;
  const it = makeItem(item, ex), w: Workout = { ...nextWorkout(block.id, location, date), items: [it] };
  const first = firstWeight(all, w, it, exercises);
  if (first) return first.kg;
  const { same } = findPrevious(all, w, it, ex.perLocation);
  if (!same) return null;
  const kg = { ...lastWeights(same.item) };
  for (const x of suggest(all, w, it, ex)) if (x.unit === 'kg') kg[x.hand] = x.to;
  return kg;
}
/** Repetitions next time, when a step of the path takes some off for more weight; null: as in the plan. */
export function nextReps(all: Workout[], block: Block, item: PlanItem, ex: Exercise | undefined, location: string, date: string): number | null {
  const on = onPath(all, nextWorkout(block.id, location, date), item, ex), g = progressionOf(on.item, on.ex);
  return g.on && g.kind === 'heavy' ? g.goal ?? null : null;
}
export const startLabel = (item: PlanItem, ex?: Exercise): string => {
  const { start } = item, kg = handsOf(!!ex?.twoHanded).filter((h) => start?.kg?.[h]).map((h) => `${h === 'B' ? '' : `${h} `}${fmt(start!.kg![h])}`);
  return !start || !hasWeight(item.protocol, ex) ? '' : start.pct ? `start ${fmt(start.pct)}% maksa` : kg.length ? `start ${kg.join(' · ')} kg` : '';
};
/** A sensible share of the max to begin with, by the kind of sets. */
export const usualPct = (p: Protocol): number => methodFor(p)?.pct ?? (p.type === 'iso' ? 75 : p.type === 'max' ? 70 : (p.repsMax ?? p.reps ?? 5) <= 5 ? 80 : (p.repsMax ?? p.reps ?? 5) <= 8 ? 70 : 65);

export function prefill(w: Workout, all: Workout[], exercises: Exercise[]): Workout {
  return {
    ...w,
    items: w.items.map((was) => {
      if (was.protocol.type === 'test' || was.sets.some((s) => s.done)) return was;
      const ex = exercises.find((e) => e.id === was.exerciseId), base = was.baseSets ?? was.protocol.sets, plain: WorkoutItem = was.baseReps ? (({ baseReps: _, ...x }) => ({ ...x, protocol: asPlanned(was) }))(was) : was, way = onPath(all, w, was, ex), grown = progressionOf(way.item, way.ex), n = grown.on && grown.kind === 'sets' ? suggest(all, w, was, ex)[0]?.sets ?? base : null;
      const it: WorkoutItem = grown.on && grown.kind === 'heavy' && suggest(all, w, was, ex).length ? { ...plain, baseReps: { reps: plain.protocol.reps, repsMax: plain.protocol.repsMax }, protocol: { ...plain.protocol, reps: grown.goal!, repsMax: grown.top! } } : n == null ? plain : { ...plain, baseSets: base, protocol: { ...plain.protocol, sets: n }, sets: Array.from({ length: n }, () => newSet(was.protocol, was.twoHanded)) };
      const perLoc = ex?.perLocation ?? false;
      // Reps and seconds that grow from session to session start from what was reached last time.
      // What the progression says is written in at once; the training only tells what is different from the last time.
      const tips = suggest(all, w, it, ex), reached = Object.fromEntries(tips.filter((x) => (x.unit !== 'kg' || x.secs || x.reps) && !x.total).map((x) => [x.hand, x.reps ?? x.secs?.to ?? x.to]));
      const fresh = newSet(it.protocol, it.twoHanded), sets = it.sets.map((x) => ({ ...x, r: { ...fresh.r, ...reached } }));
      const { same } = hasWeight(it.protocol, ex) ? findPrevious(all, w, it, perLoc) : {};
      const first = firstWeight(all, w, it, exercises);
      return { ...it, sets, w: { ...(same && lastWeights(same.item)), ...(same && Object.fromEntries(tips.filter((x) => x.unit === 'kg').map((x) => [x.hand, x.to]))), ...first?.kg } };
    }),
  };
}

/** Warm-up as it was done, e.g. „15/21/25,5 kg”; older ones could differ between hands: „P 15/21 · L 14/19,5 kg”. */
export function warmText(item: WorkoutItem): string {
  const list = [...(item.warm ?? [])].sort((a, b) => a.n - b.n);
  const hands = handsOf(item.twoHanded).filter((h) => list.some((x) => x.w[h])), line = (h: Hand) => list.filter((x) => x.w[h]).map((x) => fmt(x.w[h])).join('/'), one = hands.every((h) => line(h) === line(hands[0]));
  return !hands.length ? '' : `${one ? line(hands[0]) : hands.map((h) => `${h} ${line(h)}`).join(' · ')} kg`;
}
/** What one hand did: „36 kg × 5/5/4”. Empty when nothing was done or there is nothing to tell about a hand. */
export function handSummary(item: WorkoutItem, h: Hand): string {
  const done = item.sets.filter((s) => s.done);
  if (item.skipped || !done.length || item.protocol.type === 'free') return '';
  if (item.protocol.type === 'test') return done.filter((s) => s.w[h] != null && s.r[h] != null).map((s) => `${fmt(s.w[h])}${s.r[h] ? '✓' : '✗'}`).join(' ') || '–';
  // Group consecutive sets done with the same weight.
  const groups: { w: number | null; r: string[] }[] = [];
  for (const s of done) {
    const w = s.w[h] ?? null;
    if (!groups.length || groups[groups.length - 1].w !== w) groups.push({ w, r: [] });
    groups[groups.length - 1].r.push(isTimed(item.protocol) && s.r[h] === 0 ? '✗' : fmt(s.r[h]));
  }
  return groups.map((g) => (g.w == null ? '' : `${fmt(g.w)} kg × `) + g.r.join('/') + (isTimed(item.protocol) ? ' s' : '')).join(', ');
}
export function summary(item: WorkoutItem): string {
  const done = item.sets.filter((s) => s.done);
  if (item.skipped || !done.length) return 'pominięte';
  if (item.protocol.type === 'free') return plural(done.length, 'seria', 'serie', 'serii');
  return handsOf(item.twoHanded).map((h) => `${h === 'B' ? '' : `${h} `}${handSummary(item, h)}`).join(' · ');
}

export interface MaxEntry { workout: Workout; item: WorkoutItem; date: string; kg: PerHand }
export interface MaxGroup { exerciseId: string; name: string; location: string; best: PerHand; entries: MaxEntry[] }
/** Every lifted max, newest first, grouped by exercise (and place where the pulley matters). */
export function maxHistory(ws: Workout[], exercises: Exercise[]): MaxGroup[] {
  const map = new Map<string, MaxGroup>();
  for (const workout of ws.filter((w) => w.status === 'done').sort(newestFirst)) for (const item of workout.items) {
    if (item.protocol.type !== 'test' || item.skipped) continue;
    const kg: PerHand = Object.fromEntries(handsOf(item.twoHanded).flatMap((h) => { const v = topValue(item, h); return v ? [[h, v]] : []; }));
    if (!Object.keys(kg).length) continue;
    const ex = exercises.find((e) => e.id === item.exerciseId), location = ex?.perLocation ? workout.location : '', key = `${item.exerciseId}|${location}`;
    const g = map.get(key) ?? { exerciseId: item.exerciseId, name: ex?.name ?? item.name, location, best: {}, entries: [] };
    for (const h of Object.keys(kg) as Hand[]) g.best[h] = Math.max(g.best[h] ?? 0, kg[h]!);
    g.entries.push({ workout, item, date: workout.date, kg });
    map.set(key, g);
  }
  return [...map.values()];
}
/** A max typed in by hand, stored like any other test. */
export function maxWorkout(ex: Exercise, date: string, location: string, kg: PerHand, block?: Block): Workout {
  const item = makeItem({ id: '', exerciseId: ex.id, protocol: { type: 'test', sets: 1 }, restSec: 0, optional: false, note: '' }, ex);
  const lifted = Object.fromEntries(Object.entries(kg).filter(([, n]) => n)) as PerHand;
  item.sets = [{ done: true, w: lifted, r: Object.fromEntries(Object.keys(lifted).map((h) => [h, 1])) }];
  const now = Date.now();
  return { id: uid(), kind: 'test', blockId: block?.id ?? null, blockName: block?.name ?? '', dayIndex: null, title: 'Test maksów', date, location, startedAt: now, finishedAt: now, status: 'done', items: [item] };
}

export interface Best { kg: number; date: string; location: string }
export interface RecordRow { exerciseId: string; name: string; location: string; best: Partial<Record<Hand, Best>>; tests: number }
/** Best successful test attempt per exercise and hand; per location when weights are not comparable. */
export function records(ws: Workout[], exercises: Exercise[]): RecordRow[] {
  const rows = new Map<string, RecordRow>();
  for (const w of ws) {
    if (w.status !== 'done') continue;
    for (const it of w.items) {
      if (it.protocol.type !== 'test' || !hasResult(it)) continue;
      const ex = exercises.find((e) => e.id === it.exerciseId);
      const location = ex?.perLocation ? w.location : '';
      const key = `${it.exerciseId}|${location}`;
      const row = rows.get(key) ?? { exerciseId: it.exerciseId, name: ex?.name ?? it.name, location, best: {}, tests: 0 };
      row.tests++;
      for (const s of it.sets) for (const h of handsOf(it.twoHanded)) {
        const kg = s.w[h];
        if (!s.done || s.r[h] !== 1 || kg == null) continue;
        const b = row.best[h];
        if (!b || kg > b.kg || (kg === b.kg && w.date < b.date)) row.best[h] = { kg, date: w.date, location: w.location };
      }
      rows.set(key, row);
    }
  }
  return [...rows.values()].sort((a, b) => a.name.localeCompare(b.name, 'pl') || a.location.localeCompare(b.location, 'pl'));
}

export const DEFAULT_WARMUP: WarmupStep[] = [{ pct: 50, reps: 8 }, { pct: 70, reps: 3 }, { pct: 85, reps: 2 }];
export const warmupOf = (item: PlanItem, ex?: Exercise): WarmupStep[] =>
  (hasWeight(item.protocol, ex) && item.protocol.type !== 'test' ? item.warmup ?? DEFAULT_WARMUP : []);
/** The warm-up is the same for both hands, counted from the weaker one. */
export function warmupW(w: PerHand, twoHanded: boolean, pct: number, step: number): PerHand {
  const hands = handsOf(twoHanded), kg = hands.flatMap((h) => w[h] || []), one = kg.length ? warmupKg(Math.min(...kg), pct, step) : 0;
  return one ? Object.fromEntries(hands.map((h) => [h, one])) : {};
}
/** Warm-up weight rounded to the exercise's step. */
export function warmupKg(kg: number, pct: number, step: number): number {
  const s = step > 0 ? step : 0.5;
  return Math.round(Math.round((kg * pct) / 100 / s) * s * 1000) / 1000;
}

/** Most recent training (not test) before `cur` that matches; used as context while testing maxes. */
export function lastTrained(ws: Workout[], cur: Workout, match: (i: WorkoutItem) => boolean): Previous | undefined {
  const older = ws.filter((w) => w.id !== cur.id && w.kind !== 'test' && w.status === 'done' && newestFirst(cur, w) <= 0).sort(newestFirst);
  for (const w of older) {
    const item = w.items.find((i) => hasResult(i) && match(i));
    if (item) return { workout: w, item };
  }
}

/** The newest note written about an exercise before this training, with its date. */
export function lastNote(ws: Workout[], cur: Workout, exerciseId: string): { date: string; text: string } | undefined {
  for (const w of ws.filter((x) => x.id !== cur.id && x.status === 'done' && newestFirst(cur, x) <= 0).sort(newestFirst)) {
    const text = w.items.find((i) => i.exerciseId === exerciseId && i.log?.trim())?.log.trim();
    if (text) return { date: w.date, text };
  }
}

export interface Change { key: string; name: string; detail: string; sessions: number; hands: { hand: Hand; from: number; to: number; unit: string }[] }

export function topValue(item: WorkoutItem, h: Hand): number | null {
  const v = item.sets.filter((s) => s.done && (item.protocol.type !== 'test' || s.r[h] === 1))
    .map((s) => s.w[h]).filter((n): n is number => n != null);
  return v.length ? Math.max(...v) : null;
}
const topReps = (item: WorkoutItem, h: Hand) => {
  const v = item.sets.filter((s) => s.done).map((s) => s.r[h]).filter((n): n is number => n != null);
  return v.length ? Math.max(...v) : null;
};

export function changes(ws: Workout[], exercises: Exercise[], wanted: (i: WorkoutItem) => boolean): Change[] {
  const groups = new Map<string, { item: WorkoutItem; location: string }[]>();
  for (const w of [...ws].sort(newestFirst).reverse()) for (const item of w.items) {
    if (!hasResult(item) || !wanted(item)) continue;
    const location = exercises.find((e) => e.id === item.exerciseId)?.perLocation ? w.location : '';
    const key = `${variantKey(item)}|${location}`;
    groups.set(key, [...(groups.get(key) ?? []), { item, location }]);
  }
  return [...groups].map(([key, list]) => {
    const { item, location } = list[0];
    const hands = handsOf(item.twoHanded).flatMap((hand) => {
      const kg = list.map((x) => topValue(x.item, hand)).filter((n) => n != null);
      if (kg.length) return [{ hand, from: kg[0], to: kg[kg.length - 1], unit: 'kg' }];
      const reps = item.protocol.type === 'max' ? list.map((x) => topReps(x.item, hand)).filter((n) => n != null) : [];
      return reps.length ? [{ hand, from: reps[0], to: reps[reps.length - 1], unit: 'powt.' }] : [];
    });
    const detail = [item.protocol.type === 'test' ? '' : protocolLabel(item.protocol), location].filter(Boolean).join(' · ');
    return { key, name: exercises.find((e) => e.id === item.exerciseId)?.name ?? item.name, detail, sessions: list.length, hands };
  }).filter((c) => c.hands.length);
}

/** How a block went: tested maxes (last test before the block against the latest one in it) and working weights. */
export function blockReport(ws: Workout[], b: Block, exercises: Exercise[]): { tests: Change[]; training: Change[] } {
  const training = [...blockWorkouts(ws, b), ...blockWorkouts(ws, b, 'free')].sort(newestFirst);
  const start = training.at(-1)?.date ?? b.startedAt ?? null;
  const linked = ws.filter((w) => w.kind === 'test' && w.status === 'done' && w.blockId === b.id);
  const keys = new Set(linked.flatMap((w) => w.items.map((i) => i.exerciseId)));
  // Baseline: for each exercise tested in this block, the last earlier test at the same place.
  const base: Workout[] = [];
  if (start) {
    const seen = new Set<string>();
    for (const w of ws.filter((x) => x.kind === 'test' && x.status === 'done' && x.blockId !== b.id && x.date <= start).sort(newestFirst)) {
      const items = w.items.filter((i) => {
        const k = `${i.exerciseId}|${exercises.find((e) => e.id === i.exerciseId)?.perLocation ? w.location : ''}`;
        return keys.has(i.exerciseId) && hasResult(i) && !seen.has(k) && !!seen.add(k);
      });
      if (items.length) base.push({ ...w, items });
    }
  }
  return {
    tests: changes([...base, ...linked], exercises, (i) => i.protocol.type === 'test'),
    training: changes(training, exercises, (i) => i.protocol.type !== 'test'),
  };
}

export interface Adherence { workouts: number; planned: number; done: number; skipped: number; optionalDone: number; optional: number; extra: number; rest: number | null; plannedRest: number | null }
/** Plan against reality: working sets, skipped and extra exercises, rest between sets (seconds). */
export function adherence(ws: Workout[]): Adherence {
  const a: Adherence = { workouts: 0, planned: 0, done: 0, skipped: 0, optionalDone: 0, optional: 0, extra: 0, rest: null, plannedRest: null };
  const rest: number[] = [], wanted: number[] = [];
  for (const w of ws) {
    if (!w.plan) continue;
    a.workouts++;
    const left = [...w.items];
    for (const p of w.plan) {
      const at = left.findIndex((i) => i.exerciseId === p.exerciseId);
      const item = at >= 0 ? left.splice(at, 1)[0] : undefined;
      const n = item && !item.skipped ? item.sets.filter((s) => s.done).length : 0;
      if (p.optional) {
        a.optional++;
        if (n) a.optionalDone++;
      } else {
        a.planned += p.protocol.sets;
        a.done += Math.min(n, p.protocol.sets);
        if (!n) a.skipped++;
      }
    }
    a.extra += left.filter(hasResult).length;
    for (const i of w.items) {
      if (supersetOf(w.items, i.id).length) continue; // other sets come between
      const times = i.sets.map((s) => s.at).filter((t): t is number => !!t).sort((x, y) => x - y);
      for (let k = 1; k < times.length; k++) {
        const secs = (times[k] - times[k - 1]) / 1000;
        // Under 20 s means sets ticked off together afterwards; over 20 min is a break.
        if (secs >= 20 && secs <= 1200 && i.restSec > 0) { rest.push(secs); wanted.push(i.restSec); }
      }
    }
  }
  const avg = (v: number[]) => (v.length ? Math.round(v.reduce((x, y) => x + y, 0) / v.length) : null);
  return { ...a, rest: avg(rest), plannedRest: avg(wanted) };
}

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
const firstStep = (kind: ProgressionKind | undefined, ex?: Exercise) => (kind === 'reps' ? 1 : kind === 'time' ? 5 : ex?.step || 0.5);
const isKg = (kind?: ProgressionKind) => kind !== 'reps' && kind !== 'time';
export const DEFAULT_PCT = 2.5;
/** Weight added next time: a share of the current weight in steps the equipment allows, always at least one step. */
export function addKg(kg: number, g: Progression, ex?: Exercise): number {
  const step = stepOf(g, ex);
  return g.pct ? Math.max(step, Math.round((kg * g.pct) / 100 / step) * step) : isKg(g.kind) ? Math.max(g.step, g.round ?? 0, ex?.step ?? 0) : g.step;
}
export const addLabel = (g: Progression) => (isKg(g.kind) ? (g.pct ? `+${fmt(g.pct)}%` : `+${fmt(g.step)} kg`) : `+${fmt(g.step)} ${g.kind === 'time' ? 's' : 'powt.'}`);
/** The progression set in the plan. Without one the app leads it by a path; nothing for exercises without weight. */
export function progressionOf(item: PlanItem, ex?: Exercise): Progression {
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
  const base = timed ? p.secs ?? 10 : p.type === 'max' ? goalOf(methodFor(p)) : p.reps ?? 5, need = j * ((timed ? 60 : 30) + base), more = timed ? Math.min(MOST * 2, Math.ceil(need / 2) * 2) : j > SMALL ? Math.min(MOST, Math.ceil(need)) : 0;
  // The step to go back to may stand here in another form, see stepsOf.
  const back = Object.fromEntries(steps.flatMap((x, n) => { const to = backOf(path, x.id), was = to ? steps.findIndex((y) => y.id === to) : -1, k = to && was < 0 ? steps.findIndex((y) => y.rule.kind === 'double') : was; return k >= 0 && k < n ? [[n, k]] : []; }));
  const g: Progression = { ...now.rule, preset: now.id, path: { name: path.name, at, of: steps.length, after: Math.max(path.after, (now.rule.sessions ?? 1) + 1), limit: toLimit(path), ...(Object.keys(back).length ? { back } : {}) } };
  // The path tells how much to keep in reserve, so it also tells what „only just” means.
  // Where the repetitions start again from the bottom the reserve comes back by itself, and sets to failure are always „only just”.
  if (g.kind !== 'feel') g.spare = !toLimit(path) && g.kind !== 'double' && g.kind !== 'heavy' && p.type !== 'max';
  // From fewer repetitions back up to those of the plan; when one step of weight is worth more than that, a bit higher.
  if (g.kind === 'heavy') { g.goal = fewer(base, g); g.top = Math.max(p.repsMax ?? base, Math.min(base + MOST, Math.ceil(g.goal + j * (30 + g.goal) - 0.25))); }
  if (g.kind === 'hold') g.goal = Math.max(topSecs(g, base), base + more);
  if (p.type === 'max' && g.kind === 'weight') g.goal = base + more;
  if (g.kind === 'double') g.top = Math.max(p.repsMax ?? base + 3, base + more);
  return g;
}
/** One step of weight as a share of what the weaker hand lifts; 0 when that is not known. */
export function jumpOf(ex?: Exercise): number {
  const kgs = ex ? handsOf(ex.twoHanded).map((h) => ex.work?.[h]).filter((n): n is number => !!n) : [], kg = Math.min(...kgs);
  return ex && kgs.length ? addKg(kg, { on: true, step: ex.step || 0.5, pct: DEFAULT_PCT, sessions: 1 }, ex) / kg : 0;
}
const BREAK = 21, PAUSE = 14;
export const markOf = (w: Workout, i: WorkoutItem): Mark => {
  const kg: PerHand = {}, reps: Mark['reps'] = {};
  for (const h of handsOf(i.twoHanded)) {
    const done = i.sets.filter((s) => s.done && (s.w[h] != null || s.r[h] != null));
    if (done.length) { kg[h] = Math.max(...done.map((s) => s.w[h] ?? 0)); reps[h] = done.map((s) => s.r[h] ?? 0); }
  }
  return { date: w.date, kg, reps };
};
/** Sessions that tell something, oldest first: since the last long break, without pain and without a training cut in half. */
export function telling(list: { w: Workout; i: WorkoutItem }[]): { w: Workout; i: WorkoutItem }[] {
  const out = list.filter((x) => x.i.effort !== 'pain' && x.i.sets.filter((s) => s.done).length * 2 > x.i.protocol.sets);
  for (let n = out.length - 1; n > 0; n--) if (daysBetween(out[n - 1].w.date, out[n].w.date) >= BREAK) return out.slice(n);
  return out;
}
/** Where the exercise is on its path, by the trainings of this plan. Without a rough weight in the exercise the first one lifted tells how big a step is. */
export function placed<T extends PlanItem>(list: { w: Workout; i: WorkoutItem }[], item: T, ex: Exercise | undefined, other?: PerHand): { item: T; ex: Exercise | undefined; walk: Walk | null } {
  const told = telling(list), sized = ex && !Object.values(ex.work ?? {}).some(Boolean) ? { ...ex, work: told[0] ? lastWeights(told[0].i) : other } : ex, g = progressionOf(item, sized);
  if (!g.path || !g.on) return { item, ex, walk: null };
  const at = walk(told.map((x) => markOf(x.w, x.i)), handsOf(!!ex?.twoHanded), isTimed(item.protocol), item.protocol.sets, g.path.of, g.path.after, g.path.back);
  return { item: { ...item, at: at.at }, ex: sized, walk: at };
}
/** The same for the training that comes or runs. */
export function onPath<T extends PlanItem>(ws: Workout[], cur: Workout, item: T, ex?: Exercise) {
  const key = variantKey(item), all = ws.filter((w) => w.id !== cur.id && w.status === 'done' && newestFirst(cur, w) < 0 && (!ex?.perLocation || w.location === cur.location)).sort(newestFirst)
    .flatMap((w) => w.items.filter((i) => variantKey(i) === key && hasResult(i)).map((i) => ({ w, i })));
  // The path starts anew after a break, already in the first training back.
  return placed(all[0] && daysBetween(all[0].w.date, cur.date) >= BREAK ? [] : all.filter((x) => x.w.blockId === cur.blockId).reverse(), { ...item, protocol: { ...asPlanned(item), ...('baseSets' in item && item.baseSets ? { sets: item.baseSets as number } : {}) } }, ex, all[0] && lastWeights(all[0].i));
}
/** The next training of a plan, before anything is known about it. */
export const nextWorkout = (blockId: string, location: string, date: string): Workout => ({ id: '', kind: 'training', blockId, blockName: '', dayIndex: null, title: '', date, location, startedAt: Infinity, finishedAt: null, status: 'active', items: [] });
/** What the exercise gets when nothing was picked for it. */
export const usualRule = (item: PlanItem, ex?: Exercise): Progression => { const { progression: _, ...rest } = item; return progressionOf(rest, ex); };
/** Ready progressions that make sense for these sets. */
export const presetsFor = (item: PlanItem, ex?: Exercise): Preset[] => presets().filter((p) => kindsOf(item, ex).includes(p.rule.kind!));
/** The name of the ready progression a rule comes from. */
export const presetName = (g: Progression): string => presets().find((p) => p.id === g.preset)?.name ?? 'Ustawiona ręcznie';
/** Its name on the list. */
export const progressionName = (item: PlanItem, ex?: Exercise): string => { const g = progressionOf(item, ex); return !g.on ? 'Bez progresji' : g.path ? 'Automatyczna' : presetName(g); };
/** Picks a ready progression, or none. The usual one is not written down, so it follows the settings. */
export function pickPreset(item: PlanItem, id: string | null, ex?: Exercise): PlanItem {
  const p = presets().find((x) => x.id === id), usual = usualRule(item, ex), { progression: _, ...rest } = item, { path, top: _top, spare: _spare, ...plain } = usual;
  if (!p) return usual.on ? { ...rest, progression: { ...plain, on: false } } : rest;
  if (usual.on && usual.preset === p.id && !path) return rest;
  const q = item.protocol, range = p.rule.kind === 'double' && q.type === 'reps' && !q.repsMax;
  return { ...rest, protocol: range ? { ...q, repsMax: (q.reps ?? 5) + 3 } : q, progression: { ...p.rule, on: true, preset: p.id } };
}
/** The most sets of the growing kind; at least what the plan has. */
export const topSets = (g: Progression, base: number) => Math.max(base, g.goal ?? base + 2);
/** How long the holds get before the weight grows, and by how much each time. */
export const topSecs = (g: Progression, base: number) => (g.goal && g.goal > base ? g.goal : base + 5);
export const secsBy = (g: Progression) => Math.max(1, g.by ?? 2);
/** Switches the kind of progression in the plan; null turns it off. */
export function setKind(item: PlanItem, kind: ProgressionKind | null, ex?: Exercise): PlanItem {
  const { preset: _, path, top: _top, ...own } = progressionOf(item, ex), g = path ? { ...own, spare: undefined } : own;
  if (!kind) return { ...item, progression: { ...g, on: false } };
  const p = item.protocol, goal = kind === 'sets' ? p.sets + 2 : kind === 'hold' ? (p.secs ?? 10) + 5 : null, by = kind === 'hold' ? 2 : undefined, range = kind === 'double' && p.type === 'reps' && !p.repsMax;
  return {
    ...item, protocol: range ? { ...p, repsMax: (p.reps ?? 5) + 3 } : p,
    progression: kind === g.kind ? { ...g, on: true } : isKg(kind) && isKg(g.kind) ? { ...g, on: true, kind, goal, by } : { on: true, kind, step: firstStep(kind, ex), pct: isKg(kind) ? DEFAULT_PCT : null, round: g.round, sessions: g.sessions, goal: kind === 'hold' ? goal : null, by },
  };
}

export function progressionLabel(item: PlanItem, ex?: Exercise): string {
  const g = progressionOf(item, ex), p = item.protocol;
  if (!g.on || p.type === 'test' || (p.type === 'max' && g.kind === 'weight' && !g.goal)) return '';
  const after = `po ${g.sessions === 1 ? 'udanej sesji' : `${g.sessions} udanych sesjach`}`, cap = g.goal ? `, do ${fmt(g.goal)}` : '';
  const spare = g.spare && p.type !== 'max' && !(g.path && g.kind !== 'weight') ? ', jeśli nie ledwo' : '';
  if (g.kind === 'double') return `do ${g.top ?? p.repsMax} powt., potem ${addLabel(g)}${spare}`;
  if (g.kind === 'sets') return `do ${topSets(g, p.sets)} serii, potem ${addLabel(g)}${spare}`;
  if (g.kind === 'heavy') return `ciężej, od ${g.goal ?? fewer(p.reps ?? 5, g)} do ${g.top ?? p.repsMax ?? p.reps} powt., potem ${addLabel(g)}`;
  if (g.kind === 'hold') return `do ${topSecs(g, p.secs ?? 10)} s, potem ${addLabel(g)}${spare}`;
  if (g.kind === 'feel') return `${addLabel(g)} przy zapasie 1–2, ledwo = bez zmian`;
  return `${addLabel(g)} ${after}${isKg(g.kind) ? spare : cap}`;
}

const PAIN = 'ostatnio ból: nie dokładaj, najpierw oceń przyczynę';
export const EFFORT: [Effort, string][] = [['easy', 'Zapas 3+'], ['ok', 'Zapas 1–2'], ['hard', 'Ledwo'], ['pain', 'Ból / utrata pozycji']];
const WORST: Effort[] = ['pain', 'hard', 'ok', 'easy'];
export const effortOf = (i: WorkoutItem, hand: Hand): Effort | undefined => (i.efforts ? i.efforts[hand] : i.effort);
/** Rates one hand; `effort` keeps the worse one for everything that looks at the whole exercise. */
export function rateHand(i: WorkoutItem, hand: Hand, e: Effort | undefined): WorkoutItem {
  const efforts = { ...i.efforts, [hand]: e };
  return { ...i, efforts, effort: WORST.find((x) => Object.values(efforts).includes(x)) };
}
export const isRated = (i: WorkoutItem) => (i.efforts ? handsOf(i.twoHanded).every((h) => i.efforts![h]) : !!i.effort);
const effortName = (e?: Effort) => EFFORT.find(([k]) => k === e)?.[1].toLowerCase() ?? '';
export function effortText(i: WorkoutItem): string {
  const hands = handsOf(i.twoHanded).filter((h) => effortOf(i, h));
  return !i.efforts || (hands.length > 1 && hands.every((h) => effortOf(i, h) === effortOf(i, hands[0]))) ? effortName(i.effort) : hands.map((h) => `${h} ${effortName(effortOf(i, h))}`).join(' · ');
}
/** `total`: all repetitions of the session together, for MAX sets. */
export interface Suggestion { hand: Hand; unit: 'kg' | 'powt.' | 's'; total?: boolean; /** How many sets to do, when their number grows. */ sets?: number; /** Seconds of each hold with the old and the new weight. */ /** Repetitions or seconds kept while the sets grow. */ reps?: number; secs?: { from: number; to: number }; /** Why, in words. */ why?: string; from: number; to: number; ok: number; need: number }
/** Weight changed at once by a share of itself, about a tenth, when a set turns out too light or too heavy; at least one step. */
export const shifted = (kg: number, dir: 1 | -1, ex?: Exercise, pct = 10): number => moved(kg, dir * addKg(kg, { on: true, step: ex?.step || 0.5, pct, sessions: 1 }, ex), stepOf(undefined, ex));
/** Looking for the working weight the first time: what a try felt like, and by how much the next one changes. */
export const TRIES = [['Bardzo lekko', 25], ['Lekko', 10], ['W sam raz', 0], ['Za ciężko', -10]] as const;
/** Tries stand among the warm-up sets, after the planned ones, so they do not count as work. */
const TRY = 100;
/** Writes a try down and sets the next weight; a weight that fits, or the one under a too heavy one, is the working weight. */
export function tried(i: WorkoutItem, h: Hand, pct: number, reps: number, ex?: Exercise): WorkoutItem {
  const kg = i.w[h];
  if (!kg) return i;
  const n = Math.max(TRY - 1, ...(i.warm ?? []).filter((x) => x.w[h]).map((x) => x.n)) + 1, warm = i.warm ?? [], at = warm.find((x) => x.n === n), next = pct ? shifted(kg, pct > 0 ? 1 : -1, ex, Math.abs(pct)) : kg;
  return { ...i, w: { ...i.w, [h]: next }, warm: at ? warm.map((x) => (x === at ? { ...x, w: { ...x.w, [h]: kg } } : x)) : [...warm, { n, reps, w: { [h]: kg } }], ...(pct > 0 ? {} : { found: { ...i.found, [h]: true } }) };
}
/**
 * Hands for which the last session was too light: rated so, or done with clearly more repetitions than planned. The reserve tells how
 * much weight fits the plain sets, counted as everywhere: 1 + reps / 30, or seconds / 60. When one step of weight is more than that,
 * the repetitions or seconds go up by the reserve instead of by one.
 */
function tooLight(past: WorkoutItem[], item: PlanItem, g: Progression, ex?: Exercise): Omit<Suggestion, 'ok' | 'need'>[] {
  const i = past[0], p = item.protocol, timed = p.type === 'iso', max = p.type === 'max', unit = timed ? 2 : 1, div = 30 * unit;
  if (!isKg(g.kind) || g.kind === 'feel') return [];
  const base = timed ? p.secs ?? 10 : max ? g.goal ?? 10 : p.reps ?? 5, target = g.kind === 'hold' ? topSecs(g, base) : g.top ?? (max ? base : p.repsMax ?? base);
  // A reserve of „3 or more” is taken as 4, and as more each time in a row it stays that easy; some of it is kept, less where sets go to the limit.
  const keep = g.path?.limit ?? roleOf(item) === 'size' ? 1 : 2;
  return handsOf(i.twoHanded).flatMap((hand): Omit<Suggestion, 'ok' | 'need'>[] => {
    const kg = lastWeights(i)[hand], done = i.sets.filter((s) => s.done), all = done.map((s) => s.r[hand] ?? 0), easy = effortOf(i, hand) === 'easy' && !max;
    // The weight may have grown during the session; then the last one tells.
    const r = Math.min(...done.filter((s) => s.w[hand] === kg).map((s) => s.r[hand] ?? 0));
    if (!kg || done.length < i.protocol.sets || all.some((n) => n < base) || (!easy && r < target + 3 * unit)) return [];
    const row = past.findIndex((x) => effortOf(x, hand) !== 'easy'), left = 4 + 3 * ((row < 0 ? past.length : row) - 1);
    const share = Math.min(1.15, (div + r + (easy ? left * unit : 0)) / (div + base + (max ? 0 : (keep - 0.5) * unit))), step = stepOf(g, ex), add = Math.floor((kg * (share - 1)) / step + 1e-9) * step;
    if (add > 0) return [{ hand, unit: 'kg', from: kg, to: moved(kg, Math.max(add, addKg(kg, g, ex)), step), why: easy ? 'było za lekko, stąd większy skok' : `było za lekko: ${r} zamiast ${base}`, ...(timed ? { secs: { from: r, to: base } } : {}) }];
    return easy && r < target && (g.kind === 'double' || g.kind === 'hold') ? [{ hand, unit: timed ? 's' : 'powt.', from: r, to: Math.min(target, r + (left - keep) * unit), why: `było za lekko, ale ${fmt(step)} kg to jeszcze za dużo` }] : [];
  });
}
/**
 * Hands for which the weight is clearly too big: a third of the repetitions missing with a weight that never went through, or a fifth
 * twice in a row. Sets to failure have no number to miss, and „Jak ciężko poszło” has its own rule.
 */
function tooHeavy(past: WorkoutItem[], item: PlanItem, g: Progression, ex?: Exercise): Omit<Suggestion, 'ok' | 'need'>[] {
  const p = item.protocol, timed = p.type === 'iso', base = (timed ? p.secs : p.reps) ?? 0, div = timed ? 60 : 30, step = stepOf(g, ex);
  if (!isKg(g.kind) || g.kind === 'feel' || p.type === 'max' || !base) return [];
  return handsOf(past[0].twoHanded).flatMap((hand): Omit<Suggestion, 'ok' | 'need'>[] => {
    const kg = lastWeights(past[0])[hand];
    if (!kg) return [];
    const end = past.findIndex((i) => lastWeights(i)[hand] !== kg), did = (end < 0 ? past : past.slice(0, end)).map((i) => i.sets.filter((s) => s.done && s.w[hand] === kg).map((s) => s.r[hand] || (s.aim?.[hand] ?? 0)));
    const missing = did.map((r) => (r.length < p.sets ? 0 : r.reduce((a, n) => a + Math.max(0, base - n), 0) / (base * r.length)));
    if (!(missing[0] >= 0.33 && !did.some((r, n) => r.length >= p.sets && !missing[n])) && !(missing[0] >= 0.2 && missing[1] >= 0.2)) return [];
    const fits = Math.floor((kg * Math.max(0.85, (div + Math.min(...did[0])) / (div + base + (timed ? 2 : 1)))) / step + 1e-9) * step, to = fits < kg ? onGrid(fits, step) : moved(kg, -step, step);
    return to > 0 ? [{ hand, unit: 'kg', from: kg, to, why: `było za ciężko: ${did[0].join('/')}, a cel to ${base} w każdej serii`, ...(timed ? { secs: { from: base, to: base } } : {}) }] : [];
  });
}
/**
 * What to do next per hand, by the progression set in the plan. A session succeeds when every planned
 * set was done with the same weight and reached the target: the top of a rep range, the MAX goal or,
 * when reps or seconds grow, what was reached the last time.
 */
export function suggest(ws: Workout[], cur: Workout, item: WorkoutItem, known?: Exercise): Suggestion[] {
  const list = byRule(ws, cur, item, known), key = variantKey(item);
  const past = list.length ? ws.filter((w) => w.id !== cur.id && w.status === 'done' && newestFirst(cur, w) < 0 && (!known?.perLocation || w.location === cur.location)).sort(newestFirst).flatMap((w) => w.items.filter((i) => variantKey(i) === key && hasResult(i)).map((i) => ({ i, date: w.date }))) : [];
  const away = past.length ? daysBetween(past[0].date, cur.date) : 0;
  // An exercise done every two weeks anyway has no break in that.
  if (away < PAUSE || past[0].i.effort === 'pain' || (away < BREAK && past[1] && daysBetween(past[1].date, past[0].date) >= PAUSE)) return list;
  // After a break nothing is added: two weeks take no strength away, longer ones a little, and it comes back fast.
  const off = away < BREAK ? 0 : away < 2 * BREAK ? 0.05 : 0.1, step = stepOf(progressionOf(item, known), known), days = plural(away, 'dzień', 'dni', 'dni');
  return list.map((x) => {
    const kg = lastWeights(past[0].i)[x.hand], turned = !!past[0].i.baseReps !== (progressionOf(onPath(ws, cur, item, known).item, known).kind === 'heavy');
    if (!off || !kg) return x.unit === 'kg' ? { ...x, to: turned ? x.to : Math.min(x.from, x.to), ...(x.secs && kg ? { secs: { from: x.secs.from, to: x.secs.from } } : {}), ok: 0, why: `${days} przerwy, najpierw powtórz to samo` } : { ...x, to: x.from, ok: 0, why: `${days} przerwy, najpierw powtórz to samo` };
    const from = x.unit === 'kg' ? Math.min(turned ? x.to : kg, x.to) : kg, to = Math.max(step, Math.min(moved(from, -step, step), onGrid(from * (1 - off), step)));
    return { hand: x.hand, unit: 'kg', from: kg, to, ok: 0, need: x.need, ...(x.sets ? { sets: x.sets } : {}), why: `${days} przerwy, zaczynasz lżej` };
  });
}
function byRule(ws: Workout[], cur: Workout, item: WorkoutItem, known?: Exercise): Suggestion[] {
  const on = onPath(ws, cur, item, known), ex = on.ex, rule = progressionOf(on.item, ex), heavy = rule.kind === 'heavy', q = asPlanned(item), p: Protocol = heavy ? { ...q, reps: rule.goal!, repsMax: rule.top! } : q,
    g: Progression = heavy ? { ...rule, kind: 'double' } : rule, need = g.sessions, now = { ...on.item, protocol: p };
  if (!progressionLabel(on.item, ex)) return [];
  const key = variantKey(item);
  const past = ws.filter((w) => w.id !== cur.id && w.status === 'done' && newestFirst(cur, w) < 0 && (!ex?.perLocation || w.location === cur.location))
    .sort(newestFirst).flatMap((w) => w.items.filter((i) => variantKey(i) === key && hasResult(i)));
  if (!past.length) return [];
  const streak = (hand: Hand, kg: number | null, good: (i: WorkoutItem, r: number[]) => boolean) => {
    let ok = 0;
    for (const i of past) {
      const r = i.sets.filter((s) => s.done && (s.w[hand] ?? null) === kg).map((s) => s.r[hand] ?? 0);
      if (ok >= need || r.length < i.protocol.sets || !good(i, r)) break;
      ok++;
    }
    return ok;
  };
  const pain = past[0].effort === 'pain', round = (n: number) => Math.round(n * 1000) / 1000;
  // Between the plain sets and fewer repetitions with more weight the kilograms are counted anew, as everywhere: 1 + reps / 30.
  if (!!past[0].baseReps !== heavy && (past[0].baseReps || !pain)) {
    const step = stepOf(g, ex), low = (i: WorkoutItem, h: Hand) => Math.min(...i.sets.filter((s) => s.done).map((s) => s.r[h] ?? 0)), base = p.reps ?? 5;
    return handsOf(item.twoHanded).flatMap((hand): Suggestion[] => {
      const kg = lastWeights(past[0])[hand], r = low(past[0], hand);
      if (!kg) return [];
      if (heavy) {
        // One repetition is kept in reserve, but one step up is worth it also without any. A step that does not fit yet has to be earned with repetitions.
        const felt = effortOf(past[0], hand), can = (kg * (30 + r + (RESERVE[felt!] ?? 0))) / (30 + base), up = moved(kg, step, step), fits = Math.floor((can * (30 + base)) / (31 + base) / step + 1e-9) * step;
        if (up <= can * 1.005) return [{ hand, unit: 'kg', from: kg, to: Math.max(up, onGrid(fits, step)), ok: 0, need, why: `teraz ciężej, od ${base} do ${plural(p.repsMax!, 'powtórzenia', 'powtórzeń', 'powtórzeń')}` }];
        const reps = Math.min(p.repsMax!, r + (felt === 'easy' ? 2 : 1));
        return r >= (q.reps ?? 5) && r < p.repsMax! ? [{ hand, unit: 'powt.', from: r, to: reps, ok: 0, need, why: `${fmt(step)} kg to jeszcze za dużo, najpierw do ${plural(p.repsMax!, 'powtórzenia', 'powtórzeń', 'powtórzeń')}` }]
          : [{ hand, unit: 'kg', from: kg, to: r >= base ? kg : onGrid(fits, step) || kg, ok: 0, need, why: `teraz od ${base} do ${plural(p.repsMax!, 'powtórzenia', 'powtórzeń', 'powtórzeń')}` }];
      }
      const to = onGrid((kg * (30 + Math.max(r, 1))) / (30 + base), step);
      return [{ hand, unit: 'kg', from: kg, to, ok: 0, need, why: pain ? PAIN : `wracasz do ${plural(base, 'powtórzenia', 'powtórzeń', 'powtórzeń')}` }];
    });
  }
  if (on.walk?.fresh && !pain) {
    // A step of the path has just ended. Whoever could not do the plain sets takes a little off, and builds up again the new way.
    const least = p.type === 'max' ? 0 : p.type === 'iso' ? p.secs ?? 0 : p.reps ?? 0, why = `${plural(g.path!.after, 'trening', 'treningi', 'treningów')} bez poprawy, teraz: ${progressionLabel(on.item, ex)}`;
    const list = handsOf(item.twoHanded).flatMap((hand) => { const kg = lastWeights(past[0])[hand]; return kg ? [{ hand, kg, low: Math.min(...past[0].sets.filter((s) => s.done).map((s) => s.r[hand] ?? 0)) }] : []; });
    if (list.some((x) => x.low < least)) return list.map(({ hand, kg, low }) => ({ hand, unit: 'kg', from: kg, to: low < least ? moved(kg, -addKg(kg, { ...g, pct: 5 }, ex), stepOf(g, ex)) : kg, ok: 0, need, why }));
  }
  const again = on.walk?.back ? { why: `ciężar wzrósł, teraz znowu ${g.kind === 'hold' ? 'sekundy' : 'powtórzenia'}` } : {};
  const light = !pain ? [...tooLight(past, now, g, ex), ...tooHeavy(past, now, g, ex)] : [];
  if (g.kind === 'sets' && !pain && light.length < handsOf(item.twoHanded).length) {
    // Both hands move together, because they share the number of sets.
    const base = item.baseSets ?? p.sets, most = topSets(g, base), was = Math.max(base, past[0].protocol.sets), least = p.type === 'iso' ? p.secs ?? 0 : p.reps ?? 0;
    // More sets keep the repetitions or seconds reached before, one step less, instead of starting from the bottom.
    const aim = (hand: Hand, kg: number) => {
      const end = past.findIndex((i) => lastWeights(i)[hand] !== kg), lows = (end < 0 ? past : past.slice(0, end)).flatMap((i) => { const r = i.sets.filter((s) => s.done && s.w[hand] === kg).map((s) => s.r[hand] ?? 0); return i.protocol.sets === base && r.length >= base ? [Math.min(...r)] : []; });
      return Math.max(least, Math.min(p.repsMax ?? Infinity, Math.max(0, ...lows) - (p.type === 'iso' ? 2 : 1)));
    };
    const kgs = handsOf(item.twoHanded).flatMap((hand) => { const kg = lastWeights(past[0])[hand]; return kg == null ? [] : [{ hand, kg }]; });
    if (!kgs.length) return [];
    const ok = Math.min(...kgs.map(({ hand, kg }) => streak(hand, kg, (i, r) => i.protocol.sets >= was && r.filter((n) => n >= aim(hand, kg)).length >= was))), tight = !!g.spare && past[0].effort === 'hard' && !(g.path && was >= most), won = ok >= need && !tight, up = won && was >= most;
    const sets = up ? base : won ? was + 1 : was, say = plural(sets, 'seria', 'serie', 'serii');
    return kgs.map(({ hand, kg }) => light.find((x) => x.hand === hand) ? { ...light.find((x) => x.hand === hand)!, sets, ok, need } : ({ hand, unit: 'kg', sets, ...(!up && aim(hand, kg) > least ? { reps: aim(hand, kg) } : {}), from: kg, to: up ? moved(kg, addKg(kg, g, ex), stepOf(g, ex)) : kg, ok, need, why: up ? `było ${was} serii, wracasz do ${base}` : won ? `ale dziś ${say}` : `${tight && ok >= need ? 'komplet, ale ledwo, ' : ''}nadal ${say}` }));
  }
  return handsOf(item.twoHanded).flatMap((hand): Suggestion[] => {
    const kg = lastWeights(past[0])[hand] ?? null, last = past[0].sets.filter((s) => s.done).map((s) => s.r[hand] ?? 0), low = Math.min(...last);
    // A hold that failed by the timer has no seconds, only the time it was going for.
    const went = (x: SetLog) => x.r[hand] || (x.aim?.[hand] ?? 0), shown = last.map((n) => (n || p.type !== 'iso' ? n : '✗')).join('/');
    // Each hand goes by its own rating; only the number of sets is shared.
    const felt = effortOf(past[0], hand), hurt = g.kind === 'sets' ? pain : felt === 'pain';
    if (hurt && kg != null) return [{ hand, unit: 'kg', from: kg, to: kg, ok: 0, need, why: PAIN }];
    if (hurt) return [];
    if (g.kind === 'reps' || g.kind === 'time') {
      const total = p.type === 'max', sum = (r: number[]) => r.reduce((a, b) => a + b, 0), from = total ? sum(last) : Math.min(...past[0].sets.filter((x) => x.done).map(went));
      if (!from) return [];
      const ok = streak(hand, kg, (_, r) => (total ? sum(r) : Math.min(...r)) >= from), unit = g.kind === 'time' ? 's' : 'powt.';
      const to = ok < need ? from : g.goal && !total ? Math.max(from, Math.min(g.goal, from + g.step)) : from + g.step;
      return [{ hand, unit, ...(total ? { total } : {}), from, to, ok, need }];
    }
    if (kg == null) return [];
    const more = light.find((x) => x.hand === hand);
    if (more) return [{ ...more, ok: need, need }];
    if (g.kind === 'hold') {
      // Seconds climb by equal steps; one short set means the same step again.
      const base = p.secs ?? 10, top = topSecs(g, base), by = secsBy(g), sets = past[0].sets.filter((s) => s.done && (s.w[hand] ?? null) === kg);
      const held = sets.length < past[0].protocol.sets ? 0 : Math.min(...sets.map(went)), from = held >= top ? top : base + Math.max(0, Math.floor((held - base) / by)) * by;
      const ok = streak(hand, kg, (_, r) => Math.min(...r) >= from), tight = !!g.spare && felt === 'hard' && !(g.path && from >= top), won = ok >= need && !tight, why = tight && ok >= need ? { why: 'komplet, ale ledwo' } : ok ? {} : { why: `ostatnio ${shown} s, a cel to ${from} s w każdej serii` };
      if (from >= top) return [won ? { hand, unit: 'kg', secs: { from: top, to: base }, from: kg, to: moved(kg, addKg(kg, g, ex), stepOf(g, ex)), ok, need, why: `było ${fmt(top)} s, wracasz do ${fmt(base)} s` } : { hand, unit: 's', from: top, to: top, ok, need, ...why }];
      return [{ hand, unit: 's', from, to: won ? Math.min(top, from + by) : from, ok, need, ...(won ? again : why) }];
    }
    const target = p.type === 'max' ? g.goal! : p.type === 'iso' ? p.secs ?? 0 : g.top ?? p.repsMax ?? p.reps ?? 0;
    const ok = streak(hand, kg, (_, r) => r.filter((n) => n >= target).length >= p.sets);
    if (g.kind === 'feel') {
      const r = past[0].sets.filter((s) => s.done && s.w[hand] === kg).map((s) => s.r[hand] ?? 0), effort = felt, sets = past[0].protocol.sets;
      const missing = target * sets - r.slice(0, sets).reduce((a, b) => a + Math.min(b, target), 0);
      const say = (to: number, why: string): Suggestion[] => [{ hand, unit: 'kg', from: kg, to: round(to), ok, need: 1, why }];
      if (r.length < sets) return say(kg, 'ostatnio nie wszystkie serie');
      if (past[0].sets.some((x) => x.done && x.aim && !x.r[hand]) ? r.every((n) => !n) : missing >= target * sets * 0.2) return say(moved(kg, -addKg(kg, { ...g, pct: 5 }, ex), stepOf(g, ex)), 'dużo brakło, rozważ mniej');
      if (missing > 0) return say(kg, 'trochę brakło, powtórz');
      if (!effort) return say(kg, 'komplet, ale bez oceny zapasu');
      return effort === 'hard' ? say(kg, 'komplet, ale ledwo') : say(moved(kg, addKg(kg, g, ex) * (effort === 'easy' ? 2 : 1), stepOf(g, ex)), effort === 'easy' ? 'duży zapas' : 'zapas 1–2');
    }
    if (g.spare && p.type !== 'max' && ok >= need && felt === 'hard') return [{ hand, ...(g.kind === 'double' ? { unit: 'powt.', from: target, to: target } : { unit: 'kg', from: kg, to: kg }), ok, need, why: 'komplet, ale ledwo' }];
    // Raised during the session: first all sets with the new weight.
    if (g.kind === 'double' && past[0].sets.some((s) => s.done && (s.w[hand] ?? kg) < kg) && low >= (p.reps ?? 0)) return [{ hand, unit: 'kg', from: kg, to: kg, ok, need, why: 'najpierw wszystkie serie tym ciężarem' }];
    if (g.kind === 'double' && !ok && low > 0 && low < target) return [{ hand, unit: 'powt.', from: low, to: low + 1, ok, need, ...again }];
    const short = !ok && low < target ? { why: `ostatnio ${shown}, a cel to ${target} w każdej serii` } : {};
    return [{ hand, unit: 'kg', from: kg, to: ok >= need ? moved(kg, addKg(kg, g, ex), stepOf(g, ex)) : kg, ok, need, ...short }];
  });
}

export interface NextLine { up: boolean; text: string }
/** What the next session of an exercise will offer, in words. Only for its newest result: the older ones are already answered. */
export function nextTime(ws: Workout[], w: Workout, i: WorkoutItem, exercises: Exercise[], blocks: Block[], /** The day it is told for; without it as if nothing was missed. */ now = ''): NextLine[] {
  const ex = exercises.find((e) => e.id === i.exerciseId), key = variantKey(i);
  if (w.status !== 'done' || i.protocol.type === 'test' || i.protocol.type === 'free' || !hasResult(i)) return [];
  const newer = ws.some((x) => x.id !== w.id && x.status === 'done' && newestFirst(x, w) < 0 && (!ex?.perLocation || x.location === w.location) && x.items.some((y) => variantKey(y) === key && hasResult(y)));
  if (newer) return [];
  // The plan may have a different progression by now, and the next session goes by the plan.
  const plan = blocks.find((b) => b.id === w.blockId)?.days.flatMap((d) => d.items).find((x) => variantKey(x) === key), item: WorkoutItem = plan && ex ? makeItem(plan, ex) : i;
  if (!progressionLabel(item, ex)) return [{ up: false, text: 'to samo, bez progresji w planie' }];
  const lines = suggest(ws, { ...w, id: '', date: [now, addDays(w.date, 1)].sort()[1] }, item, ex).map((t): NextLine & { hand: Hand } => {
    const up = t.to !== t.from || !!t.total, why = t.why ?? (t.need > 1 && !up ? `udane sesje: ${t.ok} z ${t.need}` : '');
    const text = t.total ? `pobij razem ${fmt(t.from)} powt.` : t.to === t.from ? `zostaje ${fmt(t.from)} ${t.unit}` : `${fmt(t.from)} → ${fmt(t.to)} ${t.unit}`;
    return { hand: t.hand, up: up || (t.sets ?? 0) > (i.protocol.sets ?? 0), text: why ? `${text} (${why})` : text };
  });
  return lines.length > 1 && lines.every((x) => x.text === lines[0].text) ? [{ up: lines[0].up, text: lines[0].text }] : lines.map(({ hand, up, text }) => ({ up, text: hand === 'B' ? text : `${hand} ${text}` }));
}
