import type { Block, Exercise, Hand, Workout, WorkoutItem } from './types.ts';
import { analyse, contribution, MUSCLES, musclesOf, styleOf, total, volume, weights, type Muscle, type Split } from './analysis.ts';
import { TEST_ERROR, type Phase, type Series } from './forecast.ts';
import { asPlanned, addDays, blockWorkouts, daysBetween, handsOf, hasWeight, isTimed, newestFirst, protocolLabel, variantKey } from './logic.ts';
import { mark } from './status.ts';

const none = (): Split => ({ strength: 0, mass: 0, endurance: 0 });
const doneSets = (i: WorkoutItem) => (i.skipped ? 0 : i.sets.filter((s) => s.done).length);
/** Working sets really done: no tests and no rehab. */
const working = (w: Workout) => (w.kind === 'test' || w.kind === 'sparring' ? [] : w.items.filter((i) => i.protocol.type !== 'test' && i.role !== 'rehab' && doneSets(i)));
export const monday = (d: string) => addDays(d, -((new Date(`${d}T12:00:00Z`).getUTCDay() + 6) % 7));
const inPhase = (plan: Phase[], d: string) => plan.find((p) => d >= p.from && d <= p.to);

export interface Week { from: string; split: Split; trainings: number; sparrings: number; planId: string | null; planName: string; /** Sets a week by the plan's definition. */ target: number | null }
/** Sets done week by week, against what the plan running then asks for. */
export function weekly(ws: Workout[], blocks: Block[], exercises: Exercise[], plan: Phase[], now: string, limit = 16): Week[] {
  const done = ws.filter((w) => w.status === 'done' && w.date <= now && working(w).length);
  if (!done.length) return [];
  const first = [monday(done.map((w) => w.date).sort()[0]), addDays(monday(now), -7 * (limit - 1))].sort()[1];
  const out: Week[] = [];
  for (let from = first; from <= now; from = addDays(from, 7)) {
    const list = done.filter((w) => w.date >= from && w.date < addDays(from, 7)), split = none();
    for (const i of list.flatMap(working)) split[styleOf(i)] += doneSets(i);
    const phase = inPhase(plan, addDays(from, 3)) ?? inPhase(plan, from) ?? inPhase(plan, addDays(from, 6)), b = blocks.find((x) => x.id === phase?.id);
    const target = b ? (b.days.reduce((n, d) => n + (d.rest ? 0 : volume(d.items, exercises).sets), 0) * 7) / Math.max(1, b.days.length) : null;
    out.push({ from, split, trainings: list.length, sparrings: ws.filter((w) => w.kind === 'sparring' && w.status === 'done' && w.date >= from && w.date <= now && w.date < addDays(from, 7)).length, planId: b?.id ?? null, planName: b?.name ?? '', target });
  }
  return out;
}

