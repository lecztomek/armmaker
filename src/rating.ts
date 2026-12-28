import { joinedNext } from './superset.ts';
import type { Block, Exercise, Workout } from './types.ts';
import { analyse, grows, isGrowthSet, MUSCLES, musclesOf, roleOf, total, volume, type Muscle } from './analysis.ts';
import { bestChanges, planEffect, SESSION_CAP, type Aim, type Change, type Effect } from './effect.ts';
import { focusReport } from './focus.ts';
import type { LiftStatus } from './status.ts';
import { addDays, daysBetween, fmt, hasWeight, plural, progressionLabel, progressionOf, protocolLabel } from './logic.ts';

export interface Area { id: string; title: string; /** 0–1 */ score: number; weight: number; summary: string; tips: string[] }
export interface Rating { score: number; word: string; areas: Area[]; /** The most important things to change. */ first: string[]; aim: Aim; effect: Effect | null; /** Small changes with the biggest gain. */ changes: Change[] }

const one = (n: number) => fmt(Math.round(n * 10) / 10);
const low = (s: string) => s.toLowerCase();
/** What an armwrestler needs at least a little of; one of a group is enough. */
const NEEDED = [['Pronacja'], ['Cup'], ['Back drag', 'Kąt łokcia'], ['Side pressure'], ['Riser'], ['Palce / ścisk']];
/** Muscles worked much harder than the ones that hold the joint from the other side. */
const PAIRS: [string, Muscle[], string, Muscle[], number, string][] = [
  ['klatka i rotatory wewnętrzne', ['Klatka', 'Rotatory wewn.'], 'tył barku', ['Tył barku / rot. zewn.'], 2.5, 'Dodaj facepull albo rotację zewnętrzną, to chroni bark'],
  ['zginacze nadgarstka i palców', ['Zginacze nadgarstka', 'Zginacze palców'], 'prostowniki', ['Prostowniki nadgarstka'], 4, 'Dodaj riser albo prostowanie nadgarstka, to chroni łokieć'],
  ['biceps', ['Biceps / ramienny'], 'triceps', ['Triceps'], 5, 'Dodaj 2–3 serie na triceps, stabilizuje łokieć'],
];

