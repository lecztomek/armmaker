import { minutesOf, setMarks } from './review.ts';
import { SetBar, SetLegend } from './SetBar.tsx';
import { Fragment, useMemo, useState } from 'react';
import type { Hand, Workout, WorkoutItem } from './types.ts';
import { DirIcon } from './Dir.tsx';
import { effortText, fmt, fmtDate, handsOf, handSummary, newestFirst, nextTime, plural, protocolLabel, summary, topValue, variantKey, warmText } from './logic.ts';
import { PastSheet } from './Training.tsx';
import { useStore } from './store.ts';
import { Chips, go, Header, NextTime, useWide } from './ui.tsx';

const MONTHS = ['Styczeń', 'Luty', 'Marzec', 'Kwiecień', 'Maj', 'Czerwiec', 'Lipiec', 'Sierpień', 'Wrzesień', 'Październik', 'Listopad', 'Grudzień'];
const DAY = ['nd', 'pn', 'wt', 'śr', 'cz', 'pt', 'sb'];
const PAGE = 40;
type Kind = 'all' | 'training' | 'test' | 'sparring';
const setsOf = (w: Workout) => w.items.reduce((n, i) => n + (i.skipped ? 0 : i.sets.filter((x) => x.done).length), 0);

/** Change of the top weight against the previous time the same sets were done (in the same place, if it matters). */
function changes(done: Workout[], perPlace: (id: string) => boolean): Map<WorkoutItem, Partial<Record<Hand, number>>> {
  const last = new Map<string, number>(), out = new Map<WorkoutItem, Partial<Record<Hand, number>>>();
  for (const w of [...done].reverse()) for (const i of w.items) for (const h of handsOf(i.twoHanded)) {
    const v = i.skipped ? null : topValue(i, h), key = `${variantKey(i)}|${perPlace(i.exerciseId) ? w.location : ''}|${h}`, was = last.get(key);
    if (v == null) continue;
    if (was != null && was !== v) out.set(i, { ...out.get(i), [h]: v - was });
    last.set(key, v);
  }
  return out;
}

