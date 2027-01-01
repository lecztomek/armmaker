import { History } from './History.tsx';
import { reserveText } from './path.ts';
import { testAdvice, planTests } from './advice.ts';
import { joinedNext, linkNext, nextInSuperset, supersetOf } from './superset.ts';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import type { Block, PerHand, Exercise, Hand, PlanItem, SetLog, Workout, WorkoutItem } from './types.ts';
import { dirClass, DirIcon, Photo, Thumb } from './Dir.tsx';
import {
  blockWorkouts, daysBetween, EFFORT, firstProtocol, findPrevious, handSummary, fmt, fmtDate, handsOf, hasWeight, isTimed, lastNote, lastTrained, makeItem, newestFirst, isTestable, firstWeight, trainMax, pctOf, stepOf, newSet,
  nextDay, nextTrainingDay, plural, effortText, isRated, nextTime, nextFor, shifted, tried, TRIES, tryReps, prefill, progressionLabel, rateHand, progressionOf, protocolLabel, recoveryUntil, suggest, summary, today, uid, usualPlan, warmText, warmupOf, warmupW,
} from './logic.ts';
import { musclesOf, roleOf } from './analysis.ts';
import { lastTest } from './advice.ts';
import { getState, remove, save, useStore, type State } from './store.ts';
import { Chips, Field, go, Header, Sheet, Stepper, NextTime, useWide } from './ui.tsx';
import { SessionPlan, SessionSide } from './SessionSide.tsx';
import { Elapsed, HoldTimer, type HoldSide, RestBar, useRest, useWakeLock } from './timer.tsx';
import { KgLine } from './KgLine.tsx';
import { ExerciseEditor, Grouped } from './Exercises.tsx';
import { AddPhoto, ExercisePhotos } from './photos.tsx';
import { PlanItemEditor } from './PlanItemEditor.tsx';

const ago = (date: string, now: string) => {
  const d = daysBetween(date, now);
  return d <= 0 ? 'dzisiaj' : d === 1 ? 'wczoraj' : `${d} dni temu`;
};
const isTest = (w: Workout) => w.kind === 'test';

/** Starts a max test. It belongs to the running block or, when none runs, closes the one finished last. */
export function beginTest(exercises: Exercise[]) {
  const s = getState();
  const b = s.blocks.find((x) => x.status === 'active')
    ?? s.blocks.filter((x) => x.status === 'done').sort((a, z) => (z.finishedAt ?? '').localeCompare(a.finishedAt ?? ''))[0];
  const w: Workout = {
    id: uid(), kind: 'test', blockId: b?.id ?? null, blockName: b?.name ?? '', dayIndex: null, title: 'Test maksów', date: today(),
    location: s.settings.lastLocation, startedAt: Date.now(), finishedAt: null, status: 'active',
    items: exercises.map((ex) => makeItem({ ...TEST_PLAN, id: uid(), exerciseId: ex.id }, ex)),
  };
  save('workouts', w);
  go(`trening/${w.id}`);
}

const fromDay = (block: Block, i: number, exercises: Exercise[]) => {
  const day = block.days[i];
  return {
    kind: 'training' as const, blockId: block.id, blockName: block.name, dayIndex: i, title: day.name || `Dzień ${i + 1}`, plan: day.items,
    items: day.items.flatMap((p) => { const ex = exercises.find((e) => e.id === p.exerciseId); return ex ? [makeItem({ ...p, role: roleOf(p) }, ex)] : []; }),
  };
};

/** Writes down a training that already took place. */
export function PastSheet({ onClose }: { onClose: () => void }) {
  const s = useStore(), plans = s.blocks.filter((b) => b.days.some((d) => !d.rest));
  const [date, setDate] = useState(today());
  const [place, setPlace] = useState(s.settings.lastLocation);
  const [planId, setPlanId] = useState((plans.find((b) => b.status === 'active') ?? plans[0])?.id ?? '');
  const [choice, setChoice] = useState<string | null>(null);
  const plan = plans.find((b) => b.id === planId), picked = choice ?? 'free';
  const add = () => {
    const base = picked === 'sparring' ? { kind: 'sparring' as const, blockId: plan?.id ?? null, blockName: plan?.name ?? '', dayIndex: null, title: 'Sparing', items: [], recoveryDays: 3, log: '' } : picked === 'free' || !plan
      ? { kind: 'free' as const, blockId: plan?.id ?? null, blockName: plan?.name ?? '', dayIndex: null, title: 'Wolny trening', items: [] } : fromDay(plan, Number(picked), s.exercises);
    const w: Workout = { ...base, id: uid(), date, location: place, startedAt: Date.now(), finishedAt: null, status: 'active', past: true };
    save('workouts', prefill(w, s.workouts, s.exercises));
    go(`trening/${w.id}`);
  };
  return (
    <Sheet title="Dopisz trening" onClose={onClose}>
      <Field label="Data"><input type="date" value={date} max={today()} onChange={(e) => e.target.value && setDate(e.target.value)} /></Field>
      <div className="field"><span>Miejsce</span><Chips label="Miejsce" options={s.settings.locations.map((l) => [l, l] as const)} value={place} onChange={setPlace} /></div>
      {plans.length > 0 && <Field label="Plan"><select value={planId} onChange={(e) => { setPlanId(e.target.value); setChoice(null); }}>{plans.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}<option value="">Bez planu</option></select></Field>}
      <div className="options" role="radiogroup" aria-label="Co to był za trening">
        {plan?.days.map((d, i) => !d.rest && <Option key={d.id} on={picked === String(i)} onPick={() => setChoice(String(i))} title={`${i + 1}. ${d.name || 'Trening'}`} hint={d.items.map((p) => s.exercises.find((e) => e.id === p.exerciseId)?.name).filter(Boolean).join(', ')} />)}
        <Option on={picked === 'free'} onPick={() => setChoice('free')} title="Wolny trening" hint="Ćwiczenia wybierasz sam" />
        <Option on={picked === 'sparring'} onPick={() => setChoice('sparring')} title="Sparing" hint="Ćwiczenia z tego dnia dodasz potem" />
      </div>
      <button type="button" className="primary wide" onClick={add}>Dalej: wpisz wyniki</button>
    </Sheet>
  );
}

/** Which day of the running plan comes next, and whether today was meant for rest. */
export function nextUp(s: State, now: string) {
  const block = s.blocks.find((b) => b.status === 'active');
  const last = s.workouts.filter((w) => w.status === 'done' && (w.kind === 'training' || w.kind === 'free')).sort(newestFirst)[0];
  const idx = block ? nextDay(block.days, block.pos, last?.date ?? null, now) : -1, recovery = recoveryUntil(s.workouts, now);
  const today = s.workouts.filter((w) => w.date === now && w.status === 'done');
  const trained = today.some((w) => w.kind === 'training' || w.kind === 'free'), sparred = today.some((w) => w.kind === 'sparring'), free = !!block?.days[idx]?.rest;
  /** Why there is no training today, in a word or two. */
  const off = trained ? 'Trening zrobiony' : sparred ? 'Dziś był sparing' : recovery ? 'Dziś regeneracja' : free ? 'Dziś wolne' : '';
  const note = trained ? 'Dzisiejszy trening masz już zrobiony. To następny dzień planu.'
    : sparred ? 'Dziś był sparing. Możesz dorzucić trening.' : recovery ? `Regeneracja po sparingu do ${fmtDate(recovery)} włącznie.` : free ? 'Dziś wolne według planu.' : '';
  return { block, last, trainIdx: block ? nextTrainingDay(block.days, idx) : -1, note, off, recovery };
}

