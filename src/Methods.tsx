import { useState } from 'react';
import type { Method, PlanItem, Preset, Progression, ProtocolType } from './types.ts';
import { current, DEFAULT_METHODS, DEFAULT_PRESETS, methodName, methods, presets } from './methods.ts';
import { fmt, hasWeight, kindsOf, plural, progressionName, progressionOf, uid } from './logic.ts';
import { roleOf } from './analysis.ts';
import { ruleText } from './outlook.ts';
import { ProgressionPicker } from './ProgressionPicker.tsx';
import { ProgressionFields } from './ProgressionFields.tsx';
import { TYPE_HINT, TYPES } from './PlanItemEditor.tsx';
import { PathsMenu } from './Paths.tsx';
import { save, useStore } from './store.ts';
import { Chips, Field, Header, NumInput, Part, Sheet, Sub, useWide } from './ui.tsx';

const LONG = (m: Method) => (m.type === 'reps' ? `${methodName(m)} powtórzeń` : m.type === 'max' ? 'MAX: do upadku' : m.type === 'iso' ? `Iso${m.secs ?? '?'}: trzymanie ${m.secs ?? '?'} s` : m.type === 'over' ? `Ch${m.secs ?? '?'}: overcoming ${m.secs ?? '?'} s` : 'Same serie');
/** The kind of sets as if it stood in a plan, so that the same rules apply. */
const asItem = (m: Method): PlanItem => ({ id: m.id, exerciseId: '', protocol: { type: m.type, sets: 3, reps: m.reps ?? null, repsMax: m.repsMax ?? null, secs: m.secs ?? null }, restSec: m.restSec, optional: false, note: '', ...(m.progression ? { progression: m.progression } : {}) });
const ruleOf = (m: Method) => { const i = asItem(m), g = progressionOf(i); return !kindsOf(i).length || !g.on ? 'bez progresji' : g.preset ? progressionName(i) : ruleText(g, m); };

/** Kinds of sets with their rest, starting weight and progression: the general rules every plan takes. */
export function MethodsMenu() {
  const s = useStore(), [edit, setEdit] = useState<Method | null>(null), wide = useWide(), list = methods();
  const put = (next: Method[]) => save('settings', { ...s.settings, methods: next });
  const inPlans = (m: Method) => s.blocks.filter((b) => b.status !== 'done').flatMap((b) => b.days).flatMap((d) => (d.rest ? [] : d.items)).filter((i) => methodName(i.protocol) === methodName(m));
  return (
    <section className="card methods">
      <h2>Rodzaje treningu</h2>
      <p className="muted">Z tej listy wybierasz serie w planie. Przerwa, ciężar na start i progresja działają we wszystkich planach, chyba że przy ćwiczeniu ustawisz inaczej.</p>
      <div className="mtable">
        <div className="phead"><span>Rodzaj</span><span>Przerwa</span><span>Start</span><span>Progresja</span></div>
        {list.map((m) => { const used = inPlans(m), own = used.filter((i) => i.progression).length; return (
          <button type="button" key={m.id} onClick={() => setEdit(m)}>
            <span><b>{LONG(m)}</b><small>{used.length ? `w planach: ${used.length}${own ? `, własna zasada: ${own}` : ''}` : 'nieużywany'}</small></span>
            <span><i>Przerwa</i>{m.restSec} s</span><span><i>Start</i>{hasWeight(asItem(m).protocol) && m.pct ? `${fmt(m.pct)}% maksa` : '–'}</span><span className="rule"><i>Progresja</i>{ruleOf(m)}</span><em aria-hidden="true">{wide ? 'Edytuj' : '✎'}</em>
          </button>
        ); })}
      </div>
      <div className="actions"><button type="button" className={wide ? 'primary' : 'ghost'} onClick={() => setEdit({ id: uid(), type: 'reps', reps: 6, repsMax: null, secs: null, restSec: 120, pct: 75 })}>+ Nowy rodzaj</button>
        {s.settings.methods && <button type="button" className="ghost" onClick={() => { if (confirm('Przywrócić listę początkową? Twoje rodzaje i zasady ogólne znikną, plany zostaną.')) put(DEFAULT_METHODS); }}>Przywróć początkowe</button>}</div>
      {edit && <MethodSheet m={edit} taken={(x) => list.some((o) => o.id !== x.id && methodName(o) === methodName(x))} onClose={() => setEdit(null)}
        onSave={(m) => { put(list.some((x) => x.id === m.id) ? list.map((x) => (x.id === m.id ? m : x)) : [...list, m]); setEdit(null); }}
        onRemove={list.length > 1 && list.some((x) => x.id === edit.id) ? () => { put(list.filter((x) => x.id !== edit.id)); setEdit(null); } : undefined} />}
    </section>
  );
}

