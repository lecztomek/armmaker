import { methodFor, methodName, methods } from './methods.ts';
import { joinedNext } from './superset.ts';
import type { Block, Exercise, PlanItem, Protocol, Role } from './types.ts';
import { fmt, isWeighted, typesOf, warmupOf } from './logic.ts';
import { roleOf } from './path.ts';
export { roleOf };
import { BACK } from './seed.ts';

/** Column order of the plan table: hand and forearm first, then arm and trunk. */
export const MUSCLES = ['Pronatory', 'Zginacze nadgarstka', 'Zginacze palców', 'Prostowniki nadgarstka', 'Ramienno-promieniowy', 'Biceps / ramienny', 'Triceps', 'Rotatory wewn.', 'Klatka', 'Plecy', 'Tył barku / rot. zewn.'] as const;
export type Muscle = (typeof MUSCLES)[number];
export interface MuscleSet { main: Muscle[]; secondary: Muscle[] }

const m = (main: Muscle[], secondary: Muscle[] = []): MuscleSet => ({ main, secondary });
const BY_DIRECTION: Record<string, MuscleSet> = {
  Pronacja: m(['Pronatory'], ['Ramienno-promieniowy']),
  Cup: m(['Zginacze nadgarstka'], ['Zginacze palców']),
  'Back drag': m(['Plecy'], ['Biceps / ramienny', 'Ramienno-promieniowy']),
  'Kąt łokcia': m(['Biceps / ramienny', 'Ramienno-promieniowy']),
  'Side pressure': m(['Rotatory wewn.', 'Klatka'], ['Zginacze nadgarstka']),
  Riser: m(['Prostowniki nadgarstka'], ['Ramienno-promieniowy']),
  'Palce / ścisk': m(['Zginacze palców'], ['Zginacze nadgarstka']),
  Plecy: m(['Plecy'], ['Biceps / ramienny', 'Tył barku / rot. zewn.']),
};
const BY_ID: Record<string, MuscleSet> = {
  hammer: m(['Ramienno-promieniowy', 'Biceps / ramienny'], ['Prostowniki nadgarstka']),
  facepull: m(['Tył barku / rot. zewn.'], ['Plecy']),
  devon: m(['Plecy', 'Ramienno-promieniowy'], ['Biceps / ramienny', 'Prostowniki nadgarstka']),
  internal: m(['Rotatory wewn.'], ['Klatka']),
};
/** Choosing another direction marks its muscles again; „Inne” has none of its own, so the marked ones stay. */
export const withDirection = <T extends Pick<Exercise, 'id' | 'direction' | 'main' | 'secondary'>>(ex: T, direction: string): T => ({ ...ex, ...(BY_DIRECTION[direction] ?? musclesOf(ex)), direction });
/** What the user marked, else a default from the exercise or its direction. */
export function musclesOf(ex: Pick<Exercise, 'id' | 'direction' | 'main' | 'secondary'>): MuscleSet {
  if (ex.main || ex.secondary) return { main: (ex.main ?? []) as Muscle[], secondary: (ex.secondary ?? []) as Muscle[] };
  return BY_ID[ex.id] ?? BY_DIRECTION[ex.direction] ?? m([]);
}

export type Style = 'strength' | 'mass' | 'endurance';
/** Names of the loads, not of the effects: a heavy set builds muscle too, see heavySet and sizeSet. */
export const STYLE_NAME: Record<Style, string> = { strength: 'ciężkie', mass: 'średnie', endurance: 'lekkie' };
/** Reps of one set, the middle of a range; for MAX the goal or a guess. */
export function repsOf(i: PlanItem): number {
  const p = i.protocol;
  return p.type === 'max' ? (i.progression?.kind !== 'reps' && i.progression?.goal) || 10 : p.repsMax ? ((p.reps ?? p.repsMax) + p.repsMax) / 2 : p.reps ?? 5;
}
/** By reps (≤5, 6–15, more) or by time under tension (≤12 s, ≤45 s, more). */
export function styleOf(i: PlanItem): Style {
  const p = i.protocol;
  if (p.type === 'free') return 'endurance';
  if (p.type === 'iso' || p.type === 'over') return (p.secs ?? 10) <= 12 ? 'strength' : (p.secs ?? 10) <= 45 ? 'mass' : 'endurance';
  const reps = repsOf(i);
  return reps <= 5 ? 'strength' : reps <= 15 ? 'mass' : 'endurance';
}

