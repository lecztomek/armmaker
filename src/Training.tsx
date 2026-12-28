import { StatusLine } from './StatusCard.tsx';
import { useEffect, useState } from 'react';
import type { Exercise, Hand, PlanItem, SetLog, Workout, WorkoutItem } from './types.ts';
import {
  blockWorkouts, daysBetween, EFFORT, firstProtocol, findPrevious, fmt, fmtDate, handsOf, hasWeight, isTimed, lastTrained, makeItem, newestFirst, newSet,
  nextDay, nextTrainingDay, plural, prefill, progressionLabel, protocolLabel, recoveryUntil, suggest, summary, today, uid, usualPlan, warmupKg, warmupOf,
} from './logic.ts';
import { musclesOf, roleOf } from './analysis.ts';
import { lastTest, testAdvice } from './advice.ts';
import { getState, remove, save, useStore, type State } from './store.ts';
import { Chips, Field, go, Header, NumInput, Sheet, Stepper } from './ui.tsx';
import { HoldTimer, RestBar, unlockSound, useRest, useWakeLock } from './timer.tsx';
import { ExerciseEditor } from './Exercises.tsx';
import { ExercisePhotos } from './photos.tsx';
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
  unlockSound();
  save('workouts', w);
  go(`trening/${w.id}`);
}

