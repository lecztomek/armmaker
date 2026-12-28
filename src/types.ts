/** reps: weight × reps; max: weight × as many reps as possible; iso: weight held for secs;
 *  over: overcoming isometric (Ch10), no weight; free: just tick the set off; test: 1RM attempts. */
export type ProtocolType = 'reps' | 'max' | 'iso' | 'over' | 'free' | 'test';
export interface Protocol { type: ProtocolType; sets: number; reps?: number | null; repsMax?: number | null; secs?: number | null }

export interface Exercise {
  id: string; name: string; direction: string; description: string;
  /** Weight is only comparable within one location (different pulley). */
  perLocation: boolean;
  twoHanded: boolean; step: number; archived?: boolean;
  /** Muscles from MUSCLES; both missing: defaults by direction. */
  main?: string[]; secondary?: string[];
  /** Long-term max per hand (kg). */
  goals?: PerHand;
}

/** Add `step` kg after `sessions` successful sessions in a row; `goal` is the reps needed in every MAX set. */
export interface Progression { on: boolean; step: number; sessions: number; goal?: number | null }

/** What the exercise is in the block for. */
export type Role = 'progress' | 'maintain' | 'rehab';

export interface PlanItem {
  id: string; exerciseId: string; protocol: Protocol; restSec: number;
  optional: boolean; intensity: string; note: string;
  /** One of the lifts the session is built around. */
  key?: boolean;
  /** Missing: from the block's priorities, see roleOf. */
  role?: Role;
  /** Missing: the exercise's own step after one successful session. */
  progression?: Progression;
  /** Missing: DEFAULT_WARMUP; empty: none. */
  warmup?: WarmupStep[];
}
/** Share of the working weight; reps are seconds for isometrics. */
export interface WarmupStep { pct: number; reps: number }
export interface Day { id: string; rest: boolean; name: string; items: PlanItem[] }
export interface Block {
  id: string; name: string; priorities: string;
  /** Number of training sessions (rest days not counted). */
  length: number;
  days: Day[];
  /** Index of the next day in the cycle. */
  pos: number;
  status: 'planned' | 'active' | 'done'; order: number;
  startedAt?: string | null; finishedAt?: string | null;
}

export type Hand = 'P' | 'L' | 'B';
export type PerHand = Partial<Record<Hand, number | null>>;
/** r is reps or seconds; in tests 1 = lifted, 0 = failed. w is stamped when the set is ticked off. */
export interface SetLog { done: boolean; r: PerHand; w: PerHand; /** When it was ticked off (ms), for actual rest times. */ at?: number | null }
/** A copy of the plan item, so later plan edits never change history. */
export interface WorkoutItem extends PlanItem {
  name: string; twoHanded: boolean; skipped: boolean; w: PerHand; sets: SetLog[]; log: string;
  /** Indexes of warm-up steps already done. */
  warmed?: number[];
}
/** Only `training` comes from the cycle and moves it. The others still belong to the running block. */
export interface Workout {
  id: string; kind: 'training' | 'free' | 'sparring' | 'test'; blockId: string | null; blockName: string;
  dayIndex: number | null; title: string; date: string; location: string;
  startedAt: number; finishedAt?: number | null; status: 'active' | 'done'; items: WorkoutItem[];
  /** What the plan said when the workout started; `items` is what was really done. */
  plan?: PlanItem[];
  /** Sparring only: days of rest planned after it, and notes. */
  recoveryDays?: number; log?: string;
}
export interface Settings { id: 'main'; locations: string[]; lastLocation: string }
/** `data` is a shrunken JPEG as a data URL. */
export interface Photo { id: string; exerciseId: string; data: string }
