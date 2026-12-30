import { joinedNext, linkNext } from './superset.ts';
import { useRef, useState } from 'react';
import type { Block, Day, PlanItem } from './types.ts';
import { firstProtocol, isWeighted, blockWorkouts, plural, progressionLabel, startLabel, today, uid, usualPlan, daysBetween, fmtDate } from './logic.ts';
import { newBlock, starterPlan } from './seed.ts';
import { getState, remove, save, useStore } from './store.ts';
import { Check, Field, Fold, go, Header, Strip, Sub, useWide } from './ui.tsx';
import { ROLES, roleOf, around, musclesOf } from './analysis.ts';
import { RatioPlanCard } from './Ratios.tsx';
import { LengthCard } from './PlanEnd.tsx';
import { TestsCard } from './TestsCard.tsx';
import { FocusCard } from './FocusCard.tsx';
import { Analysis, PlanTable, SessionSummary, type TableActions } from './PlanTable.tsx';
import { encodePlan } from './share.ts';
import { ProgressCard, ProgressSheet, StartSheet } from './ProgressCard.tsx';
import { methodFor } from './methods.ts';
import { autoFit, refit } from './auto.ts';
import { PlanItemEditor } from './PlanItemEditor.tsx';
import { MuscleMap } from './MuscleMap.tsx';
import { PlanBrief, PlanFacts } from './PlanBrief.tsx';
import { BlockReport } from './Progress.tsx';
import { RatingCard, RatingDesk, ScoreLine } from './RatingCard.tsx';
import { ExercisePicker, ItemList } from './Training.tsx';

function move<T>(list: T[], i: number, d: number): T[] {
  const out = [...list], j = i + d;
  if (j < 0 || j >= out.length) return out;
  [out[i], out[j]] = [out[j], out[i]];
  return out;
}
/** One plan runs at a time. The one it replaces is finished if it was trained at all, else it goes back to the queue. */
function activate(b: Block) {
  const s = getState();
  for (const x of s.blocks) if (x.status === 'active' && x.id !== b.id) {
    const used = blockWorkouts(s.workouts, x).length > 0;
    save('blocks', { ...x, status: used ? 'done' : 'planned', startedAt: used ? x.startedAt : null, finishedAt: used ? today() : null });
  }
  // A plan returned to after a longer break starts as a new run, so its old report stays as it was.
  if (b.status === 'done' && b.finishedAt && daysBetween(b.finishedAt, today()) > 7) save('blocks', { ...copyOf(b, s.blocks), name: b.name, status: 'active', startedAt: today() });
  else save('blocks', { ...b, status: 'active', startedAt: b.startedAt ?? today(), finishedAt: null });
}
const copyOf = (b: Block, all: Block[]): Block => ({
  ...b, id: uid(), name: `${b.name} (kopia)`, status: 'planned', pos: 0, startedAt: null, finishedAt: null, lengths: [], holds: [], answers: [], stay: null, order: Math.max(...all.map((x) => x.order)) + 1,
  days: b.days.map((d) => ({ ...d, id: uid(), items: d.items.map((i) => ({ ...i, id: uid() })) })),
});

