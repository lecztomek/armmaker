import { useState } from 'react';
import { STYLE_NAME, total, type Style } from './analysis.ts';
import { testAdvice } from './advice.ts';
import { useGoals } from './Goals.tsx';
import { useInsight } from './Insight.tsx';
import { weekly } from './insight.ts';
import { addDays, fmt, fmtDate, blockWorkouts, newestFirst, plural, runText } from './logic.ts';
import { MaxesChart } from './MaxesChart.tsx';
import { lastTraining, weekReview } from './review.ts';
import { StatusLine } from './StatusCard.tsx';
import { dropWorkout, ItemList, nextUp, PastSheet } from './Training.tsx';
import { go, Head, Header, Ring } from './ui.tsx';

const DAYS = ['Pn', 'Wt', 'Śr', 'Cz', 'Pt', 'So', 'Nd'];
const LONG = ['niedziela', 'poniedziałek', 'wtorek', 'środa', 'czwartek', 'piątek', 'sobota'];
const KIND = { training: 'trening', free: 'trening', test: 'test maksów', sparring: 'sparing' } as const;
const tag = (h: string) => (h === 'B' ? '' : `${h} `);

const TREND = { up: '▲', flat: '=', down: '▼' };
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
  const fights = done.filter((w) => w.date >= monday && w.date <= now && w.kind === 'sparring').length, review = weekReview(s.workouts, s.blocks, s.exercises, plan, now);
  const how = last && lastTraining(last, s.workouts, s.exercises);
  const begun = block && (blockWorkouts(s.workouts, block).at(-1)?.date ?? block.startedAt);
  const maxes = series.filter((x) => x.kind === 'max'), perWeek = block ? Math.max(1, Math.round((block.days.filter((d) => !d.rest).length * 7) / Math.max(1, block.days.length))) : 0;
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

      {block && (
        <section className="card planline">
          <Head title="Plan" to={`raport/${block.id}`} />
          <p className="lead">{block.name}<small>{runText(s.workouts, block, now)}{begun && ` · od ${fmtDate(begun)}`}</small></p>
          <StatusLine />
        </section>
      )}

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
        {block && <div className="rings">
          <div><Ring parts={[{ part: trained / perWeek }]} label={`Treningi: ${trained} z ${perWeek}`}><b>{trained}</b><small>z {perWeek}</small></Ring><b>Treningi</b></div>
          {!!week?.target && <div><Ring parts={[{ part: sets / week.target }]} label={`Serie: ${sets} z ${Math.round(week.target)}`}><b>{sets}</b><small>z {Math.round(week.target)}</small></Ring><b>Serie</b></div>}
        </div>}
        <div className="lines">
          {!block && <div><span>Treningi</span><b>{trained}</b></div>}
          {fights > 0 && <div><span>Sparingi</span><b>{fights}</b></div>}
          {!(block && week?.target) && <div><span>Serie</span><b>{sets}</b></div>}
          {sets > 0 && (['strength', 'mass', 'endurance'] as Style[]).filter((k) => week!.split[k]).map((k) => <div key={k}><span className="sub">w tym {STYLE_NAME[k]}</span><span>{week!.split[k]}</span></div>)}
        </div>
      </section>

      <section className="card">
        <Head title="Cele" to="cele" />
        {goals.length > 0 ? <div className="rings">{goals.slice(0, 4).map((g) => (
          <div key={g.exercise.id}><Ring parts={g.hands.map((h) => ({ part: h.part, cls: h.hand }))} label={g.hands.map((h) => `${tag(h.hand)}${Math.round(h.part * 100)}%`).join(', ')}><b>{Math.round(g.part * 100)}%</b></Ring>
            <b>{g.exercise.name}</b>{g.hands.map((h) => <small key={h.hand}>{tag(h.hand)}{fmt(h.last)} z {fmt(h.goal)} kg</small>)}{g.state === 'late' && <small>za wolno</small>}</div>
        ))}</div> : <p className="muted">Ustaw, jaki maks i do kiedy. Zobaczysz, czy zdążysz.</p>}
      </section>

      <section className="card">
        <Head title="Maksy" to="maksy" />
        {maxes.length > 0 ? <MaxesChart list={maxes} height={200} /> : <p className="muted">Dopisz maksy, a podpowiem ciężary w treningu.</p>}
      </section>

      {last && how && (
        <section className="card lastone">
          <Head title="Ostatni trening" note={fmtDate(last.date)} to={`trening/${last.id}`} />
          <div className={`verdict ${{ up: 'good', flat: 'wait', down: 'stuck' }[how.grade]}`}><i aria-hidden="true">{TREND[how.grade]}</i><span><b>{how.word}</b><small>{[last.title, how.planned ? `${how.done} z ${how.planned} serii` : plural(how.done, 'seria', 'serie', 'serii'), how.minutes && `${how.minutes} min`].filter(Boolean).join(' · ')}</small></span></div>
          <div className="lines">{how.rows.map((r) => {
            const hits = r.sets.filter((x) => x === 'hit').length, all = hits === r.sets.length;
            return (
              <div key={r.id}><span>{r.name}{r.pain && ' (ból)'}<small>{r.did}{r.trend && r.trend !== 'flat' && ` · ${r.trend === 'up' ? 'lepiej' : 'słabiej'} niż ostatnio`}{!all && r.sets.length > 0 && ` · cel ${r.goal}`}</small></span>
                {r.sets.length > 0 && <><b className={all ? 'hit' : 'short'} aria-label={`${hits} z ${r.sets.length} serii zgodnie z celem`}>{all ? '✓ ' : ''}{hits}/{r.sets.length}</b><span className="setbar" aria-hidden="true">{r.sets.map((x, n) => <i key={n} className={x} />)}</span></>}</div>
            );
          })}</div>
          {how.rows.some((r) => r.sets.length > 0) && <p className="legend"><span><i className="hit" />cel zrobiony</span><span><i className="short" />za mało powtórzeń</span><span><i className="none" />nie zrobiona</span></p>}
        </section>
      )}

      {review && (
        <section className="card review">
          <Head title="Podsumowanie tygodnia" note={`${fmtDate(review.from).slice(0, 5)} – ${fmtDate(review.to)}`} />
          <p className="lead">{review.planned ? `${review.trainings} z ${plural(review.planned, 'treningu', 'treningów', 'treningów')}` : plural(review.trainings, 'trening', 'treningi', 'treningów')}, {review.target ? `${review.sets} z ${review.target} serii` : plural(review.sets, 'seria', 'serie', 'serii')}{review.sparrings > 0 && `, ${plural(review.sparrings, 'sparing', 'sparingi', 'sparingów')}`}</p>
          <div className="lines">
            {review.records.length > 0 && <div><span>Nowy maks<small>{review.records.join(', ')}</small></span></div>}
            {review.up.length > 0 && <div className="up"><span>Urosło<small>{review.up.map((m) => <span key={m.name}>{m.name}: {m.text}</span>)}</small></span><b>{review.up.length}</b></div>}
            {review.flat.length > 0 && <div><span>Bez zmian<small>{review.flat.join(', ')}</small></span><b>{review.flat.length}</b></div>}
            {review.down.length > 0 && <div className="down"><span>Słabiej<small>{review.down.map((m) => <span key={m.name}>{m.name}: {m.text}</span>)}</small></span><b>{review.down.length}</b></div>}
            {review.pain.length > 0 && <div className="down"><span>Ból<small>{review.pain.join(', ')}</small></span><b>{review.pain.length}</b></div>}
          </div>
        </section>
      )}
      {past && <PastSheet onClose={() => setPast(false)} />}
    </main>
  );
}
