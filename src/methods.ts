import type { Method, Preset, Progression, Protocol } from './types.ts';

/** What is done in each set; how many sets is a separate choice. */
export const methodName = (p: Omit<Protocol, 'sets'>): string =>
  p.type === 'free' ? 'Same serie' : p.type === 'max' ? 'MAX' : p.type === 'iso' ? `Iso${p.secs ?? '?'}` : p.type === 'over' ? `Ch${p.secs ?? '?'}` : `${p.reps ?? '?'}${p.repsMax ? `–${p.repsMax}` : ''}`;

const reps = (id: string, n: number, repsMax: number | null, restSec: number, pct: number): Method => ({ id, type: 'reps', reps: n, repsMax, secs: null, restSec, pct });
/** Kinds of sets everybody starts with; the user changes them in the settings. */
export const DEFAULT_METHODS: Method[] = [
  reps('r5', 5, null, 180, 80), reps('r8', 8, null, 150, 70), reps('r10', 10, null, 120, 65), reps('r812', 8, 12, 120, 65),
  { id: 'max', type: 'max', reps: null, repsMax: null, secs: null, restSec: 120, pct: 70 },
  { id: 'iso10', type: 'iso', reps: null, repsMax: null, secs: 10, restSec: 120, pct: 75 },
  { id: 'ch10', type: 'over', reps: null, repsMax: null, secs: 10, restSec: 120, pct: null },
  { id: 'free', type: 'free', reps: null, repsMax: null, secs: null, restSec: 90, pct: null },
];
let list = DEFAULT_METHODS;
/** The store puts the user's own list here, so plans and trainings follow the settings without passing them around. */
export const setMethods = (own?: Method[] | null) => { list = own?.length ? own : DEFAULT_METHODS; };
export const methods = (): Method[] => list;
export const methodFor = (p: Omit<Protocol, 'sets'>): Method | undefined => list.find((m) => methodName(m) === methodName(p));

/** Repetitions of MAX sets after which weight grows. */
export const goalOf = (m?: Method): number => m?.goal || (m?.progression?.kind !== 'reps' && m?.progression?.goal) || 10;
/** Repetitions the step with more weight starts from; as many as before: there is nothing to take off. */
export const fewer = (base: number, g: Progression): number => Math.min(base, Math.max(2, base - Math.max(1, g.by ?? 2)));
const rule = (r: Partial<Progression>): Progression => ({ on: true, kind: 'weight', step: 0.5, pct: 2.5, sessions: 1, goal: null, ...r });
/** Ready progressions to pick from; the first one of a kind is the usual one for sets that grow this way. */
export const DEFAULT_PRESETS: Preset[] = [
  { id: 'classic', name: 'Klasyczna', rule: rule({ goal: 10 }) },
  { id: 'careful', name: 'Klasyczna z oceną', rule: rule({ goal: 10, spare: true }) },
  { id: 'slow', name: 'Klasyczna wolna', rule: rule({ goal: 10, pct: null, step: 0.5, sessions: 2 }) },
  { id: 'double', name: 'Powtórzenia, potem ciężar', rule: rule({ kind: 'double' }) },
  { id: 'sets', name: 'Serie, potem ciężar', rule: rule({ kind: 'sets', goal: 5 }) },
  { id: 'heavy', name: 'Ciężej od mniejszej liczby powtórzeń', rule: rule({ kind: 'heavy', by: 2 }) },
  { id: 'hold', name: 'Czas, potem ciężar', rule: rule({ kind: 'hold', by: 2 }) },
  { id: 'feel', name: 'Jak ciężko poszło', rule: rule({ kind: 'feel' }) },
  { id: 'reps', name: 'Więcej powtórzeń', rule: rule({ kind: 'reps', step: 1, pct: null }) },
  { id: 'time', name: 'Dłuższe trzymanie', rule: rule({ kind: 'time', step: 5, pct: null }) },
];
let ready = DEFAULT_PRESETS;
/** What was on the first lists, before new ones came. */
const FIRST = ['classic', 'careful', 'slow', 'double', 'sets', 'feel', 'reps', 'time'];
/** An own list also gets ready progressions that came after it was saved, but not those taken off it. */
/** Holds used to go up to 15 s by default. A list saved then has it word for word. */
const renewed = (p: Preset): Preset => (p.id === 'hold' && p.rule.goal === 15 && p.rule.by === 2 ? { ...p, rule: { ...p.rule, goal: null } } : p);
export const setPresets = (own?: Preset[] | null, offered: string[] = FIRST) => { ready = own?.length ? [...own.map(renewed), ...DEFAULT_PRESETS.filter((p) => !offered.includes(p.id) && !own.some((x) => x.id === p.id))] : DEFAULT_PRESETS; };
export const presets = (): Preset[] => ready;
const same = (a: Progression, b: Progression) =>
  a.kind === b.kind && (a.pct ?? 0) === (b.pct ?? 0) && (!!a.pct || a.step === b.step) && (a.round || 0.5) === (b.round || 0.5) && a.sessions === b.sessions && !!a.spare === !!b.spare && (a.goal ?? null) === (b.goal ?? null) && (a.by ?? null) === (b.by ?? null);
/** A rule picked from the list follows the list; one set by hand before the list existed is recognized when it says the same. */
export function current(g: Progression): Progression {
  const p = g.preset ? ready.find((x) => x.id === g.preset) : ready.find((x) => same(g.kind === 'weight' && g.goal == null ? { ...g, goal: x.rule.goal } : g, x.rule));
  if (p) return { ...p.rule, on: g.on, preset: p.id };
  const { preset: _, ...own } = g;
  return own;
}
