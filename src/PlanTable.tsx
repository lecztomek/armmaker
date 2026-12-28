import { useState, type DragEvent } from 'react';
import type { Block, Day, Exercise, PlanItem, ProgressionKind, ProtocolType, Role } from './types.ts';
import { analyse, character, contribution, MUSCLES, parseProtocol, presetsOf, ROLES, roleOf, STYLE_NAME, styleOf, total, volume, weights, type Level, type Split, type Style } from './analysis.ts';
import { addLabel, fmt, KIND_NAME, kindsOf, progressionLabel, progressionOf, protocolLabel, setKind, typesOf } from './logic.ts';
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
export function Analysis({ block, exercises, }: { block: Block; exercises: Exercise[] }) {
  const a = analyse(block, exercises);
  if (!total(a.split)) return null;
  const top = Math.max(20, ...MUSCLES.map((k) => a.weeks[k].sets));
  return (
    <section className="card analysis">
      <h2>Analiza planu: {character(a.split)}</h2>
      <SplitBar split={a.split} />
      <p className="legend">{STYLES.map((k) => <span key={k}><i className={k} />{STYLE_NAME[k]} {Math.round((a.split[k] / total(a.split)) * 100)}%</span>)}</p>
      <div className="weekbars">
        {MUSCLES.map((k) => {
          const w = a.weeks[k], pct = (n: number) => `${(n / top) * 100}%`;
          return (
            <div key={k} className={`wbar ${w.level}`} title={`${k}: ${fmt(w.sets)} serii tygodniowo, w sam raz ${w.min}–${w.max}`}>
              <span>{k}{w.priority && ' ★'}</span>
              <span className="track"><i className="zone" style={{ left: pct(w.min), width: pct(w.max - w.min) }} /><span style={{ width: pct(w.sets) }}><SplitBar split={w.split} /></span></span>
              <b>{fmt(w.sets)}</b><small>{LEVEL[w.level]}</small>
            </div>
          );
        })}
      </div>
      <p className="legend"><span><i className="zone" />w sam raz na tydzień</span><span><i className="strength side" />w sesjach blade = mięsień poboczny</span></p>
      {a.notes.length ? <ul>{a.notes.map((n) => <li key={n.text} className={n.bad ? 'bad' : ''}>{n.text}</li>)}</ul> : <p>✓ Objętość i rozkład wyglądają dobrze.</p>}
      <small>Serie efektywne na tydzień: mięsień główny za całą serię, poboczny za pół. Pierwsze dwa ćwiczenia sesji liczą się w pełni, kolejne za 90, 80 i 70%, opcjonalne za połowę, rehab wcale. ★ przy mięśniu = rozwijany w tym planie.</small>
    </section>
  );
}
/** Which muscles one session hits: a bar per muscle, a segment per exercise, one scale for the whole block. */
export function SessionBars({ block, day, exercises, active }: { block: Block; day: Day; exercises: Exercise[]; active?: string | null }) {
  const parts = (d: Day) => {
    const w = weights(d.items);
    return d.items.map((p, n) => ({ p, ex: exercises.find((e) => e.id === p.exerciseId), sets: contribution(p, exercises.find((e) => e.id === p.exerciseId), w[n]) }));
  };
  const sum = (list: ReturnType<typeof parts>, k: (typeof MUSCLES)[number]) => list.reduce((n, x) => n + (x.sets[k] ?? 0), 0);
  const mine = parts(day), weeks = analyse(block, exercises).weeks;
  const top = Math.max(6, ...block.days.filter((d) => !d.rest).flatMap((d) => { const x = parts(d); return MUSCLES.map((k) => sum(x, k)); }));
  const list = MUSCLES.filter((k) => sum(mine, k) > 0).sort((x, y) => sum(mine, y) - sum(mine, x));
  if (!list.length) return <p className="muted">Dodaj ćwiczenie, a zobaczysz, które mięśnie pracują.</p>;
  return (
    <div className="sbars">
      {list.map((k) => {
        const segs = mine.filter((x) => x.sets[k]), w = weeks[k];
        const text = segs.map((x) => `${x.ex?.name}: ${one(x.sets[k]!)}`).join(', ');
        return (
          <div key={k} className="sbar">
            <span>{k}{w.priority && ' ★'}</span>
            <span className="track" role="img" aria-label={`${k}: ${text}`}>
              {segs.map((x) => (
                <i key={x.p.id} title={`${x.ex?.name}: ${one(x.sets[k]!)} serii na ${k.toLowerCase()}`} style={{ width: `${(x.sets[k]! / top) * 100}%` }}
                  className={`${styleOf(x.p)} ${x.sets[k] === Math.max(...Object.values(x.sets)) ? '' : 'side'} ${active && active !== x.p.id ? 'dim' : ''}`} />
              ))}
              <b>{one(sum(mine, k))}</b>
            </span>
            <small className={w.level}>{w.level === 'ok' ? '' : `tydzień: ${LEVEL[w.level]}`}</small>
          </div>
        );
      })}
    </div>
  );
}

