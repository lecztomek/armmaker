import type { Block, Exercise, Hand, PerHand, PlanItem, Workout } from './types.ts';
import { grows, keptBy, partOf } from './analysis.ts';
import { GAIN, gained, markOf, mean, placed, telling, worth, type Mark, type Top } from './engine/path.ts';
import { blockWorkouts, handsOf, hasResult, hasWeight, isTimed, presetName, progressionOf, stepOf, variantKey } from './logic.ts';

/** few: too early to tell; up: a new best in the last two trainings; check: two without one; stuck: time to decide. */
export type State = 'few' | 'up' | 'check' | 'stuck';
export const STATE: Record<State, [icon: string, text: string]> = { few: ['', 'za mało treningów'], up: ['▲', 'rośnie'], check: ['●', 'sprawdzamy'], stuck: ['■', 'stoi'] };
export type Session = Mark;
export interface Plateau {
  /** The same key as in `allSeries`. */ key: string; exerciseId: string; name: string; item: PlanItem; place: string; hands: Hand[]; state: State;
  sessions: Session[]; /** Index of the best session. */ best: number; /** Trainings since then. */ since: number; /** This many decide. */ after: number; /** The last two were each weaker than the one before. */ falling: boolean; /** Better than the training before: it comes back after a bad day, so it is no sign of tiredness. */ rising: boolean;
  /** No gain in the last two trainings, both only just, and the last one weaker than the best. Only just by itself is no sign: strength goes that way while it grows. */ strained: boolean;
  /** Nothing grows, whether or not the app still has another progression to try. */ stands: boolean; /** Where it is on its path of progressions. */ path?: { name: string; at: number; of: number; after: number }; /** Each change the app made on the path. */ moves: { date: string; name: string; back?: true }[];
}

/** Trainings that decide; the best one also has to have something after it. */
const LEAST = 3, STUCK = 3;

/**
 * How the exercises that the running plan develops are doing, by trainings of this plan. More weight is a step forward even with fewer
 * repetitions, because progressions work that way; at the same weight only repetitions count. Trainings with pain do not count.
 */
