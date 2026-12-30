/** reps: weight × reps; max: weight × as many reps as possible; iso: weight held for secs;
 *  over: overcoming isometric (Ch10), no weight; free: just tick the set off; test: 1RM attempts. */
export type ProtocolType = 'reps' | 'max' | 'iso' | 'over' | 'free' | 'test';
export interface Protocol { type: ProtocolType; sets: number; reps?: number | null; repsMax?: number | null; secs?: number | null }

export interface Exercise {
  id: string; name: string; direction: string; description: string;
  /** Weight is only comparable within one location (different pulley). */
  perLocation: boolean;
  twoHanded: boolean;
  /** The least weight that can be added on the equipment. */
  step: number; /** Roughly what is lifted in working sets. Only for picking a progression, see path.ts; trainings never use it. */ work?: PerHand; /** Paths picked for this exercise; missing: the usual ones. */ paths?: Partial<Record<PathFor, string>>; archived?: boolean;
  /** Was „Backpressure” before it was divided; the user has not said yet which half it trains. */
  split?: boolean;
  /** Muscles from MUSCLES; both missing: defaults by direction. */
  main?: string[]; secondary?: string[];
  /** Is there any weight to write down? Missing: see isWeighted. Progression belongs to the plan, not here. */
  weighted?: boolean;
  /** Is a max tested on it? Missing: see isTestable. */
  testable?: boolean;
  /** Kinds of sets offered in the plan; missing: see typesOf. */
  types?: ProtocolType[];
  /** Long-term max per hand (kg). */
  goals?: PerHand;
  /** The deadline, where the goal started from, and goals already achieved. */
  goalInfo?: { by?: string | null; since?: string; start?: PerHand; done?: { date: string; kg: PerHand }[] };
}

/** feel: by the result and the reserve left; weight: more kg; double: reps up to the top of the range, then more kg; sets: one more set each time up to `goal`, then more kg and the sets of the plan again; hold: `by` seconds longer each time up to `goal`, then more kg and the seconds of the plan again; reps / time: more reps or seconds. */
export type ProgressionKind = 'feel' | 'weight' | 'double' | 'sets' | 'hold' | 'heavy' | 'reps' | 'time';
/** How the exercise went: reps left in reserve (3+, 1–2, none) or pain / lost position. */
export type Effort = 'easy' | 'ok' | 'hard' | 'pain';
/**
 * Add `step` (kg, reps or seconds) after `sessions` successful sessions in a row. `goal`: the reps
 * needed in every MAX set when adding weight, otherwise the ceiling for reps or seconds.
 */
export interface Progression { on: boolean; /** Written for a day by an older version; means the same as no progression. */ auto?: { repsMax: number | null }; /** Worked out, never saved: the path it comes from and the step on it. */ path?: { name: string; at: number; of: number; after: number; limit: boolean; /** Where each step goes back to once the weight has grown on it. */ back?: Record<number, number>; /** The step with fewer repetitions: its place and how many of them. */ heavy?: { at: number; reps: number } }; /** Worked out, never saved: repetitions to climb to. */ top?: number; kind?: ProgressionKind; step: number; /** Weight added in % of the current one, rounded to the exercise's step; replaces `step`. */ pct?: number | null; /** kg the equipment allows to add, e.g. a stack every 5 kg; missing: 0.5. */ round?: number | null; sessions: number; goal?: number | null; /** Seconds added before the weight grows. */ by?: number | null; /** Nothing is added after a session that went through only just. */ spare?: boolean; /** Picked from the list in the settings; its current version counts, the rest is a copy for plans sent to others. */ preset?: string }
/** Progressions one after another: when one stops working, the app goes on to the next. */
export type PathFor = 'strength' | 'size' | 'iso';
export interface Path { id: string; name: string; for: PathFor; /** Ids of the ready progressions. */ steps: string[]; /** Trainings without a gain that end a step. */ after: number; /** Step → an earlier one to go back to once the weight has grown; empty: stay. Missing: see backOf. */ back?: Record<string, string>; /** Sets go to the limit: a session done only just still counts. Missing: only for muscle. */ limit?: boolean }
/** A named rule on the list to pick from. */
export interface Preset { id: string; name: string; rule: Progression }

/** What the exercise is in the block for. progress: strength grows; size: muscle grows (hypertrophy). Both get heavier over time. */
export type Role = 'progress' | 'size' | 'maintain' | 'rehab';

