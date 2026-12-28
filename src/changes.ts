import type { Block, Exercise, PlanItem, Workout, WorkoutItem } from './types.ts';
import { ROLES, roleOf } from './analysis.ts';
import { fmt, handsOf, hasResult, hasWeight, isTimed, newestFirst, progressionName, protocolLabel, topValue, variantKey } from './logic.ts';
import { DOWN, mark, UP } from './status.ts';

export type ChangeKind = 'lighter' | 'moreReps' | 'fewerReps' | 'moreSets' | 'fewerSets' | 'swap' | 'progression' | 'rest' | 'other';
export const KIND_NAME: Record<ChangeKind, string> = {
  lighter: 'Zejście z ciężaru', moreReps: 'Więcej powtórzeń lub sekund', fewerReps: 'Mniej powtórzeń lub sekund', moreSets: 'Więcej serii', fewerSets: 'Mniej serii',
  swap: 'Inne ćwiczenie', progression: 'Inna progresja', rest: 'Inna przerwa', other: 'Inne',
};
/** wait: too few sessions yet; short: changed again too soon; none: nothing to compare. */
export type Outcome = 'wait' | 'short' | 'none' | 'helped' | 'same' | 'worse';
export interface PlanChange {
  key: string; date: string; blockId: string; exerciseId: string; name: string; what: string[]; kinds: ChangeKind[];
  /** Sessions in a row without a new best just before. */ stuck: number;
  /** Growth in the sessions before, and since then against the level before (0.02 = 2%). */ before: number | null; after: number | null;
  sessions: number; outcome: Outcome; /** Another kind of sets, so both sides go through an estimate. */ rough: boolean;
}
/** Sessions that say whether a change works, and the most that are still put down to it. */
export const NEED = 4;
const MOST = 6, LIGHTER = 0.96;

interface Raw { itemId: string; w: Workout; was?: PlanItem; is: PlanItem; what: string[]; kinds: ChangeKind[] }
const amount = (i: PlanItem) => (isTimed(i.protocol) ? i.protocol.secs : i.protocol.repsMax ?? i.protocol.reps) ?? 0;
const time = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;

function compare(was: PlanItem, is: PlanItem, exercises: Exercise[], b: Block | undefined): Pick<Raw, 'what' | 'kinds'> {
  const what: string[] = [], kinds: ChangeKind[] = [], ex = (i: PlanItem) => exercises.find((e) => e.id === i.exerciseId), name = (i: PlanItem) => ex(i)?.name ?? '?';
  const add = (kind: ChangeKind, text: string) => { kinds.push(kind); what.push(text); };
  if (was.exerciseId !== is.exerciseId) { add('swap', `zamiast: ${name(was)}`); return { what, kinds }; }
  const a = protocolLabel(was.protocol), z = protocolLabel(is.protocol);
  if (a !== z) {
    what.push(`${a} → ${z}`);
    if (was.protocol.type !== is.protocol.type) kinds.push('other');
    else if (amount(was) !== amount(is)) kinds.push(amount(is) > amount(was) ? 'moreReps' : 'fewerReps');
    if (was.protocol.sets !== is.protocol.sets) kinds.push(is.protocol.sets > was.protocol.sets ? 'moreSets' : 'fewerSets');
    if (!kinds.length) kinds.push('other');
  }
  // Another kind of sets brings its own progression and rest; that is one change, not three.
  else {
    const p = progressionName(was, ex(was)), q = progressionName(is, ex(is));
    if (p !== q) add('progression', `progresja: ${p} → ${q}`);
    if (was.restSec !== is.restSec) add('rest', `przerwa ${time(was.restSec)} → ${time(is.restSec)}`);
  }
  const r = roleOf(was, ex(was), b), s = roleOf(is, ex(is), b), role = (x: string) => ROLES.find(([k]) => k === x)?.[1] ?? x;
  if (r !== s) add('other', `rola: ${role(r)} → ${role(s)}`);
  return { what, kinds };
}

/**
 * Changes made to a plan while it was running, newest first, read from the copy of the plan each training keeps.
 * A change therefore shows from the first training done with it, also for trainings from before this list existed.
 */
export function planChanges(ws: Workout[], blocks: Block[], exercises: Exercise[]): PlanChange[] {
  const done = ws.filter((w) => w.status === 'done' && w.kind === 'training' && w.plan && w.blockId).sort(newestFirst).reverse(), raw: Raw[] = [];
  for (const id of new Set(done.map((w) => w.blockId!))) {
    const list = done.filter((w) => w.blockId === id), block = blocks.find((b) => b.id === id);
    const last = new Map<string, PlanItem>(), day = new Map<number | null, PlanItem[]>();
    list.forEach((w, n) => {
      const kept = new Set([...list.slice(n).flatMap((x) => x.plan!.map((i) => i.id)), ...(block?.days ?? []).flatMap((d) => d.items.map((i) => i.id))]);
      const gone = (day.get(w.dayIndex) ?? []).filter((i) => !kept.has(i.id));
      for (const is of w.plan!) {
        let was = last.get(is.id);
        // Taken out and put in on the same day for the same direction: a swap.
        const seen = day.has(w.dayIndex);
        if (!was && seen) { const dir = exercises.find((e) => e.id === is.exerciseId)?.direction, at = gone.findIndex((g) => exercises.find((e) => e.id === g.exerciseId)?.direction === dir); if (at >= 0) was = gone.splice(at, 1)[0]; }
        const { what, kinds } = was ? compare(was, is, exercises, block) : seen ? { what: ['dodane do planu'], kinds: ['other' as const] } : { what: [], kinds: [] };
        const lower = was && was.exerciseId === is.exerciseId ? lighter(list.slice(0, n + 1), is, exercises) : '';
        if (lower) { what.push(lower); kinds.push('lighter'); }
        if (what.length) raw.push({ itemId: is.id, w, was, is, what, kinds });
        last.set(is.id, is);
      }
      for (const g of gone) raw.push({ itemId: g.id, w, is: g, what: ['usunięte z planu'], kinds: ['other'] });
      day.set(w.dayIndex, w.plan!);
    });
  }
  return raw.map((r) => judged(r, raw, done, exercises)).reverse();
}

