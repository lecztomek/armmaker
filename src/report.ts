import type { Block, Exercise, Hand, Measurement, PerHand, Workout, WorkoutItem } from './types.ts';
import type { Series } from './forecast.ts';
import type { GoalView } from './goals.ts';
import type { PlanResult } from './insight.ts';
import { ROLES, roleOf } from './analysis.ts';
import { AIMS } from './effect.ts';
import { addDays, blockWorkouts, effortText, handsOf, newestFirst, nextWorkout, onPath, progressionLabel, protocolLabel } from './logic.ts';
import { planSpan } from './length.ts';
import type { ratioViews } from './ratios.ts';
import { bodyViews } from './body.ts';
import { minutesOf } from './review.ts';
import { repsText, type Hint, type Past } from './hints.ts';
import { sessionsAhead } from './ahead.ts';
import { STATE, type Plateau } from './plateau.ts';

export const REPORT_DAYS = 30, REPORT_TOP = 15;
export interface ReportInput { exercises: Exercise[]; blocks: Block[]; workouts: Workout[]; goals: GoalView[]; series: Series[]; results: PlanResult[]; ratios?: ReturnType<typeof ratioViews>; body?: Measurement[]; /** How the lifts of the plan are doing. */ states?: Plateau[]; /** Advice of today and the earlier one with what was chosen. */ /** Where the next trainings are taken to be. */ place?: string; hints?: { now: Pick<Hint, 'title' | 'why'>[]; past: Past[] }; now: string }

const KEY: Record<Hand, string> = { P: 'prawa', L: 'lewa', B: 'oburacz' };
const KIND: Record<Workout['kind'], string> = { training: 'z planu', free: 'wolny', sparring: 'sparing', test: 'test maksa' };
const perHand = (v: PerHand) => Object.fromEntries((['P', 'L', 'B'] as Hand[]).filter((h) => v[h] != null).map((h) => [KEY[h], v[h]]));
/** Empty fields only take space. */
const slim = <T extends object>(o: T) => Object.fromEntries(Object.entries(o).filter(([, v]) => v != null && v !== '' && v !== false && !(typeof v === 'object' && !Object.keys(v).length)));

/** „20x5, 20x5, 20x4”: a set each. */
function setsOf(i: WorkoutItem, hand: Hand): string {
  const { type } = i.protocol, unit = type === 'iso' || type === 'over' ? 's' : '';
  return i.sets.filter((s) => s.done).flatMap((s) => {
    const w = s.w[hand], r = s.r[hand], kg = w == null ? '' : String(w);
    if (w == null && r == null) return type === 'free' ? ['ok'] : [];
    if (type === 'test') return [`${kg} ${r ? 'zaliczone' : 'spalone'}`];
    return [r == null ? kg : r === 0 ? `${kg}${kg && ' '}nieutrzymane` : `${kg}${kg && 'x'}${r}${unit}`];
  }).join(', ');
}
const itemOf = (i: WorkoutItem) => slim({ cwiczenie: i.name, cel: protocolLabel(i.protocol), ...(i.skipped ? { pominiete: true } : Object.fromEntries(handsOf(i.twoHanded).map((h) => [KEY[h], setsOf(i, h)]))), odczucie: i.skipped ? '' : effortText(i), notatka: i.log });

