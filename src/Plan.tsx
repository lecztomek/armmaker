import { useRef, useState } from 'react';
import type { Block, Day, PlanItem } from './types.ts';
import { blockWorkouts, plural, progressionLabel, today, uid, usualPlan } from './logic.ts';
import { newBlock, starterPlan } from './seed.ts';
import { remove, save, useStore } from './store.ts';
import { Check, Field, go, Header, NumInput, useWide } from './ui.tsx';
import { PRESETS, ROLES, roleOf } from './analysis.ts';
import { Analysis, PlanTable, SessionSummary, type TableActions } from './PlanTable.tsx';
import { encodePlan } from './share.ts';
import { PlanItemEditor } from './PlanItemEditor.tsx';
import { ExercisePicker, ItemList } from './Training.tsx';

function move<T>(list: T[], i: number, d: number): T[] {
  const out = [...list], j = i + d;
  if (j < 0 || j >= out.length) return out;
  [out[i], out[j]] = [out[j], out[i]];
  return out;
}
const STATUS = { active: 'aktywny', planned: 'zaplanowany', done: 'zakończony' };

export function Plan() {
  const s = useStore();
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
  return (
    <main>
      <Header title="Plan"><button type="button" className="tag" onClick={() => go('cwiczenia')}>Baza ćwiczeń</button></Header>
      {!blocks.length && (
        <section className="card">
          <h2>Ułóż plan z bloków</h2>
          <p>Możesz zacząć od swojego obecnego cyklu 6-dniowego i go poprawić albo od pustego bloku.</p>
          <button type="button" className="primary wide" onClick={starter}>Wczytaj mój cykl 6-dniowy</button>
        </section>
      )}
      {blocks.map((b, i) => (
        <section key={b.id} className={`card block ${b.status}`}>
          <button type="button" className="item-head" onClick={() => go(`plan/${b.id}`)}>
            <span><b>{b.name}</b><small>{[b.priorities, plural(b.length, 'trening', 'treningi', 'treningów'), `cykl ${b.days.length}-dniowy`].filter(Boolean).join(' · ')}</small></span>
            <span className="state">›</span>
          </button>
          <div className="actions">
            <span className={`badge ${b.status}`}>{STATUS[b.status]}{b.status === 'active' && ` ${blockWorkouts(s.workouts, b).length}/${b.length}`}</span>
            <button type="button" className="ghost small" onClick={() => go(`raport/${b.id}`)}>Raport</button>
            <button type="button" className="ghost small" aria-label="Wyżej" disabled={!i} onClick={() => swap(i, -1)}>↑</button>
            <button type="button" className="ghost small" aria-label="Niżej" disabled={i === blocks.length - 1} onClick={() => swap(i, 1)}>↓</button>
          </div>
        </section>
      ))}
      <button type="button" className="ghost wide" onClick={add}>+ Nowy blok</button>
    </main>
  );
}

