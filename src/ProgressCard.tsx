import type { Block, Exercise, Hand, PerHand, PlanItem, Progression } from './types.ts';
import { adds, roleOf } from './analysis.ts';
import { fmt, fmtDate, handsOf, kindsOf, variantKey, maxAnywhere, maxHistory, nextKg, nextWorkout, onGrid, onPath, pickPreset, plural, progressionLabel, progressionName, progressionOf, protocolLabel, stepOf, topSecs, today, type MaxRef } from './logic.ts';
import { ifAllGoesWell, judge, likely, paceOf, placeOf, rules, ruleText, type Judged, type Pace, type Rule } from './outlook.ts';
import { ProgressionPicker } from './ProgressionPicker.tsx';
import { useState } from 'react';
import { useStore } from './store.ts';
import { Field, go, NumInput, Sheet, useWide } from './ui.tsx';

const tag = (h: Hand) => (h === 'B' ? '' : `${h} `);
const half = (n: number) => fmt(Math.round(n * 2 + 1e-9) / 2);
interface View extends Rule { g: Progression; kg: [Hand, number][]; paces: Pace[]; judged?: Judged; max: (MaxRef & { place: string }) | null; /** Exercises of the same direction that have a max, when this one has none. */ near: string[]; /** Place the weights come from. */ at: string }
/** Exercises that could grow but have no rule: they are listed too, so that this is the one place to choose it. */
interface Off { key: string; ids: string[]; item: PlanItem; ex: Exercise; days: number[] }
function useRules(block: Block): { list: View[]; still: string[]; off: Off[] } {
  const s = useStore(), now = today(), { list, still } = rules(block, s.exercises), off = new Map<string, Off>();
  block.days.forEach((d, n) => { if (!d.rest) for (const x of d.items) {
    const ex = s.exercises.find((e) => e.id === x.exerciseId), item = { ...x, role: roleOf(x, ex, block) }, key = variantKey(x);
    if (!ex || !adds(item.role) || !kindsOf(item, ex).length || progressionOf(item, ex).on) continue;
    const r = off.get(key) ?? { key, ids: [], item, ex, days: [] };
    r.ids.push(x.id); if (!r.days.includes(n)) r.days.push(n);
    off.set(key, r);
  } });
  return { off: [...off.values()], still: still.filter((n) => ![...off.values()].some((o) => o.ex.name === n)), list: list.map((was) => {
    const at = placeOf(s.workouts, was.ex, s.settings.lastLocation), on = onPath(s.workouts, nextWorkout(block.id, at, now), was.item, was.ex), r = { ...was, item: on.item, ex: on.ex ?? was.ex }, g = progressionOf(r.item, r.ex), n = nextKg(s.workouts, block, r.item, s.exercises, at, now), kg = handsOf(r.ex.twoHanded).flatMap((h): [Hand, number][] => (n?.[h] ? [[h, n[h]!]] : []));
    const max = maxAnywhere(s.workouts, r.ex, s.exercises, at, now), near = max ? [] : maxHistory(s.workouts, s.exercises).filter((x) => x.exerciseId !== r.ex.id && s.exercises.find((e) => e.id === x.exerciseId)?.direction === r.ex.direction).map((x) => `„${x.name}”`).slice(0, 2);
    const paces = kg.map(([h, k]) => paceOf(s.workouts, s.blocks, block, r, h, s.exercises, at, now, k, max?.kg[h])), grows = g.kind !== 'reps' && g.kind !== 'time' && !!progressionLabel(r.item, r.ex);
    return { ...r, g, kg, paces, max, near, at, ...(grows && kg.length ? { judged: judge(kg[0][1], r, paces[0]) } : {}) };
  }) };
}
const guess = (v: View, i: number, w: number) => likely(v.kg[i][1], v.item, v.g, v.ex, v.perWeek, w, v.paces[i]);
/** Never more than the rule itself gives. */
const ahead = (v: View, i: number, w: number, end: 'mid' | 'hi') => (end === 'mid' ? guess(v, i, w).kg : Math.max(guess(v, i, w).kg, Math.min(v.kg[i][1] * v.paces[i].at(w).hi, ifAllGoesWell(v.kg[i][1], v.item, v.g, v.ex, v.perWeek, w))));
/** Told as a weight that can be loaded. */
const load = (v: View, kg: number) => fmt(onGrid(kg, stepOf(v.g, v.ex)));
const real = (v: View, w: number, end: 'mid' | 'hi' = 'mid') => v.kg.map(([h], i) => `${tag(h)}${load(v, ahead(v, i, w, end))}`).join(' · ');
const ideal = (v: View, w: number) => (v.g.kind === 'feel' ? '' : v.kg.map(([h, kg]) => `${tag(h)}${load(v, ifAllGoesWell(kg, v.item, v.g, v.ex, v.perWeek, w))}`).join(' · '));

