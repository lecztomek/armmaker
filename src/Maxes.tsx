import { useState, type ReactNode } from 'react';
import type { Exercise, Hand, PerHand, Workout } from './types.ts';
import { planTests, testAdvice, type TestAdvice } from './advice.ts';
import { addDays, fmt, fmtDate, handsOf, maxHistory, maxWorkout, plural, today, type MaxEntry } from './logic.ts';
import { confirmed } from './insight.ts';
import { useInsight } from './Insight.tsx';
import { MaxesChart } from './MaxesChart.tsx';
import { LiftHead, LiftList } from './LiftList.tsx';
import { EstimateWhy, MaxChart } from './Goals.tsx';
import { at, type Forecast, type Phase, type Series } from './forecast.ts';
import { TestsCard } from './TestsCard.tsx';
import { Builders, maxOutlook } from './Builders.tsx';
import { remove, save, useStore } from './store.ts';
import { beginTest, ExercisePicker } from './Training.tsx';
import { Chips, Field, go, Fold, Header, NumInput, Part, Sheet, Sub, useWide } from './ui.tsx';

type MaxGroup = ReturnType<typeof maxHistory>[number];
interface About { ex?: Exercise; own?: Series; out?: ReturnType<typeof maxOutlook>; hands: Hand[]; grew: (h: Hand) => number; gap: ReactNode; test: ReactNode; built: ReactNode }
const keyOf = (g: MaxGroup) => g.exerciseId + g.location;
const hand = (h: string) => (h === 'B' ? '' : `${h} `);

