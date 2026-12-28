import { joinedNext, linkNext, supersetOf } from './superset.ts';
import { useState, type DragEvent } from 'react';
import type { Block, Day, Exercise, PlanItem, ProgressionKind, Role } from './types.ts';
import { analyse, character, contribution, grows, methodOf, methodsOf, muscleDays, MUSCLES, ROLES, roleOf, STYLE_NAME, styleOf, total, volume, weights, withMethod, type Level, type Split, type Style } from './analysis.ts';
import { addLabel, fmt, hasWeight, KIND_NAME, kindsOf, progressionLabel, progressionOf, setKind, startLabel, usualPct, uid } from './logic.ts';
import { KgLine } from './KgLine.tsx';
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
      <h2>Mięśnie w tygodniu: {character(a.split)}</h2>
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
      <small>Serie efektywne na tydzień: mięsień główny za całą serię, poboczny za pół. Opcjonalne ćwiczenia za połowę, rehab wcale. Zakres „w sam raz” zależy od celu planu (siła, masa), ten sam liczy ocenę. ★ przy mięśniu = rozwijany w tym planie.</small>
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
  // The day before and after, so the overlap shows while the session is being built.
  const n = block.days.length, at = block.days.findIndex((d) => d.id === day.id), days = n > 1 ? muscleDays(block, exercises) : [], prev = (at - 1 + n) % n, next = (at + 1) % n;
  const near = days.filter((r) => !list.includes(r.name) && Math.max(r.sets[prev], r.sets[next]) >= 1).map((r) => r.name);
  if (!list.length && !near.length) return <p className="muted">Dodaj ćwiczenie, a zobaczysz, które mięśnie pracują.</p>;
  const title = (d: number) => (block.days[d].rest ? 'wolne' : `${d + 1}. ${block.days[d].name || 'Trening'}`);
  const setsOn = (k: string, d: number) => days.find((r) => r.name === k)?.sets[d] ?? 0, link = (k: string, d: number) => days.find((r) => r.name === k)?.next[d] ?? null;
  const meets = (k: string) => !!link(k, prev) || !!link(k, at);
  const other = (k: string, d: number, word: string) => setsOn(k, d) > 0 && <><small>{word}</small><span className="track" title={`${k}, dzień ${d + 1}: ${fmt(setsOn(k, d))} serii`}><i className="otherday" style={{ width: `${(setsOn(k, d) / top) * 100}%` }} /><b>{fmt(setsOn(k, d))}</b></span></>;
  const row = (k: (typeof MUSCLES)[number]) => {
    const segs = mine.filter((x) => x.sets[k]), w = weeks[k], text = segs.map((x) => `${x.ex?.name}: ${one(x.sets[k]!)}`).join(', ');
    return (
      <div key={k} className="sbar">
        <span>{k}{w.priority && ' ★'}
          {(link(k, prev) === 'heavy' || link(k, at) === 'heavy') && <small className="hard">ciężko {link(k, prev) !== 'heavy' ? 'dziś i jutro' : link(k, at) !== 'heavy' ? 'wczoraj i dziś' : '3 dni z rzędu'}</small>}
          {segs.length > 0 && w.level !== 'ok' && <small className={w.level}>tydzień: {LEVEL[w.level]}</small>}</span>
        <div className="lines3">
          {n > 1 && other(k, prev, 'wczoraj')}
          {segs.length > 0 && <><small className="now">ta sesja</small><span className="track" role="img" aria-label={`${k}: ${text}`}>
            {segs.map((x) => (
              <i key={x.p.id} title={`${x.ex?.name}: ${one(x.sets[k]!)} serii na ${k.toLowerCase()}`} style={{ width: `${(x.sets[k]! / top) * 100}%` }}
                className={`${styleOf(x.p)} ${x.sets[k] === Math.max(...Object.values(x.sets)) ? '' : 'side'} ${active && active !== x.p.id ? 'dim' : ''}`} />
            ))}
            <b>{one(sum(mine, k))}</b></span></>}
          {n > 1 && other(k, next, 'jutro')}
        </div>
      </div>
    );
  };
  const group = (name: string, keys: typeof list) => keys.length > 0 && <><h4>{name}</h4>{keys.map(row)}</>;
  const both = list.filter(meets);
  return (
    <div className="sbars">
      {n > 1 && <p className="around"><span>Wczoraj: <b>{title(prev)}</b></span><span>Jutro: <b>{title(next)}</b></span></p>}
      {group('Nakładają się', both)}
      {group(both.length ? 'Pozostałe w tej sesji' : 'W tej sesji', list.filter((k) => !both.includes(k)))}
      {list.length ? ([['Tylko wczoraj', prev], ['Tylko jutro', next]] as const).map(([word, d]) => { const only = near.filter((k) => setsOn(k, d) >= 1); return only.length > 0 && <p key={word} className="only"><b>{word}:</b> {only.map((k) => `${k.toLowerCase()} ${fmt(setsOn(k, d))}`).join(', ')}</p>; })
        : <>{group('Pracowały wczoraj', near.filter((k) => setsOn(k, prev) >= 1))}{group('Pracują jutro', near.filter((k) => setsOn(k, prev) < 1))}</>}
    </div>
  );
}