export interface Lift { /** Maxes that the plans with this lift are measured by. */ tests: string[]; main: string[]; secondary: string[]; key: string; name: string; direction: string; hands: Hand[]; points: { date: string; score: number; perHand: Partial<Record<Hand, number>>; /** Sets too long to say anything about a max. */ long?: boolean }[] }
/** Repetitions above which a set tells about endurance, not about a max. */
const LONG = 15;
/** Strength of working sets over time: weight and repetitions as one number, so only its change means something. */
export function lifts(ws: Workout[], exercises: Exercise[], blocks: Block[] = []): Lift[] {
  const map = new Map<string, Lift>(), testsOf = new Map(blocks.map((b) => [b.id, b.tests ?? []]));
  for (const w of ws.filter((x) => x.status === 'done').sort(newestFirst).reverse()) for (const i of working(w)) {
    const ex = exercises.find((e) => e.id === i.exerciseId), bare = !hasWeight(i.protocol, ex);
    const perHand = Object.fromEntries(handsOf(i.twoHanded).flatMap((h) => { const m = mark(i, h, bare); return m?.score ? [[h, m.score]] : []; })) as Partial<Record<Hand, number>>;
    const v = Object.values(perHand);
    if (!v.length) continue;
    const key = `${variantKey(i)}|${ex?.perLocation ? w.location : ''}`;
    const l = map.get(key) ?? { key, name: `${ex?.name ?? i.name} · ${[protocolLabel(asPlanned(i)), ex?.perLocation && w.location].filter(Boolean).join(' · ')}`, direction: ex?.direction ?? '', main: ex ? musclesOf(ex).main : [], secondary: ex ? musclesOf(ex).secondary : [], hands: handsOf(i.twoHanded), points: [], tests: [] };
    l.tests = [...new Set([...l.tests, ...(testsOf.get(w.blockId ?? '') ?? [])])];
    l.points.push({ date: w.date, score: v.reduce((a, b) => a + b, 0) / v.length, perHand, ...(!bare && !isTimed(i.protocol) && i.sets.some((x) => x.done && handsOf(i.twoHanded).some((h) => (x.r[h] ?? 0) > LONG)) && { long: true }) });
    map.set(key, l);
  }
  return [...map.values()];
}

/** `from`: what the number comes from, the most telling lift first; `part` is how much of its gain counts, `own`: the same exercise. */
export interface Estimate { date: string; y: number; same: boolean; sessions: number; from: { name: string; gain: number; part: number; own: boolean }[]; track?: { date: string; y: number }[] }
/**
 * Only a part of strength carries over to another lift, even one that uses the same muscles. A max that the plan is measured by is
 * the exception (the user's decision): the plan is there to build it, so it is taken to grow like the plan's exercises, and a test corrects that.
 */
const TRANSFER = 0.5;
/** How much of the muscles behind a max the other lift trains, 0–1; a helping muscle counts by half. */
const shared = (main: string[], l: { main: string[]; secondary: string[] }) => (main.length ? main.reduce((n, m) => n + (l.main.includes(m) ? 1 : l.secondary.includes(m) ? 0.5 : 0), 0) / main.length : 0);
/**
 * What the last max is probably worth now, judged by working sets since then. The same exercise counts in full;
 * without it other exercises for the same muscles count: in full when their plan is measured by this max, else by half, and by how many of the muscles they share.
 */
