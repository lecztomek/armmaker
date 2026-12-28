import { useState, type DragEvent } from 'react';
import type { Block, Day, Exercise, PlanItem, ProtocolType, Role } from './types.ts';
import { analyse, character, contribution, MUSCLES, parseProtocol, ROLES, roleOf, STYLE_NAME, styleOf, total, volume, weights, type Level, type Split, type Style } from './analysis.ts';
import { fmt, protocolLabel } from './logic.ts';
import { NumInput } from './ui.tsx';

const STYLES: Style[] = ['strength', 'mass', 'endurance'];
const LEVEL: Record<Level, string> = { none: 'brak', low: 'mało', ok: 'ok', high: 'dużo' };

const one = (n: number) => fmt(Math.round(n * 10) / 10);

export function SplitBar({ split }: { split: Split }) {
  const t = total(split);
  if (!t) return null;
  const text = STYLES.filter((k) => split[k]).map((k) => `${STYLE_NAME[k]} ${Math.round((split[k] / t) * 100)}%`).join(', ');
  return <span className="split" role="img" aria-label={text} title={text}>{STYLES.map((k) => split[k] > 0 && <i key={k} className={k} style={{ flexGrow: split[k] }} />)}</span>;
}

/** Live verdict on the block being built. */
export function Analysis({ block, exercises, bars }: { block: Block; exercises: Exercise[]; bars: boolean }) {
  const a = analyse(block, exercises);
  if (!total(a.split)) return null;
  const top = Math.max(20, ...MUSCLES.map((k) => a.weeks[k].sets));
  return (
    <section className="card analysis">
      <h2>Analiza bloku: {character(a.split)}</h2>
      <SplitBar split={a.split} />
      <p className="legend">{STYLES.map((k) => <span key={k}><i className={k} />{STYLE_NAME[k]} {Math.round((a.split[k] / total(a.split)) * 100)}%</span>)}</p>
      {bars && MUSCLES.map((k) => {
        const w = a.weeks[k];
        return (
          <div key={k} className={`bar ${w.level}`}>
            <span>{k}{w.priority && ' ★'}</span>
            <span className="track"><span style={{ width: `${(w.sets / top) * 100}%` }}><SplitBar split={w.split} /></span></span>
            <b>{fmt(w.sets)}</b><small>{LEVEL[w.level]}</small>
          </div>
        );
      })}
      {a.notes.length ? <ul>{a.notes.map((n) => <li key={n.text} className={n.bad ? 'bad' : ''}>{n.text}</li>)}</ul> : <p>✓ Objętość i rozkład wyglądają dobrze.</p>}
      <small>Serie efektywne na tydzień: mięsień główny za całą serię, poboczny za pół. Pierwsze dwa ćwiczenia sesji liczą się w pełni, kolejne za 90, 80 i 70%, opcjonalne za połowę, rehab wcale. ★ przy mięśniu = rozwijany w tym bloku.</small>
    </section>
  );
}
export function SessionSummary({ day, exercises }: { day: Day; exercises: Exercise[] }) {
  const v = volume(day.items, exercises);
  if (!v.sets) return null;
  const list = MUSCLES.filter((k) => v.muscles[k]).sort((a, b) => total(v.muscles[b]!) - total(v.muscles[a]!)).slice(0, 5);
  return (
    <div className="session-sum">
      <SplitBar split={v.split} />
      <small>{character(v.split)} · {v.sets} serii · ok. {v.minutes} min</small>
      <small>{list.map((k) => `${k} ${one(total(v.muscles[k]!))}`).join(' · ')}</small>
    </div>
  );
}

export interface TableActions {
  setDay: (id: string, fn: (d: Day) => Day) => void;
  moveDay: (i: number, d: number) => void; copyDay: (d: Day) => void; removeDay: (d: Day) => void;
  add: (day: string) => void; edit: (day: string, item: string) => void;
  drop: (day: string, before?: string) => { onDragOver: (e: DragEvent) => void; onDrop: (e: DragEvent) => void };
  dragStart: (day: string, item: string) => void;
}

/** Computer view: sessions top to bottom, exercises as rows, sets per muscle in the columns on the right. */
export function PlanTable({ block, exercises, act }: { block: Block; exercises: Exercise[]; act: TableActions }) {
  const a = analyse(block, exercises);
  return (
    <table className="plan">
      <thead>
        <tr>
          <th colSpan={7}>Sesja i ćwiczenia</th>
          {MUSCLES.map((k) => <th key={k} className="muscle"><span>{k}{a.weeks[k].priority && ' ★'}</span></th>)}
        </tr>
        <tr className="week">
          <th colSpan={7}>Serie efektywne na tydzień <small>(★ na progres)</small></th>
          {MUSCLES.map((k) => <td key={k} className={a.weeks[k].level} title={`${k}: ${fmt(a.weeks[k].sets)} serii tygodniowo, zakres ${a.weeks[k].min}–${a.weeks[k].max}`}><b>{fmt(a.weeks[k].sets)}</b><small>{LEVEL[a.weeks[k].level]}</small></td>)}
        </tr>
      </thead>
      {block.days.map((d, i) => <DayRows key={d.id} block={block} d={d} i={i} last={i === block.days.length - 1} exercises={exercises} act={act} />)}
    </table>
  );
}

