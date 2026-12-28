import type { Block, Exercise, Workout } from './types.ts';
import { analyse, MUSCLES, musclesOf, roleOf, styleOf, total, volume, type Muscle } from './analysis.ts';
import { focusReport, type Link } from './focus.ts';
import type { LiftStatus } from './status.ts';
import { addDays, daysBetween, fmt, hasWeight, plural, progressionLabel, progressionOf } from './logic.ts';

export interface Area { id: string; title: string; /** 0–1 */ score: number; weight: number; summary: string; tips: string[] }
export interface Rating { score: number; word: string; areas: Area[]; /** The most important things to change. */ first: string[] }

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
export function ratePlan(b: Block, exercises: Exercise[], ws: Workout[], links: Link[], lifts: LiftStatus[], now: string): Rating | null {
  const a = analyse(b, exercises), week = 7 / Math.max(1, b.days.length), areas: Area[] = [];
  if (!total(a.split)) return null;
  const add = (id: string, title: string, weight: number, score: number, summary: string, tips: string[]) => areas.push({ id, title, weight, score: Math.max(0, Math.min(1, score)), summary, tips });
  const training = b.days.map((d, n) => ({ n: n + 1, name: d.name, items: d.rest ? [] : d.items })).filter((d) => d.items.length);
  const items = training.flatMap((d) => d.items.map((i) => ({ i, ex: exercises.find((e) => e.id === i.exerciseId) }))).flatMap(({ i, ex }) => (ex ? [{ i, ex, role: roleOf(i, ex, b) }] : []));
  const live = items.filter((x) => x.role !== 'rehab');

  // Purpose
  const f = focusReport(b, exercises, links, lifts), met = f.goals.filter((g) => !g.issues.some((x) => !x.startsWith('dużo serii'))).length;
  const issues = f.goals.flatMap((g) => g.issues.filter((x) => !x.startsWith('dużo serii') /* told by muscle below */).map((x) => `${g.direction}: ${x}`));
  add('goal', 'Cel planu', 3, f.goals.length ? f.goals.reduce((n, g) => n + (g.ok || !g.issues.some((x) => !x.startsWith('dużo serii')) ? 1 : g.sets ? Math.max(0.2, 1 - 0.35 * g.issues.length) : 0), 0) / f.goals.length - (f.goals.length > 3 ? 0.3 : 0) : 0.3,
    f.goals.length ? `${met} z ${f.goals.length} kierunków bez uwag` : 'nie wybrano, na czym się skupiasz', [...issues, ...f.hints]);

  // Volume
  const w = MUSCLES.map((k) => ({ k, ...a.weeks[k] })), many = w.filter((x) => x.level === 'high'), few = w.filter((x) => x.priority && (x.level === 'low' || x.level === 'none'));
  const sets = total(a.split) * week;
  add('volume', 'Ilość pracy', 2, 1 - 0.25 * many.length - 0.3 * few.length, `${one(sets)} serii tygodniowo${many.length ? `, za dużo na: ${many.map((x) => low(x.k)).join(', ')}` : few.length ? `, za mało na: ${few.map((x) => low(x.k)).join(', ')}` : ', mięśnie dostają w sam raz'}`, [
    ...many.map((x) => `${x.k}: ${fmt(x.sets)} serii tygodniowo, rozsądnie do ${x.max}. Zdejmij ok. ${plural(Math.ceil((x.sets - x.max) / week), 'serię', 'serie', 'serii')} w cyklu.`),
    ...few.map((x) => `${x.k}: rozwijasz, a ma ${fmt(x.sets)} serii tygodniowo. Dołóż ok. ${plural(Math.ceil((x.min - x.sets) / week), 'serię', 'serie', 'serii')} w cyklu.`),
  ]);

  // Recovery
  const perWeek = training.length * week, clash = a.notes.filter((n) => /dzień po dniu/.test(n.text)).map((n) => n.text);
  const dense = perWeek > 5.2;
  add('rest', 'Regeneracja', 2, 1 - 0.3 * clash.length - (dense ? 0.4 : 0), `${one(perWeek)} treningu i ${one(7 - perWeek)} dnia wolnego na tydzień${clash.length ? ', ale ciężkie dni wypadają obok siebie' : ''}`, [
    ...clash.map((t) => `${t}. Rozdziel je dniem wolnym, zamień dni albo zrób jeden lżej.`),
    ...(dense ? ['Ścięgna wracają do siebie wolniej niż mięśnie. Zostaw co najmniej 2 dni wolne w tygodniu.'] : []),
  ]);

  // Balance
  const has = (d: string) => live.some((x) => x.ex.direction === d), missing = NEEDED.filter((g) => !g.some(has)).map((g) => g.join(' albo '));
  const sum = (k: Muscle[]) => k.reduce((n, m) => n + a.weeks[m].sets, 0);
  const uneven = PAIRS.filter(([, x, , y, ratio]) => sum(x) >= 5 && sum(x) > ratio * sum(y));
  add('balance', 'Równowaga', 2, 1 - 0.2 * missing.length - 0.15 * uneven.length, missing.length ? `brakuje: ${missing.join(', ')}` : uneven.length ? 'są wszystkie kierunki, ale nie każdy staw jest zabezpieczony' : 'wszystkie kierunki i stawy mają swoją pracę', [
    ...missing.map((d) => `${d}: nie ma w planie. Na utrzymanie wystarczą 2–3 serie w tygodniu.`),
    ...uneven.map(([x, xs, y, ys, , tip]) => `${x[0].toUpperCase()}${x.slice(1)}: ${one(sum(xs))} serii tygodniowo, a ${y}: ${one(sum(ys))}. ${tip}.`),
  ]);

  // Kind of work, judged on what is being developed
  const grow = live.filter((x) => x.role === 'progress'), count = (ok: (x: (typeof live)[number]) => boolean) => grow.filter(ok).reduce((n, x) => n + x.i.protocol.sets, 0), all = count(() => true);
  const heavy = all ? count((x) => styleOf(x.i) === 'strength') / all : 0, held = count((x) => x.i.protocol.type === 'iso' || x.i.protocol.type === 'over');
  if (all) add('kind', 'Rodzaj pracy', 1, 1 - (heavy > 0.85 || heavy < 0.25 ? 0.4 : 0) - (held ? 0 : 0.3), `${Math.round(heavy * 100)}% serii na progres to siła${held ? `, ${plural(held, 'seria statyczna', 'serie statyczne', 'serii statycznych')} w cyklu` : ', bez pracy statycznej'}`, [
    ...(heavy > 0.85 ? ['Prawie sama siła. Kilka serii po 8–12 powtórzeń da masę i odciąży ścięgna.'] : heavy < 0.25 ? ['Mało ciężkiej pracy. Dodaj serie po 3–5 powtórzeń albo Iso10, jeśli chcesz siły na stole.'] : []),
    ...(held ? [] : ['Przy stole ręka głównie trzyma pozycję. Dodaj Iso10 albo Ch10 w jednym z rozwijanych kierunków.']),
  ]);

  // Sessions
  const layout = training.flatMap((d) => {
    const v = volume(d.items, exercises), name = `Dzień ${d.n}`;
    return [
      ...(v.minutes > 90 ? [`${name}: ok. ${v.minutes} min. Po godzinie jakość spada, przenieś ostatnie ćwiczenie na inny dzień.`] : []),
      ...(d.items.length > 7 ? [`${name}: ${d.items.length} ćwiczeń to dużo, zostaw najwyżej 6–7.`] : []),
      ...(v.minutes < 20 && training.length > 2 ? [`${name}: tylko ok. ${v.minutes} min, można go połączyć z innym.`] : []),
    ];
  });
  const late = a.notes.filter((n) => /przenieś je na początek/.test(n.text)).map((n) => n.text);
  const times = training.map((d) => volume(d.items, exercises).minutes);
  add('session', 'Układ sesji', 1, 1 - 0.25 * (layout.length + late.length), `sesje po ${Math.min(...times) === Math.max(...times) ? times[0] : `${Math.min(...times)}–${Math.max(...times)}`} min`, [...late, ...layout]);

  // Progression
  const lifted = grow.filter((x) => hasWeight(x.i.protocol, x.ex)), name = (l: typeof lifted) => [...new Set(l.map((x) => x.ex.name))].join(', ');
  const off = lifted.filter((x) => !progressionOf({ ...x.i, role: x.role }, x.ex).on), vague = lifted.filter((x) => !off.includes(x) && !progressionLabel({ ...x.i, role: x.role }, x.ex)), pushed = new Set(lifted.map((x) => x.ex.id)).size;
  add('progress', 'Progresja', 2, !grow.length ? 0.2 : 1 - (lifted.length ? (0.8 * off.length + 0.4 * vague.length) / lifted.length : 0) - (pushed > 6 ? 0.3 : 0), !grow.length ? 'nic nie jest na progres' : `${plural(pushed, 'ćwiczenie', 'ćwiczenia', 'ćwiczeń')} z dokładaniem ciężaru`, [
    ...(!grow.length ? ['Wybierz kierunki, na których się skupiasz, albo ustaw rolę „Progres” przy głównych ćwiczeniach.'] : []),
    ...(off.length ? [`Rola „Progres”, a progresja wyłączona: ${name(off)}.`] : []),
    ...(vague.length ? [`Podaj, przy ilu powtórzeniach dołożyć ciężar: ${name(vague)}.`] : []),
    ...(pushed > 6 ? [`Dokładasz w ${pushed} ćwiczeniach naraz. Łatwiej rosnąć w 3–5, resztę ustaw na utrzymanie.`] : []),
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
  return { score, word: score >= 8.5 ? 'Bardzo dobry plan' : score >= 7 ? 'Dobry plan' : score >= 5 ? 'Plan do poprawy' : 'Słaby plan', areas, first: worst.slice(0, 3).map((x) => x.tips[0]) };
}
