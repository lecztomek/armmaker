import type { Exercise, PlanItem } from './types.ts';
import { useState } from 'react';
import { autoFit, isAuto } from './auto.ts';
import { ExerciseEditor } from './Exercises.tsx';
import { hasWeight, kindsOf, pickPreset, presetsFor, progressionOf, usualRule } from './logic.ts';
import { ruleText } from './outlook.ts';
import { go } from './ui.tsx';

/** One of the ready progressions from the settings; nothing to fill in here. */
export function ProgressionPicker({ item: now, ex, onChange, usualName = 'domyślna' }: { item: PlanItem; ex?: Exercise; onChange: (i: PlanItem) => void; usualName?: string }) {
  const [filling, setFilling] = useState(false), auto = isAuto(now, ex), fit = autoFit(now, ex), can = !!ex && hasWeight(now.protocol, ex) && kindsOf(now, ex).includes('weight');
  // Another choice starts from the sets as they were before the range was added.
  const own = now.progression?.auto, item: PlanItem = own ? { ...now, protocol: { ...now.protocol, repsMax: own.repsMax } } : now;
  const g = progressionOf(item, ex), usual = usualRule(item, ex);
  if (!kindsOf(item, ex).length) return <p className="muted">Tu tylko odhaczasz serie, więc nie ma czego zwiększać.</p>;
  const row = (id: string, name: string, text: string, on: boolean, tag: boolean, pick: () => void) => (
    <button type="button" key={id} role="radio" aria-checked={on} onClick={pick}><i aria-hidden="true" /><span><b>{name}</b>{tag && <em>{usualName}</em>}<small>{text}</small></span></button>
  );
  const plain = () => { const { progression: _, ...rest } = item; onChange(rest); };
  return (
    <div className="pickrule" role="radiogroup" aria-label="Progresja">
      {fit ? row('auto', 'Dobrana do ćwiczenia', `${fit.how}. ${fit.why}`, auto, false, () => onChange(fit.item)) : can && row('auto', 'Dobrana do ćwiczenia', 'Wpisz przy ćwiczeniu ciężar roboczy i najmniejszy skok', false, false, () => setFilling(true))}
      {filling && ex && <ExerciseEditor initial={ex} onClose={() => setFilling(false)} />}
      {g.on && !g.preset && item.progression && !auto && row('own', 'Ustawiona ręcznie', ruleText(g, item.protocol), true, false, () => {})}
      {usual.on && !usual.preset && row('usual', 'Ustawiona dla tego rodzaju serii', ruleText(usual, item.protocol), !item.progression, true, plain)}
      {presetsFor(item, ex).map((p) => row(p.id, p.name, ruleText(p.rule, p.rule.kind === 'double' && item.protocol.reps && !item.protocol.repsMax ? { ...item.protocol, repsMax: item.protocol.reps + 3 } : item.protocol), !auto && g.on && g.preset === p.id, usual.on && usual.preset === p.id, () => onChange(pickPreset(item, p.id, ex))))}
      {row('', 'Bez progresji', 'Ciężar zmieniasz sam', !g.on, !usual.on, () => onChange(pickPreset(item, null, ex)))}
      <button type="button" className="ghost" onClick={() => go('metody/progresje')}>Edytuj schematy ›</button>
    </div>
  );
}
