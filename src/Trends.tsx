import { useState, type ReactNode } from 'react';
import type { Plateau } from './plateau.ts';
import { ProgressChart } from './Chart.tsx';
import { AHEAD, allSeries, at, phases, stagnation, type Series } from './forecast.ts';
import { maxOutlook } from './Builders.tsx';
import { planChanges } from './changes.ts';
import { lifts } from './insight.ts';
import { grown, signed } from './Insight.tsx';
import { LiftHead, LiftList } from './LiftList.tsx';
import { addDays, fmt, fmtDate, plural, today } from './logic.ts';
import { PlateauPanel, StateWord, usePlateaus } from './PlateauCard.tsx';
import { useStore } from './store.ts';
import { Chips, More, useWide } from './ui.tsx';

const one = (n: number) => fmt(Math.round(n * 10) / 10);
const tag = (h: string) => (h === 'B' ? '' : `${h} `);

const inRow = (wide: boolean, list: ReactNode) => (wide ? <div className="ahead3">{list}</div> : list);
type Plan = ReturnType<typeof phases>;
/** One exercise: its chart, forecast and results. `inline`: under its row in the list of a phone. */
function Lift({ series, list, every, plan, inline, setKey }: { series: Series; list: Series[]; every: Series[]; plan: Plan; inline?: boolean; setKey: (key: string) => void }) {
  const s = useStore(), now = today(), wide = useWide(), current = plan.find((p) => p.to >= now && p.from <= now);
  const focus = (dir: string) => current?.focus(dir) === 'progress';
  const { usual: pace, e: found, f: forecasts } = maxOutlook(series, { series: every, all: lifts(s.workouts, s.exercises), plan, now, exercises: s.exercises, block: s.blocks.find((b) => b.status === 'active') });
  const est = series.hands.map((h) => ({ h, e: found.find((x) => x.hand === h) ?? null }));
  const marks = planChanges(s.workouts, s.blocks, s.exercises).filter((c) => c.exerciseId === series.exerciseId && series.points.some((p) => p.date === c.date)).map((c) => ({ date: c.date, text: c.what.join(', ') }));
  const last = Object.fromEntries(series.hands.map((h) => [h, series.points.filter((p) => p.kg[h] != null).at(-1)?.kg[h]]));
  const gap = last.P && last.L ? last.P - last.L : null;
  const stuck = focus(series.direction) ? stagnation(series) : 0;
  const ahead = addDays(now, AHEAD), near = forecasts.map((f) => ({ ...f, points: f.points.filter((p) => p.date <= ahead) }));
  const basis = forecasts[0]?.basis, role = current?.focus(series.direction);
  const variants = list.filter((x) => x.exerciseId === series.exerciseId), note = `${series.detail} · ${plural(series.points.length, 'sesja', 'sesje', 'sesji')} od ${fmtDate(series.points[0].date)}`;
  const standing = usePlateaus().find((p) => p.key === series.key);
  const inside = (
    <>
        {variants.length > 1 && <Chips label="Które serie" options={variants.map((x) => [x.key, x.detail] as const)} value={series.key} onChange={setKey} />}
        {standing && <PlateauPanel key={`stands-${series.key}`} p={standing} />}
        <ProgressChart key={series.key} series={series} forecasts={near} plan={plan} goals={{}} now={now} marks={marks} height={wide ? 380 : 250} />
        {stuck >= 4 && !standing && <p className="notice">⚠ Stagnacja: ciężar nie wzrósł od {stuck} sesji.</p>}
        {est.some((x) => x.e) && <div className="facts"><div><span>Szacowany maks dziś<small>{est.some((x) => x.e?.same) ? 'z serii roboczych od ostatniego testu' : 'z ćwiczeń na te same mięśnie od ostatniego testu, liczonych najwyżej za połowę'}</small></span><b>{est.flatMap(({ h, e }) => (e ? [`${tag(h)}${one(e.y)}`] : [])).join(' · ')} kg</b></div></div>}
        {forecasts.length > 0 && (
          <div className="facts">
            <h3>Prognoza</h3>
            {inRow(wide, [4, 8, 12].map((n) => { const d = addDays(now, n * 7); return <div key={n}><span>Za {n} {n === 4 ? 'tygodnie' : 'tygodni'}<small>{fmtDate(d)}</small></span><b>{forecasts.map((f) => { const v = at(f, d); return v ? `${tag(f.hand)}${one(v.mid)}` : ''; }).filter(Boolean).join(' · ')} kg</b></div>; }))}
            <More title="Jak to liczę"><p className="muted">Krzywa logarytmiczna: na początku rośnie szybko, potem coraz wolniej. W kolorowym zakresie powinny się zmieścić mniej więcej 2 wyniki z 3. {basis === 'lifts' ? 'Tempo biorę ze wzrostu ćwiczeń, które budują ten maks. Test tylko potwierdza albo poprawia poziom.' : basis === 'own' ? `Tempo z Twoich sesji${pace != null ? ', trochę wyrównane tempem innych ćwiczeń' : ''}; nowsze wyniki liczą się bardziej.` : basis === 'others' ? 'Tu jest jeszcze za mało wyników, więc tempo biorę z przyrostów w Twoich innych ćwiczeniach.' : 'Nie ma jeszcze przyrostów do policzenia, więc przyjmuję typowe ok. 5% na 8 tygodni.'}{basis === 'lifts' ? '' : role === 'size' ? ' Obecny plan buduje tu mięsień, nie maksa, więc linię rysuję płasko.' : role && role !== 'progress' && ' Obecny plan nie rozwija tego kierunku, więc linia jest płaska.'}</p></More>
          </div>
        )}
        {gap != null && Math.abs(gap) >= 0.1 && <p>Różnica rąk: <b>{gap > 0 ? 'prawa' : 'lewa'} mocniejsza o {fmt(Math.abs(gap))} kg</b> ({one((Math.abs(gap) / Math.max(last.P!, last.L!)) * 100)}%)</p>}
        <details open={wide}>
          <summary>Tabela wyników</summary>
          <table className="data"><thead><tr><th>Data</th>{series.hands.map((h) => <th key={h}>{h === 'B' ? 'kg' : `${h} (kg)`}</th>)}</tr></thead>
            <tbody>{[...series.points].reverse().map((p) => <tr key={p.date}><td>{fmtDate(p.date)}</td>{series.hands.map((h) => <td key={h}>{fmt(p.kg[h])}</td>)}</tr>)}</tbody></table>
        </details>
    </>
  );
  if (inline) return <div className="column"><small className="muted">{note}</small>{inside}</div>;
  return (
    <section className="card liftcard">
      <LiftHead name={series.name} note={note}>{focus(series.direction) && <span>★ plan to rozwija</span>}</LiftHead>
      {inside}
    </section>
  );
}
const kgsOf = (x: Series, first = false) => x.hands.flatMap((h) => { const v = x.points.filter((p) => p.kg[h]).at(first ? 0 : -1)?.kg[h]; return v ? [`${tag(h)}${fmt(v)}`] : []; }).join(' · ');
/** On a phone: a row that opens under itself, the same as the records in Maksy. */
function LiftRow({ x, state, start, ...rest }: { state?: Plateau; /** Opened from another screen. */ start?: boolean; x: Series; list: Series[]; every: Series[]; plan: Plan }) {
  const [open, setOpen] = useState(!!start), [key, setKey] = useState(state?.key ?? x.key), series = rest.list.find((o) => o.key === key) ?? x;
  return (
    <details className="maxes" open={open}>
      <summary onClick={(e) => { e.preventDefault(); setOpen(!open); }}><span><b>{x.name}</b><StateWord p={state} /></span>{x.hands.map((h) => { const v = x.points.flatMap((p) => p.kg[h] ?? []), d = v.length > 1 ? v.at(-1)! - v[0] : 0; return v.length > 0 && <span key={h} className={`max-${h}`}><b>{fmt(v.at(-1))}<em> kg</em></b>{d !== 0 && <small>{d > 0 ? '+' : '−'}{fmt(Math.abs(d))} kg</small>}</span>; })}</summary>
      {open && <Lift inline series={series} setKey={setKey} {...rest} />}
    </details>
  );
}

