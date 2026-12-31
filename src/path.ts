import { presets } from './methods.ts';
import type { Path, PathFor, PlanItem, Preset, Role } from './types.ts';

/** What a path is for; every lift takes the one for its own purpose. */
export const PATH_FOR: [PathFor, string][] = [['strength', 'Siła'], ['size', 'Hipertrofia'], ['iso', 'Iso']];
export const DEFAULT_PATHS: Path[] = [
  { id: 'strength', name: 'Siła', for: 'strength', steps: ['classic', 'heavy'], after: 2 },
  { id: 'size', name: 'Hipertrofia', for: 'size', steps: ['double', 'sets'], after: 2 },
  { id: 'iso', name: 'Iso', for: 'iso', steps: ['hold', 'sets'], after: 2 },
];
/** What strength used to be by default. A list saved then has it word for word; a path edited since carries `back`. */
const WAS = ['classic,double,sets', 'classic,double,heavy'];
const renewed = (p: Path): Path => (p.id === 'strength' && !p.back && WAS.includes(p.steps.join()) ? { ...p, steps: DEFAULT_PATHS[0].steps } : p);
let list = DEFAULT_PATHS;
/** The store puts the user's own list here. */
export const setPaths = (own?: Path[] | null) => { list = own?.length ? own.map(renewed) : DEFAULT_PATHS; };
export const paths = (): Path[] => list;
/** What the sets are for: picked by hand, else told by the repetitions. „Maintain” of older plans means nothing was picked: how much is done of a thing is seen in the plan. */
export const roleOf = (i: PlanItem): Role => (i.role && i.role !== 'maintain' ? i.role : !i.key && (i.protocol.type === 'free' || (i.protocol.type === 'reps' && (i.protocol.reps ?? 0) >= 8)) ? 'size' : 'progress');
export const purposeOf = (i: PlanItem): PathFor => (i.protocol.type === 'iso' ? 'iso' : roleOf(i) === 'size' ? 'size' : 'strength');
/** The path picked for the exercise, else the first one for this purpose. */
export const pathOf = (i: PlanItem, picked?: Partial<Record<PathFor, string>>): Path | undefined => { const f = purposeOf(i), own = list.filter((p) => p.for === f); return own.find((p) => p.id === picked?.[f]) ?? own[0]; };
/** Steps on which more weight closes a round, so it can be a reason to go back. */
export const canGoBack = (p: Path, id: string) => p.steps.indexOf(id) > 0 && ['sets', 'double', 'hold'].includes(presets().find((x) => x.id === id)?.rule.kind ?? '');
/** The step to go back to once the weight has grown. Not chosen: from more sets, the most tiring way, back to repetitions or seconds. */
export function backOf(p: Path, id: string): string | null {
  if (!canGoBack(p, id)) return null;
  const kind = (x?: string) => presets().find((y) => y.id === x)?.rule.kind ?? '', before = p.steps.slice(0, p.steps.indexOf(id)), own = p.back?.[id], prev = before.at(-1)!;
  if (own != null && (!own || before.includes(own))) return own || null;
  return kind(id) === 'sets' && ['double', 'hold'].includes(kind(prev)) ? prev : null;
}
export const toLimit = (p: Path) => p.limit ?? p.for === 'size';
/** Repetitions to keep in reserve in every set. */
export const reserveText = (limit: boolean) => (limit ? '0–1' : '1–2');
export const stepNames = (p: Path): string[] => p.steps.flatMap((id) => presets().find((x) => x.id === id)?.name ?? []);
/** Its steps that make sense for these sets. A range of repetitions has its climb built in; a big step of weight has to be earned first. */
export function stepsOf(path: Path, i: PlanItem, kinds: string[], big: boolean): Preset[] {
  const all = presets(), climb = all.find((x) => x.rule.kind === 'double');
  let out = path.steps.flatMap((id) => all.find((x) => x.id === id) ?? []).filter((x) => kinds.includes(x.rule.kind!));
  if (i.protocol.type === 'reps' && climb && i.protocol.repsMax) out = out.map((x) => (x.rule.kind === 'weight' ? climb : x));
  if (big && i.protocol.type === 'reps') { const n = out.findIndex((x) => x.rule.kind !== 'weight'); out = n > 0 ? out.slice(n) : n < 0 && climb ? [climb, ...out] : out; }
  return out.filter((x, n) => out.indexOf(x) === n);
}