export function estimateMax(s: Series, hand: Hand, all: Lift[], now: string, /** Days that make up the starting level. */ startDays = 14, /** Sessions after them. */ least = 2): Estimate | null {
  const last = s.points.filter((p) => p.kg[hand] != null && p.date <= now).at(-1);
  if (!last || s.kind !== 'max') return null;
  const judge = (list: { l: Lift; part: number; weight: number }[], same: boolean): Estimate | null => {
    let sum = 0, n = 0, sessions = 0, date = '';
    const from: Estimate['from'] = [];
    for (const { l, part, weight: fit } of list) {
      const pts = l.points.flatMap((p) => { const v = p.perHand[hand] ?? p.perHand.B; return v && !p.long && p.date >= addDays(last.date, -28) && p.date <= now ? [{ date: p.date, v }] : []; });
      if (!pts.length) continue;
      // An exercise added after the test tells only about its own time.
      const until = addDays([pts[0].date, last.date].sort()[1], startDays), base = pts.filter((p) => p.date <= until), later = pts.filter((p) => p.date > until && daysBetween(p.date, now) <= 42).slice(-3);
      if (!base.length || later.length < least) continue;
      const gain = Math.max(...later.map((p) => p.v)) / Math.max(...base.map((p) => p.v)) - 1, weight = later.length * fit;
      sum += gain * part * weight;
      n += weight; sessions += later.length;
      from.push({ name: l.name, gain, part, own: same });
      date = [date, later.at(-1)!.date].sort()[1];
    }
    return n ? { date, y: last.kg[hand]! * (1 + Math.min(0.12, Math.max(-0.1, sum / n))), same, sessions, from: from.sort((a, b) => b.part - a.part || Math.abs(b.gain) - Math.abs(a.gain)) } : null;
  };
  const key = s.key.split('|'), place = key.at(-1), id = (l: Lift) => l.key.split('|')[0];
  return judge(all.filter((l) => id(l) === s.exerciseId && l.key.split('|').at(-1) === place).map((l) => ({ l, part: 1, weight: 1 })), true)
    // Other places: kilograms differ there, but each line is compared only with itself, so its growth counts.
    ?? judge(all.filter((l) => id(l) === s.exerciseId).map((l) => ({ l, part: 1, weight: 1 })), true)
    ?? judge(all.filter((l) => id(l) !== s.exerciseId).flatMap((l) => { const k = shared(s.main ?? [], l); return k >= 0.5 ? [{ l, part: l.tests.includes(s.exerciseId) ? 1 : TRANSFER * k, weight: k }] : []; }), false);
}
/** Soon after a test the start is shorter: the second training of a kind is enough for a first look. Too rough for forecasts. */
export const firstLook = (s: Series, hand: Hand, all: Lift[], now: string): Estimate | null => [14, 7, 4, 0].reduce<Estimate | null>((x, days) => x ?? estimateMax(s, hand, all, now, days, days ? 2 : 1), null);
/** The estimate with its way since the last test, week by week, for charts. */
export function estimateTrack(s: Series, hand: Hand, all: Lift[], now: string): Estimate | null {
  const e = estimateMax(s, hand, all, now), last = s.points.filter((p) => p.kg[hand] != null).at(-1);
  if (!e || !last) return e;
  const track: NonNullable<Estimate['track']> = [];
  for (let d = addDays(last.date, 21); d < e.date; d = addDays(d, 7)) { const x = estimateMax(s, hand, all, d); if (x) track.push({ date: d, y: x.y }); }
  return { ...e, track };
}

export interface Gap { key: string; name: string; done: number; planned: number }
export interface Reality {
  from: string; to: string; trainings: { done: number; planned: number };
  /** In trainings that took place: the day's definition against what was done. */
  sets: { done: number; planned: number }; split: { done: Split; planned: Split }; exercises: Gap[];
  /** Effective sets a week per muscle, the definition against everything done in that time. */
  muscles: { name: Muscle; done: number; planned: number; priority: boolean }[];
}
/** The plan as defined against its trainings. */
export function reality(b: Block, ws: Workout[], exercises: Exercise[], phase: Phase | undefined, now: string): Reality | null {
  const done = blockWorkouts(ws, b);
  if (!done.length || !phase) return null;
  const to = [phase.to, now].sort()[0], span = Math.max(1, daysBetween(phase.from, to) + 1), train = b.days.filter((d) => !d.rest).length;
  const all = [...done, ...blockWorkouts(ws, b, 'free')];
  const rows = new Map<string, Gap>(), split = { done: none(), planned: none() };
  const row = (id: string, name: string) => { const r = rows.get(id) ?? { key: id, name, done: 0, planned: 0 }; rows.set(id, r); return r; };
  const nameOf = (id: string, old = '') => exercises.find((e) => e.id === id)?.name ?? old;
  for (const w of done) for (const p of w.dayIndex != null ? b.days[w.dayIndex]?.items ?? [] : []) if (!p.optional && p.role !== 'rehab') {
    row(p.exerciseId, nameOf(p.exerciseId)).planned += p.protocol.sets;
    split.planned[styleOf(p)] += p.protocol.sets;
  }
  for (const i of all.flatMap(working)) {
    row(i.exerciseId, nameOf(i.exerciseId, i.name)).done += doneSets(i);
    split.done[styleOf(i)] += doneSets(i);
  }
  const per = {} as Record<Muscle, number>;
  for (const w of all) {
    const items = working(w), k = weights(items.map((i) => ({ ...i, optional: false })));
    items.forEach((i, n) => { for (const [m, v] of Object.entries(contribution({ ...i, protocol: { ...i.protocol, sets: doneSets(i) } }, exercises.find((e) => e.id === i.exerciseId), k[n]))) per[m as Muscle] = (per[m as Muscle] ?? 0) + v; });
  }
  const def = analyse(b, exercises).weeks, round = (n: number) => Math.round(n * 10) / 10;
  const list = [...rows.values()];
  return {
    from: phase.from, to,
    trainings: { done: done.length, planned: Math.max(1, Math.round((span * train) / Math.max(1, b.days.length))) },
    // Extra sets of one exercise do not make up for the missing ones of another.
    sets: { done: list.reduce((n, r) => n + Math.min(r.done, r.planned), 0), planned: total(split.planned) }, split,
    exercises: list.filter((r) => r.done || r.planned).sort((x, y) => Number(!x.planned) - Number(!y.planned) || x.done / x.planned - y.done / y.planned),
    muscles: MUSCLES.map((name) => ({ name, done: round(((per[name] ?? 0) * 7) / Math.max(7, span)), planned: def[name].sets, priority: def[name].priority })).filter((x) => x.done || x.planned),
  };
}

