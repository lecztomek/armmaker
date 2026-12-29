import { useState } from 'react';
import type { Exercise, PerHand, Workout } from './types.ts';
import { planTests, testAdvice, type TestAdvice } from './advice.ts';
import { fmt, fmtDate, handsOf, maxHistory, maxWorkout, plural, today, type MaxEntry } from './logic.ts';
import { confirmed } from './insight.ts';
import { useInsight } from './Insight.tsx';
import { Trends } from './Trends.tsx';
import { MaxesChart } from './MaxesChart.tsx';
import { EstimateWhy } from './Goals.tsx';
import { TestsCard } from './TestsCard.tsx';
import { Builders, maxOutlook } from './Builders.tsx';
import { remove, save, useStore } from './store.ts';
import { beginTest, ExercisePicker } from './Training.tsx';
import { Chips, Field, go, Fold, Header, NumInput, Part, Sheet, Sub, useWide } from './ui.tsx';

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
  return (
    <main className="broad">
      <Header title="Postęp">{wide && <button type="button" className="ghost" onClick={() => beginTest([])}>Zacznij test</button>}<button type="button" className="primary" onClick={() => setPicking(true)}>+ Dopisz maks</button></Header>
      <Sub of="postep" at="postep/wyniki" part="maksy" /><Part of="sila" at="maksy" />
      {!list.length && <p className="empty">Dopisz swoje dotychczasowe maksy albo zrób test. Na nich opiera się wykres i prognoza celów.</p>}
      <div className="maxpage"><div className="column">{list.length > 0 && <><div className="secthead"><h2 className="section">Rekordy</h2><button type="button" className="jump" onClick={() => go('historia/testy')}>Historia testów ›</button></div><section className="card"><div className="maxtable"><div className="maxhead"><span>Ćwiczenie</span><span>Prawa</span><span>Lewa</span></div>{list.map((g) => {
        const ex = s.exercises.find((e) => e.id === g.exerciseId), own = series.find((x) => x.kind === 'max' && x.exerciseId === g.exerciseId && x.key.endsWith(`|${g.location}`));
        const out = own && maxOutlook(own, { series, all, plan, now, exercises: s.exercises, block: active });
        const hands = handsOf('B' in g.best).filter((h) => g.best[h]), both = g.entries[0].kg, gap = both.P && both.L ? both.P - both.L : 0;
        const Entry = ({ e }: { e: MaxEntry }) => (
          <button type="button" className="maxentry" onClick={() => edit(ex, e)}>
            <span>{fmtDate(e.date)}</span><span>{handsOf(e.item.twoHanded).filter((h) => e.kg[h]).map((h) => <span key={h} className={e.kg[h] === g.best[h] ? 'rec' : ''}>{hand(h)}<b>{fmt(e.kg[h])}</b></span>)}</span><i aria-hidden="true">›</i>
          </button>
        );
        return (
          <details key={g.exerciseId + g.location} className="maxes">
            <summary><span><b>{g.name}</b>{g.location && list.some((o) => o !== g && o.name === g.name) && <small>{g.location}</small>}</span>{hands.map((h) => {
              const v = g.entries.filter((e) => e.kg[h]), d = v.length > 1 ? v[0].kg[h]! - v.at(-1)!.kg[h]! : 0;
              return <span key={h} className={`max-${h}`}><b>{fmt(g.best[h])}<em> kg</em></b>{d !== 0 && <small>{d > 0 ? '+' : '−'}{fmt(Math.abs(d))} kg</small>}</span>;
            })}</summary>
            <div className="column">
            {out && (() => {
              const est = out.e.map((e) => ({ h: e.hand, e }));
              return est.length > 0 && <div className="lines"><div><span>Dziś szacunkowo<small>{est[0].e.same ? 'z treningów tego ćwiczenia od ostatniego testu' : 'z ćwiczeń na te same mięśnie, ich przyrost liczę najwyżej za pół'}</small></span><b>{est.map(({ h, e }) => `${hand(h)}${fmt(Math.round(e.y * 10) / 10)}`).join(' · ')} kg</b></div><EstimateWhy e={{ ...est[0].e, hand: est[0].h }} /></div>;
            })()}
            {Math.abs(gap) >= 0.1 && <small className="muted">{gap > 0 ? 'Prawa' : 'Lewa'} mocniejsza o {fmt(Math.abs(gap))} kg ({Math.round((Math.abs(gap) / Math.max(both.P!, both.L!)) * 100)}%)</small>}
            {own && (() => {
              const c = own.hands.flatMap((h) => { const x = confirmed(own, h, all); return x ? [{ h, ...x }] : []; });
              return c.length > 0 && <div className="lines"><div><span>Ostatni test {{ as: 'potwierdził treningi', more: 'wyszedł lepiej niż z treningów', less: 'wyszedł słabiej niż z treningów' }[c[0].verdict]}<small>{c.map((x) => `${hand(x.h)}z treningów ok. ${fmt(Math.round(x.expected * 10) / 10)}, wyszło ${fmt(x.got)} kg`).join(' · ')}</small></span></div></div>;
            })()}
            {out && active && <Builders by={out.by} f={out.f} now={now} />}
            <div className="maxlist">{g.entries.slice(0, 2).map((e) => <Entry key={e.item.id} e={e} />)}
              {g.entries.length > 2 && <details><summary>Starsze ({g.entries.length - 2})</summary>{g.entries.slice(2).map((e) => <Entry key={e.item.id} e={e} />)}</details>}</div>
            {ex && <button type="button" className="add" onClick={() => setForm({ ex })}>+ Dopisz wynik</button>}
            </div>
          </details>
        );
      })}</div><small className="muted">Mała liczba to zmiana od pierwszego testu. Dotknij ćwiczenia, żeby zobaczyć wyniki i prognozę.</small></section></>}
      {list.length > 0 && <h2 className="section">Wykresy</h2>}
      {list.length > 0 && <section className="card"><h2>Jak rosły</h2><MaxesChart list={series.filter((x) => x.kind === 'max')} height={280} brief /></section>}
      {list.length > 0 && <Fold title="Prognoza maksa"><Trends kind="max" /></Fold>}</div>
      <aside className="column"><div className="secthead"><h2 className="section">Co testować</h2>{!wide && <button type="button" className="ghost small" onClick={() => beginTest([])}>Zacznij test</button>}</div><TestPlan /></aside></div>
      {picking && <ExercisePicker tests onClose={() => setPicking(false)} onPick={(ex) => { setPicking(false); setForm({ ex }); }} />}
      {form && <MaxForm {...form} onClose={() => setForm(null)} />}
    </main>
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
