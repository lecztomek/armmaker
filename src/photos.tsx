import { useState } from 'react';
import { uid } from './base.ts';
import { remove, save, useStore } from './store.ts';
import { Sheet } from './ui.tsx';

/** Shrinks a photo so it fits in a database document (1 MB limit) and syncs quickly. */
export async function shrink(file: File): Promise<string> {
  const img = await createImageBitmap(file, { imageOrientation: 'from-image' });
  for (let size = 1100, q = 0.78; ; size *= 0.8, q *= 0.92) {
    const k = Math.min(1, size / Math.max(img.width, img.height));
    const c = document.createElement('canvas');
    c.width = Math.round(img.width * k);
    c.height = Math.round(img.height * k);
    c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height);
    const data = c.toDataURL('image/jpeg', q);
    if (data.length < 300_000 || size < 300) return data;
  }
}

export function ExercisePhotos({ exerciseId, name }: { exerciseId: string; name: string }) {
  const photos = useStore().photos.filter((p) => p.exerciseId === exerciseId);
  const [open, setOpen] = useState(false);
  if (!photos.length) return null;
  return (
    <>
      <div className="photos">
        {photos.map((p) => <button type="button" key={p.id} aria-label="Powiększ zdjęcie" onClick={() => setOpen(true)}><img src={p.data} alt={name} /></button>)}
      </div>
      {open && <Sheet title={name} onClose={() => setOpen(false)}>{photos.map((p) => <div key={p.id} className="bigphoto"><img className="full" src={p.data} alt={name} /><button type="button" className="danger small" onClick={() => { if (!confirm('Usunąć to zdjęcie z ćwiczenia?')) return; remove('photos', p.id); if (photos.length === 1) setOpen(false); }}>Usuń zdjęcie</button></div>)}</Sheet>}
    </>
  );
}
/** Adds photos to the exercise itself, so they are there in every next training. The phone asks whether to take one or pick it. */
export function AddPhoto({ exerciseId }: { exerciseId: string }) {
  const [busy, setBusy] = useState(false);
  const add = async (files: File[]) => {
    setBusy(true);
    try { for (const f of files) save('photos', { id: uid(), exerciseId, data: await shrink(f) }); } catch { alert('Nie udało się wczytać zdjęcia. Spróbuj innego.'); }
    setBusy(false);
  };
  return <label className="ghost addphoto"><input type="file" accept="image/*" multiple aria-label="Dodaj zdjęcie ćwiczenia" disabled={busy} onChange={(e) => { const f = [...(e.target.files ?? [])]; e.target.value = ''; void add(f); }} />{busy ? 'Zapisuję…' : '+ Zdjęcie'}</label>;
}
