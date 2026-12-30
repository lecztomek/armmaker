import type { NextLine } from './logic.ts';
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { fmt, moved, parseNum } from './logic.ts';
import { useStore } from './store.ts';

export const go = (hash: string) => { location.hash = hash; };
export function useRoute(): string[] {
  const read = () => location.hash.replace(/^#\/?/, '').split('/').filter(Boolean);
  const [r, set] = useState(read);
  useEffect(() => {
    const on = () => { set(read()); scrollTo(0, 0); };
    addEventListener('hashchange', on);
    return () => removeEventListener('hashchange', on);
  }, []);
  return r;
}

export const initial = (name?: string) => (name?.trim()[0] ?? '?').toUpperCase();

/** Wide screens get the roomier plan editor. */
export function useWide(): boolean {
  const [wide, set] = useState(() => matchMedia('(min-width: 900px)').matches);
  useEffect(() => {
    const q = matchMedia('(min-width: 900px)'), on = () => set(q.matches);
    q.addEventListener('change', on);
    return () => q.removeEventListener('change', on);
  }, []);
  return wide;
}

/** Width of an element, so that a chart can be drawn at its real size instead of being scaled up. */
export function useWidth(first: number): [(el: Element | null) => (() => void) | void, number] {
  const [width, set] = useState(first);
  const ref = useCallback((el: Element | null) => {
    if (!el) return;
    // Measured before the first paint, so the chart never flashes in the wrong scale.
    if (el.clientWidth) set(Math.max(280, el.clientWidth));
    const o = new ResizeObserver(([e]) => set(Math.max(280, Math.round(e.contentRect.width))));
    o.observe(el);
    return () => o.disconnect();
  }, []);
  return [ref, width];
}

export function NumInput({ value, onChange, label, placeholder, className = '' }: {
  value: number | null | undefined; onChange: (n: number | null) => void; label: string; placeholder?: string; className?: string;
}) {
  const show = (v: number | null | undefined) => (v == null ? '' : fmt(v));
  // What is being typed, e.g. "27,". Dropped as soon as the value changes to something else (stepper, suggestion).
  const [draft, setDraft] = useState<{ text: string; seen: number | null } | null>(null);
  const now = value ?? null;
  const text = draft && (draft.seen === now || parseNum(draft.text) === now) ? draft.text : show(value);
  return (
    <input className={`num ${className}`} inputMode="decimal" autoComplete="off" aria-label={label} placeholder={placeholder} value={text}
      onFocus={(e) => e.target.select()} onBlur={() => setDraft(null)}
      onChange={(e) => {
        const t = e.target.value;
        const n = parseNum(t);
        setDraft({ text: t, seen: now });
        if (n != null || !t.trim()) onChange(n);
      }} />
  );
}

/** `from`: what the first tap puts into an empty field, so nobody counts up from zero. */
export function Stepper({ value, onChange, step, label, placeholder, from, grid, className = '' }: {
  value: number | null | undefined; onChange: (n: number | null) => void; step: number; label: string; placeholder?: string; from?: number | null; /** Weight: only multiples of the step can be loaded. */ grid?: boolean; className?: string;
}) {
  const bump = (d: number) => onChange(value == null && from ? from : grid && value ? moved(value, d, step) : Math.max(0, Math.round(((value ?? 0) + d) * 1000) / 1000));
  return (
    <div className={`stepper ${className}`}>
      <button type="button" aria-label={`${label}: mniej`} onClick={() => bump(-step)}>−</button>
      <NumInput value={value} onChange={onChange} label={label} placeholder={placeholder} />
      <button type="button" aria-label={`${label}: więcej`} onClick={() => bump(step)}>+</button>
    </div>
  );
}

/** Progress as a circle; a second, inner circle for the other hand. */
export function Ring({ parts, label, children }: { parts: { part: number; /** Estimated part, drawn paler. */ soft?: number; cls?: string }[]; label: string; children: ReactNode }) {
  return (
    <div className="ring" role="img" aria-label={label}>
      <svg viewBox="0 0 100 100">{parts.map(({ part, soft = 0, cls = '' }, i) => {
        const r = 44 - i * 11, c = 2 * Math.PI * r, v = Math.max(0, Math.min(1, part));
        return <g key={i} className={cls}><circle cx="50" cy="50" r={r} />{soft > v && <circle cx="50" cy="50" r={r} className="v soft" strokeDasharray={`${Math.min(1, soft) * c} ${c}`} transform="rotate(-90 50 50)" />}{v > 0 && <circle cx="50" cy="50" r={r} className="v" strokeDasharray={`${Math.max(0.02, v) * c} ${c}`} transform="rotate(-90 50 50)" />}</g>;
      })}</svg>
      <span>{children}</span>
    </div>
  );
}

export function Field({ label, children, hint }: { label: string; children: ReactNode; hint?: string }) {
  return <label className="field"><span>{label}</span>{children}{hint && <small>{hint}</small>}</label>;
}
export function Check({ label, checked, onChange }: { label: string; checked: boolean; onChange: (v: boolean) => void }) {
  return <label className="check"><input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} /><span>{label}</span></label>;
}
export function Chips<T extends string>({ options, value, onChange, label }: { options: readonly (readonly [T, string])[]; value: T; onChange: (v: T) => void; label: string }) {
  return (
    <div className="chips" role="group" aria-label={label}>
      {options.map(([v, text]) => <button type="button" key={v} aria-pressed={v === value} onClick={() => onChange(v)}>{text}</button>)}
    </div>
  );
}
export function Header({ title, back, children, onTitle, label }: { title: string; /** Makes the title editable in place. */ onTitle?: (t: string) => void; label?: string; back?: string; children?: ReactNode }) {
  const wide = useWide();
  return (
    <header className="top">
      {back != null && <button type="button" className="icon" aria-label="Wstecz" onClick={() => go(back)}>‹</button>}
      {onTitle ? <h1 className="edit"><input aria-label={label} placeholder={label} value={title} onChange={(e) => onTitle(e.target.value)} /><span aria-hidden="true">✎</span></h1> : <h1>{title}</h1>}{children}{back == null && !wide && <Me />}
    </header>
  );
}
/** Where the settings were opened from, so that "back" returns there. */
let cameFrom = '';
export const settingsBack = () => cameFrom;
/** On a phone every main screen has the way to the settings; on a computer it is in the menu. */
function Me() {
  const { user } = useStore();
  return <button type="button" className="mebtn" aria-label="Ustawienia" onClick={() => { cameFrom = location.hash.replace(/^#\/?/, ''); go('ustawienia'); }}><i className="avatar" aria-hidden="true">{initial(user?.name)}</i></button>;
}
/** What is worth having, but not worth seeing every time. */
export const More = ({ children, title = 'Szczegóły' }: { children: ReactNode; title?: string }) => <details className="morebox"><summary>{title}</summary><div className="column">{children}</div></details>;

const SUBS = {
  postep: [['postep', 'Podsumowanie'], ['postep/wyniki', 'Siła'], ['postep/podpowiedzi', 'Podpowiedzi'], ['postep/aktywnosc', 'Aktywność'], ['proporcje', 'Proporcje'], ['cele', 'Cele'], ['pomiary', 'Pomiary ciała']],
  plan: [['plan', 'Moje plany'], ['cwiczenia', 'Baza ćwiczeń'], ['metody', 'Metody treningowe']],
} as const;
/** The third level: a small switch inside one screen of the second. */
const PARTS = {
  sila: [['postep/wyniki', 'Wyniki robocze'], ['maksy', 'Maksy']],
  metody: [['metody', 'Serie i przerwy'], ['metody/progresje', 'Progresja']],
} as const;
/** One row of choices that scrolls sideways when it does not fit; the chosen one is always in sight, arrows show and open the rest. */
export function Strip({ className, label, children }: { className: string; label: string; children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  const edge = () => { const b = box.current; if (b) b.dataset.more = `${b.scrollLeft > 4 ? 'l' : ''}${b.scrollWidth - b.clientWidth - b.scrollLeft > 4 ? 'r' : ''}`; };
  useEffect(() => {
    const b = box.current, on = b?.querySelector<HTMLElement>('[aria-pressed=true]');
    if (b && on) b.scrollLeft = on.offsetLeft - b.offsetLeft - (b.clientWidth - on.offsetWidth) / 2;
    edge(); addEventListener('resize', edge);
    return () => removeEventListener('resize', edge);
  });
  const slide = (d: number) => box.current?.scrollBy({ left: d * box.current.clientWidth * 0.6, behavior: 'smooth' });
  return <div ref={box} className={`strip ${className}`} role="group" aria-label={label} onScroll={edge}>
    <button type="button" className="to l" aria-label="Poprzednie zakładki" onClick={() => slide(-1)}>‹</button>{children}<button type="button" className="to r" aria-label="Następne zakładki" onClick={() => slide(1)}>›</button>
  </div>;
}
/** The switches that belong to a tab: shown under it in the column of a computer. */
const UNDER: Record<string, keyof typeof PARTS> = { 'postep/wyniki': 'sila', metody: 'metody' };
/** The screens that share one place in the main menu: a row of tabs on a phone, a column beside the menu on a computer.
    There the third level sits under its tab, so nothing is stacked above the content; `items` is a list under the first tab. */
export function Sub({ of, at, part, items }: { of: keyof typeof SUBS; at: string; part?: string; items?: ReactNode }) {
  const wide = useWide();
  if (wide) return <nav className={`subnav sub-${of}`} aria-label="Widok">{SUBS[of].map(([to, text], n) => {
    const own = UNDER[to];
    return <div key={to}><button type="button" aria-pressed={at === to} className={own || (items && at === to && !n) ? 'parent' : ''} onClick={() => go(to)}>{text}</button>
      {own && <div className="under">{PARTS[own].map(([id, name]) => <button type="button" key={id} aria-pressed={part === id} onClick={() => go(id)}>{name}</button>)}</div>}
      {!n && items && <div className="under">{items}</div>}</div>;
  })}</nav>;
  return <Strip className={`chips tabs3 sub-${of}`} label="Widok">{SUBS[of].map(([to, text]) => <button type="button" key={to} aria-pressed={at === to} onClick={() => go(to)}>{text}</button>)}</Strip>;
}
export function Part({ of, at }: { of: keyof typeof PARTS; at: string }) {
  if (useWide()) return null;
  return <div className="chips part" role="group" aria-label="Część">{PARTS[of].map(([to, text]) => <button type="button" key={to} aria-pressed={at === to} onClick={() => go(to)}>{text}</button>)}</div>;
}
/** A long card: closed under its title on a phone, open on a computer (or closed there too, with `always`). The note says what is inside. */
export function Fold({ title, note, always, children }: { title: string; note?: string; always?: boolean; children: ReactNode }) {
  const wide = useWide();
  return wide && !always ? <>{children}</> : <details className="card fold"><summary><span>{title}{note && <small>{note}</small>}</span></summary>{children}</details>;
}
/** The heading of every card: title on the left, a note or the way to the whole screen on the right. */
export function Head({ title, note, to }: { title: string; note?: string; to?: string }) {
  return <div className="head"><h2>{title}</h2>{note && <small>{note}</small>}{to != null && <button type="button" aria-label={`${title}: więcej`} onClick={() => go(to)}>Więcej ›</button>}</div>;
}
export function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  useEffect(() => {
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = ''; };
  }, []);
  return (
    <div className="sheet" role="dialog" aria-modal="true" aria-label={title}>
      <header className="top"><h1>{title}</h1><button type="button" className="icon" aria-label="Zamknij" onClick={onClose}>✕</button></header>
      <div className="sheet-body">{children}</div>
    </div>
  );
}

/** What the next session of an exercise will offer. */
export const NextTime = ({ lines }: { lines: NextLine[] }) => <p className="next"><span>Następnym razem</span>{lines.map((x, i) => {
  // A reason shared by both hands is said once.
  const cut = (t?: string) => /^(.*?)(?: \((.*)\))?$/.exec(t ?? '')!, [, what, why] = cut(x.text);
  return <em key={x.text} className={x.up ? 'up' : ''}>{x.up && '▲ '}{what}{why && cut(lines[i + 1]?.text)[2] !== why && <small>{why}</small>}</em>;
})}</p>;
