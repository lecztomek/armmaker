import { BodyTile } from './Body.tsx';
import { RatiosBrief, WeakTile } from './Ratios.tsx';
import { PlanEnd } from './PlanEnd.tsx';
import { useState } from 'react';
import { STYLE_NAME, total, type Style } from './analysis.ts';
import { testAdvice } from './advice.ts';
import { MaxChart, useGoals } from './Goals.tsx';
import { useInsight } from './Insight.tsx';
import { weekly } from './insight.ts';
import { addDays, fmt, fmtDate, blockWorkouts, newestFirst, plural } from './logic.ts';
import { MaxesChart } from './MaxesChart.tsx';
import { lastTraining, weekReview } from './review.ts';
import { SetBar, SetLegend } from './SetBar.tsx';
import { counts, status, VERDICT } from './status.ts';
import { planSpan } from './length.ts';
import { dropWorkout, ItemList, nextUp, PastSheet } from './Training.tsx';
import { go, Head, Header, initial, useWide } from './ui.tsx';

const DAYS = ['Pn', 'Wt', 'Śr', 'Cz', 'Pt', 'So', 'Nd'];
const LONG = ['niedziela', 'poniedziałek', 'wtorek', 'środa', 'czwartek', 'piątek', 'sobota'];
const KIND = { training: 'trening', free: 'trening', test: 'test maksów', sparring: 'sparing' } as const;
const tag = (h: string) => (h === 'B' ? '' : `${h} `);

