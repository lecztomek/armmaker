import { useState } from 'react';
import { DirRow } from './Dir.tsx';
import type { Change } from './logic.ts';
import { adherence, blockReport, blockWorkouts, fmt, fmtDate, newestFirst, plural, summary, warmText, runText, today } from './logic.ts';
import { StatusCard } from './StatusCard.tsx';
import { VERDICT } from './status.ts';
import { Growth, PlanCards, RealityCard, useInsight, WeekChart } from './Insight.tsx';
import { Trends } from './Trends.tsx';
import { PastSheet } from './Training.tsx';
import { useStore } from './store.ts';
import { go, Header } from './ui.tsx';

export function History() {
  const { workouts, exercises } = useStore();
  const [adding, setAdding] = useState(false);
  const list = workouts.filter((w) => w.status === 'done').sort(newestFirst);
  return (
    <main>
      <Header title="Historia" />
      <button type="button" className="primary wide" onClick={() => setAdding(true)}>+ Dopisz trening</button>
      {adding && <PastSheet onClose={() => setAdding(false)} />}
      {!list.length && <p className="empty">Tu pojawią się zakończone treningi.</p>}
      {list.map((w) => (
        <button type="button" key={w.id} className="card history" onClick={() => go(`trening/${w.id}`)}>
          <span className="blockline"><b>{w.title}</b><span>{fmtDate(w.date)} · {w.location}</span></span>
          {w.kind === 'sparring' && <small>{[`regeneracja: ${plural(w.recoveryDays ?? 0, 'dzień', 'dni', 'dni')}`, w.log].filter(Boolean).join(' · ')}</small>}
          {w.items.length > 0 && <DirRow list={w.items.map((i) => exercises.find((e) => e.id === i.exerciseId)?.direction)} />}
          {w.items.map((i) => <small key={i.id} className={i.skipped ? 'skipped' : ''}><b>{i.name}</b> {summary(i)}{warmText(i) && <em className="warmline">rozgrzewka {warmText(i)}</em>}</small>)}
        </button>
      ))}
    </main>
  );
}

const TABS = [['', 'Ocena'], ['wyniki', 'Wyniki'], ['serie', 'Serie'], ['plany', 'Plany']] as const;
export function Records({ tab = '' }: { tab?: string }) {
  const { results } = useInsight(), [pick, setPick] = useState('');
  const current = results.find((r) => r.block.status === 'active');
  return (
    <main>
      <Header title="Postęp" />
      <div className="chips tabs4" role="group" aria-label="Widok postępu">{TABS.map(([id, text]) => <button type="button" key={id} aria-pressed={tab === id} onClick={() => go(`postep/${id}`)}>{text}</button>)}</div>
      {tab === '' && <><StatusCard />{current ? <RealityCard r={current.real} title="Plan a rzeczywistość" /> : <p className="empty">Porównanie z planem pojawi się po pierwszym treningu z aktywnego planu.</p>}</>}
      {tab === 'wyniki' && <><Trends key={pick} pick={pick} /><Growth onPick={(k) => { setPick(k); scrollTo(0, 0); }} /></>}
      {tab === 'serie' && <WeekChart />}
      {tab === 'plany' && <PlanCards results={results} />}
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
    <main>
      <Header title="Raport planu" back="postep" />
      <section className="card">
        <h2>{b.name}</h2>
        <p className="muted">{[b.priorities, done.length && `${fmtDate(done.at(-1)!.date)} – ${fmtDate(done[0].date)}`].filter(Boolean).join(' · ')}</p>
        <p>{[runText(s.workouts, b, today()), free && plural(free, 'wolny trening', 'wolne treningi', 'wolnych treningów'), sparrings && plural(sparrings, 'sparing', 'sparingi', 'sparingów')].filter(Boolean).join(' · ')}</p>
      </section>
      {a.workouts > 0 && (
        <section className="card facts">
          <h2>Trzymanie się planu</h2>
          <div><span>Serie robocze</span><b>{a.done} / {a.planned}{a.planned > 0 && ` (${Math.round((a.done / a.planned) * 100)}%)`}</b></div>
          <div><span>Pominięte ćwiczenia</span><b>{a.skipped}</b></div>
          {a.optional > 0 && <div><span>Opcjonalne zrobione</span><b>{a.optionalDone} / {a.optional}</b></div>}
          <div><span>Ćwiczenia spoza planu</span><b>{a.extra}</b></div>
          {a.rest != null && <div><span>Średni odstęp między seriami</span><b>{time(a.rest)} (przerwa w planie {time(a.plannedRest!)})</b></div>}
        </section>
      )}
      {own && <><div className={`card verdict ${own.grade}`}><i aria-hidden="true">{VERDICT[own.grade][0]}</i><span><b>{own.gain == null ? 'Bez oceny' : `Priorytety: ${own.gain >= 0 ? '+' : '−'}${fmt(Math.abs(Math.round(own.gain * 10) / 10))}%`}</b><small>{own.text}</small></span></div><RealityCard r={own.real} title="Rozjazd z definicją planu" /></>}
      <h2 className="section">Maksy: przed → po</h2>
      {r.tests.length ? <Changes list={r.tests} noun={['test', 'testy', 'testów']} /> : <p className="empty">Brak testów w tym planie. Zrób test na początku i na końcu, a zobaczysz, co plan dał.</p>}
      <h2 className="section">Ciężary robocze: początek → teraz</h2>
      {r.training.length ? <Changes list={r.training} noun={['sesja', 'sesje', 'sesji']} /> : <p className="empty">Brak treningów w tym planie.</p>}
    </main>
  );
}

function Changes({ list, noun }: { list: Change[]; noun: [string, string, string] }) {
  return list.map((c) => (
    <section key={c.key} className="card change">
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
    </section>
  ));
}
