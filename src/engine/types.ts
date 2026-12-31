import type { Exercise, Hand, PerHand, PlanItem, Progression, WorkoutItem } from '../types.ts';
import type { PathState } from './path.ts';

/** One earlier training of the same exercise with the same sets. */
export interface Session { date: string; /** Done in the plan that asks. */ here: boolean; item: WorkoutItem }
/** Everything the engine knows. It reads nothing else: no database, no clock, no other exercises. */
export interface Input { today: string; item: PlanItem & Partial<Pick<WorkoutItem, 'baseSets' | 'baseReps' | 'twoHanded'>>; ex?: Exercise; /** Newest first, only finished ones that count here (same place, when the place matters). */ past: Session[] }

/** What the last training means for one hand. Exactly one holds; the table in docs/silnik.md lists them in the order they are checked. */
export type State =
  /** 2 weeks off: the same again. */ | 'pause'
  /** 3 weeks off or more: lighter. */ | 'back'
  /** It hurt: nothing is added. */ | 'pain'
  /** The path goes over to fewer repetitions with more weight, or back. */ | 'switch'
  /** A step of the path has just ended and the sets were not complete: a little off. */ | 'step'
  /** Clearly too light: a bigger jump. */ | 'light'
  /** Clearly too heavy: weight off. */ | 'heavy'
  /** The goal was reached: more weight. */ | 'up'
  /** On the way to it: more repetitions, seconds or sets. */ | 'climb'
  /** Not yet: the same again. */ | 'repeat';

/** What to do next with one hand. */
export interface Suggestion {
  hand: Hand; state: State; unit: 'kg' | 'powt.' | 's'; from: number; to: number;
  /** Successful sessions in a row, and how many are needed. */ ok: number; need: number;
  /** Why, in words. */ why?: string;
  /** `from` and `to` are all repetitions of the session together, for MAX sets. */ total?: boolean;
  /** How many sets to do, when their number grows. */ sets?: number;
  /** Repetitions or seconds kept while the sets grow. */ reps?: number;
  /** Seconds of each hold with the old and the new weight. */ secs?: { from: number; to: number };
}
export interface Decision {
  /** The rule that leads the exercise now, already on the right step of its path. */ rule: Progression;
  /** Where it is on the path; null without one. */ path: PathState | null;
  /** The item and exercise as the rule sees them, for its name and label. */ item: PlanItem; ex?: Exercise;
  /** The weight each hand was judged by. */ weights: PerHand;
  /** One answer per hand; empty when there is nothing to say yet. */ hands: Suggestion[];
}
