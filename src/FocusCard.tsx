import { AIMS, type Aim } from './effect.ts';
import type { Block } from './types.ts';
import { chosen, toggleDirection } from './focus.ts';
import { DIRECTIONS } from './seed.ts';

/** What the block should be about; RatingCard says whether the plan delivers it. */
export function FocusCard({ block, onPriorities, onAim }: { block: Block; onPriorities: (p: string) => void; onAim: (a: Aim) => void }) {
  const picked = chosen(block);
  return (
    <section className="card focus">
      <h2>Na czym się skupiam</h2>
      <div className="aimpick" role="group" aria-label="Po co jest ten plan">{AIMS.map(([id, name]) => <button type="button" key={id} aria-pressed={(block.aim ?? 'both') === id} onClick={() => onAim(id)}>{name}</button>)}</div>
      <div className="chips" role="group" aria-label="Kierunki, na których się skupiam">
        {DIRECTIONS.filter((d) => d !== 'Inne').map((d) => <button type="button" key={d} aria-pressed={picked.includes(d)} onClick={() => onPriorities(toggleDirection(block, d))}>{d}</button>)}
      </div>
    </section>
  );
}
