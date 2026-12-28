import type { Block, Exercise, Hand, PerHand, PlanItem, Progression, ProtocolType, WarmupStep } from './types.ts';
import { addKg, DEFAULT_PCT, fmt, fmtDate, handsOf, hasWeight, isTimed, maxFor, pctOf, startKg, today, usualPct, KIND_NAME, kindsOf, progressionLabel, progressionOf, protocolLabel, setKind, stepOf, warmupOf } from './logic.ts';
import { grows, isGrowthSet, methodOf, methodsOf, ROLE_HINT, ROLES, roleOf, STYLE_NAME, styleOf, withMethod } from './analysis.ts';
import { useStore } from './store.ts';
import { Check, Chips, Field, NumInput, Sheet, Stepper } from './ui.tsx';

export const TYPES: [ProtocolType, string][] = [['reps', 'Serie × powt.'], ['max', 'Do upadku (MAX)'], ['iso', 'Iso (trzymanie)'], ['over', 'Overcoming'], ['free', 'Same serie']];
const TYPE_HINT: Record<ProtocolType, string> = {
  reps: 'Tyle powtórzeń w każdej serii', max: 'Stały ciężar, tyle powtórzeń ile się da', iso: 'Trzymasz ciężar przez podany czas',
  over: 'Na maksa przeciw oporowi nie do ruszenia, bez ciężaru', free: 'Tylko odhaczasz serie', test: '',
};

const perHand = (kg: PerHand) => (Object.keys(kg) as Hand[]).filter((h) => kg[h]).map((h) => `${h === 'B' ? '' : `${h} `}${fmt(kg[h])}`).join(' · ');
/** What to lift the first time in this plan. */
function StartField({ item, ex, onChange }: { item: PlanItem; ex: Exercise; onChange: (p: PlanItem) => void }) {
  const s = useStore(), { start } = item, mode = !start ? '' : start.kg ? 'kg' : 'pct', place = s.settings.lastLocation;
  const max = maxFor(s.workouts, ex, s.exercises, place, today()), kg = startKg(item, ex, max);
  const pick = (m: string) => onChange({ ...item, start: !m ? null : m === 'pct' ? { pct: start?.pct ?? usualPct(item.protocol) } : { kg: kg ?? {} } });
  return (
    <>
      <div className="field"><span>Ciężar na start</span><Chips label="Ciężar na start" options={[['', 'Auto'], ['pct', '% maksa'], ['kg', 'W kg']]} value={mode} onChange={pick} />
        <small>{start ? 'Na pierwszy raz w tym planie. Potem ciężar prowadzi progresja.' : `Tyle co ostatnio, a za pierwszym razem ${usualPct(item.protocol)}% maksa.`}</small></div>
      {mode === 'pct' && (
        <div className="grid2">
          <Field label="% maksa"><NumInput label="Procent maksa" value={start!.pct} onChange={(n) => n && onChange({ ...item, start: { ...start, pct: Math.min(200, n) } })} /></Field>
        </div>
      )}
      {mode === 'pct' && <p className="notice">{kg && max ? <>Zaczniesz od <b>{perHand(kg)} kg</b> (maks {perHand(max.tested)} z {fmtDate(max.date)}{max.est && `, dziś ok. ${perHand(max.kg)}`})</> : `Nie ma maksa tego ćwiczenia${ex.perLocation ? ` w miejscu ${place}` : ''}. Dopisz go w Maksach albo podaj kilogramy.`}</p>}
      {mode === 'kg' && (
        <div className="grid2">{handsOf(ex.twoHanded).map((h) => (
          <Field key={h} label={`${h === 'P' ? 'Prawa' : h === 'L' ? 'Lewa' : 'Oburącz'} (kg)`} hint={pctOf(start!.kg![h], max?.kg[h]) != null ? `${pctOf(start!.kg![h], max?.kg[h])}% maksa` : undefined}><NumInput label={`Start ${h}`} value={start!.kg![h]} onChange={(n) => onChange({ ...item, start: { ...start, kg: { ...start!.kg, [h]: n } } })} /></Field>
        ))}</div>
      )}
    </>
  );
}