/** A short summary to read or to hand over: the running plan, the last month, latest goals and maxes. No name, e-mail or ids. */
export function report({ exercises, blocks, workouts, goals, series, results, ratios, body = [], states = [], hints, place = '', now }: ReportInput) {
  const block = blocks.find((b) => b.status === 'active'), from = addDays(now, -REPORT_DAYS), named = (id: string) => exercises.find((e) => e.id === id);
  const span = block && planSpan(workouts, block, now), res = block && results.find((r) => r.block.id === block.id);
  return {
    app: 'armmaker', rodzaj: 'raport', data: now,
    opis: 'Ciężary w kg. Serie jako „ciężar x powtórzenia”, z „s” sekundy. Miejsce ma znaczenie, bo wyciągi się różnią.',
    plan: block ? slim({
      nazwa: block.name, cel: AIMS.find(([a]) => a === (block.aim ?? 'both'))?.[1], priorytety: block.priorities,
      start: span?.from, tydzien: span?.week, tygodni: span?.weeks, treningi: blockWorkouts(workouts, block).length,
      ocena: res && slim({ tekst: res.text, wzrostProc: res.gain == null ? null : Math.round(res.gain * 10) / 10, pewnosc: ['', 'mała', 'średnia', 'duża'][res.sure] }),
      cwiczeniaTestujace: (block.tests ?? []).flatMap((id) => named(id)?.name ?? []),
      stanCwiczen: states.map((p) => { const best = p.sessions[p.best]; return slim({ cwiczenie: p.name, serie: protocolLabel(p.item.protocol), miejsce: p.place, stan: STATE[p.state][1], treningow: p.sessions.length,
        najlepiej: best && slim({ data: best.date, ...Object.fromEntries(p.hands.flatMap((h) => (best.reps[h] ? [[KEY[h], `${best.kg[h] ? `${best.kg[h]} kg, ` : ''}${repsText(best.reps[h]!)}`]] : []))) }), odTegoCzasuTreningow: p.since || null, slabnie: p.falling }); }),
      dni: block.days.map((d, n) => (d.rest ? { dzien: n + 1, wolne: true } : slim({ dzien: n + 1, nazwa: d.name, cwiczenia: d.items.map((i) => {
        const ex = named(i.exerciseId), role = roleOf(i, ex, block);
        return slim({ cwiczenie: ex?.name ?? '?', serie: protocolLabel(i.protocol), przerwaSek: i.restSec, rola: ROLES.find(([r]) => r === role)?.[1], progresja: (() => { const on = onPath(workouts, nextWorkout(block.id, place, now), { ...i, role }, ex), text = progressionLabel(on.item, on.ex); return text && on.walk ? `automatyczna, teraz: ${text}` : text; })(), glowne: i.key, opcjonalne: i.optional, superseria: i.group && d.items.filter((x) => x.group === i.group && x.id !== i.id).map((x) => named(x.exerciseId)?.name ?? '?').join(', '), notatka: i.note });
      }) }))),
    }) : null,
    ...(block && { nastepneTreningi: { miejsce: place, opis: 'Każda sesja planu, gdy przyjdzie jej kolej, od najbliższej. Ciężary po dotychczasowych wynikach.', lista: sessionsAhead(workouts, block, exercises, place, now).map((d) => slim({
      dzien: d.day + 1, nazwa: d.name, cwiczenia: d.items.map((x) => slim({ cwiczenie: x.exercise?.name ?? '?', serie: protocolLabel(x.item.protocol), kg: x.kg && perHand(x.kg), zmiana: x.change.join(', '), opcjonalne: x.item.optional })),
    })) } }),
    treningi: { od: from, do: now, lista: workouts.filter((w) => w.status === 'done' && w.date >= from && w.date <= now).sort(newestFirst).map((w) => slim({
      data: w.date, rodzaj: KIND[w.kind], dzien: w.title, miejsce: w.location, minuty: minutesOf(w), cwiczenia: w.items.map(itemOf), notatka: w.log,
    })) },
    ...(hints && (hints.now.length || hints.past.length) && { podpowiedzi: slim({ teraz: hints.now.map((h) => ({ co: h.title, dlaczego: h.why })), wczesniej: hints.past.slice(0, REPORT_TOP).map((h) => ({ data: h.date, co: h.title, dlaczego: h.why, wybrano: h.answer })) }) }),
    cele: goals.map((g) => ({ g, at: [g.exercise.goalInfo?.since ?? '', ...g.hands.map((h) => h.reached ?? '')].sort().at(-1)! })).sort((a, b) => b.at.localeCompare(a.at)).slice(0, REPORT_TOP).map(({ g }) => {
      const of = (k: 'goal' | 'start' | 'last' | 'today') => perHand(Object.fromEntries(g.hands.map((h) => [h.hand, h[k]])));
      return slim({ cwiczenie: g.exercise.name, cel: of('goal'), ustawiony: g.exercise.goalInfo?.since, termin: g.by, start: of('start'), ostatniMaks: of('last'), szacunekDzis: of('today'), osiagniety: g.state === 'reached' });
    }),
    ...(ratios?.list.length && { proporcje: { wzgledem: ratios.base.name, opis: 'Maks jako % maksa ćwiczenia wzgledem.', lista: ratios.list.map((v) => slim({ cwiczenie: v.exercise.name, celProc: v.target, terazProc: perHand(Object.fromEntries(v.hands.map((h) => [h.hand, h.pct]))), wczesniej: v.hands[0]?.was && slim({ data: v.hands[0].was.date, ...perHand(Object.fromEntries(v.hands.map((h) => [h.hand, h.was?.pct]))) }) })) } }),
    ...(body.length && { cialo: bodyViews(body).map((v) => { const flat = (x: PerHand) => (x.B ? { wynik: x.B } : perHand(x)); return slim({ pomiar: `${v.part.name} (${v.part.unit})`, data: v.last.date, ...flat(v.last.v), wczesniej: v.was && { data: v.was.date, ...flat(v.was.v) } }); }) }),
    maksy: series.filter((s) => s.kind === 'max' && s.points.length).sort((a, b) => b.points.at(-1)!.date.localeCompare(a.points.at(-1)!.date)).slice(0, REPORT_TOP).map((s) => {
      const last = s.points.at(-1)!, was = s.points.at(-2);
      return slim({ cwiczenie: s.name, wariant: s.detail, data: last.date, ...perHand(last.kg), poprzednio: was && { data: was.date, ...perHand(was.kg) } });
    }),
  };
}