/** A verdict on the plan as a whole: what it does well, what to change and why. */
export function ratePlan(b: Block, exercises: Exercise[], ws: Workout[], lifts: LiftStatus[], now: string): Rating | null {
  const a = analyse(b, exercises), week = 7 / Math.max(1, b.days.length), areas: Area[] = [];
  if (!total(a.split)) return null;
  const add = (id: string, title: string, weight: number, score: number, summary: string, tips: string[]) => areas.push({ id, title, weight, score: Math.max(0, Math.min(1, score)), summary, tips });
  const training = b.days.map((d, n) => ({ n: n + 1, name: d.name, items: d.rest ? [] : d.items })).filter((d) => d.items.length);
  const items = training.flatMap((d) => d.items.map((i) => ({ i, ex: exercises.find((e) => e.id === i.exerciseId) }))).flatMap(({ i, ex }) => (ex ? [{ i, ex, role: roleOf(i, ex, b) }] : []));
  const live = items.filter((x) => x.role !== 'rehab');

  // What it gives for strength and for size
  const aim = b.aim ?? 'both', effect = planEffect(b, exercises), changes = bestChanges(b, exercises, aim), ten = (n: number) => fmt(Math.round(n * 100) / 10);
  if (effect) {
    const weak = effect.directions.filter((d) => d.score < 0.75).sort((x, y) => x.score - y.score), thin = effect.muscles.map((m) => ({ ...m, ...a.weeks[m.name as Muscle] })).filter((m) => m.level === 'low' || m.level === 'none' || m.score < 0.6).sort((x, y) => x.score - y.score);
    const held = live.some((x) => effect.directions.some((d) => d.name === x.ex.direction) && (x.i.protocol.type === 'iso' || x.i.protocol.type === 'over'));
    add('strength', 'Siła', aim === 'strength' ? 5 : aim === 'mass' ? 1 : 3, effect.strength - (held || aim === 'mass' ? 0 : 0.1), effect.directions.map((d) => `${d.name} ${ten(d.score)}`).join(', '), [
      ...weak.map((d) => `${d.name}: ${one(d.dose)} ciężkiej serii i ${one(d.perWeek)} sesji na tydzień. ${d.perWeek < 1.9 ? 'Siła lubi częste powtarzanie, zrób to na 2 sesjach.' : 'Dołóż serie po 3–5 powtórzeń albo Iso10.'}`),
      ...(held || aim === 'mass' ? [] : ['Brakuje pracy statycznej, a siła rośnie głównie w kącie, w którym trzymasz. Dodaj Iso10 albo Ch10 w pozycji ze stołu.']),
    ]);
    const wrong = live.filter((x) => x.role === 'size' && !isGrowthSet(x.i));
    add('mass', 'Masa', aim === 'mass' ? 5 : aim === 'strength' ? 1 : 3, effect.mass - 0.1 * Math.min(3, wrong.length), effect.muscles.map((m) => `${low(m.name)} ${ten(m.score)}`).join(', '), [
      ...thin.map((m) => `${m.name}: ${one(m.sets)} serii na tydzień${m.sets - m.dose >= 1 ? `, ale trzymania i lekkie serie dają mniej masy, więc liczy się ${one(m.dose)}` : ''}. Masa rośnie od liczby serii: celuj w ${m.min}–${m.max}, po 6–15 powtórzeń, blisko upadku.`),
      ...wrong.map((x) => `${x.ex.name}: rola „Hipertrofia”, a ${protocolLabel(x.i.protocol)} daje mało masy. Ustaw co najmniej 6 powtórzeń, np. 8–12, albo zmień rolę na „Progres”.`),
    ]);
  }

  // Purpose
  const f = focusReport(b, exercises, lifts), met = f.goals.filter((g) => g.ok).length;
  add('goal', 'Cel planu', 2, f.goals.length ? f.goals.reduce((n, g) => n + (g.ok ? 1 : g.sets ? 0.5 : 0), 0) / f.goals.length - (f.goals.length > 3 ? 0.3 : 0) : 0.3,
    f.goals.length ? `${met} z ${f.goals.length} kierunków bez uwag` : 'nie wybrano, na czym się skupiasz', [...f.goals.flatMap((g) => g.issues.map((x) => `${g.direction}: ${x}`)), ...f.hints]);

  // Too much
  const many = MUSCLES.map((k) => ({ k, ...a.weeks[k] })).filter((x) => x.level === 'high'), sets = total(a.split) * week;
  const packed = training.flatMap((d) => MUSCLES.map((k) => ({ d, k, n: Object.values(volume(d.items, exercises).muscles[k] ?? {}).reduce((n, x) => n + x, 0) }))).filter((x) => x.n > SESSION_CAP);
  add('volume', 'Czy nie za dużo', 2, 1 - many.reduce((n, x) => n + Math.min(0.5, 0.1 + x.sets / x.max - 1), 0) - 0.15 * packed.length, `${one(sets)} serii tygodniowo${many.length ? `, za dużo na: ${many.map((x) => low(x.k)).join(', ')}` : ', żaden mięsień nie jest przeciążony'}`, [
    ...many.map((x) => `${x.k}: ${fmt(x.sets)} serii tygodniowo, rozsądnie do ${x.max}. Zdejmij ok. ${plural(Math.ceil((x.sets - x.max) / week), 'serię', 'serie', 'serii')} w cyklu.`),
    ...packed.map((x) => `Dzień ${x.d.n}: ${one(x.n)} serii na ${low(x.k)} w jednej sesji. Powyżej ok. ${SESSION_CAP} to głównie zmęczenie, rozłóż je na dwa dni.`),
  ]);

  // Recovery
  const perWeek = training.length * week, clash = a.notes.filter((n) => /dzień po dniu/.test(n.text)).map((n) => n.text);
  // Sparrings of the last four weeks load the arm as much as a training.
  const fights = ws.filter((x) => x.kind === 'sparring' && x.status === 'done' && x.date <= now && x.date > addDays(now, -28)).length / 4, dense = perWeek + fights > 5.2;
  add('rest', 'Regeneracja', 2, 1 - 0.2 * clash.length - (dense ? 0.4 : 0), `${one(perWeek)} treningu i ${one(7 - perWeek)} dnia wolnego na tydzień${fights ? `, do tego ostatnio ${one(fights)} sparingu` : ''}${clash.length ? ', ale ciężkie dni wypadają obok siebie' : ''}`, [
    ...clash.map((t) => `${t}. Siła może rosnąć mimo to, ale ścięgna przebudowują się po wysiłku do ok. 3 dni. Bezpieczniej rozdzielić te dni albo jeden zrobić lżej.`),
    ...(dense ? ['Ścięgna wracają do siebie wolniej niż mięśnie. Zostaw co najmniej 2 dni wolne w tygodniu, sparing licz jak trening.'] : []),
  ]);

  // Balance
  const has = (d: string) => live.some((x) => x.ex.direction === d), missing = NEEDED.filter((g) => !g.some(has)).map((g) => g.join(' albo '));
  const sum = (k: Muscle[]) => k.reduce((n, m) => n + a.weeks[m].sets, 0);
  const uneven = PAIRS.filter(([, x, , y, ratio]) => sum(x) >= 5 && sum(x) > ratio * sum(y));
  add('balance', 'Równowaga', 2, 1 - 0.2 * missing.length - 0.15 * uneven.length, missing.length ? `brakuje: ${missing.join(', ')}` : uneven.length ? 'są wszystkie kierunki, ale nie każdy staw jest zabezpieczony' : 'wszystkie kierunki i stawy mają swoją pracę', [
    ...missing.map((d) => `${d}: nie ma w planie. Na utrzymanie wystarczą 2–3 serie w tygodniu.`),
    ...uneven.map(([x, xs, y, ys, , tip]) => `${x[0].toUpperCase()}${x.slice(1)}: ${one(sum(xs))} serii tygodniowo, a ${y}: ${one(sum(ys))}. ${tip}.`),
  ]);

  const grow = live.filter((x) => grows(x.role));
  // Sessions
  const layout = training.flatMap((d) => {
    const v = volume(d.items, exercises), name = `Dzień ${d.n}`;
    return [
      ...(v.minutes > 90 ? [`${name}: ok. ${v.minutes} min. Po godzinie jakość spada, przenieś ostatnie ćwiczenie na inny dzień.`] : []),
      ...(d.items.length > 7 ? [`${name}: ${d.items.length} ćwiczeń to dużo, zostaw najwyżej 6–7.`] : []),
      ...(v.minutes < 20 && training.length > 2 ? [`${name}: tylko ok. ${v.minutes} min, można go połączyć z innym.`] : []),
    ];
  });
  // Two exercises for the same muscle in a row leave less weight and fewer reps for the second one.
  for (const d of training) for (const [n, x] of d.items.entries()) if (joinedNext(d.items, x.id)) {
    const [p, q] = [x, d.items[n + 1]].map((i) => exercises.find((e) => e.id === i.exerciseId)), same = p && q ? musclesOf(p).main.filter((m) => musclesOf(q).main.includes(m)) : [];
    if (p && q && same.length) layout.push(`Dzień ${d.n}: superseria ${p.name} i ${q.name} męczy ten sam mięsień (${same.join(', ').toLowerCase()}), więc zrobisz mniej powtórzeń. Lepiej łączyć ćwiczenia na różne mięśnie.`);
  }
  const late = aim === 'mass' ? [] /* order matters for strength only */ : a.notes.filter((n) => /przenieś je na początek/.test(n.text)).map((n) => n.text);
  const times = training.map((d) => volume(d.items, exercises).minutes);
  add('session', 'Układ sesji', 1, 1 - 0.25 * (layout.length + late.length), `sesje po ${Math.min(...times) === Math.max(...times) ? times[0] : `${Math.min(...times)}–${Math.max(...times)}`} min`, [...late, ...layout]);

  // Progression
  const lifted = grow.filter((x) => hasWeight(x.i.protocol, x.ex)), name = (l: typeof lifted) => [...new Set(l.map((x) => x.ex.name))].join(', ');
  const off = lifted.filter((x) => !progressionOf({ ...x.i, role: x.role }, x.ex).on), vague = lifted.filter((x) => !off.includes(x) && !progressionLabel({ ...x.i, role: x.role }, x.ex)), pushed = new Set(lifted.map((x) => x.ex.id)).size;
  add('progress', 'Progresja', 2, !grow.length ? 0.2 : 1 - (lifted.length ? (0.8 * off.length + 0.4 * vague.length) / lifted.length : 0) - (pushed > 6 ? 0.3 : 0), !grow.length ? 'nic nie jest na progres ani hipertrofię' : `${plural(pushed, 'ćwiczenie', 'ćwiczenia', 'ćwiczeń')} z dokładaniem ciężaru`, [
    ...(!grow.length ? ['Wybierz kierunki, na których się skupiasz, albo ustaw rolę „Progres” albo „Hipertrofia” przy głównych ćwiczeniach.'] : []),
    ...(off.length ? [`Ćwiczenie ma rosnąć, a progresja wyłączona: ${name(off)}.`] : []),
    ...(vague.length ? [`Podaj, przy ilu powtórzeniach dołożyć ciężar: ${name(vague)}.`] : []),
    ...(pushed > 6 ? [`Dokładasz w ${pushed} ćwiczeniach naraz. Łatwiej rosnąć w 3–5, w reszcie zmniejsz liczbę serii (utrzymanie).`] : []),
  ]);

  // Against what was really done lately
  const from = addDays(now, -28), past = ws.filter((x) => x.status === 'done' && (x.kind === 'training' || x.kind === 'free') && x.date <= now && x.date > from), span = past.length ? Math.min(28, daysBetween(past.map((x) => x.date).sort()[0], now) + 1) : 0;
  if (span >= 14) {
    const done = (past.length * 7) / span, was = (past.flatMap((x) => x.items).reduce((n, i) => n + (i.skipped || i.protocol.type === 'test' ? 0 : i.sets.filter((q) => q.done).length), 0) * 7) / span;
    const often = perWeek > done + 1, jump = was > 0 ? sets / was - 1 : 0, big = jump > 0.35;
    add('real', 'Czy to wykonasz', 2, 1 - (often ? 0.4 : 0) - (big ? Math.min(0.6, 0.3 + jump / 5) : 0), `ostatnie 4 tygodnie: ${one(done)} treningu i ${one(was)} serii na tydzień, plan zakłada ${one(perWeek)} i ${one(sets)}`, [
      ...(often ? ['Plan ma więcej treningów, niż ostatnio robisz. Skróć cykl albo dodaj dni wolne, wtedy plan nie będzie się rozjeżdżał.'] : []),
      ...(big ? [`To o ${Math.round(jump * 100)}% więcej serii niż ostatnio. Zacznij od mniejszej liczby i dokładaj co tydzień.`] : []),
    ]);
  }

  const bare = [...new Set(items.filter((x) => !musclesOf(x.ex).main.length).map((x) => x.ex.name))];
  if (bare.length) areas.find((x) => x.id === 'volume')!.tips.push(`Zaznacz w Bazie mięśnie, bo teraz się nie liczą: ${bare.join(', ')}.`);
  const score = Math.round((areas.reduce((n, x) => n + x.score * x.weight, 0) / areas.reduce((n, x) => n + x.weight, 0)) * 100) / 10;
  const worst = areas.filter((x) => x.score < 0.95 && x.tips.length).sort((x, y) => (1 - y.score) * y.weight - (1 - x.score) * x.weight);
  return { score, word: score >= 9 ? 'Bardzo dobry plan' : score >= 7 ? 'Dobry plan' : score >= 5 ? 'Plan do poprawy' : 'Słaby plan', areas, aim, effect, changes, first: worst.slice(0, 3).map((x) => x.tips[0]) };
}
