import { useState } from 'react';
import type { Exercise, Path, PathFor, PlanItem, ProgressionKind } from './types.ts';
import { addKg, fmt, handsOf, jumpOf, plural, progressionOf, stepOf, typesOf, uid } from './logic.ts';
import { presets } from './methods.ts';
import { ruleText } from './outlook.ts';
import { backOf, canGoBack, DEFAULT_PATHS, isHeavy, MOST_HEAVY, PATH_FOR, paths, stepNames, toLimit } from './path.ts';
import { save, useStore } from './store.ts';
import { Field, More, NumInput, Sheet, useWide } from './ui.tsx';

/** Which ready progressions can stand on a path. */
const FITS: Record<PathFor, ProgressionKind[]> = { strength: ['weight', 'double', 'heavy', 'sets', 'feel', 'reps'], size: ['weight', 'double', 'sets', 'feel', 'reps'], iso: ['hold', 'weight', 'sets', 'feel', 'time'] };
const forName = (f: PathFor) => PATH_FOR.find(([k]) => k === f)![1];
/** The first path of a kind is the usual one; the others have to be picked for an exercise. */
const usual = (p: Path) => paths().find((x) => x.for === p.for)?.id === p.id;
const nameOf = (id: string) => presets().find((x) => x.id === id)?.name ?? '';
const has = (e: Exercise, f: PathFor) => typesOf(e).some((t) => (f === 'iso' ? t === 'iso' : t === 'reps' || t === 'max'));

export function PathsMenu() {
  const s = useStore(), [edit, setEdit] = useState<Path | null>(null), wide = useWide(), list = paths();
  const put = (next: Path[]) => save('settings', { ...s.settings, paths: next });
  const picked = (p: Path) => s.exercises.filter((e) => !e.archived && e.paths?.[p.for] === p.id).length;
  return (
    <section className="card methods">
      <h2>Ścieżki progresji</h2>
      <p className="muted">Apka zaczyna od pierwszej progresji i sama przechodzi do następnej, gdy ćwiczenie stoi. Może też wrócić, gdy ciężar wzrośnie. Pyta Cię, gdy ćwiczenie stanie na ostatniej.</p>
      <div className="pathlist">{list.map((p) => (
        <button type="button" key={p.id} onClick={() => setEdit(p)}>
          <span><b>{p.name}</b><small>{usual(p) ? `domyślna, ${plural(p.after, 'trening', 'treningi', 'treningów')} bez poprawy i dalej` : `${forName(p.for).toLowerCase()} · wybrana w ćwiczeniach: ${picked(p)}`}</small></span><em aria-hidden="true">{wide ? 'Edytuj' : '✎'}</em>
          <ol>{stepNames(p).map((n) => <li key={n}>{n}</li>)}</ol>
          {p.steps.map((id) => { const to = backOf(p, id); return to && <small className="pathback" key={id}>↩ {nameOf(id)}: {isHeavy(id) ? 'po nim' : 'gdy ciężar wzrośnie,'} wraca do „{nameOf(to)}”</small>; })}
        </button>
      ))}</div>
      <div className="actions"><button type="button" className={wide ? 'primary' : 'ghost'} onClick={() => setEdit({ id: uid(), name: '', for: 'strength', steps: ['classic'], after: 2 })}>+ Nowa ścieżka</button>
        {s.settings.paths && <button type="button" className="ghost" onClick={() => { if (confirm('Przywrócić początkowe ścieżki? Twoje zmiany znikną.')) put(DEFAULT_PATHS); }}>Przywróć początkowe</button>}</div>
      {edit && <PathSheet p={edit} onClose={() => setEdit(null)}
        onSave={(p) => { put(list.some((x) => x.id === p.id) ? list.map((x) => (x.id === p.id ? p : x)) : [...list, p]); setEdit(null); }}
        onRemove={list.some((x) => x.id === edit.id) && list.filter((x) => x.for === edit.for).length > 1 ? () => { put(list.filter((x) => x.id !== edit.id)); setEdit(null); } : undefined} />}
    </section>
  );
}

