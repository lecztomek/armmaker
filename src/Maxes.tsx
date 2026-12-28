import { useState } from 'react';
import type { Exercise, PerHand, Workout } from './types.ts';
import { Thumb } from './Dir.tsx';
import { noTest, testAdvice, type TestAdvice } from './advice.ts';
import { fmt, fmtDate, handsOf, isWeighted, maxHistory, maxWorkout, today, type MaxEntry } from './logic.ts';
import { MaxChart, useGoals } from './Goals.tsx';
import { estimateMax } from './insight.ts';
import { useInsight } from './Insight.tsx';
import { remove, save, useStore } from './store.ts';
import { beginTest, ExercisePicker } from './Training.tsx';
import { Chips, Field, go, Header, NumInput, Sheet } from './ui.tsx';

const hand = (h: string) => (h === 'B' ? '' : `${h} `);

/** All tested maxes, exercise by exercise, with older ones added or corrected by hand. */
export function Maxes() {
  const { s, now, plan, series, all, look } = useGoals();
  const [picking, setPicking] = useState(false);
  const [form, setForm] = useState<{ ex: Exercise; entry?: MaxEntry } | null>(null);
  const list = maxHistory(s.workouts, s.exercises);
  const active = s.blocks.find((b) => b.status === 'active');
  /** Exercises of the same direction in the running plan: they raise this max although it is tested on another lift. */
  const builds = (ex?: Exercise) => (ex && active ? s.exercises.filter((e) => e.id !== ex.id && e.direction === ex.direction && active.days.some((d) => !d.rest && d.items.some((i) => i.exerciseId === e.id))).map((e) => e.name).join(', ') : '');
  /** A result typed in by hand is corrected here; a whole test session opens as a session. */
  const edit = (ex: Exercise | undefined, e: MaxEntry) =>
    (ex && e.workout.items.length === 1 && e.workout.items[0].sets.length === 1 ? setForm({ ex, entry: e }) : go(`trening/${e.workout.id}`));
  return (
    <main className="broad">
      <Header title="Maksy"><button type="button" className="ghost" onClick={() => beginTest([])}>Zacznij test</button><button type="button" className="primary" onClick={() => setPicking(true)}>+ Dopisz maks</button></Header>
      {!list.length && <p className="empty">Dopisz swoje dotychczasowe maksy albo zrób test. Na nich opierają się wykresy, prognoza i słabe ogniwa.</p>}
      <div className="maxpage"><div className="maxgrid">{list.map((g) => {
        const ex = s.exercises.find((e) => e.id === g.exerciseId), own = series.find((x) => x.kind === 'max' && x.exerciseId === g.exerciseId && x.key.endsWith(`|${g.location}`));
        const hands = handsOf('B' in g.best).filter((h) => g.best[h]), both = g.entries[0].kg, gap = both.P && both.L ? both.P - both.L : 0;
        const Entry = ({ e }: { e: MaxEntry }) => (
          <button type="button" className="maxentry" onClick={() => edit(ex, e)}>
            <span>{fmtDate(e.date)}</span><span>{handsOf(e.item.twoHanded).filter((h) => e.kg[h]).map((h) => <span key={h} className={e.kg[h] === g.best[h] ? 'rec' : ''}>{hand(h)}<b>{fmt(e.kg[h])}</b></span>)}</span><i aria-hidden="true">›</i>
          </button>
        );
        return (
          <section key={g.exerciseId + g.location} className="card maxes">
            <span className="blockline"><b className="named"><Thumb ex={ex} />{g.name}</b>{g.location && <span>{g.location}</span>}</span>
            <div className="records">{hands.map((h) => {
              const v = g.entries.filter((e) => e.kg[h]), d = v.length > 1 ? v[0].kg[h]! - v.at(-1)!.kg[h]! : 0;
              return <div key={h}><small>{h === 'B' ? 'Rekord' : h === 'P' ? 'Prawa' : 'Lewa'}</small><b>{fmt(g.best[h])}<em> kg</em></b>{d !== 0 && <small className={d > 0 ? 'up' : 'down'}>{d > 0 ? '▲' : '▼'} {fmt(Math.abs(d))} kg od początku</small>}</div>;
            })}</div>
            {own && (() => {
              const est = own.hands.flatMap((h) => { const e = estimateMax(own, h, all, now); return e ? [{ h, e }] : []; });
              return est.length > 0 && <div className="lines"><div><span>Dziś szacunkowo<small>{est[0].e.same ? 'z treningów tego ćwiczenia od ostatniego testu' : 'z innych ćwiczeń tego kierunku, ich przyrost liczę za pół'}</small></span><b>{est.map(({ h, e }) => `${hand(h)}${fmt(Math.round(e.y * 10) / 10)}`).join(' · ')} kg</b></div></div>;
            })()}
            {ex && own && own.points.length > 1 ? <MaxChart ex={ex} m={own} f={look(ex, own).f} plan={plan} now={now} /> : <p className="muted">Po drugim teście zobaczysz tu wykres i prognozę.</p>}
            {Math.abs(gap) >= 0.1 && <small className="muted">{gap > 0 ? 'Prawa' : 'Lewa'} mocniejsza o {fmt(Math.abs(gap))} kg ({Math.round((Math.abs(gap) / Math.max(both.P!, both.L!)) * 100)}%)</small>}
            {builds(ex) && <small className="muted">Budują go w planie: {builds(ex)}</small>}
            <div className="maxlist">{g.entries.slice(0, 2).map((e) => <Entry key={e.item.id} e={e} />)}
              {g.entries.length > 2 && <details><summary>Starsze ({g.entries.length - 2})</summary>{g.entries.slice(2).map((e) => <Entry key={e.item.id} e={e} />)}</details>}</div>
            {ex && <button type="button" className="add" onClick={() => setForm({ ex })}>+ Dopisz wynik</button>}
          </section>
        );
      })}</div>
      <aside className="column"><Pace /><TestPlan /></aside></div>
      {picking && <ExercisePicker tests onClose={() => setPicking(false)} onPick={(ex) => { setPicking(false); setForm({ ex }); }} />}
      {form && <MaxForm {...form} onClose={() => setForm(null)} />}
    </main>
  );
}

