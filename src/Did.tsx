import type { Hand, WorkoutItem } from './types.ts';
import { handSummary } from './logic.ts';

/** What one hand did, short: „36 kg × 5/5/5” reads quicker as 36 kg 3×5. */
export const Did = ({ i, h }: { i: WorkoutItem; h: Hand }) => <>{handSummary(i, h).split(', ').map((t) => {
  const [kg, reps] = t.includes(' kg × ') ? t.split(' kg × ') : ['', t], list = reps.replace(' s', '').split('/');
  return <span key={t} className="did">{kg && <b>{kg} kg</b>} {list.length > 1 && list.every((r) => r === list[0]) ? `${list.length}×${list[0]}${reps.endsWith(' s') ? ' s' : ''}` : reps}</span>;
})}</>;
