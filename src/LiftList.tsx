import type { ReactNode } from 'react';
import { DIRECTIONS } from './seed.ts';

/** One line of the list: a name and one number, nothing more. */
export interface LiftRow { key: string; name: string; value: string; direction: string; tone?: 'up' | 'down' | ''; /** How it is doing now. */ state?: ReactNode }
const at = (d: string) => { const i = DIRECTIONS.indexOf(d); return i < 0 ? DIRECTIONS.length : i; };

/** The exercises to pick from on a computer. The first entry is the view of all of them together, the others show one and only one. */
export function LiftList({ label, head, rows, chosen, onPick }: { label: string; /** What the number is. */ head: string; rows: LiftRow[]; /** Empty: all together. */ chosen: string; onPick: (key: string) => void }) {
  const pick = (key: string) => { onPick(key); scrollTo(0, 0); };
  return (
    <nav className="mlist lifts" aria-label={label}><div>
      <button type="button" className="all" aria-pressed={!chosen} onClick={() => pick('')}><b>Ogólnie</b><em>{head}</em></button>
      {[...rows].sort((a, b) => at(a.direction) - at(b.direction) || a.name.localeCompare(b.name, 'pl')).map((r) => <button type="button" key={r.key} aria-pressed={r.key === chosen} onClick={() => pick(r.key)}><span>{r.name}{r.state}</span><em className={r.tone}>{r.value}</em></button>)}
    </div></nav>
  );
}
/** The bar over the chosen exercise. */
export const LiftHead = ({ name, note, children }: { name: string; note?: string; children?: ReactNode }) => <div className="lifthead"><span><h2>{name}</h2>{note && <small>{note}</small>}</span>{children}</div>;