export type Grade = 'good' | 'mixed' | 'stuck' | 'down' | 'wait';
/** How one of the lifts that the plan is measured by has moved since the plan started. */
export interface Measure { exerciseId: string; name: string; hands: { hand: Hand; was: number; is: number }[]; /** Percent; null: nothing to compare yet. */ pct: number | null; /** By a test done during the plan, not only by an estimate. */ tested: boolean }
export function measures(b: Block, exercises: Exercise[], from: string, to: string, series: Series[], all: Lift[], now: string): Measure[] {
  return (b.tests ?? []).flatMap((id): Measure[] => {
    const ex = exercises.find((e) => e.id === id && !e.archived);
    if (!ex) return [];
    const none: Measure = { exerciseId: id, name: ex.name, hands: [], pct: null, tested: false }, mean = (v: number[]) => (v.length ? v.reduce((a, x) => a + x, 0) / v.length : null);
    const late = [addDays(to, 14), now].sort()[0], s = series.filter((x) => x.kind === 'max' && x.exerciseId === id && x.points.some((p) => p.date <= late)).sort((a, z) => z.points.at(-1)!.date.localeCompare(a.points.at(-1)!.date))[0];
    if (!s) {
      // Never tested: at least its own working sets, as a percent only.
      const own = all.filter((l) => l.key.split('|')[0] === id).map((l) => l.points.filter((p) => p.date >= from && p.date <= to)).filter((p) => p.length >= 2);
      return [{ ...none, pct: mean(own.map((p) => { const k = Math.min(2, Math.floor(p.length / 2)); return (Math.max(...p.slice(-k).map((x) => x.score)) / Math.max(...p.slice(0, k).map((x) => x.score)) - 1) * 100; })) }];
    }
    let guessed = false;
    const level = (hand: Hand, day: string): number | null => {
      const cut = { ...s, points: s.points.filter((p) => p.date <= day) }, last = cut.points.filter((p) => p.kg[hand]).at(-1);
      if (!last) return null;
      const seen = all.map((l) => ({ ...l, points: l.points.filter((p) => p.date <= day) })), e = firstLook(cut, hand, seen, day);
      if (e) guessed = true;
      return e?.y ?? last.kg[hand]!;
    };
    const tests = s.points.map((p) => p.date), first = tests.find((d) => d >= from && d <= addDays(from, 14)) ?? (tests[0] <= from ? from : tests[0]), after = tests.filter((d) => d > first && d <= late), end = [to, after.at(-1) ?? to].sort()[1];
    const hands = s.hands.flatMap((hand) => { const was = level(hand, first), is = level(hand, end); return was && is ? [{ hand, was, is }] : []; });
    return [{ ...none, hands, pct: end > first && (after.length || guessed) ? mean(hands.map((h) => (h.is / h.was - 1) * 100)) : null, tested: after.length > 0 }];
  });
}
export interface PlanResult { /** The lifts the plan is measured by; when they are set, they alone decide about `gain`. */ measures: Measure[];  block: Block; phase: Phase; weeks: number; split: Split; real: Reality; grade: Grade; text: string; /** Too short to be sure, only a first look. */ early: boolean; /** 0 none, 1 low, 2 medium, 3 high; grows with trainings and time. */ sure: 0 | 1 | 2 | 3; /** The part of the plan that was done, 0–1. */ kept: number; /** Latest results of what the plan develops against the best earlier in it; above 0 it still grows. */ fresh: number | null;
  /** Average change of strength in the directions the plan develops, over the plan. */ gain: number | null; gains: { direction: string; pct: number; focus: boolean }[] }
