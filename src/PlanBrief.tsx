import type { Block, Exercise } from './types.ts';
import { DirIcon } from './Dir.tsx';
import { character, roleOf, STYLE_NAME, total, volume, type Style } from './analysis.ts';
import { planTests } from './advice.ts';
import { chosen } from './focus.ts';
import { fmt, fmtDate, today } from './logic.ts';
import { SplitBar } from './PlanTable.tsx';
import { planSpan } from './length.ts';
import { useRating } from './RatingCard.tsx';
import { useStore } from './store.ts';

const one = (n: number) => fmt(Math.round(n * 10) / 10);

/** What a plan is about, without reading it: directions, strength or mass, how much and on which days. */
export function PlanBrief({ block, exercises }: { block: Block; exercises: Exercise[] }) {
  const week = 7 / Math.max(1, block.days.length), focus = chosen(block), tests = planTests(block, exercises);
  const days = block.days.map((d) => (d.rest ? [] : d.items)), items = days.flat(), v = volume(items, exercises), sum = total(v.split);
  if (!sum) return <p className="muted">Pusty plan. Dodaj dni i ćwiczenia, a zobaczysz tu, na czym się skupia.</p>;
  const direction = (id: string) => exercises.find((e) => e.id === id)?.direction ?? 'Inne';
  const sets = new Map<string, number>();
  for (const i of items) if (roleOf(i, exercises.find((e) => e.id === i.exerciseId), block) !== 'rehab') sets.set(direction(i.exerciseId), (sets.get(direction(i.exerciseId)) ?? 0) + i.protocol.sets * week);
  const bars = [...sets].sort((a, b) => b[1] - a[1]), top = bars[0]?.[1] ?? 1;
  const minutes = days.filter((d) => d.length).map((d) => volume(d, exercises).minutes), kind = character(v.split);
  return (
    <div className="brief">
      <div className="briefcol">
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
        </div>
      </div>
      <div className="briefcol">
        <h3>Dni cyklu</h3>
        <ol className="cycle">{block.days.map((d, i) => <li key={d.id} className={d.rest ? 'off' : ''}><small>{i + 1}</small><span>{d.rest ? 'wolne' : d.name || 'Trening'}</span><span className="dirset">{!d.rest && [...new Set(d.items.map((x) => direction(x.exerciseId)))].map((x) => <DirIcon key={x} d={x} small />)}</span></li>)}</ol>
      </div>
    </div>
  );
}

/** A plan on the list of plans: the rating, how much work it is, what it is for and where it is now. The rest is inside. */
export function PlanFacts({ block, exercises }: { block: Block; exercises: Exercise[] }) {
  const r = useRating(block), s = useStore(), span = block.status === 'active' ? planSpan(s.workouts, block, today()) : null;
  const days = block.days.filter((d) => !d.rest && d.items.length), week = 7 / Math.max(1, block.days.length), focus = chosen(block);
  if (!days.length) return <p className="muted">Pusty plan. Dodaj dni i ćwiczenia.</p>;
  const v = days.map((d) => volume(d.items, exercises)), minutes = Math.round(v.reduce((n, x) => n + x.minutes, 0) / v.length);
  return (
    <div className="planfacts">
      {r && <p className="planscore"><b className="bignum">{fmt(r.score)}<em>/10</em></b><span>{r.word}</span></p>}
      <div className="facts3">
        <span><b>{one(days.length * week)}</b><small>treningi na tydzień</small></span>
        <span><b>{Math.round(v.reduce((n, x) => n + x.sets, 0) * week)}</b><small>serii na tydzień</small></span>
        <span><b>{minutes} min</b><small>średni trening</small></span>
      </div>
      <div className="planaim">{focus.length > 0 && <p><small>Rozwija</small><b>{focus.join(', ')}</b></p>}
      {span && <div className="planweek"><p><small>Tydzień</small><b>{Math.min(span.week, span.weeks)} z {span.weeks}, do {fmtDate(span.end)}</b></p><span className="track" aria-hidden="true"><i style={{ width: `${Math.min(100, ((span.week - 0.5) / span.weeks) * 100)}%` }} /></span></div>}</div>
    </div>
  );
}
