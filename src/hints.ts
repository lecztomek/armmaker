import type { Block, Exercise, Workout } from './types.ts';
import { addDays, blockWorkouts, daysBetween, fmt, fmtDate, isTimed, plural, protocolLabel, variantKey } from './logic.ts';
import { mostStuck, plateaus, standing, stuckOnes, type Plateau, type Session } from './plateau.ts';
import type { Shift } from './shift.ts';
import type { RatioView } from './ratios.ts';

/** A piece of advice with the numbers behind it. */
export interface Hint { /** What it is about, the same as long as it lasts. */ key: string; title: string; why: string[] }
export interface Past extends Hint { date: string; answer: string }

const NBSP = '\u00a0';
const keyOf = (p: Plateau) => `stuck|${variantKey(p.item)}`;
export const kgText = (s: Session, p: Plateau) => p.hands.filter((h) => s.kg[h]).map((h) => fmt(s.kg[h])).join(`${NBSP}/${NBSP}`);
export const repsText = (r: number[]) => (r.every((x) => x === r[0]) ? `${r.length}×${fmt(r[0])}` : r.length <= 3 ? r.map((x) => fmt(x)).join('/') : `${fmt(Math.min(...r))}–${fmt(Math.max(...r))}`);
const said = (s: Session, p: Plateau) => { const reps = p.hands.map((h) => repsText(s.reps[h] ?? [0])), kg = kgText(s, p); return `${fmtDate(s.date)}: ${kg ? `${kg}${NBSP}kg, ` : ''}${[...new Set(reps)].join(' i ')}${isTimed(p.item.protocol) ? ' s' : ''}`; };

export const stuckHint = (p: Plateau): Hint => ({
  key: keyOf(p), title: `Stoi: ${p.name}, ${protocolLabel(p.item.protocol)}`,
  why: [`Najlepiej ${said(p.sessions[p.best], p)}`, ...p.sessions.slice(p.best + 1).slice(-3).map((s) => `Potem ${said(s, p)}`),
    p.falling ? 'Dwa treningi z rzędu słabsze od poprzedniego' : `${plural(p.after, 'trening', 'treningi', 'treningów')} bez więcej kg i bez więcej powtórzeń`],
});
/** Most lifts standing together: rest comes before changing exercises. */
export const tiredHint = (list: Plateau[]): Hint | null => {
  if (!mostStuck(list)) return null;
  const { stuck, judged } = standing(list), falling = stuck.filter((p) => p.falling || p.strained).length;
  return { key: 'tired', title: 'Możliwe za duże zmęczenie', why: [
    `Stoi albo słabnie naraz ${stuck.length} z ${judged} ćwiczeń, które plan rozwija`, stuck.map((p) => p.name).join(', '),
    ...(falling ? [`W tym słabszy wynik mimo dużego wysiłku: ${falling}`] : []), 'Gdy stoi jedno, winne bywa ćwiczenie. Gdy stoi większość, częściej brakuje odpoczynku', ...(judged > stuck.length ? [`Dalej idzie: ${judged - stuck.length}, tych nie zwalniaj`] : [])] };
};
export const REST = 'Lżejszy tydzień', NOT_TIRED = 'To nie zmęczenie';
/** Time to rest and see what it gave before the question comes back. */
const RESTING = 14;
/** What was said about tiredness lately, if anything. */
export const restAnswer = (b: Block, now: string) => b.answers?.findLast((a) => a.key === 'tired' && daysBetween(a.date, now) < RESTING)?.answer;
/** This long without a lighter week, this much of it only just; asked again after `AGAIN` when turned down. */
const LONG = 42, MOSTLY = 0.6, AGAIN = 21, EASY = 7;
export const GO_ON = 'Jadę dalej';
const lighter = (blocks: Block[], now: string) => blocks.flatMap((b) => b.answers ?? []).filter((a) => (a.key === 'light' || (a.key === 'tired' && a.answer === REST)) && a.date <= now).sort((a, z) => a.date.localeCompare(z.date)).at(-1);
/** The lighter week is on. */
export const easing = (blocks: Block[], now: string) => { const a = lighter(blocks, now); return a?.key === 'light' && a.answer === REST && daysBetween(a.date, now) < EASY; };
/**
 * Long weeks at the limit, also when they bring results: a lighter week is offered, never pressed. Goes across plans, because a new
 * plan is no rest. A break does it by itself, and so does a week that was already taken.
 */
