import { hours, timeSpent } from './review.ts';
import { useState, type ReactNode } from 'react';
import { STYLE_NAME, total, type Split, type Style } from './analysis.ts';
import { allSeries, phases, type Phase, type Series } from './forecast.ts';
import { drift, lifts, planResults, weekly, type Measure, type PlanResult, type Reality } from './insight.ts';
import { addDays, daysBetween, fmt, fmtDate, plural, today } from './logic.ts';
import { VERDICT } from './status.ts';
import { useStore } from './store.ts';
import { Fold, go, useWide, useWidth } from './ui.tsx';

const STYLES: Style[] = ['strength', 'mass', 'endurance'];
const MONTHS = ['sty', 'lut', 'mar', 'kwi', 'maj', 'cze', 'lip', 'sie', 'wrz', 'paź', 'lis', 'gru'];
const one = (n: number) => fmt(Math.round(n * 10) / 10);
export const signed = (n: number) => `${n > 0.05 ? '+' : n < -0.05 ? '−' : ''}${one(Math.abs(n))}%`;
const dir = (n: number) => (n >= 1 ? 'up' : n <= -2 ? 'down' : 'muted');
const W = 360 /* sparklines */, L = 34, R = 6;

/** Everything the charts share, computed once per screen. */
export function useInsight() {
  const s = useStore(), now = today(), plan = phases(s.workouts, s.blocks, s.exercises, now), all = lifts(s.workouts, s.exercises), series = allSeries(s.workouts, s.exercises);
  return { s, now, plan, all, series, results: planResults(s.workouts, s.blocks, s.exercises, plan, all, series, now) };
}

export const StyleLegend = () => <span className="legend">{STYLES.map((k) => <span key={k}><i className={k} />{STYLE_NAME[k]}</span>)}</span>;
export function SplitBar({ split }: { split: Split }) {
  const sum = total(split);
  return <div className="split" role="img" aria-label={STYLES.map((k) => `${STYLE_NAME[k]} ${Math.round((split[k] / sum) * 100)}%`).join(', ')}>{STYLES.map((k) => split[k] > 0 && <i key={k} className={k} style={{ flexGrow: split[k] }} />)}</div>;
}

