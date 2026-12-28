import type { Block, Exercise, Hand, PerHand, PlanItem, Progression } from './types.ts';
import { TYPICAL_GAIN } from './forecast.ts';
import { fmt, fmtDate, handsOf, maxFor, nextKg, pickPreset, plural, progressionLabel, progressionName, progressionOf, protocolLabel, today, type MaxRef } from './logic.ts';
import { ifAllGoesWell, judge, paceOf, placeOf, rules, ruleText, type Judged, type Pace, type Rule } from './outlook.ts';
import { ProgressionPicker } from './ProgressionPicker.tsx';
import { useState } from 'react';
import { useStore } from './store.ts';
import { Field, go, NumInput, Sheet } from './ui.tsx';

const tag = (h: Hand) => (h === 'B' ? '' : `${h} `);
const half = (n: number) => fmt(Math.round(n * 2 + 1e-9) / 2);
interface View extends Rule { g: Progression; kg: [Hand, number][]; paces: Pace[]; judged?: Judged; max: MaxRef | null; /** Place the weights come from. */ at: string }
function useRules(block: Block): { list: View[]; still: string[] } {
  const s = useStore(), now = today(), { list, still } = rules(block, s.exercises);
  return { still, list: list.map((r) => {
    const at = placeOf(s.workouts, r.ex, s.settings.lastLocation), g = progressionOf(r.item, r.ex), n = nextKg(s.workouts, block, r.item, s.exercises, at, now), kg = handsOf(r.ex.twoHanded).flatMap((h): [Hand, number][] => (n?.[h] ? [[h, n[h]!]] : []));
    const max = maxFor(s.workouts, r.ex, s.exercises, at, now);
    const paces = kg.map(([h, k]) => paceOf(s.workouts, s.blocks, block, r, h, s.exercises, at, now, k, max?.kg[h])), grows = g.kind !== 'reps' && g.kind !== 'time' && !!progressionLabel(r.item, r.ex);
    return { ...r, g, kg, paces, max, at, ...(grows && kg.length ? { judged: judge(kg[0][1], r, paces[0]) } : {}) };
  }) };
}
/** Never more than the rule itself gives. */
const ahead = (v: View, i: number, w: number, end: 'mid' | 'hi') => { const kg = v.kg[i][1], n = kg * v.paces[i].at(w)[end]; return v.g.kind === 'feel' ? n : Math.min(n, ifAllGoesWell(kg, v.item, v.g, v.ex, v.perWeek, w)); };
const real = (v: View, w: number, end: 'mid' | 'hi' = 'mid') => v.kg.map(([h], i) => `${tag(h)}${half(ahead(v, i, w, end))}`).join(' · ');
const ideal = (v: View, w: number) => (v.g.kind === 'feel' ? '' : v.kg.map(([h, kg]) => `${tag(h)}${half(ifAllGoesWell(kg, v.item, v.g, v.ex, v.perWeek, w))}`).join(' · '));