/** `preset` comes from the dashboard: a day of the plan or `test`. */
export function StartScreen({ preset }: { preset?: string }) {
  const s = useStore();
  // The start is a short wizard: what, which day, where. Answered steps fold into one line.
  const [what, setWhat] = useState<What | null>(preset === 'test' ? 'test' : preset ? 'plan' : null);
  const [day, setDay] = useState<number | null>(preset && preset !== 'test' ? Number(preset) : null);
  const [place, setPlace] = useState<string | null>(null);
  const now = today(), { block, last, trainIdx, note } = nextUp(s, now);
  const { locations, lastLocation } = s.settings;
  const where = place ?? (locations.length < 2 ? locations[0] ?? '' : null);

  const start = (w: Pick<Workout, 'kind' | 'blockId' | 'blockName' | 'dayIndex' | 'title' | 'items' | 'plan' | 'recoveryDays' | 'log'>) => {
    const full: Workout = { ...w, id: uid(), date: now, location: where ?? '', startedAt: Date.now(), finishedAt: null, status: 'active' };
    save('workouts', prefill(full, s.workouts, s.exercises));
    go(`trening/${full.id}`);
  };
  const startDay = (i: number) => { if (block) start(fromDay(block, i, s.exercises)); };
  const startOther = (kind: 'free' | 'sparring') => {
    const b = block;
    const title = { free: 'Wolny trening', sparring: 'Sparing' }[kind];
    start({ kind, blockId: b?.id ?? null, blockName: b?.name ?? '', dayIndex: null, title, items: [], ...(kind === 'sparring' && { recoveryDays: 3, log: '' }) });
  };

  const wide = useWide(), chosen = what === 'plan' && day != null ? block?.days[day] : undefined;
  const step = !what || (what === 'plan' && !block) ? 'what' : what === 'plan' && !chosen ? 'day' : where == null ? 'where' : 'go';
  const setLocation = (l: string) => { save('settings', { ...s.settings, lastLocation: l, locations: [...new Set([...locations, l])] }); setPlace(l); };
  const addPlace = () => { const name = prompt('Nazwa nowego miejsca')?.trim(); if (name) setLocation(name); };
  const begin = () => (what === 'test' ? beginTest([]) : what === 'free' || what === 'sparring' ? startOther(what) : startDay(day!));
  const names = (items: PlanItem[]) => items.map((p) => s.exercises.find((e) => e.id === p.exerciseId)?.name).filter(Boolean).join(', ');

  return (
    <main className="starting">
      <Header title="Nowy trening" back="" />
      {wide && block && <aside className="card startside"><h2>{chosen ? `${day! + 1}. ${chosen.name || 'Trening'}` : 'Następny z planu'}</h2>{(() => { const d = chosen ?? block.days[trainIdx]; return d ? <><p className="muted">{!chosen && `${trainIdx + 1}. ${d.name || 'Trening'}`}</p><ItemList block={block} place={String(location ?? '')} items={d.items} exercises={s.exercises} /></> : null; })()}</aside>}
      <section className="card wizard">
        {step === 'what' ? (
          <Step title="Co dziś robisz?" hint={[last && `Ostatni trening ${ago(last.date, now)}.`, note].filter(Boolean).join(' ')}>
            <div className="whats">{block && trainIdx >= 0 && <Tile title={WHAT.plan} hint={`Następny: ${trainIdx + 1}. ${block.days[trainIdx].name || 'Trening'}`} main onClick={() => setWhat('plan')} />}
            <Tile title={WHAT.free} hint="Ćwiczenia wybierasz sam" onClick={() => setWhat('free')} />
            <Tile title={WHAT.test} hint="Próby na 1 powtórzenie" onClick={() => setWhat('test')} />
            <Tile title={WHAT.sparring} hint="Notatki i dni regeneracji" onClick={() => setWhat('sparring')} /></div>
          </Step>
        ) : <Answer label="Co" value={WHAT[what!]} onClick={() => { setWhat(null); setDay(null); }} />}
        {step === 'day' && block && (
          <Step title="Który dzień?">
            {block.days.map((d, i) => !d.rest && <Tile key={d.id} title={`${i + 1}. ${d.name || 'Trening'}`} tag={i === trainIdx ? 'następny' : ''} main={i === trainIdx} hint={names(d.items)} onClick={() => setDay(i)} />)}
          </Step>
        )}
        {chosen && <Answer label="Dzień" value={`${day! + 1}. ${chosen.name || 'Trening'}`} onClick={() => setDay(null)} />}
        {step === 'where' && (
          <Step title="Gdzie?">
            <div className="places">{locations.map((l) => <Tile key={l} title={l} tag={l === lastLocation ? 'ostatnio' : ''} main={l === lastLocation} onClick={() => setLocation(l)} />)}</div>
            <button type="button" className="ghost wide" onClick={addPlace}>+ Inne miejsce</button>
          </Step>
        )}
        {step === 'go' && (
          <>
            {locations.length > 1 && <Answer label="Gdzie" value={where!} onClick={() => setPlace(null)} />}
            <Step title="">
              {chosen && <ItemList block={block} place={String(location ?? '')} items={chosen.items} exercises={s.exercises} />}
              <button type="button" className="primary wide big" onClick={begin}>{what === 'test' ? 'Zacznij test maksów' : what === 'sparring' ? 'Dodaj sparing' : 'Zacznij trening'}</button>
            </Step>
          </>
        )}
      </section>
    </main>
  );
}

type What = 'plan' | 'free' | 'test' | 'sparring';
const WHAT: Record<What, string> = { plan: 'Trening z planu', free: 'Wolny trening', test: 'Test maksów', sparring: 'Sparing' };
function Step({ title, hint, children }: { title: string; hint?: string; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  // Only a step opened by a tap scrolls; the first one is already on the screen.
  useEffect(() => { if (ref.current && ref.current.previousElementSibling) ref.current.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); }, []);
  return <div className="step" ref={ref}>{title && <h2>{title}</h2>}{hint && <p className="muted">{hint}</p>}{children}</div>;
}
const Tile = ({ title, tag, hint, main, onClick }: { title: string; tag?: string; hint?: string; main?: boolean; onClick: () => void }) =>
  <button type="button" className={`tile ${main ? 'main' : ''}`} onClick={onClick}><span><b>{title}</b>{tag && <em>{tag}</em>}{hint && <small>{hint}</small>}</span><i aria-hidden="true">›</i></button>;
const Answer = ({ label, value, onClick }: { label: string; value: string; onClick: () => void }) =>
  <button type="button" className="answer" onClick={onClick}><small>{label}</small><b>{value}</b><span>Zmień</span></button>;

function Option({ on, onPick, title, hint }: { on: boolean; onPick: () => void; title: string; hint: string }) {
  return (
    <div className={`option ${on ? 'on' : ''}`}>
      <button type="button" role="radio" aria-checked={on} onClick={onPick}><i aria-hidden="true" /><span><b>{title}</b><small>{hint}</small></span></button>
    </div>
  );
}