function MethodSheet({ m: first, taken, onSave, onRemove, onClose }: { m: Method; taken: (m: Method) => boolean; onSave: (m: Method) => void; onRemove?: () => void; onClose: () => void }) {
  const [m, setM] = useState(first), int = (n: number | null) => (n == null ? null : Math.max(1, Math.round(n)));
  const timed = m.type === 'iso' || m.type === 'over', missing = m.type === 'reps' ? !m.reps : timed && !m.secs;
  const setType = (type: ProtocolType) => setM({ id: m.id, type, reps: type === 'reps' ? m.reps ?? 5 : null, repsMax: null, secs: type === 'iso' || type === 'over' ? m.secs ?? 10 : null, restSec: m.restSec, pct: m.pct });
  return (
    <Sheet title={missing ? 'Rodzaj treningu' : LONG(m)} onClose={onClose}>
      <div className="field"><span>Rodzaj serii</span><Chips label="Rodzaj serii" options={TYPES} value={m.type} onChange={setType} /><small>{TYPE_HINT[m.type]}</small></div>
      <div className="grid2">
        {timed && <Field label="Czas (s)"><NumInput label="Czas" value={m.secs} onChange={(n) => setM({ ...m, secs: int(n) })} /></Field>}
        {m.type === 'reps' && <Field label="Powtórzenia"><NumInput label="Powtórzenia" value={m.reps} onChange={(n) => setM({ ...m, reps: int(n) })} /></Field>}
        {m.type === 'reps' && <Field label="Do (opcjonalnie)"><NumInput label="Powtórzenia do" value={m.repsMax} placeholder="–" onChange={(n) => setM({ ...m, repsMax: int(n) })} /></Field>}
        <Field label="Przerwa (s)"><NumInput label="Przerwa" value={m.restSec} onChange={(n) => setM({ ...m, restSec: Math.round(n ?? 0) })} /></Field>
        {hasWeight(asItem(m).protocol) && <Field label="Start (% maksa)"><NumInput label="Start, % maksa" value={m.pct} onChange={(n) => setM({ ...m, pct: n })} /></Field>}
      </div>
      <h2>Progresja</h2>
      <ProgressionPicker item={asItem(m)} usualName="zwykła dla takich serii" onChange={(i) => setM({ ...m, repsMax: i.protocol.repsMax ?? null, progression: i.progression ?? null })} />
      {taken(m) && <p className="error">Taki rodzaj już jest na liście.</p>}
      <div className="actions"><button type="button" className="primary" disabled={missing || taken(m)} onClick={() => onSave(m)}>Zapisz</button>{onRemove && <button type="button" className="danger" onClick={onRemove}>Usuń z listy</button>}</div>
      <small className="muted">Usunięcie albo zmiana liczby powtórzeń nie rusza ćwiczeń, które już są w planach.</small>
    </Sheet>
  );
}