export function Home() {
  const s = useStore();
  const [choosing, setChoosing] = useState(false);
  const block = s.blocks.find((b) => b.status === 'active');
  const active = s.workouts.filter((w) => w.status === 'active').sort(newestFirst);
  const last = s.workouts.filter((w) => w.status === 'done' && (w.kind === 'training' || w.kind === 'free')).sort(newestFirst)[0];
  const now = today();
  const { locations, lastLocation } = s.settings;
  const place = locations.includes(lastLocation) ? lastLocation : locations[0] ?? '';

  const start = (w: Pick<Workout, 'kind' | 'blockId' | 'blockName' | 'dayIndex' | 'title' | 'items' | 'plan' | 'recoveryDays' | 'log'>) => {
    const full: Workout = { ...w, id: uid(), date: now, location: place, startedAt: Date.now(), finishedAt: null, status: 'active' };
    unlockSound();
    save('workouts', prefill(full, s.workouts, s.exercises));
    go(`trening/${full.id}`);
  };
  const startDay = (i: number) => {
    if (!block) return;
    const day = block.days[i];
    start({
      kind: 'training', blockId: block.id, blockName: block.name, dayIndex: i, title: day.name || `Dzień ${i + 1}`, plan: day.items,
      items: day.items.flatMap((p) => { const ex = s.exercises.find((e) => e.id === p.exerciseId); return ex ? [makeItem({ ...p, role: roleOf(p, ex, block) }, ex)] : []; }),
    });
  };
  const startOther = (kind: 'free' | 'sparring') => {
    const b = block;
    const title = { free: 'Wolny trening', sparring: 'Sparing' }[kind];
    start({ kind, blockId: b?.id ?? null, blockName: b?.name ?? '', dayIndex: null, title, items: [], ...(kind === 'sparring' && { recoveryDays: 3, log: '' }) });
  };

  const idx = block ? nextDay(block.days, block.pos, last?.date ?? null, now) : -1;
  const day = block?.days[idx];
  const recovery = recoveryUntil(s.workouts, now);
  const due = testAdvice(s.workouts, block, s.exercises, now).filter((a) => a.level === 'due');
  const resting = !!recovery || !!day?.rest;
  const doneCount = block ? blockWorkouts(s.workouts, block).length : 0;
  const trainIdx = block ? nextTrainingDay(block.days, idx) : -1;

  return (
    <main>
      <Header title="Trening" />
      {active.map((w) => (
        <button type="button" key={w.id} className="card resume" onClick={() => go(`trening/${w.id}`)}>
          <span><b>{w.title}</b><small>w toku · {fmtDate(w.date)} · {w.location}</small></span><b>Wróć ›</b>
        </button>
      ))}
      {!block && (
        <section className="card">
          <h2>Brak aktywnego bloku</h2>
          <p>Ułóż blok w planie i ustaw go jako aktywny.</p>
          <button type="button" className="primary" onClick={() => go('plan')}>Przejdź do planu</button>
        </section>
      )}
      {block && (
        <section className="card next">
          <button type="button" className="blockline" onClick={() => go(`raport/${block.id}`)}>
            <span>{block.name}</span><span>{doneCount} / {block.length} ›</span>
          </button>
          <progress max={block.length} value={Math.min(doneCount, block.length)} aria-label="Postęp bloku" />
          {doneCount >= block.length && <p className="notice">Blok ukończony. Zrób test maksów i zakończ blok w planie.</p>}
          <StatusLine />
          {due.length > 0 && <button type="button" className="notice" onClick={() => go('postep')}><b>Pora na test maksów ›</b><small>{due.map((a) => a.exercise.name).join(', ')}</small></button>}
          {!day ? <><p>Ten blok nie ma jeszcze dni.</p><button type="button" className="primary" onClick={() => go(`plan/${block.id}`)}>Dodaj dni</button></> : (
            <>
              <h2>{recovery ? 'Regeneracja po sparingu' : day.rest ? 'Dziś wolne' : day.name || `Dzień ${idx + 1}`}</h2>
              {recovery && <p>Wolne do {fmtDate(recovery)} włącznie. Cykl poczeka.</p>}
              <p className="muted">Dzień {idx + 1} z {block.days.length} w cyklu{last && ` · ostatni trening ${ago(last.date, now)}`}</p>
              {!resting && <ItemList items={day.items} exercises={s.exercises} />}
              {resting && trainIdx >= 0 && <p>Następny: <b>{block.days[trainIdx].name || `Dzień ${trainIdx + 1}`}</b></p>}
            </>
          )}
          {day && trainIdx >= 0 && (
            <>
              <h3>Gdzie trenujesz?</h3>
              <Place s={s} place={place} />
              <button type="button" className={resting ? 'ghost wide' : 'primary wide'} onClick={() => startDay(trainIdx)}>
                {resting ? 'Trenuj mimo to' : 'Zacznij trening'}
              </button>
              <button type="button" className="link" onClick={() => setChoosing(true)}>Wybierz inny dzień cyklu</button>
            </>
          )}
        </section>
      )}
      <section className="card">
        <h2>Poza cyklem</h2>
        <p className="muted">Liczy się do historii bloku, ale nie przesuwa kolejki treningów.</p>
        <button type="button" className="ghost wide" onClick={() => startOther('free')}>Wolny trening</button>
        <div className="actions two">
          <button type="button" className="ghost" onClick={() => startOther('sparring')}>Sparing</button>
          <button type="button" className="ghost" onClick={() => beginTest([])}>Test maksów</button>
        </div>
      </section>
      {choosing && block && (
        <Sheet title="Wybierz dzień" onClose={() => setChoosing(false)}>
          <p className="muted">Cykl będzie kontynuowany od wybranego dnia.</p>
          {block.days.map((d, i) => (
            <button type="button" key={d.id} className="row" onClick={() => { save('blocks', { ...block, pos: i }); setChoosing(false); }}>
              <span><b>{i + 1}. {d.rest ? 'Wolne' : d.name || 'Trening'}</b><small>{d.items.map((p) => s.exercises.find((e) => e.id === p.exerciseId)?.name).filter(Boolean).join(', ')}</small></span>
            </button>
          ))}
        </Sheet>
      )}
    </main>
  );
}

function Place({ s, place }: { s: State; place: string }) {
  const pick = (lastLocation: string) => save('settings', { ...s.settings, lastLocation });
  const add = () => {
    const name = prompt('Nazwa nowego miejsca')?.trim();
    if (name) save('settings', { ...s.settings, locations: [...new Set([...s.settings.locations, name])], lastLocation: name });
  };
  return <Chips label="Miejsce" options={[...s.settings.locations.map((l) => [l, l] as const), ['+', '+'] as const]} value={place} onChange={(l) => (l === '+' ? add() : pick(l))} />;
}
export function ItemList({ items, exercises }: { items: PlanItem[]; exercises: Exercise[] }) {
  return (
    <ul className="items">
      {items.map((p) => (
        <li key={p.id}>
          <span>{p.key && '★ '}{exercises.find((e) => e.id === p.exerciseId)?.name ?? '(usunięte)'}{p.intensity && <em>{p.intensity}</em>}{p.optional && <em className="opt">opcjonalne</em>}</span>
          <b>{protocolLabel(p.protocol)}</b>
        </li>
      ))}
    </ul>
  );
}