/** Days before a rating counts as more than a first look. */
const EARLY = 21;
/** Did the plan work: growth of what it was meant to develop, read together with how much of it was done. */
export function planResults(ws: Workout[], blocks: Block[], exercises: Exercise[], plan: Phase[], all: Lift[], series: Series[], now: string): PlanResult[] {
  return plan.flatMap((phase): PlanResult[] => {
    const block = blocks.find((b) => b.id === phase.id)!, real = reality(block, ws, exercises, phase, now);
    if (!real) return [];
    const weeks = Math.max(1, (daysBetween(phase.from, real.to) + 1) / 7), by = new Map<string, number[]>();
    const add = (dir: string, was: number, is: number) => { if (dir) by.set(dir, [...(by.get(dir) ?? []), (is / was - 1) * 100]); };
    for (const l of all) {
      const pts = l.points.filter((p) => p.date >= phase.from && p.date <= real.to), k = Math.min(2, Math.floor(pts.length / 2));
      if (pts.length >= 2) add(l.direction, Math.max(...pts.slice(0, k).map((p) => p.score)), Math.max(...pts.slice(-k).map((p) => p.score)));
    }
    // A max tested shortly before the plan and one after it say more than working sets, so they count as well.
    for (const s of series) if (s.kind === 'max') for (const h of s.hands) {
      const pts = s.points.filter((p) => p.kg[h] && p.date >= addDays(phase.from, -45) && p.date <= addDays(real.to, 14)), was = pts.filter((p) => p.date <= addDays(phase.from, 14)).at(-1), is = pts.at(-1);
      if (was && is && is.date > addDays(phase.from, 14)) add(s.direction, was.kg[h]!, is.kg[h]!);
    }
    const gains = [...by].map(([direction, v]) => ({ direction, pct: v.reduce((a, b) => a + b, 0) / v.length, focus: ['progress', 'size'].includes(phase.focus(direction)) })).sort((a, b) => Number(b.focus) - Number(a.focus) || b.pct - a.pct);
    const main = gains.filter((g) => g.focus), own = measures(block, exercises, phase.from, real.to, series, all, now), known = own.flatMap((m) => m.pct ?? []), gain = own.length ? (known.length ? known.reduce((n, x) => n + x, 0) / known.length : null) : main.length ? main.reduce((n, g) => n + g.pct, 0) / main.length : null;
    const kept = Math.min(1, real.trainings.done / real.trainings.planned) * (real.sets.planned ? real.sets.done / real.sets.planned : 1);
    const days = daysBetween(phase.from, real.to) + 1, sessions = Math.max(0, ...all.map((l) => l.points.filter((p) => p.date >= phase.from && p.date <= real.to).length)), early = days < EARLY || sessions < 4;
    const [grade, text]: [Grade, string] = gain == null ? ['wait', own.length ? 'Pierwsza ocena pojawi się po drugim takim samym treningu na mięśnie z ćwiczeń testujących.' : 'Pierwsza ocena pojawi się po drugim takim samym treningu.']
      // The first weeks swing by a few percent whatever the plan is worth, so nothing is called a failure yet.
      : early ? gain >= 1 ? ['good', 'Idzie w dobrą stronę.'] : gain <= -3 ? ['mixed', 'Niżej niż na starcie. To może być zmęczenie, sprawdź po następnych treningach.'] : ['wait', 'Na razie bez zmian, po tak krótkim czasie to normalne.']
      : gain <= -2 ? ['down', kept < 0.7 ? 'Siła spada, ale zrobiona jest tylko część planu. Najpierw regularność.' : 'Siła spada mimo trzymania się planu. Zmniejsz objętość albo weź lżejszy tydzień.']
        // About 5% in 8 weeks is a decent pace; half of it is still something.
        : (gain / Math.min(weeks, 12)) * 8 >= 2.5 ? ['good', kept < 0.7 ? 'Działa, choć zrobiona jest tylko część planu.' : 'Plan działa: rośnie to, co miało rosnąć.']
          : gain >= 1 ? ['mixed', kept < 0.7 ? 'Rośnie powoli. Więcej wykonanych treningów powinno pomóc.' : 'Rośnie powoli mimo trzymania się planu.']
            : ['stuck', kept < 0.7 ? 'Stoi, ale zrobiona jest tylko część planu. Trudno winić sam plan.' : 'Stoi mimo trzymania się planu. W następnym zmień zakres powtórzeń albo dobór ćwiczeń.'];
    const recent = all.flatMap((l) => {
      if (!(block.tests?.includes(l.key.split('|')[0]) || ['progress', 'size'].includes(phase.focus(l.direction)))) return [];
      const v = l.points.filter((p) => p.date >= phase.from && p.date <= real.to).map((p) => p.score), k = Math.min(3, Math.floor(v.length / 2));
      return v.length >= 4 ? [Math.max(...v.slice(-k)) / Math.max(...v.slice(0, -k)) - 1] : [];
    }), fresh = recent.length ? recent.reduce((a, b) => a + b, 0) / recent.length : null;
    return [{ kept, fresh, early: early && gain != null, sure: gain == null ? 0 : !early ? 3 : sessions >= 4 ? 2 : 1, measures: own, block, phase, weeks, split: real.split.done, real, grade, text, gain, gains }];
  }).sort((a, b) => b.phase.from.localeCompare(a.phase.from));
}

