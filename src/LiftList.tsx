import type { ReactNode } from 'react';
import type { Hand } from './types.ts';
import { DIRECTIONS } from './seed.ts';

export interface LiftRow { key: string; name: string; /** What is lifted now, in one line. */ now: string; direction: string; /** Above 0 it grew. */ up: number; change: string; hands: Hand[]; points: { date: string; kg: Partial<Record<Hand, number | null>> }[] }

const W = 72, H = 30;
/** Only the shape of the change; the numbers stand next to it. */
function Spark({ r }: { r: LiftRow }) {
  const v = r.points.flatMap((p) => Object.values(p.kg).filter((n) => n != null)), lo = Math.min(...v), hi = Math.max(...v), t = r.points.map((p) => Date.parse(p.date)), span = t.at(-1)! - t[0] || 1;
  if (r.points.length < 2) return <i />;
  return <svg viewBox={`0 0 ${W} ${H}`} className="chart" aria-hidden="true">{r.hands.map((h) => <path key={h} className={`line ${h}`} d={r.points.flatMap((p, i) => (p.kg[h] ? [`${(3 + ((t[i] - t[0]) / span) * (W - 6)).toFixed(1)},${(H - 4 - ((p.kg[h]! - lo) / (hi - lo || 1)) * (H - 8)).toFixed(1)}`] : [])).map((q, i) => `${i ? 'L' : 'M'}${q}`).join('')} />)}</svg>;
}

/** The exercises to pick from on a computer, looking like the list of the history: groups by direction, the chosen one marked. */
export function LiftList({ label, rows, chosen, onPick, note }: { label: string; rows: LiftRow[]; chosen: string; onPick: (key: string) => void; note?: ReactNode }) {
  const at = (d: string) => { const i = DIRECTIONS.indexOf(d); return i < 0 ? DIRECTIONS.length : i; }, groups = [...new Set(rows.map((r) => r.direction))].sort((a, b) => at(a) - at(b));
  return (
    <nav className="mlist lifts" aria-label={label}>
      {groups.map((d) => { const list = rows.filter((r) => r.direction === d); return (
        <div key={d}><h3>{d}<small>{list.length}</small></h3>
          {list.map((r) => <button type="button" key={r.key} aria-pressed={r.key === chosen} onClick={() => { onPick(r.key); scrollTo(0, 0); }}>
            <span><b>{r.name}</b><small>{r.now}</small><small className={r.up > 0 ? 'up' : r.up < 0 ? 'down' : ''}>{r.up > 0 ? '▲ ' : r.up < 0 ? '▼ ' : ''}{r.change}</small></span><Spark r={r} /></button>)}</div>); })}
      {note && <small className="muted">{note}</small>}
    </nav>
  );
}
/** The bar over the chosen exercise. */
export const LiftHead = ({ name, note, children }: { name: string; note?: string; children?: ReactNode }) => <div className="lifthead"><span><h2>{name}</h2>{note && <small>{note}</small>}</span>{children}</div>;
