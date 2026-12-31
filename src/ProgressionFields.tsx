import type { PlanItem, Progression, ProgressionKind } from './types.ts';
import { addKg, DEFAULT_PCT, secsBy, lowSecs, topSecs, topSets, fmt, KIND_NAME, protocolLabel, setKind, stepOf } from './logic.ts';
import { fewer } from './methods.ts';
import { Check, Chips, Field, NumInput } from './ui.tsx';

/** Sets on which the rule is explained. */
const sample = (g: Progression): PlanItem => ({ id: '', exerciseId: '', restSec: 0, optional: false, note: '', protocol: g.kind === 'time' || g.kind === 'hold' ? { type: 'iso', sets: 3, reps: null, repsMax: null, secs: 10 } : { type: 'reps', sets: 3, reps: g.kind === 'double' ? 8 : 5, repsMax: g.kind === 'double' ? 12 : null, secs: null } });
const HINT: Record<ProgressionKind, string> = {
  weight: 'Osiągasz powtórzenia (albo czas) we wszystkich seriach: następnym razem więcej kilogramów.', sets: 'Co udaną sesję jedna seria więcej. Po dojściu do celu serie wracają, a ciężar rośnie.', hold: 'Co udaną sesję trzymasz trochę dłużej. Po dojściu do celu czas wraca, a ciężar rośnie.', double: 'Najpierw dochodzisz do górnej liczby powtórzeń, dopiero potem rośnie ciężar.',
  heavy: 'Większy ciężar po mniej powtórzeń, np. 3/3/3, i tym samym ciężarem z powrotem do 5/5/5. Potem znowu ciężej. To krok ścieżki, przy ćwiczeniu się go nie wybiera.',
  feel: 'Po ćwiczeniu zaznaczasz, ile zostało zapasu, i od tego zależy ciężar.', reps: 'Ciężar stoi, rośnie liczba powtórzeń.', time: 'Ciężar stoi, trzymasz coraz dłużej.',
};
/** What a progression on the list does. */
export function ProgressionFields({ rule: g, onChange }: { rule: Progression; onChange: (g: Progression) => void }) {
  const item = sample(g), p = item.protocol, ex = undefined, unit = g.kind === 'reps' ? 'powt.' : g.kind === 'time' ? 's' : 'kg';
  const setG = (patch: Partial<Progression>) => onChange({ ...g, ...patch }), int = (n: number | null) => (n == null ? null : Math.round(n));
  const from = 40, to = fmt(from + addKg(from, g, ex)), often = g.sessions > 1 ? ` ${g.sessions} razy z rzędu` : '';
  const goal = g.kind === 'double' ? `${p.sets}×${p.repsMax ?? '?'}` : protocolLabel(p);
  return (
    <>
      <div className="field"><span>Co rośnie</span><Chips label="Progresja" options={(Object.keys(KIND_NAME) as ProgressionKind[]).map((k) => [k, KIND_NAME[k]] as const)} value={g.kind ?? 'weight'} onChange={(k) => onChange({ ...setKind({ ...item, progression: g }, k).progression!, ...(k === 'weight' ? { goal: 10 } : {}) })} />
        <small>{HINT[g.kind ?? 'weight']}</small></div>
      {g.on && (
        <div className="grid2">
          {unit === 'kg' && <Field label="Dokładaj w"><select value={g.pct ? 'pct' : 'kg'} onChange={(e) => setG({ pct: e.target.value === 'pct' ? DEFAULT_PCT : null })}><option value="pct">% ciężaru</option><option value="kg">kg</option></select></Field>}
          {unit === 'kg' && g.pct ? <Field label="Dołóż (%)"><NumInput label="Dołóż %" value={g.pct} onChange={(n) => n && setG({ pct: n })} /></Field>
            : <Field label={`Dołóż (${unit})`}><NumInput label={`Dołóż ${unit}`} value={g.step} onChange={(n) => n && setG({ step: unit === 'kg' ? n : Math.max(1, Math.round(n)) })} /></Field>}
          {unit === 'kg' && g.pct ? <Field label="Zaokrąglaj do (kg)" hint="Tyle da się dołożyć na sprzęcie, np. stos co 5"><NumInput label="Zaokrąglaj do" value={stepOf(g, ex)} onChange={(n) => n && setG({ round: n })} /></Field> : null}
          {g.kind !== 'feel' && <Field label="Po ilu udanych sesjach"><NumInput label="Udane sesje" value={g.sessions} onChange={(n) => n && setG({ sessions: Math.max(1, Math.round(n)) })} /></Field>}
          {g.kind === 'sets' && <Field label="Do ilu serii"><NumInput label="Do ilu serii" value={topSets(g, p.sets)} onChange={(n) => n && setG({ goal: Math.min(20, Math.max(p.sets, Math.round(n))) })} /></Field>}
          {g.kind === 'heavy' && <Field label="Zaczyna od ilu powtórzeń mniej"><NumInput label="O ile mniej powtórzeń" value={g.by ?? 2} onChange={(n) => n && setG({ by: Math.min(6, Math.max(1, Math.round(n))) })} /></Field>}
          {g.kind === 'hold' && <Field label="Dokładaj czas po (s)"><NumInput label="Dokładaj sekund" value={secsBy(g)} onChange={(n) => n && setG({ by: Math.max(1, Math.round(n)) })} /></Field>}
          {g.kind === 'hold' && <Field label="Do ilu sekund"><NumInput label="Do ilu sekund" value={topSecs(g, p.secs ?? 10)} onChange={(n) => n && setG({ goal: Math.min(600, Math.round(n)) })} /></Field>}
          {g.kind === 'weight' && <Field label="Serie MAX: od ilu powt."><NumInput label="Cel powtórzeń" value={g.goal} placeholder="np. 10" onChange={(n) => setG({ goal: int(n) || null })} /></Field>}
          {unit !== 'kg' && <Field label={`Najwyżej do (${unit})`}><NumInput label="Najwyżej do" value={g.goal} placeholder="bez limitu" onChange={(n) => setG({ goal: int(n) || null })} /></Field>}
        </div>
      )}
      {g.on && unit === 'kg' && g.kind !== 'feel' && g.kind !== 'heavy' && p.type !== 'max' && <Check label="Dokładaj tylko, gdy nie poszło ledwo" checked={!!g.spare} onChange={(spare) => setG({ spare })} />}
      {g.on && unit === 'kg' && (
        <div className="lines means"><b>Przykład: {protocolLabel(p)}, {from} kg</b>
          {g.kind === 'feel' ? <>
            <div><span>Komplet, zapas 1–2</span><b>{to} kg</b></div><div><span>Komplet, zapas 3+</span><b>{fmt(from + 2 * addKg(from, g, ex))} kg</b></div><div><span>Ledwo albo trochę brakło</span><b>{fmt(from)} kg</b></div>
          </> : g.kind === 'sets' ? <>
            {p.sets < topSets(g, p.sets) && <div><span>Zrobisz {goal}{often}</span><b>{protocolLabel({ ...p, sets: p.sets + 1 })}, {fmt(from)} kg</b></div>}
            <div><span>Zrobisz {protocolLabel({ ...p, sets: topSets(g, p.sets) })}{often}</span><b>{goal}, {to} kg</b></div><div><span>Nie zrobisz</span><b>to samo jeszcze raz</b></div>
          </> : g.kind === 'heavy' ? <>
            <div><span>{protocolLabel(p)} stoi</span><b>{p.sets}×{fewer(p.reps ?? 5, g)}, {to} kg</b></div><div><span>Dojdziesz tym ciężarem do {protocolLabel(p)}</span><b>znowu ciężej</b></div><div><span>Nie zrobisz</span><b>to samo jeszcze raz</b></div>
          </> : g.kind === 'hold' ? <>
            <div><span>Zrobisz {p.sets}×{p.secs} s{often}</span><b>{p.sets}×{Math.min(topSecs(g, p.secs!), p.secs! + secsBy(g))} s, {fmt(from)} kg</b></div>
            <div><span>Zrobisz {p.sets}×{topSecs(g, p.secs!)} s{often}</span><b>{p.sets}×{lowSecs(g, p.secs!)} s, {to} kg</b></div><div><span>Nie zrobisz</span><b>to samo jeszcze raz</b></div>
          </> : <>
            <div><span>Zrobisz {goal}{often}</span><b>{to} kg</b></div><div><span>Nie zrobisz</span><b>{fmt(from)} kg</b></div>
          </>}
          {g.spare && g.kind !== 'feel' && p.type !== 'max' && <div><span>Komplet, ale ledwo</span><b>to samo jeszcze raz</b></div>}
          <div><span>Ból</span><b>bez dokładania</b></div></div>
      )}
    </>
  );
}
