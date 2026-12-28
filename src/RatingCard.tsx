import type { Block } from './types.ts';
import { weakLinks } from './focus.ts';
import { fmt, today } from './logic.ts';
import { ratePlan } from './rating.ts';
import { status } from './status.ts';
import { useStore } from './store.ts';
import { useWide } from './ui.tsx';

const mark = (n: number) => (n >= 0.85 ? ['good', '✓'] : n >= 0.5 ? ['mid', '!'] : ['poor', '✕']);

export function useRating(block: Block) {
  const s = useStore(), now = today();
  return ratePlan(block, s.exercises, s.workouts, weakLinks(s.workouts, s.exercises, now), block.status === 'active' ? status(s.workouts, block, s.exercises, now).lifts : [], now);
}
export function RatingCard({ block }: { block: Block }) {
  const r = useRating(block), wide = useWide();
  if (!r) return null;
  const [cls] = mark(r.score / 10);
  return (
    <section className="card rating">
      <div className={`grade ${cls}`}><b>{fmt(r.score)}<small>/10</small></b><span><b>{r.word}</b><small>{r.first.length ? 'Poniżej, co poprawić i dlaczego' : 'Nie widzę nic do poprawy'}</small></span></div>
      {r.first.length > 0 && <><h3>Najpierw popraw</h3><ol>{r.first.map((t) => <li key={t}>{t}</li>)}</ol></>}
      <details className="areas" open={wide}><summary>Ocena po kolei</summary>
      {r.areas.map((a) => {
        const [c, icon] = mark(a.score), head = <><i aria-hidden="true">{icon}</i><span><b>{a.title}</b><small>{a.summary}</small></span><span className="track" role="img" aria-label={`${Math.round(a.score * 10)} na 10`}><i style={{ width: `${Math.max(4, a.score * 100)}%` }} /></span></>;
        return a.tips.length
          ? <details key={a.id} className={`area ${c}`}><summary>{head}</summary><ul>{a.tips.map((t) => <li key={t}>{t}</li>)}</ul></details>
          : <div key={a.id} className={`area ${c}`}><div className="arealine">{head}</div></div>;
      })}
      </details>
      <small className="muted">To ogólne zasady treningu, nie znają Twoich kontuzji.</small>
    </section>
  );
}