/** What the max is worth today. */
const maxNow = (v: View) => { const p = v.paces.filter((x) => x.why); return p.length ? `${p[0].why!.guess || v.max?.est ? 'ok. ' : ''}${v.paces.flatMap((x, i) => (x.why ? [`${tag(v.kg[i][0])}${fmt(Math.round(x.why.max * 10) / 10)}`] : [])).join(' · ')} kg` : ''; };
/** Step by step, where the realistic weight comes from. */
function RealWhy({ v }: { v: View }) {
  const p = v.item.protocol, reps = p.type === 'max' ? v.g.goal ?? 10 : p.repsMax ?? p.reps ?? 5, sets = p.type === 'iso' ? `${p.secs ?? 10} s trzymania` : plural(reps, 'powtórzeniu', 'powtórzeniach', 'powtórzeniach'), pct = (n: number) => `${fmt(Math.round(n * 1000) / 10)}%`;
  return (
    <details className="realwhy"><summary>Skąd to?</summary><div>
      {v.kg.map(([h, kg], i) => {
        const { why, own } = v.paces[i], mid = ahead(v, i, 8, 'mid'), rule = v.g.kind === 'feel' ? null : ifAllGoesWell(kg, v.item, v.g, v.ex, v.perWeek, 8), first = !!why?.byRoom, held = rule != null && rule <= mid + 0.01;
        return why && (
          <div key={h} className="lines">
            {h !== 'B' && <b>{h === 'P' ? 'Prawa' : 'Lewa'}</b>}
            <div><span>Maks<small>{why.guess ? `nie ma go przy tym ćwiczeniu, szacuję z ${why.guess === 'start' ? 'ciężaru na start' : 'serii roboczych'}` : `${v.max!.est ? `test ${fmt(v.max!.tested[h]!)} kg, ` : 'test '}${fmtDate(v.max!.date)}${v.max!.est ? ', poprawiony treningami od tego czasu' : ''}${v.ex.perLocation ? ` · ${v.at}` : ''}`}</small></span><b>{fmt(Math.round(why.max * 10) / 10)} kg</b></div>
            <div><span>Tyle on dziś pozwala przy {sets}<small>we wszystkich seriach, z {p.type === 'iso' ? '1 sekundą' : '1 powtórzeniem'} w zapasie</small></span><b>{half(why.allows)} kg</b></div>
            <div><span>Zaczynasz od<small>{Math.round((kg / why.max) * 100)}% maksa, {why.allows - kg >= 0.25 ? `czyli masz ok. ${half(why.allows - kg)} kg zapasu` : 'czyli bez zapasu: ciężar urośnie tylko razem z siłą'}</small></span><b>{fmt(kg)} kg</b></div>
            <div><span>Przyrost siły w 8 tygodni<small>{first ? 'typowy przyrost maksa' : own ? why.stands ? 'z Twoich treningów: te serie na razie stoją' : 'z Twoich treningów w tych seriach' : 'typowy, bo mam jeszcze za mało Twoich treningów w tych seriach'}</small></span><b>+{pct(Math.max(0, first ? TYPICAL_GAIN : why.grows))}</b></div>
            <div><span>Realnie za 8 tygodni<small>{held ? 'tyle daje sama zasada, szybciej nie dokładasz' : `${half(first ? why.allows : kg)} kg i do tego przyrost; w dobrym wypadku do ${half(ahead(v, i, 8, 'hi'))} kg`}</small></span><b>ok. {half(mid)} kg</b></div>
          </div>
        );
      })}
    </div></details>
  );
}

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
            <span><b>{v.ex.name}</b><small>{protocolLabel(v.item.protocol)} · sesje: {v.days.map((d) => d + 1).join(', ')}</small>{maxNow(v) && <small className="maxnow">Maks teraz: <b>{maxNow(v)}</b></small>}</span>
            <span><button type="button" className="rule" aria-label={`Progresja: ${v.ex.name}`} onClick={() => onOpen(v.ids)}>{progressionName(v.item, v.ex)} ✎<small>{progressionLabel(v.item, v.ex) ? ruleText(v.g, v.item.protocol) : 'brak celu powtórzeń'}</small></button></span>
            {!v.kg.length ? <span><button type="button" className="rule" onClick={() => onStart(v.ids)}>Podaj ciężar</button></span> : <><span><i>Najbliższy raz</i>{`${v.kg.map(([h, n]) => `${tag(h)}${fmt(n)}`).join(' · ')} kg`}</span>
            <span><i>Za 8 tyg., gdy każda sesja się uda</i><span>{v.judged ? (ideal(v, 8) ? `${ideal(v, 8)} kg` : 'zależy od zapasu') : '–'}{v.judged?.week && <small>mało realne, stanie po ok. {v.judged.week} tyg.</small>}</span></span>
            <span><i>Za 8 tyg. realnie</i><b>{v.judged ? `ok. ${real(v, 8)} kg` : '–'}{v.judged && real(v, 8, 'hi') !== real(v, 8) && <small>najwyżej {real(v, 8, 'hi')} kg</small>}</b></span>{v.judged && <RealWhy v={v} />}</>}
          </div>
        ))}
      </div>}
      {!known && list.length > 0 && <small className="muted">Gdy podasz ciężar, dopiszesz maks albo zrobisz pierwszy trening, zobaczysz tu też, dokąd zasada doprowadzi za 8 tygodni.</small>}
      {still.length > 0 && <small className="muted">Bez dokładania: {still.join(', ')}. Żeby ciężar rósł, zmień rolę na „Progres” albo „Hipertrofia”.</small>}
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
        <RealWhy v={v} />
      </>}
      <button type="button" className="primary wide" onClick={onClose}>Gotowe</button>
    </Sheet>
  );
}
