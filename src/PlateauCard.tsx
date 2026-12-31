import { useState } from 'react';
import type { Exercise, Hand, PerHand, PlanItem } from './types.ts';
import { methodOf, methodsOf, switchMethod } from './analysis.ts';
import { answered, easing, GO_ON, lightHint, NOT_TIRED, repsText, REST, restAnswer, shiftHint, stuckHint, tiredHint } from './hints.ts';
import { fmt, hasWeight, isTimed, plural, protocolLabel, stepOf, today, typesOf, variantKey } from './logic.ts';
import { useInsight } from './Insight.tsx';
import { planSpan, proposal } from './length.ts';
import { hold, newStart, plateaus, replaceIn, STATE, stuckOnes, type Plateau, type Session } from './plateau.ts';
import { useRatios } from './Ratios.tsx';
import { focusShift } from './shift.ts';
import { status } from './status.ts';
import { save, useStore } from './store.ts';
import { ExercisePicker } from './Training.tsx';
import { Chips, go, Sheet, Stepper } from './ui.tsx';

const active = (s: ReturnType<typeof useStore>) => s.blocks.find((b) => b.status === 'active');
export function usePlateaus(): Plateau[] { const s = useStore(); return plateaus(s.workouts, active(s), s.exercises); }

/** How the exercise is doing, in a word. */
export const StateWord = ({ p }: { p?: Plateau }) => p ? <small className={`state-${p.state}`}>{STATE[p.state].join(' ').trim()}{p.path && p.path.at > 0 && ` · ${p.path.name}`}</small> : null;

const why = (p: Plateau) => p.falling ? '2 treningi z rzędu słabiej' : `${plural(p.since, 'trening', 'treningi', 'treningów')} bez poprawy`;
/** Kinds of sets worth changing to: with the weight, when the exercise has one. */
const kinds = (i: PlanItem, ex: Exercise) => methodsOf(ex, i.protocol).filter((m) => { const p = switchMethod(i, m).protocol; return typesOf(ex).includes(p.type) && ['reps', 'max', 'iso'].includes(p.type) && (hasWeight(p, ex) || !hasWeight(i.protocol, ex)); });
const kgText = (kg: PerHand, hands: Hand[]) => hands.filter((h) => kg[h]).map((h) => fmt(kg[h])).join('\u00a0/\u00a0');
/** On the first screen, only when there is something to decide. */
export function StuckCard() {
  const { stuck: list, tired } = useHints(), stuck = list.map((x) => x.p);
  if (tired) return <TiredCard />;
  return <><LightCard />{stuck.length > 0 && (
    <section className="card standing">
      <h2>{stuck.length === 1 ? `Stoi: ${stuck[0].name}` : `${plural(stuck.length, 'ćwiczenie stoi', 'ćwiczenia stoją', 'ćwiczeń stoi')}`}</h2>
      {stuck.length === 1 ? <><p>{[why(stuck[0]), kgText(stuck[0].sessions[stuck[0].best].kg, stuck[0].hands) && `najlepiej ${kgText(stuck[0].sessions[stuck[0].best].kg, stuck[0].hands)}\u00a0kg`].filter(Boolean).join(', ')}.</p><button type="button" className="primary wide" onClick={() => go(`postep/wyniki/${stuck[0].exerciseId}`)}>Wybierz, co dalej</button></>
        : <div className="standlist">{stuck.map((p) => <button type="button" key={p.key} onClick={() => go(`postep/wyniki/${p.exerciseId}`)}><span><b>{p.name}</b><small>{why(p)}</small></span><b>Wybierz ›</b></button>)}</div>}
    </section>
  )}</>;
}

