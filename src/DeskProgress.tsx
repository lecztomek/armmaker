import type { Hand, Workout } from './types.ts';
import { ChangesCard } from './ChangesCard.tsx';
import { STYLE_NAME, total, type Style } from './analysis.ts';
import { Gains, Measures, PlanCards, RealityCard, SplitBar, StyleLegend, Sure, TimeCard, useInsight, WeekChart } from './Insight.tsx';
import { weekly } from './insight.ts';
import { planSpan } from './length.ts';
import { addDays, fmt, fmtDate, newestFirst, plural } from './logic.ts';
import { ratePlan } from './rating.ts';
import { hours, lastTraining, timeSpent, weekReview } from './review.ts';
import { HowStatus, word } from './StatusCard.tsx';
import { status, VERDICT, type LiftStatus } from './status.ts';
import { go, Head } from './ui.tsx';
import { DAYS, KIND, Reviewed, TREND } from './Week.tsx';

/* The analysis screens as a computer shows them: numbers first, then panels of the same height, the full table last. */

const signed = (n: number) => `${n > 0.05 ? '+' : n < -0.05 ? '−' : ''}${fmt(Math.abs(Math.round(n * 10) / 10))}%`;
export const Kpis = ({ list }: { list: [name: string, value: string, note: string][] }) => <section className="card kpis">{list.map(([name, value, note]) => <div key={name}><small>{name}</small><b>{value}</b><small>{note}</small></div>)}</section>;
const ROLE = { progress: 'Siła', size: 'Hipertrofia', maintain: 'Mniej w planie', rehab: 'Rehab' };
/** Average change of both hands, in percent. */
const move = (l: LiftStatus) => { const v = l.hands.filter((h) => h.trend !== 'wait').map((h) => h.pct * 100); return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null; };
const Short = ({ l }: { l: LiftStatus }) => { const p = move(l); return <div><span>{l.star && '★ '}{l.name}<small>{l.detail}</small></span><b className={l.trend === 'up' ? 'up' : l.trend === 'down' ? 'down' : 'muted'}>{p != null && signed(p)} {word(l)}</b></div>; };