/** Sets a week by kind, with the plan's own number as a line across. */
export function WeekChart() {
  const { s, now, plan } = useInsight(), weeks = weekly(s.workouts, s.blocks, s.exercises, plan, now), [pick, setPick] = useState<number | null>(null), [box, W] = useWidth(340);
  if (!weeks.length) return <p className="empty">Wykres serii pojawi się po pierwszym treningu.</p>;
  const H = W > 600 ? 320 : 210, T = 24, B = 22, n = Math.max(weeks.length, 6), step = (W - L - R) / n, bw = Math.min(48, step - 4);
  const top = Math.max(10, ...weeks.map((w) => Math.max(total(w.split), w.target ?? 0))) * 1.05, y = (v: number) => T + (1 - v / top) * (H - T - B), x = (i: number) => L + i * step;
  const at = pick ?? Math.max(0, weeks.findLastIndex((k) => total(k.split) > 0)), w = weeks[at], grid = [5, 10, 20, 25, 50].find((g) => top / g <= 5) ?? 100;
  const groups = weeks.reduce<{ id: string | null; name: string; a: number; z: number }[]>((g, k, i) => { const l = g.at(-1); if (l && l.id === k.planId) l.z = i; else g.push({ id: k.planId, name: k.planName, a: i, z: i }); return g; }, []);
  return (
    <section className="card">
      <h2>Serie tydzień po tygodniu</h2>
      <figure className="chart" ref={box}>
        <div className="readout" aria-live="polite">
          <span>{fmtDate(w.from)} – {fmtDate(addDays(w.from, 6))}{at === weeks.length - 1 && ' · trwa'}{w.planName && ` · ${w.planName}`}</span>
          <div><span><b>{plural(total(w.split), 'seria', 'serie', 'serii')}</b>{w.target != null && ` z ${Math.round(w.target)} w planie`}</span><span>{STYLES.filter((k) => w.split[k]).map((k) => `${STYLE_NAME[k]} ${w.split[k]}`).join(' · ')}{w.sparrings > 0 && ` · ${plural(w.sparrings, 'sparing', 'sparingi', 'sparingów')}`}</span></div>
        </div>
        <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Serie ciężkie, średnie i lekkie w kolejnych tygodniach. Dane w tabeli poniżej.">
          {groups.map((g) => g.id && <g key={g.a}><line x1={x(g.a)} x2={x(g.a)} y1={8} y2={H - B} className="grid" /><svg x={x(g.a)} y="0" width={(g.z - g.a + 1) * step - 4} height={T}><text x="4" y="16" className="phase-name">{g.name}</text></svg></g>)}
          {Array.from({ length: Math.floor(top / grid) + 1 }, (_, i) => i * grid).map((v) => <g key={v}><line x1={L} x2={W - R} y1={y(v)} y2={y(v)} className="grid" /><text x={L - 5} y={y(v) + 4} textAnchor="end">{v}</text></g>)}
          {weeks.map((k, i) => {
            let sum = 0;
            return (
              <g key={k.from} opacity={pick == null || pick === i ? 1 : 0.45} onClick={() => setPick(pick === i ? null : i)}>
                <rect x={x(i)} y={T} width={step} height={H - T - B} fill="transparent" />
                {STYLES.map((q) => { if (!k.split[q]) return null; const a = y(sum + k.split[q]), z = y(sum); sum += k.split[q]; return <rect key={q} x={x(i) + (step - bw) / 2} y={a} width={bw} height={Math.max(1, z - a - 1.5)} rx="2" className={q} />; })}
                {k.target != null && <line x1={x(i) + 1} x2={x(i) + step - 1} y1={y(k.target)} y2={y(k.target)} className="target" />}
                {k.sparrings > 0 && <text x={x(i) + step / 2} y={y(sum) - 6} textAnchor="middle">{k.sparrings > 1 ? k.sparrings : ''}S</text>}
                {(i === 0 || k.from.slice(5, 7) !== weeks[i - 1].from.slice(5, 7)) && <text x={x(i) + step / 2} y={H - 6} textAnchor="middle">{MONTHS[Number(k.from.slice(5, 7)) - 1]}</text>}
              </g>
            );
          })}
        </svg>
        <figcaption className="legend">{STYLES.map((k) => <span key={k}><i className={k} />{STYLE_NAME[k]}</span>)}<span><i className="key target" />tyle zakłada plan</span>{weeks.some((k) => k.sparrings > 0) && <span>S = sparing</span>}</figcaption>
      </figure>
      <details><summary>Tabela tygodni</summary><table className="data"><thead><tr><th>Od</th><th>Siła</th><th>Masa</th><th>Wytrz.</th><th>Plan</th><th>Sparingi</th></tr></thead>
        <tbody>{[...weeks].reverse().map((k) => <tr key={k.from}><td>{fmtDate(k.from)}</td>{STYLES.map((q) => <td key={q}>{k.split[q]}</td>)}<td>{k.target == null ? '–' : Math.round(k.target)}</td><td>{k.sparrings || '–'}</td></tr>)}</tbody></table></details>
    </section>
  );
}

