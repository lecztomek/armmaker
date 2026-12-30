import { fmt, today } from './logic.ts';
import { counts, status, VERDICT, type LiftStatus, type Trend } from './status.ts';
import { PROGRESS, Why } from './Why.tsx';
import { useStore } from './store.ts';
import { go, More } from './ui.tsx';

const ICON: Record<Trend, string> = { up: '▲', flat: '■', down: '▼', wait: '…' };
export const word = (l: LiftStatus) => ({ up: 'rośnie', flat: l.role === 'maintain' ? 'trzyma się' : 'stoi', down: 'spada', wait: 'za mało sesji' })[l.trend];
const useStatus = () => { const s = useStore(); return status(s.workouts, s.blocks.find((b) => b.status === 'active'), s.exercises, today()); };

/** One line on the start screen. */
export function StatusLine() {
  const st = useStatus();
  if (st.verdict === 'wait') return null;
  const [icon, text] = VERDICT[st.verdict];
  return <button type="button" className={`verdict ${st.verdict}`} onClick={() => go('postep')}><i aria-hidden="true">{icon}</i><span><b>{text} ›</b><small>{counts(st)}</small></span></button>;
}

export function StatusCard() {
  const st = useStatus(), [icon, text] = VERDICT[st.verdict];
  if (!st.lifts.length) return null;
  const group = (title: string, list: LiftStatus[]) => list.length > 0 && <><h3>{title}</h3>{list.map((l) => <Lift key={l.key} l={l} />)}</>;
  const judged = st.lifts.filter((l) => l.trend !== 'wait'), wait = st.lifts.filter((l) => l.trend === 'wait');
  return (
    <div className="column">
      <section className="card status">
        <h2>Jak idzie</h2>
        <div className={`verdict ${st.verdict}`}><i aria-hidden="true">{icon}</i><span><b>{text}</b><small>{counts(st)}</small></span></div>
        {st.notes.length > 0 && <ul>{st.notes.map((n) => <li key={n}>{n}</li>)}</ul>}
        {group('Siła', judged.filter((l) => l.role === 'progress'))}
        {group('Hipertrofia', judged.filter((l) => l.role === 'size'))}
        {group('Mniej w planie', judged.filter((l) => l.role === 'maintain'))}
        {wait.length > 0 && <p className="muted">Jeszcze bez oceny: {[...new Set(wait.map((l) => l.name))].join(', ')}.</p>}
        <HowStatus />
      </section>
    </div>
  );
}
export const HowStatus = () => <More title="Jak to liczę"><small className="muted">Ostatnie 8 tygodni: najlepszy wynik z ostatnich sesji wobec wcześniejszych. Liczy się ciężar i powtórzenia. Dwa testy tej samej siły różnią się zwykle o ok. 4%, więc mniejszą zmianę maksa potwierdź kolejnym testem.</small><Why list={PROGRESS} /></More>;

function Lift({ l }: { l: LiftStatus }) {
  const ok = l.role === 'maintain' && l.trend === 'flat';
  return (
    <div className="lift">
      <i className={ok ? 'up' : l.trend} aria-hidden="true">{ok ? '✓' : ICON[l.trend]}</i>
      <span><b>{l.star && '★ '}{l.name}</b><small>{l.detail}</small></span>
      <em>{word(l)}</em>
      <p>{l.hands.map((h) => <small key={h.hand}>{h.hand !== 'B' && <b>{h.hand} </b>}{h.trend === 'wait' ? h.to : h.from === h.to ? `${h.to}, bez zmian` : <>{h.from} → {h.to} ({h.pct > 0 ? '+' : ''}{fmt(Math.round(h.pct * 1000) / 10)}%{h.unsure ? ', w granicy błędu testu' : ''})</>}</small>)}</p>
    </div>
  );
}