export function Summary() {
  const { s, now, results } = useInsight(), active = s.blocks.find((b) => b.status === 'active'), r = results.find((x) => x.block.status === 'active') ?? results[0];
  const st = status(s.workouts, active, s.exercises, now), judged = st.lifts.filter((l) => l.trend !== 'wait').sort((a, b) => (move(b) ?? 0) - (move(a) ?? 0));
  if (!r) return <p className="empty">Efekty planu pojawią się po pierwszych treningach.</p>;
  const span = active === r.block ? planSpan(s.workouts, r.block, now) : null, [icon, text] = VERDICT[r.grade];
  const best = judged.filter((l) => l.trend === 'up').slice(0, 5), weak = judged.filter((l) => l.trend === 'down' || (l.trend === 'flat' && l.role !== 'maintain')).reverse().slice(0, 5), tip = active && ratePlan(active, s.exercises, s.workouts, st.lifts, now)?.first[0];
  const hand = (l: LiftStatus, h: Hand) => { const x = l.hands.find((y) => y.hand === h); return x ? (x.trend === 'wait' ? x.to : x.from === x.to ? `${x.to}, bez zmian` : `${x.from} → ${x.to}`) : '–'; };
  return (
    <>
      <Kpis list={[
        ['Siła', r.gain == null ? '–' : signed(r.gain), r.gain == null ? 'za mało danych' : `${r.measures.length ? 'ćwiczenia testujące' : 'priorytety planu'}, od jego początku`],
        ['Treningi', `${r.real.trainings.done} z ${r.real.trainings.planned}`, 'plan do dziś'],
        ['Serie', `${r.real.sets.done} z ${r.real.sets.planned}`, 'w zrobionych treningach'],
        span ? ['Tydzień planu', `${Math.min(span.week, span.weeks)} z ${span.weeks}`, `do ${fmtDate(span.end)}`] : ['Długość planu', plural(Math.round(r.weeks), 'tydzień', 'tygodnie', 'tygodni'), r.block.name],
      ]} />
      <div className="halfs even">
        <section className="card planres">
          <Head title="Jak rośnie siła" note={r.block.name} />
          <div className={`verdict ${r.grade}`}><i aria-hidden="true">{icon}</i><span><b>{r.gain == null ? 'Bez oceny' : text}</b><small>{r.text}</small></span></div>
          <Measures list={r.measures} />
          <Gains r={r} />
          <Sure r={r} />
        </section>
        <RealityCard r={r.real} title="Realizacja planu">
          {total(r.split) > 0 && <><h3>Rodzaj pracy</h3><SplitBar split={r.split} /><StyleLegend /><div className="lines">{(['strength', 'mass', 'endurance'] as Style[]).filter((k) => r.split[k]).map((k) => <div key={k}><span>{STYLE_NAME[k]}</span><b>{plural(Math.round(r.split[k] / r.weeks), 'seria', 'serie', 'serii')} na tydzień</b></div>)}</div></>}
          <button type="button" className="ghost" onClick={() => go(`raport/${r.block.id}`)}>Pełny raport ›</button>
        </RealityCard>
      </div>
      <div className="halfs even">
        <section className="card"><h2>Największe postępy</h2>{best.length ? <div className="lines">{best.map((l) => <Short key={l.key} l={l} />)}</div> : <p className="muted">Jeszcze nic wyraźnie nie urosło.</p>}</section>
        <section className="card"><h2>Problemy i zalecenia</h2>
          {weak.length ? <div className="lines">{weak.map((l) => <Short key={l.key} l={l} />)}</div> : judged.length > 0 && <p className="okline">✓ Nic nie stoi i nic nie spada.</p>}
          {st.notes.length > 0 && <ul>{st.notes.map((n) => <li key={n}>{n}</li>)}</ul>}
          {tip && <div className="tipline"><small>Co poprawić w planie</small><p>{tip}</p><button type="button" className="jump" onClick={() => go(`plan/${active!.id}/jakosc`)}>Jakość planu ›</button></div>}
        </section>
      </div>
      {st.lifts.length > 0 && <section className="card"><Head title="Wszystkie ćwiczenia" note="ostatnie 8 tygodni" />
        <table className="data rows"><thead><tr><th>Ćwiczenie</th><th>Serie</th><th>Rola</th><th className="r">Prawa</th><th className="r">Lewa</th><th className="r">Zmiana</th><th>Ocena</th></tr></thead>
          <tbody>{[...judged, ...st.lifts.filter((l) => l.trend === 'wait')].map((l) => { const p = move(l); return (
            <tr key={l.key}><td><b>{l.star && '★ '}{l.name}</b></td><td>{l.detail}</td><td>{ROLE[l.role]}</td>{l.hands.some((h) => h.hand === 'B') ? <td colSpan={2} className="r">{hand(l, 'B')}</td> : <><td className="r">{hand(l, 'P')}</td><td className="r">{hand(l, 'L')}</td></>}
              <td className="r"><b>{p == null ? '–' : signed(p)}</b></td><td className={l.trend === 'up' ? 'up' : l.trend === 'down' ? 'down' : 'muted'}>{l.trend === 'up' ? '▲ ' : l.trend === 'down' ? '▼ ' : ''}{word(l)}</td></tr>); })}</tbody></table>
        <HowStatus /></section>}
      <ChangesCard />
      {results.length > 1 && <><h2 className="section">Wcześniejsze plany</h2><div className="planresults"><PlanCards results={results.filter((x) => x !== r)} /></div></>}
    </>
  );
}

