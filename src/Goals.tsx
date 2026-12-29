import { Fragment, useState } from 'react';
import type { Exercise, PerHand } from './types.ts';
import { Thumb } from './Dir.tsx';
import { ProgressChart } from './Chart.tsx';
import { Builders, maxOutlook } from './Builders.tsx';
import { AHEAD, type Forecast, type Series } from './forecast.ts';
import { goalView, lastOf, maxSeries, realistic, weeksTo, withGoals, type GoalState, type GoalView } from './goals.ts';
import type { Estimate } from './insight.ts';
import { useInsight } from './Insight.tsx';
import { addDays, fmt, fmtDate, handsOf } from './logic.ts';
import { save } from './store.ts';
import { beginTest, ExercisePicker } from './Training.tsx';
import { Field, More, Header, NumInput, Sheet, Sub, useWide } from './ui.tsx';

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
    const m = own ?? maxSeries(series, ex), none: ReturnType<typeof maxOutlook> = { by: [], pace: null, usual: null, e: [], f: [] };
    return { m, ...(m ? maxOutlook(m, { series, all, plan, now, exercises: s.exercises, block: s.blocks.find((b) => b.status === 'active') }) : none) };
  };
  const views = s.exercises.flatMap((ex) => { const { m, f, e } = look(ex); return goalView(ex, m, f, e) ?? []; })
    .sort((a, b) => Number(a.state === 'reached') - Number(b.state === 'reached') || (a.by ?? '9').localeCompare(b.by ?? '9') || b.part - a.part);
  return { s, now, plan, series, all, look, views };
}

const pct = (n: number) => `${n > 0 ? '+' : n < 0 ? '−' : ''}${one(Math.abs(n) * 100)}%`;
/** Which lifts moved the estimate, so that the number can be checked. */
export const EstimateWhy = ({ e }: { e: Estimate & { hand?: string } }) => (
  <details className="estwhy"><summary>Skąd szacunek na dziś{e.hand === 'P' && ' (prawa)'}</summary>
    <div className="lines">{e.from.slice(0, 5).map((x) => <div key={x.name}><span>{x.name}<small>{x.part === 1 ? 'to samo ćwiczenie, liczy się w całości' : `te same mięśnie, liczę ${Math.round(x.part * 100)}% przyrostu`}</small></span><b>{pct(x.gain)}</b></div>)}</div>
    <small className="muted">Przyrost serii roboczych od ostatniego testu. {e.same ? '' : 'Siła przenosi się między ćwiczeniami tylko częściowo, więc to ostrożny szacunek. '}Prawdziwy maks pokaże test.</small>
  </details>
);
/** Results so far, twelve weeks of forecast and the goal. */
export const MaxChart = ({ ex, m, f, plan, now, height = 190 }: { ex: Exercise; m: Series; f: Forecast[]; plan: ReturnType<typeof useInsight>['plan']; now: string; height?: number }) =>
  <ProgressChart compact far height={height} series={m} plan={plan} goals={ex.goals ?? {}} now={now} forecasts={f.map((x) => ({ ...x, points: x.points.filter((p) => p.date <= addDays(now, AHEAD)) }))} />;

