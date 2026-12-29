import type { Block, Exercise } from './types.ts';
import { DirIcon } from './Dir.tsx';
import { character, roleOf, STYLE_NAME, total, volume, type Style } from './analysis.ts';
import { planTests } from './advice.ts';
import { chosen } from './focus.ts';
import { fmt } from './logic.ts';
import { SplitBar } from './PlanTable.tsx';
import { useRating } from './RatingCard.tsx';

const one = (n: number) => fmt(Math.round(n * 10) / 10);

/** What a plan is about, without reading it: directions, strength or mass, how much and on which days. */
export function PlanBrief({ block, exercises, noScore, only }: { block: Block; exercises: Exercise[]; noScore?: boolean; /** Only the days, or all but the days. */ only?: 'days' | 'rest' }) {
  const score = useRating(block)?.score, week = 7 / Math.max(1, block.days.length), focus = chosen(block), tests = planTests(block, exercises);
  const days = block.days.map((d) => (d.rest ? [] : d.items)), items = days.flat(), v = volume(items, exercises), sum = total(v.split);
  if (!sum) return <p className="muted">Pusty plan. Dodaj dni i ćwiczenia, a zobaczysz tu, na czym się skupia.</p>;
  const direction = (id: string) => exercises.find((e) => e.id === id)?.direction ?? 'Inne';
  const sets = new Map<string, number>();
  for (const i of items) if (roleOf(i, exercises.find((e) => e.id === i.exerciseId), block) !== 'rehab') sets.set(direction(i.exerciseId), (sets.get(direction(i.exerciseId)) ?? 0) + i.protocol.sets * week);
  const bars = [...sets].sort((a, b) => b[1] - a[1]), top = bars[0]?.[1] ?? 1;
  const minutes = days.filter((d) => d.length).map((d) => volume(d, exercises).minutes), kind = character(v.split);
  return (
    <div className="brief">
      {only !== 'days' && <><div className="briefcol">
        <h3>Kierunki, serie na tydzień</h3>
        <div className="briefbars">{bars.map(([d, n]) => <div key={d} className={focus.includes(d) ? 'chosen' : ''}><DirIcon d={d} small /><span>{d}</span><span className="track"><i style={{ width: `${(n / top) * 100}%` }} /></span><b>{one(n)}</b></div>)}</div>
        <small>{focus.length ? 'Pogrubione: na tym skupia się plan.' : 'Nie wybrano, na czym skupia się plan.'}</small>
        {(tests.length > 0 || block.status !== 'done') && <small className={tests.length ? '' : 'warn'}>{tests.length ? `Testy: ${tests.map((e) => e.name).join(', ')}` : 'Testy: nie wybrano, na czym sprawdzasz maksa.'}</small>}
      </div>
      <div className="briefcol">
        <h3>Rodzaj pracy: {kind}</h3>
        <SplitBar split={v.split} />
        <span className="legend">{(['strength', 'mass', 'endurance'] as Style[]).filter((k) => v.split[k]).map((k) => <span key={k}><i className={k} />{STYLE_NAME[k]} {Math.round((v.split[k] / sum) * 100)}%</span>)}</span>
        <div className="lines">
          <div><span>Treningi w tygodniu</span><b>{one(minutes.length * week)}</b></div>
          <div><span>Serie w tygodniu</span><b>{Math.round(sum * week)}</b></div>
          <div><span>Średni trening</span><b>{Math.round(minutes.reduce((a, b) => a + b, 0) / minutes.length)} min</b></div>
          {!noScore && score != null && <div><span>Ocena planu</span><b>{fmt(score)} / 10</b></div>}
        </div>
      </div>
      </>}{only !== 'rest' && <div className="briefcol">
        {!only && <h3>Dni cyklu</h3>}
        <ol className="cycle">{block.days.map((d, i) => <li key={d.id} className={d.rest ? 'off' : ''}><small>{i + 1}</small><span>{d.rest ? 'wolne' : d.name || 'Trening'}</span><span className="dirset">{!d.rest && [...new Set(d.items.map((x) => direction(x.exerciseId)))].map((x) => <DirIcon key={x} d={x} small />)}</span></li>)}</ol>
      </div>}
    </div>
  );
}