function DayRows({ block, d, i, last, exercises, act }: { block: Block; d: Day; i: number; last: boolean; exercises: Exercise[]; act: TableActions }) {
  const v = volume(d.rest ? [] : d.items, exercises), w = weights(d.items);
  return (
    <tbody {...act.drop(d.id)} className={d.rest ? 'restday' : ''}>
      <tr className="session">
        <td colSpan={7}>
          <div>
            <b>{i + 1}.</b>
            {d.rest ? <span className="grow">Wolne</span> : <input className="grow" aria-label={`Nazwa dnia ${i + 1}`} value={d.name} placeholder="Nazwa sesji" onChange={(e) => { const name = e.target.value; act.setDay(d.id, (x) => ({ ...x, name })); }} />}
            {v.sets > 0 && <span className="facts"><SplitBar split={v.split} /><small>{character(v.split)} · {v.sets} serii · {v.minutes} min</small></span>}
            <label><input type="checkbox" checked={d.rest} onChange={(e) => { const rest = e.target.checked; act.setDay(d.id, (x) => ({ ...x, rest })); }} /> wolne</label>
            <button type="button" aria-label={`Dzień ${i + 1} wyżej`} disabled={!i} onClick={() => act.moveDay(i, -1)}>↑</button>
            <button type="button" aria-label={`Dzień ${i + 1} niżej`} disabled={last} onClick={() => act.moveDay(i, 1)}>↓</button>
            <button type="button" onClick={() => act.copyDay(d)}>Kopiuj</button>
            <button type="button" aria-label={`Usuń dzień ${i + 1}`} onClick={() => act.removeDay(d)}>✕</button>
          </div>
        </td>
        {MUSCLES.map((k) => <td key={k} className="m"><b>{v.muscles[k] ? one(total(v.muscles[k])) : ''}</b></td>)}
      </tr>
      {!d.rest && d.items.map((p, n) => <ItemRow weight={w[n]} key={p.id} block={block} p={p} ex={exercises.find((e) => e.id === p.exerciseId)} day={d.id} act={act} />)}
      {!d.rest && <tr className="addrow"><td colSpan={7}><button type="button" onClick={() => act.add(d.id)}>+ Dodaj ćwiczenie</button></td><td colSpan={MUSCLES.length} /></tr>}
    </tbody>
  );
}

function ItemRow({ weight, block, p, ex, day, act }: { weight: number; block: Block; p: PlanItem; ex?: Exercise; day: string; act: TableActions }) {
  const set = (fn: (x: PlanItem) => PlanItem) => act.setDay(day, (d) => ({ ...d, items: d.items.map((x) => (x.id === p.id ? fn(x) : x)) }));
  const sets = contribution(p, ex, weight), full = Math.max(0, ...Object.values(sets)), style = styleOf(p), name = ex?.name ?? '(usunięte)';
  return (
    <tr className="ex" {...act.drop(day, p.id)}>
      <td className="handle" draggable title="Przeciągnij" onDragStart={() => act.dragStart(day, p.id)}>⠿</td>
      <td className="name"><div>
        <button type="button" className="star" aria-label={`${name}: priorytetowe`} title="Priorytetowe" aria-pressed={!!p.key} onClick={() => set((x) => ({ ...x, key: !x.key, optional: x.key ? x.optional : false }))}>{p.key ? '★' : '☆'}</button>
        <button type="button" onClick={() => act.edit(day, p.id)} title="Rozgrzewka, progresja, uwagi">{name}</button>
        <button type="button" className="opt" aria-label={`${name}: opcjonalne`} title="Opcjonalne: liczy się za pół" aria-pressed={p.optional} onClick={() => set((x) => ({ ...x, optional: !x.optional, key: x.optional ? x.key : false }))}>opc.</button>
      </div></td>
      <td><Shorthand p={p} name={name} set={set} /></td>
      <td><span className="style"><i className={style} />{KIND[p.protocol.type] ?? ''}{STYLE_NAME[style]}</span></td>
      <td><input aria-label={`${name}: intensywność`} list="intensity-table" value={p.intensity} placeholder="–" onChange={(e) => { const intensity = e.target.value; set((x) => ({ ...x, intensity })); }} /></td>
      <td className="rest"><NumInput label={`${name}: przerwa w sekundach`} value={p.restSec} onChange={(n) => set((x) => ({ ...x, restSec: Math.round(n ?? 0) }))} /><small>s</small></td>
      <td><select className={`role ${roleOf(p, ex?.direction, block)}`} aria-label={`${name}: rola`} value={roleOf(p, ex?.direction, block)} onChange={(e) => { const role = e.target.value as Role; set((x) => ({ ...x, role })); }}>{ROLES.map(([r, l]) => <option key={r} value={r}>{l}</option>)}</select></td>
      {MUSCLES.map((k) => <td key={k} className={`m ${sets[k] ? style : ''} ${ex && sets[k] === full ? 'main' : ''}`} title={sets[k] ? `${k}: ${one(sets[k])} serii efektywnych, ${STYLE_NAME[style]}, waga ćwiczenia ${Math.round(weight * 100)}%` : undefined}>{sets[k] ? one(sets[k]) : ''}</td>)}
    </tr>
  );
}

const KIND: Partial<Record<ProtocolType, string>> = { iso: 'iso, ', over: 'Ch, ' };

/** Sets and reps the way one writes them; what is typed decides the kind and the character. */
function Shorthand({ p, name, set }: { p: PlanItem; name: string; set: (fn: (x: PlanItem) => PlanItem) => void }) {
  const [draft, setDraft] = useState<string | null>(null);
  const bad = draft != null && !parseProtocol(draft);
  return (
    <input className={`short ${bad ? 'invalid' : ''}`} aria-label={`${name}: serie i powtórzenia`} aria-invalid={bad} list="protocols" value={draft ?? protocolLabel(p.protocol)}
      title="Np. 3x5, 3x10-13, 4x10s (iso), Ch10, 3xMAX, 4 serie" onFocus={(e) => e.target.select()} onBlur={() => setDraft(null)}
      onChange={(e) => {
        setDraft(e.target.value);
        const protocol = parseProtocol(e.target.value);
        if (protocol) set((x) => ({ ...x, protocol }));
      }} />
  );
}
