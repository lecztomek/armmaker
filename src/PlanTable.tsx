import { joinedNext, linkNext, supersetOf } from './superset.ts';
import { useEffect, useRef, useState, type DragEvent, type ReactNode } from 'react';
import type { Block, Day, Exercise, PlanItem, Role } from './types.ts';
import { analyse, character, contribution, effective, gives, methodOf, methodsOf, around, freshOf, muscleDays, MUSCLES, ROLES, roleOf, STYLE_NAME, total, volume, weights, switchMethod, type Level, type Split, type Style } from './analysis.ts';
import { fmt, hasWeight, protocolLabel, startLabel, usualPct, uid } from './logic.ts';
import { KgLine } from './KgLine.tsx';
import { go, NumInput } from './ui.tsx';

const STYLES: Style[] = ['strength', 'mass', 'endurance'];
const LEVEL: Record<Level, string> = { none: 'brak', low: 'mało', ok: 'ok', high: 'dużo' };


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
  const list = MUSCLES.filter((k) => sum(mine, k) > 0).sort((x, y) => sum(mine, y) - sum(mine, x));
  const n = block.days.length, at = block.days.findIndex((d) => d.id === day.id), days = muscleDays(block, exercises);
  // An empty session: what is tired and what is fresh, to know what to put in.
  if (!list.length) {
    if (n < 2 || !days.length) return <p className="muted">Dodaj ćwiczenie, a zobaczysz, które mięśnie pracują.</p>;
    const all = MUSCLES.map((k) => ({ k, ...around(block, day.id, [k], exercises) }));
    return <div className="sbars">{([['fresh', 'Świeże, dobre na tę sesję'], ['light', 'Pracują dzień obok'], ['heavy', 'Dzień obok mają ciężko']] as const).map(([level, title]) => {
      const some = all.filter((x) => x.level === level);
      return some.length > 0 && <div key={level}><h4>{title}</h4><div className="pills">{some.map((x) => <span key={x.k} className={`pill ${level}`}>{x.k}{level !== 'fresh' && <small>{x.text}</small>}</span>)}</div></div>;
    })}</div>;
  }
  const prev = (at - 1 + n) % n, next = (at + 1) % n;
  return (
    <div className="sbars"><table className="kinds">
      <thead><tr><th>Serie na mięsień</th><th><b className="kind strength">Siła</b></th><th><b className="kind mass">Hiper&shy;trofia</b></th><th>Dzień obok</th></tr></thead>
      <tbody>{list.map((k) => {
        const r = days.find((x) => x.name === k), w = weeks[k], level = r && n > 1 ? freshOf(r, at) : 'fresh';
        const when = [r?.next[prev] && `wczoraj ${fmt(r.sets[prev])}`, r?.next[at] && `jutro ${fmt(r.sets[next])}`].filter(Boolean).join(', ');
        const all = effective(day, exercises, k), mark = active ? effective(day, exercises, k, active) : null;
        const cell = (of: 'strong' | 'big') => <td><span className={`${all[of] ? (of === 'strong' ? 'strength' : 'mass') : ''} ${mark && !mark[of] ? 'dim' : ''}`} title={mine.filter((x) => x.sets[k]).map((x) => `${x.ex?.name}: ${fmt(effective(day, exercises, k, x.p.id)[of])}`).join(', ')}>{all[of] ? fmt(all[of]) : ''}</span></td>;
        return <tr key={k}><th>{k}{w.priority && ' ★'}{w.level !== 'ok' && <small>tydzień: {LEVEL[w.level]}</small>}</th>{cell('strong')}{cell('big')}<td><span className={level}>{when || 'świeży'}</span></td></tr>;
      })}</tbody>
    </table></div>
  );
}

export function SessionSummary({ block, day, exercises, brief }: { block: Block; day: Day; exercises: Exercise[]; /** One line only. */ brief?: boolean }) {
  const v = volume(day.items, exercises);
  return (
    <div className="session-sum">
      {v.sets > 0 && <small>{character(v.split)} · {v.sets} serii · ok. {v.minutes} min</small>}
      {!brief && <SessionBars block={block} day={day} exercises={exercises} />}
    </div>
  );
}

