import { useState, type CSSProperties } from 'react';
import type { Hand } from './types.ts';
import { dirClass } from './Dir.tsx';
import type { Series } from './forecast.ts';
import { addDays, daysBetween, fmt, fmtDate } from './logic.ts';
import { Chips, useWidth } from './ui.tsx';

const MONTHS = ['sty', 'lut', 'mar', 'kwi', 'maj', 'cze', 'lip', 'sie', 'wrz', 'paź', 'lis', 'gru'];
const L = 34, T = 12, B = 24;
const SHAPES = ['M-4.5,0a4.5,4.5 0 1,0 9,0a4.5,4.5 0 1,0 -9,0z', 'M-4,-4h8v8h-8z', 'M0,-5.5l5.5,9.5h-11z', 'M0,-5.5l5.5,5.5l-5.5,5.5l-5.5,-5.5z'];
const lastOf = (s: Series, h: Hand) => s.points.filter((p) => p.kg[h] != null).at(-1);

/** Every tested max on one chart: the shade follows the order of the rows, dashes are the left hand. The rows below name the lines and pick one out. */
export function MaxesChart({ list, height = 260, brief }: { list: Series[]; height?: number; /** Names in a few words instead of rows. */ brief?: boolean }) {
  const [box, W] = useWidth(320), [pick, setPick] = useState<string | null>(null), [side, setSide] = useState<'PL' | 'P' | 'L'>('P');
  const rows = [...list].sort((a, b) => Math.max(...b.hands.map((h) => lastOf(b, h)?.kg[h] ?? 0)) - Math.max(...a.hands.map((h) => lastOf(a, h)?.kg[h] ?? 0)));
  // From the strongest to the palest shade, in the order of the rows.
  const shade = (s: Series) => ({ '--c': `color-mix(in srgb, var(--hand-p) ${Math.round(100 - (rows.indexOf(s) / Math.max(1, rows.length - 1)) * 100)}%, var(--pale))` }) as CSSProperties;
  const lines = rows.flatMap((s) => s.hands.filter((h) => h === 'B' || side.includes(h)).map((h) => ({ s, h, pts: s.points.filter((p) => p.kg[h] != null) }))).filter((x) => x.pts.length);
  if (!lines.length) return null;
  const values = lines.flatMap((x) => x.pts.map((p) => p.kg[x.h]!)), step = [1, 2, 5, 10, 20, 50].find((n) => (Math.max(...values) - Math.min(...values)) / n <= 5) ?? 100;
  const lo = Math.max(0, Math.floor(Math.min(...values) / step - 0.2) * step), hi = Math.max(lo + step, Math.ceil(Math.max(...values) / step + 0.2) * step);
  const from = lines.map((x) => x.pts[0].date).sort()[0], end = lines.map((x) => x.pts.at(-1)!.date).sort().at(-1)!, start = daysBetween(from, end) < 28 ? addDays(end, -28) : from, span = daysBetween(start, end);
  // On a wide chart the lines carry their names, so no legend is needed there.
  const named = W > 560, R = named ? 200 : 40;
  const x = (d: string) => L + (daysBetween(start, d) / span) * (W - L - R), y = (v: number) => T + (1 - (v - lo) / (hi - lo)) * (height - T - B);
  const months: string[] = [];
  for (let d = `${start.slice(0, 7)}-01`; d <= end; d = `${addDays(d, 32).slice(0, 7)}-01`) if (d >= start) months.push(d);
  const every = Math.ceil(months.length / Math.max(1, (W - L - R) / 46)), twoSided = rows.some((s) => s.hands.length > 1);
  // Labels at the line ends, pushed apart so that they never cover each other; what does not fit is still in the rows.
  const ends = lines.filter((q) => !pick || q.s.key === pick).map((q) => ({ ...q, at: y(q.pts.at(-1)!.kg[q.h]!) })).sort((a, b) => a.at - b.at);
  let free = 0;
  const labels = ends.flatMap((q) => { const at = Math.max(q.at, free); if (at - q.at > (named ? 60 : 10)) return []; free = at + 17; return [{ ...q, at }]; });
  return (
    <div className="allmax">
      {twoSided && <Chips label="Ręka na wykresie" options={[['P', 'Prawa'], ['L', 'Lewa'], ['PL', 'Obie']]} value={side} onChange={setSide} />}
      <figure className="chart" ref={box}>
        <svg viewBox={`0 0 ${W} ${height}`} role="img" aria-label="Wszystkie maksy w czasie, w kilogramach. Ostatnie wartości są na liście poniżej.">
          {Array.from({ length: Math.round((hi - lo) / step) + 1 }, (_, i) => lo + i * step).map((v) => <g key={v}><line x1={L} x2={W - R} y1={y(v)} y2={y(v)} className="grid" /><text x={L - 5} y={y(v) + 4} textAnchor="end">{v}</text></g>)}
          {months.map((d, i) => i % every === 0 && <text key={d} x={x(d)} y={height - 5} textAnchor="middle">{MONTHS[Number(d.slice(5, 7)) - 1]}</text>)}
          {lines.map(({ s, h, pts }) => (
            <g key={s.key + h} style={shade(s)} className={`maxline ${dirClass(s.direction)} ${h} ${pick && pick !== s.key ? 'dim' : ''}`} onClick={() => setPick(pick === s.key ? null : s.key)}>
              <path d={pts.map((p, i) => `${i ? 'L' : 'M'}${x(p.date).toFixed(1)},${y(p.kg[h]!).toFixed(1)}`).join('')} />
              {pts.map((p) => <path key={p.date} className="dot" transform={`translate(${x(p.date).toFixed(1)},${y(p.kg[h]!).toFixed(1)})`} d={SHAPES[rows.indexOf(s) % 4]}><title>{`${s.name}${h === 'B' ? '' : ` ${h}`}: ${fmt(p.kg[h])} kg, ${fmtDate(p.date)}`}</title></path>)}
            </g>
          ))}
          {labels.map(({ s, h, pts, at }) => <text key={s.key + h} x={W - R + 6} y={at + 4} className="end">{fmt(pts.at(-1)!.kg[h])}{named && <tspan className="of"> {h !== 'B' && side === 'PL' ? `${h} ` : ''}{s.name.length > 24 ? `${s.name.slice(0, 22)}…` : s.name}</tspan>}</text>)}
        </svg>
      </figure>
      {!(brief && named) && <div className={`maxkeys ${brief ? 'brief-keys' : ''}`}>{rows.map((s) => (
        <button type="button" key={s.key} className={dirClass(s.direction)} style={shade(s)} aria-pressed={pick === s.key} onClick={() => setPick(pick === s.key ? null : s.key)}>
          <svg viewBox="-7 -7 14 14" aria-hidden="true"><path d={SHAPES[rows.indexOf(s) % 4]} /></svg><span>{s.name}{rows.some((o) => o !== s && o.name === s.name) && s.detail && <small>{s.detail}</small>}</span>
          <b className="pairnum">{s.hands.filter((h) => !brief || h === 'B' || side.includes(h)).map((h) => <span key={h}><small>{h === 'B' || (brief && side !== 'PL') ? '' : h}</small>{fmt(lastOf(s, h)?.kg[h])}</span>)}</b>
        </button>
      ))}</div>}
      {!brief && <small className="muted">Dotknij ćwiczenia, żeby je wyróżnić.{twoSided && side === 'PL' && ' Linia ciągła: prawa, przerywana: lewa.'}</small>}
    </div>
  );
}