/** What was really lifted for a plan item, oldest first, in one place where the place matters. */
function sessions(done: Workout[], is: PlanItem, itemId: string, exercises: Exercise[], place: string): { w: Workout; i: WorkoutItem }[] {
  const per = exercises.find((e) => e.id === is.exerciseId)?.perLocation;
  return done.filter((w) => (!per || w.location === place) && w.plan!.some((p) => p.id === itemId && p.exerciseId === is.exerciseId))
    .flatMap((w) => w.items.filter((i) => i.exerciseId === is.exerciseId && hasResult(i)).slice(0, 1).map((i) => ({ w, i })));
}
/** Every hand at least 4% lighter than the time before with the same sets: a step back made on purpose. */
function lighter(list: Workout[], is: PlanItem, exercises: Exercise[]): string {
  const w = list.at(-1)!, [a, b] = sessions(list, is, is.id, exercises, w.location).slice(-2);
  if (!b || b.w !== w || variantKey(a.i) !== variantKey(b.i)) return '';
  const hands = handsOf(b.i.twoHanded).map((h) => ({ h, was: topValue(a.i, h), is: topValue(b.i, h) }));
  if (!hands.every((x) => x.was && x.is && x.is <= x.was * LIGHTER)) return '';
  return `ciężar ${hands.map((x) => `${x.h === 'B' ? '' : `${x.h} `}${fmt(x.was)} → ${fmt(x.is)}`).join(' · ')} kg`;
}

function judged(r: Raw, all: Raw[], done: Workout[], exercises: Exercise[]): PlanChange {
  const ex = exercises.find((e) => e.id === r.is.exerciseId), swap = r.kinds.includes('swap'), order = (x: Workout) => done.indexOf(x), at = order(r.w);
  const own = all.filter((x) => x.itemId === r.itemId && x.w.blockId === r.w.blockId), next = own.find((x) => order(x.w) > at), prev = own.findLast((x) => order(x.w) < at);
  const list = sessions(done.filter((w) => w.blockId === r.w.blockId), r.is, r.itemId, exercises, r.w.location);
  const since = list.filter((x) => order(x.w) >= at && (!next || order(x.w) < order(next.w))), after = since.slice(0, MOST);
  const before = list.filter((x) => order(x.w) < at && (!prev || order(x.w) >= order(prev.w)));
  const kind = !!r.was && !swap && variantKey(r.was) !== variantKey(r.is), bare = !hasWeight(r.is.protocol, ex);
  const base: PlanChange = {
    key: `${r.w.date}_${r.itemId}`, date: r.w.date, blockId: r.w.blockId!, exerciseId: r.is.exerciseId, name: ex?.name ?? r.w.items.find((i) => i.exerciseId === r.is.exerciseId)?.name ?? '?', what: r.what, kinds: r.kinds,
    stuck: 0, before: null, after: null, sessions: since.length, outcome: 'none', rough: kind,
  };
  if (!r.was) return base;
  const scores = (l: typeof list, h: (typeof hands)[number]) => l.flatMap((x) => mark(x.i, h, bare)?.score ?? []), hands = handsOf(ex?.twoHanded ?? false);
  const mean = (f: (h: (typeof hands)[number]) => number | null) => { const v = hands.flatMap((h) => f(h) ?? []); return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null; };
  base.before = mean((h) => { const m = scores(before, h).slice(-8), k = Math.min(3, Math.floor(m.length / 2)); return m.length < 3 ? null : Math.max(...m.slice(-k)) / Math.max(...m.slice(0, -k)) - 1; });
  base.stuck = Math.min(...hands.map((h) => { let top = 0, n = -1; for (const m of scores(before, h)) if (m > top * (1 + UP)) { top = m; n = 0; } else n++; return Math.max(0, n); }));
  // Seconds against repetitions, or repetitions without weight, have no common measure.
  if (kind && (bare || isTimed(r.was.protocol) !== isTimed(r.is.protocol))) return base;
  if (!swap && !before.length) return base;
  if (after.length < NEED) return { ...base, outcome: next ? 'short' : 'wait' };
  base.after = mean((h) => { const now = scores(after, h), then = swap ? now.slice(0, 1) : scores(before, h).slice(-3); return !now.length || !then.length ? null : Math.max(...now.slice(-3)) / Math.max(...then) - 1; });
  if (base.after == null) return base;
  return { ...base, outcome: base.after > (kind ? -DOWN : UP) ? 'helped' : base.after < DOWN ? 'worse' : 'same' };
}

export interface Lesson { kind: ChangeKind; tried: number; helped: number; mean: number }
/** What worked so far. Only changes made alone count: with two at once nobody knows which one did it. */
export function lessons(list: PlanChange[]): Lesson[] {
  const good = list.filter((c) => c.kinds.length === 1 && c.kinds[0] !== 'other' && c.after != null);
  return [...new Set(good.map((c) => c.kinds[0]))].map((kind) => { const l = good.filter((c) => c.kinds[0] === kind); return { kind, tried: l.length, helped: l.filter((c) => c.outcome === 'helped').length, mean: l.reduce((n, c) => n + c.after!, 0) / l.length }; })
    .sort((a, b) => b.helped / b.tried - a.helped / a.tried || b.tried - a.tried);
}