function PathSheet({ p: first, onSave, onRemove, onClose }: { p: Path; onSave: (p: Path) => void; onRemove?: () => void; onClose: () => void }) {
  const s = useStore(), [p, setP] = useState(first), saved = paths().some((x) => x.id === first.id), base = saved && usual(first);
  const [on, setOn] = useState(() => new Set(s.exercises.filter((e) => e.paths?.[first.for] === first.id).map((e) => e.id)));
  const all = presets().filter((x) => FITS[p.for].includes(x.rule.kind!)), steps = p.steps.flatMap((id) => all.find((x) => x.id === id) ?? []), left = all.filter((x) => !p.steps.includes(x.id));
  const setSteps = (ids: string[]) => setP({ ...p, steps: ids }), ids = steps.map((x) => x.id);
  const commit = () => {
    for (const e of s.exercises) if (!base && (e.paths?.[p.for] === p.id) !== on.has(e.id)) { const { [p.for]: _, ...rest } = e.paths ?? {}; save('exercises', { ...e, paths: on.has(e.id) ? { ...rest, [p.for]: p.id } : rest }); }
    onSave({ ...p, back: p.back ?? {}, name: p.name.trim() || forName(p.for), steps: ids });
  };
  return (
    <Sheet title={first.name || 'Nowa ścieżka'} onClose={onClose}>
      <Field label="Nazwa"><input value={p.name} placeholder="np. Siła, mały skok" onChange={(e) => setP({ ...p, name: e.target.value })} /></Field>
      {!saved && <Field label="Do czego"><select value={p.for} onChange={(e) => { const f = e.target.value as PathFor; setOn(new Set()); setP({ ...p, for: f, steps: [f === 'iso' ? 'hold' : f === 'size' ? 'double' : 'classic'] }); }}>{PATH_FOR.map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select></Field>}
      <div className="field"><span>Kolejność progresji</span>
        <ol className="pathsteps">{steps.map((x, n) => (
          <li key={x.id}><em aria-hidden="true">{n + 1}</em><span><b>{x.name}</b><small>{ruleText(x.rule, { type: p.for === 'iso' ? 'iso' : 'reps', sets: 3, secs: 10 }).replace('do ? powt.', 'do górnej liczby powt.')}</small></span>
            <button type="button" className="icon" aria-label={`Wyżej: ${x.name}`} disabled={!n} onClick={() => setSteps(ids.map((id, k) => (k === n - 1 ? ids[n] : k === n ? ids[n - 1] : id)))}>↑</button>
            <button type="button" className="icon" aria-label={`Usuń ze ścieżki: ${x.name}`} disabled={steps.length === 1} onClick={() => setSteps(ids.filter((id) => id !== x.id))}>✕</button>
            <div className="ways"><span>{isHeavy(x.id) ? 'Gdy nic nie dał przez' : 'Gdy stoi'} {plural(p.after, 'trening', 'treningi', 'treningów')}: <b>{steps[n + 1] ? `dalej do „${steps[n + 1].name}”` : 'pyta Ciebie'}</b></span>
              {canGoBack({ ...p, steps: ids }, x.id) && <label>{isHeavy(x.id) ? `Gdy ciężar wzrósł, a potem stoi albo minęły ${MOST_HEAVY} treningi:` : 'Gdy ciężar wzrośnie:'} <select aria-label={`Gdy ciężar wzrośnie: ${x.name}`} value={backOf({ ...p, steps: ids }, x.id) ?? ''} onChange={(e) => setP({ ...p, back: { ...p.back, [x.id]: e.target.value } })}><option value="">zostaje tutaj</option>{steps.slice(0, n).map((y) => <option key={y.id} value={y.id}>wraca do „{y.name}”</option>)}</select></label>}</div></li>
        ))}</ol>
        {left.length > 0 && <select aria-label="Dodaj progresję" value="" onChange={(e) => e.target.value && setSteps([...ids, e.target.value])}><option value="">+ Dodaj progresję</option>{left.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select>}
      </div>
      <Field label="Przejdź dalej po ilu treningach bez poprawy"><NumInput label="Treningi bez poprawy" value={p.after} onChange={(n) => n && setP({ ...p, after: Math.min(10, Math.max(2, Math.round(n))) })} /></Field>
      <Field label="Zapas w serii" hint={toLimit(p) ? 'Po „Ledwo” ciężar rośnie dalej' : 'Po „Ledwo” ciężar czeka do następnego razu'}><select value={toLimit(p) ? 'limit' : 'spare'} onChange={(e) => setP({ ...p, limit: e.target.value === 'limit' })}><option value="spare">1–2 powtórzenia</option><option value="limit">0–1, prawie do upadku</option></select></Field>
      {base ? <p className="muted">To domyślna ścieżka dla: {forName(p.for)}. Mają ją wszystkie ćwiczenia, przy których nie wybierzesz innej.</p>
        : <More title={`Ćwiczenia (${on.size})`}><div className="chips">{s.exercises.filter((e) => !e.archived && has(e, p.for)).map((e) => <button type="button" key={e.id} aria-pressed={on.has(e.id)} onClick={() => { const next = new Set(on); if (!next.delete(e.id)) next.add(e.id); setOn(next); }}>{e.name}</button>)}</div></More>}
      <div className="actions"><button type="button" className="primary" disabled={!steps.length} onClick={commit}>Zapisz</button>{onRemove && <button type="button" className="danger" onClick={() => confirm('Usunąć ścieżkę? Ćwiczenia z nią wrócą do domyślnej.') && onRemove()}>Usuń</button>}</div>
    </Sheet>
  );
}

/** A rough weight and the least step decide where a path starts; another path can be picked for each kind of work. */
export function PathFields({ e, set }: { e: Exercise; set: (e: Exercise) => void }) {
  const types = typesOf(e), jump = jumpOf(e);
  const sample = (f: PathFor): PlanItem => ({ id: '', exerciseId: e.id, protocol: { type: f === 'iso' ? 'iso' : types.includes('reps') ? 'reps' : 'max', sets: 3, reps: f === 'iso' ? null : f === 'size' ? 8 : 5, repsMax: f === 'size' ? 12 : null, secs: f === 'iso' ? 10 : null }, restSec: 0, optional: false, note: '', role: f === 'size' ? 'size' : 'progress' });
  const kg = Math.min(...handsOf(e.twoHanded).flatMap((h) => e.work?.[h] || [])), add = jump ? addKg(kg, { on: true, step: e.step, pct: 2.5, sessions: 1 }, e) : 0;
  return (
    <div className="field"><span>Jak zwiększać ciężar</span>
      <div className="fitgrid">
        {handsOf(e.twoHanded).map((h) => <Field key={h} label={`${h === 'P' ? 'Prawa' : h === 'L' ? 'Lewa' : 'Robocze'} (kg)`}><NumInput label={`Ciężar roboczy ${h}`} value={e.work?.[h]} placeholder="–" onChange={(n) => set({ ...e, work: { ...e.work, [h]: n } })} /></Field>)}
        <Field label="Skok (kg)"><NumInput label="Najmniejszy skok" value={stepOf(undefined, e)} onChange={(n) => set({ ...e, step: n || 0.5 })} /></Field>
      </div>
      <small>Mniej więcej, ile robisz w seriach, i ile najmniej da się dołożyć. Tylko do doboru progresji.</small>
      <div className="fits">{PATH_FOR.filter(([f]) => has(e, f)).map(([f, name]) => {
        const own = paths().filter((p) => p.for === f), p = own.find((x) => x.id === e.paths?.[f]) ?? own[0], i = sample(f), g = progressionOf(i, e), names = Array.from({ length: g.path?.of ?? 0 }, (_, at) => presets().find((x) => x.id === progressionOf({ ...i, at }, e).preset)?.name ?? '');
        return p && g.path && <div key={f}><p><b>{name}:</b> {ruleText(jump ? { ...g, pct: null, step: add } : g, i.protocol)}{names.length > 1 && <small>gdy stanie: {names.slice(1).join(' → ')}</small>}</p>
          {own.length > 1 && <select aria-label={`Ścieżka: ${name}`} value={p.id} onChange={(v) => { const { [f]: _, ...rest } = e.paths ?? {}; set({ ...e, paths: v.target.value === own[0].id ? rest : { ...rest, [f]: v.target.value } }); }}>{own.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select>}</div>;
      })}{jump > 0 && <small>{`+${fmt(add)} kg to ${fmt(Math.round(jump * 1000) / 10)}% z ${fmt(kg)} kg.`}{jump > 0.045 && ' To duży skok, więc najpierw rosną powtórzenia.'}{jump > 0.15 && ' Przydałby się mniejszy odważnik.'}</small>}</div>
    </div>
  );
}
