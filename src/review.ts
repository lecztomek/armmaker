import type { Block, Exercise, Hand, Workout, WorkoutItem } from './types.ts';
import { total } from './analysis.ts';
import type { Phase } from './forecast.ts';
import { weekly } from './insight.ts';
import { addDays, fmt, handsOf, hasWeight, newestFirst, topValue, variantKey } from './logic.ts';
import { DOWN, mark, UP } from './status.ts';

export interface Move { name: string; pct: number; text: string }
export interface Review {
  from: string; to: string; trainings: number; planned: number | null; sets: number; target: number | null; sparrings: number;
  /** Maxes tested higher than ever before. */ records: string[]; up: Move[]; flat: string[]; down: Move[]; pain: string[];
}
const tag = (h: Hand) => (h === 'B' ? '' : `${h} `);

/** What a week brought, facts only: the week just ended, on Sundays the current one. Each lift against its best of the three sessions before. */
export function weekReview(ws: Workout[], blocks: Block[], exercises: Exercise[], plan: Phase[], now: string): Review | null {
  const day = new Date(`${now}T12:00:00Z`).getUTCDay(), from = addDays(now, day === 0 ? -6 : -6 - day), to = addDays(from, 6);
  const done = ws.filter((w) => w.status === 'done' && w.date <= to).sort(newestFirst), mine = done.filter((w) => w.date >= from), before = done.filter((w) => w.date < from);
  if (!mine.length) return null;
  const week = weekly(ws, blocks, exercises, plan, now).find((x) => x.from === from), b = blocks.find((x) => x.id === week?.planId);
  const out: Review = {
    from, to, trainings: mine.filter((w) => w.kind === 'training' || w.kind === 'free').length, planned: b ? Math.round((b.days.filter((d) => !d.rest).length * 7) / Math.max(1, b.days.length)) : null,
    sets: week ? total(week.split) : 0, target: week?.target ? Math.round(week.target) : null, sparrings: mine.filter((w) => w.kind === 'sparring').length, records: [], up: [], flat: [], down: [], pain: [],
  };
  const seen = new Set<string>();
  for (const w of mine) for (const i of w.items) {
    if (i.skipped || i.role === 'rehab') continue;
    const ex = exercises.find((e) => e.id === i.exerciseId), name = ex?.name ?? i.name, bare = !hasWeight(i.protocol, ex);
    if (i.effort === 'pain' && !out.pain.includes(name)) out.pain.push(name);
    const same = (list: Workout[]): WorkoutItem[] => list.filter((x) => !ex?.perLocation || x.location === w.location).flatMap((x) => x.items.filter((y) => variantKey(y) === variantKey(i) && !y.skipped));
    const key = `${variantKey(i)}|${ex?.perLocation ? w.location : ''}`;
    if (seen.has(key)) continue;
    seen.add(key);
    if (i.protocol.type === 'test') {
      const best = (list: WorkoutItem[], h: Hand) => Math.max(0, ...list.map((x) => topValue(x, h) ?? 0));
      const hands = handsOf(i.twoHanded).flatMap((h) => { const was = best(same(before), h), is = best(same(mine), h); return was && is > was ? [`${tag(h)}${fmt(was)} → ${fmt(is)}`] : []; });
      if (hands.length) out.records.push(`${name} ${hands.join(' · ')} kg`);
      continue;
    }
    const old = same(before.filter((x) => x.date >= addDays(from, -56))), top = (list: WorkoutItem[], h: Hand) => list.flatMap((x) => mark(x, h, bare) ?? []).sort((x, y) => y.score - x.score)[0];
    const hands = handsOf(i.twoHanded).flatMap((h) => { const was = top(old.filter((x) => mark(x, h, bare)).slice(0, 3), h), is = top(same(mine), h); return was && is ? [{ h, was, is, pct: is.score / was.score - 1 }] : []; });
    if (!hands.length) continue;
    const pct = hands.reduce((n, x) => n + x.pct, 0) / hands.length, far = [...hands].sort((x, y) => Math.abs(y.pct) - Math.abs(x.pct))[0], move = { name, pct, text: `${tag(far.h)}${far.was.label} → ${far.is.label}` };
    if (pct > UP) out.up.push(move); else if (pct < DOWN) out.down.push(move); else if (!out.flat.includes(name)) out.flat.push(name);
  }
  // One line for an exercise, even when done with different sets.
  const once = (list: Move[]) => list.filter((x, n) => list.findIndex((y) => y.name === x.name) === n);
  out.up = once(out.up.sort((x, y) => y.pct - x.pct)); out.down = once(out.down.sort((x, y) => x.pct - y.pct)).filter((x) => !out.up.some((y) => y.name === x.name));
  out.flat = out.flat.filter((x) => !out.up.some((y) => y.name === x) && !out.down.some((y) => y.name === x));
  return out;
}
