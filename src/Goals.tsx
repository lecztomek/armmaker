import { useState } from 'react';
import type { Exercise, PerHand } from './types.ts';
import { dirClass, Thumb } from './Dir.tsx';
import { ProgressChart } from './Chart.tsx';
import { AHEAD, forecast, ownSlope, type Forecast, type Series } from './forecast.ts';
import { goalView, lastOf, maxSeries, realistic, weeksTo, withGoals, type GoalState, type GoalView } from './goals.ts';
import { estimateMax } from './insight.ts';
import { useInsight } from './Insight.tsx';
import { addDays, fmt, fmtDate, handsOf, plural } from './logic.ts';
import { save } from './store.ts';
import { beginTest, ExercisePicker } from './Training.tsx';
import { Field, Header, NumInput, Sheet } from './ui.tsx';

const LABEL: Record<GoalState, [cls: string, icon: string, text: string]> = {
  reached: ['good', '✓', 'Osiągnięty'], onTrack: ['good', '▲', 'Na dobrej drodze'], late: ['stuck', '◆', 'Za wolno na ten termin'], open: ['wait', '●', 'W trakcie'], noMax: ['wait', '…', 'Brak maksa'],
};
const one = (n: number) => fmt(Math.round(n * 10) / 10);
const tag = (h: string) => (h === 'B' ? '' : `${h} `);
const perHand = (v: PerHand) => handsOf('B' in v).filter((h) => v[h]).map((h) => `${tag(h)}${fmt(v[h])}`).join(' · ');

/** All goals with their progress, the nearest deadline first. */
export function useGoals() {
  const { s, now, plan, all, series } = useInsight();
  /** `own`: one of the exercise's lines, when it is tested in several places. */
  const look = (ex: Exercise, own?: Series) => {
    const m = own ?? maxSeries(series, ex), pace = m && ownSlope(series, m, plan);
    return { m, f: m ? m.hands.flatMap((h) => forecast(m, h, plan, now, estimateMax(m, h, all, now), pace) ?? []) : [] };
  };
  const views = s.exercises.flatMap((ex) => { const { m, f } = look(ex); return goalView(ex, m, f) ?? []; })
    .sort((a, b) => Number(a.state === 'reached') - Number(b.state === 'reached') || (a.by ?? '9').localeCompare(b.by ?? '9') || b.part - a.part);
  return { s, now, plan, series, look, views };
}

/** Results so far, twelve weeks of forecast and the goal. */
export const MaxChart = ({ ex, m, f, plan, now, height = 190 }: { ex: Exercise; m: Series; f: Forecast[]; plan: ReturnType<typeof useInsight>['plan']; now: string; height?: number }) =>
  <ProgressChart compact height={height} series={m} plan={plan} goals={ex.goals ?? {}} now={now} forecasts={f.map((x) => ({ ...x, points: x.points.filter((p) => p.date <= addDays(now, AHEAD)) }))} />;

