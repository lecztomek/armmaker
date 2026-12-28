import { useState, type ReactNode } from 'react';
import type { Exercise } from './types.ts';
import { isTestable, isWeighted, typesOf, uid } from './logic.ts';
import { MUSCLES, musclesOf, type Muscle } from './analysis.ts';
import { DIRECTIONS } from './seed.ts';
import { remove, save, useStore } from './store.ts';
import { shrink } from './photos.tsx';
import { TYPES } from './PlanItemEditor.tsx';
import { Check, Chips, Field, Header, Sheet } from './ui.tsx';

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
  const commit = (x: Exercise) => {
    for (const data of added) save('photos', { id: uid(), exerciseId: x.id, data });
    for (const id of removed) remove('photos', id);
    save('exercises', x); onSaved?.(x); if (!onSaved) onClose(); };
  return (
    <Sheet title={initial.id ? 'Ćwiczenie' : 'Nowe ćwiczenie'} onClose={onClose}>
      <Field label="Nazwa"><input value={e.name} onChange={(v) => set({ ...e, name: v.target.value })} /></Field>
      <Field label="Kierunek siły"><select value={e.direction} onChange={(v) => set({ ...e, direction: v.target.value })}>{DIRECTIONS.map((d) => <option key={d}>{d}</option>)}</select></Field>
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
  const place = (d: string) => { const i = (DIRECTIONS as readonly string[]).indexOf(d); return i < 0 ? DIRECTIONS.length : i; };
  const names = [...new Set(list.map((e) => e.direction))].sort((a, b) => place(a) - place(b));
  return names.map((d) => {
    const own = list.filter((e) => e.direction === d).sort((a, b) => a.name.localeCompare(b.name, 'pl'));
    return <details key={d} open className="exgroup"><summary>{d || 'Inne'} <small>{own.length}</small></summary>{own.map(row)}</details>;
  });
}

type Filter = 'all' | 'plan' | 'test' | 'hidden';
export function Exercises() {
  const { exercises, workouts, blocks } = useStore();
  const [edit, setEdit] = useState<Partial<Exercise> | null>(null);
  const [q, setQ] = useState(''), [filter, setFilter] = useState<Filter>('all');
  const used = new Set(blocks.find((b) => b.status === 'active')?.days.flatMap((d) => (d.rest ? [] : d.items.map((i) => i.exerciseId))));
  const pass = (e: Exercise, f: Filter) => (f === 'hidden' ? !!e.archived : !e.archived && (f === 'all' || (f === 'plan' ? used.has(e.id) : isTestable(e, workouts))));
  const filters = ([['all', 'Wszystkie'], ['plan', 'W planie'], ['test', 'Do testu rekordu'], ['hidden', 'Ukryte']] as const).filter(([f]) => f === 'all' || f === filter || exercises.some((e) => pass(e, f)));
  const list = exercises.filter((e) => pass(e, filter) && `${e.name} ${e.direction}`.toLowerCase().includes(q.trim().toLowerCase()));
  return (
    <main>
      <Header title="Baza ćwiczeń" />
      <button type="button" className="primary wide" onClick={() => setEdit({})}>+ Nowe ćwiczenie</button>
      <input type="search" placeholder="Szukaj" aria-label="Szukaj" value={q} onChange={(e) => setQ(e.target.value)} />
      <Chips label="Pokaż" options={filters} value={filter} onChange={setFilter} />
      <Grouped list={list} row={(e) => (
        <button type="button" key={e.id} className="row" onClick={() => setEdit(e)}>
          <span><b>{e.name}</b><small>{[used.has(e.id) && 'w planie', isTestable(e, workouts) && 'test rekordu', !isWeighted(e) && 'bez ciężaru', e.twoHanded && 'oburącz'].filter(Boolean).join(' · ') || musclesOf(e).main.join(', ')}</small></span>
        </button>
      )} />
      {!list.length && <p className="empty">Nic nie pasuje.</p>}
      {edit && <ExerciseEditor initial={edit} onClose={() => setEdit(null)} />}
    </main>
  );
}