const muscleLine = (e: Exercise) => {
  const { main, secondary } = musclesOf(e);
  return [main.join(', ') || e.direction, secondary.length && `pobocznie: ${secondary.join(', ').toLowerCase()}`].filter(Boolean).join(' · ');
};
export function ExercisePicker({ onPick, onClose }: { onPick: (e: Exercise) => void; onClose: () => void }) {
  const { exercises } = useStore();
  const [q, setQ] = useState('');
  const [creating, setCreating] = useState(false);
  if (creating) return <ExerciseEditor initial={{ name: q }} onClose={() => setCreating(false)} onSaved={onPick} />;
  const list = exercises.filter((e) => !e.archived && `${e.name} ${e.direction}`.toLowerCase().includes(q.toLowerCase()))
    .sort((a, b) => a.direction.localeCompare(b.direction, 'pl') || a.name.localeCompare(b.name, 'pl'));
  return (
    <Sheet title="Wybierz ćwiczenie" onClose={onClose}>
      <input type="search" placeholder="Szukaj" aria-label="Szukaj" value={q} onChange={(e) => setQ(e.target.value)} />
      <button type="button" className="ghost wide" onClick={() => setCreating(true)}>+ Nowe ćwiczenie</button>
      {list.map((e) => <button type="button" key={e.id} className="row" onClick={() => onPick(e)}><span><b>{e.name}</b><small>{muscleLine(e)}</small></span></button>)}
    </Sheet>
  );
}

const TEST_PLAN = { protocol: { type: 'test' as const, sets: 1 }, restSec: 240, optional: false, intensity: '', note: '' };
const EXTRA_PLAN = { restSec: 180, optional: false, intensity: '', note: '' };

export function WorkoutScreen({ id }: { id: string }) {
  const w = useStore().workouts.find((x) => x.id === id);
  if (!w) return <main><Header title="Trening" back="" /><p className="empty">Nie ma takiego treningu.</p></main>;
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
  const back = w.status === 'active' ? '' : 'historia';
  return (
    <main>
      <Header title="Sparing" back={back} />
      <section className="card">
        <PlaceAndDate w={w} onPlace={(location) => put({ location })} onDate={(date) => put({ date })} />
        <h3>Dni regeneracji po sparingu</h3>
        <Stepper label="Dni regeneracji" value={w.recoveryDays} step={1} onChange={(n) => put({ recoveryDays: Math.round(n ?? 0) })} />
        <Field label="Notatki"><textarea value={w.log ?? ''} placeholder="Z kim, co działało, co boli" onChange={(e) => put({ log: e.target.value })} /></Field>
        <button type="button" className="primary wide" onClick={() => { put({ status: 'done', finishedAt: w.finishedAt ?? Date.now() }); go(back); }}>Zapisz sparing</button>
        <button type="button" className="danger" onClick={() => { if (confirm('Usunąć ten sparing?')) { remove('workouts', w.id); go(back); } }}>Usuń</button>
      </section>
    </main>
  );
}

