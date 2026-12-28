import { useState } from 'react';
import { STYLE_NAME, total, type Style } from './analysis.ts';
import { testAdvice } from './advice.ts';
import { useGoals } from './Goals.tsx';
import { useInsight } from './Insight.tsx';
import { weekly } from './insight.ts';
import { addDays, fmt, fmtDate, newestFirst, runText, summary } from './logic.ts';
import { StatusLine } from './StatusCard.tsx';
import { dropWorkout, ItemList, nextUp, PastSheet } from './Training.tsx';
import { go, Head, Header } from './ui.tsx';

const DAYS = ['Pn', 'Wt', 'Śr', 'Cz', 'Pt', 'So', 'Nd'];
const LONG = ['niedziela', 'poniedziałek', 'wtorek', 'środa', 'czwartek', 'piątek', 'sobota'];
const KIND = { training: 'trening', free: 'trening', test: 'test maksów', sparring: 'sparing' } as const;
const tag = (h: string) => (h === 'B' ? '' : `${h} `);

/** The first screen: what to do today and how things stand, each part leading to its own screen. */
export function Dashboard() {
  const { s, now, plan, series } = useInsight(), goals = useGoals().views.filter((g) => g.state !== 'reached');
  const [past, setPast] = useState(false);
  const { block, trainIdx, note } = nextUp(s, now), day = block?.days[trainIdx];
  const done = s.workouts.filter((w) => w.status === 'done').sort(newestFirst), last = done.find((w) => w.kind !== 'sparring');
  const due = testAdvice(s.workouts, block, s.exercises, now).filter((a) => a.level === 'due');
  const weekday = new Date(`${now}T12:00:00Z`).getUTCDay(), monday = addDays(now, -((weekday + 6) % 7));
  const week = weekly(s.workouts, s.blocks, s.exercises, plan, now).at(-1), sets = week && week.from === monday ? total(week.split) : 0;
  const trained = done.filter((w) => w.date >= monday && w.date <= now && (w.kind === 'training' || w.kind === 'free')).length;
  const current = plan.find((p) => p.id === block?.id), focus = (d: string) => Number(current?.focus(d) === 'progress');
  const maxes = series.filter((x) => x.kind === 'max').sort((a, b) => focus(b.direction) - focus(a.direction) || b.points.at(-1)!.date.localeCompare(a.points.at(-1)!.date)).slice(0, 3);
  return (
    <main className="dash broad">
      <Header title="Pulpit" />
      {s.workouts.filter((w) => w.status === 'active').sort(newestFirst).map((w) => (
        <section key={w.id} className="card resume">
          <span><b>{w.title}</b><small>{w.past ? 'dopisywany' : 'w toku'} · {fmtDate(w.date)}{w.location && ` · ${w.location}`}</small></span>
          <span className="actions"><button type="button" className="danger" onClick={() => dropWorkout(w)}>Usuń</button><button type="button" className="primary" onClick={() => go(`trening/${w.id}`)}>Wróć ›</button></span>
        </section>
      ))}
      {due.length > 0 && <button type="button" className="card resume" onClick={() => go('maksy')}><span><b>Pora na test maksów</b><small>{due.map((a) => a.exercise.name).join(', ')}</small></span><b>Zobacz ›</b></button>}

      <section className="card today">
        <Head title="Dzisiaj" note={`${LONG[weekday]}, ${fmtDate(now)}`} />
        {day ? (
          <><p className="lead">{day.name || 'Trening'}<small>dzień {trainIdx + 1} z {block!.days.length}{note && ` · ${note}`}</small></p>
            <ItemList block={block} items={day.items} exercises={s.exercises} />
            <div className="actions startbar"><button type="button" className="primary big" onClick={() => go(`start/${trainIdx}`)}>Zacznij trening</button>
              <button type="button" className="ghost" onClick={() => go('start')}>Coś innego</button><button type="button" className="ghost" onClick={() => setPast(true)}>Dopisz wstecz</button></div></>
        ) : (
          <><p className="lead">Zacznij od planu<small>Bez niego możesz zrobić wolny trening albo test maksów.</small></p>
            <div className="actions startbar"><button type="button" className="primary big" onClick={() => go('plan')}>{s.blocks.length ? 'Wybierz aktywny plan ›' : 'Ułóż pierwszy plan ›'}</button>
              <button type="button" className="ghost" onClick={() => go('start')}>Coś innego</button><button type="button" className="ghost" onClick={() => setPast(true)}>Dopisz wstecz</button></div></>
        )}
      </section>

      <section className="card">
        <Head title="Ten tydzień" to="postep/serie" />
        <div className="week">{DAYS.map((name, i) => {
          const d = addDays(monday, i), kinds = [...new Set(done.filter((w) => w.date === d).map((w) => KIND[w.kind]))], sparring = kinds.includes('sparing');
          return <span key={name} className={`${kinds.length ? 'on' : ''} ${d === now ? 'now' : ''}`} aria-label={`${name}: ${kinds.join(' i ') || 'nic'}`}><small>{name}</small><i>{!kinds.length ? '' : sparring ? (kinds.length > 1 ? 'S+' : 'S') : kinds.includes('trening') ? '✓' : 'M'}</i></span>;
        })}</div>
        <div className="lines">
          <div><span>Treningi</span><b>{trained}</b></div>
          <div><span>Serie{week?.target ? ' z planu' : ''}</span><b>{sets}{week?.target ? ` z ${Math.round(week.target)}` : ''}</b></div>
          {sets > 0 && (['strength', 'mass', 'endurance'] as Style[]).filter((k) => week!.split[k]).map((k) => <div key={k}><span className="sub">w tym {STYLE_NAME[k]}</span><span>{week!.split[k]}</span></div>)}
        </div>
      </section>

      <section className="card">
        <Head title="Plan" to={block ? `raport/${block.id}` : 'plan'} />
        {block ? <><p className="lead">{block.name}<small>{runText(s.workouts, block, now)}</small></p><StatusLine /></> : <p className="muted">Nie ma aktywnego planu.</p>}
      </section>

      <section className="card">
        <Head title="Cele" to="cele" />
        {goals.length > 0 ? <div className="lines">{goals.slice(0, 3).map((g) => (
          <div key={g.exercise.id} className="goalline"><span>{g.exercise.name}<small>{g.hands.map((h) => `${tag(h.hand)}${fmt(h.last)} z ${fmt(h.goal)}`).join(' · ')} kg{g.state === 'late' ? ' · za wolno' : ''}</small></span><b>{Math.round(g.part * 100)}%</b><span className="track"><i style={{ width: `${Math.max(2, g.part * 100)}%` }} /></span></div>
        ))}</div> : <p className="muted">Ustaw, jaki maks i do kiedy. Zobaczysz, czy zdążysz.</p>}
      </section>

      <section className="card">
        <Head title="Maksy" to="maksy" />
        {maxes.length > 0 ? <div className="lines">{maxes.map((m) => (
          <div key={m.key}><span>{m.name}<small>{fmtDate(m.points.at(-1)!.date)}</small></span><b className="pairnum">{m.hands.map((h) => {
            const v = m.points.filter((q) => q.kg[h] != null).at(-1)?.kg[h];
            return v == null ? null : <span key={h}><small>{h === 'B' ? '' : h}</small>{fmt(v)}</span>;
          })}</b></div>
        ))}</div> : <p className="muted">Dopisz maksy, a podpowiem ciężary w treningu.</p>}
      </section>

      {last && (
        <section className="card lastone">
          <Head title={`Ostatnio: ${last.title}`} note={fmtDate(last.date)} to={`trening/${last.id}`} />
          <div className="lines">{last.items.filter((i) => !i.skipped).map((i) => <div key={i.id}><span>{i.name}</span><span className="muted">{summary(i)}</span></div>)}</div>
        </section>
      )}
      {past && <PastSheet onClose={() => setPast(false)} />}
    </main>
  );
}