export function BlockEditor({ id }: { id: string }) {
  const s = useStore();
  const wide = useWide();
  const [msg, setMsg] = useState('');
  const drag = useRef<{ day: string; item: string } | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const [adding, setAdding] = useState<string | null>(null);
  const [editing, setEditing] = useState<{ day: string; item: string } | null>(null);
  const b = s.blocks.find((x) => x.id === id);
  if (!b) return <main><Header title="Blok" back="plan" /><p className="empty">Nie ma takiego bloku.</p></main>;
  const put = (patch: Partial<Block>) => save('blocks', { ...b, ...patch });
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
  const act: TableActions = {
    setDay, copyDay, removeDay, drop, moveDay: (i, d) => setDays(move(b.days, i, d)),
    add: setAdding, edit: (day, item) => setEditing({ day, item }), dragStart: (day, item) => { drag.current = { day, item }; },
  };
  const activate = () => {
    for (const x of s.blocks) if (x.status === 'active' && x.id !== b.id) save('blocks', { ...x, status: 'planned' });
    put({ status: 'active', startedAt: b.startedAt ?? today(), finishedAt: null });
  };
  const copy = () => {
    const c: Block = {
      ...b, id: uid(), name: `${b.name} (kopia)`, status: 'planned', pos: 0, startedAt: null, finishedAt: null, order: Math.max(...s.blocks.map((x) => x.order)) + 1,
      days: b.days.map((d) => ({ ...d, id: uid(), items: d.items.map((i) => ({ ...i, id: uid() })) })),
    };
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
  const trainings = b.days.filter((d) => !d.rest).length;

  return (
    <main className="planner">
      <Header title={b.name || 'Blok'} back="plan" />
      <div className="overview">
      <section className="card">
        <Field label="Nazwa bloku"><input value={b.name} onChange={(e) => put({ name: e.target.value })} /></Field>
        <Field label="Priorytety"><input value={b.priorities} placeholder="np. side pressure" onChange={(e) => put({ priorities: e.target.value })} /></Field>
        <Field label="Długość (liczba treningów)" hint={trainings ? `${plural(trainings, 'trening', 'treningi', 'treningów')} w cyklu ${b.days.length}-dniowym, razem około ${Math.round((b.length / trainings) * b.days.length / 7)} tyg.` : undefined}>
          <NumInput label="Długość" value={b.length} onChange={(n) => n && put({ length: Math.round(n) })} />
        </Field>
        <div className="actions">
          {b.status !== 'active' && <button type="button" className="primary" onClick={activate}>Ustaw jako aktywny</button>}
          {b.status === 'active' && <button type="button" className="ghost" onClick={() => put({ status: 'done', finishedAt: today() })}>Zakończ blok</button>}
          <button type="button" className="ghost" onClick={() => void share()}>Wyślij plan</button>
          <button type="button" className="ghost" onClick={copy}>Kopiuj</button>
          <button type="button" className="danger" onClick={() => { if (confirm('Usunąć blok? Zapisane treningi zostaną.')) { remove('blocks', b.id); go('plan'); } }}>Usuń</button>
        </div>
        {msg && <p role="status">{msg}</p>}
      </section>
      <Analysis block={b} exercises={s.exercises} bars={!wide} />
      </div>
      <h2 className="section">Sesje{wide && <small> · ⠿ przeciągnij, żeby zmienić kolejność lub dzień · serie wpisuj jak w zeszycie: 3x5, 3x10-13, 4x10s, Ch10, 3xMAX · ★ = priorytetowe · kliknij nazwę po rozgrzewkę i progresję</small>}</h2>
      {wide && <><datalist id="protocols">{PRESETS.map((x) => <option key={x} value={x} />)}</datalist><datalist id="intensity-table"><option value="HARD" /><option value="MEDIUM" /><option value="LIGHT" /></datalist><PlanTable block={b} exercises={s.exercises} act={act} /></>}
      {!wide && <div className="days">
      {b.days.map((d, i) => { const shown = open === d.id; return (
        <section key={d.id} className={`card day ${d.rest ? 'restday' : ''}`}>
          <button type="button" className="item-head" onClick={() => setOpen(open === d.id ? null : d.id)} aria-expanded={shown}>
            <span><b>{i + 1}. {d.rest ? 'Wolne' : d.name || 'Trening'}</b></span><span className="state">{shown ? '▴' : '▾'}</span>
          </button>
          {!shown && !d.rest && <ItemList items={d.items} exercises={s.exercises} />}
          {!d.rest && <SessionSummary day={d} exercises={s.exercises} />}
          {shown && (
            <>
              <Check label="Dzień wolny" checked={d.rest} onChange={(rest) => setDay(d.id, (x) => ({ ...x, rest }))} />
              {!d.rest && (
                <>
                  <Field label="Nazwa dnia"><input value={d.name} placeholder="np. Pronacja" onChange={(e) => { const name = e.target.value; setDay(d.id, (x) => ({ ...x, name })); }} /></Field>
                  {d.items.map((p) => (
                    <button type="button" key={p.id} className="editable" onClick={() => setEditing({ day: d.id, item: p.id })}><span className="grow"><ItemList items={[p]} exercises={s.exercises} /><small>{(() => { const e = s.exercises.find((x) => x.id === p.exerciseId), role = roleOf(p, e?.direction, b); return [ROLES.find(([r]) => r === role)![1].toLowerCase(), progressionLabel({ ...p, role }, e)].filter(Boolean).join(' · '); })()}</small></span><span>✎</span></button>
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
      <div className="actions two">
        <button type="button" className="ghost" onClick={() => addDay(false)}>+ Dzień treningowy</button>
        <button type="button" className="ghost" onClick={() => addDay(true)}>+ Dzień wolny</button>
      </div>
      {adding && (
        <ExercisePicker onClose={() => setAdding(null)} onPick={(ex) => {
          const usual = usualPlan(s.workouts, b, ex.id);
          const item: PlanItem = { protocol: { type: 'reps', sets: 3, reps: 5 }, restSec: 180, optional: false, intensity: '', note: '', ...usual, id: uid(), exerciseId: ex.id };
          setDay(adding, (d) => ({ ...d, items: [...d.items, item] }));
          if (!wide) setEditing({ day: adding, item: item.id });
          setAdding(null);
        }} />
      )}
      {editing && edited && (
        <PlanItemEditor block={b} item={edited} name={s.exercises.find((e) => e.id === edited.exerciseId)?.name ?? ''} onClose={() => setEditing(null)}
          days={{
            value: b.days.findIndex((d) => d.id === editing.day), names: b.days.map((d, i) => `${i + 1}. ${d.rest ? 'Wolne' : d.name || 'Trening'}`),
            onChange: (i) => { moveItem(editing, b.days[i].id); setEditing({ ...editing, day: b.days[i].id }); },
          }}
          onChange={(p) => setDay(editing.day, (d) => ({ ...d, items: d.items.map((x) => (x.id === p.id ? p : x)) }))}
          onMove={(n) => setDay(editing.day, (d) => ({ ...d, items: move(d.items, d.items.findIndex((x) => x.id === edited.id), n) }))}
          onRemove={() => { setDay(editing.day, (d) => ({ ...d, items: d.items.filter((x) => x.id !== edited.id) })); setEditing(null); }} />
      )}
    </main>
  );
}