function Session({ w }: { w: Workout }) {
  const s = useStore();
  useWakeLock();
  const [rest, setRest] = useRest();
  const finishedItem = (i: WorkoutItem) => i.skipped || i.sets.every((x) => x.done);
  const [open, setOpen] = useState<string | null>(() => w.items.find((i) => !finishedItem(i))?.id ?? null);
  const [picking, setPicking] = useState<string | null>(null); // item id to replace, or 'new'
  const [hold, setHold] = useState<string | null>(null);
  const [details, setDetails] = useState(false);
  const [protocol, setProtocol] = useState<string | null>(null);

  const running = w.status === 'active';
  const put = (patch: Partial<Workout>) => save('workouts', { ...w, ...patch });
  const setItem = (iid: string, fn: (i: WorkoutItem) => WorkoutItem) => put({ items: w.items.map((i) => (i.id === iid ? fn(i) : i)) });

  const toggle = (item: WorkoutItem, n: number) => {
    unlockSound();
    const done = !item.sets[n].done;
    const sets = item.sets.map((x, k) => (k !== n ? x : { ...x, done, at: done ? Date.now() : null, w: isTest(w) ? x.w : done ? { ...item.w } : x.w }));
    setItem(item.id, (i) => ({ ...i, sets }));
    if (!done || !running) return;
    if (item.restSec > 0) setRest({ start: Date.now(), secs: item.restSec });
    // MAX sets have no target, so results may still be missing: keep the card open.
    const missing = item.protocol.type === 'max' && handsOf(item.twoHanded).some((h) => sets.some((x) => x.r[h] == null));
    if (sets.every((x) => x.done) && !missing && !isTest(w)) {
      const at = w.items.findIndex((i) => i.id === item.id);
      setOpen([...w.items.slice(at + 1), ...w.items.slice(0, at)].find((i) => !finishedItem(i))?.id ?? null);
    }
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
    if (b && w.dayIndex != null && b.days.length) save('blocks', { ...b, pos: (w.dayIndex + 1) % b.days.length });
    setRest(null);
    go(isTest(w) ? (b ? `raport/${b.id}` : 'postep') : '');
  };
  const drop = () => {
    if (!confirm('Usunąć ten trening razem z wynikami?')) return;
    remove('workouts', w.id);
    setRest(null);
    go(running ? '' : 'historia');
  };
  const protocolItem = w.items.find((i) => i.id === protocol);
  const changeProtocol = (p: PlanItem) => {
    const items = w.items.map((i): WorkoutItem => {
      if (i.id !== p.id) return i;
      const sets = Array.from({ length: p.protocol.sets }, () => newSet(p.protocol, i.twoHanded));
      return { ...i, ...p, sets };
    });
    save('workouts', prefill({ ...w, items }, s.workouts, s.exercises));
  };
  const holdItem = w.items.find((i) => i.id === hold);

  return (
    <main className={rest ? 'with-rest' : ''}>
      <Header title={w.title} back={running ? '' : 'historia'}>
        <button type="button" className="tag" onClick={() => setDetails(!details)} aria-expanded={details}>{w.location} · {fmtDate(w.date).slice(0, 5)}</button>
      </Header>
      {details && (
        <section className="card">
          <PlaceAndDate w={w} onDate={(date) => put({ date })}
            onPlace={(location) => save('workouts', running ? prefill({ ...w, location }, s.workouts, s.exercises) : { ...w, location })} />
          <button type="button" className="danger" onClick={drop}>Usuń trening</button>
        </section>
      )}
      {!w.items.length && <p className="empty">{isTest(w) ? 'Dodaj ćwiczenie, którego maks chcesz sprawdzić.' : 'Dodaj ćwiczenia, które dziś robisz.'}</p>}
      {w.items.map((i) => (
        <ItemCard key={i.id} s={s} w={w} item={i} open={open === i.id} onOpen={() => setOpen(open === i.id ? null : i.id)}
          onChange={(fn) => setItem(i.id, fn)} onToggle={(n) => toggle(i, n)} onReplace={() => setPicking(i.id)} onProtocol={() => setProtocol(i.id)}
          onRemove={() => put({ items: w.items.filter((x) => x.id !== i.id) })} onHold={() => { unlockSound(); setHold(i.id); }} />
      ))}
      <button type="button" className="ghost wide" onClick={() => setPicking('new')}>+ Dodaj ćwiczenie</button>
      {running && <button type="button" className="primary wide" onClick={finish}>{isTest(w) ? 'Zakończ test' : 'Zakończ trening'}</button>}
      {rest && <RestBar rest={rest} onChange={setRest} />}
      {picking && <ExercisePicker onPick={pick} onClose={() => setPicking(null)} />}
      {protocolItem && <PlanItemEditor item={protocolItem} name={protocolItem.name} onChange={changeProtocol} onClose={() => setProtocol(null)} />}
      {holdItem && (
        <HoldTimer secs={holdSecs(holdItem)} title={holdItem.name} onClose={() => setHold(null)}
          onDone={() => { const n = holdItem.sets.findIndex((x) => !x.done); if (n >= 0) toggle(holdItem, n); setHold(null); }} />
      )}
    </main>
  );
}

