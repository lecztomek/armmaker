import type { Block, Exercise, PlanItem, Role } from './types.ts';
import { fmt, warmupOf } from './logic.ts';

/** Column order of the plan table: hand and forearm first, then arm and trunk. */
export const MUSCLES = ['Pronatory', 'Zginacze nadgarstka', 'Zginacze palców', 'Prostowniki nadgarstka', 'Ramienno-promieniowy', 'Biceps / ramienny', 'Triceps', 'Rotatory wewn.', 'Klatka', 'Plecy', 'Tył barku / rot. zewn.'] as const;
export type Muscle = (typeof MUSCLES)[number];
export interface MuscleSet { main: Muscle[]; secondary: Muscle[] }

const m = (main: Muscle[], secondary: Muscle[] = []): MuscleSet => ({ main, secondary });
const BY_DIRECTION: Record<string, MuscleSet> = {
  Pronacja: m(['Pronatory'], ['Ramienno-promieniowy']),
  Cup: m(['Zginacze nadgarstka'], ['Zginacze palców']),
  Backpressure: m(['Plecy', 'Ramienno-promieniowy'], ['Biceps / ramienny', 'Prostowniki nadgarstka']),
  'Side pressure': m(['Rotatory wewn.', 'Klatka'], ['Zginacze nadgarstka']),
  Riser: m(['Prostowniki nadgarstka'], ['Ramienno-promieniowy']),
  'Palce / ścisk': m(['Zginacze palców'], ['Zginacze nadgarstka']),
  'Plecy / drag': m(['Plecy'], ['Biceps / ramienny', 'Tył barku / rot. zewn.']),
};
const BY_ID: Record<string, MuscleSet> = {
  hammer: m(['Ramienno-promieniowy', 'Biceps / ramienny'], ['Prostowniki nadgarstka']),
  facepull: m(['Tył barku / rot. zewn.'], ['Plecy']),
  internal: m(['Rotatory wewn.'], ['Klatka']),
};
/** What the user marked, else a default from the exercise or its direction. */
export function musclesOf(ex: Pick<Exercise, 'id' | 'direction' | 'main' | 'secondary'>): MuscleSet {
  if (ex.main || ex.secondary) return { main: (ex.main ?? []) as Muscle[], secondary: (ex.secondary ?? []) as Muscle[] };
  return BY_ID[ex.id] ?? BY_DIRECTION[ex.direction] ?? m([]);
}

export type Style = 'strength' | 'mass' | 'endurance';
export const STYLE_NAME: Record<Style, string> = { strength: 'siła', mass: 'masa', endurance: 'wytrzymałość' };
/** By reps (≤5, 6–15, more) or by time under tension (≤12 s, ≤45 s, more). */
export function styleOf(i: PlanItem): Style {
  const p = i.protocol;
  if (p.type === 'free') return 'endurance';
  if (p.type === 'iso' || p.type === 'over') return (p.secs ?? 10) <= 12 ? 'strength' : (p.secs ?? 10) <= 45 ? 'mass' : 'endurance';
  const reps = p.type === 'max' ? i.progression?.goal ?? 10 : p.repsMax ? ((p.reps ?? p.repsMax) + p.repsMax) / 2 : p.reps ?? 5;
  return reps <= 5 ? 'strength' : reps <= 15 ? 'mass' : 'endurance';
}

export type Split = Record<Style, number>;
const empty = (): Split => ({ strength: 0, mass: 0, endurance: 0 });
export const total = (s: Split) => s.strength + s.mass + s.endurance;
export function character(s: Split): string {
  const t = total(s);
  if (!t) return '';
  const top = (Object.keys(s) as Style[]).sort((a, b) => s[b] - s[a])[0];
  return s[top] / t >= 0.65 ? { strength: 'siłowo', mass: 'na masę', endurance: 'lekko / wytrzymałość' }[top] : 'mieszanie';
}

/** Working sets one exercise gives each muscle: full for the main ones, half for the secondary. */
export function contribution(i: PlanItem, ex: Exercise | undefined): Partial<Record<Muscle, number>> {
  if (!ex || i.role === 'rehab') return {};
  const { main, secondary } = musclesOf(ex);
  return Object.fromEntries([...secondary.map((x) => [x, i.protocol.sets / 2]), ...main.map((x) => [x, i.protocol.sets])]);
}
export interface Volume { sets: number; minutes: number; split: Split; muscles: Partial<Record<Muscle, Split>> }
export function volume(items: PlanItem[], exercises: Exercise[]): Volume {
  const v: Volume = { sets: 0, minutes: 0, split: empty(), muscles: {} };
  let secs = 0;
  for (const i of items) {
    const style = styleOf(i);
    if (i.role !== 'rehab') {
      v.sets += i.protocol.sets;
      v.split[style] += i.protocol.sets;
    }
    secs += i.protocol.sets * (i.restSec + 45) + warmupOf(i).length * 60;
    for (const [k, n] of Object.entries(contribution(i, exercises.find((e) => e.id === i.exerciseId)))) (v.muscles[k as Muscle] ??= empty())[style] += n;
  }
  v.minutes = Math.round(secs / 300) * 5;
  return v;
}

