import type { Effort, Exercise, Hand, PerHand, PlanItem, Protocol, ProtocolType, Workout, WorkoutItem } from './types.ts';

/* The smallest building blocks: numbers, dates, words and what a set is. Nothing here decides anything. */
export const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
export function toISO(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
export const today = () => toISO(new Date());
export const daysBetween = (a: string, b: string) => Math.round((Date.parse(b) - Date.parse(a)) / 86400000);
export function addDays(iso: string, n: number): string {
  const d = new Date(`${iso}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}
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
    case 'iso': return `${p.sets}×Iso${p.secs ?? '?'}`;
    case 'over': return `${p.sets}×Ch${p.secs ?? '?'}`;
    case 'free': return plural(p.sets, 'seria', 'serie', 'serii');
    case 'test': return 'test maksa';
  }
}
export type Kind = Pick<Exercise, 'id' | 'weighted' | 'types'>;
/** Starter exercises done without weight, for people who added them before this setting existed. */
const NO_WEIGHT: Record<string, ProtocolType[]> = { wojnar: ['over', 'iso'], facepull: ['free', 'reps', 'max'] };
const ALL_TYPES: ProtocolType[] = ['reps', 'max', 'iso', 'over', 'free'];
export const isWeighted = (ex?: Kind): boolean => ex?.weighted ?? !(ex && NO_WEIGHT[ex.id]);
export const typesOf = (ex?: Kind): ProtocolType[] => (ex?.types?.length ? ex.types : (ex && ex.weighted == null && NO_WEIGHT[ex.id]) || ALL_TYPES);
export const hasWeight = (p: Protocol, ex?: Kind) => p.type !== 'over' && p.type !== 'free' && (p.type === 'test' || isWeighted(ex));
export const isTimed = (p: Protocol) => p.type === 'iso' || p.type === 'over';
/** Holds count in a range around the plan: 8 or 10 s means from 6. */
export const leastSecs = ({ type, secs }: Protocol) => { const s = secs ?? 0; return type !== 'iso' ? s : s <= 12 ? Math.max(Math.ceil(s / 2), Math.min(8, s) - 2) : s - 4; };
export const handsOf = (twoHanded: boolean): Hand[] => (twoHanded ? ['B'] : ['P', 'L']);
/** Results are comparable when the exercise and the protocol target are the same. */
/** Sets as the plan has them, also when a step of the path does fewer repetitions for a while. */
export const asPlanned = (i: PlanItem): Protocol => { const own = (i as Partial<WorkoutItem>).baseReps; return own ? { ...i.protocol, ...own } : i.protocol; };
export const variantKey = (i: PlanItem) => { const p = asPlanned(i); return [i.exerciseId, p.type, p.reps ?? '', p.repsMax ?? '', p.secs ?? ''].join('|'); };
export const newestFirst = (a: Workout, b: Workout) => b.date.localeCompare(a.date) || b.startedAt - a.startedAt;
export const hasResult = (i: WorkoutItem) => !i.skipped && i.sets.some((s) => s.done);
export function lastWeights(item: WorkoutItem): PerHand {
  return [...item.sets].reverse().find((s) => s.done)?.w ?? item.w;
}
export const effortOf = (i: WorkoutItem, hand: Hand): Effort | undefined => (i.efforts ? i.efforts[hand] : i.effort);
export const RESERVE: Partial<Record<Effort, number>> = { easy: 3, ok: 1.5 };