/** How well one set builds maximal strength: the heavier the better. */
export function heavySet(i: PlanItem): number {
  const p = i.protocol, secs = p.secs ?? 10;
  if (p.type === 'free') return 0.15;
  if (p.type === 'iso' || p.type === 'over') return secs <= 12 ? 1 : secs <= 30 ? 0.6 : 0.3;
  const r = repsOf(i);
  return r <= 5 ? 1 : r <= 8 ? 0.75 : r <= 12 ? 0.5 : r <= 20 ? 0.3 : 0.15;
}
/** How well one set builds size: from 6 to 30 reps the same, nearly as much with 5; very short work gives less. */
export function sizeSet(i: PlanItem): number {
  const p = i.protocol, secs = p.secs ?? 10;
  if (p.type === 'free') return 0.5;
  if (p.type === 'over' || p.type === 'iso') return secs <= 12 ? 0.3 : secs <= 30 ? 0.5 : 0.6; // holds build little muscle, least in a shortened position
  const r = repsOf(i);
  return r <= 3 ? 0.5 : r < 5 ? 0.7 : r < 6 ? 0.85 : r <= 30 ? 1 : 0.5;
}
/** What an exercise is good for; most sets of 5–8 reps build both. */
export function gives(i: PlanItem): string {
  const strong = heavySet(i) >= 0.75, big = sizeSet(i) >= 0.75;
  return strong && big ? 'siła + hip.' : strong ? 'siła' : big ? 'hipertrofia' : 'lekkie';
}

export type Split = Record<Style, number>;
const empty = (): Split => ({ strength: 0, mass: 0, endurance: 0 });
export const total = (s: Split) => s.strength + s.mass + s.endurance;
export function character(s: Split): string {
  const t = total(s);
  if (!t) return '';
  const top = (Object.keys(s) as Style[]).sort((a, b) => s[b] - s[a])[0];
  return s[top] / t >= 0.65 ? { strength: 'głównie ciężko', mass: 'średnie ciężary', endurance: 'lekko' }[top] : 'ciężko i średnio';
}

/** Optional exercises are often skipped, rehab is no training. The order in a session matters for strength only, see effect.ts. */
export const weights = (items: PlanItem[]): number[] => items.map((i) => (i.role === 'rehab' ? 0 : i.optional ? 0.5 : 1));
/** Weekly sets that make sense for a developed muscle: size needs more of them than strength. The one range for the table and the rating. */
export const RANGE: Record<NonNullable<Block['aim']>, [number, number]> = { strength: [5, 15], both: [8, 18], mass: [10, 20] };

/** Effective sets one exercise gives each muscle: full for the main ones, half for the secondary, times its weight. */
export function contribution(i: PlanItem, ex: Exercise | undefined, weight = 1): Partial<Record<Muscle, number>> {
  if (!ex || i.role === 'rehab') return {};
  const { main, secondary } = musclesOf(ex);
  const n = i.protocol.sets * weight;
  return Object.fromEntries([...secondary.map((x) => [x, n / 2]), ...main.map((x) => [x, n])]);
}
export interface Volume { sets: number; minutes: number; split: Split; muscles: Partial<Record<Muscle, Split>> }
export function volume(items: PlanItem[], exercises: Exercise[]): Volume {
  const v: Volume = { sets: 0, minutes: 0, split: empty(), muscles: {} };
  let secs = 0;
  const w = weights(items);
  for (const [k0, i] of items.entries()) {
    const style = styleOf(i);
    if (i.role !== 'rehab') {
      v.sets += i.protocol.sets;
      v.split[style] += i.protocol.sets;
    }
    secs += i.protocol.sets * ((joinedNext(items, i.id) ? 15 : i.restSec) + 45) + warmupOf(i, exercises.find((e) => e.id === i.exerciseId)).length * 60;
    for (const [k, n] of Object.entries(contribution(i, exercises.find((e) => e.id === i.exerciseId), w[k0]))) (v.muscles[k as Muscle] ??= empty())[style] += n;
  }
  v.minutes = Math.round(secs / 300) * 5;
  return v;
}

