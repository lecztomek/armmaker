import type { Block, Exercise, Hand, Workout } from './types.ts';
import { isNamed, namesBack, roleOf, weights } from './analysis.ts';
import { allSeries } from './forecast.ts';
import { daysBetween, fmt, plural } from './logic.ts';
import { BACK, DIRECTIONS } from './seed.ts';
import type { LiftStatus } from './status.ts';

/** One tested lift and what makes it a weak link. Kilograms of different lifts are never compared with each other. */
export interface Link { exercise: Exercise; last: Partial<Record<Hand, number>>; date: string; goalPct: number | null; reasons: string[]; score: number; weak: boolean }

const pct = (n: number) => `${Math.round(n * 100)}%`;
const median = (v: number[]) => { const s = [...v].sort((a, b) => a - b), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };

/**
 * Weak links from tested maxes, by three things that can be compared between lifts: how far the goal is,
 * how fast the lift grows, and how much the hands differ.
 */
export function weakLinks(ws: Workout[], exercises: Exercise[], now: string): Link[] {
  const rows = allSeries(ws, exercises).filter((s) => s.kind === 'max').flatMap((s) => {
    const exercise = exercises.find((e) => e.id === s.exerciseId);
    if (!exercise || exercise.archived) return [];
    const last: Link['last'] = {};
    for (const p of s.points) Object.assign(last, p.kg);
    const goals = s.hands.flatMap((h) => (exercise.goals?.[h] && last[h] ? [last[h]! / exercise.goals[h]!] : []));
    // Growth per 30 days over the last half-year, the slower hand decides.
    const end = s.points.at(-1)!.date, recent = s.points.filter((p) => daysBetween(p.date, end) <= 180), days = daysBetween(recent[0].date, end);
    const rates = days >= 21 ? s.hands.flatMap((h) => { const v = recent.flatMap((p) => p.kg[h] ?? []); return v.length > 1 ? [((v.at(-1)! / v[0] - 1) * 30) / days] : []; }) : [];
    const gap = last.P && last.L ? 1 - Math.min(last.P, last.L) / Math.max(last.P, last.L) : 0;
    return [{ exercise, last, date: end, goalPct: goals.length ? Math.min(1, ...goals) : null, rate: rates.length ? Math.min(...rates) : null, gap }];
  });
  const best = Math.max(0, ...rows.map((r) => r.goalPct ?? 0)), withGoal = rows.filter((r) => r.goalPct != null).length;
  const links = rows.map((r): Link => {
    const reasons: string[] = [], others = rows.filter((x) => x !== r).flatMap((x) => x.rate ?? []);
    let score = 0;
    if (r.goalPct != null) {
      const behind = withGoal > 1 ? best - r.goalPct : 0;
      if (behind >= 0.05) { score += behind * 10; reasons.push(`${pct(r.goalPct)} celu, najmocniejszy kierunek ma ${pct(best)}`); }
    }
    if (r.rate != null && r.rate < -0.005) { score += 1.5; reasons.push(`spada, ${fmt(Math.round(r.rate * 1000) / 10)}% na miesiąc`); }
    else if (r.rate != null && others.length && r.rate < median(others) / 2) { score += 1.5; reasons.push(`rośnie najwolniej, ${fmt(Math.round(r.rate * 1000) / 10)}% na miesiąc, inne około ${fmt(Math.round(median(others) * 1000) / 10)}%`); }
    if (r.gap >= 0.1) { score += r.gap * 5; reasons.push(`${r.last.P! > r.last.L! ? 'lewa' : 'prawa'} słabsza o ${pct(r.gap)}`); }
    if (daysBetween(r.date, now) > 90) reasons.push(`ostatni test ${daysBetween(r.date, now)} dni temu`);
    return { exercise: r.exercise, last: r.last, date: r.date, goalPct: r.goalPct, reasons, score, weak: false };
  }).sort((a, b) => b.score - a.score || a.exercise.name.localeCompare(b.exercise.name, 'pl'));
  const dirs = [...new Set(links.filter((l) => l.score >= 0.5).map((l) => l.exercise.direction))].slice(0, 3);
  return links.map((l) => ({ ...l, weak: l.score >= 0.5 && dirs.includes(l.exercise.direction) }));
}

/** Directions the block is about. */
export const chosen = (b: Block) => DIRECTIONS.filter((d) => isNamed(b, d));
export const toggleDirection = (b: Block, dir: string) =>
  (isNamed(b, dir) ? chosen(b).filter((d) => d !== dir) : [...chosen(b), dir]).join(', ');