/** The list of progressions to pick from: set once here, only picked elsewhere. */
export function PresetsMenu() {
  const s = useStore(), [edit, setEdit] = useState<Preset | null>(null), wide = useWide(), list = presets();
  const put = (next: Preset[]) => save('settings', { ...s.settings, progressions: next, offered: DEFAULT_PRESETS.map((p) => p.id) });
  const uses = (id: string) => new Set(s.blocks.filter((b) => b.status !== 'done').flatMap((b) => b.days.flatMap((d) => (d.rest ? [] : d.items.filter((i) => { const ex = s.exercises.find((e) => e.id === i.exerciseId), g = progressionOf({ ...i, role: roleOf(i, ex, b) }, ex); return g.on && g.preset === id; }).map((i) => i.exerciseId))))).size;
  /** Whatever uses it keeps the rule as it is now, only without the link to the list. */
  const drop = (id: string) => {
    const keep = <T extends { progression?: Progression | null }>(x: T): T => (x.progression?.preset === id ? { ...x, progression: { ...current(x.progression), preset: undefined } } : x);
    for (const b of s.blocks) if (b.days.some((d) => d.items.some((x) => x.progression?.preset === id))) save('blocks', { ...b, days: b.days.map((d) => ({ ...d, items: d.items.map(keep) })) });
    save('settings', { ...s.settings, ...(s.settings.methods ? { methods: s.settings.methods.map(keep) } : {}), progressions: list.filter((x) => x.id !== id), offered: DEFAULT_PRESETS.map((p) => p.id) });
  };
  return (
    <section className="card methods">
      <h2>Schematy progresji</h2>
      <p className="muted">Z nich składasz ścieżki, a przy ćwiczeniu w planie możesz też wybrać jedną na stałe. Zmiana tutaj działa wszędzie, gdzie jest wybrana.</p>
      <div className="mtable two">
        {list.map((p) => <button type="button" key={p.id} onClick={() => setEdit(p)}><span><b>{p.name}</b>{wide && <small>{uses(p.id) ? `w planach: ${plural(uses(p.id), 'ćwiczenie', 'ćwiczenia', 'ćwiczeń')}` : 'nieużywana w planach'}</small>}</span><span className="rule">{ruleText(p.rule, { type: 'reps', repsMax: null, sets: 3 }).replace('do ? powt.', 'do górnej liczby powt.')}</span><em aria-hidden="true">{wide ? 'Edytuj' : '✎'}</em></button>)}
      </div>
      <div className="actions"><button type="button" className={wide ? 'primary' : 'ghost'} onClick={() => setEdit({ id: uid(), name: '', rule: { ...DEFAULT_PRESETS[0].rule } })}>+ Nowa progresja</button>
        {s.settings.progressions && <button type="button" className="ghost" onClick={() => { if (confirm('Przywrócić listę początkową? Twoje zmiany na liście znikną.')) put(DEFAULT_PRESETS); }}>Przywróć początkowe</button>}</div>
      {edit && <PresetSheet p={edit} onClose={() => setEdit(null)}
        onSave={(p) => { put(list.some((x) => x.id === p.id) ? list.map((x) => (x.id === p.id ? p : x)) : [...list, p]); setEdit(null); }}
        onRemove={list.length > 1 && list.some((x) => x.id === edit.id) ? () => { drop(edit.id); setEdit(null); } : undefined} />}
    </section>
  );
}

function PresetSheet({ p: first, onSave, onRemove, onClose }: { p: Preset; onSave: (p: Preset) => void; onRemove?: () => void; onClose: () => void }) {
  const [p, setP] = useState(first);
  return (
    <Sheet title={p.name || 'Nowa progresja'} onClose={onClose}>
      <Field label="Nazwa"><input value={p.name} placeholder="np. Klasyczna +1 kg" onChange={(e) => setP({ ...p, name: e.target.value })} /></Field>
      <ProgressionFields rule={p.rule} onChange={(rule) => setP({ ...p, rule: { ...rule, on: true } })} />
      <div className="actions"><button type="button" className="primary" disabled={!p.name.trim()} onClick={() => onSave({ ...p, name: p.name.trim() })}>Zapisz</button>{onRemove && <button type="button" className="danger" onClick={onRemove}>Usuń z listy</button>}</div>
      {onRemove && <small className="muted">Po usunięciu ćwiczenia, które ją mają, zostają przy tej samej zasadzie.</small>}
    </Sheet>
  );
}

/** How to train, apart from any plan: the kinds of sets and the ways of adding weight that plans choose from. */
export function MethodsScreen({ tab }: { tab?: string }) {
  const rules = tab === 'progresje';
  return <main className="broad"><Header title="Plan" /><Sub of="plan" at="metody" part={rules ? 'metody/progresje' : 'metody'} /><Part of="metody" at={rules ? 'metody/progresje' : 'metody'} />{rules ? <><PathsMenu /><PresetsMenu /></> : <MethodsMenu />}</main>;
}
