import { useState } from 'react';
import { KIND_NAME, lessons, NEED, planChanges, type Outcome, type PlanChange } from './changes.ts';
import { fmt, fmtDate, plural } from './logic.ts';
import { save, useStore } from './store.ts';

const pct = (n: number) => { const v = Math.round(n * 1000) / 10; return `${v > 0 ? '+' : v < 0 ? '−' : ''}${fmt(Math.abs(v))}%`; };
const WORD: Record<Outcome, string> = { wait: 'za wcześnie', short: 'za krótko', none: '', helped: 'pomogło', same: 'bez różnicy', worse: 'gorzej' };
const PAGE = 5;

/** The journal of plan changes: what was changed, what for, and whether it moved anything. */
export function ChangesCard({ blockId }: { blockId?: string }) {
  const s = useStore(), all = planChanges(s.workouts, s.blocks, s.exercises).filter((c) => !blockId || c.blockId === blockId), [shown, setShown] = useState(PAGE), [editing, setEditing] = useState(''), learned = blockId ? [] : lessons(all);
  const why = (c: PlanChange) => s.blocks.find((b) => b.id === c.blockId)?.why?.[c.key] ?? '';
  const write = (c: PlanChange, text: string) => {
    const b = s.blocks.find((x) => x.id === c.blockId);
    if (b && text.trim() !== why(c)) save('blocks', { ...b, why: { ...b.why, [c.key]: text.trim() } });
    setEditing('');
  };
  return (
    <section className="card planlog">
      <h2>Zmiany w planie</h2>
      {!all.length && <p className="muted">Gdy coś stoi, zmień w planie jedną rzecz. Zmiana zapisze się tu sama po pierwszym treningu, a po {NEED} sesjach zobaczysz, czy pomogła.</p>}
      {all.slice(0, shown).map((c) => {
        const text = why(c), known = s.blocks.some((b) => b.id === c.blockId);
        return (
          <div key={c.key + c.what.join()} className="planchange">
            <span><small>{fmtDate(c.date)}{c.stuck >= 3 && ` · stało od ${c.stuck} sesji`}</small><b>{c.name}</b>{c.what.map((t) => <span key={t}>{t}</span>)}
              {editing === c.key ? <input autoFocus aria-label={`Powód: ${c.name}`} placeholder="Dlaczego?" defaultValue={text} onBlur={(e) => write(c, e.target.value)} onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()} />
                : known && <button type="button" className="inlink" onClick={() => setEditing(c.key)}>{text ? `„${text}”` : 'Dopisz powód'}</button>}</span>
            {c.outcome !== 'none' && <span className={`outcome ${c.outcome}`}><b>{WORD[c.outcome]}</b>
              <small>{c.after != null ? <>{c.before != null && <>przed {pct(c.before)}<br /></>}po {c.rough && '≈ '}{pct(c.after)}</> : c.outcome === 'wait' ? `${c.sessions} z ${NEED} sesji` : `tylko ${plural(c.sessions, 'sesja', 'sesje', 'sesji')}`}</small></span>}
          </div>
        );
      })}
      {all.length > shown && <button type="button" className="ghost" onClick={() => setShown(shown + 20)}>Pokaż starsze ({all.length - shown})</button>}
      {learned.length > 0 && <><h3>Co u Ciebie zadziałało</h3>
        <div className="lines">{learned.map((l) => <div key={l.kind}><span>{KIND_NAME[l.kind]}<small>średnio {pct(l.mean)}</small></span><b>{l.helped} z {l.tried}</b></div>)}</div></>}
      {all.some((c) => c.after != null) && <p className="muted">Porównuję najlepszy wynik po zmianie z poziomem tuż przed nią. ≈ znaczy inną liczbę powtórzeń, przeliczoną szacunkowo. To wskazówka, nie dowód: wpływ mają też sen, sparingi i inne ćwiczenia.</p>}
    </section>
  );
}
