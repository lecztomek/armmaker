import { useState } from 'react';
import type { Block, Exercise, PerHand } from './types.ts';
import { Thumb } from './Dir.tsx';
import { useGoals } from './Goals.tsx';
import { fmt, fmtDate, handsOf, isTestable, uid } from './logic.ts';
import { lastOf, maxSeries } from './goals.ts';
import { ratioFixes, weakLinks, withFixes, type Fix } from './weak.ts';
import { CLOSE, isClose, ratioViews, type HandRatio } from './ratios.ts';
import { getState, save } from './store.ts';
import { beginTest, ExercisePicker } from './Training.tsx';
import { go, Head, NumInput, Sheet, Header, Sub, useWide } from './ui.tsx';

const HAND = { P: 'Prawa', L: 'Lewa', B: 'Oburącz' }, whole = (n: number) => `${Math.round(n)}%`;
const about = (h: HandRatio) => (h.estimated ? 'ok. ' : '');
const MOVE = { closer: ['up', '▲ bliżej celu'], farther: ['down', '▼ dalej od celu'], same: ['muted', '● bez zmian'] } as const;

const perHand = (v: PerHand) => handsOf('B' in v).filter((h) => v[h]).map((h) => `${h === 'B' ? '' : `${h} `}${fmt(v[h])}`).join(' · ');

