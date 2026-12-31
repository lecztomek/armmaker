import type { Block, Exercise, Hand, Workout, WorkoutItem } from './types.ts';
import { total } from './analysis.ts';
import type { Phase } from './forecast.ts';
import { monday, weekly } from './insight.ts';
import { addDays, adherence, findPrevious, fmt, handsOf, hasWeight, leastSecs, newestFirst, protocolLabel, summary, topValue, variantKey } from './logic.ts';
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

export interface LastRow { id: string; name: string; /** What was done. */ did: string; trend: 'up' | 'flat' | 'down' | null; pain: boolean;
  /** Set by set: goal reached, done with too little, not done. Empty for max tests. */ sets: SetMark[]; /** What was asked for, e.g. 3×5. */ goal: string }
export type SetMark = 'hit' | 'short' | 'none'
export interface LastTraining { word: string; grade: 'up' | 'flat' | 'down'; done: number; planned: number; minutes: number | null; rows: LastRow[] }
/** Every planned set against its repetitions or seconds; both hands have to make it. */
export function setMarks(i: WorkoutItem, planned = i.protocol.sets): SetMark[] {
  const p = i.protocol, target = p.type === 'reps' ? p.reps : p.type === 'iso' || p.type === 'over' ? leastSecs(p) : null;
  if (p.type === 'test') return [];
  const did = i.sets.filter((x) => x.done && !i.skipped).map((x): SetMark => (!target || handsOf(i.twoHanded).every((h) => (x.r[h] ?? 0) >= target) ? 'hit' : 'short'));
  return [...did, ...Array.from({ length: Math.max(0, planned - did.length) }, (): SetMark => 'none')];
}
/** Minutes from the start to the end; none when written down later, opened by mistake or left open. */
export function minutesOf(w: Workout): number | null {
  const min = !w.past && w.finishedAt ? Math.round((w.finishedAt - w.startedAt) / 60000) : 0;
  return min >= 5 && min <= 240 ? min : null;
}
/** How the last training went: how much of it was done and each exercise against the time before. */
export function lastTraining(w: Workout, ws: Workout[], exercises: Exercise[]): LastTraining {
  const old = ws.filter((x) => x.id !== w.id && x.status === 'done' && newestFirst(w, x) < 0).sort(newestFirst), a = adherence([w]);
  const did = (i: WorkoutItem) => !i.skipped && i.sets.some((x) => x.done), left = [...(w.plan ?? [])];
  const rows = w.items.flatMap((i): LastRow[] => {
    const at = left.findIndex((p) => p.exerciseId === i.exerciseId), planned = at >= 0 ? left.splice(at, 1)[0] : undefined;
    if (!did(i) && (!planned || i.optional || i.protocol.type === 'test')) return [];
    const ex = exercises.find((e) => e.id === i.exerciseId), bare = !hasWeight(i.protocol, ex), { same } = i.protocol.type === 'test' || !did(i) ? {} : findPrevious(old, w, i, ex?.perLocation ?? false);
    const moves = same ? handsOf(i.twoHanded).flatMap((h) => { const was = mark(same.item, h, bare), is = mark(i, h, bare); return was && is ? [is.score / was.score - 1] : []; }) : [];
    const pct = moves.length ? moves.reduce((n, x) => n + x, 0) / moves.length : null;
    return [{ id: i.id, name: ex?.name ?? i.name, did: did(i) ? summary(i) : 'pominięte', sets: setMarks(i, planned?.protocol.sets), goal: protocolLabel(i.protocol), trend: pct == null ? null : pct > UP ? 'up' : pct < DOWN ? 'down' : 'flat', pain: i.effort === 'pain' }];
  });
  // Taken out of the session altogether.
  for (const p of left) if (!p.optional && p.protocol.type !== 'test') rows.push({ id: p.id, name: exercises.find((e) => e.id === p.exerciseId)?.name ?? '', did: 'pominięte', sets: Array.from({ length: p.protocol.sets }, () => 'none'), goal: protocolLabel(p.protocol), trend: null, pain: false });
  const count = (t: LastRow['trend']) => rows.filter((r) => r.trend === t).length, up = count('up'), down = count('down');
  const [word, grade]: [string, LastTraining['grade']] = w.kind === 'test' ? ['Test maksów', 'flat'] : rows.some((r) => r.pain) ? ['Trening z bólem', 'down']
    : a.planned > 0 && a.done / a.planned < 0.8 ? ['Trening niepełny', 'down'] : up > down ? ['Weszło lepiej niż poprzednio', 'up'] : down > up ? ['Weszło słabiej niż poprzednio', 'down']
      : up + count('flat') > 0 ? ['Weszło tak jak poprzednio', 'flat'] : ['Trening zrobiony', 'flat'];
  return { word, grade, done: a.planned ? a.done : rows.length && w.items.reduce((n, i) => n + (i.skipped ? 0 : i.sets.filter((x) => x.done).length), 0), planned: a.planned, minutes: minutesOf(w), rows };
}

export interface TimeSpent { total: number; count: number; /** Trainings without a known time. */ unknown: number; week: number; month: number; average: number; /** Minutes for one set, breaks included. */ perSet: number; weeks: { from: string; min: number; count: number }[]; days: { title: string; min: number; count: number }[] }
/** Time in the gym: all of it, week by week and the usual length of each training. Sparrings are not timed. */
export function timeSpent(ws: Workout[], now: string, limit = 26): TimeSpent | null {
  const all = ws.filter((w) => w.status === 'done' && w.kind !== 'sparring' && w.date <= now), timed = all.flatMap((w) => { const min = minutesOf(w); return min == null ? [] : [{ w, min }]; });
  if (!timed.length) return null;
  const sum = (l: typeof timed) => l.reduce((n, x) => n + x.min, 0), total = sum(timed), sets = timed.reduce((n, { w }) => n + w.items.reduce((k, i) => k + (i.skipped ? 0 : i.sets.filter((x) => x.done).length), 0), 0);
  const last = monday(now), first = [monday(timed.map((x) => x.w.date).sort()[0]), addDays(last, -7 * (limit - 1))].sort()[1], weeks: TimeSpent['weeks'] = [];
  for (let from = first; from <= last; from = addDays(from, 7)) { const l = timed.filter((x) => monday(x.w.date) === from); weeks.push({ from, min: sum(l), count: l.length }); }
  const titles = [...new Set(timed.map((x) => x.w.title))].map((title) => { const l = timed.filter((x) => x.w.title === title); return { title, min: Math.round(sum(l) / l.length), count: l.length }; });
  return { total, count: timed.length, unknown: all.length - timed.length, week: weeks.at(-1)!.min, month: sum(timed.filter((x) => x.w.date.slice(0, 7) === now.slice(0, 7))), average: Math.round(total / timed.length), perSet: sets ? total / sets : 0, weeks, days: titles.sort((a, b) => b.count - a.count || b.min - a.min).slice(0, 8) };
}
export const hours = (min: number) => (min < 60 ? `${min} min` : `${Math.floor(min / 60)} h${min % 60 ? ` ${min % 60} min` : ''}`);