/** „Backpressure” in the priorities of older plans means both of its parts. */
export const namesBack = (b: Block | undefined) => !!b?.priorities.toLowerCase().includes('backpressure');
/** Directions named in the block's priorities. */
export const isNamed = (b: Block | undefined, direction: string) =>
  (BACK.includes(direction) && namesBack(b)) ||
  direction.toLowerCase().split(' / ').some((p) => (b?.priorities.toLowerCase() ?? '').includes(p));

export const ROLES: [Role, string][] = [['progress', 'Siła'], ['size', 'Hipertrofia'], ['rehab', 'Rehab']];
/** Roles that are meant to improve. */
export const grows = (r: Role | undefined) => r === 'progress' || r === 'size';
/** Only rehab never adds. */
export const adds = (r: Role | undefined) => r !== 'rehab';
export const ROLE_HINT: Partial<Record<Role, string>> = {
  progress: 'Rośnie siła: ciężko, mało powtórzeń, dokładasz ciężar.', size: 'Rośnie mięsień: zwykle 6–15 powtórzeń, blisko upadku, najpierw powtórzenia, potem ciężar.',
  rehab: 'Lekko i bez bólu, nie liczy się do objętości.',
};
/** Repetitions or holds that build muscle well. */
export const isGrowthSet = (i: PlanItem) => i.protocol.type === 'free' || sizeSet(i) >= 0.8;
/** Directions that the plan only keeps up: outside the priorities, with less than 8 sets a week. Nobody marks them, the plan shows it. */
export function keptBy(b: Block | undefined, exercises: Exercise[]): (direction?: string) => boolean {
  if (!b?.priorities.trim()) return () => false;
  const sets = new Map<string, number>();
  for (const i of b.days.flatMap((d) => (d.rest ? [] : d.items))) { const dir = exercises.find((e) => e.id === i.exerciseId)?.direction; if (dir && i.role !== 'rehab') sets.set(dir, (sets.get(dir) ?? 0) + (i.protocol.sets * (i.optional ? 0.5 : 1) * 7) / Math.max(1, b.days.length)); }
  return (dir) => !!dir && !isNamed(b, dir) && (sets.get(dir) ?? 0) < 8;
}
/** Without weight there is nothing to judge unless a role was picked. */
const isJudged = (i: PlanItem, ex: Pick<Exercise, 'id' | 'weighted'> | undefined) => isWeighted(ex) || (!!i.role && i.role !== 'maintain');
/** The role in the whole plan: what is only kept up is not expected to grow. */
export const partOf = (i: PlanItem, ex: Exercise | undefined, kept: (direction?: string) => boolean): Role => { const role = roleOf(i); return role !== 'rehab' && (kept(ex?.direction) || !isJudged(i, ex)) ? 'maintain' : role; };

/** Muscles that a day hits hard as the main ones. */
const heavyOn = (d: Block['days'][number], exercises: Exercise[]) => new Set((d.rest ? [] : d.items).filter((i) => i.role !== 'rehab' && styleOf(i) === 'strength' && i.protocol.sets >= 3)
  .flatMap((i) => { const e = exercises.find((x) => x.id === i.exerciseId); return e ? musclesOf(e).main : []; }));