/** Which max grows fastest. In percent, because kilograms of different exercises can't be compared. */
function Pace() {
  const { series } = useInsight();
  const rows = series.filter((x) => x.kind === 'max' && x.points.length > 1).map((x) => {
    const v = x.hands.flatMap((h) => { const p = x.points.filter((q) => q.kg[h]); return p.length > 1 ? [(p.at(-1)!.kg[h]! / p[0].kg[h]! - 1) * 100] : []; });
    return { x, pct: v.reduce((a, b) => a + b, 0) / Math.max(1, v.length) };
  }).sort((a, b) => b.pct - a.pct);
  if (rows.length < 2) return null;
  const top = Math.max(1, ...rows.map((r) => Math.abs(r.pct)));
  return (
    <section className="card"><h2>Co rośnie najszybciej</h2>
      <div className="paces">{rows.map(({ x, pct }) => <div key={x.key}><span>{x.name}</span><b className={pct < 0 ? 'down' : ''}>{pct > 0 ? '+' : pct < 0 ? '−' : ''}{fmt(Math.round(Math.abs(pct) * 10) / 10)}%</b><span className="track"><i style={{ width: `${(Math.abs(pct) / top) * 100}%` }} /></span></div>)}</div>
      <small className="muted">Zmiana od pierwszego do ostatniego testu.</small>
    </section>
  );
}

function MaxForm({ ex, entry, onClose }: { ex: Exercise; entry?: MaxEntry; onClose: () => void }) {
  const s = useStore(), hands = handsOf(entry?.item.twoHanded ?? ex.twoHanded);
  const [date, setDate] = useState(entry?.date ?? today());
  const [place, setPlace] = useState(entry?.workout.location ?? s.settings.lastLocation);
  const [kg, setKg] = useState<PerHand>(entry?.kg ?? {});
  const commit = () => {
    const active = s.blocks.find((b) => b.status === 'active' && b.startedAt && b.startedAt <= date);
    const w: Workout = maxWorkout(ex, date, place, kg, active);
    save('workouts', entry ? { ...entry.workout, date, location: place, items: [{ ...entry.workout.items[0], sets: w.items[0].sets }] } : w);
    onClose();
  };
  return (
    <Sheet title={ex.name} onClose={onClose}>
      <div className="grid2">{hands.map((h) => <Field key={h} label={`${{ P: 'Prawa', L: 'Lewa', B: 'Oburącz' }[h]} (kg)`}><NumInput label={`Maks ${h}`} value={kg[h]} placeholder="–" onChange={(n) => setKg({ ...kg, [h]: n })} /></Field>)}</div>
      <Field label="Data"><input type="date" value={date} max={today()} onChange={(e) => e.target.value && setDate(e.target.value)} /></Field>
      <div className="field"><span>Miejsce{ex.perLocation && ' (inny wyciąg = osobny rekord)'}</span>
        <Chips label="Miejsce" options={[...new Set([...s.settings.locations, place])].filter(Boolean).map((l) => [l, l] as const)} value={place} onChange={setPlace} /></div>
      <button type="button" className="primary wide" disabled={!hands.some((h) => kg[h])} onClick={commit}>Zapisz</button>
      {entry && <button type="button" className="danger wide" onClick={() => { if (confirm('Usunąć ten wynik?')) { remove('workouts', entry.workout.id); onClose(); } }}>Usuń wynik</button>}
    </Sheet>
  );
}