let lastPlan = '';
export function Plan() {
  const s = useStore(), wide = useWide(), [picked, pick] = useState(lastPlan);
  const blocks = [...s.blocks].sort((a, b) => a.order - b.order);
  const nextOrder = Math.max(0, ...blocks.map((b) => b.order)) + 1;
  const add = () => { const b = newBlock(nextOrder); save('blocks', b); go(`plan/${b.id}`); };
  const starter = () => {
    const p = starterPlan(nextOrder);
    for (const e of p.exercises) if (!s.exercises.some((x) => x.id === e.id)) save('exercises', e);
    save('blocks', { ...p.block, status: s.blocks.some((b) => b.status === 'active') ? 'planned' : 'active', startedAt: today() });
  };
  const swap = (i: number, d: number) => {
    const a = blocks[i], b = blocks[i + d];
    save('blocks', { ...a, order: b.order });
    save('blocks', { ...b, order: a.order });
  };
  // On a computer the plans are a list beside the chosen one.
  const shown = blocks.find((b) => b.id === picked) ?? blocks.find((b) => b.status === 'active') ?? blocks[0];
  return (
    <main className="broad">
      <Header title="Plan"><button type="button" className="primary" onClick={add}>+ Nowy plan</button></Header>
      <Sub of="plan" at="plan" items={blocks.map((b) => <button type="button" key={b.id} aria-pressed={b.id === shown?.id} aria-label={`Pokaż plan: ${b.name}`} className={`planpick ${b.status}`} onClick={() => { lastPlan = b.id; pick(b.id); }}><i aria-hidden="true" /><span>{b.name}<small>{{ active: 'aktywny', planned: 'w kolejce', done: b.finishedAt ? `do ${fmtDate(b.finishedAt)}` : 'zakończony' }[b.status]}</small></span></button>)} />
      {!blocks.length && (
        <section className="card">
          <h2>Ułóż swój plan</h2>
          <p>Możesz zacząć od swojego obecnego cyklu 6-dniowego i go poprawić albo od pustego.</p>
          <button type="button" className="primary wide" onClick={starter}>Wczytaj mój cykl 6-dniowy</button>
        </section>
      )}
      {blocks.map((b, i) => (!wide || b === shown) && (
        <section key={b.id} className={`card block ${b.status}`}>
          <button type="button" className="item-head" onClick={() => go(`plan/${b.id}`)}>
            <span><b>{b.name}</b><small>{[`${plural(b.days.filter((d) => !d.rest).length, 'trening', 'treningi', 'treningów')} w cyklu ${b.days.length}-dniowym`, b.status === 'active' && blockWorkouts(s.workouts, b).length > 0 && plural(blockWorkouts(s.workouts, b).length, 'zrobiony trening', 'zrobione treningi', 'zrobionych treningów'), b.status === 'done' && b.finishedAt && `trwał do ${fmtDate(b.finishedAt)}`].filter(Boolean).join(' · ')}</small></span>
            {b.status === 'active' && <em className="live">Aktywny</em>}<span className="state">›</span>
          </button>
          <PlanFacts block={b} exercises={s.exercises} />
          {wide && <nav className="planparts" aria-label="Części planu">{VIEWS.slice(1).map(([v, text]) => <button type="button" key={v} onClick={() => go(`plan/${b.id}/${v}`)}>{text} ›</button>)}</nav>}
          <div className="actions">
            <button type="button" className={`pick ${b.status}`} role="radio" aria-checked={b.status === 'active'} aria-label={`Aktywny plan: ${b.name}`} disabled={!b.days.some((d) => !d.rest)} onClick={() => b.status !== 'active' && activate(b)}>
              <i aria-hidden="true" /><span>{b.status === 'active' ? 'Aktywny' : 'Ustaw aktywny'}<small>{blockWorkouts(s.workouts, b).length > 0 ? plural(blockWorkouts(s.workouts, b).length, 'trening', 'treningi', 'treningów') : b.days.some((d) => !d.rest) ? '' : 'brak dni'}</small></span>
            </button>
            {wide ? <button type="button" className="primary small" onClick={() => go(`plan/${b.id}/sesje`)}>Otwórz plan</button> : <button type="button" className="ghost small" onClick={() => go(`raport/${b.id}`)}>Raport</button>}
            {blocks.length > 1 && <><button type="button" className="ghost small" aria-label="Wyżej" disabled={!i} onClick={() => swap(i, -1)}>↑</button>
            <button type="button" className="ghost small" aria-label="Niżej" disabled={i === blocks.length - 1} onClick={() => swap(i, 1)}>↓</button></>}
          </div>
        </section>
      ))}
    </main>
  );
}