/** With `block` it also says what to lift next time. */
export function ItemList({ items, exercises, block, place }: { items: PlanItem[]; exercises: Exercise[]; block?: Block; place?: string }) {
  return (
    <ul className="items">
      {items.map((p) => { const ex = exercises.find((e) => e.id === p.exerciseId); return (
        <li key={p.id} className={supersetOf(items, p.id).length ? `super ${joinedNext(items, p.id) ? 'joined' : ''}` : ''}>
          <DirIcon small d={ex?.direction} /><span>{p.key && '★ '}{ex?.name ?? '(usunięte)'}{p.optional && <em className="opt">opcjonalne</em>}{block && ex && <KgLine p={p} ex={ex} block={block} place={place} />}</span>
          <b>{protocolLabel(p.protocol)}</b>
        </li>
      ); })}
    </ul>
  );
}

const muscleLine = (e: Exercise) => {
  const { main, secondary } = musclesOf(e);
  return [main.join(', ') || e.direction, secondary.length && `pobocznie: ${secondary.join(', ').toLowerCase()}`].filter(Boolean).join(' · ');
};
export function ExercisePicker({ onPick, onClose, tests, near, find = '' }: { /** Searched for at the start, e.g. a direction. */ find?: string; /** What an exercise would overlap with in the plan. */ near?: (e: Exercise) => { level: string; text: string }; onPick: (e: Exercise) => void; onClose: () => void; /** For a max: exercises fit for tests come first, the rest on demand. */ tests?: boolean }) {
  const { exercises, workouts } = useStore(), fit = exercises.some((e) => !e.archived && isTestable(e, workouts));
  const [every, setEvery] = useState(!tests || !fit);
  const [q, setQ] = useState(find);
  const [creating, setCreating] = useState(false), [dir, setDir] = useState(''), wide = useWide(), blocks = useStore().blocks;
  if (creating) return <ExerciseEditor initial={{ name: q }} onClose={() => setCreating(false)} onSaved={onPick} />;
  const open = exercises.filter((e) => !e.archived && (every || !!q || isTestable(e, workouts))), dirs = [...new Set(open.map((e) => e.direction))];
  const due = tests && wide && !q && !dir ? testAdvice(workouts, blocks.find((b) => b.status === 'active'), exercises, today()).filter((a) => a.level !== 'later' && a.from <= today()).map((a) => a.exercise) : [];
  const row = (e: Exercise) => <button type="button" key={e.id} className="row exrow" onClick={() => onPick(e)}><Photo ex={e} /><span className="grow"><b>{e.name}</b><small>{muscleLine(e)}</small></span>{near && <span className={`pill ${near(e).level}`}>{near(e).text}</span>}</button>;
  const list = open.filter((e) => (!wide || !dir || e.direction === dir) && `${e.name} ${e.direction}`.toLowerCase().includes(q.toLowerCase()));
  return (
    <Sheet title="Wybierz ćwiczenie" onClose={onClose}>
      <input type="search" placeholder="Szukaj" aria-label="Szukaj" value={q} onChange={(e) => setQ(e.target.value)} />
      {wide && dirs.length > 1 && <Chips label="Kierunek siły" options={[['', 'Wszystkie'], ...dirs.map((d) => [d, d] as const)]} value={dir} onChange={setDir} />}
      <button type="button" className="ghost wide" onClick={() => setCreating(true)}>+ Nowe ćwiczenie</button>
      {due.length > 0 && <div className="exgroup due"><b>Pora na test</b><div className="exlist">{due.map(row)}</div></div>}
      <Grouped list={list} row={row} />
      {!every && !q && <button type="button" className="ghost wide" onClick={() => setEvery(true)}>Pokaż wszystkie ćwiczenia</button>}
    </Sheet>
  );
}

const TEST_PLAN = { protocol: { type: 'test' as const, sets: 1 }, restSec: 240, optional: false, note: '' };
const EXTRA_PLAN = { restSec: 180, optional: false, note: '' };

/** Asks first, saying how much would be lost. */
export function dropWorkout(w: Workout): boolean {
  const n = w.items.reduce((k, i) => k + i.sets.filter((x) => x.done).length, 0);
  if (!confirm(`Usunąć „${w.title}” z ${fmtDate(w.date)}? ${n ? `Przepadnie ${plural(n, 'zapisana seria', 'zapisane serie', 'zapisanych serii')}.` : w.log ? 'Przepadnie notatka.' : 'Nie ma w nim żadnej zapisanej serii.'}`)) return false;
  remove('workouts', w.id);
  return true;
}

/** On a computer a finished one is shown first as a record; `edit` opens the form. */
export function WorkoutScreen({ id, edit }: { id: string; edit?: boolean }) {
  const w = useStore().workouts.find((x) => x.id === id), wide = useWide();
  if (!w) return <main><Header title="Trening" back="" /><p className="empty">Nie ma takiego treningu.</p></main>;
  if (wide && w.status === 'done' && !edit) return <History at={id} />;
  return w.kind === 'sparring' ? <Sparring w={w} /> : <Session w={w} />;
}

function PlaceAndDate({ w, onPlace, onDate }: { w: Workout; onPlace: (l: string) => void; onDate: (d: string) => void }) {
  const { locations } = useStore().settings;
  return (
    <>
      <h3>Miejsce</h3>
      <Chips label="Miejsce" options={[...new Set([...locations, w.location])].map((l) => [l, l] as const)} value={w.location} onChange={onPlace} />
      <Field label="Data"><input type="date" value={w.date} max={today()} onChange={(e) => e.target.value && onDate(e.target.value)} /></Field>
    </>
  );
}

function Sparring({ w }: { w: Workout }) {
  const put = (patch: Partial<Workout>) => save('workouts', { ...w, ...patch });
  const back = w.status === 'active' && !w.past ? '' : 'historia';
  const finish = () => put({ status: 'done', finishedAt: w.finishedAt ?? Date.now() });
  // A sparring day may also hold exercises: they are a session of their own, so they count in sets and progress.
  const same = useStore().workouts.find((x) => x.date === w.date && (x.kind === 'training' || x.kind === 'free'));
  const addExercises = () => {
    const x: Workout = same ?? { id: uid(), kind: 'free', blockId: w.blockId, blockName: w.blockName, dayIndex: null, title: 'Ćwiczenia po sparingu', date: w.date, location: w.location, startedAt: Date.now(), finishedAt: null, status: 'active', items: [], ...(w.date < today() && { past: true }) };
    finish();
    if (!same) save('workouts', x);
    go(`trening/${x.id}`);
  };
  return (
    <main>
      <Header title="Sparing" back={back} />
      <section className="card">
        <PlaceAndDate w={w} onPlace={(location) => put({ location })} onDate={(date) => put({ date })} />
        <h3>Dni regeneracji po sparingu</h3>
        <Stepper label="Dni regeneracji" value={w.recoveryDays} step={1} onChange={(n) => put({ recoveryDays: Math.round(n ?? 0) })} />
        <Field label="Notatki"><textarea value={w.log ?? ''} placeholder="Z kim, co działało, co boli" onChange={(e) => put({ log: e.target.value })} /></Field>
        <button type="button" className="primary wide" onClick={() => { finish(); go(back); }}>Zapisz sparing</button>
        <button type="button" className="ghost wide" onClick={addExercises}>{same ? 'Zapisz i wróć do ćwiczeń z tego dnia' : 'Zapisz i dodaj ćwiczenia z tego dnia'}</button>
        <button type="button" className="danger" onClick={() => { if (confirm('Usunąć ten sparing?')) { remove('workouts', w.id); go(back); } }}>Usuń</button>
      </section>
    </main>
  );
}

