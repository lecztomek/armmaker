import type { Change } from './logic.ts';
import { adherence, blockReport, blockWorkouts, fmt, fmtDate, handsOf, newestFirst, plural, records, summary, today } from './logic.ts';
import { testAdvice, type TestAdvice } from './advice.ts';
import { StatusCard } from './StatusCard.tsx';
import { Trends } from './Trends.tsx';
import { beginTest } from './Training.tsx';
import { useStore } from './store.ts';
import { go, Header } from './ui.tsx';

export function History() {
  const { workouts } = useStore();
  const list = workouts.filter((w) => w.status === 'done').sort(newestFirst);
  return (
    <main>
      <Header title="Historia" />
      {!list.length && <p className="empty">Tu pojawią się zakończone treningi.</p>}
      {list.map((w) => (
        <button type="button" key={w.id} className="card history" onClick={() => go(`trening/${w.id}`)}>
          <span className="blockline"><b>{w.title}</b><span>{fmtDate(w.date)} · {w.location}</span></span>
          {w.kind === 'sparring' && <small>{[`regeneracja: ${plural(w.recoveryDays ?? 0, 'dzień', 'dni', 'dni')}`, w.log].filter(Boolean).join(' · ')}</small>}
          {w.items.map((i) => <small key={i.id} className={i.skipped ? 'skipped' : ''}><b>{i.name}</b> {summary(i)}</small>)}
        </button>
      ))}
    </main>
  );
}

export function Records() {
  const s = useStore();
  const rows = records(s.workouts, s.exercises);
  const blocks = s.blocks.filter((b) => blockWorkouts(s.workouts, b).length || s.workouts.some((w) => w.kind === 'test' && w.blockId === b.id)).sort((a, b) => b.order - a.order);
  return (
    <main>
      <Header title="Postęp" />
      <StatusCard />
      <Trends />
      <TestPlan />
      <h2 className="section">Maksy z testów</h2>
      {!rows.length && <p className="empty">Zrób test maksów z ekranu Trening. Starsze rekordy też tak wpiszesz: zmień datę testu na dawną.</p>}
      {rows.map((r) => (
        <section key={r.exerciseId + r.location} className="card record">
          <span><b>{r.name}</b><small>{[r.location, plural(r.tests, 'test', 'testy', 'testów')].filter(Boolean).join(' · ')}</small></span>
          <div>{handsOf(!!r.best.B).map((h) => <span key={h}><small>{h === 'B' ? 'oburącz' : h}</small><b>{fmt(r.best[h]?.kg)}</b><small>{r.best[h] ? fmtDate(r.best[h].date).slice(0, 5) : 'kg'}</small></span>)}</div>
        </section>
      ))}
      <h2 className="section">Raporty bloków</h2>
      {!blocks.length && <p className="empty">Raport pojawi się po pierwszym treningu w bloku.</p>}
      {blocks.map((b) => <button type="button" key={b.id} className="row" onClick={() => go(`raport/${b.id}`)}><span><b>{b.name}</b><small>{blockWorkouts(s.workouts, b).length} / {b.length} treningów</small></span></button>)}
    </main>
  );
}

/** When to test which max, and what to aim for. */
function TestPlan() {
  const s = useStore();
  const now = today();
  const all = testAdvice(s.workouts, s.blocks.find((b) => b.status === 'active'), s.exercises, now);
  if (!all.length) return null;
  const current = all.filter((a) => a.level !== 'later'), later = all.filter((a) => a.level === 'later');
  const ready = current.filter((a) => a.from <= now);
  const goal = (a: TestAdvice) => a.last?.targets.map((t) => `${t.hand === 'B' ? '' : `${t.hand} `}${fmt(t.last)} → ${fmt(t.target)} kg`).join(' · ');
  // More than three maxes in one go spoils the later ones.
  const start = (ready.some((a) => a.level === 'due') ? ready.filter((a) => a.level === 'due') : ready).slice(0, 3);
  return (
    <>
      <h2 className="section">Kiedy testować maks</h2>
      {current.map((a) => (
        <section key={a.exercise.id} className={`card advice ${a.level}`}>
          <span className="blockline"><b>{a.exercise.name}</b><span>{a.level === 'due' ? 'zalecany' : 'opcjonalny'}</span></span>
          <p>{a.reason}</p>
          {a.last && <p>Cel: <b>{goal(a)}</b></p>}
          <p className="muted">{a.from <= now ? 'Możesz testować dziś, jesteś wypoczęty w tym kierunku' : `Najlepiej od ${fmtDate(a.from)}, po odpoczynku od tego kierunku`}</p>
        </section>
      ))}
      {start.length > 0 && <button type="button" className="primary wide" onClick={() => beginTest(start.map((a) => a.exercise))}>Zacznij test ({start.length})</button>}
      {!current.length && <p className="empty">Na razie nie ma czego testować. Trenuj dalej.</p>}
      {later.length > 0 && (
        <section className="card facts">
          <h2>Następne testy</h2>
          {later.map((a) => <div key={a.exercise.id}><span>{a.exercise.name}<small>{a.reason.toLowerCase()}</small></span><b>ok. {fmtDate(a.from)}</b></div>)}
        </section>
      )}
    </>
  );
}

export function BlockReport({ id }: { id: string }) {
  const s = useStore();
  const b = s.blocks.find((x) => x.id === id);
  if (!b) return <main><Header title="Raport" back="postep" /><p className="empty">Nie ma takiego bloku.</p></main>;
  const done = blockWorkouts(s.workouts, b);
  const free = blockWorkouts(s.workouts, b, 'free').length, sparrings = blockWorkouts(s.workouts, b, 'sparring').length;
  const a = adherence(done);
  const time = (n: number) => `${Math.floor(n / 60)}:${String(n % 60).padStart(2, '0')}`;
  const r = blockReport(s.workouts, b, s.exercises);
  return (
    <main>
      <Header title="Raport bloku" back="postep" />
      <section className="card">
        <h2>{b.name}</h2>
        <p className="muted">{[b.priorities, done.length && `${fmtDate(done.at(-1)!.date)} – ${fmtDate(done[0].date)}`].filter(Boolean).join(' · ')}</p>
        <progress max={b.length} value={Math.min(done.length, b.length)} aria-label="Postęp bloku" />
        <p>{[`${done.length} z ${b.length} treningów`, free && plural(free, 'wolny trening', 'wolne treningi', 'wolnych treningów'), sparrings && plural(sparrings, 'sparing', 'sparingi', 'sparingów')].filter(Boolean).join(' · ')}</p>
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
      <h2 className="section">Maksy: przed → po</h2>
      {r.tests.length ? <Changes list={r.tests} noun={['test', 'testy', 'testów']} /> : <p className="empty">Brak testów w tym bloku. Zrób test na początku i na końcu, a zobaczysz, co blok dał.</p>}
      <h2 className="section">Ciężary robocze: początek → teraz</h2>
      {r.training.length ? <Changes list={r.training} noun={['sesja', 'sesje', 'sesji']} /> : <p className="empty">Brak treningów w tym bloku.</p>}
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