/** heavy: hard work on both days; light: at least 2 sets on both. */
export type Link = 'heavy' | 'light' | null;
export interface MuscleDays { name: Muscle; /** Sets on each day of the cycle. */ sets: number[]; /** Effective sets for strength and for size; one set can count for both. */ strong: number[]; big: number[]; /** Days with heavy work for it. */ hard: boolean[]; /** Overlap of a day with the next one; the last day meets the first. */ next: Link[] }
/** Sets of a day that count for strength and for size of a muscle, to half a set as it is an estimate. */
export function effective(d: Block['days'][number], exercises: Exercise[], name: Muscle, only?: string): { strong: number; big: number } {
  const items = d.rest ? [] : d.items, w = weights(items), half = (n: number) => Math.round(n * 2) / 2;
  let strong = 0, big = 0;
  items.forEach((i, n) => {
    const sets = only && only !== i.id ? 0 : contribution(i, exercises.find((e) => e.id === i.exerciseId), w[n])[name] ?? 0;
    strong += sets * heavySet(i); big += sets * sizeSet(i);
  });
  return { strong: half(strong), big: half(big) };
}
export function muscleDays(b: Block, exercises: Exercise[]): MuscleDays[] {
  const n = b.days.length, by = b.days.map((d) => volume(d.rest ? [] : d.items, exercises).muscles), heavy = b.days.map((d) => heavyOn(d, exercises));
  return MUSCLES.map((name): MuscleDays => {
    const sets = by.map((m) => Math.round((m[name] ? total(m[name]!) : 0) * 10) / 10);
    return { name, sets, strong: b.days.map((d) => effective(d, exercises, name).strong), big: b.days.map((d) => effective(d, exercises, name).big), hard: heavy.map((h) => h.has(name)), next: sets.map((x, i): Link => { const j = (i + 1) % n; return n < 2 ? null : heavy[i].has(name) && heavy[j].has(name) ? 'heavy' : x >= 2 && sets[j] >= 2 ? 'light' : null; }) };
  }).filter((r) => r.sets.some((x) => x > 0));
}

/** The worse of the two overlaps of a day: with the one before and the one after. */
export type Fresh = 'heavy' | 'light' | 'fresh';
export function freshOf(r: MuscleDays, day: number): Fresh {
  const around = [r.next[(day - 1 + r.next.length) % r.next.length], r.next[day]];
  return around.includes('heavy') ? 'heavy' : around.includes('light') ? 'light' : 'fresh';
}
/** How tired muscles would be on a day by what the days next to it do, whatever the day itself holds. */
export function around(b: Block, dayId: string, muscles: readonly string[], exercises: Exercise[]): { level: Fresh; text: string } {
  const n = b.days.length, at = b.days.findIndex((d) => d.id === dayId), rows = muscleDays(b, exercises).filter((r) => muscles.includes(r.name));
  const near = n < 2 || at < 0 ? [] : ([['wczoraj', (at - 1 + n) % n], ['jutro', (at + 1) % n]] as const).filter(([, d]) => rows.some((r) => r.sets[d] >= 2));
  return {
    level: near.some(([, d]) => rows.some((r) => r.hard[d])) ? 'heavy' : near.length ? 'light' : 'fresh',
    text: near.map(([word, d]) => `${word} ${fmt(Math.max(...rows.map((r) => r.sets[d])))}`).join(', ') || 'świeży',
  };
}

export type Level = 'none' | 'low' | 'ok' | 'high';
export interface MuscleWeek { sets: number; split: Split; priority: boolean; level: Level; min: number; max: number }
export interface BlockAnalysis { weeks: Record<Muscle, MuscleWeek>; split: Split; notes: { bad: boolean; text: string }[] }

