import { BodyTile } from './Body.tsx';
import { WeakTile } from './Ratios.tsx';
import { PlanEnd } from './PlanEnd.tsx';
import { useState } from 'react';
import { total, volume } from './analysis.ts';
import { testAdvice } from './advice.ts';
import { goalColumns, useGoals } from './Goals.tsx';
import { Columns, ColumnsKey } from './Columns.tsx';
import { useInsight } from './Insight.tsx';
import { weekly } from './insight.ts';
import { addDays, fmt, fmtDate, blockWorkouts, newestFirst, plural } from './logic.ts';
import { MaxesChart } from './MaxesChart.tsx';
import { counts, status, VERDICT } from './status.ts';
import { planSpan } from './length.ts';
import { dropWorkout, ItemList, nextUp, PastSheet } from './Training.tsx';
import { go, Head, Header, useWide } from './ui.tsx';

const LONG = ['niedziela', 'poniedziałek', 'wtorek', 'środa', 'czwartek', 'piątek', 'sobota'];

/** The first screen: what to do today and how things stand, each part leading to its own screen. */
export function Dashboard() {
  const { s, now, plan, series, results } = useInsight(), { views } = useGoals(), goals = views.filter((g) => g.state !== 'reached');
  const [past, setPast] = useState(false), wide = useWide();
  const { block, trainIdx, note } = nextUp(s, now), day = block?.days[trainIdx];
  const done = s.workouts.filter((w) => w.status === 'done').sort(newestFirst);
  const due = testAdvice(s.workouts, block, s.exercises, now).filter((a) => a.level === 'due');
  const weekday = new Date(`${now}T12:00:00Z`).getUTCDay(), monday = addDays(now, -((weekday + 6) % 7));
  const week = weekly(s.workouts, s.blocks, s.exercises, plan, now).at(-1), sets = week && week.from === monday ? total(week.split) : 0;
  const trained = done.filter((w) => w.date >= monday && w.date <= now && (w.kind === 'training' || w.kind === 'free')).length;
  const begun = block && (blockWorkouts(s.workouts, block).at(-1)?.date ?? block.startedAt);
  const v = volume(day?.items ?? [], s.exercises), st = status(s.workouts, block, s.exercises, now), span = block && planSpan(s.workouts, block, now), gain = results.find((x) => x.block.id === block?.id)?.gain;
  const maxes = series.filter((x) => x.kind === 'max'), perWeek = block ? Math.max(1, Math.round((block.days.filter((d) => !d.rest).length * 7) / Math.max(1, block.days.length))) : 0;
  const todayCard = (
      <section className={`card today ${wide ? '' : 'tone1'}`}>
        <Head title="Dzisiaj" note={fmtDate(now)} />
        {day ? (
          <><p className="lead">{day.name || 'Trening'}<small>dzień {trainIdx + 1} z {block!.days.length}{note && ` · ${note}`}</small></p>
            {wide ? <ItemList block={block} items={day.items} exercises={s.exercises} /> : <p>{plural(day.items.length, 'ćwiczenie', 'ćwiczenia', 'ćwiczeń')}, {plural(v.sets, 'seria', 'serie', 'serii')}, ok. {v.minutes} min</p>}
            <div className="actions startbar"><button type="button" className="primary big" onClick={() => go(`start/${trainIdx}`)}>Zacznij trening</button>
              <button type="button" className="ghost" onClick={() => go('start')}>Coś innego</button>{wide && <button type="button" className="ghost" onClick={() => setPast(true)}>Dopisz wstecz</button>}</div></>
        ) : (
          <><p className="lead">Zacznij od planu<small>Bez niego możesz zrobić wolny trening albo test maksów.</small></p>
            <div className="actions startbar"><button type="button" className="primary big" onClick={() => go('plan')}>{s.blocks.length ? 'Wybierz aktywny plan ›' : 'Ułóż pierwszy plan ›'}</button>
              <button type="button" className="ghost" onClick={() => go('start')}>Coś innego</button>{wide && <button type="button" className="ghost" onClick={() => setPast(true)}>Dopisz wstecz</button>}</div></>
        )}
      </section>
  );
  const aims = goals.length > 0 && (wide ? <section className="card"><Head title="Cele" to="cele" /><ColumnsKey rough={goals.slice(0, 4).some((g) => g.hands.some((h) => h.today != null))} /><Columns small groups={goals.slice(0, 4).map((g) => ({ key: g.exercise.id, name: g.exercise.name, note: g.by ? `do ${fmtDate(g.by)}` : '', hands: goalColumns(g) }))} /></section>
    : <button type="button" className="card aimtile" onClick={() => go('cele')}><b className="tiletitle">Cele</b>{goals.slice(0, 2).map((g) => (
        <span key={g.exercise.id} className="aimrow"><span className="blockline"><b>{g.exercise.name}</b><small>{g.by ? `do ${fmtDate(g.by)}` : ''}</small></span>
          {g.hands.map((h) => <span key={h.hand} className="aimhand"><span>{h.hand === 'B' ? 'Oburącz' : h.hand === 'P' ? 'Prawa' : 'Lewa'}</span><span className="track"><i className={h.hand} style={{ width: `${Math.min(100, Math.max(4, (h.today != null ? h.todayPart : h.part) * 100))}%` }} /></span><b>{h.today != null && 'ok. '}{h.last == null ? '–' : fmt(h.today ?? h.last)} / {fmt(h.goal)}</b></span>)}</span>
      ))}</button>);
  const weekTile = <button type="button" className="card bento" onClick={() => go('historia')}><small>Treningi w tygodniu</small>
          <b className="bignum">{trained}{perWeek > 0 && <em> z {perWeek}</em>}</b>
          {perWeek > 0 && <span className="dots" aria-hidden="true">{Array.from({ length: perWeek }, (_, i) => <i key={i} className={i < trained ? 'on' : ''} />)}</span>}
          <small>{week?.target ? `${sets} z ${Math.round(week.target)} serii` : plural(sets, 'seria', 'serie', 'serii')}</small></button>;
  const planTile = block && <button type="button" className="card bento planbox" onClick={() => go(`raport/${block.id}`)}><small>{wide ? 'Efekty planu' : block.name}</small>
          <b className={gain == null && !span ? 'midnum' : 'bignum'}>{gain != null ? `${gain >= 0 ? '+' : '−'}${fmt(Math.abs(Math.round(gain * 10) / 10))}%` : span ? <>{Math.min(span.week, span.weeks)}<em> z {span.weeks} tyg.</em></> : 'Przed startem'}</b>
          {wide && gain != null && <small>siła w tym, co plan rozwija, od jego początku</small>}
          {span && <span className="track" aria-hidden="true"><i style={{ width: `${Math.min(100, ((span.week - 0.5) / span.weeks) * 100)}%` }} /></span>}
          <small>{[st.verdict !== 'wait' && VERDICT[st.verdict][1], gain != null && span ? `${span.week}. tydzień z ${span.weeks}` : begun ? `od ${fmtDate(begun)}` : ''].filter(Boolean).join(', ')}</small>{st.verdict !== 'wait' && wide && <small>{counts(st)}</small>}</button>;
  const maxesCard = maxes.length > 0 && (
        <section className="card">
          <Head title="Maksy" to="maksy" />
          <MaxesChart list={maxes} height={240} brief />
        </section>
      );
  return (
    <main className="dash broad">
      <Header title={LONG[weekday][0].toUpperCase() + LONG[weekday].slice(1)} />
      {s.workouts.filter((w) => w.status === 'active').sort(newestFirst).map((w) => (
        <section key={w.id} className="card resume">
          <span><b>{w.title}</b><small>{w.past ? 'dopisywany' : 'w toku'} · {fmtDate(w.date)}{w.location && ` · ${w.location}`}</small></span>
          <span className="actions"><button type="button" className="danger" onClick={() => dropWorkout(w)}>Usuń</button><button type="button" className="primary" onClick={() => go(`trening/${w.id}`)}>Wróć ›</button></span>
        </section>
      ))}
      {due.length > 0 && <button type="button" className="card resume" onClick={() => go('maksy')}><span><b>Pora na test maksów</b><small>{due.map((a) => a.exercise.name).join(', ')}</small></span><b>Zobacz ›</b></button>}

      {wide ? <>
        <div className="dashtop">{todayCard}<div className="dashtiles">{weekTile}{planTile}<BodyTile /></div></div>
        {block && <PlanEnd block={block} only />}
        {(aims || maxesCard) && <div className={aims && maxesCard ? 'halfs even' : ''}>{aims}{maxesCard}</div>}
      </> : <><div className="half">{todayCard}{aims}</div>
      <div className="half"><div className="duo">{weekTile}{planTile}</div>{block && <PlanEnd block={block} only />}<div className="duo"><WeakTile /><BodyTile /></div></div></>}

      {past && <PastSheet onClose={() => setPast(false)} />}
    </main>
  );
}
