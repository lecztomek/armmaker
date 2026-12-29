import { useState, type ReactNode } from 'react';
import { ProgressChart } from './Chart.tsx';
import { AHEAD, allSeries, at, phases, stagnation } from './forecast.ts';
import { Builders, maxOutlook } from './Builders.tsx';
import { planChanges } from './changes.ts';
import { lifts } from './insight.ts';
import { grown, signed } from './Insight.tsx';
import { LiftHead, LiftList } from './LiftList.tsx';
import { addDays, fmt, fmtDate, plural, today } from './logic.ts';
import { useStore } from './store.ts';
import { Chips, More, go, useWide } from './ui.tsx';

const one = (n: number) => fmt(Math.round(n * 10) / 10);
const tag = (h: string) => (h === 'B' ? '' : `${h} `);

const inRow = (wide: boolean, list: ReactNode) => (wide ? <div className="ahead3">{list}</div> : list);
export function Trends({ pick, kind }: { pick?: string; kind: 'max' | 'work' }) {
  const s = useStore(), now = today(), wide = useWide();
  const [key, setKey] = useState(pick ?? '');
  const plan = phases(s.workouts, s.blocks, s.exercises, now);
  const current = plan.find((p) => p.to >= now && p.from <= now);
  const focus = (dir: string) => current?.focus(dir) === 'progress';
  const every = allSeries(s.workouts, s.exercises), list = every.filter((x) => x.kind === kind)
    .sort((a, b) => Number(focus(b.direction)) - Number(focus(a.direction)) || b.points.length - a.points.length || a.name.localeCompare(b.name, 'pl'));
  if (!list.length) return kind === 'max' ? null : <p className="empty">Wykres pojawi się po pierwszym treningu z ciężarem. Testy i rekordy są w części Maksy.</p>;
  const series = list.find((x) => x.key === key) ?? [...list].sort((a, b) => b.points.length - a.points.length)[0];
  const ex = s.exercises.find((e) => e.id === series.exerciseId);
  const { usual: pace, e: found, f: forecasts, by } = maxOutlook(series, { series: every, all: lifts(s.workouts, s.exercises), plan, now, exercises: s.exercises, block: s.blocks.find((b) => b.status === 'active') });
  const est = series.hands.map((h) => ({ h, e: found.find((x) => x.hand === h) ?? null }));
  const marks = series.kind === 'work' ? planChanges(s.workouts, s.blocks, s.exercises).filter((c) => c.exerciseId === series.exerciseId && series.points.some((p) => p.date === c.date)).map((c) => ({ date: c.date, text: c.what.join(', ') })) : [];
  const goals = series.kind === 'max' ? ex?.goals ?? {} : {};
  const last = Object.fromEntries(series.hands.map((h) => [h, series.points.filter((p) => p.kg[h] != null).at(-1)?.kg[h]]));
  const gap = last.P && last.L ? last.P - last.L : null;
  const stuck = series.kind === 'work' && focus(series.direction) ? stagnation(series) : 0;
  const ahead = addDays(now, AHEAD), near = forecasts.map((f) => ({ ...f, points: f.points.filter((p) => p.date <= ahead) }));
  const basis = forecasts[0]?.basis, role = current?.focus(series.direction);
  const options = list.map((x) => <option key={x.key} value={x.key}>{x.name}{x.kind === 'work' && ` · ${x.detail}`}{focus(x.direction) && ' ★'}</option>);

  const kgs = (x: typeof series, first = false) => x.hands.flatMap((h) => { const v = x.points.filter((p) => p.kg[h]).at(first ? 0 : -1)?.kg[h]; return v ? [`${tag(h)}${fmt(v)}`] : []; }).join(' · ');
  const variants = list.filter((x) => x.exerciseId === series.exerciseId);
  const body = (
      <section className={`card ${wide ? 'liftcard' : ''}`}>
        {wide ? <LiftHead name={series.name} note={`${series.detail} · ${plural(series.points.length, 'sesja', 'sesje', 'sesji')} od ${fmtDate(series.points[0].date)}`}>{focus(series.direction) && <span>★ plan to rozwija</span>}</LiftHead> : <><h2>{kind === 'max' ? 'Prognoza maksa' : 'Wykres i prognoza'}</h2>
        <select aria-label="Co pokazać" value={series.key} onChange={(e) => setKey(e.target.value)}>
          {options}
        </select></>}
        {wide && variants.length > 1 && <Chips label="Które serie" options={variants.map((x) => [x.key, x.detail] as const)} value={series.key} onChange={setKey} />}
        <ProgressChart key={series.key} series={series} forecasts={near} plan={plan} goals={goals} now={now} marks={marks} height={wide ? 380 : 250} />
        {stuck >= 4 && <p className="notice">⚠ Stagnacja: ciężar nie wzrósł od {stuck} sesji.</p>}
        {est.some((x) => x.e) && <div className="facts"><div><span>Szacowany maks dziś<small>{est.some((x) => x.e?.same) ? 'z serii roboczych od ostatniego testu' : 'z ćwiczeń na te same mięśnie od ostatniego testu, liczonych najwyżej za połowę'}</small></span><b>{est.flatMap(({ h, e }) => (e ? [`${tag(h)}${one(e.y)}`] : [])).join(' · ')} kg</b></div></div>}
        {series.kind === 'max' && current && <Builders by={by} f={forecasts} now={now} />}
        {forecasts.length > 0 && (
          <div className="facts">
            <h3>Prognoza</h3>
            {inRow(wide, [4, 8, 12].map((n) => { const d = addDays(now, n * 7); return <div key={n}><span>Za {n} {n === 4 ? 'tygodnie' : 'tygodni'}<small>{fmtDate(d)}</small></span><b>{forecasts.map((f) => { const v = at(f, d); return v ? `${tag(f.hand)}${one(v.mid)}` : ''; }).filter(Boolean).join(' · ')} kg</b></div>; }))}
            {series.kind === 'max' && forecasts.some((f) => f.gains.length > 0) && (
              <>
                <h3>Dotychczasowe przyrosty</h3>
                {[...new Set(forecasts.flatMap((f) => f.gains.map((g) => g.to)))].sort().reverse().slice(0, 5).map((to) => { const g = forecasts.flatMap((f) => f.gains.filter((x) => x.to === to).map((x) => ({ ...x, hand: f.hand }))); return (
                  <div key={to}><span>{fmtDate(g[0].from)} – {fmtDate(to)}<small>{one(g[0].weeks)} tyg.</small></span><b>{g.map((x) => `${tag(x.hand)}${x.kg > 0 ? '+' : x.kg < 0 ? '−' : ''}${one(Math.abs(x.kg))}`).join(' · ')} kg</b></div>); })}
              </>
            )}
            <More title="Jak to liczę"><p className="muted">Krzywa logarytmiczna: na początku rośnie szybko, potem coraz wolniej. W kolorowym zakresie powinny się zmieścić mniej więcej 2 wyniki z 3. {basis === 'lifts' ? 'Tempo biorę ze wzrostu ćwiczeń, które budują ten maks. Test tylko potwierdza albo poprawia poziom.' : basis === 'own' ? `Tempo z Twoich ${series.kind === 'max' ? 'maksów' : 'sesji'}${pace != null ? ', trochę wyrównane tempem innych ćwiczeń' : ''}; nowsze wyniki liczą się bardziej.` : basis === 'others' ? 'Tu jest jeszcze za mało wyników, więc tempo biorę z przyrostów w Twoich innych ćwiczeniach.' : 'Nie ma jeszcze przyrostów do policzenia, więc przyjmuję typowe ok. 5% na 8 tygodni.'}{basis === 'lifts' ? '' : role === 'size' ? ' Obecny plan buduje tu mięsień, nie maksa, więc linię rysuję płasko.' : role && role !== 'progress' && ' Obecny plan nie rozwija tego kierunku, więc linia jest płaska.'}</p></More>
          </div>
        )}
        {gap != null && Math.abs(gap) >= 0.1 && <p>Różnica rąk: <b>{gap > 0 ? 'prawa' : 'lewa'} mocniejsza o {fmt(Math.abs(gap))} kg</b> ({one((Math.abs(gap) / Math.max(last.P!, last.L!)) * 100)}%)</p>}
        {series.kind === 'max' && ex && (
          <>
            <button type="button" className="ghost" onClick={() => go('cele')}>{series.hands.some((h) => goals[h]) ? 'Cele i realizacja' : 'Ustaw cel'}</button>
            {series.hands.filter((h) => goals[h] && last[h]).map((h) => {
              const f = forecasts.find((x) => x.hand === h), hit = f?.points.find((p) => p.mid >= goals[h]!);
              return <p key={h}>{tag(h)}{last[h]! >= goals[h]! ? <b>cel osiągnięty ✓</b> : <>do celu brakuje <b>{fmt(goals[h]! - last[h]!)} kg</b>{hit ? `, prognoza: ok. ${fmtDate(hit.date)}` : f ? ', poza zasięgiem prognozy' : ''}</>}</p>;
            })}
          </>
        )}
        <details open={wide}>
          <summary>Tabela wyników</summary>
          <table className="data"><thead><tr><th>Data</th>{series.hands.map((h) => <th key={h}>{h === 'B' ? 'kg' : `${h} (kg)`}</th>)}</tr></thead>
            <tbody>{[...series.points].reverse().map((p) => <tr key={p.date}><td>{fmtDate(p.date)}</td>{series.hands.map((h) => <td key={h}>{fmt(p.kg[h])}</td>)}</tr>)}</tbody></table>
        </details>
      </section>
  );
  if (!wide) return <div className="column">{body}</div>;
  // One line per exercise; its kinds of sets are picked over the chart.
  const main = [...new Set(list.map((x) => x.exerciseId))].map((id) => list.filter((x) => x.exerciseId === id).sort((a, b) => b.points.length - a.points.length)[0]);
  const text = (x: typeof series) => (x.points.length < 2 ? '–' : signed(grown(x))), tone = (x: typeof series) => (grown(x) > 0.05 ? 'up' : grown(x) < -0.05 ? 'down' : ''), chosen = list.find((x) => x.key === key), top = Math.max(1, ...list.map((x) => Math.abs(grown(x))));
  return (
    <div className="master"><LiftList label="Ćwiczenia" head="zmiana" rows={main.map((x) => ({ key: x.key, name: x.name, value: text(x), direction: x.direction, tone: tone(x) }))} chosen={chosen ? main.find((x) => x.exerciseId === chosen.exerciseId)!.key : ''} onPick={setKey} />
      <div className="mdetail">{chosen ? body : <section className="card liftcard"><LiftHead name="Wszystkie ćwiczenia" note="od pierwszego do ostatniego wyniku" />
        <table className="data rows allgrown"><thead><tr><th>Ćwiczenie</th><th className="r">Start</th><th className="r">Teraz</th><th colSpan={2}>Zmiana</th></tr></thead>
          <tbody>{[...list].sort((a, b) => grown(b) - grown(a)).map((x) => <tr key={x.key} className="link" onClick={() => { setKey(x.key); scrollTo(0, 0); }}><td><button type="button" className="cell">{x.name}<small>{x.detail}</small></button></td><td className="r">{kgs(x, true)} kg</td><td className="r"><b>{kgs(x)} kg</b></td><td className={`r ${tone(x)}`}>{text(x)}</td><td className="barcell"><i className={tone(x)} style={{ width: `${(Math.abs(grown(x)) / top) * 100}%` }} /></td></tr>)}</tbody></table></section>}</div></div>
  );
}