export interface PlanItem {
  id: string; exerciseId: string; protocol: Protocol; restSec: number;
  optional: boolean; note: string;
  /** One of the lifts the session is built around. */
  key?: boolean;
  /** Same value as the exercise next to it: a superset, see superset.ts. */
  group?: string;
  /** Missing: from the block's priorities, see roleOf. */
  role?: Role;
  /** Missing: the exercise's own step after one successful session. */
  progression?: Progression; /** Worked out, never saved: the step on the path. */ at?: number;
  /** Weight for the first time in the plan; later the progression decides. */
  start?: Start | null;
  /** Missing: DEFAULT_WARMUP; empty: none. */
  warmup?: WarmupStep[];
}
/** Kilograms per hand or a share of the exercise's own max. */
export interface Start { pct?: number | null; kg?: PerHand | null }
/** Share of the working weight; reps are seconds for isometrics. */
export interface WarmupStep { pct: number; reps: number }
export interface Day { id: string; rest: boolean; name: string; items: PlanItem[] }
export interface Block {
  id: string; name: string; priorities: string;
  /** What the plan is for; missing: both. Strength and size are judged by different rules, see effect.ts. */
  aim?: 'strength' | 'mass' | 'both';
  /** Planned length; missing: 8. Every answer to a proposal to change it is kept, also „leave it” (from = to). */
  weeks?: number; /** Not `length`: the oldest plans still hold a number there. */ lengths?: { date: string; from: number; to: number; why: string }[];
  /** Exercises whose max shows what the plan gives; they need not be in it. */
  tests?: string[];
  days: Day[];
  /** Index of the next day in the cycle. */
  pos: number;
  status: 'planned' | 'active' | 'done'; order: number;
  startedAt?: string | null; finishedAt?: string | null;
  /** Exercises that stand but were left for two more trainings, see plateau.ts. */
  holds?: { key: string; date: string }[]; /** Advice with what was chosen, see hints.ts. */ answers?: { key: string; title: string; why: string[]; date: string; answer: string }[]; /** The day a proposal of another plan was turned down, see shift.ts. */ stay?: string | null;
  /** Reasons written next to changes of the running plan, by the key from changes.ts. */
  why?: Record<string, string>;
}

export type Hand = 'P' | 'L' | 'B';
export type PerHand = Partial<Record<Hand, number | null>>;
/** r is reps or seconds; in tests 1 = lifted, 0 = failed. w is stamped when the set is ticked off. */
export interface SetLog { /** Hands already timed in this set; it is done when all are. */ timed?: Hand[]; /** Seconds a hand was going for by the timer; with 0 in `r` it did not hold them. */ aim?: PerHand; done: boolean; r: PerHand; w: PerHand; /** When it was ticked off (ms), for actual rest times. */ at?: number | null }
/** A copy of the plan item, so later plan edits never change history. */
export interface WorkoutItem extends PlanItem {
  /** Sets the plan starts from, when their number grows from session to session. */
  baseSets?: number; /** Repetitions of the plan, while a step of the path does fewer of them with more weight. */ baseReps?: Pick<Protocol, 'reps' | 'repsMax'>;
  name: string; twoHanded: boolean; skipped: boolean; w: PerHand; sets: SetLog[]; log: string; /** The worse hand when they were rated apart. */ effort?: Effort; /** Present when each hand has its own rating. */ efforts?: Partial<Record<Hand, Effort>>;
  /** Warm-up sets ticked off, `n` being the step in the plan. For the history only: never counted in progress, volume or suggestions. */
  /** Hands whose working weight was found by tries, the first time. */ found?: Partial<Record<Hand, boolean>>; warm?: { n: number; reps: number; w: PerHand }[];
}
/** Only `training` comes from the cycle and moves it. The others still belong to the running block. */
export interface Workout {
  id: string; kind: 'training' | 'free' | 'sparring' | 'test'; blockId: string | null; blockName: string;
  dayIndex: number | null; title: string; date: string; location: string;
  startedAt: number; finishedAt?: number | null; status: 'active' | 'done'; items: WorkoutItem[];
  /** What the plan said when the workout started; `items` is what was really done. */
  plan?: PlanItem[];
  /** Written down after the fact: no timers, no suggestions. */
  past?: boolean;
  /** Sparring only: days of rest planned after it, and notes. */
  recoveryDays?: number; log?: string;
}
/** A kind of sets, e.g. 5, 8–12, Iso10 or Ch10, with everything a plan takes from it unless the exercise says otherwise. */
export interface Method extends Omit<Protocol, 'sets'> { id: string; restSec: number; /** Weight for the first time, % of the max. */ pct: number | null; /** MAX sets: repetitions in every set after which weight grows. */ goal?: number | null; /** From before the paths; only the goal of MAX sets is still read from it. */ progression?: Progression | null }
/** Numbers by the part from PARTS; `B` where there is only one. */
export interface Measurement { date: string; v: Record<string, PerHand> }
export interface Settings { id: 'main'; /** Missing: DEFAULT_PATHS. */ paths?: Path[]; locations: string[]; lastLocation: string; /** Body weight and girths, see body.ts. */ body?: Measurement[]; /** Wanted maxes as % of the max of `base`; without `pct` only watched. */ ratios?: { base: string; items: { id: string; pct: number | null }[] }; methods?: Method[]; progressions?: Preset[]; /** Ready progressions that were on offer when the list was saved; later ones are added to it. */ offered?: string[] }
/** `data` is a shrunken JPEG as a data URL. */
export interface Photo { id: string; exerciseId: string; data: string }
