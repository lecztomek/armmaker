import type { ReactNode } from 'react';
import type { Workout, WorkoutItem } from './types.ts';
import { Did } from './Did.tsx';
import { ProgressChart } from './Chart.tsx';
import { allSeries } from './forecast.ts';
import { fmt, fmtDate, handsOf, trainMax, newestFirst, nextFor, progressionLabel, protocolLabel, variantKey } from './logic.ts';
import type { State } from './store.ts';

/** On a computer, left of the form: the whole session, a click opens an exercise. */
export function SessionPlan({ w, open, onOpen, children }: { children?: ReactNode; w: Workout; open: string | null; onOpen: (id: string) => void }) {
  const sets = w.items.flatMap((i) => (i.skipped ? [] : i.sets));
  return (
    <nav className="splan card" aria-label="Plan sesji">
      <h2>Sesja<small>{sets.filter((x) => x.done).length} z {sets.length} serii</small></h2>
      {w.items.map((i, n) => { const done = i.sets.filter((x) => x.done).length; return (
        <button type="button" key={i.id} aria-current={i.id === open ? 'step' : undefined} onClick={() => onOpen(i.id)}><i>{i.skipped ? '–' : done === i.sets.length ? '✓' : n + 1}</i><span>{i.key && '★ '}{i.name}<small>{protocolLabel(i.protocol)}{!i.skipped && ` · ${done}/${i.sets.length}`}</small></span></button>
      ); })}
      {children}
    </nav>
  );
}

/** Right of the form: what this exercise looked like until now. */
export function SessionSide({ s, w, item }: { s: State; w: Workout; item: WorkoutItem }) {
  const ex = s.exercises.find((e) => e.id === item.exerciseId), hands = handsOf(item.twoHanded), test = item.protocol.type === 'test';
  const here = (x: Workout) => !ex?.perLocation || x.location === w.location;
  const before = s.workouts.filter((x) => x.status === 'done' && x.id !== w.id && x.date <= w.date && here(x)).sort(newestFirst), same = (i: WorkoutItem) => variantKey(i) === variantKey(item) && !i.skipped && i.sets.some((y) => y.done);
  const past = before.flatMap((x) => x.items.filter(same).map((i) => ({ w: x, i }))).slice(0, 8);
  const line = allSeries(before.map((x) => ({ ...x, items: x.items.filter(same) })).filter((x) => x.items.length), s.exercises).find((x) => x.points.length > 1);
  const max = test ? null : trainMax(s.workouts, w, ex, s.exercises), on = nextFor(s.workouts, w, item, ex), rule = !test && progressionLabel(on.item, on.ex);
  const kg = (v: Partial<Record<string, number | null>>) => hands.filter((h) => v[h]).map((h) => `${h === 'B' ? '' : `${h} `}${fmt(v[h])}`).join(' · ');
  return (
    <aside className="sside card">
      <h2>{item.name}</h2>
      {(max || rule) && <div className="lines">{max && <div><span>Maks<small>{max.from === 'sets' ? 'wyliczony z serii' : [max.place, fmtDate(max.date)].filter(Boolean).join(', ')}</small></span><b>{max.from === 'sets' && 'ok. '}{kg(max.tested)} kg</b></div>}{max?.est && max.from !== 'sets' && <div><span>Dziś szacunkowo</span><b>{kg(max.kg)} kg</b></div>}{rule && <div><span>Progresja</span><b>{rule}</b></div>}</div>}
      {line && <ProgressChart compact height={190} series={line} plan={[]} goals={{}} now={line.points.at(-1)!.date} forecasts={[]} />}
      <h3>{test ? 'Poprzednie testy' : `Poprzednio, ${protocolLabel(item.protocol)}`}</h3>
      {past.length ? <table className="data"><thead><tr><th>Data</th>{hands.map((h) => <th key={h}>{{ P: 'Prawa', L: 'Lewa', B: 'Wynik' }[h]}</th>)}</tr></thead>
        <tbody>{past.map((x) => <tr key={x.i.id}><td>{fmtDate(x.w.date)}</td>{hands.map((h) => <td key={h}><Did i={x.i} h={h} /></td>)}</tr>)}</tbody></table> : <p className="muted">Pierwszy raz w tym układzie serii.</p>}
      {ex?.description && <p className="muted">{ex.description}</p>}
    </aside>
  );
}
