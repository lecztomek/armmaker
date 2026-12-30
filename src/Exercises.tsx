import { useState, type ReactNode } from 'react';
import type { Exercise } from './types.ts';
import { dirClass, DirIcon, Photo } from './Dir.tsx';
import { fmt, handsOf, isTestable, isWeighted, typesOf, uid } from './logic.ts';
import { MUSCLES, musclesOf, withDirection, type Muscle } from './analysis.ts';
import type { Series } from './forecast.ts';
import { lastOf } from './goals.ts';
import { useInsight } from './Insight.tsx';
import { BACK, DIRECTIONS } from './seed.ts';
import { remove, save, useStore } from './store.ts';
import { shrink } from './photos.tsx';
import { TYPES } from './PlanItemEditor.tsx';
import { autoFit } from './auto.ts';
import { Check, Chips, Field, Header, NumInput, Sheet, Sub, useWide } from './ui.tsx';

/** A rough weight and the least step: enough to tell how to add weight here. */
function FitFields({ e, set }: { e: Exercise; set: (e: Exercise) => void }) {
  const types = typesOf(e), sets = ([['reps', { reps: 5, secs: null }], ['iso', { reps: null, secs: 10 }], ['max', { reps: null, secs: null }]] as const).filter(([t]) => types.includes(t));
  const fits = sets.flatMap(([type, p]) => { const f = autoFit({ id: '', exerciseId: e.id, protocol: { type, sets: 3, repsMax: null, ...p }, restSec: 0, optional: false, note: '', role: 'progress' }, e); return f ? [{ type, f }] : []; });
  return (
    <div className="field"><span>Jak zwiększać ciężar</span>
      <div className="fitgrid">
        {handsOf(e.twoHanded).map((h) => <Field key={h} label={`${h === 'P' ? 'Prawa' : h === 'L' ? 'Lewa' : 'Robocze'} (kg)`}><NumInput label={`Ciężar roboczy ${h}`} value={e.work?.[h]} placeholder="–" onChange={(n) => set({ ...e, work: { ...e.work, [h]: n } })} /></Field>)}
        <Field label="Skok (kg)"><NumInput label="Najmniejszy skok" value={e.step} onChange={(n) => set({ ...e, step: n || 0.5 })} /></Field>
      </div>
      <small>Mniej więcej, ile robisz w seriach, i ile najmniej da się dołożyć. Tylko do doboru progresji.</small>
      {fits.length > 0 && <div className="fits">{fits.map(({ type, f }) => <p key={type}><b>{{ reps: 'Powtórzenia', iso: 'Iso', max: 'Do upadku' }[type]}:</b> {f.how}.</p>)}<small>{fits[0].f.why}</small></div>}
    </div>
  );
}
export function ExerciseEditor({ initial, onClose, onSaved }: { initial: Partial<Exercise>; onClose: () => void; onSaved?: (e: Exercise) => void }) {
  const [e, set] = useState<Exercise>({
    id: uid(), name: '', direction: DIRECTIONS[0], description: '', perLocation: true, twoHanded: false, step: 0.5, ...initial,
  });
  const { photos, workouts } = useStore(), saved = photos.filter((p) => p.exerciseId === e.id);
  const [added, setAdded] = useState<string[]>([]);
  const [removed, setRemoved] = useState<string[]>([]);
  const [photoError, setPhotoError] = useState('');
  const addPhotos = async (files: File[]) => {
    setPhotoError('');
    try {
      const data = await Promise.all(files.map(shrink));
      setAdded((a) => [...a, ...data]);
    } catch { setPhotoError('Nie udało się odczytać zdjęcia. Spróbuj z plikiem JPG lub PNG.'); }
  };
  const muscles = musclesOf(e), weighted = isWeighted(e);
  /** Tap order: main, secondary, none. */
  const cycle = (k: Muscle) => {
    const without = (l: Muscle[]) => l.filter((x) => x !== k);
    const { main, secondary } = muscles;
    set({ ...e, main: main.includes(k) || secondary.includes(k) ? without(main) : [...main, k], secondary: main.includes(k) ? [...without(secondary), k] : without(secondary) });
  };
  const commit = ({ split: _, ...x }: Exercise) => {
    for (const data of added) save('photos', { id: uid(), exerciseId: x.id, data });
    for (const id of removed) remove('photos', id);
    save('exercises', x); onSaved?.(x); if (!onSaved) onClose(); };
  return (
    <Sheet title={initial.id ? 'Ćwiczenie' : 'Nowe ćwiczenie'} onClose={onClose}>
      <Field label="Nazwa"><input value={e.name} onChange={(v) => set({ ...e, name: v.target.value })} /></Field>
      <Field label="Kierunek siły"><select value={e.direction} onChange={(v) => set(withDirection(e, v.target.value))}>{DIRECTIONS.map((d) => <option key={d}>{d}</option>)}</select></Field>
      {weighted && <FitFields e={e} set={set} />}
      <div className="field"><span>Mięśnie: 1. dotknięcie = główny, 2. = poboczny, 3. = brak</span>
        <div className="chips muscles">
          {MUSCLES.map((k) => {
            const role = muscles.main.includes(k) ? 'main' : muscles.secondary.includes(k) ? 'secondary' : '';
            return <button type="button" key={k} className={role} aria-label={`${k}: ${role === 'main' ? 'główny' : role ? 'poboczny' : 'brak'}`} onClick={() => cycle(k)}>{k}{role && <small>{role === 'main' ? 'główny' : 'poboczny'}</small>}</button>;
          })}
        </div>
      </div>
      <div className="field"><span>Ciężar</span><Chips label="Ciężar" options={[['yes', 'Z ciężarem'], ['no', 'Bez ciężaru']]} value={weighted ? 'yes' : 'no'} onChange={(v) => set({ ...e, weighted: v === 'yes', types: typesOf(e) })} />{!weighted && <small>W treningu nie będzie pola na kilogramy, np. guma albo opór nie do ruszenia.</small>}</div>
      <div className="field"><span>Jakie serie są możliwe</span>
        <div className="chips" role="group" aria-label="Jakie serie są możliwe">
          {TYPES.map(([t, label]) => {
            const types = typesOf(e), on = types.includes(t);
            return <button type="button" key={t} aria-pressed={on} disabled={on && types.length === 1} onClick={() => set({ ...e, weighted, types: TYPES.map(([x]) => x).filter((x) => (x === t ? !on : types.includes(x))) })}>{label}</button>;
          })}
        </div>
      </div>
      {weighted && <Check label="Ciężar zależy od miejsca (inny wyciąg)" checked={e.perLocation} onChange={(perLocation) => set({ ...e, perLocation })} />}
      <Check label="Oburącz (jeden wynik zamiast P i L)" checked={e.twoHanded} onChange={(twoHanded) => set({ ...e, twoHanded })} />
      {weighted && <Check label="Sprawdzam na nim rekord (test na 1 powtórzenie)" checked={isTestable(e, workouts)} onChange={(testable) => set({ ...e, testable })} />}
      <Field label="Opis" hint="Rączka, wysokość wyciągu, kąt, zakres ruchu, link do filmu"><textarea value={e.description} onChange={(v) => set({ ...e, description: v.target.value })} /></Field>
      <div className="field"><span>Zdjęcia</span>
        <div className="photos">
          {saved.filter((p) => !removed.includes(p.id)).map((p) => <button type="button" key={p.id} aria-label="Usuń zdjęcie" onClick={() => setRemoved([...removed, p.id])}><img src={p.data} alt="" /><i>✕</i></button>)}
          {added.map((d, n) => <button type="button" key={n} aria-label="Usuń zdjęcie" onClick={() => setAdded(added.filter((_, k) => k !== n))}><img src={d} alt="" /><i>✕</i></button>)}
          <label className="add"><input type="file" accept="image/*" multiple aria-label="Dodaj zdjęcie" onChange={(v) => { const f = [...(v.target.files ?? [])]; v.target.value = ''; void addPhotos(f); }} />+</label>
        </div>
        {photoError && <small className="error" role="alert">{photoError}</small>}
      </div>
      <button type="button" className="primary wide" disabled={!e.name.trim()} onClick={() => commit({ ...e, ...musclesOf(e), weighted, types: typesOf(e), name: e.name.trim(), step: e.step || 0.5 })}>Zapisz</button>
      {initial.id && <button type="button" className="danger wide" onClick={() => commit({ ...e, archived: !e.archived })}>{e.archived ? 'Przywróć' : 'Ukryj z listy'}</button>}
    </Sheet>
  );
}

