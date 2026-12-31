import type { Block, Exercise } from './types.ts';
import { at, forecast, ownSlope, type Forecast, type Phase, type Series } from './forecast.ts';
import { builders, builtPace, estimateTrack, type Builder, type Lift } from './insight.ts';
import { addDays, fmt, plural } from './logic.ts';

/** Everything known about where a max is and where it goes: its worth today, the lifts behind it, the forecast. */
export function maxOutlook(m: Series, ctx: { series: Series[]; all: Lift[]; plan: Phase[]; block?: Block; exercises: Exercise[]; now: string }) {
  const { series, all, plan, block, exercises, now } = ctx, by = m.kind === 'max' ? builders(m, block, exercises, all, now) : [], pace = builtPace(by), usual = ownSlope(series, m, plan);
  const e = m.hands.flatMap((hand) => { const x = estimateTrack(m, hand, all, now); return x ? [{ ...x, hand }] : []; });
  return { by, pace, usual, e, f: m.hands.flatMap((h): Forecast[] => { const f = forecast(m, h, plan, now, e.find((x) => x.hand === h), usual, pace); return f ? [f] : []; }) };
}

const pct = (n: number) => `${n >= 0.0005 ? '+' : n <= -0.0005 ? '−' : ''}${fmt(Math.round(Math.abs(n) * 1000) / 10)}%`;
/** Which exercises of the running plan build a max, how they grow and what that gives. */
export function Builders({ by, f, now }: { by: Builder[]; f: Forecast[]; now: string }) {
  const known = by.some((r) => r.growth != null), day = addDays(now, 56), ahead = f.flatMap((x) => { const v = at(x, day); return v ? [`${x.hand === 'B' ? '' : `${x.hand} `}${fmt(Math.round(v.mid * 2) / 2)}`] : []; });
  return (
    <div className="builders">
      <h3>Co buduje ten maks</h3>
      {by.length ? <div className="lines">{by.map((r) => (
        <div key={r.id}><span>{r.name}<small>{r.same ? 'to samo ćwiczenie' : r.fit >= 0.9 ? 'te same mięśnie' : 'część tych mięśni'} · {plural(Math.round(r.sets), 'seria', 'serie', 'serii')} na tydzień</small></span>
          <b className={r.growth == null ? 'muted' : r.growth > 0.005 ? 'up' : r.growth < -0.005 ? 'down' : 'muted'}>{r.growth == null ? <small>za mało treningów</small> : <>{r.growth > 0.005 ? '▲ ' : r.growth < -0.005 ? '▼ ' : ''}{pct(r.growth)}<small>na 4 tyg.</small></>}</b>
          <span className="track" role="img" aria-label={`${Math.round(r.share * 100)}% wpływu na ten maks`}><i style={{ width: `${r.share * 100}%` }} /></span></div>
      ))}</div> : <p className="notice">W obecnym planie nic nie ćwiczy tych mięśni, więc ten maks raczej nie urośnie.</p>}
      {known && ahead.length > 0 && <div className="ahead"><span>Jeśli dalej tak pójdzie, za 8 tygodni</span><b>ok. {ahead.join(' · ')} kg</b></div>}
      {by.length > 0 && <small className="muted">{known ? `Pasek: ile dane ćwiczenie dokłada do tego maksa.${by.some((r) => r.same && r.growth != null) ? ' Prognoza idzie za tym samym ćwiczeniem.' : by.every((r) => r.part === 1) ? ' Ten maks sprawdza plan, więc zakładam, że rośnie tak jak te ćwiczenia. Poprawi to test.' : ' Siła przenosi się tylko częściowo, więc maksowi liczę najwyżej połowę wzrostu tych ćwiczeń.'}` : 'Po 3 treningach w co najmniej 2 tygodnie zobaczysz, jak ćwiczenia rosną i ile to da maksowi.'}</small>}
    </div>
  );
}
