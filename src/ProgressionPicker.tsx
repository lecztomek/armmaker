import type { Exercise, PlanItem } from './types.ts';
import { kindsOf, pickPreset, presetsFor, progressionOf, usualRule } from './logic.ts';
import { ruleText } from './outlook.ts';
import { go } from './ui.tsx';

/** One of the ready progressions from the settings; nothing to fill in here. */
export function ProgressionPicker({ item, ex, onChange, usualName = 'domyślna' }: { item: PlanItem; ex?: Exercise; onChange: (i: PlanItem) => void; usualName?: string }) {
  const g = progressionOf(item, ex), usual = usualRule(item, ex);
  if (!kindsOf(item, ex).length) return <p className="muted">Tu tylko odhaczasz serie, więc nie ma czego zwiększać.</p>;
  const row = (id: string, name: string, text: string, on: boolean, tag: boolean, pick: () => void) => (
    <button type="button" key={id} role="radio" aria-checked={on} onClick={pick}><i aria-hidden="true" /><span><b>{name}</b>{tag && <em>{usualName}</em>}<small>{text}</small></span></button>
  );
  const plain = () => { const { progression: _, ...rest } = item; onChange(rest); };
  return (
    <div className="pickrule" role="radiogroup" aria-label="Progresja">
      {g.on && !g.preset && item.progression && row('own', 'Ustawiona ręcznie', ruleText(g, item.protocol), true, false, () => {})}
      {usual.on && !usual.preset && row('usual', 'Ustawiona dla tego rodzaju serii', ruleText(usual, item.protocol), !item.progression, true, plain)}
      {presetsFor(item, ex).map((p) => row(p.id, p.name, ruleText(p.rule, item.protocol), g.on && g.preset === p.id, usual.on && usual.preset === p.id, () => onChange(pickPreset(item, p.id, ex))))}
      {row('', 'Bez progresji', 'Ciężar zmieniasz sam', !g.on, !usual.on, () => onChange(pickPreset(item, null, ex)))}
      <button type="button" className="ghost" onClick={() => go('ustawienia/progresje')}>Edytuj listę w Ustawieniach ›</button>
    </div>
  );
}