/** What the max is worth today. */
const maxNow = (v: View) => { const p = v.paces.filter((x) => x.why); return p.length ? `${p[0].why!.guess || v.max?.est ? 'ok. ' : ''}${v.paces.flatMap((x, i) => (x.why ? [`${tag(v.kg[i][0])}${fmt(Math.round(x.why.max * 10) / 10)}`] : [])).join(' · ')} kg` : ''; };
/** Step by step, where the realistic weight comes from. */
function RealWhy({ v }: { v: View }) {
  const p = v.item.protocol, reps = p.type === 'max' ? v.g.goal ?? 10 : v.g.top ?? p.repsMax ?? p.reps ?? 5, sets = p.type === 'iso' ? `${v.g.kind === 'hold' ? topSecs(v.g, p.secs ?? 10) : p.secs ?? 10} s trzymania` : plural(reps, 'powtórzeniu', 'powtórzeniach', 'powtórzeniach');
  return (
    <details className="realwhy"><summary>Skąd to?</summary><div>
      {v.kg.map(([h, kg], i) => {
        const { why, own } = v.paces[i], g8 = guess(v, i, 8), sure = kg * v.paces[i].at(8).mid, other = v.kg.find(([x]) => x !== h && v.max?.kg[x]);
        return why && (
          <div key={h} className="lines">
            {h !== 'B' && <b>{h === 'P' ? 'Prawa' : 'Lewa'}</b>}
            <div><span>Maks<small>{why.guess ? `nie ma go przy tym ćwiczeniu, szacuję z ${why.guess === 'start' ? 'ciężaru na start' : 'serii roboczych, więc to najmniej, ile masz'}${other ? `. Wpisany jest tylko dla ${other[0] === 'P' ? 'prawej' : 'lewej'}` : v.near.length ? `. Maks masz przy: ${v.near.join(', ')}, a to osobne ćwiczenie` : ''}` : `${v.max!.est ? `test ${fmt(v.max!.tested[h]!)} kg, ` : 'test '}${fmtDate(v.max!.date)}${v.max!.est ? ', poprawiony treningami od tego czasu' : ''}${v.ex.perLocation ? ` · ${v.max!.place}${v.max!.place !== v.at ? `. W miejscu ${v.at} nie ma maksa, więc biorę ten` : ''}` : ''}`}</small></span><b>{fmt(Math.round(why.max * 10) / 10)} kg</b></div>
            <div><span>Tyle on dziś pozwala przy {sets}<small>we wszystkich seriach, z {p.type === 'iso' ? '1 sekundą' : '1 powtórzeniem'} w zapasie</small></span><b>{half(why.allows)} kg</b></div>
            <div><span>Zaczynasz od<small>{Math.round((kg / why.max) * 100)}% maksa, {why.guess === 'sets' ? 'zapasu nie znam, pokaże go maks albo kolejne treningi' : why.allows - kg >= 0.25 ? `czyli masz ok. ${half(why.allows - kg)} kg zapasu` : 'czyli prawie bez zapasu'}</small></span><b>{fmt(kg)} kg</b></div>
            <div><span>Pewny poziom za 8 tygodni<small>{own && !why.byRoom ? (why.stands ? 'te serie na razie stoją, więc tylko tyle' : 'z tempa Twoich treningów w tych seriach') : `${half(why.byRoom ? why.allows : kg)} kg i typowy przyrost siły${v.item.role === 'maintain' ? ', na utrzymaniu liczony w połowie, bo serii jest mało' : ''}; po kilku treningach policzę z Twoich`}</small></span><b>{half(sure)} kg</b></div>
            <div><span>Udane dokładania<small>{ruleText(v.g, v.item.protocol)}. Do pewnego poziomu uda się każde, powyżej coraz rzadziej</small></span><b>ok. {Math.round(g8.done)} z {g8.tries}</b></div>
            {g8.first && <div><span>Pierwsze dołożenie</span><b>za ok. {plural(g8.first, 'tydzień', 'tygodnie', 'tygodni')}</b></div>}
            <div><span>Realnie za 8 tygodni<small>w dobrym wypadku do {load(v, ahead(v, i, 8, 'hi'))} kg</small></span><b>ok. {load(v, g8.kg)} kg</b></div>
          </div>
        );
      })}
    </div></details>
  );
}