/** Everything the app advises about the running plan right now. */
export function useHints() {
  const { ratios } = useRatios(), { s, now, results } = useInsight(), block = active(s), states = usePlateaus(), span = block ? planSpan(s.workouts, block, now) : null;
  const length = block && span ? proposal(block, span, results.find((r) => r.block.id === block.id), now) : null;
  // A plan worth prolonging is not one to leave.
  const x = block && length?.kind !== 'longer' ? focusShift(block, s.exercises, ratios, span, status(s.workouts, block, s.exercises, now).verdict, now) : null;
  // One question at a time: single exercises wait until tiredness is ruled out.
  const said = block && restAnswer(block, now), tired = said ? null : tiredHint(states);
  const ease = !!block && easing(s.blocks, now), light = block && !tired && said !== REST ? lightHint(s.workouts, s.blocks, states, now) : null;
  return { block, now, states, tired, ease, light, resting: said === REST, stuck: (tired || said === REST ? [] : stuckOnes(states)).map((p) => ({ p, hint: stuckHint(p) })), length, // Results that stopped may only mean tiredness; the end of the plan does not.
    shift: block && x && !tired && !(said === REST && x.why === 'stopped') ? shiftHint(x, ratios!.list, block) : null };
}
/** Most lifts stand at once. */
export function TiredCard({ full }: { /** With all the reasons. */ full?: boolean }) {
  const { block, tired, now } = useHints();
  if (!block || !tired) return null;
  const say = (answer: string) => save('blocks', answered(block, tired, answer, now));
  return (
    <section className="card standing">
      <h2>{tired.title}</h2>
      {full ? <ul className="reasons">{tired.why.map((x) => <li key={x}>{x}</li>)}</ul> : <p>{tired.why[0]}.</p>}
      <p>Zrób lżejszy tydzień. W ćwiczeniach, które stoją, ten sam ciężar i połowa serii. To, co rośnie, rób normalnie.</p>
      <div className="actions"><button type="button" className="primary" onClick={() => say(REST)}>{REST}</button><button type="button" className="ghost" onClick={() => say(NOT_TIRED)}>{NOT_TIRED}</button>{!full && <button type="button" className="ghost" onClick={() => go('postep/podpowiedzi')}>Dlaczego?</button>}</div>
    </section>
  );
}
/** A lighter week after long weeks at the limit: offered while things still grow, then recalled for as long as it lasts. */
export function LightCard({ full }: { full?: boolean }) {
  const { block, light, ease, now } = useHints();
  if (ease) return <section className="card standing"><h2>Lżejszy tydzień</h2><p>W każdym ćwiczeniu ten sam ciężar i połowa serii, a z 3 serii zrób 2. Potem wracasz do normalnych serii.</p></section>;
  if (!block || !light) return null;
  const say = (answer: string) => save('blocks', answered(block, light, answer, now));
  return (
    <section className="card standing">
      <h2>{light.title}</h2>
      {full ? <ul className="reasons">{light.why.map((x) => <li key={x}>{x}</li>)}</ul> : <p>{light.why[0]}.</p>}
      <p>Możesz zrobić jeden lżejszy tydzień: ten sam ciężar i połowa serii. Jeśli czujesz się dobrze, jedź dalej.</p>
      <div className="actions"><button type="button" className="primary" onClick={() => say(REST)}>{REST}</button><button type="button" className="ghost" onClick={() => say(GO_ON)}>{GO_ON}</button>{!full && <button type="button" className="ghost" onClick={() => go('postep/podpowiedzi')}>Dlaczego?</button>}</div>
    </section>
  );
}
/** Something else is the weak link now. Says so and leaves the rest to the user. */
export function ShiftCard() {
  const { block, shift, now } = useHints();
  if (!block || !shift) return null;
  return (
    <section className="card standing">
      <h2>{shift.title}</h2>
      <p>{shift.why[0]}. Obecny plan tego nie rozwija.</p>
      <div className="actions"><button type="button" className="primary" onClick={() => go('postep/podpowiedzi')}>Zobacz dlaczego</button><button type="button" className="ghost" onClick={() => save('blocks', answered({ ...block, stay: now }, shift, 'Zostaje obecny plan', now))}>Zostaję przy tym</button></div>
    </section>
  );
}

const MOST = 7;
/** The trainings one by one: up to the best one, and the weaker ones after it. */
function Bars({ p, hand }: { p: Plateau; hand: Hand }) {
  const from = Math.max(0, Math.min(p.sessions.length - MOST, p.best)), list = p.sessions.slice(from, from + MOST), bare = !p.sessions.some((s) => s.kg[hand]);
  const size = (s: Session) => { const r = s.reps[hand] ?? [0]; return bare ? r.reduce((a, b) => a + b, 0) / r.length : s.kg[hand] ?? 0; };
  const top = Math.max(...list.map(size)), low = Math.min(...list.map(size)), high = (v: number) => (top > low ? 40 + ((v - low) / (top - low)) * 60 : 100);
  return <div className="standbars" role="img" aria-label={list.map((s) => `${bare ? '' : `${fmt(s.kg[hand])} kg `}${repsText(s.reps[hand] ?? [0])}`).join(', ')}>{list.map((s, n) => (
    <div key={s.date + n} className={from + n === p.best ? 'best' : from + n > p.best ? 'after' : ''}><span><i style={{ height: `${high(size(s))}%` }}><b>{fmt(Math.round(size(s) * 10) / 10)}</b></i></span><small>{bare ? s.date.slice(8) + '.' + s.date.slice(5, 7) : repsText(s.reps[hand] ?? [0])}</small></div>))}</div>;
}

