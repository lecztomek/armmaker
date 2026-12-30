import { useState } from 'react';
import type { Block, Exercise } from './types.ts';
import { Columns, ColumnsKey } from './Columns.tsx';
import { useGoals } from './Goals.tsx';
import { handsOf, isTestable, uid } from './logic.ts';
import { lastOf, maxSeries } from './goals.ts';
import { ratioFixes, weakLinks, withFixes, type Fix } from './weak.ts';
import { ratioViews } from './ratios.ts';
import { getState, save } from './store.ts';
import { beginTest, ExercisePicker } from './Training.tsx';
import { go, Head, NumInput, Sheet, Header, Sub } from './ui.tsx';

const whole = (n: number) => `${Math.round(n)}%`;
export function useRatios() {
  const g = useGoals();
  return { ...g, ratios: ratioViews(g.s.settings, g.s.exercises, g.series, (ex) => g.look(ex).e, g.now) };
}
/** Before anything is set. */
function RatiosStart() {
  const [editing, setEditing] = useState(false);
  return <section className="card"><h2>Proporcje</h2><p className="muted">Wybierz jedno ćwiczenie i ustal, ile procent jego maksa mają mieć inne. Zobaczysz, co odstaje i ile brakuje.</p><button type="button" className="ghost wide" onClick={() => setEditing(true)}>Ustaw proporcje</button>
    {editing && <RatioForm onClose={() => setEditing(false)} />}</section>;
}
function RatioForm({ start, onClose }: { start?: { base: string; items: { id: string; pct: number | null }[] }; onClose: () => void }) {
  const { s, series, look, now } = useGoals(), [base, setBase] = useState(start?.base ?? ''), [items, setItems] = useState(start?.items ?? []), [picking, setPicking] = useState<'base' | 'item' | null>(null);
  const ex = (id: string) => s.exercises.find((e) => e.id === id), today = ratioViews({ ...s.settings, ratios: { base, items } }, s.exercises, series, (e) => look(e).e, now);
  const pick = (e: Exercise) => {
    if (!isTestable(e, s.workouts)) save('exercises', { ...e, testable: true });
    if (picking === 'base') { setBase(e.id); setItems(items.filter((x) => x.id !== e.id)); } else if (e.id !== base && !items.some((x) => x.id === e.id)) setItems([...items, { id: e.id, pct: null }]);
    setPicking(null);
  };
  const store = (ratios?: typeof start) => { const { ratios: _, ...rest } = getState().settings; save('settings', ratios ? { ...rest, ratios } : rest); onClose(); };
  if (picking) return <ExercisePicker tests onClose={() => setPicking(null)} onPick={pick} />;
  return (
    <Sheet title="Proporcje" onClose={onClose}>
      <p className="muted">Ćwiczenie, do którego porównuję (100%)</p>
      <button type="button" className="ghost wide" onClick={() => setPicking('base')}>{ex(base)?.name ?? 'Wybierz ćwiczenie'}</button>
      {ex(base) && <>
        {items.filter((x) => ex(x.id)).map((x) => {
          const hands = today?.list.find((v) => v.exercise.id === x.id)?.hands ?? [];
          return (
            <div key={x.id} className="line"><span>{ex(x.id)!.name}<small className="muted block">{hands.length ? `teraz ${hands.map((h) => `${h.hand === 'B' ? '' : `${h.hand} `}${whole(h.pct)}`).join(' · ')}` : 'brak maksa'}</small></span>
              <span className="pctin"><NumInput label={`Cel % ${ex(x.id)!.name}`} value={x.pct} placeholder="–" onChange={(n) => setItems(items.map((y) => (y.id === x.id ? { ...y, pct: n || null } : y)))} />%</span>
              <button type="button" className="ghost small" aria-label={`Usuń z proporcji: ${ex(x.id)!.name}`} onClick={() => setItems(items.filter((y) => y.id !== x.id))}>✕</button></div>
          );
        })}
        <button type="button" className="ghost wide" onClick={() => setPicking('item')}>+ Dodaj ćwiczenie</button>
      </>}
      <button type="button" className="primary wide" disabled={!ex(base) || !items.length} onClick={() => store({ base, items })}>Zapisz</button>
      {start && <button type="button" className="danger wide" onClick={() => store()}>Usuń proporcje</button>}
    </Sheet>
  );
}
export function RatiosScreen() {
  const { ratios } = useRatios();
  return <main className="broad"><Header title="Postęp" /><Sub of="postep" at="proporcje" />{ratios ? <RatiosView /> : <RatiosStart />}</main>;
}
function RatioColumns() {
  const { ratios, series } = useRatios();
  if (!ratios) return null;
  const every = ratios.list.flatMap((v) => v.hands), last = lastOf(maxSeries(series, ratios.base));
  const test = (ex: Exercise) => <button type="button" className="ghost" onClick={() => beginTest([ex])}>Zrób test</button>;
  const own = handsOf(ratios.base.twoHanded).flatMap((hand) => { const kg = every.find((h) => h.hand === hand)?.baseKg ?? last[hand]; return kg ? [{ hand, kg, goal: null }] : []; });
  return <Columns groups={[{ key: ratios.base.id, name: ratios.base.name, note: 'do tego porównuję', hands: own, empty: own.length ? undefined : test(ratios.base) },
    ...ratios.list.map((v) => ({ key: v.exercise.id, name: v.exercise.name, hands: v.hands.map((h) => ({ hand: h.hand, kg: h.kg, goal: v.target == null ? null : Math.round((h.baseKg * v.target) / 10) / 10 })), empty: v.hands.length ? undefined : test(v.exercise) }))]} />;
}
/** The columns over the whole width; what they are counted from and what to do stay below. */
function RatiosView() {
  const { ratios, s } = useRatios(), { weak, from, make } = useWeak(), [editing, setEditing] = useState(false);
  if (!ratios) return null;
  const able = from?.days.some((d) => !d.rest), rough = ratios.list.some((v) => v.hands.some((h) => h.estimated));
  return (
    <>
      <section className="card"><Head title="Ile masz, a ile powinno być" />
        <ColumnsKey rough={rough} />
        <RatioColumns /></section>
      <div className="halfs even">
        <section className="card"><div className="head"><h2>Skąd te cele</h2><button type="button" aria-label="Zmień proporcje" onClick={() => setEditing(true)}>Zmień</button></div>
          <table className="data rows from"><thead><tr><th>Procent maksa: {ratios.base.name}</th><th className="r">Teraz</th><th className="r">Cel</th></tr></thead>
            <tbody>{ratios.list.map((v) => <tr key={v.exercise.id}><td>{v.exercise.name}</td><td className="r">{v.hands.map((h) => `${h.hand === 'B' ? '' : `${h.hand}\u00a0`}${whole(h.pct)}`).join(' · ') || '–'}</td><td className="r"><b>{v.target != null ? whole(v.target) : '–'}</b></td></tr>)}</tbody></table></section>
        <section className="card"><h2>Jak to wyrównać</h2>
          {weak.length ? <><p>Najbardziej odstaje <b>{weak[0].exercise.name}</b>{weak.length > 1 && `, potem ${weak.slice(1).map((w) => w.exercise.name).join(', ')}`}.</p>
            {able && <><p className="muted">Zrobię kopię planu „{from!.name}” z większym naciskiem na te ćwiczenia. Obecny plan zostanie bez zmian.</p><button type="button" className="primary" onClick={make}>Ułóż plan pod proporcje</button></>}</>
            : <p className="okline">✓ Nic nie odstaje od Twoich proporcji.</p>}</section>
      </div>
      {editing && <RatioForm start={s.settings.ratios} onClose={() => setEditing(false)} />}
    </>
  );
}
/** What is behind, and a plan that goes after it. */
function useWeak() {
  const { ratios, s } = useRatios(), { weak } = weakLinks(ratios), from = s.blocks.find((b) => b.status === 'active') ?? [...s.blocks].sort((a, b) => (b.startedAt ?? '').localeCompare(a.startedAt ?? ''))[0];
  const make = () => {
    const dirs = [...new Set(weak.map((w) => w.exercise.direction))].slice(0, 3);
    const copy: Block = { ...from!, id: uid(), name: `Pod proporcje: ${weak[0].exercise.name}`, priorities: dirs.join(', '), status: 'planned', pos: 0, startedAt: null, finishedAt: null, lengths: [], holds: [], answers: [], stay: null, why: {}, order: Math.max(...s.blocks.map((b) => b.order)) + 1,
      tests: [...new Set([ratios!.base, ...weak.map((w) => w.exercise)].map((e) => e.id))], days: from!.days.map((d) => ({ ...d, id: uid(), items: d.items.map((i) => ({ ...i, id: uid() })) })) };
    save('blocks', withFixes(copy, s.exercises, s.workouts, ratios));
    go(`plan/${copy.id}`);
  };
  return { ratios, weak, from, make };
}
/** In the plan: what to change in it so that the ratios get closer. */
export function RatioPlanCard({ block }: { block: Block }) {
  const { ratios, s } = useRatios(), { weak } = weakLinks(ratios), fixes = ratioFixes(block, s.exercises, s.workouts, ratios), open = fixes.filter((f) => f.next);
  if (!weak.length || block.status === 'done') return null;
  const Row = ({ f }: { f: Fix }) => <div className="line"><span><b>{f.why === 'weak' ? '▼ ' : '▲ '}{f.exercise.name}</b><small className="muted block">{f.text}</small></span>{f.next && <button type="button" className="ghost small" aria-label={`Zastosuj: ${f.exercise.name}`} onClick={() => save('blocks', f.next!)}>Zastosuj</button>}</div>;
  return (
    <section className="card">
      <h2>Słabe ogniwa</h2>
      <p className="muted">Według Twoich proporcji do: {ratios!.base.name}. ▼ odstaje, ▲ wyprzedza resztę.</p>
      {fixes.map((f) => <Row key={f.exercise.id} f={f} />)}
      {open.length > 1 && <button type="button" className="primary wide" onClick={() => save('blocks', withFixes(block, s.exercises, s.workouts, ratios))}>Zastosuj wszystkie</button>}
    </section>
  );
}