const VIEWS = [['sesje', 'Sesje'], ['zalozenia', 'Założenia'], ['progresja', 'Progresja'], ['jakosc', 'Jakość'], ['raport', 'Raport']] as const;
type View = (typeof VIEWS)[number][0];
export function BlockEditor({ id, at }: { id: string; /** The part to open. */ at?: string }) {
  const s = useStore();
  const wide = useWide();
  const [msg, setMsg] = useState('');
  const drag = useRef<{ day: string; item: string } | null>(null);
  const [view, show] = useState<View>(VIEWS.find(([v]) => v === at)?.[0] ?? 'sesje');
  // The address follows the part, so a reload or a link comes back to it.
  const setView = (v: View) => { show(v); history.replaceState(null, '', `#/plan/${id}/${v}`); };
  const [open, setOpen] = useState<string | null>(null);
  const [adding, setAdding] = useState<string | null>(null);
  const [starting, setStarting] = useState<string[] | null>(null);
  const [ruled, setRuled] = useState<string[] | null>(null);
  const [editing, setEditing] = useState<{ day: string; item: string } | null>(null);
  const b = s.blocks.find((x) => x.id === id);
  if (!b) return <main><Header title="Plan" back="plan" /><p className="empty">Nie ma takiego planu.</p></main>;
  const put = (patch: Partial<Block>) => {
    const was = new Map(b.days.flatMap((d) => d.items).map((i) => [i.id, i]));
    save('blocks', { ...b, ...patch, ...(patch.days && { days: patch.days.map((d) => ({ ...d, items: d.items.map((i) => { const w = was.get(i.id); return w && w !== i ? refit(w, i, s.exercises.find((e) => e.id === i.exerciseId)) : i; }) })) }) });
  };
  const setDay = (did: string, fn: (d: Day) => Day) => put({ days: b.days.map((d) => (d.id === did ? fn(d) : d)) });
  const setDays = (days: Day[]) => {
    // Keep pointing at the same next day when days are moved or removed.
    const at = days.findIndex((d) => d.id === b.days[b.pos]?.id);
    put({ days, pos: at >= 0 ? at : Math.min(b.pos, Math.max(0, days.length - 1)) });
  };
  const addDay = (rest: boolean) => { const d: Day = { id: uid(), name: '', rest, items: [] }; put({ days: [...b.days, d] }); if (!rest) setOpen(d.id); };
  const copyDay = (d: Day) => {
    const c: Day = { ...d, id: uid(), items: d.items.map((i) => ({ ...i, id: uid() })) };
    put({ days: b.days.flatMap((x) => (x.id === d.id ? [x, c] : [x])) });
  };
  /** Moves an exercise to another day (or place), before the given one or to the end. */
  const moveItem = (from: { day: string; item: string }, toDay: string, before?: string) => {
    const item = b.days.find((d) => d.id === from.day)?.items.find((i) => i.id === from.item);
    if (!item || before === item.id) return;
    put({ days: b.days.map((d) => {
      const items = d.items.filter((i) => i.id !== item.id);
      if (d.id !== toDay) return { ...d, items };
      const at = before ? items.findIndex((i) => i.id === before) : items.length;
      return { ...d, rest: false, items: [...items.slice(0, at), item, ...items.slice(at)] };
    }) });
  };
  const drop = (toDay: string, before?: string) => ({
    onDragOver: (e: React.DragEvent) => { if (drag.current) e.preventDefault(); },
    onDrop: (e: React.DragEvent) => { e.preventDefault(); e.stopPropagation(); if (drag.current) moveItem(drag.current, toDay, before); drag.current = null; },
  });
  const removeDay = (d: Day) => { if (!d.items.length || confirm('Usunąć dzień z ćwiczeniami?')) setDays(b.days.filter((x) => x.id !== d.id)); };
  const setRule = (ids: string[], fn: (i: PlanItem) => PlanItem) => put({ days: b.days.map((d) => ({ ...d, items: d.items.map((i) => (ids.includes(i.id) ? fn(i) : i)) })) });
  const act: TableActions = {
    start: (id) => setStarting([id]),
    setDay, copyDay, removeDay, drop, moveDay: (i, d) => setDays(move(b.days, i, d)),
    add: setAdding, edit: (day, item) => setEditing({ day, item }), dragStart: (day, item) => { drag.current = { day, item }; },
  };
  const copy = () => {
    const c = copyOf(b, s.blocks);
    save('blocks', c);
    go(`plan/${c.id}`);
  };
  const share = async () => {
    const url = `${location.origin}${location.pathname}#/import/${await encodePlan(b, s.exercises)}`;
    try {
      if (!wide && navigator.share) await navigator.share({ title: `Plan: ${b.name}`, url });
      else { await navigator.clipboard.writeText(url); setMsg('Link skopiowany. Wklej go w wiadomości.'); }
    } catch (e) {
      if ((e as Error).name !== 'AbortError') prompt('Skopiuj link:', url);
    }
  };
  const edited = b.days.find((d) => d.id === editing?.day)?.items.find((i) => i.id === editing?.item);

  const actions = (
    <>
      <button type="button" className="ghost" onClick={() => void share()}>Wyślij plan</button>
      <button type="button" className="ghost" onClick={copy}>Kopiuj</button>
      <button type="button" className="danger" onClick={() => { if (confirm('Usunąć plan? Zapisane treningi zostaną.')) { remove('blocks', b.id); go('plan'); } }}>Usuń</button>
    </>
  );
  return (
    <main className="planner broad">
      <Header title={b.name} label="Nazwa planu" onTitle={(name) => put({ name })} back="plan">{wide && actions}</Header>
      {msg && <p role="status">{msg}</p>}
      <Strip className="chips tabs3 sub-edit" label="Części planu">{VIEWS.map(([v, text]) => <button type="button" key={v} aria-pressed={view === v} onClick={() => setView(v)}>{text}</button>)}</Strip>
      {view === 'raport' && <BlockReport b={b} />}
      {view === 'jakosc' && wide && <><RatingDesk block={b} /><MuscleMap block={b} exercises={s.exercises} /><div className="halfs"><Analysis block={b} exercises={s.exercises} /><section className="card stacked"><h2>Plan w liczbach</h2><PlanBrief block={b} exercises={s.exercises} /></section></div></>}
      {view === 'jakosc' && !wide && <><RatingCard block={b} /><Fold title="Plan w liczbach"><section className="card"><h2>Plan w liczbach</h2><PlanBrief block={b} exercises={s.exercises} /></section></Fold><Fold title="Mięśnie dzień po dniu"><MuscleMap block={b} exercises={s.exercises} /></Fold></>}
      {view === 'zalozenia' && wide && <div className="halfs"><div className="column"><h2 className="section">Co ma dać ten plan</h2><FocusCard block={b} onPriorities={(priorities) => put({ priorities })} onAim={(aim) => put({ aim })} /><RatioPlanCard block={b} /></div><div className="column"><h2 className="section">Jak długo i jak to sprawdzę</h2><LengthCard block={b} /><TestsCard block={b} /></div></div>}
      {view === 'zalozenia' && !wide && <div className="halfs"><div className="column"><FocusCard block={b} onPriorities={(priorities) => put({ priorities })} onAim={(aim) => put({ aim })} /><LengthCard block={b} /></div><div className="column"><TestsCard block={b} /><RatioPlanCard block={b} /></div></div>}
      {view === 'progresja' && <ProgressCard block={b} onOpen={setRuled} onStart={setStarting} />}
      {view === 'sesje' && <>
      {!wide && <ScoreLine block={b} onOpen={() => setView('jakosc')} />}
      {wide && <PlanTable block={b} exercises={s.exercises} act={act} side={<ScoreLine block={b} onOpen={() => setView('jakosc')} />} addDay={addDay} />}
      {!wide && <div className="days">
      {b.days.map((d, i) => { const shown = open === d.id; return (
        <section key={d.id} className={`card day ${d.rest ? 'restday' : ''}`}>
          <button type="button" className="item-head" onClick={() => setOpen(open === d.id ? null : d.id)} aria-expanded={shown}>
            <span><b>{i + 1}. {d.rest ? 'Wolne' : d.name || 'Trening'}</b></span><span className="state">{shown ? '▴' : '▾'}</span>
          </button>
          {!shown && !d.rest && <ItemList block={b} items={d.items} exercises={s.exercises} />}
          {!d.rest && <SessionSummary block={b} day={d} exercises={s.exercises} brief={!shown} />}
          {shown && (
            <>
              <Check label="Dzień wolny" checked={d.rest} onChange={(rest) => setDay(d.id, (x) => ({ ...x, rest }))} />
              {!d.rest && (
                <>
                  <Field label="Nazwa dnia"><input value={d.name} placeholder="np. Pronacja" onChange={(e) => { const name = e.target.value; setDay(d.id, (x) => ({ ...x, name })); }} /></Field>
                  {d.items.map((p) => (
                    <button type="button" key={p.id} className="editable" onClick={() => setEditing({ day: d.id, item: p.id })}><span className="grow"><ItemList block={b} items={[p]} exercises={s.exercises} />{joinedNext(d.items, p.id) && <em className="ss">superseria z następnym ↓</em>}<small>{(() => { const e = s.exercises.find((x) => x.id === p.exerciseId), role = roleOf(p, e, b); return [ROLES.find(([r]) => r === role)![1].toLowerCase(), startLabel(p, e), progressionLabel({ ...p, role }, e)].filter(Boolean).join(' · '); })()}</small></span><span>✎</span></button>
                  ))}
                  <button type="button" className="primary wide" onClick={() => setAdding(d.id)}>+ Dodaj ćwiczenie</button>
                </>
              )}
              <div className="actions">
                <button type="button" className="ghost" disabled={!i} onClick={() => setDays(move(b.days, i, -1))}>↑ Wyżej</button>
                <button type="button" className="ghost" disabled={i === b.days.length - 1} onClick={() => setDays(move(b.days, i, 1))}>↓ Niżej</button>
                <button type="button" className="ghost" onClick={() => copyDay(d)}>Kopiuj</button>
                <button type="button" className="danger" onClick={() => removeDay(d)}>Usuń</button>
              </div>
            </>
          )}
        </section>
      ); })}
      </div>}
      {!wide && <div className="actions two">
        <button type="button" className="ghost" onClick={() => addDay(false)}>+ Dzień treningowy</button>
        <button type="button" className="ghost" onClick={() => addDay(true)}>+ Dzień wolny</button>
      </div>}
      {!wide && <div className="actions">{actions}</div>}
      </>}
      {view === 'jakosc' && !wide && <Fold title="Mięśnie w tygodniu"><Analysis block={b} exercises={s.exercises} /></Fold>}
      {adding && (
        <ExercisePicker near={(ex) => around(b, adding, musclesOf(ex).main, s.exercises)} onClose={() => setAdding(null)} onPick={(ex) => {
          const usual = usualPlan(s.workouts, b, ex.id);
          const protocol = firstProtocol(ex), item: PlanItem = { protocol, restSec: methodFor(protocol)?.restSec ?? (isWeighted(ex) ? 180 : 90), optional: false, note: '', ...usual, id: uid(), exerciseId: ex.id };
          setDay(adding, (d) => ({ ...d, items: [...d.items, usual?.progression ? item : autoFit(item, ex)?.item ?? item] }));
          if (!wide) setEditing({ day: adding, item: item.id });
          setAdding(null);
        }} />
      )}
      {starting && (() => { const i = b.days.flatMap((d) => d.items).find((x) => starting.includes(x.id)), ex = s.exercises.find((e) => e.id === i?.exerciseId); return i && ex && <StartSheet ex={ex} start={i.start?.kg ?? undefined} onClose={() => setStarting(null)} onSave={(kg) => setRule(starting, (x) => ({ ...x, start: { kg } }))} />; })()}
      {ruled && <ProgressSheet block={b} ids={ruled} onClose={() => setRuled(null)} onChange={(fn) => setRule(ruled, fn)} />}
      {editing && edited && (
        <PlanItemEditor block={b} item={edited} name={s.exercises.find((e) => e.id === edited.exerciseId)?.name ?? ''} onClose={() => setEditing(null)}
          days={{
            value: b.days.findIndex((d) => d.id === editing.day), names: b.days.map((d, i) => `${i + 1}. ${d.rest ? 'Wolne' : d.name || 'Trening'}`),
            onChange: (i) => { moveItem(editing, b.days[i].id); setEditing({ ...editing, day: b.days[i].id }); },
          }}
          onChange={(p) => setDay(editing.day, (d) => ({ ...d, items: d.items.map((x) => (x.id === p.id ? p : x)) }))}
          link={(() => { const items = b.days.find((d) => d.id === editing.day)!.items, next = items[items.findIndex((x) => x.id === edited.id) + 1], ex = s.exercises.find((e) => e.id === next?.exerciseId); return ex && { name: ex.name, on: joinedNext(items, edited.id), set: (on: boolean) => setDay(editing.day, (d) => ({ ...d, items: linkNext(d.items, edited.id, on, uid()) })) }; })()}
          onMove={(n) => setDay(editing.day, (d) => ({ ...d, items: move(d.items, d.items.findIndex((x) => x.id === edited.id), n) }))}
          onRemove={() => { setDay(editing.day, (d) => ({ ...d, items: d.items.filter((x) => x.id !== edited.id) })); setEditing(null); }} />
      )}
    </main>
  );
}
