import type { Block, Day, Exercise, Hand, PerHand, PlanItem, Progression, Protocol, SetLog, WarmupStep, Workout, WorkoutItem } from './types.ts';

export const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

export function toISO(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
export const today = () => toISO(new Date());
export const daysBetween = (a: string, b: string) => Math.round((Date.parse(b) - Date.parse(a)) / 86400000);

export const fmt = (n: number | null | undefined) => (n == null ? '–' : String(Math.round(n * 1000) / 1000).replace('.', ','));
export function parseNum(s: string): number | null {
  const t = s.trim().replace(',', '.');
  return /^\d+(\.\d*)?$|^\.\d+$/.test(t) ? Number(t) : null;
}
export const fmtDate = (iso: string) => iso.split('-').reverse().join('.');
export function plural(n: number, one: string, few: string, many: string) {
  const d = n % 10, h = n % 100;
  return `${n} ${n === 1 ? one : d >= 2 && d <= 4 && (h < 12 || h > 14) ? few : many}`;
}

export function protocolLabel(p: Protocol): string {
  switch (p.type) {
    case 'reps': return `${p.sets}×${p.reps ?? '?'}${p.repsMax ? `–${p.repsMax}` : ''}`;
    case 'max': return `${p.sets}×MAX`;
    case 'iso': return `${p.sets}×${p.secs ?? '?'} s`;
    case 'over': return `${p.sets > 1 ? `${p.sets}×` : ''}Ch${p.secs ?? '?'}`;
    case 'free': return plural(p.sets, 'seria', 'serie', 'serii');
    case 'test': return 'test maksa';
  }
}
export const hasWeight = (p: Protocol) => p.type !== 'over' && p.type !== 'free';
export const isTimed = (p: Protocol) => p.type === 'iso' || p.type === 'over';
export const handsOf = (twoHanded: boolean): Hand[] => (twoHanded ? ['B'] : ['P', 'L']);

/** Results are comparable when the exercise, the intensity and the protocol target are the same. */
export const variantKey = (i: PlanItem) =>
  [i.exerciseId, i.intensity.trim().toLowerCase(), i.protocol.type, i.protocol.reps ?? '', i.protocol.repsMax ?? '', i.protocol.secs ?? ''].join('|');

/**
 * The next day to train. Planned rest days pass by themselves: each calendar day without
 * training since the last workout uses up one of them. Extra days off never move the cycle.
 */
export function nextDay(days: Day[], pos: number, lastDate: string | null, now: string): number {
  if (!days.length) return 0;
  let i = ((pos % days.length) + days.length) % days.length;
  let free = lastDate ? daysBetween(lastDate, now) - 1 : 0;
  while (days[i].rest && free > 0) {
    i = (i + 1) % days.length;
    free--;
  }
  return i;
}
export function nextTrainingDay(days: Day[], from: number): number {
  for (let n = 0; n < days.length; n++) {
    const i = (from + n) % days.length;
    if (!days[i].rest) return i;
  }
  return -1;
}

export const newestFirst = (a: Workout, b: Workout) => b.date.localeCompare(a.date) || b.startedAt - a.startedAt;
export const blockWorkouts = (ws: Workout[], b: Block, kind: Workout['kind'] = 'training') =>
  ws.filter((w) => w.blockId === b.id && w.kind === kind && w.status === 'done').sort(newestFirst);

export function addDays(iso: string, n: number): string {
  const d = new Date(`${iso}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}
/** Last day of rest after a sparring, or null when it is over or training has already resumed. */
export function recoveryUntil(ws: Workout[], now: string): string | null {
  const done = ws.filter((w) => w.status === 'done' && w.date <= now);
  const sparring = done.filter((w) => w.kind === 'sparring').sort(newestFirst)[0];
  if (!sparring || !sparring.recoveryDays || done.some((w) => w.kind !== 'sparring' && w.date > sparring.date)) return null;
  const until = addDays(sparring.date, sparring.recoveryDays);
  return now <= until ? until : null;
}
/** The plan of an exercise as it was last done, or as the block has it. */
export function usualPlan(ws: Workout[], block: Block | undefined, exerciseId: string): PlanItem | undefined {
  const is = (i: PlanItem) => i.exerciseId === exerciseId && i.protocol.type !== 'test';
  const used = [...ws].sort(newestFirst).flatMap((w) => w.items).find(is);
  const p = used ?? block?.days.flatMap((d) => d.items).find(is);
  return p && { id: p.id, exerciseId, protocol: p.protocol, restSec: p.restSec, optional: false, intensity: p.intensity, note: p.note, progression: p.progression, warmup: p.warmup, role: p.role };
}

export interface Previous { workout: Workout; item: WorkoutItem }
const hasResult = (i: WorkoutItem) => !i.skipped && i.sets.some((s) => s.done);

/** Last comparable result, and the last one from elsewhere (other place or protocol) for reference only. */
export function findPrevious(ws: Workout[], cur: Workout, item: WorkoutItem, perLocation: boolean): { same?: Previous; other?: Previous } {
  const out: { same?: Previous; other?: Previous } = {};
  const key = variantKey(item);
  const older = ws.filter((w) => w.id !== cur.id && w.status === 'done' && newestFirst(cur, w) < 0).sort(newestFirst);
  for (const w of older) {
    for (const it of w.items) {
      if (it.exerciseId !== item.exerciseId || !hasResult(it)) continue;
      if (variantKey(it) === key && (!perLocation || w.location === cur.location)) return { ...out, same: { workout: w, item: it } };
      if (it.protocol.type !== 'test') out.other ??= { workout: w, item: it };
    }
  }
  return out;
}

export function lastWeights(item: WorkoutItem): PerHand {
  return [...item.sets].reverse().find((s) => s.done)?.w ?? item.w;
}

export function newSet(p: Protocol, twoHanded: boolean): SetLog {
  const target = p.type === 'reps' ? p.reps ?? null : isTimed(p) ? p.secs ?? null : null;
  return { done: false, w: {}, r: Object.fromEntries(handsOf(twoHanded).map((h) => [h, target])) };
}
export function makeItem(plan: PlanItem, ex: Exercise): WorkoutItem {
  return {
    ...plan, id: uid(), protocol: { ...plan.protocol }, name: ex.name, twoHanded: ex.twoHanded, skipped: false, log: '', w: {},
    sets: Array.from({ length: Math.max(1, plan.protocol.sets) }, () => newSet(plan.protocol, ex.twoHanded)),
  };
}
/** Weights from the last comparable session; items already started are left alone. */
export function prefill(w: Workout, all: Workout[], exercises: Exercise[]): Workout {
  return {
    ...w,
    items: w.items.map((it) => {
      if (it.protocol.type === 'test' || it.sets.some((s) => s.done)) return it;
      const perLoc = exercises.find((e) => e.id === it.exerciseId)?.perLocation ?? false;
      const { same } = findPrevious(all, w, it, perLoc);
      return { ...it, w: same ? { ...lastWeights(same.item) } : {} };
    }),
  };
}

export function summary(item: WorkoutItem): string {
  const done = item.sets.filter((s) => s.done);
  if (item.skipped || !done.length) return 'pominięte';
  if (item.protocol.type === 'free') return plural(done.length, 'seria', 'serie', 'serii');
  const unit = isTimed(item.protocol) ? ' s' : '';
  return handsOf(item.twoHanded).map((h) => {
    const pre = h === 'B' ? '' : `${h} `;
    if (item.protocol.type === 'test') {
      const tries = done.filter((s) => s.w[h] != null && s.r[h] != null).map((s) => `${fmt(s.w[h])}${s.r[h] ? '✓' : '✗'}`);
      return pre + (tries.join(' ') || '–');
    }
    // Group consecutive sets done with the same weight.
    const groups: { w: number | null; r: string[] }[] = [];
    for (const s of done) {
      const w = s.w[h] ?? null;
      if (!groups.length || groups[groups.length - 1].w !== w) groups.push({ w, r: [] });
      groups[groups.length - 1].r.push(fmt(s.r[h]));
    }
    return pre + groups.map((g) => (g.w == null ? '' : `${fmt(g.w)} kg × `) + g.r.join('/') + unit).join(', ');
  }).join(' · ');
}

export interface Best { kg: number; date: string; location: string }
export interface RecordRow { exerciseId: string; name: string; location: string; best: Partial<Record<Hand, Best>>; tests: number }
/** Best successful test attempt per exercise and hand; per location when weights are not comparable. */
export function records(ws: Workout[], exercises: Exercise[]): RecordRow[] {
  const rows = new Map<string, RecordRow>();
  for (const w of ws) {
    if (w.status !== 'done') continue;
    for (const it of w.items) {
      if (it.protocol.type !== 'test' || !hasResult(it)) continue;
      const ex = exercises.find((e) => e.id === it.exerciseId);
      const location = ex?.perLocation ? w.location : '';
      const key = `${it.exerciseId}|${location}`;
      const row = rows.get(key) ?? { exerciseId: it.exerciseId, name: ex?.name ?? it.name, location, best: {}, tests: 0 };
      row.tests++;
      for (const s of it.sets) for (const h of handsOf(it.twoHanded)) {
        const kg = s.w[h];
        if (!s.done || s.r[h] !== 1 || kg == null) continue;
        const b = row.best[h];
        if (!b || kg > b.kg || (kg === b.kg && w.date < b.date)) row.best[h] = { kg, date: w.date, location: w.location };
      }
      rows.set(key, row);
    }
  }
  return [...rows.values()].sort((a, b) => a.name.localeCompare(b.name, 'pl') || a.location.localeCompare(b.location, 'pl'));
}

export const DEFAULT_WARMUP: WarmupStep[] = [{ pct: 50, reps: 5 }, { pct: 70, reps: 3 }, { pct: 85, reps: 2 }];
export const warmupOf = (item: PlanItem): WarmupStep[] =>
  (hasWeight(item.protocol) && item.protocol.type !== 'test' ? item.warmup ?? DEFAULT_WARMUP : []);
/** Warm-up weight rounded to the exercise's step. */
export function warmupKg(kg: number, pct: number, step: number): number {
  const s = step > 0 ? step : 0.5;
  return Math.round(Math.round((kg * pct) / 100 / s) * s * 1000) / 1000;
}

/** Most recent training (not test) before `cur` that matches; used as context while testing maxes. */
export function lastTrained(ws: Workout[], cur: Workout, match: (i: WorkoutItem) => boolean): Previous | undefined {
  const older = ws.filter((w) => w.id !== cur.id && w.kind !== 'test' && w.status === 'done' && newestFirst(cur, w) <= 0).sort(newestFirst);
  for (const w of older) {
    const item = w.items.find((i) => hasResult(i) && match(i));
    if (item) return { workout: w, item };
  }
}

export interface Change { key: string; name: string; detail: string; sessions: number; hands: { hand: Hand; from: number; to: number; unit: string }[] }

export function topValue(item: WorkoutItem, h: Hand): number | null {
  const v = item.sets.filter((s) => s.done && (item.protocol.type !== 'test' || s.r[h] === 1))
    .map((s) => s.w[h]).filter((n): n is number => n != null);
  return v.length ? Math.max(...v) : null;
}
const topReps = (item: WorkoutItem, h: Hand) => {
  const v = item.sets.filter((s) => s.done).map((s) => s.r[h]).filter((n): n is number => n != null);
  return v.length ? Math.max(...v) : null;
};

export function changes(ws: Workout[], exercises: Exercise[], wanted: (i: WorkoutItem) => boolean): Change[] {
  const groups = new Map<string, { item: WorkoutItem; location: string }[]>();
  for (const w of [...ws].sort(newestFirst).reverse()) for (const item of w.items) {
    if (!hasResult(item) || !wanted(item)) continue;
    const location = exercises.find((e) => e.id === item.exerciseId)?.perLocation ? w.location : '';
    const key = `${variantKey(item)}|${location}`;
    groups.set(key, [...(groups.get(key) ?? []), { item, location }]);
  }
  return [...groups].map(([key, list]) => {
    const { item, location } = list[0];
    const hands = handsOf(item.twoHanded).flatMap((hand) => {
      const kg = list.map((x) => topValue(x.item, hand)).filter((n) => n != null);
      if (kg.length) return [{ hand, from: kg[0], to: kg[kg.length - 1], unit: 'kg' }];
      const reps = item.protocol.type === 'max' ? list.map((x) => topReps(x.item, hand)).filter((n) => n != null) : [];
      return reps.length ? [{ hand, from: reps[0], to: reps[reps.length - 1], unit: 'powt.' }] : [];
    });
    const detail = [item.intensity, item.protocol.type === 'test' ? '' : protocolLabel(item.protocol), location].filter(Boolean).join(' · ');
    return { key, name: exercises.find((e) => e.id === item.exerciseId)?.name ?? item.name, detail, sessions: list.length, hands };
  }).filter((c) => c.hands.length);
}

/** How a block went: tested maxes (last test before the block against the latest one in it) and working weights. */
export function blockReport(ws: Workout[], b: Block, exercises: Exercise[]): { tests: Change[]; training: Change[] } {
  const training = [...blockWorkouts(ws, b), ...blockWorkouts(ws, b, 'free')].sort(newestFirst);
  const start = training.at(-1)?.date ?? b.startedAt ?? null;
  const linked = ws.filter((w) => w.kind === 'test' && w.status === 'done' && w.blockId === b.id);
  const keys = new Set(linked.flatMap((w) => w.items.map((i) => i.exerciseId)));
  // Baseline: for each exercise tested in this block, the last earlier test at the same place.
  const base: Workout[] = [];
  if (start) {
    const seen = new Set<string>();
    for (const w of ws.filter((x) => x.kind === 'test' && x.status === 'done' && x.blockId !== b.id && x.date <= start).sort(newestFirst)) {
      const items = w.items.filter((i) => {
        const k = `${i.exerciseId}|${exercises.find((e) => e.id === i.exerciseId)?.perLocation ? w.location : ''}`;
        return keys.has(i.exerciseId) && hasResult(i) && !seen.has(k) && !!seen.add(k);
      });
      if (items.length) base.push({ ...w, items });
    }
  }
  return {
    tests: changes([...base, ...linked], exercises, (i) => i.protocol.type === 'test'),
    training: changes(training, exercises, (i) => i.protocol.type !== 'test'),
  };
}

export interface Adherence { workouts: number; planned: number; done: number; skipped: number; optionalDone: number; optional: number; extra: number; rest: number | null; plannedRest: number | null }
/** Plan against reality: working sets, skipped and extra exercises, rest between sets (seconds). */
export function adherence(ws: Workout[]): Adherence {
  const a: Adherence = { workouts: 0, planned: 0, done: 0, skipped: 0, optionalDone: 0, optional: 0, extra: 0, rest: null, plannedRest: null };
  const rest: number[] = [], wanted: number[] = [];
  for (const w of ws) {
    if (!w.plan) continue;
    a.workouts++;
    const left = [...w.items];
    for (const p of w.plan) {
      const at = left.findIndex((i) => i.exerciseId === p.exerciseId);
      const item = at >= 0 ? left.splice(at, 1)[0] : undefined;
      const n = item && !item.skipped ? item.sets.filter((s) => s.done).length : 0;
      if (p.optional) {
        a.optional++;
        if (n) a.optionalDone++;
      } else {
        a.planned += p.protocol.sets;
        a.done += Math.min(n, p.protocol.sets);
        if (!n) a.skipped++;
      }
    }
    a.extra += left.filter(hasResult).length;
    for (const i of w.items) {
      const times = i.sets.map((s) => s.at).filter((t): t is number => !!t).sort((x, y) => x - y);
      for (let k = 1; k < times.length; k++) {
        const secs = (times[k] - times[k - 1]) / 1000;
        // Under 20 s means sets ticked off together afterwards; over 20 min is a break.
        if (secs >= 20 && secs <= 1200 && i.restSec > 0) { rest.push(secs); wanted.push(i.restSec); }
      }
    }
  }
  const avg = (v: number[]) => (v.length ? Math.round(v.reduce((x, y) => x + y, 0) / v.length) : null);
  return { ...a, rest: avg(rest), plannedRest: avg(wanted) };
}

export const progressionOf = (item: PlanItem, ex?: Exercise): Progression => item.progression ?? { on: !item.role || item.role === 'progress', step: ex?.step || 0.5, sessions: 1, goal: null };

export function progressionLabel(item: PlanItem, ex?: Exercise): string {
  const g = progressionOf(item, ex);
  if (!g.on || !hasWeight(item.protocol) || item.protocol.type === 'test' || (item.protocol.type === 'max' && !g.goal)) return '';
  return `+${fmt(g.step)} kg po ${g.sessions === 1 ? 'udanej sesji' : `${g.sessions} udanych sesjach`}`;
}

export interface Suggestion { hand: Hand; from: number; to: number; ok: number; need: number }
/**
 * Next weight per hand, by the progression set in the plan. A session succeeds when every planned
 * set was done with that weight and reached the target (the top of a rep range, or the MAX goal).
 */
export function suggest(ws: Workout[], cur: Workout, item: WorkoutItem, ex?: Exercise): Suggestion[] {
  const g = progressionOf(item, ex), p = item.protocol;
  if (!progressionLabel(item, ex)) return [];
  const target = p.type === 'max' ? g.goal! : p.type === 'iso' ? p.secs ?? 0 : p.repsMax ?? p.reps ?? 0;
  const key = variantKey(item);
  const past = ws.filter((w) => w.id !== cur.id && w.status === 'done' && newestFirst(cur, w) < 0 && (!ex?.perLocation || w.location === cur.location))
    .sort(newestFirst).flatMap((w) => w.items.filter((i) => variantKey(i) === key && hasResult(i)));
  if (!past.length) return [];
  return handsOf(item.twoHanded).flatMap((hand) => {
    const from = lastWeights(past[0])[hand];
    if (from == null) return [];
    let ok = 0;
    for (const i of past) {
      const good = i.sets.filter((s) => s.done && s.w[hand] === from && (s.r[hand] ?? 0) >= target).length;
      if (good < i.protocol.sets || ok >= g.sessions) break;
      ok++;
    }
    return [{ hand, from, to: ok >= g.sessions ? Math.round((from + g.step) * 1000) / 1000 : from, ok, need: g.sessions }];
  });
}
