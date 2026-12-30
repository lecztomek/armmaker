import type { Block, Exercise, PlanItem } from './types.ts';
import { roleOf } from './analysis.ts';
import { fmt, handsOf, maxFor, nextKg, nextReps, pctOf, today } from './logic.ts';
import { useStore } from './store.ts';

/** Weight for the next time, wherever it can be told: from the last sets or from a max. */
export function KgLine({ p, ex, block, place }: { p: PlanItem; ex: Exercise; block: Block; place?: string }) {
  const s = useStore(), at = place || s.settings.lastLocation, now = today();
  const n = nextKg(s.workouts, block, { ...p, role: roleOf(p) }, s.exercises, at, now), hands = handsOf(ex.twoHanded).filter((h) => n?.[h]);
  if (!n || !hands.length) return null;
  const reps = nextReps(s.workouts, block, { ...p, role: roleOf(p) }, ex, at, now);
  const max = maxFor(s.workouts, ex, s.exercises, at, now), pct = pctOf(n[hands[0]], max?.kg[hands[0]]);
  return <small className="kgline" title="Ciężar na najbliższy raz">{hands.map((h) => `${h === 'B' ? '' : `${h} `}${fmt(n[h])}`).join(' · ')} kg{reps != null ? ` × ${reps}` : ''}{pct != null ? ` · ${pct}%` : ''}</small>;
}
