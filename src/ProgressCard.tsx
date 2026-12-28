import type { Block, Exercise, Hand, PlanItem, Progression } from './types.ts';
import { fmt, handsOf, nextKg, progressionLabel, progressionOf, protocolLabel, today } from './logic.ts';
import { ifAllGoesWell, judge, paceOf, rules, ruleText, type Judged, type Pace, type Rule } from './outlook.ts';
import { ProgressionFields } from './ProgressionFields.tsx';
import { useStore } from './store.ts';
import { go, Sheet } from './ui.tsx';

const tag = (h: Hand) => (h === 'B' ? '' : `${h} `);
const half = (n: number) => fmt(Math.round(n * 2) / 2);
interface View extends Rule { g: Progression; kg: [Hand, number][]; paces: Pace[]; judged?: Judged }
function useRules(block: Block): { list: View[]; still: string[] } {
  const s = useStore(), now = today(), at = s.settings.lastLocation, { list, still } = rules(block, s.exercises);
  return { still, list: list.map((r) => {
    const g = progressionOf(r.item, r.ex), n = nextKg(s.workouts, block, r.item, s.exercises, at, now), kg = handsOf(r.ex.twoHanded).flatMap((h): [Hand, number][] => (n?.[h] ? [[h, n[h]!]] : []));
    const paces = kg.map(([h]) => paceOf(s.workouts, s.blocks, block, r, h, s.exercises, at, now)), grows = g.kind !== 'reps' && g.kind !== 'time' && !!progressionLabel(r.item, r.ex);
    return { ...r, g, kg, paces, ...(grows && kg.length ? { judged: judge(kg[0][1], r, paces[0]) } : {}) };
  }) };
}
const real = (v: View, w: number) => v.kg.map(([h, kg], i) => `${tag(h)}${half(kg * v.paces[i].at(w).mid)}`).join(' · ');
const ideal = (v: View, w: number) => (v.g.kind === 'feel' ? '' : v.kg.map(([h, kg]) => `${tag(h)}${half(ifAllGoesWell(kg, v.item, v.g, v.ex, v.perWeek, w))}`).join(' · '));

/** All rules of adding weight in one place, with where they lead. */
export function ProgressCard({ block, onOpen }: { block: Block; onOpen: (ids: string[]) => void }) {
  const { list, still } = useRules(block);
  if (!list.length && !still.length) return null;
  // Before the first max there is no weight to tell anything about.
  const known = list.some((v) => v.kg.length);
  return (
    <section className={`card progresses ${known ? '' : 'bare'}`}>
      <div className="head"><h2>Progresja</h2><button type="button" onClick={() => go('ustawienia/rodzaje')}>Zasady ogólne ›</button></div>
      <p className="muted">Kiedy i o ile rośnie ciężar. Dotknij zasady, żeby ją zmienić.</p>
      {list.length > 0 && <div className="ptable">
        <div className="phead"><span>Ćwiczenie</span><span>Zasada</span>{known && <><span>Najbliższy raz</span><span>Za 8 tyg., gdy każda sesja się uda</span><span>Za 8 tyg. realnie</span></>}</div>
        {list.map((v) => (
          <div key={v.key}>
            <span><b>{v.ex.name}</b><small>{protocolLabel(v.item.protocol)} · sesje: {v.days.map((d) => d + 1).join(', ')}</small></span>
            <span><button type="button" className="rule" aria-label={`Progresja: ${v.ex.name}`} onClick={() => onOpen(v.ids)}>{progressionLabel(v.item, v.ex) ? ruleText(v.g, v.item.protocol) : 'Podaj cel powtórzeń'} ✎</button></span>
            {known && <>{!v.kg.length ? <span><small>brak ciężaru: zrób test maksa albo podaj start</small></span> : <><span><i>Najbliższy raz</i>{`${v.kg.map(([h, n]) => `${tag(h)}${fmt(n)}`).join(' · ')} kg`}</span>
            <span><i>Za 8 tyg., gdy każda sesja się uda</i><span>{v.judged ? (ideal(v, 8) ? `${ideal(v, 8)} kg` : 'zależy od zapasu') : '–'}{v.judged?.week && <small>mało realne, stanie po ok. {v.judged.week} tyg.</small>}</span></span>
            <span><i>Za 8 tyg. realnie</i><b>{v.judged ? `ok. ${real(v, 8)} kg` : '–'}</b></span></>}</>}
          </div>
        ))}
      </div>}
      {!known && list.length > 0 && <small className="muted">Gdy zrobisz test maksa albo pierwszy trening, zobaczysz tu też, dokąd zasada doprowadzi za 8 tygodni.</small>}
      {still.length > 0 && <small className="muted">Bez dokładania: {still.join(', ')}. Żeby ciężar rósł, zmień rolę na „Progres” albo „Hipertrofia”.</small>}
      {list.some((v) => v.judged) && <small className="muted">„Realnie” liczę z Twoich wyników w tych seriach. Gdy ich brakuje, przyjmuję ok. 5% na 8 tygodni.</small>}
    </section>
  );
}

/** The rule of one exercise, for all sessions that share it. */
export function ProgressSheet({ block, ids, onChange, onClose }: { block: Block; ids: string[]; onChange: (fn: (i: PlanItem) => PlanItem) => void; onClose: () => void }) {
  const { exercises } = useStore(), v = useRules(block).list.find((r) => r.ids.some((id) => ids.includes(id)));
  const item = v?.item ?? block.days.flatMap((d) => d.items).find((i) => ids.includes(i.id)), ex: Exercise | undefined = exercises.find((e) => e.id === item?.exerciseId);
  if (!item || !ex) return null;
  const days = block.days.flatMap((d, i) => (d.items.some((x) => ids.includes(x.id)) ? [i + 1] : [])), own = !!item.progression;
  const j = v?.judged, better = j?.better;
  return (
    <Sheet title={ex.name} onClose={onClose}>
      <p className="muted">{protocolLabel(item.protocol)} · sesje: {days.join(', ')} · {own ? 'własna zasada tego ćwiczenia' : 'zasada ogólna z ustawień'}</p>
      {own ? <button type="button" className="ghost" onClick={() => onChange(({ progression: _, ...i }) => i)}>Wróć do zasady ogólnej</button> : <button type="button" className="ghost" onClick={() => go('ustawienia/rodzaje')}>Zmień zasadę dla wszystkich ›</button>}
      <ProgressionFields item={item} ex={ex} kg={v?.kg[0]?.[1]} onChange={(next) => onChange((i) => ({ ...i, protocol: { ...i.protocol, repsMax: next.protocol.repsMax }, progression: next.progression }))} />
      {v && j && <>
        <h2>Dokąd to prowadzi</h2>
        <table className="data"><thead><tr><th>Za</th><th>Gdy każda sesja się uda</th><th>Realnie</th></tr></thead>
          <tbody>{[4, 8, 12].map((w) => <tr key={w}><td>{w} tyg.</td><td>{ideal(v, w) ? `${ideal(v, w)} kg` : 'zależy od zapasu'}</td><td><b>{real(v, w)} kg</b></td></tr>)}</tbody></table>
        <p className="notice">{j.text}.{better && <> Lepiej: {ruleText(better, item.protocol)}. <button type="button" className="ghost" onClick={() => onChange((i) => ({ ...i, progression: better }))}>Ustaw tak</button></>}</p>
      </>}
      <button type="button" className="primary wide" onClick={onClose}>Gotowe</button>
    </Sheet>
  );
}