/** Directions named in the block's priorities. */
export const isNamed = (b: Block | undefined, direction: string) =>
  direction.toLowerCase().split(' / ').some((p) => (b?.priorities.toLowerCase() ?? '').includes(p));

export const ROLES: [Role, string][] = [['progress', 'Progres'], ['maintain', 'Utrzymanie'], ['rehab', 'Rehab']];
/** Set by hand, else progress for the block's priorities and maintenance for the rest. Without priorities all is progress. */
export function roleOf(i: PlanItem, direction: string | undefined, b: Block | undefined): Role {
  return i.role ?? (!b?.priorities.trim() || (direction && isNamed(b, direction)) ? 'progress' : 'maintain');
}

export type Level = 'none' | 'low' | 'ok' | 'high';
export interface MuscleWeek { sets: number; split: Split; priority: boolean; level: Level; min: number; max: number }
export interface BlockAnalysis { weeks: Record<Muscle, MuscleWeek>; split: Split; notes: { bad: boolean; text: string }[] }

/** Weekly sets per muscle. Heavy work needs fewer sets than work for size, so the limits follow the character. */
export function analyse(b: Block, exercises: Exercise[]): BlockAnalysis {
  const days = b.days.map((d) => (d.rest ? [] : d.items));
  const all = volume(days.flat(), exercises), perWeek = 7 / Math.max(1, b.days.length);
  const used = exercises.filter((e) => days.flat().some((i) => i.exerciseId === e.id));
  const priority = new Set(days.flat().flatMap((i) => {
    const e = used.find((x) => x.id === i.exerciseId);
    return e && roleOf(i, e.direction, b) === 'progress' ? musclesOf(e).main : [];
  }));
  const weeks = Object.fromEntries(MUSCLES.map((k): [Muscle, MuscleWeek] => {
    const raw = all.muscles[k] ?? empty();
    const split: Split = { strength: raw.strength * perWeek, mass: raw.mass * perWeek, endurance: raw.endurance * perWeek };
    const sets = Math.round(total(split) * 10) / 10, heavy = split.strength >= total(split) / 2, pri = priority.has(k);
    const min = pri ? (heavy ? 5 : 10) : 3, max = heavy ? 15 : 20;
    return [k, { sets, split, priority: pri, min, max, level: !sets ? 'none' : sets < min ? 'low' : sets > max ? 'high' : 'ok' }];
  })) as Record<Muscle, MuscleWeek>;

  const notes: BlockAnalysis['notes'] = [];
  for (const k of MUSCLES) {
    const w = weeks[k];
    if (w.level === 'high') notes.push({ bad: true, text: `${k}: dużo, ${fmt(w.sets)} serii tygodniowo (rozsądnie do ${w.max})` });
    if (w.priority && w.level === 'low') notes.push({ bad: true, text: `${k}: za mało jak na priorytet, ${fmt(w.sets)} serii tygodniowo (minimum ${w.min})` });
  }
  const heavyMain = days.map((items) => new Set(items.filter((i) => i.role !== 'rehab' && styleOf(i) === 'strength' && i.protocol.sets >= 3)
    .flatMap((i) => { const e = exercises.find((x) => x.id === i.exerciseId); return e ? musclesOf(e).main : []; })));
  if (days.length > 1) days.forEach((_, i) => {
    const j = (i + 1) % days.length, both = [...heavyMain[i]].filter((k) => heavyMain[j].has(k));
    if (both.length) notes.push({ bad: true, text: `Dzień ${i + 1} i ${j + 1}: ciężko dzień po dniu na ${both.join(', ').toLowerCase()}` });
  });
  b.days.forEach((d, i) => {
    const min = d.rest ? 0 : volume(d.items, exercises).minutes;
    if (min > 100) notes.push({ bad: true, text: `Dzień ${i + 1}: długa sesja, około ${min} min` });
  });
  const unmarked = used.filter((e) => !musclesOf(e).main.length).map((e) => e.name);
  if (unmarked.length) notes.push({ bad: false, text: `Zaznacz mięśnie w: ${unmarked.join(', ')}` });
  if (used.length && !priority.size) notes.push({ bad: false, text: 'Żadne ćwiczenie nie jest na progres: ustaw rolę albo wpisz priorytety bloku' });
  return { weeks, split: all.split, notes };
}

/** "5", "10-13" for reps; plain number for seconds. */
export function parseTarget(s: string): { a: number; b: number | null } | null {
  const x = /^\s*(\d{1,4})\s*(?:[-–]\s*(\d{1,4})\s*)?$/.exec(s);
  return x && Number(x[1]) > 0 ? { a: Number(x[1]), b: x[2] && Number(x[2]) > Number(x[1]) ? Number(x[2]) : null } : null;
}