/** Notes on where the training drifts away from the definition. */
export function drift(r: Reality): string[] {
  const out: string[] = [], pct = (a: number, b: number) => a / Math.max(1, b);
  if (pct(r.trainings.done, r.trainings.planned) < 0.8) out.push(`Treningów jest mniej niż w planie: ${r.trainings.done} z ${r.trainings.planned} do dziś.`);
  const weak = r.exercises.filter((e) => e.planned >= 3 && e.done / e.planned < 0.7);
  if (weak.length) out.push(`Najczęściej niedokończone: ${weak.slice(0, 3).map((e) => e.name).join(', ')}.`);
  const a = total(r.split.done), b = total(r.split.planned);
  if (a && b) for (const [k, name] of [['strength', 'siłę'], ['mass', 'masę']] as const) {
    const d = r.split.done[k] / a - r.split.planned[k] / b;
    if (Math.abs(d) >= 0.1) out.push(`Serie na ${name} to ${Math.round((r.split.done[k] / a) * 100)}% pracy, a w planie ${Math.round((r.split.planned[k] / b) * 100)}%.`);
  }
  const low = r.muscles.filter((m) => m.priority && m.planned && m.done < m.planned * 0.7);
  if (low.length) out.push(`Priorytetowe mięśnie dostają za mało: ${low.map((m) => m.name.toLowerCase()).join(', ')}.`);
  return out.length ? out : ['Trening zgadza się z planem.'];
}