function Session({ w }: { w: Workout }) {
  const s = useStore();
  const sleeps = useWakeLock();
  const [rest, setRest] = useRest();
  const finishedItem = (i: WorkoutItem) => i.skipped || i.sets.every((x) => x.done);
  const [open, setOpen] = useState<string | null>(() => w.items.find((i) => !finishedItem(i))?.id ?? null);
  const [picking, setPicking] = useState<string | null>(null); // item id to replace, or 'new'
  const [hold, setHold] = useState<{ id: string; hand: Hand } | null>(null);
  const [details, setDetails] = useState(false);
  const [protocol, setProtocol] = useState<string | null>(null);

  const running = w.status === 'active';
  const put = (patch: Partial<Workout>) => save('workouts', { ...w, ...patch });
  const setItem = (iid: string, fn: (i: WorkoutItem) => WorkoutItem) => put({ items: w.items.map((i) => (i.id === iid ? fn(i) : i)) });

  const toggle = (item: WorkoutItem, n: number, r?: PerHand, aim?: PerHand) => {
    const done = !item.sets[n].done;
    const sets = item.sets.map((x, k) => (k !== n ? x : { ...x, ...(r ? { r: { ...x.r, ...r }, aim: { ...x.aim, ...aim } } : {}), timed: undefined, done, at: done && running && !w.past ? Date.now() : null, w: isTest(w) ? x.w : done ? { ...item.w } : x.w }));
    setItem(item.id, (i) => ({ ...i, sets }));
    if (!done || !running) return;
    const turn = isTest(w) ? null : nextInSuperset(w.items.map((i) => (i.id === item.id ? { ...i, sets } : i)), item.id);
    if (turn && !turn.rest) setRest(null);
    else if (item.restSec > 0 && !w.past) setRest({ start: Date.now(), secs: item.restSec });
    // MAX sets have no target, so results may still be missing: keep the card open.
    const missing = item.protocol.type === 'max' && handsOf(item.twoHanded).some((h) => (turn ? [sets[n]] : sets).some((x) => x.r[h] == null));
    if (turn?.id) { if (!missing && !w.past) setOpen(turn.id); return; }
    if (!missing) onwards(w.items.map((i) => (i.id === item.id ? { ...i, sets } : i)), item.id);
  };
  /** A finished exercise first waits for its rating, and only then gives way to the next one. */
  const onwards = (items: WorkoutItem[], id: string, skip = false) => {
    const group = supersetOf(items, id), all = group.length ? group : items.filter((i) => i.id === id);
    if (isTest(w) || !all.every(finishedItem)) return;
    const asks = skip ? undefined : all.find((i) => !i.skipped && !isRated(i) && progressionLabel(i, s.exercises.find((e) => e.id === i.exerciseId)) !== '');
    const at = items.findIndex((i) => i.id === id);
    setOpen((asks ?? [...items.slice(at + 1), ...items.slice(0, at)].find((i) => !finishedItem(i)))?.id ?? null);
  };
  const rated = (item: WorkoutItem, fn: (i: WorkoutItem) => WorkoutItem) => {
    const next = fn(item), missing = item.protocol.type === 'max' && item.sets.some((x) => handsOf(item.twoHanded).some((h) => x.r[h] == null));
    setItem(item.id, fn);
    if (running && !missing && !isRated(item) && isRated(next)) onwards(w.items.map((i) => (i.id === item.id ? next : i)), item.id);
  };
  /** Saves one hand; the set is done with the last of them. */
  const timed = (item: WorkoutItem, hand: Hand, held: boolean) => {
    const goal = holdSides(item).find((x) => x.hand === hand)!.secs, secs = held ? goal : 0;
    const n = item.sets.findIndex((x) => !x.done), ready = [...new Set([...(item.sets[n]?.timed ?? []), hand])];
    setHold(null);
    if (n < 0) return;
    if (handsOf(item.twoHanded).every((h) => ready.includes(h))) return toggle(item, n, { [hand]: secs }, { [hand]: goal });
    setItem(item.id, (i) => ({ ...i, sets: i.sets.map((x, k) => (k === n ? { ...x, r: { ...x.r, [hand]: secs }, aim: { ...x.aim, [hand]: goal }, timed: ready } : x)) }));
  };
  const pick = (ex: Exercise) => {
    const old = w.items.find((i) => i.id === picking);
    const usual = isTest(w) ? undefined : usualPlan(s.workouts, s.blocks.find((b) => b.id === w.blockId), ex.id);
    const plan: PlanItem = old ?? usual ?? { ...(isTest(w) ? TEST_PLAN : { ...EXTRA_PLAN, protocol: firstProtocol(ex) }), id: uid(), exerciseId: ex.id };
    const item = makeItem({ ...plan, exerciseId: ex.id }, ex);
    const items = old ? w.items.map((i) => (i.id === old.id ? item : i)) : [...w.items, item];
    save('workouts', prefill({ ...w, items }, s.workouts, s.exercises));
    setOpen(item.id);
    setPicking(null);
  };
  const finish = () => {
    const left = w.items.filter((i) => !finishedItem(i)).length;
    if (left && !confirm(`${plural(left, 'ćwiczenie nie jest dokończone', 'ćwiczenia nie są dokończone', 'ćwiczeń nie jest dokończonych')}${w.items.some((i) => i.key && !finishedItem(i)) ? `, w tym priorytetowe: ${w.items.filter((i) => i.key && !finishedItem(i)).map((i) => i.name).join(', ')}` : ''}. Zakończyć mimo to?`)) return;
    put({ status: 'done', finishedAt: Date.now() });
    const b = s.blocks.find((x) => x.id === w.blockId);
    // A training written down later moves the plan only when nothing newer was done in it.
    if (b && w.dayIndex != null && b.days.length && !(w.past && blockWorkouts(s.workouts, b).some((x) => x.date > w.date))) save('blocks', { ...b, pos: (w.dayIndex + 1) % b.days.length });
    setRest(null);
    go(isTest(w) ? 'maksy' : w.past ? 'historia' : '');
  };
  const drop = () => {
    if (!dropWorkout(w)) return;
    setRest(null);
    go(running ? '' : 'historia');
  };
  const protocolItem = w.items.find((i) => i.id === protocol);
  const changeProtocol = (p: PlanItem) => {
    const items = w.items.map((i): WorkoutItem => {
      if (i.id !== p.id) return i;
      const sets = Array.from({ length: p.protocol.sets }, () => newSet(p.protocol, i.twoHanded));
      // Other repetitions picked by hand are the user's own, no longer a step of the path.
      const { baseReps, ...next }: WorkoutItem = { ...i, ...p, sets }, same = p.protocol.type === i.protocol.type && p.protocol.reps === i.protocol.reps && p.protocol.repsMax === i.protocol.repsMax;
      return same && baseReps ? { ...next, baseReps } : next;
    });
    save('workouts', prefill({ ...w, items }, s.workouts, s.exercises));
  };
  const holdItem = w.items.find((i) => i.id === hold?.id);

  // While training the current exercise is always on top, what is left below it and what is done at the end.
  const wide = useWide(), focus = running && !w.past && open != null, top = useRef(open);
  const mates = open ? supersetOf(w.items, open).map((x) => x.id) : [], place = (i: WorkoutItem) => (!focus || i.id === open || mates.includes(i.id) ? 1 : finishedItem(i) ? 3 : 2);
  useEffect(() => { if (top.current !== open && focus && !mates.length) scrollTo({ top: 0, behavior: 'smooth' }); top.current = open; });

  return (
    <main className={`session-page ${rest ? 'with-rest' : ''} ${focus ? 'focus' : ''}`}>
      {wide && w.items.length > 0 && <SessionPlan w={w} open={open} onOpen={setOpen}>{running && !w.past && <div className="restslot">{rest ? <RestBar rest={rest} onChange={setRest} /> : <p><b>Przerwa</b>Zegar ruszy tu po odhaczeniu serii.</p>}</div>}</SessionPlan>}
      {wide && w.items.length > 0 && <SessionSide s={s} w={w} item={w.items.find((i) => i.id === open) ?? w.items[0]} />}
      <Header title={wide && !running ? `Popraw: ${w.title}` : w.title} back={running ? '' : wide ? `historia/${w.id}` : 'historia'}>
        <button type="button" className="tag" onClick={() => setDetails(!details)} aria-expanded={details}>{w.location} · {fmtDate(w.date).slice(0, 5)}{running && !w.past && <Elapsed since={w.startedAt} />}</button>
      </Header>
      {details && (
        <section className="card">
          <PlaceAndDate w={w} onDate={(date) => put({ date })}
            onPlace={(location) => save('workouts', running ? prefill({ ...w, location }, s.workouts, s.exercises) : { ...w, location })} />
        </section>
      )}
      {running && w.items.length > 1 && <div className="steps" role="group" aria-label="Ćwiczenia">{w.items.map((i, n) => { const did = i.skipped ? 1 : i.sets.filter((x) => x.done).length / Math.max(1, i.sets.length); return <button type="button" key={i.id} aria-label={`${n + 1}. ${i.name}`} aria-current={open === i.id ? 'step' : undefined} onClick={() => setOpen(i.id)}><i><u style={{ width: `${did * 100}%` }} /></i><b>{n + 1}</b></button>; })}</div>}
      {focus && w.items.some((i) => place(i) === 2) && <h2 className="section" style={{ order: 2 }}>Dalej</h2>}
      {focus && w.items.some((i) => place(i) === 3) && <h2 className="section" style={{ order: 3 }}>Zrobione</h2>}
      {!w.items.length && <p className="empty">{isTest(w) ? 'Dodaj ćwiczenie, którego maks chcesz sprawdzić.' : 'Dodaj ćwiczenia, które dziś robisz.'}</p>}
      {w.items.map((i) => (
        <ItemCard key={i.id} order={place(i)} s={s} w={w} item={i} open={open === i.id} onOpen={() => setOpen(open === i.id ? null : i.id)}
          onChange={(fn) => setItem(i.id, fn)} onToggle={(n) => toggle(i, n)} onRate={(fn) => rated(i, fn)} onNext={() => onwards(w.items, i.id, true)} onward={running} onReplace={() => setPicking(i.id)} onProtocol={() => setProtocol(i.id)}
          onAll={() => { setItem(i.id, (x) => ({ ...x, sets: x.sets.map((y) => (y.done ? y : { ...y, done: true, w: { ...x.w } })) })); }}
          onRemove={() => put({ items: w.items.filter((x) => x.id !== i.id) })} onHold={(hand) => setHold({ id: i.id, hand })}
          turn={supersetOf(w.items, i.id).map((x) => x.id)} joined={joinedNext(w.items, i.id)} />
      ))}
      {running && isTest(w) && (() => {
        const left = planTests(s.blocks.find((b) => b.id === w.blockId), s.exercises).filter((e) => !w.items.some((i) => i.exerciseId === e.id));
        return left.length > 0 && <section className="card"><b>Testy tego planu</b><div className="chips">{left.map((e) => <button type="button" key={e.id} onClick={() => pick(e)}>+ {e.name}</button>)}</div><small className="muted">Najwyżej 3 maksy jednego dnia, następne wyjdą zaniżone.</small></section>;
      })()}
      <button type="button" className="ghost wide" onClick={() => setPicking('new')}>+ Dodaj ćwiczenie</button>
      {running && <button type="button" className="primary wide" onClick={finish}>{isTest(w) ? 'Zakończ test' : w.past ? 'Zapisz trening' : 'Zakończ trening'}</button>}
      {wide && !running && <button type="button" className="primary wide" onClick={() => go(`historia/${w.id}`)}>Gotowe</button>}
      {sleeps && running && !wide && <small className="muted">Telefon nie pozwala apce trzymać włączonego ekranu. Najczęściej winny jest tryb niskiego zużycia energii.</small>}
      <button type="button" className="danger" onClick={drop}>{isTest(w) ? 'Usuń test' : 'Usuń trening'}</button>
      {rest && !(wide && running && !w.past && w.items.length > 0) && <RestBar rest={rest} onChange={setRest} />}
      {picking && <ExercisePicker tests={isTest(w)} onPick={pick} onClose={() => setPicking(null)} />}
      {protocolItem && <PlanItemEditor item={protocolItem} name={protocolItem.name} onChange={changeProtocol}
        link={(() => { const next = w.items[w.items.indexOf(protocolItem) + 1]; return next && !isTest(w) ? { name: next.name, on: joinedNext(w.items, protocolItem.id), set: (on: boolean) => put({ items: linkNext(w.items, protocolItem.id, on, uid()) }) } : undefined; })()} onClose={() => setProtocol(null)} />}
      {holdItem && (
        <HoldTimer side={holdSides(holdItem).find((x) => x.hand === hold!.hand)!} title={`${holdItem.name} · seria ${holdItem.sets.findIndex((x) => !x.done) + 1}`} onClose={() => setHold(null)} onDone={(held) => timed(holdItem, hold!.hand, held)} />
      )}
    </main>
  );
}