export function plateaus(ws: Workout[], b: Block | undefined, exercises: Exercise[]): Plateau[] {
  if (!b) return [];
  const done = blockWorkouts(ws, b).reverse(), out: Plateau[] = [];
  const kept = keptBy(b, exercises), items = b.days.flatMap((d) => (d.rest ? [] : d.items)), seen = new Set<string>();
  for (const item of items) {
    const ex = exercises.find((e) => e.id === item.exerciseId), key = variantKey(item);
    if (!ex || seen.has(key) || !['reps', 'max', 'iso'].includes(item.protocol.type) || !grows(partOf(item, ex, kept))) continue;
    seen.add(key);
    const all = done.flatMap((w) => w.items.filter((i) => variantKey(i) === key && hasResult(i) && i.effort !== 'pain').map((i) => ({ date: w.date, place: w.location, item: i })));
    const place = ex.perLocation ? all.at(-1)?.place ?? '' : '', here = ex.perLocation ? all.filter((x) => x.place === place) : all;
    const list = telling(here), sessions = list.map(markOf), hands = handsOf(ex.twoHanded), timed = isTimed(item.protocol), measure = { hands, timed, sets: item.protocol.sets };
    let best = 0, top: Top = {};
    // Fewer repetitions with more weight are another measure: each switch starts it anew.
    sessions.forEach((s, n) => { const now = gained(n && !list[n].item.baseReps !== !list[n - 1].item.baseReps ? {} : top, s, measure); top = now.top; if (now.up) best = n; });
    const level = (s: Session) => mean(hands.flatMap((h) => (s.kg[h] == null ? [] : [((s.kg[h] || 1) * worth(mean(s.reps[h]!), timed)) / ((sessions[0].kg[h] || 1) * worth(mean(sessions[0].reps[h] ?? [0]), timed))])));
    const since = Math.max(0, sessions.length - 1 - best), [x, y, z] = sessions.slice(-3).map(level), falling = since >= 2 && y < x * (1 - GAIN) && z < y * (1 - GAIN);
    // Weight that is meant to grow only after a few trainings has the right to stand that long.
    const on = placed(here, item, ex), rule = progressionOf(on.item, on.ex), after = Math.max(STUCK, rule.sessions + 1), asked = b.holds?.findLast((h) => h.key === key), waiting = asked && sessions.filter((s) => s.date > asked.date).length < 2;
    // With another progression still to try there is nothing to decide yet.
    const stands = (since >= after || falling) && sessions.length > LEAST, tried = !on.path || (on.path.at === rule.path!.of - 1 && (on.path.since >= rule.path!.after || (falling && on.path.since >= 2)));
    const state: State = sessions.length < LEAST ? 'few' : since < 2 ? 'up' : stands && tried && !waiting ? 'stuck' : 'check';
    out.push({ key: `${key}|${place}`, exerciseId: ex.id, name: ex.name, item, place, hands, state, sessions, best, since, after, falling, rising: sessions.length > 1 && level(sessions.at(-1)!) > level(sessions.at(-2)!) * 1.005, strained: since >= 2 && item.protocol.type !== 'max' && list.slice(-2).every((x) => x.item.effort === 'hard') && level(sessions.at(-1)!) < level(sessions[best]) * 0.99, stands: stands && (!waiting || !tried), ...(rule.path ? { path: { name: presetName(rule), at: rule.path.at, of: rule.path.of, after: rule.path.after } } : {}), moves: (on.path?.moves ?? []).map((m) => ({ date: m.date, ...(m.back ? { back: m.back } : {}), name: presetName(progressionOf({ ...item, at: m.at }, on.ex)) })) });
  }
  return out;
}
export const stuckOnes = (list: Plateau[]) => list.filter((p) => p.state === 'stuck');
/** Most of the plan standing at once points at tiredness more than at the exercises. */
export const mostStuck = (list: Plateau[]) => { const { stuck, judged } = standing(list); return stuck.length >= 3 && stuck.length * 2 > judged; };
/** By exercise, not by its kinds of sets: it stands only when none of them moves. */
export const standing = (list: Plateau[]) => {
  const known = list.filter((p) => p.state !== 'few'), ids = [...new Set(known.map((p) => p.exerciseId))];
  return { judged: ids.length, stuck: ids.flatMap((id) => { const own = known.filter((p) => p.exerciseId === id); return own.every((p) => (p.stands || p.strained) && !p.rising) ? [own.find((p) => p.falling) ?? own[0]] : []; }) };
};

/** „Two more trainings”: nothing changes and the question comes back only after them. */
export const hold = (b: Block, p: Plateau, now: string): Block => ({ ...b, holds: [...(b.holds ?? []), { key: variantKey(p.item), date: now }] });
/** Weight for other sets of the same exercise, worked out from the best training, with a repetition or two to spare. */
export function newStart(p: Plateau, next: PlanItem, ex: Exercise): PerHand | null {
  const a = p.item.protocol, z = next.protocol, timed = isTimed(a), best = p.sessions[p.best], target = timed ? z.secs : z.reps, step = stepOf(progressionOf(next, ex), ex);
  if (next.exerciseId !== p.exerciseId || !best || !target || timed !== isTimed(z) || !hasWeight(z, ex) || variantKey(next) === variantKey(p.item)) return null;
  const kg = Object.fromEntries(p.hands.flatMap((h) => (best.kg[h] ? [[h, Math.max(step, Math.round((best.kg[h]! * worth(mean(best.reps[h]!), timed)) / worth(target + (timed ? 2 : 1.5), timed) / step) * step)]] : []))) as PerHand;
  return Object.keys(kg).length ? kg : null;
}
/** Puts the new sets or exercise in place of the old ones, in every session that has them. */
export function replaceIn(b: Block, p: Plateau, next: PlanItem, kg: PerHand | null): Block {
  const swap = next.exerciseId !== p.exerciseId, same = variantKey(p.item);
  return { ...b, days: b.days.map((d) => ({ ...d, items: d.items.map((i) => (variantKey(i) !== same ? i : { ...i, exerciseId: next.exerciseId, protocol: { ...next.protocol, sets: i.protocol.sets }, restSec: next.restSec, start: kg ? { kg } : null, ...(swap && { note: '' }) })) })) };
}