export function useRatios() {
  const g = useGoals();
  return { ...g, ratios: ratioViews(g.s.settings, g.s.exercises, g.series, (ex) => g.look(ex).e, g.now) };
}
function Bar({ h, target }: { h: HandRatio; target: number | null }) {
  const top = Math.max(100, h.pct, target ?? 0) * 1.05, at = (n: number) => `${(n / top) * 100}%`;
  return <span className="track" role="img" aria-label={`${HAND[h.hand]}: ${whole(h.pct)}${target != null ? `, cel ${whole(target)}` : ''}`}><i className={h.hand} style={{ width: at(h.pct) }} />{target != null && <b style={{ left: at(target) }} />}</span>;
}
function HandRow({ h, target }: { h: HandRatio; target: number | null }) {
  return (
    <div className="ratio">
      <span>{HAND[h.hand]}</span>
      <Bar h={h} target={target} />
      <b>{h.estimated && '~'}{whole(h.pct)}</b>
      <small>{about(h)}{fmt(h.kg)} kg{target != null && `, cel ${about(h)}${fmt(Math.round(h.baseKg * target) / 100)} kg (${whole(target)} z ${fmt(h.baseKg)} kg)`}{h.gap != null && h.gap > CLOSE && ', ponad cel'}
        {h.was && <><br />{fmtDate(h.was.date)}: {whole(h.was.pct)} {h.move && <span className={MOVE[h.move][0]}>{MOVE[h.move][1]}</span>}</>}</small>
    </div>
  );
}
/** How strong the chosen lifts are against one of them. */
export function RatiosCard() {
  const g = useRatios(), { ratios, s } = g, [editing, setEditing] = useState(false), [full, setFull] = useState(false);
  const bare = ratios ? [...(ratios.hasMax ? [] : [ratios.base]), ...ratios.list.filter((v) => !v.hands.length && ratios.hasMax).map((v) => v.exercise)] : [];
  return (
    <section className={`card ${full ? '' : 'quiet'}`}>
      <span className="blockline"><h2>100% to {ratios ? ratios.base.name : '…'}</h2>{ratios && <button type="button" className="tag" aria-label="Zmień proporcje" onClick={() => setEditing(true)}>Zmień</button>}</span>
      {ratios ? <>
        <p className="muted">{ratios.hasMax && `Maks ${perHand(lastOf(maxSeries(g.series, ratios.base)))} kg. `}Kreska na pasku to cel.</p>
        <div className="ratiogrid">{ratios.list.map((v) => (
          <div key={v.exercise.id} className="ratios"><span className="blockline"><b className="named"><Thumb ex={v.exercise} />{v.exercise.name}</b><span>{isClose(v) && '✓ '}{v.target != null ? `cel ${whole(v.target)}` : 'bez celu'}</span></span>
            {v.hands.length ? v.hands.map((h) => <HandRow key={h.hand} h={h} target={v.target} />) : <small className="muted">Potrzebny maks w obu ćwiczeniach.</small>}</div>
        ))}</div>
        <button type="button" className="ghost" aria-expanded={full} onClick={() => setFull(!full)}>{full ? 'Mniej' : 'Szczegóły'}</button>
        <WeakLinks />
        {ratios.list.some((v) => v.hands.some((h) => h.estimated)) && <small className="muted">„~” to szacunek z treningów. Dokładną proporcję pokaże test maksów.</small>}
        {bare.length > 0 && <button type="button" className="ghost wide" onClick={() => beginTest(bare)}>Test: {bare.map((e) => e.name).join(', ')}</button>}
      </> : <><p className="muted">Wybierz jedno ćwiczenie i ustal, ile procent jego maksa mają mieć inne. Zobaczysz, co odstaje i czy się wyrównuje.</p><button type="button" className="ghost wide" onClick={() => setEditing(true)}>Ustaw proporcje</button></>}
      {editing && <RatioForm start={s.settings.ratios} onClose={() => setEditing(false)} />}
    </section>
  );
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
  const wide = useWide(), { ratios } = useRatios();
  return <main className="broad"><Header title="Postęp" /><Sub of="postep" at="proporcje" />{wide && ratios ? <RatiosDesk /> : <RatiosCard />}</main>;
}
/** Today's kilograms next to the kilograms aimed at, as columns: what is missing is seen at once. */
function RatioColumns() {
  const { ratios, series } = useRatios();
  if (!ratios) return null;
  const every = ratios.list.flatMap((v) => v.hands), last = lastOf(maxSeries(series, ratios.base));
  const own = handsOf(ratios.base.twoHanded).flatMap((hand) => { const kg = every.find((h) => h.hand === hand)?.baseKg ?? last[hand]; return kg ? [{ hand, kg, goal: null as number | null, about: every.some((h) => h.hand === hand && h.estimated) }] : []; });
  const groups = [{ ex: ratios.base, base: true, hands: own }, ...ratios.list.map((v) => ({ ex: v.exercise, base: false, hands: v.hands.map((h) => ({ hand: h.hand, kg: h.kg, goal: v.target == null ? null : Math.round(h.baseKg * v.target / 10) / 10, about: h.estimated })) }))];
  const top = Math.max(1, ...groups.flatMap((g) => g.hands.flatMap((h) => [h.kg, h.goal ?? 0])));
  return (
    <div className="columns">{groups.map((g) => (
      <div key={g.ex.id} className={g.base ? 'basis' : ''}>
        <div className="pairs">{g.hands.length ? g.hands.map((h) => { const left = h.goal == null ? 0 : Math.round((h.goal - h.kg) * 10) / 10; return (
          <div key={h.hand} role="img" aria-label={`${g.ex.name}, ${HAND[h.hand]}: teraz ${fmt(h.kg)} kg${h.goal != null ? `, cel ${fmt(h.goal)} kg` : ''}`}>
            <div className="cols"><span style={{ height: `${(h.kg / top) * 100}%` }} className={`now ${h.hand}`}><b>{fmt(h.kg)}</b></span>{h.goal != null && <span style={{ height: `${(h.goal / top) * 100}%` }} className="goal"><b>{fmt(h.goal)}</b></span>}</div>
            <small>{HAND[h.hand]}</small><em className={left > 0 ? 'short' : 'done'}>{h.goal == null ? '' : left > 0 ? `brakuje ${fmt(left)} kg` : '✓ jest'}</em></div>); }) : <button type="button" className="ghost" onClick={() => beginTest([g.ex])}>Zrób test</button>}</div>
        <b>{g.ex.name}</b>{g.base && <small>do tego porównuję</small>}
      </div>))}</div>
  );
}
/** On a computer: the columns over the whole width; what they are counted from and what to do stay below. */
function RatiosDesk() {
  const { ratios, s } = useRatios(), { weak, from, make } = useWeak(), [editing, setEditing] = useState(false);
  if (!ratios) return null;
  const able = from?.days.some((d) => !d.rest), rough = ratios.list.some((v) => v.hands.some((h) => h.estimated));
  return (
    <>
      <section className="card"><Head title="Ile masz, a ile powinno być" />
        <p className="legend"><span><i className="now" />teraz, kg</span><span><i className="goal" />cel, kg</span>{rough && <span>teraz = szacunek z treningów od ostatniego testu</span>}</p>
        <RatioColumns /></section>
      <div className="halfs even">
        <section className="card"><div className="head"><h2>Skąd te cele</h2><button type="button" aria-label="Zmień proporcje" onClick={() => setEditing(true)}>Zmień</button></div>
          <table className="data rows"><thead><tr><th>Procent maksa: {ratios.base.name}</th><th className="r">Teraz</th><th className="r">Cel</th></tr></thead>
            <tbody>{ratios.list.map((v) => <tr key={v.exercise.id}><td>{v.exercise.name}</td><td className="r">{v.hands.map((h) => `${h.hand === 'B' ? '' : `${h.hand} `}${whole(h.pct)}`).join(' · ') || '–'}</td><td className="r"><b>{v.target != null ? whole(v.target) : '–'}</b></td></tr>)}</tbody></table></section>
        <section className="card"><h2>Jak to wyrównać</h2>
          {weak.length ? <><p>Najbardziej odstaje <b>{weak[0].exercise.name}</b>{weak.length > 1 && `, potem ${weak.slice(1).map((w) => w.exercise.name).join(', ')}`}.</p>
            {able && <><p className="muted">Zrobię kopię planu „{from!.name}” z większym naciskiem na te ćwiczenia. Obecny plan zostanie bez zmian.</p><button type="button" className="primary" onClick={make}>Ułóż plan pod proporcje</button></>}</>
            : <p className="okline">✓ Nic nie odstaje od Twoich proporcji.</p>}</section>
      </div>
      {editing && <RatioForm start={s.settings.ratios} onClose={() => setEditing(false)} />}
    </>
  );
}
/** What holds the rest back, in one glance. */
export function WeakTile() {
  const { ratios } = useRatios(), worst = weakLinks(ratios).weak[0];
  if (!worst) return null;
  return <button type="button" className="card bento weakbox" onClick={() => go('proporcje')}><small>Słabe ogniwo</small><b className="midnum">{worst.exercise.name}</b><small>Proporcje ›</small></button>;
}
/** What is behind, and a plan that goes after it. */
function useWeak() {
  const { ratios, s } = useRatios(), { weak } = weakLinks(ratios), from = s.blocks.find((b) => b.status === 'active') ?? [...s.blocks].sort((a, b) => (b.startedAt ?? '').localeCompare(a.startedAt ?? ''))[0];
  const make = () => {
    const dirs = [...new Set(weak.map((w) => w.exercise.direction))].slice(0, 3);
    const copy: Block = { ...from!, id: uid(), name: `Pod proporcje: ${weak[0].exercise.name}`, priorities: dirs.join(', '), status: 'planned', pos: 0, startedAt: null, finishedAt: null, lengths: [], why: {}, order: Math.max(...s.blocks.map((b) => b.order)) + 1,
      tests: [...new Set([ratios!.base, ...weak.map((w) => w.exercise)].map((e) => e.id))], days: from!.days.map((d) => ({ ...d, id: uid(), items: d.items.map((i) => ({ ...i, id: uid() })) })) };
    save('blocks', withFixes(copy, s.exercises, s.workouts, ratios));
    go(`plan/${copy.id}`);
  };
  return { ratios, weak, from, make };
}
const about1 = (w: { missing: number | null; improving: boolean }) => [w.missing ? `słabszej ręce brakuje ${fmt(w.missing)} kg` : 'reszta wyprzedza to ćwiczenie', w.improving && 'już się zbliża'].filter(Boolean).join(', ');
function WeakLinks() {
  const { ratios, weak, from, make } = useWeak();
  if (!weak.length) return ratios?.list.some((v) => v.target != null && v.hands.length) ? <p>✓ Nic nie odstaje od Twoich proporcji.</p> : null;
  return (
    <div className="weak">
      <h3>Słabe ogniwa</h3>
      <ol>{weak.map((w) => <li key={w.exercise.id}><b>{w.exercise.name}</b><small>{about1(w)}</small></li>)}</ol>
      {from?.days.some((d) => !d.rest) && <><button type="button" className="primary wide" onClick={make}>Ułóż plan pod proporcje</button><small className="muted">Zrobię kopię planu „{from.name}” z większym naciskiem na słabe ogniwa. Obecny plan zostanie bez zmian.</small></>}
    </div>
  );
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