const perHand = (kg: PerHand) => (['P', 'L', 'B'] as const).filter((h) => kg[h]).map((h) => `${h === 'B' ? '' : `${h} `}${fmt(kg[h])}`).join(' · ');
function ItemCard({ order, s, w, item, open, onOpen, onChange, onToggle, onRate, onNext, onward, onReplace, onProtocol, onRemove, onHold, onAll, turn, joined }: {
  order: number; s: State; w: Workout; item: WorkoutItem; open: boolean; onOpen: () => void; onChange: (fn: (i: WorkoutItem) => WorkoutItem) => void;
  onToggle: (n: number) => void; onRate: (fn: (i: WorkoutItem) => WorkoutItem) => void; onNext: () => void; /** Whether rating leads to the next exercise. */ onward: boolean; onReplace: () => void; onProtocol: () => void; onRemove: () => void; onHold: (hand: Hand) => void; onAll: () => void;
  /** Ids of the superset, and whether the next card belongs to it. */ turn: string[]; joined: boolean;
}) {
  const [more, setMore] = useState(false), [noting, setNoting] = useState(false), card = useRef<HTMLElement>(null), first = useRef(true);
  // In a superset the cards change after every set, so the open one must come into view.
  useEffect(() => { if (open && !first.current && turn.length) card.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); first.current = false; }, [open, turn.length]);
  useEffect(() => { setNoting(false); if (!open) setMore(false); }, [open]);
  const ex = s.exercises.find((e) => e.id === item.exerciseId);
  const hands = handsOf(item.twoHanded), step = stepOf(progressionOf(item, ex), ex), p = item.protocol, test = p.type === 'test';
  const weighted = !test && hasWeight(p, ex), max = weighted && open ? trainMax(s.workouts, w, ex, s.exercises) : null;
  const begin = weighted && open ? firstWeight(s.workouts, w, item, s.exercises) : null;
  const before = open && !test ? findPrevious(s.workouts, w, item, ex?.perLocation ?? false).same?.item : undefined;
  const done = item.sets.filter((x) => x.done).length;
  const complete = done === item.sets.length;
  // A max written down in the middle of a training gives the weight that was missing.
  const start = begin && done === 0 && hands.every((h) => !item.w[h]) ? begin.kg : null, startKey = JSON.stringify(start);
  useEffect(() => { if (start) onChange((i) => ({ ...i, w: { ...i.w, ...start } })); }, [startKey]);
  // Asked only where the answer changes the next session.
  const rate = !test && !item.skipped && complete && progressionLabel(item, ex) !== '';
  const ask = useRef<HTMLDivElement>(null), asking = rate && open && onward && !isRated(item), asked = useRef(asking);
  useEffect(() => { if (asking && !asked.current) ask.current?.scrollIntoView({ block: 'center', behavior: 'smooth' }); asked.current = asking; }, [asking]);
  const way = weighted && open ? nextFor(s.workouts, w, item, ex) : null, reserve = way?.path ? reserveText(!!way.rule.path?.limit) : '';
  // Too light or too heavy shows in the first sets, so the rest of them can change at once.
