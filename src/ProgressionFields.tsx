import type { Exercise, PlanItem, Progression, ProgressionKind } from './types.ts';
import { addKg, DEFAULT_PCT, topSets, fmt, KIND_NAME, kindsOf, progressionOf, protocolLabel, setKind, stepOf } from './logic.ts';
import { Check, Chips, Field, NumInput } from './ui.tsx';

const HINT: Record<ProgressionKind, string> = {
  weight: 'Osiągasz powtórzenia (albo czas) we wszystkich seriach: następnym razem więcej kilogramów.', sets: 'Co udaną sesję jedna seria więcej. Po dojściu do celu serie wracają, a ciężar rośnie.', double: 'Najpierw dochodzisz do górnej liczby powtórzeń, dopiero potem rośnie ciężar.',
  feel: 'Po ćwiczeniu zaznaczasz, ile zostało zapasu, i od tego zależy ciężar.', reps: 'Ciężar stoi, rośnie liczba powtórzeń.', time: 'Ciężar stoi, trzymasz coraz dłużej.',
};
/** How the load grows, in the settings and in a plan alike. */
export function ProgressionFields({ item, ex, kg, onChange }: { item: PlanItem; ex?: Exercise; /** Weight for the example. */ kg?: number; onChange: (i: PlanItem) => void }) {
  const p = item.protocol, g = progressionOf(item, ex), kinds = kindsOf(item, ex), unit = g.kind === 'reps' ? 'powt.' : g.kind === 'time' ? 's' : 'kg';
  const setG = (patch: Partial<Progression>) => onChange({ ...item, progression: { ...g, ...patch } }), int = (n: number | null) => (n == null ? null : Math.round(n));
  if (!kinds.length) return <p className="muted">Tu tylko odhaczasz serie, więc nie ma czego zwiększać.</p>;
  const from = kg ?? 40, to = fmt(from + addKg(from, g, ex)), often = g.sessions > 1 ? ` ${g.sessions} razy z rzędu` : '';
  const goal = p.type === 'max' ? (g.goal ? `po ${g.goal} powt. w każdej serii` : '') : g.kind === 'double' ? `${p.sets}×${p.repsMax ?? '?'}` : protocolLabel(p);
  return (
    <>
      <div className="field"><span>Co rośnie</span><Chips label="Progresja" options={[...kinds.map((k) => [k, KIND_NAME[k]] as const), ['', 'Bez progresji'] as const]} value={g.on && g.kind ? g.kind : ''} onChange={(k) => onChange(setKind(item, k || null, ex))} />
        <small>{g.on && g.kind ? HINT[g.kind] : 'Ciężar zmieniasz sam, apka nic nie podpowiada.'}</small></div>
      {g.on && (
        <div className="grid2">
          {unit === 'kg' && <Field label="Dokładaj w"><select value={g.pct ? 'pct' : 'kg'} onChange={(e) => setG({ pct: e.target.value === 'pct' ? DEFAULT_PCT : null })}><option value="pct">% ciężaru</option><option value="kg">kg</option></select></Field>}
          {unit === 'kg' && g.pct ? <Field label="Dołóż (%)"><NumInput label="Dołóż %" value={g.pct} onChange={(n) => n && setG({ pct: n })} /></Field>
            : <Field label={`Dołóż (${unit})`}><NumInput label={`Dołóż ${unit}`} value={g.step} onChange={(n) => n && setG({ step: unit === 'kg' ? n : Math.max(1, Math.round(n)) })} /></Field>}
          {unit === 'kg' && g.pct ? <Field label="Zaokrąglaj do (kg)" hint="Tyle da się dołożyć na sprzęcie, np. stos co 5"><NumInput label="Zaokrąglaj do" value={stepOf(g, ex)} onChange={(n) => n && setG({ round: n })} /></Field> : null}
          {g.kind !== 'feel' && <Field label="Po ilu udanych sesjach"><NumInput label="Udane sesje" value={g.sessions} onChange={(n) => n && setG({ sessions: Math.max(1, Math.round(n)) })} /></Field>}
          {g.kind === 'sets' && <Field label="Do ilu serii"><NumInput label="Do ilu serii" value={topSets(g, p.sets)} onChange={(n) => n && setG({ goal: Math.min(20, Math.max(p.sets, Math.round(n))) })} /></Field>}
          {p.type === 'max' && unit === 'kg' && <Field label="Udana: min. powt. w serii"><NumInput label="Cel powtórzeń" value={g.goal} placeholder="np. 10" onChange={(n) => setG({ goal: int(n) || null })} /></Field>}
          {p.type !== 'max' && unit !== 'kg' && <Field label={`Najwyżej do (${unit})`}><NumInput label="Najwyżej do" value={g.goal} placeholder="bez limitu" onChange={(n) => setG({ goal: int(n) || null })} /></Field>}
        </div>
      )}
      {g.on && unit === 'kg' && g.kind !== 'feel' && <Check label="Dokładaj tylko, gdy nie poszło ledwo" checked={!!g.spare} onChange={(spare) => setG({ spare })} />}
      {g.on && unit === 'kg' && (
        <div className="lines means"><b>{kg ? 'Czyli u Ciebie' : `Przykład dla ${from} kg`}</b>
          {g.kind === 'feel' ? <>
            <div><span>Komplet, zapas 1–2</span><b>{to} kg</b></div><div><span>Komplet, zapas 3+</span><b>{fmt(from + 2 * addKg(from, g, ex))} kg</b></div><div><span>Ledwo albo trochę brakło</span><b>{fmt(from)} kg</b></div>
          </> : g.kind === 'sets' ? <>
            {p.sets < topSets(g, p.sets) && <div><span>Zrobisz {goal}{often}</span><b>{protocolLabel({ ...p, sets: p.sets + 1 })}, {fmt(from)} kg</b></div>}
            <div><span>Zrobisz {protocolLabel({ ...p, sets: topSets(g, p.sets) })}{often}</span><b>{goal}, {to} kg</b></div><div><span>Nie zrobisz</span><b>to samo jeszcze raz</b></div>
          </> : !goal ? <p className="notice">Podaj, ile powtórzeń ma być w każdej serii, żeby dołożyć ciężar.</p> : <>
            <div><span>Zrobisz {goal}{often}</span><b>{to} kg</b></div><div><span>Nie zrobisz</span><b>{fmt(from)} kg</b></div>
          </>}
          {g.spare && g.kind !== 'feel' && <div><span>Komplet, ale ledwo</span><b>to samo jeszcze raz</b></div>}
          <div><span>Ból</span><b>bez dokładania</b></div></div>
      )}
    </>
  );
}
