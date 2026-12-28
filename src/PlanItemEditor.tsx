import type { PlanItem, ProtocolType } from './types.ts';
import { Check, Chips, Field, NumInput, Sheet } from './ui.tsx';

const TYPES: [ProtocolType, string][] = [['reps', 'Serie × powt.'], ['max', 'MAX powt.'], ['iso', 'Iso z ciężarem'], ['over', 'Ch (overcoming)'], ['free', 'Same serie']];
const TYPE_HINT: Record<ProtocolType, string> = {
  reps: 'np. 3×5: trzy serie robocze po 5 powtórzeń', max: 'Stały ciężar, tyle powtórzeń ile się da', iso: 'np. Iso10: trzymasz ciężar 10 s',
  over: 'np. Ch10: 10 s na maksa przeciw oporowi nie do ruszenia, bez ciężaru', free: 'Tylko odhaczasz serie', test: '',
};

export function PlanItemEditor({ item, name, onChange, onClose, onMove, onRemove }: {
  item: PlanItem; name: string; onChange: (p: PlanItem) => void; onClose: () => void; onMove?: (d: number) => void; onRemove?: () => void;
}) {
  const p = item.protocol;
  const setP = (patch: Partial<typeof p>) => onChange({ ...item, protocol: { ...p, ...patch } });
  const int = (n: number | null) => (n == null ? null : Math.round(n));
  const setType = (type: ProtocolType) => onChange({
    ...item, protocol: { type, sets: p.sets, reps: type === 'reps' ? p.reps ?? 5 : null, repsMax: type === 'reps' ? p.repsMax ?? null : null, secs: type === 'iso' || type === 'over' ? p.secs ?? 10 : null },
  });
  return (
    <Sheet title={name} onClose={onClose}>
      <Chips label="Rodzaj" options={TYPES} value={p.type} onChange={setType} />
      <p className="muted">{TYPE_HINT[p.type]}</p>
      <div className="grid2">
        <Field label="Serie robocze"><NumInput label="Serie" value={p.sets} onChange={(n) => n && setP({ sets: Math.max(1, Math.round(n)) })} /></Field>
        {(p.type === 'iso' || p.type === 'over') && <Field label="Czas (s)"><NumInput label="Czas" value={p.secs} onChange={(n) => setP({ secs: int(n) })} /></Field>}
        {p.type === 'reps' && <Field label="Powtórzenia"><NumInput label="Powtórzenia" value={p.reps} onChange={(n) => setP({ reps: int(n) })} /></Field>}
        {p.type === 'reps' && <Field label="Do (opcjonalnie)"><NumInput label="Powtórzenia do" value={p.repsMax} placeholder="–" onChange={(n) => setP({ repsMax: int(n) })} /></Field>}
        <Field label="Przerwa (s)"><NumInput label="Przerwa" value={item.restSec} onChange={(n) => onChange({ ...item, restSec: Math.round(n ?? 0) })} /></Field>
      </div>
      <Field label="Intensywność" hint="Wersje HARD i MEDIUM mają osobną historię ciężarów"><input list="intensity" value={item.intensity} placeholder="np. HARD" onChange={(e) => onChange({ ...item, intensity: e.target.value })} /></Field>
      <datalist id="intensity"><option value="HARD" /><option value="MEDIUM" /><option value="LIGHT" /></datalist>
      <Check label="Opcjonalne" checked={item.optional} onChange={(optional) => onChange({ ...item, optional })} />
      <Field label="Uwagi"><textarea value={item.note} onChange={(e) => onChange({ ...item, note: e.target.value })} /></Field>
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