export function SessionSummary({ block, day, exercises }: { block: Block; day: Day; exercises: Exercise[] }) {
  const v = volume(day.items, exercises);
  return (
    <div className="session-sum">
      {v.sets > 0 && <small>{character(v.split)} · {v.sets} serii · ok. {v.minutes} min</small>}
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
              {d.items.map((p, n) => <ItemRow key={p.id} items={d.items} next={exercises.find((e) => e.id === d.items[n + 1]?.exerciseId)?.name} onHover={() => setActive(p.id)} block={block} p={p} ex={exercises.find((e) => e.id === p.exerciseId)} day={d.id} act={act} />)}
            </tbody></table>
            <button type="button" className="addrow" onClick={() => act.add(d.id)}>+ Dodaj ćwiczenie</button>
          </div>
          <SessionBars block={block} day={d} exercises={exercises} active={active} />
        </div>
      )}
    </section>
  );
}

function ItemRow({ items, next, onHover, block, p, ex, day, act }: { items: PlanItem[]; /** Name of the next exercise. */ next?: string; onHover: () => void; block: Block; p: PlanItem; ex?: Exercise; day: string; act: TableActions }) {
  const set = (fn: (x: PlanItem) => PlanItem) => act.setDay(day, (d) => ({ ...d, items: d.items.map((x) => (x.id === p.id ? fn(x) : x)) }));
  const role = roleOf(p, ex, block), kinds = kindsOf(p, ex), g = progressionOf({ ...p, role }, ex), style = styleOf(p), name = ex?.name ?? '(usunięte)';
  const group = supersetOf(items, p.id), joined = joinedNext(items, p.id), link = () => act.setDay(day, (d) => ({ ...d, items: linkNext(d.items, p.id, !joined, uid()) }));
  return (
    <tr className={`ex ${group.length ? 'super' : ''} ${joined ? 'joined' : ''}`} onMouseEnter={onHover} {...act.drop(day, p.id)}>
      <td className="handle" draggable title="Przeciągnij" onDragStart={() => act.dragStart(day, p.id)}>⠿</td>
      <td className="name"><div>
        <button type="button" className="star" aria-label={`${name}: priorytetowe`} title="Priorytetowe" aria-pressed={!!p.key} onClick={() => set((x) => ({ ...x, key: !x.key, optional: x.key ? x.optional : false }))}>{p.key ? '★' : '☆'}</button>
        <button type="button" onClick={() => act.edit(day, p.id)} title="Rozgrzewka, progresja, uwagi">{name}</button>
        <button type="button" className="opt" aria-label={`${name}: opcjonalne`} title="Opcjonalne: liczy się za pół" aria-pressed={p.optional} onClick={() => set((x) => ({ ...x, optional: !x.optional, key: x.optional ? x.key : false }))}>opc.</button>
      </div></td>
      <td className="setscell"><NumInput label={`${name}: liczba serii`} value={p.protocol.sets} onChange={(n) => n && set((x) => ({ ...x, protocol: { ...x.protocol, sets: Math.min(30, Math.max(1, Math.round(n))) } }))} /><small>×</small>
        <select aria-label={`${name}: typ`} value={methodOf(p.protocol)} onChange={(e) => { const m = e.target.value; if (m === OTHER) act.edit(day, p.id); else set((x) => ({ ...x, protocol: withMethod(x.protocol, m) })); }}>{methodsOf(ex, p.protocol).map((m) => <option key={m}>{m}</option>)}<option value={OTHER}>Inny…</option></select></td>
      <td><span className="style"><i className={style} />{STYLE_NAME[style]}</span></td>
      <td className="startcell">{hasWeight(p.protocol, ex) && (p.start?.kg ? <button type="button" title="Ciężar na start" onClick={() => act.edit(day, p.id)}>{startLabel(p, ex) || 'start: kg'}</button>
        : <><NumInput label={`${name}: start, % maksa`} value={p.start?.pct} placeholder={String(usualPct(p.protocol))} onChange={(n) => set((x) => ({ ...x, start: n ? { ...x.start, pct: Math.min(200, n) } : null }))} /><small title="Ciężar na start: % maksa. Szara liczba działa sama, gdy ćwiczenia jeszcze nie robiłeś">% maks</small></>)}{ex && <KgLine p={p} ex={ex} block={block} />}</td>
      <td className="rest">{joined ? <small>bez przerwy</small> : <><NumInput label={`${name}: przerwa w sekundach`} value={p.restSec} onChange={(n) => set((x) => ({ ...x, restSec: Math.round(n ?? 0) }))} /><small>s</small></>}{next && <button type="button" className="link" aria-pressed={joined} aria-label={`${name}: superseria z następnym`} title={joined ? `Superseria z: ${next}. Dotknij, żeby rozłączyć` : `Połącz w superserię z: ${next}`} onClick={link}>{joined ? '↓ superseria' : '+ superseria'}</button>}</td>
      <td><select className={`role ${role}`} aria-label={`${name}: rola`} value={role} onChange={(e) => { const next = e.target.value as Role; set((x) => ({ ...x, role: next })); }}>{ROLES.map(([r, l]) => <option key={r} value={r}>{l}</option>)}</select>{grows(role) && kinds.length > 0 && <select className="prog" aria-label={`${name}: progresja`} title={progressionLabel({ ...p, role }, ex) || 'Bez progresji'} value={g.on ? g.kind : ''} onChange={(e) => { const kind = (e.target.value || null) as ProgressionKind | null; set((x) => setKind({ ...x, role }, kind, ex)); }}>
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
const OTHER = 'other';
