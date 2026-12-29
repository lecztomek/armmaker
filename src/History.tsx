import { lastTraining, minutesOf, setMarks } from './review.ts';
import { SetBar, SetLegend } from './SetBar.tsx';
import { Fragment, useMemo, useState, type ReactNode } from 'react';
import { ProgressChart } from './Chart.tsx';
import { allSeries } from './forecast.ts';
import type { Hand, Workout, WorkoutItem } from './types.ts';
import { Did } from './Did.tsx';
import { effortText, fmt, fmtDate, handsOf, newestFirst, nextTime, plural, protocolLabel, summary, topValue, variantKey, warmText } from './logic.ts';
import { PastSheet } from './Training.tsx';
import { useStore } from './store.ts';
import { Chips, go, Head, Header, NextTime, useWide } from './ui.tsx';

const MONTHS = ['Styczeń', 'Luty', 'Marzec', 'Kwiecień', 'Maj', 'Czerwiec', 'Lipiec', 'Sierpień', 'Wrzesień', 'Październik', 'Listopad', 'Grudzień'];
const DAY = ['nd', 'pn', 'wt', 'śr', 'cz', 'pt', 'sb'];
const PAGE = 40;
type Kind = 'all' | 'training' | 'test' | 'sparring';
const setsOf = (w: Workout) => w.items.reduce((n, i) => n + (i.skipped ? 0 : i.sets.filter((x) => x.done).length), 0);

/** Change of the top weight against the previous time the same sets were done (in the same place, if it matters). */
interface Diff { d: number; was: number; date: string }
function changes(done: Workout[], perPlace: (id: string) => boolean): Map<WorkoutItem, Partial<Record<Hand, Diff>>> {
  const last = new Map<string, { v: number; date: string }>(), out = new Map<WorkoutItem, Partial<Record<Hand, Diff>>>();
  for (const w of [...done].reverse()) for (const i of w.items) for (const h of handsOf(i.twoHanded)) {
    const v = i.skipped ? null : topValue(i, h), key = `${variantKey(i)}|${perPlace(i.exerciseId) ? w.location : ''}|${h}`, was = last.get(key);
    if (v == null) continue;
    if (was) out.set(i, { ...out.get(i), [h]: { d: v - was.v, was: was.v, date: was.date } });
    last.set(key, { v, date: w.date });
  }
  return out;
}