export function GoalsScreen() {
  const { s, now, plan, look, views } = useGoals();
  const [picking, setPicking] = useState(false), [editing, setEditing] = useState<string | null>(null), wide = useWide();
  const done = s.exercises.flatMap((ex) => (ex.goalInfo?.done ?? []).map((d) => ({ ...d, name: ex.name }))).sort((a, b) => b.date.localeCompare(a.date));
  const active = s.blocks.find((b) => b.status === 'active'), phase = plan.find((p) => p.id === active?.id), edited = s.exercises.find((e) => e.id === editing);
  /** An achieved goal goes to the list below and makes room for a higher one. */
  const next = (v: GoalView) => {
    const date = v.hands.map((h) => h.reached!).sort().at(-1)!;
    save('exercises', { ...v.exercise, goals: {}, goalInfo: { done: [...(v.exercise.goalInfo?.done ?? []), { date, kg: v.exercise.goals! }] } });
    setEditing(v.exercise.id);
  };
  return (
    <main className="broad">
      <Header title="Postęp"><button type="button" className="primary" onClick={() => setPicking(true)}>+ Nowy cel</button></Header>
      <Sub of="postep" at="cele" />
      {!views.length && <p className="empty">Ustaw cel: jaki maks i do kiedy. Zobaczysz, ile już zrobione i czy zdążysz.</p>}
      <div className="aimgrid">{views.map((v) => {
        const { m, f, e, by, pace } = look(v.exercise), [cls, icon, text] = LABEL[v.state], role = phase?.focus(v.exercise.direction);
        return (
          <section key={v.exercise.id} className="card aim">
            <span className="blockline"><b className="named"><Thumb ex={v.exercise} />{v.exercise.name}</b><button type="button" className="tag" aria-label={`Zmień cel: ${v.exercise.name}`} onClick={() => setEditing(v.exercise.id)}>Zmień</button></span>
            <div className="aimbody"><div className="column">
            <div className={`verdict ${cls}`}><i aria-hidden="true">{icon}</i><span><b>{text}</b><small>{v.by ? `termin ${fmtDate(v.by)}${v.state === 'reached' ? '' : v.by < now ? ', minął' : `, za ${weeksTo(now, v.by)} tyg.`}` : 'bez terminu'}</small></span></div>
            {wide ? <table className="data aimtable"><thead><tr><th /><th className="r">Ostatni test</th><th className="r">Dziś, szacunek</th><th className="r">Cel</th><th className="r">Brakuje</th></tr></thead><tbody>{v.hands.map((h) => { const left = h.last == null ? null : h.goal - (h.today ?? h.last); return (
              <Fragment key={h.hand}><tr><th>{h.hand === 'B' ? 'Oburącz' : h.hand === 'P' ? 'Prawa' : 'Lewa'}</th><td className="r">{h.last == null ? '–' : fmt(h.last)}</td><td className="r">{h.today == null ? '–' : `ok. ${one(h.today)}`}</td><td className="r"><b>{fmt(h.goal)} kg</b></td><td className="r">{h.reached ? '✓' : left == null ? '–' : left <= 0 ? 'zrób test' : `${one(left)} kg`}</td></tr>
                <tr className="bar"><td colSpan={5}><span className="track"><i className={h.hand} style={{ width: `${Math.min(100, Math.max(3, (h.today != null ? h.todayPart : h.part) * 100))}%` }} /></span></td></tr></Fragment>); })}</tbody></table>
            : <div className={`goalrings n${v.hands.length}`}>{v.hands.map((h) => (
              <div key={h.hand} className={`hand-${h.hand}`}>
                <span className="blockline"><span>{h.hand === 'B' ? 'Oburącz' : h.hand === 'P' ? 'Prawa' : 'Lewa'}</span></span><b>{h.today != null && 'ok. '}{h.last == null ? '–' : fmt(h.today ?? h.last)} / {fmt(h.goal)} kg</b>
                <span className="track"><i style={{ width: `${Math.min(100, Math.max(3, (h.today != null ? h.todayPart : h.part) * 100))}%` }} /></span>
                <small>{h.reached ? `osiągnięty ${fmtDate(h.reached)}` : h.last == null ? '' : h.today != null && h.today >= h.goal ? 'zrób test' : `brakuje ${one(h.goal - (h.today ?? h.last))} kg`}</small>
              </div>
            ))}</div>}
            {v.state !== 'reached' && v.state !== 'noMax' && phase && role !== 'progress' && !(pace && pace > 0) && <p className="notice">{role === 'size' ? `Obecny plan buduje tu mięsień (${v.exercise.direction.toLowerCase()}), nie maksa, więc prognozę rysuję płasko.` : `Obecny plan nie rozwija tego kierunku (${v.exercise.direction.toLowerCase()}), więc cel stoi.`}</p>}
            {v.state === 'noMax' && <button type="button" className="ghost" onClick={() => beginTest([v.exercise])}>Zacznij test maksów</button>}
            {v.state === 'reached' && <button type="button" className="primary" onClick={() => next(v)}>Ustaw wyższy cel</button>}
            </div>{m && <div className="column"><MaxChart ex={v.exercise} m={m} f={f} plan={plan} now={now} height={230} /><More><div className="lines">{v.hands.map((h) => <div key={h.hand}><span>{h.hand === 'B' ? 'Oburącz' : h.hand === 'P' ? 'Prawa' : 'Lewa'}<small>{[h.last != null && `ostatni test ${fmt(h.last)} kg`, h.start != null && `start ${fmt(h.start)}`, !h.reached && h.last != null && (h.hit ? `prognoza: ok. ${fmtDate(h.hit)}` : 'prognoza nie sięga celu'), !h.reached && v.by && v.by > now && h.byThen != null && h.byThen < h.goal && `w terminie ok. ${one(h.byThen)} kg`, !h.reached && v.by && v.by > now && h.chance != null && `szansa ok. ${Math.round(h.chance * 100)}%`].filter(Boolean).join(' · ')}</small></span></div>)}</div>
              {e.length > 0 && v.state !== 'reached' && <EstimateWhy e={e[0]} />}{phase && v.state !== 'reached' && <Builders by={by} f={f} now={now} />}</More></div>}</div>
          </section>
        );
      })}</div>
      {done.length > 0 && <section className="card facts"><h2>Osiągnięte cele</h2>{done.map((d, i) => <div key={i}><span>{d.name}<small>{fmtDate(d.date)}</small></span><b>{perHand(d.kg)} kg</b></div>)}</section>}
      {picking && <ExercisePicker tests onClose={() => setPicking(false)} onPick={(ex) => { setPicking(false); setEditing(ex.id); }} />}
      {edited && <GoalForm ex={edited} m={look(edited).m} f={look(edited).f} now={now} onClose={() => setEditing(null)} />}
    </main>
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