export interface Goal { direction: string; ok: boolean; sets: number; perWeek: number; issues: string[]; trend: 'up' | 'flat' | 'down' | null }
export interface FocusReport { goals: Goal[]; hints: string[] }

/** Does the plan do what was chosen, and was the choice a good one? */
export function focusReport(b: Block, exercises: Exercise[], links: Link[], lifts: LiftStatus[] = []): FocusReport {
  const cycle = 7 / Math.max(1, b.days.length), one = (n: number) => Math.round(n * 10) / 10;
  const used = b.days.flatMap((d, day) => {
    if (d.rest) return [];
    const w = weights(d.items);
    let place = 0;
    return d.items.flatMap((i, n) => {
      const ex = exercises.find((e) => e.id === i.exerciseId), role = roleOf(i, ex, b);
      return ex && role !== 'rehab' ? [{ day, dir: ex.direction, role, place: place++, sets: i.protocol.sets * w[n], optional: i.optional }] : [];
    });
  });
  const setsOf = (dir: string) => one(used.filter((u) => u.dir === dir).reduce((n, u) => n + u.sets, 0) * cycle);
  // Of an old „Backpressure” priority only the part the plan has exercises for.
  const has = (d: string) => used.some((u) => u.dir === d), picked = chosen(b).filter((d) => !namesBack(b) || !BACK.includes(d) || has(d) || (d === BACK[0] && !has(BACK[1])));
  const goals = picked.map((direction): Goal => {
    const mine = used.filter((u) => u.dir === direction), sets = setsOf(direction), days = new Set(mine.map((u) => u.day)).size, perWeek = one(days * cycle), issues: string[] = [];
    if (!mine.length) issues.push('nie ma żadnego ćwiczenia w planie');
    else {
      if (!mine.some((u) => u.role === 'progress')) issues.push('żadne ćwiczenie nie jest na progres');
      if (sets < 5) issues.push(`za mało serii: ${fmt(sets)} tygodniowo, celuj w 5–15`);
      if (sets > 15) issues.push(`dużo serii: ${fmt(sets)} tygodniowo, rozsądnie do 15`);
      if (days < 2 && perWeek < 1.5) issues.push('tylko raz w cyklu, lepiej 2 razy');
      if (mine.every((u) => u.place > 1)) issues.push('zawsze w dalszej części sesji, przesuń na początek');
      if (mine.every((u) => u.optional)) issues.push('tylko ćwiczenia opcjonalne');
    }
    const trends = lifts.filter((l) => exercises.find((e) => e.id === l.key.split('|')[0])?.direction === direction).map((l) => l.trend);
    return { direction, ok: !issues.length, sets, perWeek, issues, trend: trends.includes('down') ? 'down' : trends.includes('up') ? 'up' : trends.includes('flat') ? 'flat' : null };
  });

  const hints: string[] = [], weak = [...new Map(links.filter((l) => l.weak).map((l) => [l.exercise.direction, l])).values()];
  if (!picked.length) hints.push(`Zaznacz 1–3 kierunki${weak.length ? `. Z maksów wynika, że najwięcej da: ${weak.map((l) => l.exercise.direction).join(', ')}` : ''}.`);
  if (picked.length > 3) hints.push(`${plural(picked.length, 'priorytet', 'priorytety', 'priorytetów')} to za dużo naraz. Wybierz najwyżej 3, resztę zostaw na utrzymaniu.`);
  if (used.length) {
    for (const l of weak.filter((x) => !picked.includes(x.exercise.direction))) {
      const dir = l.exercise.direction;
      if (!used.some((u) => u.dir === dir)) hints.push(`${dir} to słabe ogniwo (${l.reasons[0]}), a w planie go nie ma. Dodaj chociaż utrzymanie.`);
    }
    const low = goals.filter((g) => g.sets > 0).sort((a, z) => a.sets - z.sets)[0];
    const more = low ? DIRECTIONS.filter((d) => !picked.includes(d) && setsOf(d) >= 5 && setsOf(d) > low.sets) : [];
    if (more.length) hints.push(`${low.direction} to priorytet, a ma mniej serii (${fmt(low.sets)}) niż ${more.map((d) => `${d} (${fmt(setsOf(d))})`).join(', ')}. Przenieś część serii.`);
  }
  if (picked.length && weak.length && !weak.some((l) => picked.includes(l.exercise.direction))) hints.push(`Rozważ skupienie na: ${weak.map((l) => `${l.exercise.direction} (${l.reasons[0]})`).join('; ')}.`);
  return { goals, hints };
}
