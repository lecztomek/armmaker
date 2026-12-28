import type { Block, PlanItem, Progression, ProtocolType, WarmupStep } from './types.ts';
import { hasWeight, progressionOf, protocolLabel, warmupOf } from './logic.ts';
import { parseProtocol, PRESETS, ROLES, roleOf, STYLE_NAME, styleOf } from './analysis.ts';
import { useStore } from './store.ts';
import { Check, Chips, Field, NumInput, Sheet } from './ui.tsx';

export const TYPES: [ProtocolType, string][] = [['reps', 'Serie × powt.'], ['max', 'MAX powt.'], ['iso', 'Iso z ciężarem'], ['over', 'Overcoming'], ['free', 'Same serie']];
const TYPE_HINT: Record<ProtocolType, string> = {
  reps: 'np. 3×5: trzy serie robocze po 5 powtórzeń', max: 'Stały ciężar, tyle powtórzeń ile się da', iso: 'np. Iso10: trzymasz ciężar 10 s',
  over: 'np. Ch10: 10 s na maksa przeciw oporowi nie do ruszenia, bez ciężaru', free: 'Tylko odhaczasz serie', test: '',
};

export function setType(item: PlanItem, type: ProtocolType): PlanItem {
  const p = item.protocol;
  return {
    ...item, protocol: { type, sets: p.sets, reps: type === 'reps' ? p.reps ?? 5 : null, repsMax: type === 'reps' ? p.repsMax ?? null : null, secs: type === 'iso' || type === 'over' ? p.secs ?? 10 : null },
  };
}

export function PlanItemEditor({ item, block, name, onChange, onClose, onMove, onRemove, days }: {
  item: PlanItem; block?: Block; name: string; onChange: (p: PlanItem) => void; onClose: () => void; onMove?: (d: number) => void; onRemove?: () => void; days?: { value: number; names: string[]; onChange: (i: number) => void };
}) {
  const p = item.protocol;
  const ex = useStore().exercises.find((e) => e.id === item.exerciseId);
  const role = roleOf(item, ex?.direction, block), g = progressionOf({ ...item, role }, ex);
  const warm = warmupOf(item);
  const setWarm = (warmup: WarmupStep[]) => onChange({ ...item, warmup });
  const setStep = (n: number, patch: Partial<WarmupStep>) => setWarm(warm.map((x, k) => (k === n ? { ...x, ...patch } : x)));
  const setG = (patch: Partial<Progression>) => onChange({ ...item, progression: { ...g, ...patch } });
  const int = (n: number | null) => (n == null ? null : Math.round(n));
  const setP = (patch: Partial<typeof p>) => onChange({ ...item, protocol: { ...p, ...patch } });
  return (
    <Sheet title={name} onClose={onClose}>
      {block && <Chips label="Rola w bloku" options={ROLES} value={role} onChange={(r) => onChange({ ...item, role: r })} />}
      <Chips label="Gotowe zestawy" options={PRESETS.map((x) => [x, x] as const)} value={protocolLabel(p)} onChange={(x) => onChange({ ...item, protocol: parseProtocol(x)! })} />
      <p>Charakter: <b>{STYLE_NAME[styleOf(item)]}</b></p>
      <Chips label="Rodzaj" options={TYPES} value={p.type} onChange={(t) => onChange(setType(item, t))} />
      <p className="muted">{TYPE_HINT[p.type]}</p>
      <div className="grid2">
        <Field label="Serie robocze"><NumInput label="Serie" value={p.sets} onChange={(n) => n && setP({ sets: Math.max(1, Math.round(n)) })} /></Field>
        {(p.type === 'iso' || p.type === 'over') && <Field label="Czas (s)"><NumInput label="Czas" value={p.secs} onChange={(n) => setP({ secs: int(n) })} /></Field>}
        {p.type === 'reps' && <Field label="Powtórzenia"><NumInput label="Powtórzenia" value={p.reps} onChange={(n) => setP({ reps: int(n) })} /></Field>}
        {p.type === 'reps' && <Field label="Do (opcjonalnie)"><NumInput label="Powtórzenia do" value={p.repsMax} placeholder="–" onChange={(n) => setP({ repsMax: int(n) })} /></Field>}
        <Field label="Przerwa (s)"><NumInput label="Przerwa" value={item.restSec} onChange={(n) => onChange({ ...item, restSec: Math.round(n ?? 0) })} /></Field>
      </div>
      {hasWeight(p) && (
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
          <Check label="Proponuj progresję ciężaru" checked={g.on} onChange={(on) => setG({ on })} />
          {g.on && (
            <div className="grid2">
              <Field label="Dołóż (kg)"><NumInput label="Dołóż kg" value={g.step} onChange={(n) => n && setG({ step: n })} /></Field>
              <Field label="Po ilu udanych sesjach"><NumInput label="Udane sesje" value={g.sessions} onChange={(n) => n && setG({ sessions: Math.max(1, Math.round(n)) })} /></Field>
              {p.type === 'max' && <Field label="Udana: min. powt. w serii" hint={g.goal ? undefined : 'Bez tego nie będzie propozycji'}><NumInput label="Cel powtórzeń" value={g.goal} placeholder="np. 10" onChange={(n) => setG({ goal: int(n) || null })} /></Field>}
            </div>
          )}
        </>
      )}
      <Field label="Intensywność" hint="Wersje HARD i MEDIUM mają osobną historię ciężarów"><input list="intensity" value={item.intensity} placeholder="np. HARD" onChange={(e) => onChange({ ...item, intensity: e.target.value })} /></Field>
      <datalist id="intensity"><option value="HARD" /><option value="MEDIUM" /><option value="LIGHT" /></datalist>
      <Check label="★ Priorytetowe w tej sesji" checked={!!item.key} onChange={(key) => onChange({ ...item, key, optional: key ? false : item.optional })} />
      <Check label="Opcjonalne" checked={item.optional} onChange={(optional) => onChange({ ...item, optional, key: optional ? false : item.key })} />
      <Field label="Uwagi"><textarea value={item.note} onChange={(e) => onChange({ ...item, note: e.target.value })} /></Field>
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