export interface TableActions {
  setDay: (id: string, fn: (d: Day) => Day) => void;
  moveDay: (i: number, d: number) => void; copyDay: (d: Day) => void; removeDay: (d: Day) => void;
  add: (day: string) => void; edit: (day: string, item: string) => void;
  drop: (day: string, before?: string) => { onDragOver: (e: DragEvent) => void; onDrop: (e: DragEvent) => void };
  dragStart: (day: string, item: string) => void;
  start: (item: string) => void;
}

/** Computer view: the days of the cycle, the session being edited and what it does, side by side. */
export function PlanTable({ block, exercises, act, side, addDay }: { block: Block; exercises: Exercise[]; act: TableActions; side?: ReactNode; addDay: (rest: boolean) => void }) {
  const next = block.days[block.pos];
  const [picked, set] = useState<string>(() => lastDay.get(block.id) ?? (next && !next.rest ? next : block.days.find((d) => !d.rest))?.id ?? ''), pick = (id: string) => { lastDay.set(block.id, id); set(id); };
  const [active, setActive] = useState<string | null>(null), count = useRef(block.days.length);
  // A day just added or copied is the one to work on.
  useEffect(() => { if (block.days.length === count.current + 1 && picked !== ALL && !block.days.at(-1)!.rest) pick(block.days.at(-1)!.id); count.current = block.days.length; }, [block.days, picked]);
  const all = picked === ALL, one = block.days.find((d) => d.id === picked) ?? block.days[0];
  const day = all || one?.rest ? undefined : one, n = block.days.findIndex((d) => d.id === day?.id);
  return (
    <div className="planwork">
      <nav className="daylist" aria-label="Dni cyklu">
        <button type="button" aria-pressed={all} onClick={() => pick(ALL)}><b>Cały cykl</b></button>
        {block.days.map((d, i) => { const v = volume(d.rest ? [] : d.items, exercises); return (
          <button type="button" key={d.id} {...act.drop(d.id)} className={d.rest ? 'off' : ''} aria-pressed={!all && d.id === one?.id} onClick={() => pick(d.id)}><i>{i + 1}</i><span>{d.rest ? 'Wolne' : d.name || 'Trening'}{!d.rest && <small>{v.sets ? `${v.sets} serii · ${v.minutes} min` : 'pusty'}</small>}</span></button>
        ); })}
        <button type="button" className="new" onClick={() => addDay(false)}>+ Dzień treningowy</button>
        <button type="button" className="new" onClick={() => addDay(true)}>+ Dzień wolny</button>
      </nav>
      <div className="plan">{all ? <CycleBoard block={block} exercises={exercises} act={act} onOpen={pick} /> : one && <Session key={one.id} block={block} d={one} i={block.days.indexOf(one)} last={one === block.days.at(-1)} exercises={exercises} act={act} onUse={setActive} />}
        <small className="muted">⠿ przeciągnij, żeby zmienić kolejność albo przenieść na inny dzień{!all && ' z listy'}</small></div>
      <aside className="planside">{side}
        {day && <section className="card"><h2>{n + 1}. {day.name || 'Trening'}</h2><SessionBars block={block} day={day} exercises={exercises} active={active} /></section>}
        {all && <Analysis block={block} exercises={exercises} />}
      </aside>
    </div>
  );
}
const ALL = 'all';
/** The day last worked on, by plan, so that a look at another part does not lose it. */
const lastDay = new Map<string, string>();
/** Opens the editor at a day. */
export const openDay = (block: Block, day: string) => { lastDay.set(block.id, day); go(`plan/${block.id}`); };

