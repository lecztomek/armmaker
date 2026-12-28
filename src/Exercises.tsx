import { useState } from 'react';
import type { Exercise } from './types.ts';
import { uid } from './logic.ts';
import { DIRECTIONS } from './seed.ts';
import { save, useStore } from './store.ts';
import { Check, Field, Header, NumInput, Sheet } from './ui.tsx';

export function ExerciseEditor({ initial, onClose, onSaved }: { initial: Partial<Exercise>; onClose: () => void; onSaved?: (e: Exercise) => void }) {
  const [e, set] = useState<Exercise>({
    id: uid(), name: '', direction: DIRECTIONS[0], description: '', perLocation: true, twoHanded: false, step: 0.5, ...initial,
  });
  const commit = (x: Exercise) => { save('exercises', x); onSaved?.(x); if (!onSaved) onClose(); };
  return (
    <Sheet title={initial.id ? 'Ćwiczenie' : 'Nowe ćwiczenie'} onClose={onClose}>
      <Field label="Nazwa"><input value={e.name} onChange={(v) => set({ ...e, name: v.target.value })} /></Field>
      <Field label="Kierunek siły"><select value={e.direction} onChange={(v) => set({ ...e, direction: v.target.value })}>{DIRECTIONS.map((d) => <option key={d}>{d}</option>)}</select></Field>
      <Check label="Ciężar zależy od miejsca (inny wyciąg)" checked={e.perLocation} onChange={(perLocation) => set({ ...e, perLocation })} />
      <Check label="Oburącz (jeden wynik zamiast P i L)" checked={e.twoHanded} onChange={(twoHanded) => set({ ...e, twoHanded })} />
      <Field label="Skok ciężaru (kg)"><NumInput label="Skok ciężaru" value={e.step} onChange={(n) => set({ ...e, step: n ?? 0 })} /></Field>
      <Field label="Opis" hint="Rączka, wysokość wyciągu, kąt, zakres ruchu, link do filmu"><textarea value={e.description} onChange={(v) => set({ ...e, description: v.target.value })} /></Field>
      <button type="button" className="primary wide" disabled={!e.name.trim()} onClick={() => commit({ ...e, name: e.name.trim(), step: e.step || 0.5 })}>Zapisz</button>
      {initial.id && <button type="button" className="danger wide" onClick={() => commit({ ...e, archived: !e.archived })}>{e.archived ? 'Przywróć' : 'Ukryj z listy'}</button>}
    </Sheet>
  );
}

export function Exercises() {
  const { exercises } = useStore();
  const [edit, setEdit] = useState<Partial<Exercise> | null>(null);
  const list = [...exercises].sort((a, b) => Number(!!a.archived) - Number(!!b.archived) || a.direction.localeCompare(b.direction, 'pl') || a.name.localeCompare(b.name, 'pl'));
  return (
    <main>
      <Header title="Ćwiczenia" back="plan" />
      <button type="button" className="ghost wide" onClick={() => setEdit({})}>+ Nowe ćwiczenie</button>
      {list.map((e) => (
        <button type="button" key={e.id} className={`row ${e.archived ? 'skipped' : ''}`} onClick={() => setEdit(e)}>
          <span><b>{e.name}</b><small>{[e.direction, e.perLocation && 'osobno dla miejsc', e.twoHanded && 'oburącz', e.archived && 'ukryte'].filter(Boolean).join(' · ')}</small></span>
        </button>
      ))}
      {edit && <ExerciseEditor initial={edit} onClose={() => setEdit(null)} />}
    </main>
  );
}
