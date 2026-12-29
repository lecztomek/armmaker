import type { ReactNode } from 'react';
import type { Exercise } from './types.ts';
import { DIRECTIONS } from './seed.ts';
import { useStore } from './store.ts';

/** One simple picture per direction: how the hand or the force moves. */
const ICONS: ReactNode[] = [
  <><path d="M19 12a7 7 0 1 1-2.6-5.4" /><path d="M17 2.5v4.6h-4.6" /><circle cx="12" cy="12" r="1.6" /></>,
  <><path d="M4 7c0 7 3.5 11 8 11s8-4 8-11" /><path d="M16.8 9.6 20 6.4l2.4 3.6" /><path d="M9 7.5v3.5M12.5 7.5v4" /></>,
  <><path d="M21 12H7" /><path d="m12 6-6 6 6 6" /><path d="M3 4.5v15" /></>,
  <><path d="M6 3.500v14h14" /><path d="M6 10.500a7 7 0 0 1 7 7" /><circle cx="6" cy="17.500" r="1.600" /></>,
  <><path d="M3 12h13" /><path d="m11.5 6.5 5.500 5.500-5.500 5.500" /><path d="M21 4.500v15" /></>,
  <><path d="M12 20V6" /><path d="m6 11.500 6-6 6 6" /><path d="M5 21h14" /></>,
  <><path d="M7 11V6.500a1.700 1.700 0 0 1 3.300 0V11M10.300 10V5a1.700 1.700 0 0 1 3.400 0v5M13.700 10V6a1.700 1.700 0 0 1 3.300 0v7.500c0 4-2.200 6.500-5.500 6.500S6 18 5 14.500l-.8-2.600c-.4-1.500 1.500-2.300 2.300-1z" /></>,
  <><path d="M4 5c2.500 0 4 1 5 2.500h6C16 6 17.500 5 20 5c0 6-1.500 10-4.500 15h-7C5.500 15 4 11 4 5z" /><path d="M12 8v12" /></>,
  <><path d="M7 12h10M4.500 8.500v7M7.500 6.500v11M16.500 6.500v11M19.500 8.500v7" /></>,
];
const place = (d = '') => { const i = DIRECTIONS.indexOf(d); return i < 0 ? DIRECTIONS.length - 1 : i; };
/** CSS class that sets the colour (--dir) of a direction. */
export const dirClass = (d?: string): string => `dir${place(d)}`;

export const DirIcon = ({ d, small }: { d?: string; small?: boolean }) => (
  <span className={`dirmark ${dirClass(d)} ${small ? 'sm' : ''}`} aria-hidden="true"><svg viewBox="0 0 24 24">{ICONS[place(d)]}</svg></span>
);
/** The exercise's own photo, or the picture of its direction. */
export function Thumb({ ex }: { ex?: Exercise }) {
  const photo = useStore().photos.find((p) => p.exerciseId === ex?.id);
  return photo ? <span className={`dirmark ${dirClass(ex?.direction)}`} aria-hidden="true"><img src={photo.data} alt="" /></span> : <DirIcon d={ex?.direction} />;
}
/** Only a real photo: in a list under the heading of its direction the icon would say nothing new. */
export function Photo({ ex }: { ex: Exercise }) {
  const photo = useStore().photos.find((p) => p.exerciseId === ex.id);
  return photo ? <span className="dirmark" aria-hidden="true"><img src={photo.data} alt="" /></span> : null;
}
export const DirRow = ({ list }: { list: (string | undefined)[] }) => <span className="dirset">{[...new Set(list)].map((d) => <DirIcon key={d ?? ''} d={d} small />)}</span>;