/** The order of the days in one line; days off take only as much place as they need. */
export function CycleStrip({ block, exercises }: { block: Block; exercises: Exercise[] }) {
  return <ol className="cyclestrip" aria-label="Kolejność dni">{block.days.map((d, i) => { const v = volume(d.rest ? [] : d.items, exercises); return (
    <li key={d.id} className={d.rest ? 'off' : ''}><button type="button" onClick={() => openDay(block, d.id)}><b>{i + 1}. {d.rest ? 'Wolne' : d.name || 'Trening'}</b>{!d.rest && <small>{v.sets ? `${v.sets} serii · ${v.minutes} min` : 'pusty'}</small>}{block.status === 'active' && i === block.pos && <em>teraz</em>}</button></li>); })}</ol>;
}
/** The trainings of the cycle side by side, to compare; a click opens one. With `act` exercises can be moved between them. */
export function CycleBoard({ block, exercises, act, onOpen }: { block: Block; exercises: Exercise[]; act?: TableActions; onOpen: (day: string) => void }) {
  return <div className="cycleview">{block.days.map((d, i) => !d.rest && (
    <section key={d.id} className="card" {...act?.drop(d.id)}>
      <button type="button" className="dayhead" onClick={() => onOpen(d.id)}><b>{i + 1}. {d.name || 'Trening'}</b><span>Edytuj ›</span></button>
      <ul className="boardlist">{d.items.map((p) => { const ex = exercises.find((e) => e.id === p.exerciseId), role = roleOf(p, ex, block); return (
        <li key={p.id} className={supersetOf(d.items, p.id).length ? 'super' : ''} {...act?.drop(d.id, p.id)}>
          {act && <span className="handle" draggable title="Przeciągnij" onDragStart={() => act.dragStart(d.id, p.id)}>⠿</span>}
          {act ? <button type="button" className="exname" onClick={() => act.edit(d.id, p.id)}>{p.key && '★ '}{ex?.name ?? '(usunięte)'}</button> : <b className="exname">{p.key && '★ '}{ex?.name ?? '(usunięte)'}</b>}
          <b>{protocolLabel(p.protocol)}</b>
          <small>{ROLES.find(([r]) => r === role)?.[1]}{p.optional && ', opcjonalne'}{ex && <KgLine p={p} ex={ex} block={block} />}</small>
        </li>); })}</ul>
      <SessionSummary block={block} day={d} exercises={exercises} brief />
    </section>
  ))}</div>;
}

function Session({ block, d, i, last, exercises, act, onUse }: { block: Block; d: Day; i: number; last: boolean; exercises: Exercise[]; act: TableActions; onUse: (item: string | null) => void }) {
  const v = volume(d.rest ? [] : d.items, exercises);
  return (
    <section {...act.drop(d.id)} className={`session ${d.rest ? 'restday' : ''}`} onMouseEnter={() => onUse(null)} onFocus={() => onUse(null)}>
      <header>
        <b>{i + 1}.</b>
        {d.rest ? <span className="grow">Wolne</span> : <input className="grow" aria-label={`Nazwa dnia ${i + 1}`} value={d.name} placeholder="Nazwa sesji" onChange={(e) => { const name = e.target.value; act.setDay(d.id, (x) => ({ ...x, name })); }} />}
        {v.sets > 0 && <small>{character(v.split)} · {v.sets} serii · {v.minutes} min</small>}
        <details className="menu" onClick={(e) => { if ((e.target as HTMLElement).closest('div')) e.currentTarget.open = false; }} onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) e.currentTarget.open = false; }}><summary aria-label={`Dzień ${i + 1}: więcej`} title="Więcej">⋯</summary><div>
        <button type="button" onClick={() => act.setDay(d.id, (x) => ({ ...x, rest: !d.rest }))}>{d.rest ? 'Zrób dzień treningowy' : 'Zrób dzień wolny'}</button>
        <button type="button" aria-label={`Dzień ${i + 1} wyżej`} disabled={!i} onClick={() => act.moveDay(i, -1)}>↑ Wcześniej w cyklu</button>
        <button type="button" aria-label={`Dzień ${i + 1} niżej`} disabled={last} onClick={() => act.moveDay(i, 1)}>↓ Później w cyklu</button>
        <button type="button" onClick={() => act.copyDay(d)}>Kopiuj dzień</button>
        <button type="button" aria-label={`Usuń dzień ${i + 1}`} className="down" onClick={() => act.removeDay(d)}>Usuń dzień</button></div></details>
      </header>
      {!d.rest && (
        <div className="body">
            <table>{d.items.length > 0 && <thead><tr><th /><th>Ćwiczenie</th><th>Serie</th><th>Ciężar na start</th><th>Przerwa</th><th>Rola</th></tr></thead>}<tbody onMouseLeave={() => onUse(null)}>
              {d.items.map((p, n) => <ItemRow key={p.id} items={d.items} next={exercises.find((e) => e.id === d.items[n + 1]?.exerciseId)?.name} onHover={() => onUse(p.id)} block={block} p={p} ex={exercises.find((e) => e.id === p.exerciseId)} day={d.id} act={act} />)}
            </tbody></table>
            <button type="button" className="addrow" onClick={() => act.add(d.id)}>+ Dodaj ćwiczenie</button>
        </div>
      )}
    </section>
  );
}