/** How much time training takes: the sums, week by week, and how long each training usually is. */
/** On a computer the long list waits behind a click, so that both charts stand level. */
const Usual = ({ wide, children }: { wide: boolean; children: ReactNode }) => wide ? <details><summary>Ile zwykle trwa każda sesja</summary>{children}</details> : <>{children}</>;
export function TimeCard() {
  const { s, now } = useInsight(), t = timeSpent(s.workouts, now), wide = useWide(), [pick, setPick] = useState<number | null>(null), [box, W] = useWidth(340);
  if (!t) return null;
  const H = W > 600 ? 220 : 170, T = 12, B = 22, n = Math.max(t.weeks.length, 6), step = (W - L - R) / n, bw = Math.min(48, step - 4), most = Math.max(60, ...t.weeks.map((w) => w.min)) * 1.05, grid = [30, 60, 120, 240].find((g) => most / g <= 4.5) ?? 480;
  const y = (v: number) => T + (1 - v / most) * (H - T - B), x = (i: number) => L + i * step, at = pick ?? t.weeks.length - 1, w = t.weeks[at];
  return (
    <section className="card">
      <h2>Czas treningów</h2>
      <div className="sums">{([['Ten tydzień', hours(t.week)], ['Ten miesiąc', hours(t.month)], ['Razem', hours(t.total)], ['Średni trening', hours(t.average)]] as const).map(([k, v]) => <span key={k}><small>{k}</small><b>{v}</b></span>)}</div>
      <figure className="chart" ref={box}>
        <div className="readout" aria-live="polite"><span>{fmtDate(w.from)} – {fmtDate(addDays(w.from, 6))}{at === t.weeks.length - 1 && ' · trwa'}</span><div><span><b>{hours(w.min)}</b> · {plural(w.count, 'trening', 'treningi', 'treningów')}</span></div></div>
        <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Czas treningów w kolejnych tygodniach">
          {Array.from({ length: Math.floor(most / grid) + 1 }, (_, i) => i * grid).map((v) => <g key={v}><line x1={L} x2={W - R} y1={y(v)} y2={y(v)} className="grid" /><text x={L - 5} y={y(v) + 4} textAnchor="end">{grid < 60 && v % 60 ? `${v}′` : v ? `${v / 60} h` : 0}</text></g>)}
          {t.weeks.map((k, i) => (
            <g key={k.from} opacity={pick == null || pick === i ? 1 : 0.45} onClick={() => setPick(pick === i ? null : i)}>
              <rect x={x(i)} y={T} width={step} height={H - T - B} fill="transparent" />
              {k.min > 0 && <rect x={x(i) + (step - bw) / 2} y={y(k.min)} width={bw} height={y(0) - y(k.min)} rx="2" className="timebar" />}
              {(i === 0 || k.from.slice(5, 7) !== t.weeks[i - 1].from.slice(5, 7)) && <text x={x(i) + step / 2} y={H - 6} textAnchor="middle">{MONTHS[Number(k.from.slice(5, 7)) - 1]}</text>}
            </g>
          ))}
        </svg>
      </figure>
      <Usual wide={wide}><h3>Ile zwykle trwa</h3>
      <div className="lines">{t.days.map((d) => <div key={d.title}><span>{d.title}<small>{plural(d.count, 'raz', 'razy', 'razy')}</small></span><b>{hours(d.min)}</b></div>)}
        {t.perSet > 0 && <div><span>Jedna seria<small>razem z przerwą i rozgrzewką</small></span><b>{fmt(Math.round(t.perSet * 10) / 10)} min</b></div>}</div>
      {t.unknown > 0 && <p className="muted">Bez czasu: {plural(t.unknown, 'trening', 'treningi', 'treningów')} (dopisane później, krótsze niż 5 min albo dłuższe niż 4 h).</p>}</Usual>
    </section>
  );
}

/** One small line per result on a common time axis, so growth can be read against the plans above. */
/** Working weights only; the maxes have their own chart. */
/** Average change of both hands from the first result to the last, in percent. */
export const grown = (r: Series) => { const v = r.hands.flatMap((h) => { const p = r.points.filter((q) => q.kg[h]); return p.length > 1 ? [(p.at(-1)!.kg[h]! / p[0].kg[h]! - 1) * 100] : []; }); return v.reduce((a, b) => a + b, 0) / Math.max(1, v.length); };
export function Growth({ onPick, picked }: { onPick?: (key: string) => void; picked?: string }) {
  const { now, plan, series } = useInsight(), wide = useWide();
  const rows = series.filter((x) => x.kind === 'work' && x.points.length > 1);
  if (!rows.length) return <p className="empty">Wykresy przyrostów pojawią się po drugim wyniku tego samego ćwiczenia.</p>;
  const from = rows.map((x) => x.points[0].date).sort()[0], span = Math.max(14, daysBetween(from, now)), x = (d: string) => (daysBetween(from, d) / span) * (W - 12) + 6, past = plan.filter((p) => p.to >= from);
  const group = (kind: Series['kind'], title: string) => {
    const list = rows.filter((r) => r.kind === kind).map((r) => ({ r, d: grown(r) })).sort((a, b) => b.d - a.d);
    return list.length > 0 && <><h3>{title}</h3>{list.map(({ r, d }) => <Row key={r.key} r={r} d={d} />)}</>;
  };
  const Row = ({ r, d }: { r: Series; d: number }) => {
    const v = r.points.flatMap((p) => Object.values(p.kg)), lo = Math.min(...v), hi = Math.max(...v), y = (n: number) => 40 - ((n - lo) / (hi - lo || 1)) * 32;
    return (
      <button type="button" className="spark" aria-pressed={picked === r.key} onClick={() => onPick?.(r.key)}>
        <span><b>{r.name}</b><small>{r.detail}</small></span><b className={dir(d)}>{signed(d)}</b>
        <svg viewBox={`0 0 ${W} 48`} className="chart" aria-hidden="true" preserveAspectRatio={wide ? 'none' : undefined}>
          {past.map((p) => { const a = Math.max(0, x(p.from)), z = Math.min(W, x([p.to, now].sort()[0])); return <g key={p.id}><rect x={a} y="0" width={Math.max(0, z - a)} height="48" className={`phase ${p.focus(r.direction) === 'progress' ? 'focus' : ''}`} /><line x1={a} x2={a} y1="0" y2="48" className="grid" /></g>; })}
          {r.hands.map((h) => { const pts = r.points.filter((p) => p.kg[h]), q = pts.at(-1); return <g key={h}><path className={`line ${h}`} d={pts.map((p, i) => `${i ? 'L' : 'M'}${x(p.date).toFixed(1)},${y(p.kg[h]!).toFixed(1)}`).join('')} />{q && <circle cx={x(q.date)} cy={y(q.kg[h]!)} r="4" className={`dot ${h}`} />}</g>; })}
        </svg>
        <small>{r.hands.map((h) => { const p = r.points.filter((q) => q.kg[h]); return p.length ? `${h === 'B' ? '' : `${h} `}${fmt(p[0].kg[h])} → ${fmt(p.at(-1)!.kg[h])}` : ''; }).filter(Boolean).join(' · ')} kg</small>
      </button>
    );
  };
  return (
    <section className="card growth">
      <h2>Jak rosły wyniki</h2>
      {!wide && <PlanAxis plan={past} from={from} now={now} x={x} />}
      {group('work', 'Ciężary robocze')}
      <span className="legend"><span><i className="key P" />prawa</span><span><i className="key L" />lewa</span><span>tło: plan rozwijał ten kierunek</span></span>
    </section>
  );
}
function PlanAxis({ plan, from, now, x }: { plan: Phase[]; from: string; now: string; x: (d: string) => number }) {
  return (
    <div className="axis">
      <span className="blockline"><small>{fmtDate(from)}</small><small>dziś</small></span>
      <svg viewBox={`0 0 ${W} 22`} className="chart" role="img" aria-label={`Plany: ${plan.map((p) => `${p.name} od ${fmtDate(p.from)}`).join(', ')}`}>
        {plan.map((p) => { const a = Math.max(0, x(p.from)), z = Math.min(W, x([p.to, now].sort()[0])); return <svg key={p.id} x={a} y="0" width={Math.max(3, z - a - 2)} height="22"><rect width="100%" height="22" rx="4" className="band" />{z - a > p.name.length * 7 && <text x="6" y="15" className="phase-name">{p.name}</text>}</svg>; })}
        {(() => { const p = plan.at(-1), a = p && Math.max(0, x(p.from)); return p && W - a! <= p.name.length * 7 && <text x={a! - 6} y="15" textAnchor="end" className="phase-name">{p.name}</text>; })()}
      </svg>
    </div>
  );
}

