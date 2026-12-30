import type { Block, Exercise, Hand, Role, Workout, WorkoutItem } from './types.ts';
import { grows, keptBy, partOf, styleOf } from './analysis.ts';
import { TEST_ERROR } from './forecast.ts';
import { asPlanned, blockWorkouts, daysBetween, fmt, handsOf, hasWeight, isTimed, newestFirst, plural, protocolLabel, variantKey } from './logic.ts';

export type Trend = 'up' | 'flat' | 'down' | 'wait';
export interface HandTrend { hand: Hand; trend: Trend; pct: number; from: string; to: string; /** A test changed by less than two tests of the same strength usually differ. */ unsure: boolean }
export interface LiftStatus { key: string; name: string; detail: string; role: Role; star: boolean; test: boolean; sessions: number; trend: Trend; hands: HandTrend[]; /** Sessions in a row without a new best. */ since: number }
export type Verdict = 'good' | 'mixed' | 'stuck' | 'down' | 'wait';
export interface Status { verdict: Verdict; lifts: LiftStatus[]; notes: string[]; up: number; flat: number; down: number }

const WINDOW = 56;
/** Changes smaller than this are noise: one repetition more or less, a worse day. */
export const UP = 0.01, DOWN = -0.03;

interface Mark { score: number; label: string }
/** One number per session, so that more repetitions at the same weight also count as progress. */
export function mark(i: WorkoutItem, h: Hand, bare: boolean): Mark | null {
  const test = i.protocol.type === 'test';
  const sets = i.sets.filter((s) => s.done && (!test || s.r[h] === 1) && (s.w[h] != null || ((bare || i.protocol.type === 'max') && s.r[h] != null)));
  if (!sets.length) return null;
  const kg = Math.max(...sets.map((s) => s.w[h] ?? 0));
  if (test) return { score: kg, label: `${fmt(kg)} kg` };
  const reps = sets.reduce((n, s) => n + (s.r[h] ?? 0), 0) / sets.length, r = fmt(Math.round(reps * 10) / 10);
  if (!kg) return reps ? { score: reps, label: `${r} ${isTimed(i.protocol) ? 's' : 'powt.'}` } : null;
  const score = sets.reduce((n, s) => n + (s.w[h] ?? 0) * (1 + (s.r[h] ?? 0) / (isTimed(i.protocol) ? 60 : 30)), 0) / sets.length;
  // One set more is a small gain, worth less than the next weight.
  return { score: score * (1 + (i.baseSets ? 0.012 * Math.max(0, sets.length - i.baseSets) : 0)), label: `${fmt(kg)} kg × ${r}${isTimed(i.protocol) ? ' s' : ''}` };
}

const best = (m: Mark[]) => m.reduce((a, b) => (b.score > a.score ? b : a));
function handTrend(hand: Hand, marks: Mark[], test: boolean): HandTrend {
  const n = marks.length, last = marks[n - 1]?.label ?? '';
  // After two sessions only a rise is told; standing still that briefly means nothing.
  if (n < 2 || (!test && n === 2 && marks[1].score <= marks[0].score * (1 + UP))) return { hand, trend: 'wait', pct: 0, from: '', to: last, unsure: false };
  // The best of the latest sessions against the best before them: one weak day changes nothing.
  const k = test ? 1 : Math.min(3, Math.floor(n / 2)), was = best(marks.slice(test ? -2 : 0, -k)), is = best(marks.slice(-k)), pct = is.score / was.score - 1;
  return { hand, trend: pct > UP ? 'up' : pct < (test ? -TEST_ERROR : DOWN) ? 'down' : 'flat', pct, from: was.label, to: is.label, unsure: test && pct !== 0 && Math.abs(pct) < TEST_ERROR };
}

