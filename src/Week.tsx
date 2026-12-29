import { total } from './analysis.ts';
import { useInsight } from './Insight.tsx';
import { weekly } from './insight.ts';
import { addDays, fmtDate, newestFirst, plural } from './logic.ts';
import { lastTraining, weekReview, type Review } from './review.ts';
import { Did } from './Did.tsx';
import { Head, useWide } from './ui.tsx';

export const DAYS = ['Pn', 'Wt', 'Śr', 'Cz', 'Pt', 'So', 'Nd'];
export const KIND = { training: 'trening', free: 'trening', test: 'test maksów', sparring: 'sparing' } as const;
export const TREND = { up: '▲', flat: '=', down: '▼' };
/** The week day by day with a summary, and the last training set by set. */
export function WeekCards() {
  const { s, now, plan } = useInsight();
  const done = s.workouts.filter((w) => w.status === 'done').sort(newestFirst), last = done.find((w) => w.kind === 'training' || w.kind === 'free');
  const weekday = new Date(`${now}T12:00:00Z`).getUTCDay(), monday = addDays(now, -((weekday + 6) % 7));
  const week = weekly(s.workouts, s.blocks, s.exercises, plan, now).at(-1), sets = week && week.from === monday ? total(week.split) : 0;
  const review = weekReview(s.workouts, s.blocks, s.exercises, plan, now), how = last && lastTraining(last, s.workouts, s.exercises);
  return (
    <div className="halfs">
      <section className="card">
        <Head title="Ten tydzień" note={plural(sets, 'seria', 'serie', 'serii')} />
        <div className="week">{DAYS.map((name, i) => {
          const d = addDays(monday, i), kinds = [...new Set(done.filter((w) => w.date === d && w.kind !== 'test' /* a max test is no training */).map((w) => KIND[w.kind]))], sparring = kinds.includes('sparing');
          return <span key={name} className={`${kinds.length ? 'on' : ''} ${d === now ? 'now' : ''}`} aria-label={`${name}: ${kinds.join(' i ') || 'nic'}`}><small>{name}</small><i>{!kinds.length ? '' : sparring ? (kinds.length > 1 ? 'S+' : 'S') : '✓'}</i></span>;
        })}</div>
        {review && <Reviewed review={review} current={review.from === monday} />}
      </section>

      {last && how && (
        <section className="card lastone">
          <Head title="Ostatni trening" note={fmtDate(last.date)} to={`trening/${last.id}`} />
          <p className="lead">{last.title}<small>{[how.planned ? `${how.done} z ${how.planned} serii` : plural(how.done, 'seria', 'serie', 'serii'), how.minutes && `${how.minutes} min`].filter(Boolean).join(' · ')}</small></p>
          <p className={`lastword ${how.grade}`}><i aria-hidden="true">{TREND[how.grade]}</i>{how.word}</p>
          <table className="lasttable"><thead><tr><th>Ćwiczenie</th><th>Prawa</th><th>Lewa</th><th><span className="sr">Zmiana</span></th></tr></thead><tbody>{how.rows.map((r) => {
            const i = last.items.find((x) => x.id === r.id), hits = r.sets.filter((x) => x === 'hit').length, one = !i || r.did === 'pominięte' || i.twoHanded || i.protocol.type === 'free';
            return (
              <tr key={r.id}><td><b>{r.name}</b>{r.pain && <small>ból</small>}{r.sets.length > 0 && hits < r.sets.length && r.did !== 'pominięte' && <small>cel w {hits} z {r.sets.length} serii</small>}</td>
                {one ? <td colSpan={2}>{!i || r.did === 'pominięte' || i.protocol.type === 'free' ? r.did : <Did i={i} h="B" />}</td> : <><td><Did i={i} h="P" /></td><td><Did i={i} h="L" /></td></>}
                <td className={r.trend ?? ''} aria-label={r.trend === 'up' ? 'lepiej niż ostatnio' : r.trend === 'down' ? 'słabiej niż ostatnio' : 'bez zmian'}>{r.trend === 'up' ? '▲' : r.trend === 'down' ? '▼' : ''}</td></tr>
            );
          })}</tbody></table>
          {how.rows.some((r) => r.trend && r.trend !== 'flat') && <small className="muted">▲ lepiej, ▼ słabiej niż poprzednio</small>}
        </section>
      )}
    </div>
  );
}
/** What a week brought. */
export function Reviewed({ review, current }: { review: Review; current: boolean }) {
  const wide = useWide();
  return (
          <details className="review" open={wide || undefined}>
            <summary>{current ? 'Podsumowanie' : 'Poprzedni tydzień'}: {review.planned ? `${review.trainings} z ${plural(review.planned, 'treningu', 'treningów', 'treningów')}` : plural(review.trainings, 'trening', 'treningi', 'treningów')}
              <small>{[review.records.length && plural(review.records.length, 'nowy maks', 'nowe maksy', 'nowych maksów'), `${review.up.length} w górę`, `${review.flat.length} bez zmian`, review.down.length && `${review.down.length} słabiej`].filter(Boolean).join(' · ')}</small></summary>
            <div className="lines">
              <div><span>Serie</span><b>{review.sets}{review.target ? ` z ${review.target}` : ''}</b></div>
              {review.sparrings > 0 && <div><span>Sparingi</span><b>{review.sparrings}</b></div>}
              {review.records.length > 0 && <div><span>Nowy maks<small>{review.records.join(', ')}</small></span></div>}
              {review.up.length > 0 && <div className="up"><span>Urosło<small>{review.up.map((m) => <span key={m.name}>{m.name}<em>{m.text}</em></span>)}{wide && review.up.length > 6 && <i>i jeszcze {review.up.length - 6}</i>}</small></span></div>}
              {review.down.length > 0 && <div className="down"><span>Słabiej<small>{review.down.map((m) => <span key={m.name}>{m.name}<em>{m.text}</em></span>)}</small></span></div>}
              {review.pain.length > 0 && <div className="down"><span>Ból<small>{review.pain.join(', ')}</small></span></div>}
            </div>
          </details>
  );
}