/** Working weights: all exercises, or the one that was picked with its chart and forecast. */
export function Trends({ pick }: { pick?: string }) {
  const s = useStore(), now = today(), wide = useWide();
  const states = usePlateaus(), stateOf = (id: string) => states.find((p) => p.exerciseId === id && p.state === 'stuck') ?? states.find((p) => p.exerciseId === id);
  const [key, setKey] = useState((pick && stateOf(pick)?.key) || '');
  const plan = phases(s.workouts, s.blocks, s.exercises, now);
  const current = plan.find((p) => p.to >= now && p.from <= now);
  const focus = (dir: string) => current?.focus(dir) === 'progress';
  const every = allSeries(s.workouts, s.exercises), list = every.filter((x) => x.kind === 'work')
    .sort((a, b) => Number(focus(b.direction)) - Number(focus(a.direction)) || b.points.length - a.points.length || a.name.localeCompare(b.name, 'pl'));
  if (!list.length) return <p className="empty">Wykres pojawi się po pierwszym treningu z ciężarem. Testy i rekordy są w części Maksy.</p>;
  const series = list.find((x) => x.key === key) ?? [...list].sort((a, b) => b.points.length - a.points.length)[0];
  // One line per exercise; its kinds of sets are picked over the chart.
  const main = [...new Set(list.map((x) => x.exerciseId))].map((id) => list.filter((x) => x.exerciseId === id).sort((a, b) => b.points.length - a.points.length)[0]);
  if (!wide) return (
    <section className="card"><h2>Ciężary robocze</h2><div className="maxtable"><div className="maxhead"><span>Ćwiczenie</span><span>Prawa</span><span>Lewa</span></div>
      {main.map((x) => <LiftRow key={x.key} x={x} state={stateOf(x.exerciseId)} start={x.exerciseId === pick} {...{ list, every, plan }} />)}</div>
      <small className="muted">Mała liczba to zmiana od pierwszego wyniku. Dotknij ćwiczenia, żeby zobaczyć wykres i prognozę.</small></section>
  );
  const text = (x: typeof series) => (x.points.length < 2 ? '–' : signed(grown(x))), tone = (x: typeof series) => (grown(x) > 0.05 ? 'up' : grown(x) < -0.05 ? 'down' : ''), chosen = list.find((x) => x.key === key), top = Math.max(1, ...list.map((x) => Math.abs(grown(x))));
  return (
    <div className="master"><LiftList label="Ćwiczenia" head="zmiana" rows={main.map((x) => ({ key: x.key, name: x.name, value: text(x), direction: x.direction, tone: tone(x), state: <StateWord p={stateOf(x.exerciseId)} /> }))} chosen={chosen ? main.find((x) => x.exerciseId === chosen.exerciseId)!.key : ''} onPick={(k) => { const own = list.find((x) => x.key === k); setKey((own && stateOf(own.exerciseId)?.key) || k); }} />
      <div className="mdetail">{chosen ? <Lift series={series} {...{ list, every, plan, setKey }} /> : <section className="card liftcard"><LiftHead name="Wszystkie ćwiczenia" note="od pierwszego do ostatniego wyniku" />
        <table className="data rows allgrown"><thead><tr><th>Ćwiczenie</th><th className="r">Start</th><th className="r">Teraz</th><th colSpan={2}>Zmiana</th></tr></thead>
          <tbody>{[...list].sort((a, b) => grown(b) - grown(a)).map((x) => <tr key={x.key} className="link" onClick={() => { setKey(x.key); scrollTo(0, 0); }}><td><button type="button" className="cell">{x.name}<small>{x.detail}</small></button></td><td className="r">{kgsOf(x, true)} kg</td><td className="r"><b>{kgsOf(x)} kg</b></td><td className={`r ${tone(x)}`}>{text(x)}</td><td className="barcell"><i className={tone(x)} style={{ width: `${(Math.abs(grown(x)) / top) * 100}%` }} /></td></tr>)}</tbody></table></section>}</div></div>
  );
}