/** Is the training of the last 8 weeks working? Judged on lifts meant to progress; the others only have to hold. */
export function status(ws: Workout[], block: Block | undefined, exercises: Exercise[], now: string): Status {
  const done = ws.filter((w) => w.status === 'done' && w.date <= now).sort(newestFirst).reverse();
  const start = block ? blockWorkouts(ws, block).at(-1)?.date ?? block.startedAt ?? now : '';
  const map = new Map<string, { item: WorkoutItem; date: string; place: string }[]>();
  for (const w of done) for (const item of w.items) {
    const ex = exercises.find((e) => e.id === item.exerciseId), test = item.protocol.type === 'test', bare = !hasWeight(item.protocol, ex);
    if (item.skipped || (!test && daysBetween(w.date, now) > WINDOW)) continue;
    if (!handsOf(item.twoHanded).some((h) => mark(item, h, bare))) continue;
    const place = ex?.perLocation ? w.location : '', key = `${variantKey(item)}|${place}`;
    map.set(key, [...(map.get(key) ?? []), { item, date: w.date, place }]);
  }
  const lifts: LiftStatus[] = [], kept = keptBy(block, exercises);
  for (const [key, list] of map) {
    const { item, date, place } = list.at(-1)!, ex = exercises.find((e) => e.id === item.exerciseId), test = item.protocol.type === 'test';
    if (test && (date < start || daysBetween(date, now) > WINDOW)) continue;
    const bare = !hasWeight(item.protocol, ex), role = partOf({ ...item, role: test ? undefined : item.role }, ex, kept);
    if (role === 'rehab' || (bare && !grows(role))) continue;
    const marks = (h: Hand) => list.flatMap((x) => mark(x.item, h, bare) ?? []);
    const hands = handsOf(item.twoHanded).filter((h) => marks(h).length).map((h) => handTrend(h, marks(h), test));
    const has = (t: Trend) => hands.some((h) => h.trend === t);
    const since = Math.min(...hands.map((h) => { const m = marks(h.hand); let top = m[0].score, n = 0; for (const x of m.slice(1)) { if (x.score > top * (1 + UP)) { top = x.score; n = 0; } else n++; } return n; }));
    lifts.push({
      key, name: ex?.name ?? item.name, role, star: !!item.key, test, sessions: list.length, hands, since,
      detail: [test ? 'maks' : protocolLabel(asPlanned(item)), place].filter(Boolean).join(' · '),
      trend: has('down') ? 'down' : has('up') ? 'up' : has('flat') ? 'flat' : 'wait',
    });
  }
  const order: Trend[] = ['down', 'flat', 'up', 'wait'];
  lifts.sort((a, b) => Number(grows(b.role)) - Number(grows(a.role)) || order.indexOf(a.trend) - order.indexOf(b.trend) || Number(b.star) - Number(a.star));

  const main = lifts.filter((l) => grows(l.role)), count = (t: Trend) => main.filter((l) => l.trend === t).length;
  const up = count('up'), flat = count('flat'), down = count('down'), judged = up + flat + down;
  const verdict: Verdict = !judged ? 'wait' : up > flat + down ? 'good' : down >= 2 && down * 2 >= judged ? 'down' : flat + down > up && flat >= down ? 'stuck' : 'mixed';

  const notes: string[] = [];
  if (!judged) notes.push('Ocena pojawi się po drugim takim samym treningu, a następne będą ją poprawiać.');
  const last = done.filter((w) => w.kind !== 'test').at(-1), gap = last ? daysBetween(last.date, now) : 0;
  if (gap >= 10) notes.push(`Ostatni trening był ${gap} dni temu. Zacznij trochę lżej${gap >= 21 ? '. Spokojnie, po przerwie siła wraca dużo szybciej, niż ją budowałeś' : ''}.`);
  let missed = false;
  if (block) {
    const days = Math.min(28, daysBetween(start, now) + 1), train = block.days.filter((d) => !d.rest).length;
    const plan = Math.round((days * train) / Math.max(1, block.days.length)), real = done.filter((w) => w.kind !== 'test' && w.blockId === block.id && daysBetween(w.date, now) < days).length;
    missed = days >= 12 && real < plan * 0.75;
    if (missed) notes.push(`W ostatnich ${days} dniach: ${real} z około ${plan} zaplanowanych treningów. ${flat + down > up ? 'To może być główny powód.' : 'Regularność da najwięcej.'}`);
  }
  const month = done.filter((w) => daysBetween(w.date, now) < 28), fights = month.filter((w) => w.kind === 'sparring').length;
  if (down >= 2 && !missed && gap < 10) notes.push(`Kilka ćwiczeń spada naraz, a trenujesz regularnie: to wygląda na zmęczenie${fights >= 2 ? ` (w ostatnie 4 tygodnie: ${plural(fights, 'sparing', 'sparingi', 'sparingów')})` : ''}. Rozważ lżejszy tydzień, np. połowę serii.`);
  const pain = lifts.filter((l) => done.flatMap((w) => w.items).filter((i) => i.exerciseId === l.key.split('|')[0] && !i.skipped).at(-1)?.effort === 'pain').map((l) => l.name);
  if (pain.length) notes.push(`Ostatnio ból lub utrata pozycji: ${[...new Set(pain)].join(', ')}. Nie dokładaj, najpierw oceń przyczynę.`);
  // How a set ended matters for size, much less for strength (see Why.tsx).
  const lazy = new Map<string, boolean[]>();
  for (const i of month.flatMap((w) => w.items)) if (!i.skipped && i.effort && i.protocol.type !== 'test' && (i.role === 'size' || styleOf(i) === 'mass')) lazy.set(i.name, [...(lazy.get(i.name) ?? []), i.effort === 'easy']);
  const easy = [...lazy].filter(([, v]) => v.length >= 2 && v.filter(Boolean).length * 2 > v.length).map(([k]) => k);
  if (easy.length) notes.push(`Serie na masę kończysz z dużym zapasem: ${easy.join(', ')}. Masa rośnie lepiej blisko upadku.`);
  const stuck = main.filter((l) => !l.test && l.trend === 'flat' && l.since >= 4);
  if (stuck.length && !missed) notes.push(`${stuck.map((l) => l.name).filter((x, i, a) => a.indexOf(x) === i).join(', ')}: bez poprawy od ${Math.min(...stuck.map((l) => l.since))}+ sesji. Zejdź o 5–10% i odbuduj albo zmień zakres powtórzeń. Zmień jedną rzecz naraz, a w „Zmianach w planie” zobaczysz, czy pomogło.`);
  const fading = lifts.filter((l) => l.role === 'maintain' && l.trend === 'down');
  if (fading.length) notes.push(`Mało w planie i ${plural(fading.length, 'spada', 'spadają', 'spada')}: ${fading.map((l) => l.name).join(', ')}. Żeby nie spadało, zwykle wystarcza raz w tygodniu, ale z niezmniejszonym ciężarem.`);
  return { verdict, lifts, notes, up, flat, down };
}

export const VERDICT: Record<Verdict, [icon: string, text: string]> = {
  good: ['▲', 'Idzie dobrze, jest progres'], mixed: ['◆', 'Różnie: część rośnie, część nie'], stuck: ['■', 'Stoisz w miejscu'], down: ['▼', 'Wyniki spadają'], wait: ['…', 'Za mało danych na ocenę'],
};
export const counts = (s: Status) => [s.up && plural(s.up, 'rośnie', 'rosną', 'rośnie'), s.flat && plural(s.flat, 'stoi', 'stoją', 'stoi'), s.down && plural(s.down, 'spada', 'spadają', 'spada')].filter(Boolean).join(' · ');
