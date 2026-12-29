import { LengthLog, PlanEnd } from './PlanEnd.tsx';
import { useState } from 'react';
import type { Block } from './types.ts';
import type { Change } from './logic.ts';
import { adherence, blockReport, blockWorkouts, fmt, fmtDate, maxHistory, plural, runText, today } from './logic.ts';
import { planChanges } from './changes.ts';
import { ChangesCard } from './ChangesCard.tsx';
import { StatusCard } from './StatusCard.tsx';
import { VERDICT } from './status.ts';
import { planSpan } from './length.ts';
import type { PlanResult } from './insight.ts';
import { Growth, Measures, Sure, PlanCards, RealityCard, RealityDetails, TimeCard, useInsight, WeekChart } from './Insight.tsx';
import { Trends } from './Trends.tsx';
import { useStore } from './store.ts';
import { WeekCards } from './Week.tsx';
import { Fold, Header, Part, Sub, useWide } from './ui.tsx';

const TABS = ['wyniki', 'aktywnosc'];
export function Records({ tab = '' }: { tab?: string }) {
  const { results, series } = useInsight(), [pick, setPick] = useState(''), wide = useWide();
  const at = tab === 'serie' ? 'aktywnosc' : TABS.includes(tab) ? tab : '';
  return (
    <main className="broad">
      <Header title="Postęp" />
      <Sub of="postep" at={at ? `postep/${at}` : 'postep'} part={at === 'wyniki' ? 'postep/wyniki' : undefined} />
      {at === '' && wide && <Kpis results={results} />}
      {at === '' && <div className="halfs"><StatusCard /><div className="column"><PlanCards results={results} /><ChangesCard /></div></div>}
      {at === 'wyniki' && <><Part of="sila" at="postep/wyniki" /><div className="results"><Trends key={pick} pick={pick} kind="work" />{series.some((x) => x.kind === 'work') && <Fold title="Jak rosły wyniki"><Growth picked={pick} onPick={(k) => { setPick(k); scrollTo(0, 0); }} /></Fold>}</div></>}
      {at === 'aktywnosc' && <><WeekCards /><div className="chartpair"><WeekChart /><Fold title="Czas treningów"><TimeCard /></Fold></div></>}
    </main>
  );
}

/** The numbers to start from, side by side. */
function Kpis({ results }: { results: PlanResult[] }) {
  const { s, series } = useInsight(), r = results.find((x) => x.block.status === 'active') ?? results[0];
  if (!r) return null;
  const span = r.block.status === 'active' ? planSpan(s.workouts, r.block, today()) : null, maxes = maxHistory(s.workouts, s.exercises).length;
  const list: [string, string, string][] = [
    [r.measures.length ? 'Ćwiczenia testujące' : 'Priorytety planu', r.gain == null ? '–' : `${r.gain >= 0 ? '+' : '−'}${fmt(Math.abs(Math.round(r.gain * 10) / 10))}%`, r.gain == null ? 'za mało danych' : 'od początku planu'],
    ['Treningi', `${r.real.trainings.done} z ${r.real.trainings.planned}`, 'plan do dziś'],
    ['Serie', `${r.real.sets.done} z ${r.real.sets.planned}`, 'w zrobionych treningach'],
    span ? ['Tydzień planu', `${Math.min(span.week, span.weeks)} z ${span.weeks}`, `do ${fmtDate(span.end)}`] : ['Długość planu', plural(Math.round(r.weeks), 'tydzień', 'tygodnie', 'tygodni'), r.block.name],
    ['Śledzone', String(series.filter((x) => x.kind === 'work').length), `serii ciężarów, maksy: ${maxes}`],
  ];
  return <section className="card kpis">{list.map(([name, value, note]) => <div key={name}><small>{name}</small><b>{value}</b><small>{note}</small></div>)}</section>;
}