/** Exercises under the headings of their directions, in the order used everywhere. */
export function Grouped({ list, row }: { list: Exercise[]; row: (e: Exercise) => ReactNode }) {
  const place = (d: string) => { const i = DIRECTIONS.indexOf(d); return i < 0 ? DIRECTIONS.length : i; };
  const names = [...new Set(list.map((e) => e.direction))].sort((a, b) => place(a) - place(b));
  return names.map((d) => {
    const own = list.filter((e) => e.direction === d).sort((a, b) => a.name.localeCompare(b.name, 'pl'));
    return <details key={d} open className={`exgroup ${dirClass(d)}`}><summary><DirIcon d={d} /><b>{d || 'Inne'}</b><small>{own.length}</small></summary><div className="exlist">{own.map(row)}</div></details>;
  });
}

/** Last weight and how it changed, at a glance. */
function Mini({ all }: { all: Series[] }) {
  const s = [...all].sort((a, b) => b.points.length - a.points.length)[0];
  if (!s) return null;
  const v = s.points.flatMap((p) => Object.values(p.kg)), lo = Math.min(...v), hi = Math.max(...v), n = s.points.length;
  const last = lastOf(s), top = Math.max(...Object.values(last).map((x) => x ?? 0));
  return (
    <span className="exmini"><b>{fmt(top)} kg</b>
      {n > 1 && <svg viewBox="0 0 64 24" aria-hidden="true">{s.hands.map((h) => <path key={h} d={s.points.flatMap((p, i) => (p.kg[h] == null ? [] : [`${((i / (n - 1)) * 60 + 2).toFixed(1)},${(21 - ((p.kg[h]! - lo) / (hi - lo || 1)) * 18).toFixed(1)}`])).map((q, i) => `${i ? 'L' : 'M'}${q}`).join('')} />)}</svg>}
    </span>
  );
}

