import type { Block, Exercise, Hand, PerHand, PlanItem, Progression } from './types.ts';
import { fmt, handsOf, maxFor, nextKg, pickPreset, progressionLabel, progressionName, progressionOf, protocolLabel, today } from './logic.ts';
import { ifAllGoesWell, judge, paceOf, placeOf, rules, ruleText, type Judged, type Pace, type Rule } from './outlook.ts';
import { ProgressionPicker } from './ProgressionPicker.tsx';
import { useState } from 'react';
import { useStore } from './store.ts';
import { Field, go, NumInput, Sheet } from './ui.tsx';

const tag = (h: Hand) => (h === 'B' ? '' : `${h} `);
const half = (n: number) => fmt(Math.round(n * 2) / 2);
interface View extends Rule { g: Progression; kg: [Hand, number][]; paces: Pace[]; judged?: Judged }
function useRules(block: Block): { list: View[]; still: string[] } {
  const s = useStore(), now = today(), { list, still } = rules(block, s.exercises);
  return { still, list: list.map((r) => {
    const at = placeOf(s.workouts, r.ex, s.settings.lastLocation), g = progressionOf(r.item, r.ex), n = nextKg(s.workouts, block, r.item, s.exercises, at, now), kg = handsOf(r.ex.twoHanded).flatMap((h): [Hand, number][] => (n?.[h] ? [[h, n[h]!]] : []));
    const max = maxFor(s.workouts, r.ex, s.exercises, at, now);
    const paces = kg.map(([h, k]) => paceOf(s.workouts, s.blocks, block, r, h, s.exercises, at, now, k, max?.kg[h])), grows = g.kind !== 'reps' && g.kind !== 'time' && !!progressionLabel(r.item, r.ex);
    return { ...r, g, kg, paces, ...(grows && kg.length ? { judged: judge(kg[0][1], r, paces[0]) } : {}) };
  }) };
}
const real = (v: View, w: number) => v.kg.map(([h, kg], i) => {
  const n = kg * v.paces[i].at(w).mid;
  // Never more than the rule itself gives.
  return `${tag(h)}${half(v.g.kind === 'feel' ? n : Math.min(n, ifAllGoesWell(kg, v.item, v.g, v.ex, v.perWeek, w)))}`;
}).join(' · ');
const ideal = (v: View, w: number) => (v.g.kind === 'feel' ? '' : v.kg.map(([h, kg]) => `${tag(h)}${half(ifAllGoesWell(kg, v.item, v.g, v.ex, v.perWeek, w))}`).join(' · '));

/** All rules of adding weight in one place, with where they lead. */
export function ProgressCard({ block, onOpen, onStart }: { block: Block; onOpen: (ids: string[]) => void; /** Asks for the first weight. */ onStart: (ids: string[]) => void }) {
  const { list, still } = useRules(block);
  if (!list.length && !still.length) return null;
  // Before the first max there is no weight to tell anything about.
  const known = list.some((v) => v.kg.length);
  return (
    <section className={`card progresses ${known ? '' : 'bare'}`}>
      <div className="head"><h2>Progresja</h2><button type="button" onClick={() => go('ustawienia/progresje')}>Lista progresji ›</button></div>
      <p className="muted">Kiedy i o ile rośnie ciężar. Dotknij zasady, żeby wybrać inną.</p>
      {list.length > 0 && <div className="ptable">
        <div className="phead"><span>Ćwiczenie</span><span>Zasada</span><span>Najbliższy raz</span>{known && <><span>Za 8 tyg., gdy każda sesja się uda</span><span>Za 8 tyg. realnie</span></>}</div>
        {list.map((v) => (
          <div key={v.key}>
            <span><b>{v.ex.name}</b><small>{protocolLabel(v.item.protocol)} · sesje: {v.days.map((d) => d + 1).join(', ')}</small></span>
            <span><button type="button" className="rule" aria-label={`Progresja: ${v.ex.name}`} onClick={() => onOpen(v.ids)}>{progressionName(v.item, v.ex)} ✎<small>{progressionLabel(v.item, v.ex) ? ruleText(v.g, v.item.protocol) : 'brak celu powtórzeń'}</small></button></span>
            {!v.kg.length ? <span><button type="button" className="rule" onClick={() => onStart(v.ids)}>Podaj ciężar</button></span> : <><span><i>Najbliższy raz</i>{`${v.kg.map(([h, n]) => `${tag(h)}${fmt(n)}`).join(' · ')} kg`}</span>
            <span><i>Za 8 tyg., gdy każda sesja się uda</i><span>{v.judged ? (ideal(v, 8) ? `${ideal(v, 8)} kg` : 'zależy od zapasu') : '–'}{v.judged?.week && <small>mało realne, stanie po ok. {v.judged.week} tyg.</small>}</span></span>
            <span><i>Za 8 tyg. realnie</i><b>{v.judged ? `ok. ${real(v, 8)} kg` : '–'}</b></span></>}
          </div>
        ))}
      </div>}
      {!known && list.length > 0 && <small className="muted">Gdy podasz ciężar, dopiszesz maks albo zrobisz pierwszy trening, zobaczysz tu też, dokąd zasada doprowadzi za 8 tygodni.</small>}
      {still.length > 0 && <small className="muted">Bez dokładania: {still.join(', ')}. Żeby ciężar rósł, zmień rolę na „Progres” albo „Hipertrofia”.</small>}
      {list.some((v) => v.judged) && <small className="muted">„Realnie” liczę z Twoich wyników i maksa. Jeśli zaczynasz dużo poniżej tego, na co pozwala maks, ciężar rośnie najpierw szybko, a potem już tylko w tempie maksa. Gdy nie ma maksa z tego ćwiczenia, szacuję go z ciężaru na start; po dopisaniu maksa prognoza będzie dokładniejsza.</small>}
    </section>
  );
}