/** Everything done, as one table: a line per training and a row per exercise. */
export function History() {
  const { workouts, exercises, blocks } = useStore();
  const [adding, setAdding] = useState(false), [picked, setKind] = useState<Kind | null>(null), [only, setOnly] = useState(''), [shown, setShown] = useState(PAGE), [open, setOpen] = useState<string | null | undefined>(undefined), wide = useWide(), span = wide ? 6 : 3;
  const done = useMemo(() => workouts.filter((w) => w.status === 'done').sort(newestFirst), [workouts]);
  const isKind = (w: Workout, k: Kind) => k === 'all' || w.kind === k || (k === 'training' && w.kind === 'free');
  // Trainings first; tests and sparrings on demand.
  const kind = picked ?? (done.some((w) => isKind(w, 'training')) ? 'training' : 'all');
  const diff = useMemo(() => changes(done, (id) => !!exercises.find((e) => e.id === id)?.perLocation), [done, exercises]);
  const list = done.filter((w) => isKind(w, kind) && (!only || w.items.some((i) => i.exerciseId === only && !i.skipped)));
  const used = exercises.filter((e) => e.id === only || done.some((w) => isKind(w, kind) && w.items.some((i) => i.exerciseId === e.id))).sort((a, b) => a.name.localeCompare(b.name, 'pl'));
  const months = new Map<string, Workout[]>();
  for (const w of list.slice(0, shown)) months.set(w.date.slice(0, 7), [...(months.get(w.date.slice(0, 7)) ?? []), w]);
  const kinds = ([['training', 'Treningi'], ['test', 'Testy maksów'], ['sparring', 'Sparingi'], ['all', 'Wszystko']] as const).filter(([k]) => k === 'all' || k === kind || done.some((w) => isKind(w, k)));
  const dirOf = (id: string) => exercises.find((e) => e.id === id)?.direction;
  const cell = (i: WorkoutItem, h: Hand) => { const d = diff.get(i)?.[h]; return <>{handSummary(i, h).split(', ').map((t) => {
    // „36 kg × 5/5/5” reads quicker in a column as 36 kg and 3×5.
    const [kg, reps] = t.includes(' kg × ') ? t.split(' kg × ') : ['', t], list = reps.replace(' s', '').split('/');
    return <span key={t} className="did">{kg && <b>{kg} kg</b>} {list.length > 1 && list.every((r) => r === list[0]) ? `${list.length}×${list[0]}${reps.endsWith(' s') ? ' s' : ''}` : reps}</span>;
  })}{d != null && <em className={d > 0 ? 'up' : 'down'}> {d > 0 ? '▲' : '▼'}{fmt(Math.abs(d))}</em>}</>; };
  return (
    <main className="broad">
      <Header title="Historia"><button type="button" className="primary" onClick={() => setAdding(true)}>+ Dopisz trening</button></Header>
      <div className="histbar">
        {used.length > 1 && <select aria-label="Pokaż ćwiczenie" value={only} onChange={(e) => setOnly(e.target.value)}><option value="">Wszystkie ćwiczenia</option>{used.map((e) => <option key={e.id} value={e.id}>{e.name}</option>)}</select>}
        {kinds.length > 2 && <Chips label="Rodzaj" options={kinds} value={kind} onChange={setKind} />}
      </div>
      {list.some((w) => w.items.some((i) => setMarks(i).length)) && <SetLegend />}
      {adding && <PastSheet onClose={() => setAdding(false)} />}
      {!done.length && <p className="empty">Tu pojawią się zakończone treningi.</p>}
      {done.length > 0 && !list.length && <p className="empty">Nic nie pasuje.</p>}
      {[...months].map(([m, ws]) => (
        <section key={m} className="month">
          <h2>{MONTHS[Number(m.slice(5)) - 1]} {m.slice(0, 4)}<small>{plural(ws.length, 'wpis', 'wpisy', 'wpisów')} · {plural(ws.reduce((n, w) => n + setsOf(w), 0), 'seria', 'serie', 'serii')}</small></h2>
          <table className="log">
            <colgroup><col className="c-name" />{wide && <col className="c-type" />}<col className="c-hand" /><col className="c-hand" />{wide && <><col className="c-warm" /><col className="c-feel" /></>}</colgroup>
            {wide && <thead><tr><th>Ćwiczenie</th>{wide && <th>Serie</th>}<th>Prawa</th><th>Lewa</th>{wide && <><th>Rozgrzewka</th><th>Jak poszło</th></>}</tr></thead>}
            {ws.map((w) => {
              const items = w.items.filter((i) => !only || i.exerciseId === only), full = wide || !!only || (open === undefined ? list[0].id : open) === w.id;
              return (
                <tbody key={w.id}>
                  <tr className={`session k-${w.kind}`}><td colSpan={span}><button type="button" className="history" aria-expanded={wide ? undefined : full} onClick={() => (wide || only ? go(`trening/${w.id}`) : setOpen(full ? null : w.id))}>
                    <b className="when">{Number(w.date.slice(8))}<small>{DAY[new Date(`${w.date}T12:00:00Z`).getUTCDay()]}</small></b><span><b>{w.title}</b><small>{[fmtDate(w.date), w.location, setsOf(w) > 0 && w.kind !== 'test' && plural(setsOf(w), 'seria', 'serie', 'serii'), w.kind !== 'sparring' && minutesOf(w) && `${minutesOf(w)} min`].filter(Boolean).join(' · ')}</small><SetBar marks={items.filter((i) => !(i.skipped && i.optional)).flatMap((i) => setMarks(i))} /></span><i aria-hidden="true">{wide || only ? '›' : full ? '▴' : '▾'}</i>
                  </button></td></tr>
                  {full && w.kind === 'sparring' && <tr><td colSpan={span} className="muted">{[`Regeneracja: ${plural(w.recoveryDays ?? 0, 'dzień', 'dni', 'dni')}`, w.log].filter(Boolean).join(' · ')}</td></tr>}
                  {!wide && full && items.length > 0 && <tr className="subhead"><th>Ćwiczenie</th><th>Prawa</th><th>Lewa</th></tr>}
                  {full && items.map((i) => {
                    const none = i.skipped || !i.sets.some((x) => x.done), warm = warmText(i), feel = effortText(i), next = nextTime(workouts, w, i, exercises, blocks);
                    return (
                      <Fragment key={i.id}><tr className={`${none ? 'skipped' : ''} ${next.length ? 'hasnext' : ''}`}>
                        <td><span className="named"><DirIcon small d={dirOf(i.exerciseId)} /><span>{i.name}{!wide && <small>{[i.protocol.type !== 'test' && protocolLabel(i.protocol), warm && `rozgrzewka ${warm}`, feel].filter(Boolean).join(' · ')}</small>}<SetBar marks={none && i.optional ? [] : setMarks(i)} /></span></span></td>
                        {wide && <td>{i.protocol.type === 'test' ? 'test' : protocolLabel(i.protocol)}</td>}
                        {none || i.twoHanded || i.protocol.type === 'free' ? <td colSpan={2}>{none ? 'pominięte' : i.protocol.type === 'free' ? summary(i) : cell(i, 'B')}</td> : <><td>{cell(i, 'P')}</td><td>{cell(i, 'L')}</td></>}
                        {wide && <><td className="warmline">{warm}</td><td>{feel}</td></>}
                      </tr>
                      {next.length > 0 && <tr className="nexttime"><td colSpan={span}><NextTime lines={next} /></td></tr>}</Fragment>
                    );
                  })}
                  {!wide && full && !only && <tr className="openrow"><td colSpan={span}><button type="button" className="ghost wide" onClick={() => go(`trening/${w.id}`)}>Otwórz i popraw</button></td></tr>}
                </tbody>
              );
            })}
          </table>
        </section>
      ))}
      {list.length > shown && <button type="button" className="ghost wide" onClick={() => setShown(shown + PAGE)}>Pokaż starsze ({list.length - shown})</button>}
    </main>
  );
}