type Filter = 'all' | 'plan' | 'test' | 'hidden';
export function Exercises() {
  const { exercises, workouts, blocks } = useStore();
  const [edit, setEdit] = useState<Partial<Exercise> | null>(null), wide = useWide();
  const [q, setQ] = useState(''), [filter, setFilter] = useState<Filter>('all');
  const used = new Set(blocks.find((b) => b.status === 'active')?.days.flatMap((d) => (d.rest ? [] : d.items.map((i) => i.exerciseId))));
  const pass = (e: Exercise, f: Filter) => (f === 'hidden' ? !!e.archived : !e.archived && (f === 'all' || (f === 'plan' ? used.has(e.id) : isTestable(e, workouts))));
  const filters = ([['all', 'Wszystkie'], ['plan', 'W planie'], ['test', 'Rekordy'], ['hidden', 'Ukryte']] as const).filter(([f]) => f === 'all' || f === filter || exercises.some((e) => pass(e, f)));
  const [dir, setDir] = useState(''), { series } = useInsight();
  const shown = exercises.filter((e) => pass(e, filter)), dirs = DIRECTIONS.filter((d) => shown.some((e) => e.direction === d));
  const list = shown.filter((e) => (!dir || !dirs.includes(dir) || e.direction === dir) && `${e.name} ${e.direction}`.toLowerCase().includes(q.trim().toLowerCase()));
  const halves = exercises.filter((e) => e.split && !e.archived);
  return (
    <main className="broad">
      <Header title="Plan"><button type="button" className="primary" onClick={() => setEdit({})}>+ Nowe ćwiczenie</button></Header>
      <Sub of="plan" at="cwiczenia" />
      <div className={wide ? 'column' : 'base'}><aside className="card basebar">
      <input type="search" placeholder="Szukaj" aria-label="Szukaj" value={q} onChange={(e) => setQ(e.target.value)} />
      <Chips label="Pokaż" options={filters} value={filter} onChange={setFilter} />
      {dirs.length > 1 && <div className="dirgrid" role="group" aria-label="Kierunek siły">{dirs.map((d) => <button type="button" key={d} aria-pressed={dir === d} onClick={() => setDir(dir === d ? '' : d)}>{d}<small>{shown.filter((e) => e.direction === d).length}</small></button>)}</div>}
      </aside><div className="baselist">
      {halves.length > 0 && (
        <section className="card">
          <b>Backpressure to teraz dwa kierunki</b>
          <p className="muted">Co głównie ćwiczysz? Zmienisz to później w ćwiczeniu.</p>
          {halves.map(({ split: _, ...e }) => (
            <div key={e.id} className="halves"><b>{e.name}</b>
              <div className="actions two">{BACK.map((d) => <button type="button" key={d} className={`ghost ${dirClass(d)}`} aria-label={`${e.name}: ${d}`} onClick={() => save('exercises', withDirection(e, d))}><DirIcon d={d} small />{d}</button>)}</div>
            </div>
          ))}
        </section>
      )}
      {wide && list.length > 0 && <section className="card"><table className="data rows"><thead><tr><th>Ćwiczenie</th><th>Kierunek</th><th>Mięśnie główne</th><th>Użycie</th><th className="r">Ostatnio</th></tr></thead>
        <tbody>{[...list].sort((a, b) => DIRECTIONS.indexOf(a.direction) - DIRECTIONS.indexOf(b.direction) || a.name.localeCompare(b.name, 'pl')).map((e) => <tr key={e.id} className="link" onClick={() => setEdit(e)}><td><span className="named"><Photo ex={e} /><button type="button" className="cell">{e.name}</button></span></td><td>{e.direction}</td><td>{musclesOf(e).main.join(', ')}</td><td className="muted">{[used.has(e.id) && 'w planie', isTestable(e, workouts) && 'test maksa', !isWeighted(e) && 'bez ciężaru', e.twoHanded && 'oburącz'].filter(Boolean).join(', ') || '–'}</td><td className="r"><Mini all={series.filter((x) => x.exerciseId === e.id)} /></td></tr>)}</tbody></table></section>}
      {!wide && <Grouped list={list} row={(e) => (
        <button type="button" key={e.id} className="row exrow" onClick={() => setEdit(e)}>
          <Photo ex={e} />
          <span className="grow"><b>{e.name}</b><small>{[used.has(e.id) && 'w planie', isTestable(e, workouts) && 'test rekordu', !isWeighted(e) && 'bez ciężaru', e.twoHanded && 'oburącz'].filter(Boolean).join(' · ') || musclesOf(e).main.join(', ')}</small></span>
          <small className="exmuscles">{musclesOf(e).main.join(', ')}</small>
          <Mini all={series.filter((x) => x.exerciseId === e.id)} />
        </button>
      )} />}
      {!list.length && <p className="empty">Nic nie pasuje.</p>}
      </div></div>
      {edit && <ExerciseEditor initial={edit} onClose={() => setEdit(null)} />}
    </main>
  );
}