/** Only the first weight, nothing else. */
export function StartSheet({ ex, start, onSave, onClose }: { ex: Exercise; start?: PerHand; onSave: (kg: PerHand) => void; onClose: () => void }) {
  const [kg, setKg] = useState<PerHand>(start ?? {}), hands = handsOf(ex.twoHanded);
  return (
    <Sheet title={ex.name} onClose={onClose}>
      <p className="muted">Ile kg na pierwszy raz? Potem ciężar prowadzi progresja.</p>
      <div className="grid2">{hands.map((h) => <Field key={h} label={`${{ P: 'Prawa', L: 'Lewa', B: 'Oburącz' }[h]} (kg)`}><NumInput label={`Start ${h}`} value={kg[h]} placeholder="–" onChange={(n) => setKg({ ...kg, [h]: n })} /></Field>)}</div>
      <button type="button" className="primary wide" disabled={!hands.some((h) => kg[h])} onClick={() => { onSave(kg); onClose(); }}>Zapisz</button>
    </Sheet>
  );
}

/** The rule of one exercise, for all sessions that share it. */
export function ProgressSheet({ block, ids, onChange, onClose }: { block: Block; ids: string[]; onChange: (fn: (i: PlanItem) => PlanItem) => void; onClose: () => void }) {
  const { exercises } = useStore(), v = useRules(block).list.find((r) => r.ids.some((id) => ids.includes(id)));
  const item = v?.item ?? block.days.flatMap((d) => d.items).find((i) => ids.includes(i.id)), ex: Exercise | undefined = exercises.find((e) => e.id === item?.exerciseId);
  if (!item || !ex) return null;
  const days = block.days.flatMap((d, i) => (d.items.some((x) => ids.includes(x.id)) ? [i + 1] : []));
  const j = v?.judged, better = j?.better;
  return (
    <Sheet title={ex.name} onClose={onClose}>
      <p className="muted">{protocolLabel(item.protocol)} · sesje: {days.join(', ')}</p>
      <ProgressionPicker item={item} ex={ex} onChange={(next) => onChange((i) => { const { progression: _, ...rest } = i; return { ...rest, protocol: { ...i.protocol, repsMax: next.protocol.repsMax }, ...(next.progression ? { progression: next.progression } : {}) }; })} />
      {v && j && <>
        <h2>Dokąd to prowadzi</h2>
        <table className="data"><thead><tr><th>Za</th><th>Gdy każda sesja się uda</th><th>Realnie</th></tr></thead>
          <tbody>{[4, 8, 12].map((w) => <tr key={w}><td>{w} tyg.</td><td>{ideal(v, w) ? `${ideal(v, w)} kg` : 'zależy od zapasu'}</td><td><b>{real(v, w)} kg</b></td></tr>)}</tbody></table>
        <p className="notice">{j.text}.{better && <> Wolniejsza z listy: „{better.name}”. <button type="button" className="ghost" onClick={() => onChange((i) => pickPreset({ ...i, role: item.role }, better.id, ex))}>Ustaw tak</button></>}</p>
      </>}
      <button type="button" className="primary wide" onClick={onClose}>Gotowe</button>
    </Sheet>
  );
}
