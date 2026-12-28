import type { Block, Exercise, Hand, Workout, WorkoutItem } from './types.ts';
import { isNamed, roleOf } from './analysis.ts';
import { addDays, blockWorkouts, changes, daysBetween, handsOf, hasWeight, newestFirst, recoveryUntil } from './logic.ts';

/** Days between tests of one lift that still tell something new; longer for lifts outside the priorities. */
const MIN_GAP = 28, CONTROL_GAP = 84, NO_BLOCK_GAP = 56;
/** A test needs two full days off that direction. */
const DAYS_FRESH = 3;
/** Working weights this much higher suggest a new max. */
const GROWTH = 0.05, MAX_GROWTH = 0.1;

export interface Target { hand: Hand; last: number; target: number }
export interface LastTest { date: string; targets: Target[]; growth: number }
export interface TestAdvice {
  exercise: Exercise; priority: boolean; level: 'due' | 'optional' | 'later'; reason: string;
  /** Best day to test: rested, or the estimated date of the next checkpoint. */
  from: string; last?: LastTest;
}

const bestKg = (items: WorkoutItem[], h: Hand) => {
  const kg = items.flatMap((i) => i.sets).filter((s) => s.done && s.r[h] === 1).map((s) => s.w[h]).filter((n) => n != null);
  return kg.length ? Math.max(...kg) : null;
};

/** Result of the last test and a realistic goal: raised as much as the working weights since then, at least one step. */
export function lastTest(ws: Workout[], ex: Exercise, exercises: Exercise[]): LastTest | undefined {
  const done = ws.filter((w) => w.status === 'done');
  const pick = (w: Workout) => w.items.filter((i) => i.exerciseId === ex.id && i.protocol.type === 'test');
  const last = done.filter((w) => handsOf(ex.twoHanded).some((h) => bestKg(pick(w), h) != null)).sort(newestFirst)[0];
  if (!last) return undefined;
  const dir = new Set(exercises.filter((e) => e.direction === ex.direction).map((e) => e.id));
  const since = done.filter((w) => w.kind !== 'test' && w.date >= last.date);
  const rises = changes(since, exercises, (i) => dir.has(i.exerciseId) && hasWeight(i.protocol))
    .filter((c) => c.sessions > 1).flatMap((c) => c.hands.filter((h) => h.unit === 'kg' && h.from > 0).map((h) => h.to / h.from - 1));
  const growth = rises.length ? rises.reduce((a, b) => a + b, 0) / rises.length : 0;
  const step = ex.step || 0.5;
  const targets = handsOf(ex.twoHanded).flatMap((hand): Target[] => {
    const kg = bestKg(pick(last), hand);
    if (kg == null) return [];
    const raised = Math.floor((kg * Math.min(MAX_GROWTH, Math.max(0, growth))) / step) * step;
    return [{ hand, last: kg, target: Math.round((kg + Math.max(step, raised)) * 1000) / 1000 }];
  });
  return { date: last.date, targets, growth };
}