/** Under an exercise that stands: how it went and what can be done. */
export function PlateauPanel({ p }: { p: Plateau }) {
  const s = useStore(), b = active(s), [next, setNext] = useState<PlanItem | null>(null), [picking, setPicking] = useState(false), ex = s.exercises.find((e) => e.id === p.exerciseId);
  if (!b || !ex || p.state !== 'stuck') return null;
  const hand = p.hands[0], first = p.sessions[0], best = p.sessions[p.best], bare = !best.kg[hand], other = kinds(p.item, ex).find((m) => m !== methodOf(p.item.protocol));
  const take = (e: Exercise) => { const i = { ...p.item, exerciseId: e.id }; setPicking(false); setNext(typesOf(e).includes(i.protocol.type) ? i : switchMethod(i, kinds(i, e)[0] ?? methodsOf(e, i.protocol)[1] ?? methodOf(i.protocol))); };
  return (
    <div className="standpanel">
      <h3>Stoi: {why(p)}</h3>
      <p>{hand === 'P' ? 'Prawa, ' : ''}{protocolLabel(p.item.protocol)}{bare ? '' : `, kg i ${isTimed(p.item.protocol) ? 'sekundy' : 'powtórzenia'}`}</p>
      <Bars p={p} hand={hand} />
      {!bare && best.kg[hand] !== first.kg[hand] && <p>Od {kgText(first.kg, p.hands)} do {kgText(best.kg, p.hands)} kg w {plural(p.best + 1, 'trening', 'treningi', 'treningów')}.</p>}
      {p.path && p.path.of > 1 && <p>Apka przeszła już całą ścieżkę progresji ({p.path.of} z {p.path.of}), teraz Twój ruch.</p>}
      <div className="standpick">
        <button type="button" onClick={() => save('blocks', answered(hold(b, p, today()), stuckHint(p), 'Jeszcze 2 treningi bez zmian', today()))}><b>Jeszcze 2 treningi</b><small>Bez zmian, potem zapytam znowu</small></button>
        {other && <button type="button" onClick={() => setNext(switchMethod(p.item, other))}><b>Zmień powtórzenia</b><small>To samo ćwiczenie, inny rodzaj serii</small></button>}
        <button type="button" onClick={() => setPicking(true)}><b>Zamień ćwiczenie</b><small>Najlepiej na inne z tego samego kierunku</small></button>
      </div>
      {picking && <ExercisePicker find={s.exercises.some((e) => !e.archived && e.id !== ex.id && e.direction === ex.direction) ? ex.direction : ''} onClose={() => setPicking(false)} onPick={take} />}
      {next && <ChangeSheet p={p} start={next} onClose={() => setNext(null)} />}
    </div>
  );
}

function ChangeSheet({ p, start, onClose }: { p: Plateau; start: PlanItem; onClose: () => void }) {
  const s = useStore(), b = active(s)!, ex = s.exercises.find((e) => e.id === start.exerciseId)!, swap = ex.id !== p.exerciseId;
  const [next, setNext] = useState(start), [kg, setKg] = useState(() => newStart(p, start, ex));
  const same = variantKey(next) === variantKey(p.item), all = kinds(p.item, ex).filter((m) => swap || m !== methodOf(p.item.protocol));
  const pick = (m: string) => { const i = switchMethod(start, m); setNext(i); setKg(newStart(p, i, ex)); };
  return (
    <Sheet title={swap ? 'Zamień ćwiczenie' : 'Zmień powtórzenia'} onClose={onClose}>
      <div className="standswap">
        <div><small>Teraz</small>{swap && <span>{p.name}</span>}<b>{protocolLabel(p.item.protocol)}</b><span>{kgText(p.sessions.at(-1)!.kg, p.hands)} kg</span></div><i aria-hidden="true">→</i>
        <div><small>Od następnego treningu</small>{swap && <span>{ex.name}</span>}<b>{protocolLabel(next.protocol)}</b>{kg && <span>{kgText(kg, p.hands)} kg</span>}</div>
      </div>
      <div className="field"><span>Nowe serie</span><Chips label="Nowe serie" options={all.map((m) => [m, m] as const)} value={methodOf(next.protocol)} onChange={pick} /></div>
      {kg && <div className="field"><span>Ciężar na start (kg)</span><div className="grid2">{p.hands.map((h) => <Stepper key={h} label={`Start ${h}`} value={kg[h]} step={stepOf(next.progression, ex)} grid onChange={(n) => setKg({ ...kg, [h]: n })} />)}</div><small>{p.hands.length > 1 ? 'Prawa i lewa. ' : ''}Policzone z najlepszego treningu, z małym zapasem.</small></div>}
      <p className="muted">Zmieni się w każdej sesji, która ma to ćwiczenie. Dotychczasowe wyniki zostają w Sile i Historii.</p>
      <button type="button" className="primary wide" disabled={same} onClick={() => { save('blocks', answered(replaceIn(b, p, next, kg), stuckHint(p), `${swap ? `Zamiana na ${ex.name}` : 'Nowe serie'}, ${protocolLabel(next.protocol)}${kg ? `, ${kgText(kg, p.hands)}\u00a0kg` : ''}`, today())); onClose(); }}>Zmień w planie</button>
      <button type="button" className="ghost wide" onClick={onClose}>Anuluj</button>
    </Sheet>
  );
}
