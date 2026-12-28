import { useState } from 'react';
import { useStore } from './store.ts';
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
      {open && <Sheet title={name} onClose={() => setOpen(false)}>{photos.map((p) => <img key={p.id} className="full" src={p.data} alt={name} />)}</Sheet>}
    </>
  );
}
