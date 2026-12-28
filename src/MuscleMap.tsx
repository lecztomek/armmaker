import type { CSSProperties } from 'react';
import type { Block, Exercise } from './types.ts';
import { muscleDays, type Link } from './analysis.ts';
import { fmt } from './logic.ts';

/** The more sets, the darker the cell. */
export const shade = (x: number, top: number): CSSProperties | undefined => (x ? { background: `color-mix(in srgb, var(--accent) ${Math.round(12 + 88 * Math.min(1, x / top))}%, var(--card))` } : undefined);

/** Muscles against the days of the cycle: how hard each day is for each of them and where two days in a row meet. */
export function MuscleMap({ block, exercises }: { block: Block; exercises: Exercise[] }) {
  const rows = muscleDays(block, exercises), n = block.days.length;
  if (!rows.length) return null;
  const top = Math.max(6, ...rows.flatMap((r) => r.sets));
  /** Pairs of days with the muscles that meet there. */
  const pairs = (kind: Link) => block.days.flatMap((_, i) => { const hit = rows.filter((r) => r.next[i] === kind).map((r) => `${r.name.toLowerCase()} ${fmt(r.sets[i])} i ${fmt(r.sets[(i + 1) % n])}`); return hit.length ? [{ i, text: hit.join(', ') }] : []; });
  const list = (kind: Link, title: string) => { const p = pairs(kind); return p.length > 0 && <div className={`meet ${kind}`}><b><i className={`${kind}`} />{title}</b><ul>{p.map(({ i, text }) => <li key={i}>Dzień {i + 1} i {((i + 1) % n) + 1}{i === n - 1 && ' (następny cykl)'}: {text}</li>)}</ul></div>; };
  return (
    <section className="card musclemap">
      <h2>Mięśnie dzień po dniu</h2>
      <div className="mapbox"><table style={{ '--n': n } as CSSProperties}>
        <thead><tr><th>Serie na mięsień</th>{block.days.map((d, i) => <th key={d.id} className={d.rest ? 'off' : ''}>{i + 1}<small>{d.rest ? 'wolne' : d.name}</small></th>)}</tr></thead>
        <tbody>{rows.map((r) => <tr key={r.name}><th>{r.name}</th>{r.sets.map((x, i) => {
          const from = r.next[(i - 1 + n) % n], to = r.next[i], part = x / top;
          return <td key={i} className={`${block.days[i].rest ? 'off' : ''} ${from ? `from-${from}` : ''} ${to ? `to-${to}` : ''}`}>
            <span className={part > 0.65 ? 'dark' : ''} style={shade(x, top)}>{x ? fmt(x) : ''}</span></td>;
        })}</tr>)}</tbody>
      </table></div>
      {list('heavy', 'Ciężko dzień po dniu')}
      {list('light', 'Pracują dzień po dniu')}
      {!pairs('heavy').length && !pairs('light').length && <p className="muted">Żaden mięsień nie pracuje mocno dwa dni z rzędu.</p>}
      <small className="muted">Im ciemniej, tym więcej serii. Kreska łączy dni z rzędu, w których mięsień dostaje po co najmniej 2 serie. Bursztynowa: w obu dniach ma ciężkie ćwiczenie główne (od 3 serii). Mięsień poboczny liczy się za pół serii.</small>
    </section>
  );
}
