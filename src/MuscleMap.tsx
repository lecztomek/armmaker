import { useState, type CSSProperties } from 'react';
import type { Block, Exercise } from './types.ts';
import { freshOf, muscleDays, type MuscleDays } from './analysis.ts';
import { fmt } from './logic.ts';
import { OVERLAP, Why } from './Why.tsx';
import { Chips, useWide } from './ui.tsx';

/** Strength and size have colours of their own, never used for the overlap. */
export const KindLegend = () => <p className="fresh-legend"><span><i className="strength" />siła</span><span><i className="mass" />hipertrofia</span></p>;
/** What the three colours mean; the same in the map, the sessions and the exercise picker. */
export const FreshLegend = () => <p className="fresh-legend"><span><i className="heavy" />ciężko dzień po dniu</span><span><i className="light" />pracuje też dzień obok</span><span><i className="fresh" />świeży</span></p>;

type Kind = 'all' | 'strength' | 'mass';
/** Muscles against the days of the cycle, coloured by whether they also work on the day next to it. */
export function MuscleMap({ block, exercises }: { block: Block; exercises: Exercise[] }) {
  // Two columns a day need a computer; a phone shows one kind at a time.
  const wide = useWide(), [pick, setPick] = useState<Kind>('all');
  const rows = muscleDays(block, exercises), n = block.days.length;
  if (!rows.length) return null;
  const cell = (r: MuscleDays, i: number, kind: Kind) => {
    const x = kind === 'all' ? r.sets[i] : kind === 'strength' ? r.strong[i] : r.big[i];
    return <td key={`${i}${kind}`} className={`${block.days[i].rest ? 'off' : ''} ${kind === 'strength' && wide ? 'first' : ''}`}><span className={!r.sets[i] || !x ? '' : kind === 'all' ? freshOf(r, i) : kind}>{x ? fmt(x) : ''}</span>{kind !== 'all' && <i className={r.sets[i] ? freshOf(r, i) : ''} />}</td>;
  };
  const cols = (i: number) => (wide && !block.days[i].rest ? 2 : 1);
  return (
    <section className="card musclemap">
      <h2>Mięśnie dzień po dniu</h2>
      {(wide || pick !== 'all') && <KindLegend />}
      <FreshLegend />
      {!wide && <Chips label="Które serie" options={[['all', 'Razem'], ['strength', 'Siła'], ['mass', 'Hipertrofia']] as const} value={pick} onChange={setPick} />}
      <div className="mapbox"><table style={{ '--n': n } as CSSProperties}>
        <thead><tr><th>Serie na mięsień</th>{block.days.map((d, i) => <th key={d.id} colSpan={cols(i)} className={d.rest ? 'off' : 'first'}>{i + 1}<small>{d.rest ? 'wolne' : d.name}</small></th>)}</tr>
          {wide && <tr className="kindrow"><th />{block.days.map((d) => (d.rest ? <th key={d.id} /> : [<th key={d.id} className="first"><b className="kind strength">siła</b></th>, <th key={`${d.id}m`}><b className="kind mass">hipertr.</b></th>]))}</tr>}</thead>
        <tbody>{rows.map((r) => <tr key={r.name}><th>{r.name}</th>{block.days.map((_, i) => (cols(i) === 2 ? [cell(r, i, 'strength'), cell(r, i, 'mass')] : cell(r, i, wide ? 'all' : pick)))}</tr>)}</tbody>
      </table></div>
      <small className="muted">Liczby to serie skuteczne: jedna seria może budować i siłę, i mięsień, więc liczy się w obu kolumnach. Przykład: 3×5 daje 3 na siłę i 2,5 na hipertrofię, 3×10 daje 1,5 i 3, a 3×Iso10 daje 3 i tylko 1. Mięsień poboczny liczy się za pół. Pasek pod liczbą mówi o nakładaniu. Prawie czarny: w obu dniach ciężkie ćwiczenie główne od 3 serii. Średni odcień: w obu dniach co najmniej 2 serie.</small>
      <Why list={OVERLAP} />
    </section>
  );
}
