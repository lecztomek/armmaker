import type { Block, Exercise } from './types.ts';
import { grows, isNamed, namesBack, roleOf, weights } from './analysis.ts';
import { fmt, plural } from './logic.ts';
import { BACK, DIRECTIONS } from './seed.ts';
import type { LiftStatus } from './status.ts';

/** Directions the block is about. */
export const chosen = (b: Block) => DIRECTIONS.filter((d) => isNamed(b, d));
export const toggleDirection = (b: Block, dir: string) =>
  (isNamed(b, dir) ? chosen(b).filter((d) => d !== dir) : [...chosen(b), dir]).join(', ');

export interface Goal { direction: string; ok: boolean; sets: number; perWeek: number; issues: string[]; trend: 'up' | 'flat' | 'down' | null }
export interface FocusReport { goals: Goal[]; hints: string[] }

/** Does the plan do what was chosen? How much and how often is judged in rating.ts. */
export function focusReport(b: Block, exercises: Exercise[], lifts: LiftStatus[] = []): FocusReport {
  const cycle = 7 / Math.max(1, b.days.length), one = (n: number) => Math.round(n * 10) / 10;
  const used = b.days.flatMap((d, day) => {
    if (d.rest) return [];
    const w = weights(d.items);
    return d.items.flatMap((i, n) => {
      const ex = exercises.find((e) => e.id === i.exerciseId), role = roleOf(i, ex, b);
      return ex && role !== 'rehab' ? [{ day, dir: ex.direction, role, sets: i.protocol.sets * w[n], optional: i.optional }] : [];
    });
  });
  const setsOf = (dir: string) => one(used.filter((u) => u.dir === dir).reduce((n, u) => n + u.sets, 0) * cycle);
  // Of an old „Backpressure” priority only the part the plan has exercises for.
  const has = (d: string) => used.some((u) => u.dir === d), picked = chosen(b).filter((d) => !namesBack(b) || !BACK.includes(d) || has(d) || (d === BACK[0] && !has(BACK[1])));
  const goals = picked.map((direction): Goal => {
    const mine = used.filter((u) => u.dir === direction), sets = setsOf(direction), days = new Set(mine.map((u) => u.day)).size, perWeek = one(days * cycle), issues: string[] = [];
    if (!mine.length) issues.push('nie ma żadnego ćwiczenia w planie');
    else {
      if (!mine.some((u) => grows(u.role))) issues.push('żadne ćwiczenie nie ma roli „Siła” ani „Hipertrofia”');
      if (mine.every((u) => u.optional)) issues.push('tylko ćwiczenia opcjonalne');
    }
    const trends = lifts.filter((l) => exercises.find((e) => e.id === l.key.split('|')[0])?.direction === direction).map((l) => l.trend);
    return { direction, ok: !issues.length, sets, perWeek, issues, trend: trends.includes('down') ? 'down' : trends.includes('up') ? 'up' : trends.includes('flat') ? 'flat' : null };
  });

  const hints: string[] = [];
  if (!picked.length) hints.push('Zaznacz 1–3 kierunki.');
  if (picked.length > 3) hints.push(`${plural(picked.length, 'priorytet', 'priorytety', 'priorytetów')} to za dużo naraz. Wybierz najwyżej 3, resztę zostaw na utrzymaniu.`);
  if (used.length) {
    const low = goals.filter((g) => g.sets > 0).sort((a, z) => a.sets - z.sets)[0];
    const more = low ? DIRECTIONS.filter((d) => !picked.includes(d) && setsOf(d) >= 5 && setsOf(d) > low.sets) : [];
    if (more.length) hints.push(`${low.direction} to priorytet, a ma mniej serii (${fmt(low.sets)}) niż ${more.map((d) => `${d} (${fmt(setsOf(d))})`).join(', ')}. Przenieś część serii.`);
  }
  return { goals, hints };
}
