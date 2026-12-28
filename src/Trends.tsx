import { useState } from 'react';
import { ProgressChart } from './Chart.tsx';
import { allSeries, at, forecast, ownSlope, phases, stagnation, type Forecast } from './forecast.ts';
import { estimateMax, lifts } from './insight.ts';
import { addDays, fmt, fmtDate, today } from './logic.ts';
import { save, useStore } from './store.ts';
import { Field, NumInput } from './ui.tsx';

const one = (n: number) => fmt(Math.round(n * 10) / 10);
const tag = (h: string) => (h === 'B' ? '' : `${h} `);

export function Trends({ pick }: { pick?: string }) {
  const s = useStore(), now = today();
  const [key, setKey] = useState(pick ?? '');
  const plan = phases(s.workouts, s.blocks, s.exercises, now);
  const current = plan.find((p) => !p.future && p.to >= now && p.from <= now);
  const focus = (dir: string) => current?.focus(dir) === 'progress';
  const every = allSeries(s.workouts, s.exercises), list = [...every]
    .sort((a, b) => a.kind.localeCompare(b.kind) || Number(focus(b.direction)) - Number(focus(a.direction)) || b.points.length - a.points.length || a.name.localeCompare(b.name, 'pl'));
  if (!list.length) return null;
  const series = list.find((x) => x.key === key) ?? [...list].sort((a, b) => b.points.length - a.points.length)[0];
  const ex = s.exercises.find((e) => e.id === series.exerciseId);
  const pace = ownSlope(every, series, plan), work = lifts(s.workouts, s.exercises), est = series.hands.map((h) => ({ h, e: estimateMax(series, h, work, now) }));
  const forecasts = series.hands.flatMap((h, i): Forecast | Forecast[] => forecast(series, h, plan, now, est[i].e, pace) ?? []);
  const goals = series.kind === 'max' ? ex?.goals ?? {} : {};
  const last = Object.fromEntries(series.hands.map((h) => [h, series.points.filter((p) => p.kg[h] != null).at(-1)?.kg[h]]));
  const gap = last.P && last.L ? last.P - last.L : null;
  const stuck = series.kind === 'work' && focus(series.direction) ? stagnation(series) : 0;
  const ends = plan.filter((p) => p.to >= now && forecasts.some((f) => at(f, p.to)));
  const basis = forecasts[0]?.basis, role = current?.focus(series.direction);
  const group = (kind: 'max' | 'work') => list.filter((x) => x.kind === kind).map((x) => <option key={x.key} value={x.key}>{x.name}{x.kind === 'work' && ` · ${x.detail}`}{focus(x.direction) && ' ★'}</option>);

  return (
    <>
      <h2 className="section">Wykres i prognoza</h2>
      <section className="card">
        <select aria-label="Co pokazać" value={series.key} onChange={(e) => setKey(e.target.value)}>
          <optgroup label="Maksy">{group('max')}</optgroup><optgroup label="Ciężary robocze">{group('work')}</optgroup>
        </select>
        <ProgressChart key={series.key} series={series} forecasts={forecasts} plan={plan} goals={goals} now={now} />
        {stuck >= 4 && <p className="notice">⚠ Stagnacja: ciężar nie wzrósł od {stuck} sesji.</p>}
        {est.some((x) => x.e) && <div className="facts"><div><span>Szacowany maks dziś<small>{est.some((x) => x.e?.same) ? 'z serii roboczych od ostatniego testu' : 'z ćwiczeń tego samego kierunku od ostatniego testu, liczonych za połowę'}</small></span><b>{est.flatMap(({ h, e }) => (e ? [`${tag(h)}${one(e.y)}`] : [])).join(' · ')} kg</b></div></div>}
        {ends.length > 0 && (
          <div className="facts">
            <h3>Prognoza na koniec planu</h3>
            {ends.map((p) => <div key={p.id}><span>{p.name}<small>{fmtDate(p.to)}, {p.focus(series.direction) === 'progress' ? 'rozwijasz ten kierunek' : p.focus(series.direction) === 'maintain' ? 'tylko utrzymanie' : 'tego kierunku nie ma w planie'}</small></span>
              <b>{forecasts.map((f) => { const v = at(f, p.to); return v ? `${tag(f.hand)}${one(v.mid)}` : ''; }).filter(Boolean).join(' · ')} kg</b></div>)}
          </div>
        )}
        {forecasts.length > 0 && (
          <div className="facts">
            <h3>Prognoza</h3>
            {[4, 8, 12].map((n) => { const d = addDays(now, n * 7); return <div key={n}><span>Za {n} {n === 4 ? 'tygodnie' : 'tygodni'}<small>{fmtDate(d)}</small></span><b>{forecasts.map((f) => { const v = at(f, d); return v ? `${tag(f.hand)}${one(v.mid)}` : ''; }).filter(Boolean).join(' · ')} kg</b></div>; })}
            {series.kind === 'max' && forecasts.some((f) => f.gains.length > 0) && (
              <>
                <h3>Dotychczasowe przyrosty</h3>
                {[...new Set(forecasts.flatMap((f) => f.gains.map((g) => g.to)))].sort().reverse().slice(0, 5).map((to) => { const g = forecasts.flatMap((f) => f.gains.filter((x) => x.to === to).map((x) => ({ ...x, hand: f.hand }))); return (
                  <div key={to}><span>{fmtDate(g[0].from)} – {fmtDate(to)}<small>{one(g[0].weeks)} tyg.</small></span><b>{g.map((x) => `${tag(x.hand)}${x.kg > 0 ? '+' : x.kg < 0 ? '−' : ''}${one(Math.abs(x.kg))}`).join(' · ')} kg</b></div>); })}
              </>
            )}
            <p className="muted">Krzywa logarytmiczna: na początku rośnie szybko, potem coraz wolniej. {basis === 'own' ? `Tempo z Twoich ${series.kind === 'max' ? 'maksów' : 'sesji'}${pace != null ? ', trochę wyrównane tempem innych ćwiczeń' : ''}; nowsze wyniki liczą się bardziej.` : basis === 'others' ? 'Tu jest jeszcze za mało wyników, więc tempo biorę z przyrostów w Twoich innych ćwiczeniach.' : 'Nie ma jeszcze przyrostów do policzenia, więc przyjmuję typowe ok. 5% na 8 tygodni.'}{role && role !== 'progress' && ' Obecny plan nie rozwija tego kierunku, więc na czas planu linia jest płaska.'}</p>
          </div>
        )}
        {gap != null && Math.abs(gap) >= 0.1 && <p>Różnica rąk: <b>{gap > 0 ? 'prawa' : 'lewa'} mocniejsza o {fmt(Math.abs(gap))} kg</b> ({one((Math.abs(gap) / Math.max(last.P!, last.L!)) * 100)}%)</p>}
        {series.kind === 'max' && ex && (
          <>
            <div className="grid2">{series.hands.map((h) => <Field key={h} label={`Cel ${tag(h)}(kg)`}><NumInput label={`Cel ${h}`} value={ex.goals?.[h]} placeholder="–" onChange={(n) => save('exercises', { ...ex, goals: { ...ex.goals, [h]: n || null } })} /></Field>)}</div>
            {series.hands.filter((h) => goals[h] && last[h]).map((h) => {
              const f = forecasts.find((x) => x.hand === h), hit = f?.points.find((p) => p.mid >= goals[h]!);
              return <p key={h}>{tag(h)}{last[h]! >= goals[h]! ? <b>cel osiągnięty ✓</b> : <>do celu brakuje <b>{fmt(goals[h]! - last[h]!)} kg</b>{hit ? `, prognoza: ok. ${fmtDate(hit.date)}` : f ? ', poza zasięgiem prognozy' : ''}</>}</p>;
            })}
          </>
        )}
        <details>
          <summary>Tabela wyników</summary>
          <table className="data"><thead><tr><th>Data</th>{series.hands.map((h) => <th key={h}>{h === 'B' ? 'kg' : `${h} (kg)`}</th>)}</tr></thead>
            <tbody>{[...series.points].reverse().map((p) => <tr key={p.date}><td>{fmtDate(p.date)}</td>{series.hands.map((h) => <td key={h}>{fmt(p.kg[h])}</td>)}</tr>)}</tbody></table>
        </details>
      </section>
    </>
  );
}
