import type { Block } from './types.ts';
import { useInsight } from './Insight.tsx';
import { planSpan, proposal, weeksText, withLength } from './length.ts';
import { fmtDate, weeksOf } from './logic.ts';
import { save } from './store.ts';
import { go } from './ui.tsx';

/** How far the running plan is, and a proposal to end it sooner or go on when the results say so. */
export function PlanEnd({ block, only }: { block: Block; /** Just the proposal, if there is one. */ only?: boolean }) {
  const { s, now, results } = useInsight(), span = planSpan(s.workouts, block, now);
  if (!span || block.status !== 'active') return null;
  const p = proposal(block, span, results.find((r) => r.block.id === block.id), now), set = (weeks: number, why = '') => save('blocks', withLength(block, weeks, now, why));
  if (only && !p) return null;
  return (
    <div className={`planend ${only ? 'card' : ''}`}>
      {!only && <>      <div className="track" role="img" aria-label={`Tydzień ${span.week} z ${span.weeks}`}><i style={{ width: `${Math.min(100, ((span.week - 1) / span.weeks) * 100 + 100 / span.weeks / 2)}%` }} /></div>
      <small>{span.left < 0 ? `Planowany koniec był ${fmtDate(span.end)}` : `Do ${fmtDate(span.end)}`}{!p && span.left >= 0 && span.left < 7 && ' · ostatni tydzień, zrób test maksów'}</small></>}
      {p && (
        <div className={`proposal ${p.kind}`}>
          <b>{p.kind === 'longer' ? `Wydłużyć do ${p.weeks} tygodni?` : p.kind === 'shorter' ? `Skrócić do ${p.weeks} tygodni?` : 'Plan dobiegł końca'}</b><span>{p.why}</span>
          <div className="actions">
            {p.kind === 'over' ? <><button type="button" className="primary" onClick={() => go('maksy')}>Test maksów</button><button type="button" className="ghost" onClick={() => go('plan')}>Następny plan</button><button type="button" className="ghost" onClick={() => set(p.weeks)}>Jeszcze 2 tygodnie</button></>
              : <><button type="button" className="primary" onClick={() => set(p.weeks, p.why)}>{p.kind === 'longer' ? 'Wydłuż' : 'Skróć'}</button><button type="button" className="ghost" onClick={() => set(span.weeks, p.why)}>Zostaw {span.weeks}</button></>}
          </div>
        </div>
      )}
    </div>
  );
}

const LENGTHS = [4, 6, 8, 10, 12];
/** For how long the plan is meant. */
export function LengthCard({ block }: { block: Block }) {
  const { now } = useInsight(), weeks = weeksOf(block), list = [...new Set([...LENGTHS, weeks])].sort((a, b) => a - b);
  // Before the start it is only a setting; later each change is kept with its date.
  const set = (n: number) => n !== weeks || !block.weeks ? save('blocks', block.status === 'active' && n !== weeks ? withLength(block, n, now) : { ...block, weeks: n }) : undefined;
  return (
    <section className="card">
      <h2>Na jak długo</h2>
      <div className="chips" role="group" aria-label="Długość planu w tygodniach">{list.map((n) => <button type="button" key={n} aria-pressed={n === weeks} aria-label={weeksText(n)} onClick={() => set(n)}>{n} tyg.</button>)}</div>
      <p className="muted">Gdy plan nie działa, zaproponuję skrócenie. Gdy pod koniec dalej rośniesz, zaproponuję wydłużenie.</p>
      <PlanEnd block={block} />
    </section>
  );
}
/** Earlier changes of the length, for the report. */
export const LengthLog = ({ block }: { block: Block }) => <>{(block.lengths ?? []).filter((x) => x.from !== x.to).map((x) => <p key={x.date + x.to} className="muted">{fmtDate(x.date)}: {x.to > x.from ? 'wydłużony' : 'skrócony'} z {x.from} do {x.to} tygodni{x.why && `. ${x.why}`}</p>)}</>;