function ItemCard({ s, w, item, open, onOpen, onChange, onToggle, onReplace, onProtocol, onRemove, onHold }: {
  s: State; w: Workout; item: WorkoutItem; open: boolean; onOpen: () => void; onChange: (fn: (i: WorkoutItem) => WorkoutItem) => void;
  onToggle: (n: number) => void; onReplace: () => void; onProtocol: () => void; onRemove: () => void; onHold: () => void;
}) {
  const [more, setMore] = useState(false);
  useEffect(() => { if (!open) setMore(false); }, [open]);
  const ex = s.exercises.find((e) => e.id === item.exerciseId);
  const hands = handsOf(item.twoHanded), step = ex?.step || 0.5, p = item.protocol, test = p.type === 'test';
  const done = item.sets.filter((x) => x.done).length;
  const complete = done === item.sets.length;
  // Asked only where the answer changes the next session.
  const rate = !test && !item.skipped && complete && progressionLabel(item, ex) !== '';
  const tips = w.status === 'active' && open && !item.skipped && done === 0 ? suggest(s.workouts, w, item, ex) : [];
  return (
    <section className={`card item ${item.skipped ? 'skipped' : complete ? 'complete' : ''}`}>
      <button type="button" className="item-head" onClick={onOpen} aria-expanded={open}>
        <span>
          <b>{item.key && '★ '}{item.name}</b>
          <small>{[protocolLabel(p), item.intensity, item.optional && 'opcjonalne'].filter(Boolean).join(' · ')}</small>
          {!open && (done > 0 || item.skipped) && <small>{summary(item)}{item.effort && ` · ${EFFORT.find(([k]) => k === item.effort)![1].toLowerCase()}`}</small>}
        </span>
        <span className="state">{item.skipped ? '–' : complete ? '✓' : test ? '' : `${done}/${item.sets.length}`}</span>
      </button>
      {rate && (open || !item.effort) && (
        <div className="effort"><span>Jak poszło?</span><div className="chips" role="group" aria-label="Jak poszło">{EFFORT.map(([k, text]) => <button type="button" key={k} aria-pressed={item.effort === k} onClick={() => onChange((i) => ({ ...i, effort: i.effort === k ? undefined : k }))}>{text}</button>)}</div></div>
      )}
      {open && (
        <div className="item-body">
          <Context s={s} w={w} item={item} ex={ex} />
          <ExercisePhotos exerciseId={item.exerciseId} name={item.name} />
          {item.note && <p className="note">{item.note}</p>}
          {ex?.description && <p className="note">{ex.description}</p>}
          {!item.skipped && (test ? <Attempts item={item} step={step} onChange={onChange} /> : (
            <>
              {hasWeight(p, ex) && (
                <div className={`hands n${hands.length}`}>
                  {hands.map((h) => (
                    <div key={h}>
                      <h4>{handName(h)} <span>kg</span></h4>
                      <Stepper label={`${handName(h)}, ciężar`} value={item.w[h]} step={step} placeholder="kg" onChange={(v) => onChange((i) => ({ ...i, w: { ...i.w, [h]: v } }))} />
                    </div>
                  ))}
                </div>
              )}
              {tips.length > 0 && (
                <div className="tips">
                  <p className="muted">Progresja w planie: {progressionLabel(item, ex)}</p>
                  {tips.map((t) => {
                    const pre = t.hand === 'B' ? '' : `${t.hand}: `;
                    if (t.total) return <p key={t.hand}>{pre}ostatnio razem {t.from}, dziś pobij: <b>{t.to} powt.</b></p>;
                    if (t.to === t.from) return <p key={t.hand}>{pre}zostań przy {fmt(t.from)} {t.unit} <small>({t.why ?? `udane sesje: ${t.ok} z ${t.need}`})</small></p>;
                    const kg = t.unit === 'kg', taken = (kg ? item.w[t.hand] : item.sets.find((x) => !x.done)?.r[t.hand]) === t.to, next = taken ? t.from : t.to;
                    return (
                      <button type="button" key={t.hand} className="tip" aria-pressed={taken} onClick={() => onChange((i) => (kg ? { ...i, w: { ...i.w, [t.hand]: next } } : { ...i, sets: i.sets.map((x) => (x.done ? x : { ...x, r: { ...x.r, [t.hand]: next } })) }))}>
                        <em>{pre}{fmt(t.from)} → <b>{fmt(t.to)} {t.unit}</b>{t.why && <small>{t.why}</small>}</em><span>{taken ? '✓ przyjęte' : 'Przyjmij'}</span>
                      </button>
                    );
                  })}
                </div>
              )}
              {done === 0 && warmupOf(item, ex).length > 0 && hands.some((h) => item.w[h]) && (
                <div className="warm">
                  <h3>Rozgrzewka</h3>
                  {warmupOf(item, ex).map((x, n) => {
                    const on = item.warmed?.includes(n) ?? false;
                    return (
                      <button type="button" key={n} aria-pressed={on} onClick={() => onChange((i) => ({ ...i, warmed: on ? i.warmed!.filter((k) => k !== n) : [...(i.warmed ?? []), n] }))}>
                        {hands.filter((h) => item.w[h]).map((h) => <span key={h}>{h !== 'B' && <small>{h} </small>}{fmt(warmupKg(item.w[h]!, x.pct, step))}</span>)}
                        <small>{on ? '✓' : `×${x.reps}${isTimed(p) ? ' s' : ''}`}</small>
                      </button>
                    );
                  })}
                </div>
              )}
              <div className="sets">
                {item.sets.map((x, n) => (
                  <div key={n} className={`set n${hands.length} ${x.done ? 'done' : ''}`}>
                    <span className="n">{n + 1}</span>
                    {p.type === 'free' ? <span className="grow">Seria {n + 1}</span> : hands.map((h) => (
                      <label key={h}>
                        <NumInput label={`Seria ${n + 1}, ${handName(h)}, ${isTimed(p) ? 'sekundy' : 'powtórzenia'}`} value={x.r[h]} placeholder={h === 'B' ? '–' : h}
                          className={x.done && x.r[h] == null ? 'missing' : ''}
                          onChange={(v) => onChange((i) => ({ ...i, sets: i.sets.map((y, k) => (k === n ? { ...y, r: { ...y.r, [h]: v } } : y)) }))} />
                        <small>{isTimed(p) ? 's' : 'powt.'}{x.done && x.w[h] != null && ` · ${fmt(x.w[h])} kg`}</small>
                      </label>
                    ))}
                    <button type="button" className="tick" aria-pressed={x.done} aria-label={`Seria ${n + 1} zrobiona`} onClick={() => onToggle(n)}>✓</button>
                  </div>
                ))}
              </div>
              {isTimed(p) && !complete && <button type="button" className="primary wide" onClick={onHold}>⏱ Timer {holdSecs(item)} s</button>}
            </>
          ))}
          <div className="actions">
            {!test && <button type="button" className="ghost" onClick={() => onChange((i) => ({ ...i, skipped: !i.skipped }))}>{item.skipped ? 'Jednak robię' : 'Pomiń'}</button>}
            <button type="button" className="ghost" onClick={() => setMore(!more)} aria-expanded={more}>Więcej</button>
          </div>
          {more && (
            <>
              <textarea aria-label="Notatka" placeholder="Notatka: technika, odczucia" defaultValue={item.log} onChange={(e) => { const log = e.target.value; onChange((i) => ({ ...i, log })); }} />
              <div className="actions">
                {!test && !item.skipped && <button type="button" className="ghost" onClick={() => onChange((i) => ({ ...i, sets: [...i.sets, newSet(i.protocol, i.twoHanded)] }))}>+ seria</button>}
                {!test && !item.skipped && item.sets.length > 1 && !item.sets.at(-1)!.done && <button type="button" className="ghost" onClick={() => onChange((i) => ({ ...i, sets: i.sets.slice(0, -1) }))}>− seria</button>}
                {done === 0 && !test && <button type="button" className="ghost" onClick={onProtocol}>Zmień serie i powt.</button>}
                {done === 0 && <button type="button" className="ghost" onClick={onReplace}>Zamień ćwiczenie</button>}
                <button type="button" className="danger" onClick={() => (done === 0 || confirm('Usunąć ćwiczenie z wynikami?')) && onRemove()}>Usuń z treningu</button>
              </div>
            </>
          )}
          {!more && item.log && <p className="note">{item.log}</p>}
        </div>
      )}
    </section>
  );
}
/** The planned time, or the longer one accepted for the next set. */
const holdSecs = (i: WorkoutItem) => Math.max(0, ...Object.values(i.sets.find((x) => !x.done)?.r ?? {}).map((n) => n ?? 0)) || (i.protocol.secs ?? 10);
const handName = (h: Hand) => ({ P: 'Prawa', L: 'Lewa', B: 'Oburącz' })[h];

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
      {!same && other && line(`Dla orientacji (${[other.item.intensity, protocolLabel(other.item.protocol)].filter(Boolean).join(' ')})`, other)}
      {!same && !other && hasWeight(item.protocol, ex) && <p className="prev"><span>Pierwszy raz. Wpisz ciężar, następnym razem podpowie się sam.</span></p>}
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
              <div key={h}>
                <h4>{handName(h)} <span>kg</span></h4>
                <Stepper label={`Próba ${n + 1}, ${handName(h)}`} value={x.w[h]} step={step} placeholder="kg" onChange={(v) => setN(n, (y) => ({ ...y, w: { ...y.w, [h]: v } }))} />
                <div className="verdict">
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
