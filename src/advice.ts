import type { Block, Exercise, Hand, Workout, WorkoutItem } from './types.ts';
import { planSpan } from './length.ts';
import { isNamed, keptBy, partOf } from './analysis.ts';
import { addDays, blockWorkouts, changes, daysBetween, handsOf, hasWeight, isTestable, newestFirst, recoveryUntil } from './logic.ts';

/** Days between tests of one lift that still tell something new; longer for lifts outside the priorities. */
const MIN_GAP = 28, CONTROL_GAP = 84, REGULAR_GAP = 56;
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

/** Directions the plan develops: the max of each should be tested on some exercise, not always one from the plan. */
export function priorities(block: Block | undefined, exercises: Exercise[]): Set<string> {
  // Directions the block develops; a priority with no exercise in the block counts too.
  const kept = keptBy(block, exercises), roles = (block?.days ?? []).flatMap((d) => (d.rest ? [] : d.items)).flatMap((i) => {
    const ex = exercises.find((e) => e.id === i.exerciseId);
    return ex ? [{ dir: ex.direction, role: partOf(i, ex, kept) }] : [];
  });
  return new Set([
    ...roles.filter((r) => r.role === 'progress').map((r) => r.dir),
    ...exercises.map((e) => e.direction).filter((d) => isNamed(block, d) && !roles.some((r) => r.dir === d)),
  ]);
}
/** The exercises the plan tests its max on. */
export const planTests = (block: Block | undefined, exercises: Exercise[]): Exercise[] => (block?.tests ?? []).flatMap((id) => exercises.find((e) => e.id === id && !e.archived) ?? []);
/** What to set in a plan without tests: for each developed direction the exercise tested last, else one marked for tests. */
export function guessTests(ws: Workout[], block: Block, exercises: Exercise[]): Exercise[] {
  const last = (e: Exercise) => ws.filter((w) => w.kind === 'test' && w.status === 'done' && w.items.some((i) => i.exerciseId === e.id)).map((w) => w.date).sort().at(-1) ?? '';
  return [...priorities(block, exercises)].flatMap((d) => exercises.filter((e) => !e.archived && e.direction === d && isTestable(e, ws)).sort((a, b) => last(b).localeCompare(last(a)))[0] ?? []);
}
/** Developed directions without a test in the plan. */
export const uncovered = (block: Block, exercises: Exercise[]): string[] => { const dirs = planTests(block, exercises).map((e) => e.direction); return [...priorities(block, exercises)].filter((d) => d && !dirs.includes(d)); };
export function testAdvice(ws: Workout[], block: Block | undefined, exercises: Exercise[], now: string): TestAdvice[] {
  const priorityDirs = priorities(block, exercises), own = planTests(block, exercises), fit = own.length ? own : exercises.filter((e) => !e.archived && isTestable(e, ws));
  const tested = new Map<string, LastTest>();
  for (const e of fit) {
    const t = lastTest(ws, e, exercises);
    if (t) tested.set(e.id, t);
  }
  // A priority never tested: propose what the user marked for tests in that direction.
  const untested = own.length ? own.filter((e) => !tested.has(e.id)) : [...priorityDirs].filter((d) => !fit.some((e) => tested.has(e.id) && e.direction === d)).flatMap((d) => fit.find((e) => e.direction === d) ?? []);

  const trained = block ? blockWorkouts(ws, block) : [];
  const start = trained.at(-1)?.date ?? block?.startedAt ?? now;
  const max = (...d: string[]) => d.sort().at(-1)!;
  const recovery = recoveryUntil(ws, now);

  const advise = (exercise: Exercise): TestAdvice => {
    const last = tested.get(exercise.id), priority = own.length > 0 || priorityDirs.has(exercise.direction);
    const lastWork = ws.filter((w) => w.status === 'done' && w.kind !== 'test' && w.date <= now && (w.kind === 'sparring' || w.items.some((i) =>
      !i.skipped && i.sets.some((s) => s.done) && exercises.find((e) => e.id === i.exerciseId)?.direction === exercise.direction))).sort(newestFirst)[0]; // a sparring tires every direction
    const rested = max(now, ...(lastWork ? [addDays(lastWork.date, DAYS_FRESH)] : []), ...(recovery ? [addDays(recovery, 1)] : []));
    const make = (level: TestAdvice['level'], reason: string, from = rested): TestAdvice => ({ exercise, priority, level, reason, from, last });
    if (!last) return make('due', own.length ? 'Test tego planu, a nie ma jeszcze maksa: potrzebny punkt startowy' : 'Priorytet planu bez żadnego maksa: potrzebny punkt startowy');
    const age = daysBetween(last.date, now), gain = `ciężary robocze wzrosły o ${Math.round(last.growth * 100)}% od testu`;
    if (!block) return age >= REGULAR_GAP ? make('optional', `Ostatni test ${age} dni temu`) : make('later', 'Kontrolnie', addDays(last.date, REGULAR_GAP));
    if (priority) {
      const span = planSpan(ws, block, now);
      if (block.weeks && span && span.left < 7 && age >= 14) return make('due', 'Koniec planu: sprawdź, co dał');
      if (daysBetween(last.date, start) > MIN_GAP) return make('due', 'Nowy plan, a ostatni test jest stary: potrzebny punkt startowy');
      if (age >= REGULAR_GAP) return make('due', `Ostatni test ${Math.floor(age / 7)} tyg. temu: sprawdź, ile daje plan`);
      if (age >= MIN_GAP && last.growth >= GROWTH) return make('optional', `Możliwy nowy maks: ${gain}`);
      return make('later', 'Po 8 tygodniach od testu', addDays(last.date, REGULAR_GAP));
    }
    if (age >= CONTROL_GAP) return make('optional', `Kontrolnie: ostatni test ${age} dni temu`);
    return make('later', 'Kontrolnie', addDays(last.date, CONTROL_GAP));
  };
  const rank = { due: 0, optional: 1, later: 2 };
  return [...untested, ...exercises.filter((e) => tested.has(e.id))].map(advise)
    .sort((a, b) => rank[a.level] - rank[b.level] || Number(b.priority) - Number(a.priority) || a.from.localeCompare(b.from) || a.exercise.name.localeCompare(b.exercise.name, 'pl'));
}