export function PlanItemEditor({ item, block, name, onChange, onClose, onMove, onRemove, days, link }: {
  item: PlanItem; block?: Block; name: string; onChange: (p: PlanItem) => void; onClose: () => void; onMove?: (d: number) => void; onRemove?: () => void; /** Superset with the next exercise. */ link?: { name: string; on: boolean; set: (on: boolean) => void }; days?: { value: number; names: string[]; onChange: (i: number) => void };
}) {
  const p = item.protocol;
  const ex = useStore().exercises.find((e) => e.id === item.exerciseId);
  const role = roleOf(item, ex, block), g = progressionOf({ ...item, role }, ex), kinds = kindsOf(item, ex);
  const unit = g.kind === 'reps' ? 'powt.' : g.kind === 'time' ? 's' : 'kg';
  const warm = warmupOf(item, ex);
  const setWarm = (warmup: WarmupStep[]) => onChange({ ...item, warmup });
  const setStep = (n: number, patch: Partial<WarmupStep>) => setWarm(warm.map((x, k) => (k === n ? { ...x, ...patch } : x)));
  const setG = (patch: Partial<Progression>) => onChange({ ...item, progression: { ...g, ...patch } });
  const int = (n: number | null) => (n == null ? null : Math.round(n));
  const setP = (patch: Partial<typeof p>) => onChange({ ...item, protocol: { ...p, ...patch } });
  return (
    <Sheet title={name} onClose={onClose}>
      {block && <div className="field"><Chips label="Rola w planie" options={ROLES} value={role} onChange={(r) => onChange({ ...item, role: r })} /><small>{ROLE_HINT[role]}</small></div>}
      {role === 'size' && !isGrowthSet(item) && <p className="notice">{protocolLabel(p)} buduje głównie siłę. <button type="button" className="ghost" onClick={() => onChange(setKind({ ...item, role, restSec: 120, protocol: { type: 'reps', sets: p.sets, reps: 8, repsMax: 12, secs: null } }, 'double', ex))}>Ustaw {p.sets}×8–12</button></p>}
      <div className="field"><span>Liczba serii</span><Stepper label="Liczba serii" step={1} value={p.sets} onChange={(n) => n && setP({ sets: Math.min(30, Math.max(1, Math.round(n))) })} /></div>
      <div className="field"><span>Typ</span><Chips label="Typ" options={methodsOf(ex, p).map((x) => [x, x] as const)} value={methodOf(p)} onChange={(x) => onChange({ ...item, protocol: withMethod(p, x) })} />
        <small>{TYPE_HINT[p.type]} · {STYLE_NAME[styleOf(item)]}</small></div>
      <div className="grid2">
        {isTimed(p) && <Field label="Czas (s)"><NumInput label="Czas" value={p.secs} onChange={(n) => setP({ secs: int(n) })} /></Field>}
        {p.type === 'reps' && <Field label="Powtórzenia"><NumInput label="Powtórzenia" value={p.reps} onChange={(n) => setP({ reps: int(n) })} /></Field>}
        {p.type === 'reps' && <Field label="Do (opcjonalnie)"><NumInput label="Powtórzenia do" value={p.repsMax} placeholder="–" onChange={(n) => setP({ repsMax: int(n) })} /></Field>}
        <Field label="Przerwa (s)"><NumInput label="Przerwa" value={item.restSec} onChange={(n) => onChange({ ...item, restSec: Math.round(n ?? 0) })} /></Field>
      </div>
      {ex && hasWeight(p, ex) && <StartField item={item} ex={ex} onChange={onChange} />}
      {hasWeight(p, ex) && (
        <>
          <div className="field"><span>Rozgrzewka (% ciężaru roboczego × {p.type === 'iso' ? 'sekundy' : 'powtórzenia'})</span>
            {warm.map((x, n) => (
              <div key={n} className="warmrow">
                <NumInput label={`Rozgrzewka ${n + 1}, procent`} value={x.pct} onChange={(v) => v && setStep(n, { pct: v })} /><span>% ×</span>
                <NumInput label={`Rozgrzewka ${n + 1}, powtórzenia`} value={x.reps} onChange={(v) => v && setStep(n, { reps: Math.round(v) })} />
                <button type="button" className="ghost small" aria-label={`Usuń rozgrzewkę ${n + 1}`} onClick={() => setWarm(warm.filter((_, k) => k !== n))}>✕</button>
              </div>
            ))}
            <button type="button" className="ghost" onClick={() => setWarm([...warm, { pct: 50, reps: 5 }])}>+ Seria rozgrzewkowa</button>
          </div>
        </>
      )}
      {!grows(role) ? <p className="muted">Bez progresji. Żeby ją ustawić, wybierz rolę „Progres” albo „Hipertrofia”.</p> : kinds.length > 0 && (
        <>
          <div className="field"><span>Progresja</span><Chips label="Progresja" options={[...kinds.map((k) => [k, KIND_NAME[k]] as const), ['', 'Bez progresji'] as const]} value={g.on && g.kind ? g.kind : ''} onChange={(k) => onChange(setKind({ ...item, role }, k || null, ex))} />
            {g.on && <small>{progressionLabel({ ...item, role }, ex) || 'Podaj, ile powtórzeń ma być w każdej serii, żeby dołożyć ciężar.'}</small>}</div>
          {g.on && g.kind === 'feel' && (
            <ul className="muted">
              <li>komplet, zapas 1–2: dokładasz, zapas 3+: dwa razy tyle</li><li>komplet, ale ledwo: ten sam ciężar</li><li>trochę brakło (np. 5/5/5/4): ten sam ciężar</li><li>dużo brakło (np. 5/4/3/3): propozycja ok. 5% mniej</li><li>ból lub utrata pozycji: bez dokładania</li>
            </ul>
          )}
          {g.on && (
            <div className="grid2">
              {unit === 'kg' && <Field label="Dokładaj w"><select value={g.pct ? 'pct' : 'kg'} onChange={(e) => setG({ pct: e.target.value === 'pct' ? DEFAULT_PCT : null })}><option value="pct">% ciężaru</option><option value="kg">kg</option></select></Field>}
              {unit === 'kg' && g.pct ? <Field label="Dołóż (%)" hint={`np. 40 kg → ${fmt(40 + addKg(40, g, ex))} kg`}><NumInput label="Dołóż %" value={g.pct} onChange={(n) => n && setG({ pct: n })} /></Field>
                : <Field label={`Dołóż (${unit})`}><NumInput label={`Dołóż ${unit}`} value={g.step} onChange={(n) => n && setG({ step: unit === 'kg' ? n : Math.max(1, Math.round(n)) })} /></Field>}
              {unit === 'kg' && g.pct ? <Field label="Zaokrąglaj do (kg)" hint="Tyle da się dołożyć na sprzęcie, np. stos co 5"><NumInput label="Zaokrąglaj do" value={stepOf(g, ex)} onChange={(n) => n && setG({ round: n })} /></Field> : null}
              {g.kind !== 'feel' && <Field label="Po ilu udanych sesjach"><NumInput label="Udane sesje" value={g.sessions} onChange={(n) => n && setG({ sessions: Math.max(1, Math.round(n)) })} /></Field>}
              {p.type === 'max' && unit === 'kg' && <Field label="Udana: min. powt. w serii"><NumInput label="Cel powtórzeń" value={g.goal} placeholder="np. 10" onChange={(n) => setG({ goal: int(n) || null })} /></Field>}
              {p.type !== 'max' && unit !== 'kg' && <Field label={`Najwyżej do (${unit})`}><NumInput label="Najwyżej do" value={g.goal} placeholder="bez limitu" onChange={(n) => setG({ goal: int(n) || null })} /></Field>}
            </div>
          )}
        </>
      )}
      <Check label="★ Priorytetowe w tej sesji" checked={!!item.key} onChange={(key) => onChange({ ...item, key, optional: key ? false : item.optional })} />
      <Check label="Opcjonalne" checked={item.optional} onChange={(optional) => onChange({ ...item, optional, key: optional ? false : item.key })} />
      <Field label="Uwagi"><textarea value={item.note} onChange={(e) => onChange({ ...item, note: e.target.value })} /></Field>
      {link && <Check label={`Superseria z następnym: ${link.name}`} checked={link.on} onChange={link.set} />}
      {days && <Field label="Dzień"><select value={days.value} onChange={(e) => days.onChange(Number(e.target.value))}>{days.names.map((n, i) => <option key={i} value={i}>{n}</option>)}</select></Field>}
      {onMove && (
        <div className="actions">
          <button type="button" className="ghost" onClick={() => onMove(-1)}>↑ Wyżej</button>
          <button type="button" className="ghost" onClick={() => onMove(1)}>↓ Niżej</button>
          <button type="button" className="danger" onClick={onRemove}>Usuń</button>
        </div>
      )}
      <button type="button" className="primary wide" onClick={onClose}>Gotowe</button>
    </Sheet>
  );
}