export const GoalsScreen = () => <main className="broad"><Header title="Cele" /><Goals /></main>;
function Goals() {
  const { s, now, plan, look, views } = useGoals();
  const [picking, setPicking] = useState(false), [editing, setEditing] = useState<string | null>(null);
  const done = s.exercises.flatMap((ex) => (ex.goalInfo?.done ?? []).map((d) => ({ ...d, name: ex.name }))).sort((a, b) => b.date.localeCompare(a.date));
  const open = views.filter((v) => v.state !== 'reached'), active = s.blocks.find((b) => b.status === 'active'), phase = plan.find((p) => p.id === active?.id), edited = s.exercises.find((e) => e.id === editing);
  /** An achieved goal goes to the list below and makes room for a higher one. */
  const next = (v: GoalView) => {
    const date = v.hands.map((h) => h.reached!).sort().at(-1)!;
    save('exercises', { ...v.exercise, goals: {}, goalInfo: { done: [...(v.exercise.goalInfo?.done ?? []), { date, kg: v.exercise.goals! }] } });
    setEditing(v.exercise.id);
  };
  return (
    <>
      <button type="button" className="primary wide" onClick={() => setPicking(true)}>+ Nowy cel</button>
      {!views.length && <p className="empty">Ustaw cel: jaki maks i do kiedy. Zobaczysz, ile już zrobione i czy zdążysz.</p>}
      {open.length > 1 && <p className="muted">{plural(open.length, 'cel', 'cele', 'celów')} w trakcie{open.some((v) => v.state === 'onTrack') && `, na dobrej drodze: ${open.filter((v) => v.state === 'onTrack').length}`}</p>}
      <div className="aimgrid">{views.map((v) => {
        const { m, f } = look(v.exercise), [cls, icon, text] = LABEL[v.state], role = phase?.focus(v.exercise.direction);
        return (
          <section key={v.exercise.id} className={`card aim toned ${dirClass(v.exercise.direction)}`}>
            <span className="blockline"><b className="named"><Thumb ex={v.exercise} />{v.exercise.name}</b><button type="button" className="tag" aria-label={`Zmień cel: ${v.exercise.name}`} onClick={() => setEditing(v.exercise.id)}>Zmień</button></span>
            <div className="aimbody"><div className="column">
            <div className={`verdict ${cls}`}><i aria-hidden="true">{icon}</i><span><b>{text}</b><small>{v.by ? `termin ${fmtDate(v.by)}${v.state === 'reached' ? '' : v.by < now ? ', minął' : `, za ${weeksTo(now, v.by)} tyg.`}` : 'bez terminu'}</small></span></div>
            {v.hands.map((h) => (
              <div key={h.hand} className="goalbar">
                <span>{h.hand === 'B' ? 'Oburącz' : h.hand === 'P' ? 'Prawa' : 'Lewa'}</span><b>{fmt(h.last)} / {fmt(h.goal)} kg</b>
                <div className="track" role="img" aria-label={`${Math.round(h.part * 100)}% drogi do celu`}><i className={h.hand} style={{ width: `${Math.max(2, h.part * 100)}%` }} /></div>
                <small>{h.start != null ? `start ${fmt(h.start)}` : ''}</small><small>{h.reached ? `osiągnięty ${fmtDate(h.reached)}` : h.last == null ? '' : `${Math.round(h.part * 100)}%, brakuje ${fmt(h.goal - h.last)} kg`}</small>
                {!h.reached && h.last != null && <p className="muted">{h.hit ? `Prognoza: ok. ${fmtDate(h.hit)}` : 'Prognoza nie sięga celu w najbliższych miesiącach'}{v.by && v.by > now && h.byThen != null && h.byThen < h.goal && `, a w terminie ok. ${one(h.byThen)} kg`}</p>}
              </div>
            ))}
            {v.state !== 'reached' && v.state !== 'noMax' && phase && role !== 'progress' && <p className="notice">Obecny plan nie rozwija tego kierunku ({v.exercise.direction.toLowerCase()}), więc cel stoi.</p>}
            {v.state === 'noMax' && <button type="button" className="ghost" onClick={() => beginTest([v.exercise])}>Zacznij test maksów</button>}
            {v.state === 'reached' && <button type="button" className="primary" onClick={() => next(v)}>Ustaw wyższy cel</button>}
            </div>{m && <MaxChart ex={v.exercise} m={m} f={f} plan={plan} now={now} height={230} />}</div>
          </section>
        );
      })}</div>
      {done.length > 0 && <section className="card facts"><h2>Osiągnięte cele</h2>{done.map((d, i) => <div key={i}><span>{d.name}<small>{fmtDate(d.date)}</small></span><b>{perHand(d.kg)} kg</b></div>)}</section>}
      {picking && <ExercisePicker tests onClose={() => setPicking(false)} onPick={(ex) => { setPicking(false); setEditing(ex.id); }} />}
      {edited && <GoalForm ex={edited} {...look(edited)} now={now} onClose={() => setEditing(null)} />}
    </>
  );
}

function GoalForm({ ex, m, f, now, onClose }: { ex: Exercise; m: ReturnType<typeof maxSeries>; f: Parameters<typeof realistic>[2]; now: string; onClose: () => void }) {
  const [kg, setKg] = useState<PerHand>(ex.goals ?? {}), [by, setBy] = useState(ex.goalInfo?.by ?? '');
  const hands = handsOf(ex.twoHanded), last = lastOf(m), tip = realistic(ex, m, f, now);
  const commit = (goals: PerHand) => {
    const next = withGoals(ex, goals, now, last), any = hands.some((h) => goals[h]);
    save('exercises', any ? { ...next, goalInfo: { ...next.goalInfo, by: by || null } } : next);
    onClose();
  };
  return (
    <Sheet title={`Cel: ${ex.name}`} onClose={onClose}>
      <p>{Object.keys(last).length ? <>Ostatni maks: <b>{perHand(last)} kg</b></> : 'Nie ma jeszcze maksa w tym ćwiczeniu. Cel możesz ustawić, a realizacja policzy się po teście.'}</p>
      <div className="grid2">{hands.map((h) => <Field key={h} label={`${{ P: 'Prawa', L: 'Lewa', B: 'Oburącz' }[h]} (kg)`}><NumInput label={`Cel ${h}`} value={kg[h]} placeholder="–" onChange={(n) => setKg({ ...kg, [h]: n })} /></Field>)}</div>
      {Object.keys(tip).length > 0 && <button type="button" className="ghost wide" onClick={() => { setKg(tip); setBy(addDays(now, 84)); }}>Realny na 12 tygodni: {perHand(tip)} kg</button>}
      <Field label="Do kiedy (opcjonalnie)"><input type="date" value={by} min={now} onChange={(e) => setBy(e.target.value)} /></Field>
      <button type="button" className="primary wide" disabled={!hands.some((h) => kg[h])} onClick={() => commit(kg)}>Zapisz cel</button>
      {hands.some((h) => ex.goals?.[h]) && <button type="button" className="danger wide" onClick={() => commit({})}>Usuń cel</button>}
    </Sheet>
  );
}