/** All tested maxes, exercise by exercise, with older ones added or corrected by hand. */
export function Maxes() {
  const { s, now, series, all, plan } = useInsight();
  const [picking, setPicking] = useState(false), wide = useWide();
  const [form, setForm] = useState<{ ex: Exercise; entry?: MaxEntry } | null>(null);
  const list = maxHistory(s.workouts, s.exercises);
  const active = s.blocks.find((b) => b.status === 'active');
  /** A result typed in by hand is corrected here; a whole test session opens as a session. */
  const edit = (ex: Exercise | undefined, e: MaxEntry) =>
    (ex && e.workout.items.length === 1 && e.workout.items[0].sets.length === 1 ? setForm({ ex, entry: e }) : go(`trening/${e.workout.id}`));
  const Entry = ({ g, e }: { g: MaxGroup; e: MaxEntry }) => (
    <button type="button" className="maxentry" onClick={() => edit(s.exercises.find((x) => x.id === g.exerciseId), e)}>
      <span>{fmtDate(e.date)}</span><span>{handsOf(e.item.twoHanded).filter((h) => e.kg[h]).map((h) => <span key={h} className={e.kg[h] === g.best[h] ? 'rec' : ''}>{hand(h)}<b>{fmt(e.kg[h])}</b></span>)}</span><i aria-hidden="true">›</i>
    </button>
  );
  /** Everything told about one max, put together differently on a phone and on a computer. */
  const about = (g: MaxGroup) => {
    const ex = s.exercises.find((e) => e.id === g.exerciseId), own = series.find((x) => x.kind === 'max' && x.exerciseId === g.exerciseId && x.key.endsWith(`|${g.location}`));
    const out = own && maxOutlook(own, { series, all, plan, now, exercises: s.exercises, block: active });
    const hands = handsOf('B' in g.best).filter((h) => g.best[h]), both = g.entries[0].kg, gap = both.P && both.L ? both.P - both.L : 0;
    const c = own ? own.hands.flatMap((h) => { const x = confirmed(own, h, all); return x ? [{ h, ...x }] : []; }) : [];
    return {
      ex, own, out, hands,
      grew: (h: Hand) => { const v = g.entries.filter((e) => e.kg[h]); return v.length > 1 ? v[0].kg[h]! - v.at(-1)!.kg[h]! : 0; },
      gap: Math.abs(gap) >= 0.1 && <small className="muted">{gap > 0 ? 'Prawa' : 'Lewa'} mocniejsza o {fmt(Math.abs(gap))} kg ({Math.round((Math.abs(gap) / Math.max(both.P!, both.L!)) * 100)}%)</small>,
      test: c.length > 0 && <div className="lines"><div><span>Ostatni test {{ as: 'potwierdził treningi', more: 'wyszedł lepiej niż z treningów', less: 'wyszedł słabiej niż z treningów' }[c[0].verdict]}<small>{c.map((x) => `${hand(x.h)}z treningów ok. ${fmt(Math.round(x.expected * 10) / 10)}, wyszło ${fmt(x.got)} kg`).join(' · ')}</small></span></div></div>,
      built: out && active && <Builders by={out.by} f={out.f} now={now} />,
    };
  };
  const change = (d: number) => d !== 0 && <small>{d > 0 ? '+' : '−'}{fmt(Math.abs(d))} kg</small>;
  const [sel, setSel] = useState(''), shown = list.find((g) => keyOf(g) === sel);
  return (
    <main className="broad">
      <Header title="Postęp">{wide && <button type="button" className="ghost" onClick={() => beginTest([])}>Zacznij test</button>}<button type="button" className="primary" onClick={() => setPicking(true)}>+ Dopisz maks</button></Header>
      <Sub of="postep" at="postep/wyniki" part="maksy" /><Part of="sila" at="maksy" />
      {!list.length && <p className="empty">Dopisz swoje dotychczasowe maksy albo zrób test. Na nich opiera się wykres i prognoza celów.</p>}
      {!wide && <div className="maxpage"><div className="column">{list.length > 0 && <><div className="secthead"><h2 className="section">Rekordy</h2><button type="button" className="jump" onClick={() => go('historia/testy')}>Historia testów ›</button></div><section className="card"><div className="maxtable"><div className="maxhead"><span>Ćwiczenie</span><span>Prawa</span><span>Lewa</span></div>{list.map((g) => {
        const { ex, own, out, hands, grew, gap, test, built } = about(g);
        return (
          <details key={g.exerciseId + g.location} className="maxes">
            <summary><span><b>{g.name}</b>{g.location && list.some((o) => o !== g && o.name === g.name) && <small>{g.location}</small>}</span>{hands.map((h) => <span key={h} className={`max-${h}`}><b>{fmt(g.best[h])}<em> kg</em></b>{change(grew(h))}</span>)}</summary>
            <div className="column">
            {out && (() => {
              const est = out.e.map((e) => ({ h: e.hand, e }));
              return est.length > 0 && <div className="lines"><div><span>Dziś szacunkowo<small>{est[0].e.same ? 'z treningów tego ćwiczenia od ostatniego testu' : est[0].e.from.every((x) => x.part === 1) ? 'zakładam, że rośnie tak jak ćwiczenia planu, poprawi to test' : 'z ćwiczeń na te same mięśnie, ich przyrost liczę najwyżej za pół'}</small></span><b>{est.map(({ h, e }) => `${hand(h)}${fmt(Math.round(e.y * 10) / 10)}`).join(' · ')} kg</b></div></div>;
            })()}
            {own && ex && <MaxChart ex={ex} m={own} f={out?.f ?? []} plan={plan} now={now} height={250} full />}
            {out && out.f.length > 0 && <div className="facts"><h3>Prognoza</h3><Ahead f={out.f} now={now} /></div>}
            {gap}
            <div className="maxlist">{g.entries.slice(0, 2).map((e) => <Entry key={e.item.id} g={g} e={e} />)}
              {g.entries.length > 2 && <details><summary>Starsze ({g.entries.length - 2})</summary>{g.entries.slice(2).map((e) => <Entry key={e.item.id} g={g} e={e} />)}</details>}</div>
            {out && (built || test || out.e.length > 0) && <details className="whyall"><summary>Skąd ta prognoza</summary><div className="column">{built}{test}{out.e.length > 0 && <EstimateWhy e={out.e[0]} />}</div></details>}
            {ex && <button type="button" className="add" onClick={() => setForm({ ex })}>+ Dopisz wynik</button>}
            </div>
          </details>
        );
      })}</div><small className="muted">Mała liczba to zmiana od pierwszego testu. Dotknij ćwiczenia, żeby zobaczyć wyniki i prognozę.</small></section></>}
      {list.length > 0 && <h2 className="section">Wykresy</h2>}
      {list.length > 0 && <section className="card"><h2>Jak rosły</h2><MaxesChart list={series.filter((x) => x.kind === 'max')} height={280} brief /></section>}
      </div>
      <aside className="column"><div className="secthead"><h2 className="section">Co testować</h2><button type="button" className="ghost small" onClick={() => beginTest([])}>Zacznij test</button></div><TestPlan /></aside></div>}
      {wide && list.length > 0 && <div className="master">
        <LiftList label="Rekordy" head={list.some((g) => g.best.P) ? 'P / L, kg' : 'kg'} chosen={shown ? keyOf(shown) : ''} onPick={setSel} rows={list.map((g) => ({ key: keyOf(g), name: g.location && list.some((o) => o !== g && o.name === g.name) ? `${g.name}, ${g.location}` : g.name, value: handsOf('B' in g.best).map((h) => fmt(g.best[h]) || '–').join(' / '), direction: s.exercises.find((e) => e.id === g.exerciseId)?.direction ?? '' }))} />
        <div className="mdetail">
          {shown ? <MaxDetail key={keyOf(shown)} g={shown} a={about(shown)} plan={plan} now={now} entries={(n) => shown.entries.slice(...(n ? [0, 5] : [5])).map((e) => <Entry key={e.item.id} g={shown} e={e} />)} onAdd={(ex) => setForm({ ex })} />
            : <><section className="card liftcard"><LiftHead name="Wszystkie maksy" note="kliknij ćwiczenie na liście, żeby zobaczyć tylko jego wyniki i prognozę" /><MaxesChart list={series.filter((x) => x.kind === 'max')} height={300} brief /></section>
              <h2 className="section">Co i kiedy testować</h2><div className="halfs testplan"><TestPlan /></div></>}
        </div>
      </div>}
      {wide && !list.length && <TestPlan />}
      {picking && <ExercisePicker tests onClose={() => setPicking(false)} onPick={(ex) => { setPicking(false); setForm({ ex }); }} />}
      {form && <MaxForm {...form} onClose={() => setForm(null)} />}
    </main>
  );
}