export function SessionSummary({ block, day, exercises }: { block: Block; day: Day; exercises: Exercise[] }) {
  const v = volume(day.items, exercises);
  if (!v.sets) return null;
  return (
    <div className="session-sum">
      <small>{character(v.split)} · {v.sets} serii · ok. {v.minutes} min</small>
      <SessionBars block={block} day={day} exercises={exercises} />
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

/** Computer view: sessions top to bottom, exercises as rows on the left, muscle bars on the right. */
export function PlanTable({ block, exercises, act }: { block: Block; exercises: Exercise[]; act: TableActions }) {
  return <div className="plan">{block.days.map((d, i) => <Session key={d.id} block={block} d={d} i={i} last={i === block.days.length - 1} exercises={exercises} act={act} />)}</div>;
}

function Session({ block, d, i, last, exercises, act }: { block: Block; d: Day; i: number; last: boolean; exercises: Exercise[]; act: TableActions }) {
  const [active, setActive] = useState<string | null>(null);
  const v = volume(d.rest ? [] : d.items, exercises);
  return (
    <section {...act.drop(d.id)} className={`session ${d.rest ? 'restday' : ''}`}>
      <header>
        <b>{i + 1}.</b>
        {d.rest ? <span className="grow">Wolne</span> : <input className="grow" aria-label={`Nazwa dnia ${i + 1}`} value={d.name} placeholder="Nazwa sesji" onChange={(e) => { const name = e.target.value; act.setDay(d.id, (x) => ({ ...x, name })); }} />}
        {v.sets > 0 && <small>{character(v.split)} · {v.sets} serii · {v.minutes} min</small>}
        <label><input type="checkbox" checked={d.rest} onChange={(e) => { const rest = e.target.checked; act.setDay(d.id, (x) => ({ ...x, rest })); }} /> wolne</label>
        <button type="button" aria-label={`Dzień ${i + 1} wyżej`} disabled={!i} onClick={() => act.moveDay(i, -1)}>↑</button>
        <button type="button" aria-label={`Dzień ${i + 1} niżej`} disabled={last} onClick={() => act.moveDay(i, 1)}>↓</button>
        <button type="button" onClick={() => act.copyDay(d)}>Kopiuj</button>
        <button type="button" aria-label={`Usuń dzień ${i + 1}`} onClick={() => act.removeDay(d)}>✕</button>
      </header>
      {!d.rest && (
        <div className="body">
          <div>
            <table><tbody onMouseLeave={() => setActive(null)}>
              {d.items.map((p) => <ItemRow key={p.id} onHover={() => setActive(p.id)} block={block} p={p} ex={exercises.find((e) => e.id === p.exerciseId)} day={d.id} act={act} />)}
            </tbody></table>
            <button type="button" className="addrow" onClick={() => act.add(d.id)}>+ Dodaj ćwiczenie</button>
          </div>
          <SessionBars block={block} day={d} exercises={exercises} active={active} />
        </div>
      )}
    </section>
  );
}

function ItemRow({ onHover, block, p, ex, day, act }: { onHover: () => void; block: Block; p: PlanItem; ex?: Exercise; day: string; act: TableActions }) {
  const set = (fn: (x: PlanItem) => PlanItem) => act.setDay(day, (d) => ({ ...d, items: d.items.map((x) => (x.id === p.id ? fn(x) : x)) }));
  const role = roleOf(p, ex, block), kinds = kindsOf(p, ex), g = progressionOf({ ...p, role }, ex), style = styleOf(p), name = ex?.name ?? '(usunięte)';
  return (
    <tr className="ex" onMouseEnter={onHover} {...act.drop(day, p.id)}>
      <td className="handle" draggable title="Przeciągnij" onDragStart={() => act.dragStart(day, p.id)}>⠿</td>
      <td className="name"><div>
        <button type="button" className="star" aria-label={`${name}: priorytetowe`} title="Priorytetowe" aria-pressed={!!p.key} onClick={() => set((x) => ({ ...x, key: !x.key, optional: x.key ? x.optional : false }))}>{p.key ? '★' : '☆'}</button>
        <button type="button" onClick={() => act.edit(day, p.id)} title="Rozgrzewka, progresja, uwagi">{name}</button>
        <button type="button" className="opt" aria-label={`${name}: opcjonalne`} title="Opcjonalne: liczy się za pół" aria-pressed={p.optional} onClick={() => set((x) => ({ ...x, optional: !x.optional, key: x.optional ? x.key : false }))}>opc.</button>
      </div></td>
      <td><Shorthand p={p} ex={ex} name={name} set={set} /></td>
      <td><span className="style"><i className={style} />{KIND[p.protocol.type] ?? ''}{STYLE_NAME[style]}</span></td>
      <td><input aria-label={`${name}: intensywność`} list="intensity-table" value={p.intensity} placeholder="–" onChange={(e) => { const intensity = e.target.value; set((x) => ({ ...x, intensity })); }} /></td>
      <td className="rest"><NumInput label={`${name}: przerwa w sekundach`} value={p.restSec} onChange={(n) => set((x) => ({ ...x, restSec: Math.round(n ?? 0) }))} /><small>s</small></td>
      <td><select className={`role ${role}`} aria-label={`${name}: rola`} value={role} onChange={(e) => { const next = e.target.value as Role; set((x) => ({ ...x, role: next })); }}>{ROLES.map(([r, l]) => <option key={r} value={r}>{l}</option>)}</select>{role === 'progress' && kinds.length > 0 && <select className="prog" aria-label={`${name}: progresja`} title={progressionLabel({ ...p, role }, ex) || 'Bez progresji'} value={g.on ? g.kind : ''} onChange={(e) => { const kind = (e.target.value || null) as ProgressionKind | null; set((x) => setKind({ ...x, role }, kind, ex)); }}>
        {kinds.map((k) => <option key={k} value={k}>{g.on && k === g.kind ? shortProgression({ ...p, role }, ex) : KIND_NAME[k]}</option>)}<option value="">Bez progresji</option>
      </select>}</td>
    </tr>
  );
}

const shortProgression = (p: PlanItem, ex?: Exercise) => {
  const g = progressionOf(p, ex), every = g.sessions === 1 ? 'co sesję' : `co ${g.sessions} ses.`;
  if (!progressionLabel(p, ex)) return '+ kg: podaj cel powt.';
  return g.kind === 'double' ? `do ${p.protocol.repsMax} powt., ${addLabel(g)}` : `${addLabel(g)} ${g.kind === 'feel' ? 'wg zapasu' : every}`;
};
const KIND: Partial<Record<ProtocolType, string>> = { iso: 'iso, ', over: 'Ch, ' };

/** Sets and reps the way one writes them; what is typed decides the kind and the character. */
function Shorthand({ p, ex, name, set }: { p: PlanItem; ex?: Exercise; name: string; set: (fn: (x: PlanItem) => PlanItem) => void }) {
  const [draft, setDraft] = useState<string | null>(null);
  const read = (t: string) => { const x = parseProtocol(t); return x && typesOf(ex).includes(x.type) ? x : null; };
  const bad = draft != null && !read(draft), id = `sets-${p.id}`;
  return (
    <><input className={`short ${bad ? 'invalid' : ''}`} aria-label={`${name}: serie i powtórzenia`} aria-invalid={bad} list={id} value={draft ?? protocolLabel(p.protocol)}
      title={bad ? `To ćwiczenie ma w bazie tylko: ${presetsOf(ex).join(", ")}` : `Np. ${presetsOf(ex).join(", ")}`} onFocus={(e) => e.target.select()} onBlur={() => setDraft(null)}
      onChange={(e) => {
        setDraft(e.target.value);
        const protocol = read(e.target.value);
        if (protocol) set((x) => ({ ...x, protocol }));
      }} /><datalist id={id}>{presetsOf(ex).map((x) => <option key={x} value={x} />)}</datalist></>
  );
}