export function lightHint(ws: Workout[], blocks: Block[], list: Plateau[], now: string): Hint | null {
  const said = lighter(blocks, now), from = addDays(now, -LONG);
  if (said && daysBetween(said.date, now) < (said.answer === REST ? LONG + EASY : AGAIN)) return null;
  const done = ws.filter((w) => w.status === 'done' && (w.kind === 'training' || w.kind === 'free') && w.date <= now), days = [...new Set(done.map((w) => w.date))].sort(), first = days.findLastIndex((d) => d <= from);
  if (first < 0 || [...days.slice(first), now].some((d, n, all) => n > 0 && daysBetween(all[n - 1], d) > 8)) return null;
  const rated = done.filter((w) => w.date > from).flatMap((w) => w.items).filter((i) => i.role !== 'rehab' && (i.protocol.type === 'reps' || i.protocol.type === 'iso') && (i.effort === 'easy' || i.effort === 'ok' || i.effort === 'hard'));
  const hard = rated.filter((i) => i.effort === 'hard').length / rated.length, up = list.filter((p) => p.state === 'up').length;
  if (rated.length < 12 || hard < MOSTLY) return null;
  return { key: 'light', title: 'Długo jedziesz na granicy', why: ['Ponad 6 tygodni bez lżejszego tygodnia i bez przerwy', `„Ledwo” w ${Math.round(hard * 100)}% ćwiczeń z tego czasu`, ...(up ? [`Dalej rośnie: ${plural(up, 'ćwiczenie', 'ćwiczenia', 'ćwiczeń')}, więc to propozycja, a nie konieczność`] : []), 'Ścięgna odpoczywają wolniej niż mięśnie'] };
}
export const shiftHint = (x: Shift, list: RatioView[], b: Block): Hint => {
  const v = list.find((r) => r.exercise.id === x.weak.exercise.id);
  return { key: 'shift', title: `Pora zmienić plan: ${x.weak.exercise.name}`, why: [
    v ? `Jest ${v.hands.map((h) => `${h.hand === 'B' ? '' : `${h.hand}${NBSP}`}${Math.round(h.pct)}%`).join(', ')}, a cel to ${v.target}%` : `Brakuje ${Math.round(x.weak.lag)}% do celu`,
    'To najsłabsze miejsce wobec Twoich proporcji, i było nim już 2 tygodnie temu', `Plan „${b.name}” nie rozwija tego kierunku`, x.why === 'ending' ? 'Plan się kończy, więc to dobry moment' : 'Efekty planu przestały rosnąć'] };
};

/** Keeps what was advised, why, and what was chosen. Written only together with that choice. */
export const answered = (b: Block, h: Hint, answer: string, now: string): Block => ({ ...b, answers: [...(b.answers ?? []), { ...h, date: now, answer }] });

/** Earlier advice, the newest first: choices as they were written down, and lifts of the running plan that stood and moved on their own. */
export function pastHints(ws: Workout[], blocks: Block[], exercises: Exercise[]): Past[] {
  const out: Past[] = blocks.flatMap((b) => [
    ...(b.answers ?? []),
    ...(b.lengths ?? []).filter((l) => l.why).map((l) => ({ key: 'length', date: l.date, title: 'Długość planu', why: [l.why], answer: l.from === l.to ? `Zostaje ${plural(l.to, 'tydzień', 'tygodnie', 'tygodni')}` : `${l.to > l.from ? 'Wydłużony' : 'Skrócony'} z ${l.from} do ${l.to} tygodni` })),
  ]);
  const b = blocks.find((x) => x.status === 'active');
  if (b) {
    for (const p of plateaus(ws, b, exercises)) for (const m of p.moves) out.push({ key: `path|${p.key}`, date: m.date, title: `Progresja: ${p.name}, ${protocolLabel(p.item.protocol)}`, why: [m.back ? 'Ciężar wzrósł, więc ścieżka wraca do wcześniejszego kroku' : `${plural(p.path!.after, 'trening', 'treningi', 'treningów')} bez więcej kg i bez więcej powtórzeń`], answer: `Apka ${m.back ? 'wróciła do' : 'przeszła na'} „${m.name}”` });
    const open = new Map<string, Hint & { from: string }>();
    for (const day of [...new Set(blockWorkouts(ws, b).map((w) => w.date))].sort()) {
      const all = plateaus(ws.filter((w) => w.date <= day), { ...b, holds: b.holds?.filter((h) => h.date < day) }, exercises), now = stuckOnes(all).map(stuckHint);
      for (const [key, h] of open) if (!now.some((n) => n.key === key)) {
        open.delete(key);
        const moved = all.some((p) => p.state === 'up' && keyOf(p) === key);
        if (moved && !b.answers?.some((a) => a.key === key && a.date >= h.from && a.date <= day)) out.push({ key, title: h.title, why: h.why, date: day, answer: 'Ruszyło bez zmian w planie' });
      }
      for (const h of now) if (!open.has(h.key)) open.set(h.key, { ...h, from: day });
    }
  }
  return out.reverse().sort((a, z) => z.date.localeCompare(a.date));
}