/** When to test which max, and what to aim for. */
function TestPlan() {
  const s = useStore();
  const now = today();
  const all = testAdvice(s.workouts, s.blocks.find((b) => b.status === 'active'), s.exercises, now);
  const [pick, setPick] = useState<string | null>(null), missing = noTest(s.workouts, s.blocks.find((b) => b.status === 'active'), s.exercises);
  if (!all.length && !missing.length) return null;
  const current = all.filter((a) => a.level !== 'later'), later = all.filter((a) => a.level === 'later');
  const ready = current.filter((a) => a.from <= now);
  const goal = (a: TestAdvice) => a.last?.targets.map((t) => `${t.hand === 'B' ? '' : `${t.hand} `}${fmt(t.last)} → ${fmt(t.target)} kg`).join(' · ');
  // More than three maxes in one go spoils the later ones.
  const start = (ready.some((a) => a.level === 'due') ? ready.filter((a) => a.level === 'due') : ready).slice(0, 3);
  return (
    <>
      {(current.length > 0 || missing.length > 0) && <h2 className="section">Kiedy testować maks</h2>}
      {missing.length > 0 && (
        <section className="card">
          <b>Na czym testujesz maks?</b>
          <p className="muted">Plan rozwija te kierunki, a żadne ćwiczenie nie jest oznaczone do testu. Może być inne niż w treningu.</p>
          <div className="chips">{missing.map((d) => <button type="button" key={d} onClick={() => setPick(d)}>{d}</button>)}</div>
        </section>
      )}
      {pick && (
        <Sheet title={`Test maksa: ${pick}`} onClose={() => setPick(null)}>
          {s.exercises.filter((e) => !e.archived && e.direction === pick && isWeighted(e)).map((e) => <button type="button" key={e.id} className="row" onClick={() => { save('exercises', { ...e, testable: true }); setPick(null); }}><span><b>{e.name}</b></span></button>)}
          <button type="button" className="ghost wide" onClick={() => { setPick(null); go('cwiczenia'); }}>Innego ćwiczenia: dodaj w Bazie</button>
        </Sheet>
      )}
      {current.map((a) => (
        <section key={a.exercise.id} className={`card advice ${a.level}`}>
          <span className="blockline"><b>{a.exercise.name}</b><span>{a.level === 'due' ? 'zalecany' : 'opcjonalny'}</span></span>
          <p>{a.reason}</p>
          {a.last && <p>Cel: <b>{goal(a)}</b></p>}
          <p className="muted">{a.from <= now ? 'Możesz testować dziś, jesteś wypoczęty w tym kierunku' : `Najlepiej od ${fmtDate(a.from)}, po odpoczynku od tego kierunku`}</p>
        </section>
      ))}
      {start.length > 0 && <button type="button" className="primary wide" onClick={() => beginTest(start.map((a) => a.exercise))}>Zacznij test ({start.length})</button>}
      {!current.length && !missing.length && !later.length && <p className="empty">Na razie nie ma czego testować. Trenuj dalej.</p>}
      {later.length > 0 && (
        <section className="card facts">
          <h2>Następne testy</h2>
          {later.map((a) => <div key={a.exercise.id}><span>{a.exercise.name}<small>{a.reason.toLowerCase()}</small></span><b>ok. {fmtDate(a.from)}</b></div>)}
        </section>
      )}
    </>
  );
}