export function testAdvice(ws: Workout[], block: Block | undefined, exercises: Exercise[], now: string): TestAdvice[] {
  // Directions the block develops; a priority with no exercise in the block counts too.
  const roles = (block?.days ?? []).flatMap((d) => (d.rest ? [] : d.items)).flatMap((i) => {
    const ex = exercises.find((e) => e.id === i.exerciseId);
    return ex ? [{ dir: ex.direction, role: roleOf(i, ex, block) }] : [];
  });
  const priorityDirs = new Set([
    ...roles.filter((r) => r.role === 'progress').map((r) => r.dir),
    ...exercises.map((e) => e.direction).filter((d) => isNamed(block, d) && !roles.some((r) => r.dir === d)),
  ]);

  const tested = new Map<string, LastTest>();
  for (const e of exercises) {
    const t = e.archived ? undefined : lastTest(ws, e, exercises);
    if (t) tested.set(e.id, t);
  }
  // A priority never tested: propose the lift the block trains it with.
  const untested = [...priorityDirs].filter((d) => !exercises.some((e) => tested.has(e.id) && e.direction === d))
    .flatMap((d) => {
      const item = block?.days.flatMap((x) => (x.rest ? [] : x.items)).find((i) => exercises.some((e) => hasWeight(i.protocol, e) && e.id === i.exerciseId && e.direction === d && !e.archived));
      return item ? [exercises.find((e) => e.id === item.exerciseId)!] : [];
    });

  const trained = block ? blockWorkouts(ws, block) : [];
  const perCycle = block?.days.filter((d) => !d.rest).length || 1;
  const left = block ? block.length - trained.length : 0;
  const half = block ? Math.ceil(block.length / 2) : 0;
  const start = trained.at(-1)?.date ?? block?.startedAt ?? now;
  const inTrainings = (n: number) => addDays(now, Math.ceil((Math.max(0, n) / perCycle) * (block?.days.length ?? 1)));
  const max = (...d: string[]) => d.sort().at(-1)!;
  const recovery = recoveryUntil(ws, now);

  const advise = (exercise: Exercise): TestAdvice => {
    const last = tested.get(exercise.id), priority = priorityDirs.has(exercise.direction);
    const lastWork = ws.filter((w) => w.status === 'done' && w.kind !== 'test' && w.date <= now && w.items.some((i) =>
      !i.skipped && i.sets.some((s) => s.done) && exercises.find((e) => e.id === i.exerciseId)?.direction === exercise.direction)).sort(newestFirst)[0];
    const rested = max(now, ...(lastWork ? [addDays(lastWork.date, DAYS_FRESH)] : []), ...(recovery ? [addDays(recovery, 1)] : []));
    const make = (level: TestAdvice['level'], reason: string, from = rested): TestAdvice => ({ exercise, priority, level, reason, from, last });
    if (!last) return make('due', 'Priorytet bloku bez żadnego maksa: potrzebny punkt startowy');
    const age = daysBetween(last.date, now), gain = `ciężary robocze wzrosły o ${Math.round(last.growth * 100)}% od testu`;
    const notBefore = addDays(last.date, MIN_GAP);
    if (!block) return age >= NO_BLOCK_GAP ? make('optional', `Ostatni test ${age} dni temu`) : make('later', 'Kontrolnie', addDays(last.date, NO_BLOCK_GAP));
    if (left <= 0 && age >= 14) return make(priority ? 'due' : 'optional', priority ? 'Koniec bloku: sprawdź, ile dał' : 'Koniec bloku: kontrola podtrzymania');
    if (priority) {
      if (trained.length < half && daysBetween(last.date, start) > MIN_GAP) return make('due', 'Początek bloku, a ostatni test jest stary: potrzebny punkt startowy');
      if (age >= MIN_GAP && last.growth >= GROWTH) return make('optional', `Możliwy nowy maks: ${gain}`);
      if (age >= MIN_GAP && trained.length >= half && left > perCycle) return make('optional', 'Połowa bloku: sprawdź, czy idzie w dobrą stronę');
      return trained.length < half
        ? make('later', 'Połowa bloku', max(notBefore, inTrainings(half - trained.length)))
        : make('later', 'Koniec bloku', max(addDays(last.date, 14), inTrainings(left)));
    }
    if (age >= CONTROL_GAP) return make('optional', `Kontrolnie: ostatni test ${age} dni temu`);
    return make('later', 'Koniec bloku', max(addDays(last.date, 14), inTrainings(left)));
  };
  const rank = { due: 0, optional: 1, later: 2 };
  return [...untested, ...exercises.filter((e) => tested.has(e.id))].map(advise)
    .sort((a, b) => rank[a.level] - rank[b.level] || Number(b.priority) - Number(a.priority) || a.from.localeCompare(b.from) || a.exercise.name.localeCompare(b.exercise.name, 'pl'));
}
