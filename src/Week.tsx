import { total } from './analysis.ts';
import { useInsight } from './Insight.tsx';
import { weekly } from './insight.ts';
import { addDays, fmtDate, newestFirst, plural } from './logic.ts';
import { lastTraining, weekReview } from './review.ts';
import { SetBar, SetLegend } from './SetBar.tsx';
import { Head, useWide } from './ui.tsx';

const DAYS = ['Pn', 'Wt', 'Śr', 'Cz', 'Pt', 'So', 'Nd'];
const KIND = { training: 'trening', free: 'trening', test: 'test maksów', sparring: 'sparing' } as const;
const TREND = { up: '▲', flat: '=', down: '▼' };
/** The week day by day with a summary, and the last training set by set. */
export function WeekCards() {
  const { s, now, plan } = useInsight(), wide = useWide();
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
    </div>
  );
}