/** How far the training is from the plan's definition. */
const share = (a: number, b: number) => (b ? Math.round((a / b) * 100) : 0);
export function RealityCard({ r, title, children }: { r: Reality; title: string; children?: ReactNode }) {
  const Meter = ({ label, a, b }: { label: string; a: number; b: number }) => <div className="meter"><span>{label}</span><b>{a} / {b}</b><div className="track"><i style={{ width: `${Math.min(100, share(a, b))}%` }} /></div></div>;
  return (
    <section className="card reality">
      <h2>{title}</h2>
      <ul>{drift(r).map((t) => <li key={t}>{t}</li>)}</ul>
      <Meter label="Treningi do dziś" a={r.trainings.done} b={r.trainings.planned} />
      <Meter label="Serie w zrobionych treningach" a={r.sets.done} b={r.sets.planned} />
      {children}
    </section>
  );
}
/** The same, exercise by exercise and muscle by muscle. */
export function RealityDetails({ r }: { r: Reality }) {
  const top = Math.max(...r.muscles.map((m) => Math.max(m.done, m.planned)), 1);
  const low = (list: { done: number; planned: number }[]) => { const n = list.filter((x) => x.planned && x.done < x.planned * 0.7).length; return n ? `${n} poniżej 70% planu` : 'zgodnie z planem'; };
  return (
    <>
    <Fold always title="Ćwiczenia: serie i rodzaj pracy" note={low(r.exercises)}><section className="card reality">
      <h3>Rodzaj pracy</h3>
      <div className="pair"><small>plan</small>{total(r.split.planned) > 0 && <SplitBar split={r.split.planned} />}<small>zrobione</small>{total(r.split.done) > 0 && <SplitBar split={r.split.done} />}</div>
      <StyleLegend />
      <h3>Ćwiczenia: zrobione serie z planowanych</h3>
      <div className="gaps">{r.exercises.map((e) => <div key={e.key}><span>{e.name}</span><div className="track">{e.planned > 0 && <i className={e.done / e.planned < 0.7 ? 'bad' : ''} style={{ width: `${Math.min(100, share(e.done, e.planned))}%` }} />}</div><b>{e.planned ? `${e.done}/${e.planned}` : `+${e.done}`}</b></div>)}</div>
      {r.exercises.some((e) => !e.planned) && <small className="muted">+ = serie, których nie wymaga plan (dodane albo opcjonalne)</small>}
    </section></Fold>
    <Fold always title="Mięśnie: serie na tydzień" note={low(r.muscles)}><section className="card reality">
      <div className="gaps">{r.muscles.map((m) => <div key={m.name}><span>{m.name}{m.priority && ' ★'}</span><div className="track"><i className={m.planned && m.done < m.planned * 0.7 ? 'bad' : ''} style={{ width: `${(m.done / top) * 100}%` }} /><u style={{ left: `${(m.planned / top) * 100}%` }} /></div><b>{one(m.done)}/{one(m.planned)}</b></div>)}</div>
      <span className="legend"><span><i className="key target up" />tyle zakłada plan</span><span><i className="bad" />poniżej 70% planu</span><span>★ rozwijane w planie</span></span>
    </section></Fold>
    </>
  );
}