const last = before && findPrevious(s.workouts, w, item, ex?.perLocation ?? false).same!.workout.date, unsure = !last || daysBetween(last, w.date) >= 21;
  const fixing = weighted && !w.past && w.status === 'active' && !item.skipped && done > 0 && !complete && (unsure || more);
  const fix = (h: Hand) => fixing && !!item.w[h] && <div className="tries" role="group" aria-label={`${handName(h)}, kolejne serie`}>{([[1, 'Za lekko'], [-1, 'Za ciężko']] as const).map(([dir, text]) => { const to = shifted(item.w[h]!, dir, ex); return <button type="button" key={dir} onClick={() => onChange((i) => ({ ...i, w: { ...i.w, [h]: to } }))}>{text} <small>→ {fmt(to)}</small></button>; })}</div>;
  // Nothing tells the first weight: the hands look for it one try after another, before the planned sets.
  const search = weighted && open && !w.past && w.status === 'active' && !item.skipped && !before && !begin && max?.from !== 'test' && done === 0, each = p.type === 'iso' ? `${tryReps(p)} s i oceń, jak byłoby przy ${p.secs ?? 10} s` : `${tryReps(p)} powt. i oceń, jak byłoby przy ${p.reps ? `${p.reps}` : 'całej serii'}`;
  const next = w.status === 'done' ? nextTime(s.workouts, w, item, s.exercises, s.blocks) : [];
  const tips = w.status === 'active' && !w.past && open && !item.skipped && done === 0 && !begin ? suggest(s.workouts, w, item, ex) : [];
  const isKgTip = (t: (typeof tips)[number]) => t.unit === 'kg' && !t.total && t.to !== t.from;
  /** What is different from the last time. The change is already written in; whoever wants another one uses − and +. */
  const changed = (t: (typeof tips)[number]) => {
    const now = t.unit === 'kg' ? item.w[t.hand] : item.sets.find((x) => !x.done)?.r[t.hand];
    if (now == null || (now === t.from && t.to !== t.from)) return null;
    return <p key={t.hand} className="sincelast">{t.unit !== 'kg' && t.hand !== 'B' && `${t.hand}: `}{fmt(t.from)} → <b>{fmt(now)} {t.unit}</b>{t.why && now === t.to && <small>{t.why}</small>}</p>;
  };
  const noted = open ? lastNote(s.workouts, w, item.exerciseId) : undefined;
  const note = noting ? <textarea autoFocus aria-label="Notatka" placeholder="Jak było wykonane: chwyt, technika, odczucia" defaultValue={item.log} onChange={(e) => { const log = e.target.value; onChange((i) => ({ ...i, log })); }} onBlur={(e) => { if (!e.target.value.trim()) setNoting(false); }} />
    : item.log ? <button type="button" className="mynote" onClick={() => setNoting(true)}><span>{item.log}</span><small>Popraw ✎</small></button> : null;
  const addNote = !noting && !item.log && <button type="button" className="ghost" onClick={() => setNoting(true)}>+ Notatka</button>;
  const rating = rate && (
        <div className="effort" ref={ask}><span>Jak poszło?{reserve && p.type !== 'max' && <small> Cel: zapas {reserve}</small>}</span>
          {(item.efforts ? hands : [null]).map((h) => <div key={h ?? ''} className="felt">{h && <b>{handName(h)}</b>}<div className="chips" role="group" aria-label={`Jak poszło${h ? `, ${handName(h)}` : ''}`}>{EFFORT.map(([k, text]) => { const on = (h ? item.efforts?.[h] : item.effort) === k; return <button type="button" key={k} aria-pressed={on} onClick={() => onRate((i) => (h ? rateHand(i, h, on ? undefined : k) : { ...i, effort: on ? undefined : k }))}>{text}</button>; })}</div></div>)}
          {hands.length > 1 && <button type="button" className="inlink" onClick={() => onChange((i) => { const { efforts, ...rest } = i; return efforts ? rest : { ...i, efforts: i.effort ? Object.fromEntries(hands.map((h) => [h, i.effort])) : {} }; })}>{item.efforts ? 'Oceń obie razem' : 'Każda ręka inaczej?'}</button>}
          {open && onward && !isRated(item) && <button type="button" className="ghost wide" onClick={onNext}>Dalej bez oceny</button>}
        </div>
  );
  return (
    <section ref={card} style={{ order }} className={`card item at${order} ${isRated(item) || item.skipped || test ? 'rated' : ''} ${turn.length ? 'super' : ''} ${joined ? 'joined' : ''} ${dirClass(ex?.direction)} ${item.skipped ? 'skipped' : complete ? 'complete' : ''}`}>
      <button type="button" className="item-head" onClick={onOpen} aria-expanded={open}>
        <Thumb ex={ex} />
        <span>
          <b>{item.key && '★ '}{item.name}</b>
          <small>{[protocolLabel(p), turn.length && `superseria ${turn.indexOf(item.id) + 1}/${turn.length}`, item.optional && 'opcjonalne'].filter(Boolean).join(' · ')}</small>
          {!open && (done > 0 || item.skipped) && <small>{summary(item)}{item.effort && ` · ${effortText(item)}`}</small>}
        </span>
        <span className="state">{item.skipped ? '–' : complete ? '✓' : test ? '' : `${done}/${item.sets.length}`}</span>
      </button>
      {next.length > 0 && <NextTime lines={next} />}
      {!open && !isRated(item) && rating}
      {open && (
        <div className="item-body">
          {!(before && weighted) && <Context s={s} w={w} item={item} ex={ex} />}
          <ExercisePhotos exerciseId={item.exerciseId} name={item.name} />
          {item.note && <p className="note">{item.note}</p>}
          {ex?.description && <p className="note">{ex.description}</p>}
          {noted && <p className="prev"><span>Notatka · {ago(noted.date, w.date)}</span>{noted.text}</p>}
          {!item.skipped && (test ? <Attempts item={item} step={step} onChange={onChange} /> : (
            <>
              {search && <p className="notice">{hands.every((h) => item.found?.[h]) ? <>Gotowe. Teraz zrób tym ciężarem serie z planu, od niego ruszy progresja.</> : <><b>Szukamy ciężaru roboczego.</b> {hands.some((h) => item.w[h]) ? `Zrób ${each}. Następny ciężar ustawię sam.` : 'Wpisz lekki ciężar na pierwszą próbę.'}{!hands.some((h) => item.w[h]) && <> Znasz maks? <button type="button" className="inlink" onClick={() => go('maksy')}>Dopisz go</button>, a policzę ciężar od razu.</>}</>}</p>}
              {hasWeight(p, ex) && (
                <div className={`hands n${hands.length}`}>
                  {hands.map((h) => (
                    <div key={h} className={`hand-${h}`}>
                      <h4>{handName(h)} <span>kg</span>{pctOf(item.w[h], max?.kg[h]) != null && <em className="ofmax">{pctOf(item.w[h], max!.kg[h])}% maksa</em>}</h4>
                      <Stepper label={`${handName(h)}, ciężar`} value={item.w[h]} step={step} grid placeholder="kg" onChange={(v) => onChange((i) => ({ ...i, w: { ...i.w, [h]: v } }))} />
                      {search && !!item.w[h] && (item.found?.[h] ? <p className="found">✓ Twój ciężar roboczy</p> : <div className="tries" role="group" aria-label={`${handName(h)}, jak poszła próba`}>{TRIES.map(([text, pct]) => <button type="button" key={text} onClick={() => onChange((i) => tried(i, h, pct, tryReps(p), ex))}>{text}</button>)}</div>)}
                      {fix(h)}
                      {before && <small className="was">{ago(findPrevious(s.workouts, w, item, ex?.perLocation ?? false).same!.workout.date, w.date)}: {handSummary(before, h)}</small>}
                      {tips.filter((t) => t.hand === h && isKgTip(t)).map(changed)}
                    </div>
                  ))}
                </div>
              )}
              {max && <p className="muted maxref">Maks {max.from === 'sets' ? <>ok. {perHand(max.kg)} kg · <b>wyliczony z serii</b></> : <>{perHand(max.tested)} kg · {max.place ? <><b>{max.place}</b>, </> : 'test '}{fmtDate(max.date)}{max.est && ` · dziś ok. ${perHand(max.kg)} kg`}</>}</p>}
              {begin && done === 0 && (
                <div className="tips">
                  <p className="muted">{begin.from ? <>Pierwszy raz: {fmt(begin.pct)}% {begin.from}</> : 'Ciężar na start z planu'}</p>
                </div>
              )}
              {tips.some((t) => !isKgTip(t)) && (
                <div className="tips">
                  {tips.filter((t) => !isKgTip(t)).map((t) => {
                    const pre = t.hand === 'B' ? '' : `${t.hand}: `;
                    if (t.total) return <p key={t.hand}>{pre}ostatnio razem {t.from}, dziś pobij: <b>{t.to} powt.</b></p>;
                    if (t.to === t.from) return <p key={t.hand}>{pre}zostań przy {fmt(t.from)} {t.unit} <small>({t.why ?? `udane sesje: ${t.ok} z ${t.need}`})</small></p>;
                    return changed(t);
                  })}
                </div>
              )}
              {done === 0 && !search && warmupOf(item, ex).length > 0 && hands.some((h) => item.w[h]) && (
                <div className="warm">
                  <h3>Rozgrzewka: dotknij, gdy zrobisz</h3>
                  {warmupOf(item, ex).map((x, n) => {
                    const was = item.warm?.find((y) => y.n === n), kg = was?.w ?? warmupW(item.w, item.twoHanded, x.pct, step), one = hands.every((h) => kg[h] === kg[hands[0]]);
                    return (
                      <button type="button" key={n} aria-pressed={!!was} onClick={() => onChange((i) => ({ ...i, warm: [...(i.warm ?? []).filter((y) => y.n !== n), ...(was ? [] : [{ n, reps: x.reps, w: kg }])] }))}>
                        {one ? <span>{fmt(kg[hands[0]])} kg</span> : hands.filter((h) => kg[h]).map((h) => <span key={h}>{h !== 'B' && <small>{h} </small>}{fmt(kg[h])}</span>)}
                        <small>{was ? '✓ zrobione' : `×${x.reps}${isTimed(p) ? ' s' : ''}`}</small>
                      </button>
                    );
                  })}
                </div>
              )}
              {done > 0 && warmText(item) && <p className="muted maxref">Rozgrzewka: {warmText(item)}</p>}
              <div className="sets">
                {p.type !== 'free' && <div className={`set sethead n${hands.length}`} aria-hidden="true"><span />{hands.map((h) => <small key={h}>{h === 'B' ? '' : `${handName(h)}, `}{isTimed(p) ? 'sekundy' : 'powt.'}</small>)}<span /></div>}
                {item.sets.map((x, n) => (
                  <div key={n} className={`set n${hands.length} ${x.done ? 'done' : ''}`}>
                    <span className="n">{n + 1}</span>
                    {p.type === 'free' ? <span className="grow">Seria {n + 1}</span> : hands.map((h) => (
                      <div key={h} className={`hand-${h}`}>
                        <Stepper label={`Seria ${n + 1}, ${handName(h)}, ${isTimed(p) ? 'sekundy' : 'powtórzenia'}`} value={x.r[h]} placeholder={h === 'B' ? '–' : h}
                          step={isTimed(p) && (p.secs ?? 0) > 15 ? 5 : 1} from={item.sets.slice(0, n).findLast((y) => y.r[h])?.r[h] ?? before?.sets[n]?.r[h] ?? before?.sets.at(-1)?.r[h]}
                          className={x.done && x.r[h] == null ? 'missing' : ''}
                          onChange={(v) => onChange((i) => ({ ...i, sets: i.sets.map((y, k) => (k === n ? { ...y, r: { ...y.r, [h]: v } } : y)) }))} />
                        {x.done && (x.w[h] != null || x.r[h] === 0) && <small>{[isTimed(p) && x.r[h] === 0 && '✗ nie', x.w[h] != null && `${fmt(x.w[h])} kg`].filter(Boolean).join(' · ')}</small>}
                      </div>
                    ))}
                    <button type="button" className="tick" aria-pressed={x.done} aria-label={`Seria ${n + 1} zrobiona`} onClick={() => onToggle(n)}>✓</button>
                  </div>
                ))}
              </div>
              {w.past && !complete && <button type="button" className="primary wide" onClick={onAll}>✓ Wszystkie serie zrobione</button>}
              {isTimed(p) && !complete && !w.past && <div className="timers">{holdSides(item).map((x) => { const ready = item.sets.find((y) => !y.done)?.timed?.includes(x.hand); return <button type="button" key={x.hand} className={ready ? 'ghost' : 'primary'} onClick={() => onHold(x.hand)}>{x.missed ? '✗' : ready ? '✓' : '⏱'} {x.hand === 'B' ? 'Timer' : x.name} {fmt(x.secs)} s</button>; })}</div>}
            </>
          ))}
          {rating}
          {note}
          <div className="actions">
            {addNote}
            {!test && <button type="button" className="ghost" onClick={() => onChange((i) => ({ ...i, skipped: !i.skipped }))}>{item.skipped ? 'Jednak robię' : 'Pomiń'}</button>}
            <button type="button" className="ghost" onClick={() => setMore(!more)} aria-expanded={more}>Więcej</button>
          </div>
          {more && (
            <>
              {weighted && !max && <p className="muted maxref">Bez % maksa: nie ma testu ani serii do 12 powtórzeń. <button type="button" className="inlink" onClick={() => go('maksy')}>Dopisz maks</button></p>}
              {!test && progressionLabel(item, ex) && (() => { const on = nextFor(s.workouts, w, item, ex); return <p className="muted maxref">Progresja{on.path ? ' automatyczna, teraz' : ' w planie'}: {progressionLabel(on.item, on.ex)}</p>; })()}
              <div className="actions">
                {ex && <AddPhoto exerciseId={ex.id} />}
                {!test && !item.skipped && <button type="button" className="ghost" onClick={() => onChange((i) => ({ ...i, sets: [...i.sets, newSet(i.protocol, i.twoHanded)] }))}>+ seria</button>}
                {!test && !item.skipped && item.sets.length > 1 && !item.sets.at(-1)!.done && <button type="button" className="ghost" onClick={() => onChange((i) => ({ ...i, sets: i.sets.slice(0, -1) }))}>− seria</button>}
                {done === 0 && !test && <button type="button" className="ghost" onClick={onProtocol}>Zmień serie i powt.</button>}
                {done === 0 && <button type="button" className="ghost" onClick={onReplace}>Zamień ćwiczenie</button>}
                <button type="button" className="danger" onClick={() => (done === 0 || confirm('Usunąć ćwiczenie z wynikami?')) && onRemove()}>Usuń z treningu</button>
              </div>
            </>
          )}
        </div>
      )}
    </section>
  );
}
const handName = (h: Hand) => ({ P: 'Prawa', L: 'Lewa', B: 'Oburącz' })[h];
/** The planned time of each hand, or the longer one accepted for the next set. */
const holdSides = (i: WorkoutItem): HoldSide[] => { const set = i.sets.find((x) => !x.done); return handsOf(i.twoHanded).map((hand) => ({ hand, name: handName(hand), secs: set?.r[hand] || set?.aim?.[hand] || (i.protocol.secs ?? 10), missed: !!set?.timed?.includes(hand) && !set.r[hand], kg: i.w[hand] })); };

