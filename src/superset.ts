/** Exercises next to each other with the same `group` are done in turns, with the rest after the last one. */
interface Linked { id: string; group?: string }
type Sets = Linked & { skipped?: boolean; sets: { done: boolean }[] };

/** The exercises of the superset with this one, in order; empty when it is done on its own. */
export function supersetOf<T extends Linked>(items: T[], id: string): T[] {
  const at = items.findIndex((i) => i.id === id), g = items[at]?.group;
  if (!g) return [];
  let from = at, to = at;
  while (items[from - 1]?.group === g) from--;
  while (items[to + 1]?.group === g) to++;
  return to > from ? items.slice(from, to + 1) : [];
}
/** Whether the exercise goes straight into the next one. */
export const joinedNext = <T extends Linked>(items: T[], id: string) => { const s = supersetOf(items, id); return s.length > 0 && s.at(-1)!.id !== id; };

/** Joins the exercise with the next one, or cuts the superset after it. `fresh` is a new id. */
export function linkNext<T extends Linked>(items: T[], id: string, on: boolean, fresh: string): T[] {
  const at = items.findIndex((i) => i.id === id), next = items[at + 1];
  if (!next) return items;
  const own = supersetOf(items, id), after = supersetOf(items, next.id), cut = own.findIndex((i) => i.id === id);
  const change = new Set((on ? [items[at], next, ...own, ...after] : own.slice(cut + 1)).map((i) => i.id));
  return items.map((i) => (change.has(i.id) ? { ...i, group: fresh } : i));
}

/** After a set in a superset: the exercise to go to, and whether the round is over, so it is time to rest. Null outside supersets. */
export function nextInSuperset<T extends Sets>(items: T[], id: string): { id: string | null; rest: boolean } | null {
  const all = supersetOf(items, id);
  if (!all.length) return null;
  const count = (i: T) => i.sets.filter((x) => x.done).length, me = all.find((i) => i.id === id)!;
  const left = all.filter((i) => !i.skipped && count(i) < i.sets.length), least = Math.min(...left.map(count));
  const next = left.find((i) => count(i) === least);
  return { id: next?.id ?? null, rest: !next || least >= count(me) };
}