/** The latest test against what the trainings before it promised. */
export function confirmed(s: Series, hand: Hand, all: Lift[]): { date: string; expected: number; got: number; verdict: 'as' | 'more' | 'less' } | null {
  const pts = s.points.filter((p) => p.kg[hand] != null), test = pts.at(-1), e = pts.length > 1 ? estimateMax({ ...s, points: pts.slice(0, -1) }, hand, all, addDays(test!.date, -1)) : null;
  if (!e || !test) return null;
  const got = test.kg[hand]!, off = got / e.y - 1;
  return { date: test.date, expected: e.y, got, verdict: Math.abs(off) <= TEST_ERROR ? 'as' : off > 0 ? 'more' : 'less' };
}

/** An exercise of the plan that trains the muscles behind a max. */
export interface Builder { id: string; name: string; same: boolean; /** How much of its gain the max gets, 0–1. */ part: number; /** How many of the muscles they share, 0–1. */ fit: number; /** Sets a week. */ sets: number; /** Its share in building the max, 0–1. */ share: number; /** Growth of its working sets per 4 weeks; null: too few sessions. */ growth: number | null }
/** Change per 4 weeks over the last 8, by a straight line through all sessions. */
function growthOf(list: Lift[], now: string): { g: number; n: number } | null {
  let sum = 0, n = 0;
  for (const l of list) {
    const pts = l.points.filter((p) => p.date <= now && daysBetween(p.date, now) <= 56), first = pts[0]?.date;
    if (pts.length < 3 || daysBetween(first, pts.at(-1)!.date) < 14) continue;
    const x = pts.map((p) => daysBetween(first, p.date) / 28), mx = x.reduce((a, b) => a + b, 0) / x.length, my = pts.reduce((a, p) => a + p.score, 0) / x.length;
    const sxx = x.reduce((a, v) => a + (v - mx) ** 2, 0), slope = x.reduce((a, v, i) => a + (v - mx) * (pts[i].score - my), 0) / sxx;
    sum += (slope / my) * pts.length; n += pts.length;
  }
  return n ? { g: sum / n, n } : null;
}
export function builders(s: Series, block: Block | undefined, exercises: Exercise[], all: Lift[], now: string): Builder[] {
  const sets = new Map<string, number>(), days = block?.days ?? [];
  for (const d of days) if (!d.rest) for (const i of d.items) if (i.role !== 'rehab' && i.protocol.type !== 'test') sets.set(i.exerciseId, (sets.get(i.exerciseId) ?? 0) + (i.protocol.sets * (i.optional ? 0.5 : 1) * 7) / days.length);
  const rows = [...sets].flatMap(([id, n]) => {
    const e = exercises.find((x) => x.id === id);
    if (!e) return [];
    const same = id === s.exerciseId, m = musclesOf(e), k = shared(s.main ?? [], m);
    if (!same && k < 0.5) return [];
    return [{ id, name: e.name, same, part: same || block?.tests?.includes(s.exerciseId) ? 1 : TRANSFER * k, fit: same ? 1 : k, sets: n, growth: growthOf(all.filter((l) => l.key.split('|')[0] === id), now)?.g ?? null }];
  });
  const weigh = (r: (typeof rows)[number]) => r.sets * (r.same ? 1 : TRANSFER * r.fit), sum = rows.reduce((n, r) => n + weigh(r), 0);
  return rows.map((r) => ({ ...r, share: sum ? weigh(r) / sum : 0 })).sort((a, b) => b.share - a.share);
}
/** What the builders give the max per 4 weeks. The lift itself, when trained, tells more than the others. */
export function builtPace(list: Builder[]): number | null {
  const known = list.filter((r) => r.growth != null), use = known.some((r) => r.same) ? known.filter((r) => r.same) : known, sum = use.reduce((n, r) => n + r.share, 0);
  return sum ? use.reduce((n, r) => n + r.growth! * r.part * r.share, 0) / sum : null;
}