/** What happened last time; while testing also when the exercise and its direction were last trained. */
function Context({ s, w, item, ex }: { s: State; w: Workout; item: WorkoutItem; ex?: Exercise }) {
  const { same, other } = findPrevious(s.workouts, w, item, ex?.perLocation ?? false);
  const line = (label: string, x: { workout: Workout; item: WorkoutItem }, name = '') => (
    <p className="prev"><span>{label} · {ago(x.workout.date, w.date)} · {x.workout.location}</span>{name && <>{name}{'\n'}</>}{summary(x.item).replace(' · L ', '\nL ')}</p>
  );
  if (item.protocol.type === 'test') {
    const own = lastTrained(s.workouts, w, (i) => i.exerciseId === item.exerciseId);
    const goal = ex && lastTest(s.workouts.filter((x) => x.id !== w.id && x.date <= w.date), ex, s.exercises);
    const dir = ex && lastTrained(s.workouts, w, (i) => i.exerciseId !== ex.id && s.exercises.find((e) => e.id === i.exerciseId)?.direction === ex.direction);
    return (
      <div className="context">
        {same ? line('Poprzedni test', same) : <p className="prev"><span>Pierwszy test tego ćwiczenia{ex?.perLocation && ` (${w.location})`}</span></p>}
        {goal && <p className="prev"><span>Cel na dziś</span>{goal.targets.map((t) => `${t.hand === 'B' ? '' : `${t.hand} `}${fmt(t.target)} kg`).join(' · ')}</p>}
        {own && line(`Trening ${protocolLabel(own.item.protocol)}`, own)}
        {dir && line(ex.direction, dir, dir.item.name)}
      </div>
    );
  }
  return (
    <div className="context">
      {same && line('Ostatnio', same)}
      {!same && other && line(`Dla orientacji (${protocolLabel(other.item.protocol)})`, other)}
    </div>
  );
}