const WEEKS = 12;
export function Activity() {
  const { s, now, plan, results } = useInsight(), done = s.workouts.filter((w) => w.status === 'done').sort(newestFirst), trained = done.filter((w) => w.kind === 'training' || w.kind === 'free');
  const monday = addDays(now, -((new Date(`${now}T12:00:00Z`).getUTCDay() + 6) % 7)), week = weekly(s.workouts, s.blocks, s.exercises, plan, now).at(-1), mine = week && week.from === monday ? week : null, time = timeSpent(s.workouts, now), review = weekReview(s.workouts, s.blocks, s.exercises, plan, now);
  const real = (results.find((x) => x.block.status === 'active') ?? results[0])?.real.trainings, active = s.blocks.find((b) => b.status === 'active'), often = active ? Math.max(1, Math.round((active.days.filter((d) => !d.rest).length * 7) / Math.max(1, active.days.length))) : 0, count = trained.filter((w) => w.date >= monday && w.date <= now).length;
  if (!done.length) return <p className="empty">Tu pojawi się Twoja aktywność, od pierwszego treningu.</p>;
  const on = (d: string) => done.filter((w) => w.date === d && w.kind !== 'test'), open = (w: Workout) => go(`historia/${w.id}`);
  return (
    <>
      <Kpis list={[
        ['Treningi w tym tygodniu', often ? `${count} z ${often}` : String(count), 'tyle zakłada plan'].map((x, i) => (i === 2 && !often ? '' : x)) as [string, string, string],
        ['Serie w tym tygodniu', mine ? `${total(mine.split)}${mine.target ? ` z ${Math.round(mine.target)}` : ''}` : '0', ''],
        ['Czas w tym miesiącu', time ? hours(time.month) : '–', time ? `średni trening ${hours(time.average)}` : ''],
        ['Regularność', real?.planned ? `${Math.min(100, Math.round((real.done / real.planned) * 100))}%` : '–', real?.planned ? `${real.done} z ${real.planned} treningów planu` : ''],
      ]} />
      <div className="halfs even">
        <section className="card"><Head title="Kalendarz" note={`ostatnie ${WEEKS} tygodni`} />
          <table className="heat"><thead><tr><th />{Array.from({ length: WEEKS }, (_, i) => addDays(monday, (i - WEEKS + 1) * 7)).map((d, i) => <th key={d}>{(i === 0 || Number(d.slice(8)) <= 7) && d.slice(5, 7).replace(/^0/, '') + '.'}</th>)}</tr></thead>
            <tbody>{DAYS.map((name, k) => <tr key={name}><th>{name}</th>{Array.from({ length: WEEKS }, (_, i) => { const d = addDays(monday, (i - WEEKS + 1) * 7 + k), ws = on(d), fight = ws.some((w) => w.kind === 'sparring'); return (
              <td key={d}>{ws.length ? <button type="button" className={fight ? 'spar' : ''} title={`${fmtDate(d)}: ${ws.map((w) => w.title).join(', ')}`} aria-label={`${fmtDate(d)}: ${ws.map((w) => KIND[w.kind]).join(' i ')}`} onClick={() => open(ws[0])}>{fight ? 'S' : ''}</button> : <i className={d > now ? 'later' : d === now ? 'now' : ''} />}</td>); })}</tr>)}</tbody></table>
          <p className="legend"><span><i className="day" />trening</span><span>S = sparing</span></p>
        </section>
        <section className="card weekbox"><h2>Podsumowanie tygodnia</h2>{review ? <Reviewed review={review} current={review.from === monday} /> : <p className="muted">W ostatnim tygodniu nie było treningu.</p>}</section>
      </div>
      <div className="halfs even"><WeekChart /><TimeCard /></div>
      <section className="card"><Head title="Ostatnie treningi" to="historia" />
        <table className="data rows"><thead><tr><th>Data</th><th>Trening</th><th className="r">Serie</th><th className="r">Czas</th><th>Jak poszło</th></tr></thead>
          <tbody>{trained.slice(0, 6).map((w) => { const how = lastTraining(w, s.workouts, s.exercises); return (
            <tr key={w.id} className="link" onClick={() => open(w)}><td>{fmtDate(w.date)}</td><td><button type="button" className="cell">{w.title}</button></td><td className="r">{how.planned ? `${how.done} z ${how.planned}` : how.done}</td><td className="r">{how.minutes ? `${how.minutes} min` : '–'}</td><td className={how.grade === 'flat' ? 'muted' : how.grade}>{TREND[how.grade]} {how.word}</td></tr>); })}</tbody></table>
      </section>
    </>
  );
}