const arrow = (d: number) => (d > 0 ? '▲' : d < 0 ? '▼' : '=');
/** A tested max: the result, how much it moved since the previous test and what it was then. */
function Tested({ v, x }: { v: number | null; x?: Diff }) {
  if (v == null) return <>–</>;
  return <span className="tested"><b>{fmt(v)}<small> kg</small></b>{x ? <><em className={x.d > 0 ? 'up' : x.d < 0 ? 'down' : 'same'}>{x.d ? `${arrow(x.d)} ${x.d > 0 ? '+' : '−'}${fmt(Math.abs(x.d))} kg` : 'bez zmian'}</em><small>było {fmt(x.was)}</small></> : <em className="same">pierwszy<span className="desk"> test</span></em>}</span>;
}
/** Everything done, a table per training with a row per exercise. */
export function History({ at }: { at?: string }) {
  const { workouts, exercises, blocks } = useStore();
  const [adding, setAdding] = useState(false), [picked, setKind] = useState<Kind | null>(() => (at === 'testy' ? 'test' : at && workouts.some((w) => w.id === at && w.kind !== 'training' && w.kind !== 'free') ? 'all' : null)), [only, setOnly] = useState(''), [shown, setShown] = useState(PAGE), [open, setOpen] = useState<string | null | undefined>(at === 'testy' ? undefined : at), wide = useWide();
  const done = useMemo(() => workouts.filter((w) => w.status === 'done').sort(newestFirst), [workouts]);
  const isKind = (w: Workout, k: Kind) => k === 'all' || w.kind === k || (k === 'training' && w.kind === 'free');
  // Trainings first; tests and sparrings on demand.
  const kind = picked ?? (done.some((w) => isKind(w, 'training')) ? 'training' : 'all');
  const diff = useMemo(() => changes(done, (id) => !!exercises.find((e) => e.id === id)?.perLocation), [done, exercises]);
  const list = done.filter((w) => isKind(w, kind) && (!only || w.items.some((i) => i.exerciseId === only && !i.skipped)));
  const used = exercises.filter((e) => e.id === only || done.some((w) => isKind(w, kind) && w.items.some((i) => i.exerciseId === e.id))).sort((a, b) => a.name.localeCompare(b.name, 'pl'));
  const months = new Map<string, Workout[]>();
  for (const w of list.slice(0, shown)) months.set(w.date.slice(0, 7), [...(months.get(w.date.slice(0, 7)) ?? []), w]);
  const kinds = ([['all', 'Wszystko'], ['training', 'Treningi'], ['test', wide ? 'Testy maksów' : 'Testy'], ['sparring', 'Sparingi']] as const).filter(([k]) => k === 'all' || k === kind || done.some((w) => isKind(w, k)));
  const cell = (i: WorkoutItem, h: Hand) => { if (i.protocol.type === 'test') return <Tested v={topValue(i, h)} x={diff.get(i)?.[h]} />; const d = diff.get(i)?.[h]?.d; return <><Did i={i} h={h} />{!!d && <em className={d > 0 ? 'up' : 'down'}> {d > 0 ? '▲' : '▼'}{fmt(Math.abs(d))}</em>}</>; };
  const since = (i: WorkoutItem) => (i.protocol.type === 'test' ? Object.values(diff.get(i) ?? {})[0]?.date : undefined);
  /** How a day of tests went, counted by hand. */
  const moved = (items: WorkoutItem[]) => {
    const all = items.filter((i) => !i.skipped).flatMap((i) => Object.values(diff.get(i) ?? {}).map((x) => x.d)), up = all.filter((d) => d > 0).length, down = all.filter((d) => d < 0).length;
    return all.length > 0 && <span className="moved">{up > 0 && <em className="up">▲ {up} w górę</em>}{down > 0 && <em className="down">▼ {down} w dół</em>}{all.length > up + down && <em className="same">{all.length - up - down} bez zmian</em>}</span>;
  };
  /** In the list only what did not go to plan is worth a word. */
  const short = (w: Workout) => { const m = w.items.filter((i) => !(i.skipped && i.optional)).flatMap((i) => setMarks(i)), hit = m.filter((x) => x === 'hit').length; return m.length > 0 && (hit === m.length ? <small className="allhit">✓ cel w każdej serii</small> : <small className="nothit">cel w {hit} z {m.length} serii</small>); };
  const table = (w: Workout) => {
      const items = w.items.filter((i) => !only || i.exerciseId === only), tests = w.kind === 'test', cols = wide && !tests, still = !!only || kind === 'test', full = wide || still || (open === undefined ? list[0].id : open) === w.id;
      return (
        <table className={`log ${full ? 'open' : ''} ${tests ? 'tests' : ''}`} key={w.id}>
          <colgroup><col className="c-name" />{cols && <col className="c-type" />}<col className="c-hand" /><col className="c-hand" />{cols && <><col className="c-feel" /><col className="c-next" /></>}</colgroup>
          <tbody>
          <tr className={`session k-${w.kind}`}><td colSpan={cols ? 6 : 3}><button type="button" className="history" aria-expanded={wide || still ? undefined : full} onClick={() => (wide || still ? go(wide ? `trening/${w.id}/popraw` : `trening/${w.id}`) : setOpen(full ? null : w.id))}>
            <b className="when">{Number(w.date.slice(8))}<small>{DAY[new Date(`${w.date}T12:00:00Z`).getUTCDay()]}</small></b><span><b>{w.title}</b><small>{[fmtDate(w.date), w.location, setsOf(w) > 0 && w.kind !== 'test' && plural(setsOf(w), 'seria', 'serie', 'serii'), w.kind !== 'sparring' && minutesOf(w) && `${minutesOf(w)} min`].filter(Boolean).join(' · ')}</small>{tests && moved(items)}{!full && !tests && <SetBar marks={items.filter((i) => !(i.skipped && i.optional)).flatMap((i) => setMarks(i))} />}</span><i aria-hidden="true">{wide ? 'Popraw ✎' : still ? '›' : full ? '▴' : '▾'}</i>
          </button></td></tr>
          {wide && (w.kind === 'training' || w.kind === 'free') && (() => { const how = lastTraining(w, workouts, exercises); return <tr className="how"><td colSpan={6}><b className={how.grade === 'flat' ? '' : how.grade}>{how.grade === 'up' ? '▲ ' : how.grade === 'down' ? '▼ ' : ''}{how.word}</b>{how.planned > 0 && <span>{how.done} z {how.planned} serii planu</span>}</td></tr>; })()}
          {full && w.kind === 'sparring' && <tr><td colSpan={cols ? 6 : 3} className="muted">{[`Regeneracja: ${plural(w.recoveryDays ?? 0, 'dzień', 'dni', 'dni')}`, w.log].filter(Boolean).join(' · ')}</td></tr>}
          {full && items.length > 0 && <tr className="subhead"><th>Ćwiczenie</th>{cols && <th>Serie</th>}<th>Prawa</th><th>Lewa</th>{cols && <><th>Jak poszło</th><th className="c-rec">{items.some((i) => nextTime(workouts, w, i, exercises, blocks).length) && 'Następnym razem'}</th></>}</tr>}
          {full && items.map((i) => {
            const none = i.skipped || !i.sets.some((x) => x.done), warm = warmText(i), feel = effortText(i), next = nextTime(workouts, w, i, exercises, blocks);
            return (
              <Fragment key={i.id}><tr className={`${none ? 'skipped' : ''} ${next.length ? 'hasnext' : ''} ${i.log?.trim() ? 'hasnote' : ''}`}>
                <td><span className="named"><span><b>{i.name}</b>{!wide && <small>{[i.protocol.type !== 'test' && protocolLabel(i.protocol), warm && `rozgrzewka ${warm}`, feel].filter(Boolean).join(' · ')}</small>}{since(i) && <small>poprzedni test {fmtDate(since(i)!)}</small>}{wide && warm && <small>rozgrzewka {warm}</small>}<SetBar marks={none && i.optional ? [] : setMarks(i)} /></span></span></td>
                {cols && <td>{i.protocol.type === 'test' ? 'test' : protocolLabel(i.protocol)}</td>}
                {none || i.twoHanded || i.protocol.type === 'free' ? <td colSpan={2}>{none ? 'pominięte' : i.protocol.type === 'free' ? summary(i) : cell(i, 'B')}</td> : <><td>{cell(i, 'P')}</td><td>{cell(i, 'L')}</td></>}
                {cols && <><td>{feel}</td><td className="c-rec">{next.length > 0 && <NextTime lines={next} />}</td></>}
              </tr>
              {i.log?.trim() && <tr className="noted"><td colSpan={cols ? 6 : 3}><p><small>Notatka</small> {i.log.trim()}</p></td></tr>}
              {!wide && next.length > 0 && <tr className="nexttime"><td colSpan={cols ? 6 : 3}><NextTime lines={next} /></td></tr>}</Fragment>
            );
          })}
          {!wide && full && !still && <tr className="openrow"><td colSpan={cols ? 6 : 3}><button type="button" className="ghost wide" onClick={() => go(`trening/${w.id}`)}>Otwórz i popraw</button></td></tr>}
        </tbody></table>
      );
  };
  // On a computer: the list on the left, the chosen one on the right; a chosen exercise shows all its sessions to compare.
  const chosen = list.find((w) => w.id === open) ?? list[0];
  const pickOne = (id: string) => { setOpen(id); history.replaceState(null, '', `#/historia/${id}`); };
  return (
    <main className="broad">
      <Header title="Historia"><button type="button" className="primary" onClick={() => setAdding(true)}>+ Dopisz trening</button></Header>
      <div className="histbar">
        {kinds.length > 2 && <Chips label="Rodzaj" options={kinds} value={kind} onChange={setKind} />}
        {used.length > 1 && <select aria-label="Pokaż ćwiczenie" value={only} onChange={(e) => setOnly(e.target.value)}><option value="">Wszystkie ćwiczenia</option>{used.map((e) => <option key={e.id} value={e.id}>{e.name}</option>)}</select>}
      </div>
      {kind === 'test' && list.length > 0 && <button type="button" className="jump" onClick={() => go('maksy')}>Rekordy i wykresy maksów ›</button>}
      {!(wide && only) && list.some((w) => w.items.some((i) => setMarks(i).length)) && <SetLegend />}
      {adding && <PastSheet onClose={() => setAdding(false)} />}
      {!done.length && <p className="empty">Tu pojawią się zakończone treningi.</p>}
      {done.length > 0 && !list.length && <p className="empty">Nic nie pasuje.</p>}
      {wide && list.length > 0 && kind === 'test' && <section className="card"><table className="data rows"><thead><tr><th>Data</th><th>Ćwiczenie</th><th>Prawa</th><th>Lewa</th><th>Poprzedni test</th><th>Miejsce</th></tr></thead>
        <tbody>{list.slice(0, shown).flatMap((w) => w.items.filter((i) => !only || i.exerciseId === only).map((i, n) => <tr key={i.id} className={`link ${n ? '' : 'day'}`} onClick={() => go(`trening/${w.id}/popraw`)}><td>{!n && <b>{fmtDate(w.date)}</b>}</td><td><button type="button" className="cell">{i.name}</button>{i.log?.trim() && <small className="rownote">{i.log.trim()}</small>}</td>{i.twoHanded ? <td colSpan={2}>{cell(i, 'B')}</td> : <><td>{cell(i, 'P')}</td><td>{cell(i, 'L')}</td></>}<td className="muted">{since(i) ? fmtDate(since(i)!) : '–'}</td><td>{w.location}</td></tr>))}</tbody></table>
        {list.length > shown && <button type="button" className="ghost" onClick={() => setShown(shown + PAGE)}>Pokaż starsze ({list.length - shown})</button>}</section>}
      {wide && list.length > 0 && kind !== 'test' && only && <Compare id={only} list={list} shown={shown} cell={cell} onMore={() => setShown(shown + PAGE)} />}
      {wide && list.length > 0 && kind !== 'test' && !only && <div className="master">
        <nav className="mlist" aria-label="Lista treningów">{[...months].map(([m, ws]) => <div key={m}><h3>{MONTHS[Number(m.slice(5)) - 1]} {m.slice(0, 4)}<small>{ws.length}</small></h3>
          {ws.map((w) => <button type="button" key={w.id} aria-pressed={w.id === chosen.id} onClick={() => pickOne(w.id)}><b className="when">{Number(w.date.slice(8))}<small>{DAY[new Date(`${w.date}T12:00:00Z`).getUTCDay()]}</small></b>
            <span><b>{w.title}</b><small>{[w.location, w.kind !== 'sparring' && w.kind !== 'test' && plural(setsOf(w), 'seria', 'serie', 'serii'), w.kind !== 'sparring' && minutesOf(w) && `${minutesOf(w)} min`].filter(Boolean).join(' · ')}</small>{w.kind === 'test' ? moved(w.items) : short(w)}</span></button>)}</div>)}
          {list.length > shown && <button type="button" className="ghost" onClick={() => setShown(shown + PAGE)}>Pokaż starsze ({list.length - shown})</button>}</nav>
        <div className="mdetail">{table(chosen)}</div>
      </div>}
      {!wide && [...months].map(([m, ws]) => (
        <section key={m} className="month">
          <h2>{MONTHS[Number(m.slice(5)) - 1]} {m.slice(0, 4)}<small>{plural(ws.length, 'wpis', 'wpisy', 'wpisów')} · {plural(ws.reduce((n, w) => n + setsOf(w), 0), 'seria', 'serie', 'serii')}</small></h2>
            {ws.map(table)}
        </section>
      ))}
      {!wide && list.length > shown && <button type="button" className="ghost wide" onClick={() => setShown(shown + PAGE)}>Pokaż starsze ({list.length - shown})</button>}
    </main>
  );
}