/** All rules of adding weight in one place, with where they lead. */
export function ProgressCard({ block, onOpen, onStart }: { block: Block; onOpen: (ids: string[]) => void; /** Asks for the first weight. */ onStart: (ids: string[]) => void }) {
  const { list, still, off } = useRules(block), wide = useWide();
  if (!list.length && !still.length && !off.length) return null;
  // Before the first max there is no weight to tell anything about.
  const known = list.some((v) => v.kg.length);
  return (
    <section className={`card progresses ${known ? '' : 'bare'}`}>
      <div className="head"><h2>Progresja</h2><button type="button" onClick={() => go('metody/progresje')}>Ścieżki progresji ›</button></div>
      <p className="muted">Kiedy i o ile rośnie ciężar. Jedna zasada działa we wszystkich sesjach z tymi samymi seriami. Automatyczną prowadzi apka: gdy przestaje działać, sama przechodzi do następnej ze ścieżki. Dotknij, żeby wybrać inną.</p>
      {list.length > 0 && <div className="ptable">
        <div className="phead"><span>Ćwiczenie</span><span>Zasada</span>{wide && known && <span className="r">Maks teraz</span>}<span className="r">Najbliższy raz</span>{known && <><span className="r">Za 8 tyg., gdy każda sesja się uda</span><span className="r">Za 8 tyg. realnie</span></>}</div>
        {list.map((v) => (
          <div key={v.key}>
            <span><b>{v.ex.name}</b><small>{protocolLabel(v.item.protocol)} · sesje: {v.days.map((d) => d + 1).join(', ')}</small>{!wide && maxNow(v) && <small className="maxnow">Maks teraz: <b>{maxNow(v)}</b>{v.max && v.ex.perLocation && v.max.place !== v.at && ` (${v.max.place})`}</small>}</span>
            <span><button type="button" className="rule" aria-label={`Progresja: ${v.ex.name}`} onClick={() => onOpen(v.ids)}>{progressionName(v.item, v.ex)} ✎<small>{progressionLabel(v.item, v.ex) ? `${v.g.path ? 'teraz ' : ''}${ruleText(v.g, v.item.protocol)}` : 'brak celu powtórzeń'}</small></button></span>
            {wide && known && <span className="r">{maxNow(v) || '–'}</span>}
            {!v.kg.length ? <span className="r"><button type="button" className="rule" onClick={() => onStart(v.ids)}>Podaj ciężar</button></span> : <><span className="r"><i>Najbliższy raz</i>{`${v.kg.map(([h, n]) => `${tag(h)}${fmt(n)}`).join(' · ')} kg`}</span>
            <span className="r"><i>Za 8 tyg., gdy każda sesja się uda</i><span>{v.judged ? (ideal(v, 8) ? `${ideal(v, 8)} kg` : 'zależy od zapasu') : '–'}{v.judged?.week && <small>mało realne, stanie po ok. {v.judged.week} tyg.</small>}</span></span>
            <span className="r"><i>Za 8 tyg. realnie</i><b>{v.judged ? `ok. ${real(v, 8)} kg` : '–'}{v.judged && real(v, 8, 'hi') !== real(v, 8) && <small>najwyżej {real(v, 8, 'hi')} kg</small>}</b></span>{v.judged && <RealWhy v={v} />}</>}
          </div>
        ))}
      </div>}
      {off.length > 0 && <div className="ptable off">{off.map((v) => (
        <div key={v.key}>
          <span><b>{v.ex.name}</b><small>{protocolLabel(v.item.protocol)} · sesje: {v.days.map((d) => d + 1).join(', ')}</small></span>
          <span><button type="button" className="rule" aria-label={`Progresja: ${v.ex.name}`} onClick={() => onOpen(v.ids)}>Bez progresji ✎<small>nic nie rośnie samo</small></button></span>
        </div>
      ))}</div>}
      {!known && list.length > 0 && <small className="muted">Gdy podasz ciężar, dopiszesz maks albo zrobisz pierwszy trening, zobaczysz tu też, dokąd zasada doprowadzi za 8 tygodni.</small>}
      {still.length > 0 && <small className="muted">Bez dokładania: {still.join(', ')}. To rehab albo serie, które tylko odhaczasz.</small>}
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
