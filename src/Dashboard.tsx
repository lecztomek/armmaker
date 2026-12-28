import { useState } from 'react';
import { dirClass, DirIcon } from './Dir.tsx';
import { STYLE_NAME, total, type Style } from './analysis.ts';
import { testAdvice } from './advice.ts';
import { useGoals } from './Goals.tsx';
import { useInsight } from './Insight.tsx';
import { weekly } from './insight.ts';
import { addDays, fmt, fmtDate, newestFirst, plural, runText, summary } from './logic.ts';
import { StatusLine } from './StatusCard.tsx';
import { ItemList, nextUp, PastSheet } from './Training.tsx';
import { go, Header } from './ui.tsx';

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
  const dirOf = (id?: string) => (id ? dirClass(s.exercises.find((e) => e.id === id)?.direction) : '');
  return (
    <main className="dash broad">
      <Header title="Pulpit"><button type="button" className="tag" onClick={() => go('ustawienia')}>Ustawienia</button></Header>
      {s.workouts.filter((w) => w.status === 'active').sort(newestFirst).map((w) => (
        <button type="button" key={w.id} className="card resume" onClick={() => go(`trening/${w.id}`)}>
          <span><b>{w.title}</b><small>{w.past ? 'dopisywany' : 'w toku'} · {fmtDate(w.date)} · {w.location}</small></span><b>Wróć ›</b>
        </button>
      ))}
      <div className="dashcol">
      <section className="card hero">
        <small>{LONG[weekday]}, {fmtDate(now)}</small>
        {day ? (
          <><h2>{trainIdx + 1}. {day.name || 'Trening'}</h2>{note && <p className="muted">{note}</p>}
            <ItemList block={block} items={day.items} exercises={s.exercises} />
            <button type="button" className="primary wide big" onClick={() => go(`start/${trainIdx}`)}>Zacznij trening</button></>
        ) : (
          <><h2>Zacznij od planu</h2><button type="button" className="notice" onClick={() => go('plan')}><b>{s.blocks.length ? 'Wybierz aktywny plan ›' : 'Ułóż pierwszy plan ›'}</b><small>Bez niego możesz zrobić wolny trening albo test maksów.</small></button></>
        )}
        <div className="actions two"><button type="button" className="ghost" onClick={() => go('start')}>Coś innego</button><button type="button" className="ghost" onClick={() => setPast(true)}>Dopisz wstecz</button></div>
      </section>
      {due.length > 0 && <button type="button" className="notice duetest" onClick={() => go('maksy')}><b>Pora na test maksów ›</b><small>{due.map((a) => a.exercise.name).join(', ')}</small></button>}

      {maxes.length > 0 && (
        <section className="maxes3">
          <button type="button" className="bandhead" onClick={() => go('maksy')}><b>Ostatnie maksy</b><span>›</span></button>
          <div>{maxes.map((m) => (
            <button type="button" key={m.key} className={`maxtile ${dirClass(m.direction)}`} onClick={() => go('maksy')}>
              <DirIcon small d={m.direction} />
              {m.hands.map((h) => {
                const p = m.points.filter((q) => q.kg[h] != null), v = p.at(-1)?.kg[h], d = p.length > 1 ? v! - p.at(-2)!.kg[h]! : 0;
                return v == null ? null : <span key={h} className="maxnum"><small>{h === 'B' ? '' : h}</small><b>{fmt(v)}</b>{d !== 0 && <em>{d > 0 ? '▲' : '▼'} {fmt(Math.abs(d))}</em>}</span>;
              })}
              <small>{m.name}</small>
            </button>
          ))}</div>
        </section>
      )}
      {last && (
        <button type="button" className="lastline" onClick={() => go(`trening/${last.id}`)}>
          <span className="bandhead"><b>Ostatnio: {last.title}</b><span>{fmtDate(last.date)} ›</span></span>
          {last.items.filter((i) => !i.skipped).slice(0, 3).map((i) => <small key={i.id} className="named"><DirIcon small d={s.exercises.find((e) => e.id === i.exerciseId)?.direction} /><span><b>{i.name}</b> {summary(i)}</span></small>)}
        </button>
      )}
      </div>
      <div className="dashcol">
      <button type="button" className="weekband" onClick={() => go('postep/serie')}>
        <span className="bandhead"><b>Ten tydzień</b><span>›</span></span>
        <span className="week">{DAYS.map((name, i) => {
          const d = addDays(monday, i), list = done.filter((w) => w.date === d), kinds = [...new Set(list.map((w) => KIND[w.kind]))], sparring = kinds.includes('sparing');
          const main = list.flatMap((w) => w.items).find((x) => !x.skipped);
          return <span key={name} className={`${kinds.length ? 'on' : ''} ${d === now ? 'now' : ''} ${dirOf(main?.exerciseId)}`} aria-label={`${name}: ${kinds.join(' i ') || 'nic'}`}><small>{name}</small><i>{!kinds.length ? '' : sparring ? (kinds.length > 1 ? 'S+' : 'S') : kinds.includes('trening') ? '✓' : 'M'}</i></span>;
        })}</span>
        <span className="bignums">
          <span><b>{trained}</b><small>{plural(trained, 'trening', 'treningi', 'treningów').replace(/^\d+ /, '')}</small></span>
          <span><b>{sets}{week?.target ? <em>/{Math.round(week.target)}</em> : ''}</b><small>serii</small></span>
          <span className="stack">{sets > 0 ? (['strength', 'mass', 'endurance'] as Style[]).filter((k) => week!.split[k]).map((k) => <small key={k}><i className={k} />{STYLE_NAME[k]} {week!.split[k]}</small>) : <small>jeszcze bez serii</small>}{done.some((w) => w.kind === 'sparring' && w.date >= monday) && <small>S = sparing</small>}</span>
        </span>
      </button>

      {block && (
        <section className="planband">
          <button type="button" onClick={() => go(`raport/${block.id}`)}><small>Plan</small><b>{block.name} ›</b><small>{runText(s.workouts, block, now)}</small></button>
          <StatusLine />
        </section>
      )}

      <button type="button" className="aims" onClick={() => go('cele')}>
        <span className="bandhead"><b>Cele</b><span>{goals.length > 2 ? `wszystkie ${goals.length} ` : goals.length ? '' : 'ustaw '}›</span></span>
        {goals.length > 0 ? <span className="rings">{goals.slice(0, 2).map((g) => (
          <span key={g.exercise.id} className={`ringbox ${dirClass(g.exercise.direction)}`}>
            <svg viewBox="0 0 80 80" aria-hidden="true"><circle cx="40" cy="40" r="33" /><circle cx="40" cy="40" r="33" pathLength="100" strokeDasharray={`${Math.max(2, g.part * 100)} 100`} className="part" /><text x="40" y="46">{Math.round(g.part * 100)}%</text></svg>
            <b>{g.exercise.name}</b>
            <small>{g.hands.map((h) => `${tag(h.hand)}${fmt(h.last)}/${fmt(h.goal)}`).join(' · ')} kg</small>
            {(g.state === 'onTrack' || g.state === 'late') && <small className={g.state === 'late' ? 'late' : 'onway'}>{g.state === 'late' ? '! za wolno' : '✓ na dobrej drodze'}</small>}
          </span>
        ))}</span> : <span className="muted">Jaki maks i do kiedy? Zobaczysz, czy zdążysz.</span>}
      </button>

      </div>
      {past && <PastSheet onClose={() => setPast(false)} />}
    </main>
  );
}
