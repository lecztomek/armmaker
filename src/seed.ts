import type { Block, Exercise, PlanItem, Protocol } from './types.ts';
import { uid } from './logic.ts';

export const DIRECTIONS = ['Pronacja', 'Cup', 'Backpressure', 'Side pressure', 'Riser', 'Palce / ścisk', 'Plecy / drag', 'Inne'];

// name, direction, perLocation, twoHanded, description
const EX: Record<string, [string, string, boolean, boolean, string]> = {
  pron: ['Pronacja – rączka wspinacza, temblak', 'Pronacja', true, false, ''],
  engin: ['Engin pronacja', 'Pronacja', true, false, ''],
  hammer: ['Hammer na kracie siedząc', 'Riser', true, true, 'Lekka supinacja, oburącz'],
  facepull: ['Facepull band', 'Plecy / drag', false, true, ''],
  wrist: ['Wrist curl', 'Cup', false, false, ''],
  todd: ['Todd side pressure', 'Side pressure', true, false, ''],
  wojnar: ['Wojnar fingers', 'Palce / ścisk', false, false, ''],
  devon: ['Devon backpressure siedząc', 'Backpressure', true, false, ''],
  drag: ['Horizontal drag Rino', 'Plecy / drag', true, false, ''],
  internal: ['Internal rotation', 'Side pressure', true, false, ''],
};

export function newBlock(order: number): Block {
  return { id: uid(), name: 'Nowy plan', priorities: '', length: 24, days: [], pos: 0, status: 'planned', order };
}

/** The 6-day cycle from docs/spec.md, without weights. */
export function starterPlan(order: number): { exercises: Exercise[]; block: Block } {
  const exercises = Object.entries(EX).map(([id, [name, direction, perLocation, twoHanded, description]]): Exercise =>
    ({ id, name, direction, perLocation, twoHanded, description, step: 0.5 }));
  const reps = (sets: number, r: number, repsMax?: number): Protocol => ({ type: 'reps', sets, reps: r, repsMax: repsMax ?? null });
  const iso: Protocol = { type: 'iso', sets: 4, secs: 10 };
  const max: Protocol = { type: 'max', sets: 3 };
  const ch = (sets: number): Protocol => ({ type: 'over', sets, secs: 10 });
  const it = (exerciseId: string, protocol: Protocol, intensity = ''): PlanItem =>
    ({ id: uid(), exerciseId, protocol, intensity, restSec: protocol.type === 'reps' ? 180 : 120, optional: false, note: '' });
  const day = (name: string, ...items: PlanItem[]) => ({ id: uid(), name, rest: !items.length, items });
  return {
    exercises,
    block: {
      ...newBlock(order), name: 'Pronacja + backpressure + cup', priorities: 'Pronacja, backpressure, cup', length: 36,
      days: [
        day('Pronacja', it('pron', iso), it('engin', max), it('hammer', reps(3, 5)), it('facepull', { type: 'free', sets: 4 })),
        day('Cup + side', it('wrist', reps(3, 5), 'HARD'), it('todd', reps(3, 5)), it('wojnar', ch(1))),
        day(''),
        day('Backpressure + pronacja', it('devon', reps(3, 5), 'HARD'), it('pron', iso), it('engin', max, 'MEDIUM'), it('drag', ch(2))),
        day('Cup lżej', it('wrist', reps(2, 8), 'MEDIUM'), it('internal', reps(3, 10, 13)), it('wojnar', ch(1))),
        day(''),
      ],
    },
  };
}
