import type { ReactNode } from 'react';
import type { Hand } from './types.ts';
import { fmt } from './logic.ts';

export interface Column { hand: Hand; kg: number | null; goal: number | null; /** Instead of what is missing. */ say?: string }
export interface ColumnGroup { key: string; name?: string; note?: string; hands: Column[]; /** In place of the columns when there is no max. */ empty?: ReactNode }
const HAND = { P: 'Prawa', L: 'Lewa', B: 'Oburącz' };

export const ColumnsKey = ({ rough }: { /** Some of today's numbers come from trainings, not from a test. */ rough: boolean }) => <p className="legend"><span><i className="now" />teraz, kg</span><span><i className="goal" />cel, kg</span>{rough && <span>teraz = szacunek z treningów od ostatniego testu</span>}</p>;
/** Today's kilograms next to the kilograms aimed at: what is missing is seen at once. The same picture for ratios and goals. */
export function Columns({ groups, small }: { groups: ColumnGroup[]; small?: boolean }) {
  const top = Math.max(1, ...groups.flatMap((g) => g.hands.flatMap((h) => [h.kg ?? 0, h.goal ?? 0])));
  return (
    <div className={`columns ${small ? 'low' : ''}`}>{groups.map((g) => (
      <div key={g.key}>
        <div className="pairs">{g.empty ?? g.hands.map((h) => { const left = h.goal == null || h.kg == null ? 0 : Math.round((h.goal - h.kg) * 10) / 10; return (
          <div key={h.hand} role="img" aria-label={`${g.name ? `${g.name}, ` : ''}${HAND[h.hand]}: ${h.kg == null ? 'brak maksa' : `teraz ${fmt(h.kg)} kg`}${h.goal != null ? `, cel ${fmt(h.goal)} kg` : ''}`}>
            <div className="cols">{h.kg != null && <span style={{ height: `${(h.kg / top) * 100}%` }} className={`now ${h.hand}`}><b>{fmt(h.kg)}</b></span>}{h.goal != null && <span style={{ height: `${(h.goal / top) * 100}%` }} className="goal"><b>{fmt(h.goal)}</b></span>}</div>
            <small>{HAND[h.hand]}</small><em className={left > 0 ? 'short' : 'done'}>{h.say ?? (h.goal == null ? '' : h.kg == null ? 'brak maksa' : left > 0 ? `brakuje ${fmt(left)}\u00a0kg` : '✓ jest')}</em></div>); })}</div>
        {g.name && <b>{g.name}</b>}{g.note && <small>{g.note}</small>}
      </div>))}</div>
  );
}