function Attempts({ item, step, onChange }: { item: WorkoutItem; step: number; onChange: (fn: (i: WorkoutItem) => WorkoutItem) => void }) {
  const hands = handsOf(item.twoHanded);
  const setN = (n: number, fn: (x: SetLog) => SetLog) => onChange((i) => ({ ...i, sets: i.sets.map((x, k) => (k === n ? fn(x) : x)) }));
  const mark = (n: number, h: Hand, r: number) => setN(n, (x) => {
    const next = { ...x.r, [h]: x.r[h] === r ? null : r };
    return { ...x, r: next, done: Object.values(next).some((v) => v != null) };
  });
  return (
    <>
      {item.sets.map((x, n) => (
        <div key={n} className="attempt">
          <h4>Próba {n + 1}</h4>
          <div className={`hands n${hands.length}`}>
            {hands.map((h) => (
              <div key={h} className={`hand-${h}`}>
                <h4>{handName(h)} <span>kg</span></h4>
                <Stepper label={`Próba ${n + 1}, ${handName(h)}`} value={x.w[h]} step={step} grid placeholder="kg" onChange={(v) => setN(n, (y) => ({ ...y, w: { ...y.w, [h]: v } }))} />
                <div className="marks">
                  <button type="button" disabled={x.w[h] == null} aria-pressed={x.r[h] === 1} onClick={() => mark(n, h, 1)}>✓ zaliczone</button>
                  <button type="button" className="fail" disabled={x.w[h] == null} aria-pressed={x.r[h] === 0} onClick={() => mark(n, h, 0)}>✗</button>
                </div>
              </div>
            ))}
          </div>
        </div>
      ))}
      <div className="actions">
        <button type="button" className="primary" onClick={() => onChange((i) => ({ ...i, sets: [...i.sets, { done: false, r: {}, w: { ...i.sets.at(-1)?.w } }] }))}>+ Kolejna próba</button>
        {item.sets.length > 1 && !item.sets.at(-1)!.done && <button type="button" className="ghost" onClick={() => onChange((i) => ({ ...i, sets: i.sets.slice(0, -1) }))}>Usuń ostatnią</button>}
      </div>
    </>
  );
}
