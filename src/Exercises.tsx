import { useState } from 'react';
import type { Exercise } from './types.ts';
import { isTestable, isWeighted, typesOf, uid } from './logic.ts';
import { MUSCLES, musclesOf, type Muscle } from './analysis.ts';
import { DIRECTIONS } from './seed.ts';
import { remove, save, useStore } from './store.ts';
import { shrink } from './photos.tsx';
import { TYPES } from './PlanItemEditor.tsx';
import { Check, Chips, Field, Header, NumInput, Sheet } from './ui.tsx';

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
      {weighted && <Check label="Nadaje się do testu maksa" checked={isTestable(e, workouts)} onChange={(testable) => set({ ...e, testable })} />}
      {weighted && <Field label="Najmniejszy krok ciężaru (kg)"><NumInput label="Skok ciężaru" value={e.step} onChange={(n) => set({ ...e, step: n ?? 0 })} /></Field>}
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

export function Exercises() {
  const { exercises, workouts } = useStore();
  const [edit, setEdit] = useState<Partial<Exercise> | null>(null);
  const list = [...exercises].sort((a, b) => Number(!!a.archived) - Number(!!b.archived) || a.direction.localeCompare(b.direction, 'pl') || a.name.localeCompare(b.name, 'pl'));
  return (
    <main>
      <Header title="Baza ćwiczeń" />
      <p className="muted">Tu są ćwiczenia i ich mięśnie. Serie, powtórzenia i rodzaj progresji ustawiasz w planie.</p>
      <button type="button" className="ghost wide" onClick={() => setEdit({})}>+ Nowe ćwiczenie</button>
      {list.map((e) => (
        <button type="button" key={e.id} className={`row ${e.archived ? 'skipped' : ''}`} onClick={() => setEdit(e)}>
          <span><b>{e.name}</b><small>{[e.direction, !isWeighted(e) && 'bez ciężaru', e.perLocation && isWeighted(e) && 'osobno dla miejsc', e.twoHanded && 'oburącz', isTestable(e, workouts) && 'test maksa', e.archived && 'ukryte'].filter(Boolean).join(' · ')}</small></span>
        </button>
      ))}
      {edit && <ExerciseEditor initial={edit} onClose={() => setEdit(null)} />}
    </main>
  );
}