/** Weekly sets per muscle against what the aim of the plan needs. */
export function analyse(b: Block, exercises: Exercise[]): BlockAnalysis {
  const days = b.days.map((d) => (d.rest ? [] : d.items));
  const all = { split: empty(), muscles: {} as Volume['muscles'] };
  const addTo = (to: Split, from: Split) => { for (const k of Object.keys(to) as Style[]) to[k] += from[k]; };
  for (const v of days.map((d) => volume(d, exercises))) {
    addTo(all.split, v.split);
    for (const k of MUSCLES) if (v.muscles[k]) addTo(all.muscles[k] ??= empty(), v.muscles[k]);
  }
  const perWeek = 7 / Math.max(1, b.days.length);
  const used = exercises.filter((e) => days.flat().some((i) => i.exerciseId === e.id));
  const kept = keptBy(b, exercises);
  const mainOf = (ok: (r: Role) => boolean) => new Set(days.flat().flatMap((i) => {
    const e = used.find((x) => x.id === i.exerciseId);
    return e && ok(partOf(i, e, kept)) ? musclesOf(e).main : [];
  })), priority = mainOf(grows), bigger = mainOf((r) => r === 'size');
  const weeks = Object.fromEntries(MUSCLES.map((k): [Muscle, MuscleWeek] => {
    const raw = all.muscles[k] ?? empty();
    const split: Split = { strength: raw.strength * perWeek, mass: raw.mass * perWeek, endurance: raw.endurance * perWeek };
    const sets = Math.round(total(split) * 10) / 10, pri = priority.has(k);
    const [least, max] = RANGE[bigger.has(k) ? 'mass' : b.aim ?? 'both'], min = pri ? least : 3;
    return [k, { sets, split, priority: pri, min, max, level: !sets ? 'none' : sets < min ? 'low' : sets > max ? 'high' : 'ok' }];
  })) as Record<Muscle, MuscleWeek>;

  const notes: BlockAnalysis['notes'] = [];
  for (const k of MUSCLES) {
    const w = weeks[k];
    if (w.level === 'high') notes.push({ bad: true, text: `${k}: dużo, ${fmt(w.sets)} serii tygodniowo (rozsądnie do ${w.max})` });
    if (w.priority && w.level === 'low') notes.push({ bad: true, text: `${k}: za mało jak na priorytet, ${fmt(w.sets)} serii tygodniowo (minimum ${w.min})` });
  }
  const heavyMain = b.days.map((d) => heavyOn(d, exercises));
  if (days.length > 1) days.forEach((_, i) => {
    const j = (i + 1) % days.length, both = [...heavyMain[i]].filter((k) => heavyMain[j].has(k));
    if (both.length) notes.push({ bad: true, text: `Dzień ${i + 1} i ${j + 1}: ciężko dzień po dniu na ${both.join(', ').toLowerCase()}` });
  });
  b.days.forEach((d, i) => {
    const min = d.rest ? 0 : volume(d.items, exercises).minutes;
    if (min > 100) notes.push({ bad: true, text: `Dzień ${i + 1}: długa sesja, około ${min} min` });
  });
  b.days.forEach((d, n) => {
    if (d.rest) return;
    const order = d.items.filter((i) => i.role !== 'rehab'), late = order.filter((i, k) => i.key && k > 1 && order.slice(0, k).some((x) => !x.key));
    for (const i of late) notes.push({ bad: true, text: `Dzień ${n + 1}: priorytetowe „${exercises.find((e) => e.id === i.exerciseId)?.name}” jest dopiero ${order.indexOf(i) + 1}., przenieś je na początek` });
  });
  const unmarked = used.filter((e) => !musclesOf(e).main.length).map((e) => e.name);
  if (unmarked.length) notes.push({ bad: false, text: `Zaznacz mięśnie w: ${unmarked.join(', ')}` });
  if (used.length && !priority.size) notes.push({ bad: false, text: 'Żadne ćwiczenie nie rozwija siły ani masy: zaznacz, na czym się skupiasz, albo ustaw rolę' });
  return { weeks, split: all.split, notes };
}

export const methodOf = (p: Protocol): string => methodName(p);
/** Methods the exercise allows, with the current one even if it is unusual, e.g. 10–13. */
export function methodsOf(ex: Exercise | undefined, now: Protocol): string[] {
  const list = methods().filter((m) => typesOf(ex).includes(m.type)).map(methodName);
  return list.includes(methodOf(now)) ? list : [methodOf(now), ...list];
}
export function withMethod(p: Protocol, method: string): Protocol {
  const m = methods().find((x) => methodName(x) === method);
  return m ? { type: m.type, sets: p.sets, reps: m.reps ?? null, repsMax: m.repsMax ?? null, secs: m.secs ?? null } : p;
}
/** The exercise takes another kind of sets, with its rest unless the rest was set by hand. */
export function switchMethod(i: PlanItem, method: string): PlanItem {
  const protocol = withMethod(i.protocol, method), was = methodFor(i.protocol), now = methodFor(protocol);
  return { ...i, protocol, restSec: now && (!was || was.restSec === i.restSec) ? now.restSec : i.restSec };
}
