import { BodyScreen } from './Body.tsx';
import { LengthLog, PlanEnd } from './PlanEnd.tsx';
import { useState } from 'react';
import type { Change } from './logic.ts';
import { adherence, blockReport, blockWorkouts, fmt, fmtDate, plural, runText, today } from './logic.ts';
import { ChangesCard } from './ChangesCard.tsx';
import { StatusCard } from './StatusCard.tsx';
import { VERDICT } from './status.ts';
import { Growth, Measures, Sure, PlanCards, RealityCard, TimeCard, useInsight, WeekChart } from './Insight.tsx';
import { Trends } from './Trends.tsx';
import { useStore } from './store.ts';
import { go, Header } from './ui.tsx';

const TABS = [['', 'Ocena'], ['wyniki', 'Wyniki'], ['serie', 'Serie i czas'], ['cialo', 'Ciało']] as const;
export function Records({ tab = '' }: { tab?: string }) {
  const { results } = useInsight(), [pick, setPick] = useState('');
  const at = TABS.some(([id]) => id === tab) ? tab : '';
  return (
    <main className="broad">
      <Header title="Postęp" />
      <div className="chips tabs3 tabs4" role="group" aria-label="Widok postępu">{TABS.map(([id, text]) => <button type="button" key={id} aria-pressed={at === id} onClick={() => go(`postep/${id}`)}>{text}</button>)}</div>
      {at === '' && <div className="halfs"><StatusCard /><div className="column"><PlanCards results={results} /><ChangesCard /></div></div>}
      {at === 'wyniki' && <div className="results"><Trends key={pick} pick={pick} /><Growth picked={pick} onPick={(k) => { setPick(k); scrollTo(0, 0); }} /></div>}
      {at === 'serie' && <><WeekChart /><TimeCard /></>}
      {at === 'cialo' && <BodyScreen />}
    </main>
  );
}

export function BlockReport({ id }: { id: string }) {
  const s = useStore(), own = useInsight().results.find((x) => x.block.id === id);
  const b = s.blocks.find((x) => x.id === id);
  if (!b) return <main><Header title="Raport" back="postep" /><p className="empty">Nie ma takiego planu.</p></main>;
  const done = blockWorkouts(s.workouts, b);
  const free = blockWorkouts(s.workouts, b, 'free').length, sparrings = blockWorkouts(s.workouts, b, 'sparring').length;
  const a = adherence(done);
  const time = (n: number) => `${Math.floor(n / 60)}:${String(n % 60).padStart(2, '0')}`;
  const r = blockReport(s.workouts, b, s.exercises);
  return (
    <main className="broad">
      <Header title="Raport planu" back="postep" />
      <div className="halfs"><div className="column">
      <section className="card">
        <h2>{b.name}</h2>
        <p className="muted">{[b.priorities, done.length && `${fmtDate(done.at(-1)!.date)} – ${fmtDate(done[0].date)}`].filter(Boolean).join(' · ')}</p>
        <p>{[runText(s.workouts, b, today()), free && plural(free, 'wolny trening', 'wolne treningi', 'wolnych treningów'), sparrings && plural(sparrings, 'sparing', 'sparingi', 'sparingów')].filter(Boolean).join(' · ')}</p>
        <LengthLog block={b} /><PlanEnd block={b} />
      </section>
      {own && <><div className={`card verdict ${own.grade}`}><i aria-hidden="true">{VERDICT[own.grade][0]}</i><span><b>{own.gain == null ? 'Bez oceny' : `${own.early ? 'Wstępnie · ' : ''}${own.measures.length ? 'Ćwiczenia testujące' : 'Priorytety'}: ${own.gain >= 0 ? '+' : '−'}${fmt(Math.abs(Math.round(own.gain * 10) / 10))}%`}</b><small>{own.text}</small><Sure r={own} /></span></div>{own.measures.length > 0 && <section className="card"><h2>Ćwiczenia testujące</h2><Measures list={own.measures} /></section>}</>}
      <section className="card"><h2>Maksy: przed → po</h2>
      {r.tests.length ? <Changes list={r.tests} noun={['test', 'testy', 'testów']} /> : <p className="muted">Brak testów w tym planie. Zrób test na początku i na końcu, a zobaczysz, co plan dał.</p>}</section>
      <section className="card"><h2>Ciężary robocze: początek → teraz</h2>
      {r.training.length ? <Changes list={r.training} noun={['sesja', 'sesje', 'sesji']} /> : <p className="muted">Brak treningów w tym planie.</p>}</section>
      </div><div className="column">
      {own && <RealityCard r={own.real} title="Plan a wykonanie"><div className="lines">
        {a.skipped > 0 && <div><span>Pominięte ćwiczenia</span><b>{a.skipped}</b></div>}
        {a.optional > 0 && <div><span>Opcjonalne zrobione</span><b>{a.optionalDone} / {a.optional}</b></div>}
        {a.extra > 0 && <div><span>Ćwiczenia spoza planu</span><b>{a.extra}</b></div>}
        {a.rest != null && <div><span>Średni odstęp między seriami<small>przerwa w planie {time(a.plannedRest!)}</small></span><b>{time(a.rest)}</b></div>}
      </div></RealityCard>}
      <ChangesCard blockId={b.id} />
      </div></div>
    </main>
  );
}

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