/** Plans side by side: growth, the kind of work and how much of it was done. */
/** Rated from the second training on, so it also says how much that is worth. */
export const Sure = ({ r }: { r: PlanResult }) => r.sure > 0 && <p className="sure"><i aria-hidden="true">{[1, 2, 3].map((n) => <b key={n} className={n <= r.sure ? 'on' : ''} />)}</i>Pewność oceny: {['', 'mała', 'średnia', 'duża'][r.sure]}{r.sure < 3 && ', każdy trening ją poprawia'}</p>;
/** The lifts the plan is measured by: from its start until now. */
export function Measures({ list }: { list: Measure[] }) {
  return list.length > 0 && <div className="lines">{list.map((m) => <div key={m.exerciseId}><span>{m.name}<small>{m.hands.length ? `${m.hands.map((h) => `${h.hand === 'B' ? '' : `${h.hand} `}${m.pct == null ? one(h.is) : `${one(h.was)} → ${one(h.is)}`}`).join(' · ')} kg` : 'jeszcze bez maksa'}{m.pct != null && (m.tested ? ' · potwierdzone testem' : ' · szacunek z treningów')}{m.pct == null && m.hands.length > 0 && ' · czeka na treningi albo test'}</small></span><b className={m.pct == null ? 'muted' : dir(m.pct)}>{m.pct == null ? '–' : signed(m.pct)}</b></div>)}</div>;
}
/** Change of strength, direction by direction. */
export function Gains({ r, top = Math.max(5, ...r.gains.map((g) => Math.abs(g.pct))) }: { r: PlanResult; top?: number }) {
  return r.gains.length > 0 && <div className="gaps">{r.measures.length > 0 && <h3>Kierunki, z serii i maksów</h3>}{r.gains.map((g) => <div key={g.direction}><span>{g.direction}{g.focus && ' ★'}</span><div className="track mid"><i className={dir(g.pct)} style={{ width: `${(Math.abs(g.pct) / top) * 50}%`, [g.pct < 0 ? 'right' : 'left']: '50%' }} /></div><b>{signed(g.pct)}</b></div>)}</div>;
}
export function PlanCards({ results }: { results: PlanResult[] }) {
  if (!results.length) return <p className="empty">Efekty planu pojawią się po pierwszych treningach.</p>;
  const top = Math.max(5, ...results.flatMap((r) => r.gains.map((g) => Math.abs(g.pct))));
  return <div className="column">{results.map((r) => (
    <section key={r.block.id} className="card planres">
      <span className="blockline"><b>{r.block.name}</b><span>{r.block.status === 'active' ? 'trwa' : fmtDate(r.real.to)}</span></span>
      <div className={`verdict ${r.grade}`}><i aria-hidden="true">{VERDICT[r.grade][0]}</i><span><b>{r.gain == null ? 'Bez oceny' : `${r.early ? 'Wstępnie: ' : ''}${signed(r.gain)} ${r.measures.length ? 'w ćwiczeniach testujących' : 'w priorytetach'}`}</b><small>{r.text}</small></span></div>
      <Sure r={r} />
      <Measures list={r.measures} />
      <Gains r={r} top={top} />
      <p className="muted">{Math.round(r.weeks)} tyg. · {plural(r.real.trainings.done, 'trening', 'treningi', 'treningów')} z {r.real.trainings.planned} · {Math.round(total(r.split) / r.weeks)} serii na tydzień</p>
      {total(r.split) > 0 && <><SplitBar split={r.split} /><StyleLegend /></>}
      <button type="button" className="ghost" onClick={() => go(`raport/${r.block.id}`)}>Pełny raport</button>
    </section>
  ))}</div>;
}