const TREND = { up: '▲', flat: '=', down: '▼' };
/** The first screen: what to do today and how things stand, each part leading to its own screen. */
export function Dashboard() {
  const { s, now, plan, series, results } = useInsight(), { views, look } = useGoals(), goals = views.filter((g) => g.state !== 'reached');
  const [past, setPast] = useState(false), wide = useWide();
  const { block, trainIdx, note } = nextUp(s, now), day = block?.days[trainIdx];
  const done = s.workouts.filter((w) => w.status === 'done').sort(newestFirst), last = done.find((w) => w.kind === 'training' || w.kind === 'free');
  const due = testAdvice(s.workouts, block, s.exercises, now).filter((a) => a.level === 'due');
  const weekday = new Date(`${now}T12:00:00Z`).getUTCDay(), monday = addDays(now, -((weekday + 6) % 7));
  const week = weekly(s.workouts, s.blocks, s.exercises, plan, now).at(-1), sets = week && week.from === monday ? total(week.split) : 0;
  const trained = done.filter((w) => w.date >= monday && w.date <= now && (w.kind === 'training' || w.kind === 'free')).length;
  const fights = done.filter((w) => w.date >= monday && w.date <= now && w.kind === 'sparring').length, review = weekReview(s.workouts, s.blocks, s.exercises, plan, now);
  const how = last && lastTraining(last, s.workouts, s.exercises);
  const begun = block && (blockWorkouts(s.workouts, block).at(-1)?.date ?? block.startedAt);
  const st = status(s.workouts, block, s.exercises, now), span = block && planSpan(s.workouts, block, now), gain = results.find((x) => x.block.id === block?.id)?.gain;
  const maxes = series.filter((x) => x.kind === 'max'), perWeek = block ? Math.max(1, Math.round((block.days.filter((d) => !d.rest).length * 7) / Math.max(1, block.days.length))) : 0;
  return (
    <main className="dash broad">
      <Header title={LONG[weekday][0].toUpperCase() + LONG[weekday].slice(1)}>{!wide && <button type="button" className="mebtn" aria-label="Ustawienia" onClick={() => go('ustawienia')}><i className="avatar" aria-hidden="true">{initial(s.user?.name)}</i></button>}</Header>
      {s.workouts.filter((w) => w.status === 'active').sort(newestFirst).map((w) => (
        <section key={w.id} className="card resume">
          <span><b>{w.title}</b><small>{w.past ? 'dopisywany' : 'w toku'} · {fmtDate(w.date)}{w.location && ` · ${w.location}`}</small></span>
          <span className="actions"><button type="button" className="danger" onClick={() => dropWorkout(w)}>Usuń</button><button type="button" className="primary" onClick={() => go(`trening/${w.id}`)}>Wróć ›</button></span>
        </section>
      ))}
      {due.length > 0 && <button type="button" className="card resume" onClick={() => go('maksy')}><span><b>Pora na test maksów</b><small>{due.map((a) => a.exercise.name).join(', ')}</small></span><b>Zobacz ›</b></button>}

      <section className="card today t-sun">
        <Head title="Dzisiaj" note={fmtDate(now)} />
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

      <div className="duo">
        <button type="button" className="card bento t-blue" onClick={() => go('postep/serie')}><small>Treningi w tygodniu</small>
          <b className="bignum">{trained}{perWeek > 0 && <em> z {perWeek}</em>}</b>
          {perWeek > 0 && <span className="dots" aria-hidden="true">{Array.from({ length: perWeek }, (_, i) => <i key={i} className={i < trained ? 'on' : ''} />)}</span>}
          <small>{week?.target ? `${sets} z ${Math.round(week.target)} serii` : plural(sets, 'seria', 'serie', 'serii')}</small></button>
        {block && <button type="button" className="card bento t-green" onClick={() => go(`raport/${block.id}`)}><small>{block.name}</small>
          <b className={gain == null && !span ? 'midnum' : 'bignum'}>{gain != null ? `${gain >= 0 ? '+' : '−'}${fmt(Math.abs(Math.round(gain * 10) / 10))}%` : span ? <>{Math.min(span.week, span.weeks)}<em> z {span.weeks} tyg.</em></> : 'Przed startem'}</b>
          {span && <span className="track" aria-hidden="true"><i style={{ width: `${Math.min(100, ((span.week - 0.5) / span.weeks) * 100)}%` }} /></span>}
          <small>{[st.verdict !== 'wait' && VERDICT[st.verdict][1], gain != null && span ? `${span.week}. tydzień z ${span.weeks}` : begun ? `od ${fmtDate(begun)}` : ''].filter(Boolean).join(', ')}</small>{st.verdict !== 'wait' && wide && <small>{counts(st)}</small>}</button>}
      </div>
      {block && <PlanEnd block={block} only />}
      <div className="duo"><WeakTile /><BodyTile /></div>

      <section className="card">
        <Head title="Ten tydzień" to="postep/serie" />
        <div className="week">{DAYS.map((name, i) => {
          const d = addDays(monday, i), kinds = [...new Set(done.filter((w) => w.date === d && w.kind !== 'test' /* a max test is no training */).map((w) => KIND[w.kind]))], sparring = kinds.includes('sparing');
          return <span key={name} className={`${kinds.length ? 'on' : ''} ${d === now ? 'now' : ''}`} aria-label={`${name}: ${kinds.join(' i ') || 'nic'}`}><small>{name}</small><i>{!kinds.length ? '' : sparring ? (kinds.length > 1 ? 'S+' : 'S') : '✓'}</i></span>;
        })}</div>
        <div className="lines">
          {!block && <div><span>Treningi</span><b>{trained}</b></div>}
          {fights > 0 && <div><span>Sparingi</span><b>{fights}</b></div>}
          <div><span>Serie</span><b>{sets}{week?.target ? ` z ${Math.round(week.target)}` : ''}</b></div>
          {sets > 0 && (['strength', 'mass', 'endurance'] as Style[]).filter((k) => week!.split[k]).map((k) => <div key={k}><span className="sub">w tym {STYLE_NAME[k]}</span><span>{week!.split[k]}</span></div>)}
        </div>
        {review && (
          <details className="review" open={wide || undefined}>
            <summary>{review.from === monday ? 'Podsumowanie' : 'Poprzedni tydzień'}: {review.planned ? `${review.trainings} z ${plural(review.planned, 'treningu', 'treningów', 'treningów')}` : plural(review.trainings, 'trening', 'treningi', 'treningów')}
              <small>{[review.records.length && plural(review.records.length, 'nowy maks', 'nowe maksy', 'nowych maksów'), `${review.up.length} w górę`, `${review.flat.length} bez zmian`, review.down.length && `${review.down.length} słabiej`].filter(Boolean).join(' · ')}</small></summary>
            <div className="lines">
              <div><span>Serie</span><b>{review.sets}{review.target ? ` z ${review.target}` : ''}</b></div>
              {review.sparrings > 0 && <div><span>Sparingi</span><b>{review.sparrings}</b></div>}
              {review.records.length > 0 && <div><span>Nowy maks<small>{review.records.join(', ')}</small></span></div>}
              {review.up.length > 0 && <div className="up"><span>Urosło<small>{review.up.map((m) => <span key={m.name}>{m.name}: {m.text}</span>)}</small></span><b>▲</b></div>}
              {review.down.length > 0 && <div className="down"><span>Słabiej<small>{review.down.map((m) => <span key={m.name}>{m.name}: {m.text}</span>)}</small></span><b>▼</b></div>}
              {review.pain.length > 0 && <div className="down"><span>Ból<small>{review.pain.join(', ')}</small></span></div>}
            </div>
          </details>
        )}
      </section>

      <section className="card">
        <Head title="Cele" to="cele" />
        {goals.length > 0 ? <div className="goalcharts">{goals.slice(0, 4).map((g) => { const { m, f } = look(g.exercise); return (
          <div key={g.exercise.id}><b>{g.exercise.name}</b><small className="muted">{g.hands.map((h) => (h.last == null ? `${tag(h.hand)}cel ${fmt(h.goal)} kg` : `${tag(h.hand)}${h.today != null ? 'ok. ' : ''}${fmt(h.today ?? h.last)} z ${fmt(h.goal)} kg`)).join(' · ')}{g.by && `, do ${fmtDate(g.by)}`}{g.state === 'late' && ' · za wolno'}</small>
            {m ? <MaxChart ex={g.exercise} m={m} f={f} plan={[]} now={now} height={150} /> : <small className="muted">Wykres pojawi się po pierwszym teście maksa.</small>}</div>
        ); })}</div> : <p className="muted">Ustaw, jaki maks i do kiedy. Zobaczysz, czy zdążysz.</p>}
      </section>

      <RatiosBrief head={<Head title="Proporcje" to="proporcje" />} />

      <section className="card">
        <Head title="Maksy" to="maksy" />
        {maxes.length > 0 ? <MaxesChart list={maxes} height={200} brief /> : <p className="muted">Dopisz maksy, a podpowiem ciężary w treningu.</p>}
      </section>

      {last && how && (
        <section className="card lastone">
          <Head title="Ostatni trening" note={fmtDate(last.date)} to={`trening/${last.id}`} />
          <div className={`verdict ${{ up: 'good', flat: 'wait', down: 'stuck' }[how.grade]}`}><i aria-hidden="true">{TREND[how.grade]}</i><span><b>{how.word}</b><small>{[last.title, how.planned ? `${how.done} z ${how.planned} serii` : plural(how.done, 'seria', 'serie', 'serii'), how.minutes && `${how.minutes} min`].filter(Boolean).join(' · ')}</small></span></div>
          <div className="lines">{how.rows.map((r) => {
            const hits = r.sets.filter((x) => x === 'hit').length, all = hits === r.sets.length;
            return (
              <div key={r.id}><span>{r.name}{r.pain && ' (ból)'}<small>{r.did}{r.trend && r.trend !== 'flat' && ` · ${r.trend === 'up' ? 'lepiej' : 'słabiej'} niż ostatnio`}{!all && r.sets.length > 0 && ` · cel ${r.goal}`}</small></span>
                {r.sets.length > 0 && <><b className={all ? 'hit' : 'short'} aria-hidden="true">{all ? '✓ ' : ''}{hits}/{r.sets.length}</b><SetBar marks={r.sets} /></>}</div>
            );
          })}</div>
          {how.rows.some((r) => r.sets.length > 0) && <SetLegend />}
        </section>
      )}

      {past && <PastSheet onClose={() => setPast(false)} />}
    </main>
  );
}
