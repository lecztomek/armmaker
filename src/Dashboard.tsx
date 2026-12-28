import { useState } from 'react';
import { STYLE_NAME, total, type Style } from './analysis.ts';
import { testAdvice } from './advice.ts';
import { useGoals } from './Goals.tsx';
import { useInsight } from './Insight.tsx';
import { weekly } from './insight.ts';
import { addDays, blockWorkouts, fmt, fmtDate, newestFirst, plural, summary } from './logic.ts';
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
  const count = block ? blockWorkouts(s.workouts, block).length : 0, full = !!block && count >= block.length;
  const weekday = new Date(`${now}T12:00:00Z`).getUTCDay(), monday = addDays(now, -((weekday + 6) % 7));
  const week = weekly(s.workouts, s.blocks, s.exercises, plan, now).at(-1), sets = week && week.from === monday ? total(week.split) : 0;
  const trained = done.filter((w) => w.date >= monday && w.date <= now && (w.kind === 'training' || w.kind === 'free')).length;
  const current = plan.find((p) => p.id === block?.id), focus = (d: string) => Number(current?.focus(d) === 'progress');
  const maxes = series.filter((x) => x.kind === 'max').sort((a, b) => focus(b.direction) - focus(a.direction) || b.points.at(-1)!.date.localeCompare(a.points.at(-1)!.date)).slice(0, 3);
  return (
    <main className="dash">
      <Header title="Pulpit"><button type="button" className="tag" onClick={() => go('ustawienia')}>Ustawienia</button></Header>
      {s.workouts.filter((w) => w.status === 'active').sort(newestFirst).map((w) => (
        <button type="button" key={w.id} className="card resume" onClick={() => go(`trening/${w.id}`)}>
          <span><b>{w.title}</b><small>{w.past ? 'dopisywany' : 'w toku'} · {fmtDate(w.date)} · {w.location}</small></span><b>Wróć ›</b>
        </button>
      ))}
      <section className="card hero">
        <small>{LONG[weekday]}, {fmtDate(now)}</small>
        {full ? (
          <><h2>Plan ukończony</h2><p className="muted">Zrób test maksów, a potem wybierz następny plan.</p>
            <button type="button" className="primary wide big" onClick={() => go('start/test')}>Zacznij test maksów</button><button type="button" className="ghost wide" onClick={() => go('plan')}>Wybierz następny plan</button></>
        ) : day ? (
          <><h2>{trainIdx + 1}. {day.name || 'Trening'}</h2>{note && <p className="muted">{note}</p>}
            <ItemList items={day.items} exercises={s.exercises} />
            <button type="button" className="primary wide big" onClick={() => go(`start/${trainIdx}`)}>Zacznij trening</button></>
        ) : (
          <><h2>Zacznij od planu</h2><button type="button" className="notice" onClick={() => go('plan')}><b>{s.blocks.length ? 'Wybierz aktywny plan ›' : 'Ułóż pierwszy plan ›'}</b><small>Bez niego możesz zrobić wolny trening albo test maksów.</small></button></>
        )}
        <div className="actions two"><button type="button" className="ghost" onClick={() => go('start')}>Coś innego</button><button type="button" className="ghost" onClick={() => setPast(true)}>Dopisz wstecz</button></div>
      </section>
      {due.length > 0 && !full && <button type="button" className="notice" onClick={() => go('maksy')}><b>Pora na test maksów ›</b><small>{due.map((a) => a.exercise.name).join(', ')}</small></button>}

      <button type="button" className="card glance" onClick={() => go('postep/serie')}>
        <span className="blockline"><b>Ten tydzień</b><span>{plural(trained, 'trening', 'treningi', 'treningów')} ›</span></span>
        <span className="week">{DAYS.map((name, i) => {
          const d = addDays(monday, i), kinds = [...new Set(done.filter((w) => w.date === d).map((w) => KIND[w.kind]))], sparring = kinds.includes('sparing');
          return <span key={name} className={`${kinds.length ? 'on' : ''} ${d === now ? 'now' : ''}`} aria-label={`${name}: ${kinds.join(' i ') || 'nic'}`}><small>{name}</small><i>{!kinds.length ? '' : sparring ? (kinds.length > 1 ? 'S+' : 'S') : kinds.includes('trening') ? '✓' : 'M'}</i></span>;
        })}</span>
        <span className="muted">{sets > 0 ? `${plural(sets, 'seria', 'serie', 'serii')}${week?.target ? ` z ${Math.round(week.target)} w planie` : ''}: ${(['strength', 'mass', 'endurance'] as Style[]).filter((k) => week!.split[k]).map((k) => `${STYLE_NAME[k]} ${week!.split[k]}`).join(', ')}` : `Jeszcze bez serii w tym tygodniu${week?.target ? `, plan zakłada ${Math.round(week.target)}` : ''}`}{done.some((w) => w.kind === 'sparring' && w.date >= monday) && ' · S = sparing'}</span>
      </button>

      {block && (
        <section className="card">
          <button type="button" className="blockline" onClick={() => go(`raport/${block.id}`)}><b>{block.name}</b><span>{count} / {block.length} ›</span></button>
          <progress max={block.length} value={Math.min(count, block.length)} aria-label="Postęp planu" />
          <StatusLine />
        </section>
      )}

      <button type="button" className="card glance" onClick={() => go('postep/cele')}>
        <span className="blockline"><b>Cele</b><span>{goals.length ? `${goals.length > 2 ? `wszystkie ${goals.length} ` : ''}›` : 'ustaw ›'}</span></span>
        {goals.slice(0, 2).map((g) => (
          <span key={g.exercise.id} className="aimrow"><span>{g.exercise.name}</span><b>{Math.round(g.part * 100)}%</b>
            <span className="track"><i style={{ width: `${Math.max(2, g.part * 100)}%` }} /></span>
            <small>{g.hands.map((h) => `${tag(h.hand)}${fmt(h.last)}/${fmt(h.goal)}`).join(' · ')} kg{g.state === 'onTrack' ? ' · na dobrej drodze' : g.state === 'late' ? ' · za wolno na termin' : ''}</small></span>
        ))}
        {!goals.length && <span className="muted">Jaki maks i do kiedy? Zobaczysz, czy zdążysz.</span>}
      </button>

      {maxes.length > 0 && (
        <button type="button" className="card glance" onClick={() => go('maksy')}>
          <span className="blockline"><b>Ostatnie maksy</b><span>›</span></span>
          {maxes.map((m) => <span key={m.key} className="maxrow"><span>{m.name}</span><b>{m.hands.map((h) => {
            const p = m.points.filter((q) => q.kg[h] != null), v = p.at(-1)?.kg[h], d = p.length > 1 ? v! - p.at(-2)!.kg[h]! : 0;
            return v == null ? null : <span key={h}>{tag(h)}{fmt(v)}{d !== 0 && <em className={d > 0 ? 'up' : 'down'}>{d > 0 ? '+' : '−'}{fmt(Math.abs(d))}</em>}</span>;
          })}</b></span>)}
        </button>
      )}
      {last && (
        <button type="button" className="card glance" onClick={() => go(`trening/${last.id}`)}>
          <span className="blockline"><b>Ostatnio: {last.title}</b><span>{fmtDate(last.date)} ›</span></span>
          {last.items.filter((i) => !i.skipped).slice(0, 3).map((i) => <small key={i.id}><b>{i.name}</b> {summary(i)}</small>)}
        </button>
      )}
      {past && <PastSheet onClose={() => setPast(false)} />}
    </main>
  );
}