/** The max in four, eight and twelve weeks. */
const Ahead = ({ f, now }: { f: Forecast[]; now: string }) => [4, 8, 12].map((n) => { const d = addDays(now, n * 7); return <div key={n}><span>Za {n} {n === 4 ? 'tygodnie' : 'tygodni'}<small>{fmtDate(d)}</small></span><b>{f.flatMap((x) => { const v = at(x, d); return v ? [`${hand(x.hand)}${fmt(Math.round(v.mid * 10) / 10)}`] : []; }).join(' · ')} kg</b></div>; });
/** Beside the list: the records of one exercise, where they go and what they are made of. */
function MaxDetail({ g, a: { ex, own, out, hands, grew, gap, test, built }, plan, now, entries, onAdd }: { g: MaxGroup; a: About; plan: Phase[]; now: string; entries: (first: boolean) => ReactNode; onAdd: (ex: Exercise) => void }) {
  const est = out?.e ?? [], f = out?.f ?? [], round = (n: number) => fmt(Math.round(n * 10) / 10);
  return (
    <section className="card liftcard maxdetail">
      <LiftHead name={g.name} note={[plural(g.entries.length, 'test', 'testy', 'testów'), `ostatni ${fmtDate(g.entries[0].date)}`, g.location].filter(Boolean).join(' · ')}>{ex && <button type="button" className="ghost" onClick={() => onAdd(ex)}>+ Dopisz wynik</button>}</LiftHead>
      <div className="maxhero">{hands.map((h) => { const d = grew(h), e = est.find((x) => x.hand === h); return (
        <div key={h}><small>{{ P: 'Prawa', L: 'Lewa', B: 'Oburącz' }[h]}, rekord</small><b>{fmt(g.best[h])}<em> kg</em></b><small>{[d !== 0 && `${d > 0 ? '+' : '−'}${fmt(Math.abs(d))} kg od startu`, e && `dziś ok. ${round(e.y)} kg`].filter(Boolean).join(' · ')}</small></div>); })}{gap}</div>
      {own && ex && <MaxChart ex={ex} m={own} f={f} plan={plan} now={now} height={270} />}
      {f.length > 0 && <div className="ahead3"><Ahead f={f} now={now} /></div>}
      <h3>Wyniki testów</h3><div className="maxlist">{entries(true)}{g.entries.length > 5 && <details><summary>Starsze ({g.entries.length - 5})</summary>{entries(false)}</details>}</div>
      {(built || test || est.length > 0) && <details className="whyall"><summary>Skąd ta prognoza</summary><div className="column">{built}{test}{est.length > 0 && <EstimateWhy e={est[0]} />}</div></details>}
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
  const block = s.blocks.find((b) => b.status === 'active'), all = testAdvice(s.workouts, block, s.exercises, now), unset = block && !planTests(block, s.exercises).length;
  // Stays after the first one is picked, so that the rest can be picked too.
  const [setting] = useState(!!unset), asking = block && (unset || setting);
  if (!all.length && !asking) return null;
  const current = all.filter((a) => a.level !== 'later'), later = all.filter((a) => a.level === 'later');
  const ready = current.filter((a) => a.from <= now);
  const goal = (a: TestAdvice) => a.last?.targets.map((t) => `${t.hand === 'B' ? '' : `${t.hand} `}${fmt(t.last)} → ${fmt(t.target)} kg`).join(' · ');
  // More than three maxes in one go spoils the later ones.
  const start = (ready.some((a) => a.level === 'due') ? ready.filter((a) => a.level === 'due') : ready).slice(0, 3);
  return (
    <>
      {asking && <TestsCard block={block} />}
      {current.length > 0 && <section className="card advice"><h2>Kiedy testować</h2>
        {current.map((a) => (
          <div key={a.exercise.id}><b>{a.exercise.name}</b><span>{a.from <= now ? 'dziś' : `od ${fmtDate(a.from)}`}{a.level === 'due' && ', zalecany'}</span>
            <small>{a.last && <>Cel: {goal(a)}. </>}{a.reason}</small></div>
        ))}
        {start.length > 0 && <button type="button" className="primary wide" onClick={() => beginTest(start.map((a) => a.exercise))}>Zacznij test ({start.length})</button>}
      </section>}
      {!current.length && !asking && !later.length && <p className="empty">Na razie nie ma czego testować. Trenuj dalej.</p>}
      {later.length > 0 && (
        <Fold title="Następne testy" note={plural(later.length, 'ćwiczenie', 'ćwiczenia', 'ćwiczeń')}><section className="card facts">
          <h2>Następne testy</h2>
          {later.map((a) => <div key={a.exercise.id}><span>{a.exercise.name}<small>{a.reason.toLowerCase()}</small></span><b>ok. {fmtDate(a.from)}</b></div>)}
        </section></Fold>
      )}
    </>
  );
}