/** What came of a plan: the last part of the plan itself. */
export function BlockReport({ b }: { b: Block }) {
  const s = useStore(), own = useInsight().results.find((x) => x.block.id === b.id);
  const done = blockWorkouts(s.workouts, b);
  const free = blockWorkouts(s.workouts, b, 'free').length, sparrings = blockWorkouts(s.workouts, b, 'sparring').length;
  const a = adherence(done);
  const time = (n: number) => `${Math.floor(n / 60)}:${String(n % 60).padStart(2, '0')}`;
  const r = blockReport(s.workouts, b, s.exercises);
  const changed = planChanges(s.workouts, s.blocks, s.exercises).filter((c) => c.blockId === b.id).length;
  return (
      <>
      <div className="halfs"><div className="column">
      <section className="card">
        <h2>Raport realizacji</h2>
        <p className="muted">{[b.priorities, done.length && `${fmtDate(done.at(-1)!.date)} – ${fmtDate(done[0].date)}`].filter(Boolean).join(' · ')}</p>
        <p>{[runText(s.workouts, b, today()), free && plural(free, 'wolny trening', 'wolne treningi', 'wolnych treningów'), sparrings && plural(sparrings, 'sparing', 'sparingi', 'sparingów')].filter(Boolean).join(' · ')}</p>
        <LengthLog block={b} /><PlanEnd block={b} />
      </section>
      {own && <><div className={`card verdict ${own.grade}`}><i aria-hidden="true">{VERDICT[own.grade][0]}</i><span><b>{own.gain == null ? 'Bez oceny' : `${own.early ? 'Wstępnie · ' : ''}${own.measures.length ? 'Ćwiczenia testujące' : 'Priorytety'}: ${own.gain >= 0 ? '+' : '−'}${fmt(Math.abs(Math.round(own.gain * 10) / 10))}%`}</b><small>{own.text}</small><Sure r={own} /></span></div>{own.measures.length > 0 && <section className="card"><h2>Ćwiczenia testujące</h2><Measures list={own.measures} /></section>}</>}
      </div><div className="column">
      {own && <RealityCard r={own.real} title="Plan a wykonanie"><div className="lines">
        {a.skipped > 0 && <div><span>Pominięte ćwiczenia</span><b>{a.skipped}</b></div>}
        {a.optional > 0 && <div><span>Opcjonalne zrobione</span><b>{a.optionalDone} / {a.optional}</b></div>}
        {a.extra > 0 && <div><span>Ćwiczenia spoza planu</span><b>{a.extra}</b></div>}
        {a.rest != null && <div><span>Średni odstęp między seriami<small>przerwa w planie {time(a.plannedRest!)}</small></span><b>{time(a.rest)}</b></div>}
      </div></RealityCard>}
      </div></div>
      <h2 className="section">Szczegóły</h2>
      <div className="halfs"><div className="column">
      <Fold always title="Maksy: przed → po" note={tally(r.tests)}><section className="card"><h2>Maksy: przed → po</h2>
      {r.tests.length ? <Changes list={r.tests} noun={['test', 'testy', 'testów']} /> : <p className="muted">Brak testów w tym planie. Zrób test na początku i na końcu, a zobaczysz, co plan dał.</p>}</section></Fold>
      <Fold always title="Ciężary robocze: początek → teraz" note={tally(r.training)}><section className="card"><h2>Ciężary robocze: początek → teraz</h2>
      {r.training.length ? <Changes list={r.training} noun={['sesja', 'sesje', 'sesji']} /> : <p className="muted">Brak treningów w tym planie.</p>}</section></Fold>
      </div><div className="column">
      {own && <RealityDetails r={own.real} />}
      <Fold always title="Zmiany w planie" note={changed ? plural(changed, 'zmiana', 'zmiany', 'zmian') : 'brak zmian'}><ChangesCard blockId={b.id} /></Fold>
      </div></div>
      </>
  );
}

/** What a closed list says about itself: how many hands went up, how many down. */
const tally = (list: Change[]) => {
  const d = list.filter((c) => c.sessions > 1).flatMap((c) => c.hands.map((h) => h.to - h.from)), up = d.filter((x) => x > 0).length, down = d.filter((x) => x < 0).length;
  return d.length ? [up && `▲ ${up} w górę`, down && `▼ ${down} w dół`, d.length > up + down && `${d.length - up - down} bez zmian`].filter(Boolean).join(' · ') : list.length ? 'po jednym wyniku, nie ma z czym porównać' : 'jeszcze brak';
};
function Changes({ list, noun }: { list: Change[]; noun: [string, string, string] }) {
  return list.map((c) => (
    <div key={c.key} className="change">
      <span><b>{c.name}</b><small>{[c.detail, plural(c.sessions, ...noun)].filter(Boolean).join(' · ')}</small></span>
      {c.hands.map((h) => {
        const d = h.to - h.from;
        return (
          <div key={h.hand}>
            <span>{h.hand === 'B' ? 'Oburącz' : h.hand}</span>
            <span>{c.sessions > 1 ? `${fmt(h.from)} → ` : ''}<b>{fmt(h.to)}</b> {h.unit}</span>
            {c.sessions > 1 && <b className={d > 0 ? 'up' : d < 0 ? 'down' : 'muted'}>{d > 0 ? '+' : d < 0 ? '−' : ''}{fmt(Math.abs(d))}{h.from > 0 && ` (${fmt(Math.round((d / h.from) * 1000) / 10).replace('-', '−')}%)`}</b>}
          </div>
        );
      })}
    </div>
  ));
}
