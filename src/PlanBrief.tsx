import type { Block, Exercise } from './types.ts';
import { dirClass, DirIcon } from './Dir.tsx';
import { character, roleOf, STYLE_NAME, total, volume, type Style } from './analysis.ts';
import { chosen } from './focus.ts';
import { fmt } from './logic.ts';
import { SplitBar } from './PlanTable.tsx';
import { useRating } from './RatingCard.tsx';

const one = (n: number) => fmt(Math.round(n * 10) / 10);
const HEAD: Record<string, string> = { siłowo: 'Siła', 'na masę': 'Masa', 'lekko / wytrzymałość': 'Wytrzymałość', mieszanie: 'Mieszany' };

/** What a plan is about, without reading it: directions, strength or mass, how much and on which days. */
export function PlanBrief({ block, exercises }: { block: Block; exercises: Exercise[] }) {
  const score = useRating(block)?.score, week = 7 / Math.max(1, block.days.length), focus = chosen(block);
  const days = block.days.map((d) => (d.rest ? [] : d.items)), items = days.flat(), v = volume(items, exercises), sum = total(v.split);
  if (!sum) return <p className="muted">Pusty plan. Dodaj dni i ćwiczenia, a zobaczysz tu, na czym się skupia.</p>;
  const direction = (id: string) => exercises.find((e) => e.id === id)?.direction ?? 'Inne';
  const sets = new Map<string, number>();
  for (const i of items) if (roleOf(i, exercises.find((e) => e.id === i.exerciseId), block) !== 'rehab') sets.set(direction(i.exerciseId), (sets.get(direction(i.exerciseId)) ?? 0) + i.protocol.sets * week);
  const bars = [...sets].sort((a, b) => b[1] - a[1]), top = bars[0]?.[1] ?? 1;
  const minutes = days.filter((d) => d.length).map((d) => volume(d, exercises).minutes), kind = character(v.split);
  return (
    <div className="brief">
      <div className="briefmain">
        <small>Skupia się na</small>
        {focus.length ? <div className="focusrow">{focus.map((d) => <span key={d} className={dirClass(d)}><DirIcon d={d} /><b>{d}</b></span>)}</div> : <p className="muted">Nie wybrano kierunków. Zaznacz je w planie.</p>}
        <div className="briefkind"><small>Rodzaj pracy</small><b>{HEAD[kind] ?? kind}</b><SplitBar split={v.split} />
          <span className="legend">{(['strength', 'mass', 'endurance'] as Style[]).filter((k) => v.split[k]).map((k) => <span key={k}><i className={k} />{STYLE_NAME[k]} {Math.round((v.split[k] / sum) * 100)}%</span>)}</span></div>
        <dl className="figures">
          <div><dd>{one(minutes.length * week)}</dd><dt>treningu / tydz.</dt></div>
          <div><dd>{Math.round(sum * week)}</dd><dt>serii / tydz.</dt></div>
          <div><dd>{Math.round(minutes.reduce((a, b) => a + b, 0) / minutes.length)}</dd><dt>min / trening</dt></div>
          {score != null && <div className={score >= 8.5 ? 'up' : score >= 5 ? 'warnish' : 'down'}><dd>{fmt(score)}</dd><dt>ocena / 10</dt></div>}
        </dl>
      </div>
      <div className="briefbars">
        <small>Serie na tydzień według kierunku</small>
        {bars.map(([d, n]) => <div key={d} className={dirClass(d)}><DirIcon d={d} small /><span>{d}{focus.includes(d) && ' ★'}</span><span className="track"><i style={{ width: `${(n / top) * 100}%` }} /></span><b>{one(n)}</b></div>)}
      </div>
      <ol className="cycle" aria-label="Dni cyklu">
        {block.days.map((d, i) => { const list = d.rest ? [] : [...new Set(d.items.map((x) => direction(x.exerciseId)))]; return (
          <li key={d.id} className={list.length ? dirClass(list[0]) : 'off'}><small>{i + 1}</small><b>{d.rest ? 'wolne' : d.name || 'Trening'}</b><span>{list.map((x) => <DirIcon key={x} d={x} small />)}</span></li>); })}
      </ol>
    </div>
  );
}
