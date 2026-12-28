import type { Method, Protocol } from './types.ts';

/** What is done in each set; how many sets is a separate choice. */
export const methodName = (p: Omit<Protocol, 'sets'>): string =>
  p.type === 'free' ? 'Same serie' : p.type === 'max' ? 'MAX' : p.type === 'iso' ? `Iso${p.secs ?? '?'}` : p.type === 'over' ? `Ch${p.secs ?? '?'}` : `${p.reps ?? '?'}${p.repsMax ? `–${p.repsMax}` : ''}`;

const reps = (id: string, n: number, repsMax: number | null, restSec: number, pct: number): Method => ({ id, type: 'reps', reps: n, repsMax, secs: null, restSec, pct });
/** Kinds of sets everybody starts with; the user changes them in the settings. */
export const DEFAULT_METHODS: Method[] = [
  reps('r5', 5, null, 180, 80), reps('r8', 8, null, 150, 70), reps('r10', 10, null, 120, 65), reps('r812', 8, 12, 120, 65),
  { id: 'max', type: 'max', reps: null, repsMax: null, secs: null, restSec: 120, pct: 70, progression: { on: true, kind: 'weight', step: 0.5, pct: 2.5, sessions: 1, goal: 10 } },
  { id: 'iso10', type: 'iso', reps: null, repsMax: null, secs: 10, restSec: 120, pct: 75 },
  { id: 'ch10', type: 'over', reps: null, repsMax: null, secs: 10, restSec: 120, pct: null },
  { id: 'free', type: 'free', reps: null, repsMax: null, secs: null, restSec: 90, pct: null },
];
let list = DEFAULT_METHODS;
/** The store puts the user's own list here, so plans and trainings follow the settings without passing them around. */
export const setMethods = (own?: Method[] | null) => { list = own?.length ? own : DEFAULT_METHODS; };
export const methods = (): Method[] => list;
export const methodFor = (p: Omit<Protocol, 'sets'>): Method | undefined => list.find((m) => methodName(m) === methodName(p));