function ItemRow({ items, next, onHover, block, p, ex, day, act }: { items: PlanItem[]; /** Name of the next exercise. */ next?: string; onHover: () => void; block: Block; p: PlanItem; ex?: Exercise; day: string; act: TableActions }) {
  const set = (fn: (x: PlanItem) => PlanItem) => act.setDay(day, (d) => ({ ...d, items: d.items.map((x) => (x.id === p.id ? fn(x) : x)) }));
  const role = roleOf(p, ex, block), name = ex?.name ?? '(usunięte)';
  const group = supersetOf(items, p.id), joined = joinedNext(items, p.id), link = () => act.setDay(day, (d) => ({ ...d, items: linkNext(d.items, p.id, !joined, uid()) }));
  return (
    <tr className={`ex ${group.length ? 'super' : ''} ${joined ? 'joined' : ''}`} onMouseEnter={onHover} {...act.drop(day, p.id)}>
      <td className="handle" draggable title="Przeciągnij" onDragStart={() => act.dragStart(day, p.id)}>⠿</td>
      <td className="name"><div>
        <button type="button" className="star" aria-label={`${name}: priorytetowe`} title="Priorytetowe" aria-pressed={!!p.key} onClick={() => set((x) => ({ ...x, key: !x.key, optional: x.key ? x.optional : false }))}>{p.key ? '★' : '☆'}</button>
        <button type="button" onClick={() => act.edit(day, p.id)} title="Rozgrzewka, powtórzenia, uwagi">{name}</button>
      </div><div className="extra">{ex && <KgLine p={p} ex={ex} block={block} />}<span className="style">{gives(p) === 'lekkie' ? <i className="easy" /> : <>{/siła/.test(gives(p)) && <i className="strength" />}{/hip/.test(gives(p)) && <i className="mass" />}</>}{gives(p)}</span><button type="button" className="opt" aria-label={`${name}: opcjonalne`} title="Opcjonalne: liczy się za pół" aria-pressed={p.optional} onClick={() => set((x) => ({ ...x, optional: !x.optional, key: x.optional ? x.key : false }))}>opc.</button>{next && <button type="button" className="link" aria-pressed={joined} aria-label={`${name}: superseria z następnym`} title={joined ? `Superseria z: ${next}. Dotknij, żeby rozłączyć` : `Połącz w superserię z: ${next}`} onClick={link}>{joined ? '↓ superseria' : '+ superseria'}</button>}</div></td>
      <td className="setscell"><NumInput label={`${name}: liczba serii`} value={p.protocol.sets} onChange={(n) => n && set((x) => ({ ...x, protocol: { ...x.protocol, sets: Math.min(30, Math.max(1, Math.round(n))) } }))} /><small>×</small>
        <select aria-label={`${name}: typ`} value={methodOf(p.protocol)} onChange={(e) => { const m = e.target.value; if (m === OTHER) act.edit(day, p.id); else set((x) => switchMethod(x, m)); }}>{methodsOf(ex, p.protocol).map((m) => <option key={m}>{m}</option>)}<option value={OTHER}>Inny…</option></select></td>
      <td className="startcell">{hasWeight(p.protocol, ex) && (p.start?.kg ? <button type="button" title="Ciężar na start" onClick={() => act.start(p.id)}>{startLabel(p, ex) || 'start: kg'}</button>
        : <><NumInput label={`${name}: start, % maksa`} value={p.start?.pct} placeholder={String(usualPct(p.protocol))} onChange={(n) => set((x) => ({ ...x, start: n ? { ...x.start, pct: Math.min(200, n) } : null }))} /><small title="Ciężar na start: % maksa. Szara liczba działa sama, gdy ćwiczenia jeszcze nie robiłeś">% maks</small></>)}</td>
      <td className="rest">{joined ? <small>bez przerwy</small> : <><NumInput label={`${name}: przerwa w sekundach`} value={p.restSec} onChange={(n) => set((x) => ({ ...x, restSec: Math.round(n ?? 0) }))} /><small>s</small></>}</td>
      <td><select className={`role ${role}`} aria-label={`${name}: rola`} value={role} onChange={(e) => { const next = e.target.value as Role; set((x) => ({ ...x, role: next })); }}>{ROLES.map(([r, l]) => <option key={r} value={r}>{l}</option>)}</select></td>
    </tr>
  );
}

const OTHER = 'other';