/** One exercise through time: its chart and a row per session. */
function Compare({ id, list, shown, cell, onMore }: { id: string; list: Workout[]; shown: number; cell: (i: WorkoutItem, h: Hand) => ReactNode; onMore: () => void }) {
  const { workouts, exercises, blocks } = useStore(), name = exercises.find((e) => e.id === id)?.name ?? '';
  const rows = list.flatMap((w) => w.items.filter((i) => i.exerciseId === id && !i.skipped).map((i) => ({ w, i })));
  const lines = allSeries(workouts.filter((w) => w.status === 'done'), exercises).filter((x) => x.exerciseId === id && x.points.length > 1).sort((a, b) => Number(b.kind === 'work') - Number(a.kind === 'work') || b.points.length - a.points.length), [key, setKey] = useState(''), line = lines.find((x) => x.key === key) ?? lines[0];
  return (
    <>
      {line && <section className="card"><Head title={name} note={plural(rows.length, 'wynik', 'wyniki', 'wyników')} />
        {lines.length > 1 && <Chips label="Które serie" options={lines.map((x) => [x.key, x.kind === 'max' ? 'Testy maksów' : x.detail] as const)} value={line.key} onChange={setKey} />}
        <ProgressChart compact height={210} series={line} plan={[]} goals={{}} now={line.points.at(-1)!.date} forecasts={[]} /></section>}
      <section className="card"><table className="data rows compare"><thead><tr><th>Data</th><th>Trening</th><th>Serie</th><th>Prawa</th><th>Lewa</th><th>Jak poszło</th><th>Następnym razem</th></tr></thead>
        <tbody>{rows.slice(0, shown).map(({ w, i }) => { const next = nextTime(workouts, w, i, exercises, blocks); return (
          <tr key={i.id} className="link" onClick={() => go(`trening/${w.id}`)}><td><button type="button" className="cell">{fmtDate(w.date)}</button></td><td>{w.title}{i.log?.trim() && <small className="rownote">{i.log.trim()}</small>}</td><td>{i.protocol.type === 'test' ? 'test' : protocolLabel(i.protocol)}</td>
            {i.twoHanded || i.protocol.type === 'free' ? <td colSpan={2}>{i.protocol.type === 'free' ? summary(i) : cell(i, 'B')}</td> : <><td>{cell(i, 'P')}</td><td>{cell(i, 'L')}</td></>}<td>{effortText(i) || '–'}</td><td>{next.length > 0 && <NextTime lines={next} />}</td></tr>); })}</tbody></table>
        {rows.length > shown && <button type="button" className="ghost" onClick={onMore}>Pokaż starsze ({rows.length - shown})</button>}</section>
    </>
  );
}
