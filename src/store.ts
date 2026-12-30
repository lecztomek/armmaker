import { useSyncExternalStore } from 'react';
import { backend, COLLECTIONS, type Col, type Doc, type User } from './backend.ts';
import { setMethods, setPresets } from './methods.ts';
import { setPaths } from './path.ts';
import { modern } from './seed.ts';
import type { Block, Exercise, Photo, Settings, Workout } from './types.ts';

export interface State {
  user: User | null | undefined;
  ready: boolean; error: string;
  exercises: Exercise[]; blocks: Block[]; workouts: Workout[]; photos: Photo[]; settings: Settings;
}
const DEFAULT_SETTINGS: Settings = { id: 'main', locations: ['Dom', 'Krk', 'Factory'], lastLocation: 'Dom' };
const EMPTY = { ready: false, error: '', exercises: [], blocks: [], workouts: [], photos: [], settings: DEFAULT_SETTINGS };

let state: State = { user: undefined, ...EMPTY };
const listeners = new Set<() => void>();
function update(patch: Partial<State>) {
  if (patch.settings) { setMethods(patch.settings.methods); setPresets(patch.settings.progressions, patch.settings.offered); setPaths(patch.settings.paths); }
  state = { ...state, ...patch };
  listeners.forEach((l) => l());
}
export const getState = () => state;
export const useStore = () => useSyncExternalStore((l) => { listeners.add(l); return () => listeners.delete(l); }, getState);

const apply = (col: Col, docs: Doc[]): Partial<State> =>
  col === 'settings'
    ? { settings: { ...DEFAULT_SETTINGS, ...(docs.find((d) => d.id === 'main') as Settings | undefined) } }
    : { [col]: col === 'exercises' ? (docs as Exercise[]).map(modern) : docs };
const fail = (e: Error) => { console.error(e); update({ error: `Błąd zapisu lub odczytu danych: ${e.message}` }); };

let unsubscribe: (() => void)[] = [];
backend.onUser((user) => {
  unsubscribe.forEach((u) => u());
  update({ user, ...EMPTY });
  if (!user) return;
  const pending = new Set<Col>(COLLECTIONS.filter((c) => c !== 'photos')); // photos may arrive later
  unsubscribe = COLLECTIONS.map((col) => backend.subscribe(user.uid, col, (docs) => {
    pending.delete(col);
    update({ ...apply(col, docs), ready: !pending.size });
  }, fail));
});

interface Types { exercises: Exercise; blocks: Block; workouts: Workout; settings: Settings; photos: Photo }
/** Updates the screen at once; the backend syncs in the background, also after being offline. */
export function save<C extends Col>(col: C, d: Types[C]) {
  if (!state.user) return;
  const rest = col === 'settings' ? [] : (state[col] as Doc[]).filter((x) => x.id !== d.id);
  update(apply(col, [...rest, d]));
  backend.set(state.user.uid, col, d).catch(fail);
}
export function remove(col: Exclude<Col, 'settings'>, id: string) {
  if (!state.user) return;
  update({ [col]: (state[col] as Doc[]).filter((x) => x.id !== id) });
  backend.remove(state.user.uid, col, id).catch(fail);
}
export const dismissError = () => update({ error: '' });
