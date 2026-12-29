import type { Exercise, Measurement, PerHand } from './types.ts';
import type { Series } from './forecast.ts';
import { addDays } from './logic.ts';

export interface PartDef { id: string; name: string; unit: 'cm' | 'kg'; /** Left and right measured apart. */ pair: boolean; more?: boolean }
export const PARTS: PartDef[] = [
  { id: 'waga', name: 'Waga', unit: 'kg', pair: false }, { id: 'biceps', name: 'Biceps', unit: 'cm', pair: true }, { id: 'przedramie', name: 'Przedramię', unit: 'cm', pair: true },
  { id: 'nadgarstek', name: 'Nadgarstek', unit: 'cm', pair: true, more: true }, { id: 'klatka', name: 'Klatka', unit: 'cm', pair: false, more: true }, { id: 'pas', name: 'Pas', unit: 'cm', pair: false, more: true },
];
const BACK = 90;
const empty = (v: PerHand) => !Object.values(v).some((n) => n);
/** One entry a day; the later one completes it. An emptied field removes the number, an empty day disappears. */
export function withMeasurement(list: Measurement[], date: string, v: Record<string, PerHand>): Measurement[] {
  const kept = Object.fromEntries(Object.entries(v).filter(([, x]) => !empty(x))), rest = list.filter((m) => m.date !== date);
  return (Object.keys(kept).length ? [...rest, { date, v: kept }] : rest).sort((a, b) => a.date.localeCompare(b.date));
}
export interface PartView { part: PartDef; series: Series; last: { date: string; v: PerHand }; /** About three months before the last one, or the earliest. */ was: { date: string; v: PerHand } | null }
export function bodyViews(list: Measurement[]): PartView[] {
  return PARTS.flatMap((part): PartView[] => {
    const points = [...list].sort((a, b) => a.date.localeCompare(b.date)).flatMap((m) => (m.v[part.id] && !empty(m.v[part.id]) ? [{ date: m.date, v: m.v[part.id] }] : [])), last = points.at(-1);
    if (!last) return [];
    const before = points.slice(0, -1), was = before.filter((p) => p.date <= addDays(last.date, -BACK)).at(-1) ?? before[0] ?? null;
    const series: Series = { key: part.id, exerciseId: '' as Exercise['id'], name: part.name, detail: '', direction: '', kind: 'max', hands: part.pair ? ['P', 'L'] : ['B'], points: points.map((p) => ({ date: p.date, kg: p.v })) as Series['points'] };
    return [{ part, series, last, was }];
  });
}
