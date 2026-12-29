import { useId, useState, type PointerEvent } from 'react';
import type { Hand } from './types.ts';
import { at, type Forecast, type Phase, type Series } from './forecast.ts';
import { addDays, daysBetween, fmt, fmtDate } from './logic.ts';
import { useWidth } from './ui.tsx';

const L = 36, R = 54, T = 28, B = 24;
const NAME: Record<Hand, string> = { P: 'Prawa', L: 'Lewa', B: 'Oburącz' };
const MONTHS = ['sty', 'lut', 'mar', 'kwi', 'maj', 'cze', 'lip', 'sie', 'wrz', 'paź', 'lis', 'gru'];
const one = (n: number) => fmt(Math.round(n * 10) / 10);

function ticks(lo: number, hi: number): number[] {
  const step = [0.5, 1, 2, 2.5, 5, 10, 20, 25, 50].find((s) => (hi - lo) / s <= 5) ?? 100;
  const out: number[] = [];
  for (let v = Math.ceil(lo / step) * step; v <= hi + 1e-9; v += step) out.push(Math.round(v * 100) / 100);
  return out;
}

/** Results as solid lines, the forecast dashed with its range, blocks as bands behind. */
export function ProgressChart({ series, forecasts, plan, goals, now, height = 250, compact = false, marks = [], far = false }: { /** Draws a goal however far above it is. */ far?: boolean; /** Changes of the plan. */ marks?: { date: string; text: string }[]; height?: number; /** Without the legend, for a small chart among others. */ compact?: boolean; series: Series; forecasts: Forecast[]; plan: Phase[]; goals: Partial<Record<Hand, number | null>>; now: string }) {
  const [box, W] = useWidth(340), H = height, uid = useId();
  const [picked, setPicked] = useState<string | null>(null);
  const first = series.points[0].date, end = [now, series.points.at(-1)!.date, ...forecasts.map((f) => f.points.at(-1)!.date)].sort().at(-1)!;
  const from = addDays(first, -3), to = addDays(end, 3), span = Math.max(1, daysBetween(from, to));
  const actual = series.points.flatMap((p) => series.hands.flatMap((h) => p.kg[h] ?? []));
  const top = Math.max(...actual, ...forecasts.flatMap((f) => f.points.map((p) => p.hi)));
  const low = Math.min(...actual, ...forecasts.flatMap((f) => [...f.points.map((p) => p.lo), ...f.curve.map((p) => p.v)]));
  // A goal far above would flatten the lines: then it is only named in the text below.
  const near = series.hands.filter((h) => goals[h] && (far || goals[h]! <= top * 1.12) && goals[h]! >= low);
  const hi0 = Math.max(top, ...near.map((h) => goals[h]!)), pad = Math.max(0.5, (hi0 - low) * 0.08), lo = low - pad, hi = hi0 + pad;
  const x = (d: string) => L + (daysBetween(from, d) / span) * (W - L - R);
  const y = (v: number) => T + ((hi - v) / (hi - lo)) * (H - T - B);
  const line = (pts: { d: string; v: number }[]) => pts.map((p, i) => `${i ? 'L' : 'M'}${x(p.d).toFixed(1)},${y(p.v).toFixed(1)}`).join('');

  const months: string[] = [];
  for (let d = `${from.slice(0, 7)}-01`; d <= to; d = `${addDays(d, 32).slice(0, 7)}-01`) if (d >= from) months.push(d);
  const every = Math.ceil(months.length / Math.max(4, W / 70));
  const dates = [...new Set([...series.points.map((p) => p.date), ...forecasts.flatMap((f) => f.points.map((p) => p.date))])].sort();
  const move = (e: PointerEvent<SVGSVGElement>) => {
    const r = e.currentTarget.getBoundingClientRect(), px = ((e.clientX - r.left) / r.width) * W;
    setPicked(dates.reduce((a, d) => (Math.abs(x(d) - px) < Math.abs(x(a) - px) ? d : a)));
  };
  const lastDate = series.points.at(-1)!.date, shown = picked && dates.includes(picked) ? picked : lastDate, future = shown > lastDate;
  const real = series.points.find((p) => p.date === shown);
  const stage = plan.find((p) => shown >= p.from && shown <= p.to);
  // End labels stay readable when the lines finish close together.
  const ends = series.hands.flatMap((h) => {
    const f = forecasts.find((q) => q.hand === h)?.points.at(-1), p = series.points.filter((q) => q.kg[h] != null).at(-1);
    return f ? [{ h, v: f.mid, d: f.date }] : p ? [{ h, v: p.kg[h]!, d: p.date }] : [];
  });
  const clash = ends.length === 2 && Math.abs(y(ends[0].v) - y(ends[1].v)) < 16;
  const labelY = (i: number) => (clash ? (y(ends[0].v) + y(ends[1].v)) / 2 + ((ends[i].v > ends[1 - i].v || (ends[i].v === ends[1 - i].v && !i)) ? -8 : 8) : y(ends[i].v));

  return (
    <figure className="chart" ref={box}>
      {!compact && <div className="readout" aria-live="polite">
        <span>{fmtDate(shown)}{future && ' · prognoza'}{marks.filter((m) => m.date === shown).map((m) => ` · zmiana: ${m.text}`)}{stage && ` · ${stage.name}`}</span>
        <div>{series.hands.map((h) => {
          const f = forecasts.find((q) => q.hand === h), p = future && f ? at(f, shown) : null, v = future ? p?.mid : real?.kg[h];
          return <span key={h}><i className={`key ${h}`} />{v == null ? '–' : <b>{future ? one(v) : fmt(v)} kg</b>} {NAME[h]}{p && <small> {one(p.lo)}–{one(p.hi)}</small>}</span>;
        })}</div>
      </div>}
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`${series.name}: wykres wyników i prognozy, dane w tabeli poniżej`} onPointerMove={move} onPointerDown={move} onPointerLeave={(e) => e.pointerType === 'mouse' && setPicked(null)}>
        <defs>{plan.map((p) => <clipPath key={p.id} id={`c-${uid}-${p.id}`}><rect x={Math.max(L, x(p.from))} y="0" width={Math.max(0, Math.min(W - R, x(p.to)) - Math.max(L, x(p.from)) - 3)} height={T} /></clipPath>)}</defs>
        {plan.filter((p) => p.to >= from && p.from <= to).map((p) => {
          const a = Math.max(L, x(p.from)), z = Math.min(W - R, x(p.to)), focus = p.focus(series.direction) === 'progress';
          return <g key={p.id}><rect x={a} y={T} width={Math.max(0, z - a)} height={H - T - B} className={`phase ${focus ? 'focus' : ''}`} /><line x1={a} x2={a} y1={T - 14} y2={H - B} className="grid" /><text x={a + 4} y={T - 6} clipPath={`url(#c-${uid}-${p.id})`} className="phase-name">{focus ? '★ ' : ''}{p.name}</text></g>;
        })}
        {ticks(lo, hi).map((v) => <g key={v}><line x1={L} x2={W - R} y1={y(v)} y2={y(v)} className="grid" /><text x={L - 5} y={y(v) + 3.5} textAnchor="end">{fmt(v)}</text></g>)}
        {months.filter((_, i) => i % every === 0).map((d) => <text key={d} x={x(d)} y={H - 8} textAnchor="middle">{MONTHS[Number(d.slice(5, 7)) - 1]}</text>)}
        {near.map((h, i) => <g key={h}><line x1={L} x2={W - R} y1={y(goals[h]!)} y2={y(goals[h]!)} className="goal" /><text x={L + 4 + (i && Math.abs(y(goals[h]!) - y(goals[near[0]]!)) < 14 ? 60 : 0)} y={y(goals[h]!) - 4}>cel {h === 'B' ? '' : h} {fmt(goals[h])}</text></g>)}
        {marks.filter((m) => m.date >= first).map((m) => <g key={m.date + m.text} className="planmark"><line x1={x(m.date)} x2={x(m.date)} y1={T} y2={H - B} /><path d={`M${x(m.date) - 5},${H - B}h10l-5,-8z`} /></g>)}
        {forecasts.length > 0 && now > first && <line x1={x(now)} x2={x(now)} y1={T} y2={H - B} className="now" />}
        {forecasts.map((f) => <path key={f.hand} className={`range ${f.hand}`} d={`${line(f.points.map((p) => ({ d: p.date, v: p.hi })))}${line([...f.points].reverse().map((p) => ({ d: p.date, v: p.lo }))).replace('M', 'L')}Z`} />)}
        {forecasts.filter((f) => f.curve.length).map((f) => <path key={f.hand} className={`line fit ${f.hand}`} d={line(f.curve.map((p) => ({ d: p.date, v: p.v })))} />)}
        {forecasts.map((f) => <path key={f.hand} className={`line dashed ${f.hand}`} d={line(f.points.map((p) => ({ d: p.date, v: p.mid })))} />)}
        {series.hands.map((h) => {
          const pts = series.points.filter((p) => p.kg[h] != null).map((p) => ({ d: p.date, v: p.kg[h]! }));
          return <g key={h}><path className={`line ${h}`} d={line(pts)} />{pts.length <= 40 && pts.map((p) => <circle key={p.d} cx={x(p.d)} cy={y(p.v)} r="4" className={`dot ${h}`} />)}</g>;
        })}
        {picked && <line x1={x(shown)} x2={x(shown)} y1={T} y2={H - B} className="cross" />}
        {ends.map((e, i) => <text key={e.h} x={x(e.d) + 6} y={labelY(i) + 4} className="end">{e.h === 'B' ? '' : `${e.h} `}{one(e.v)}</text>)}
      </svg>
      {!compact && <figcaption className="legend">
        {series.hands.map((h) => <span key={h}><i className={`key ${h}`} />{NAME[h]}</span>)}
        {forecasts.length > 0 && <span><i className="key dash" />prognoza i jej zakres</span>}
        {forecasts.some((f) => f.curve.length) && <span>blada linia: dopasowana krzywa</span>}
        {marks.some((m) => m.date >= first) && <span>▲ zmiana w planie</span>}
        {plan.length > 0 && <span>★ plan rozwija ten kierunek</span>}
      </figcaption>}
    </figure>
  );
}
