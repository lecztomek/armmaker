import { useState } from 'react';
import type { Hand, PerHand } from './types.ts';
import { bodyViews, PARTS, withMeasurement, type PartDef, type PartView } from './body.ts';
import { ProgressChart } from './Chart.tsx';
import { fmt, fmtDate, today } from './logic.ts';
import { getState, save, useStore } from './store.ts';
import { Field, go, Header, NumInput, Sheet, Sub, useWide } from './ui.tsx';

const handsOfPart = (p: PartDef): Hand[] => (p.pair ? ['P', 'L'] : ['B']);
const tag = (h: Hand) => (h === 'B' ? '' : `${h} `);
/** „P 36,5 +0,5 · L 36”: no colour, as more is not always better. */
function Now({ v }: { v: PartView }) {
  return <>{handsOfPart(v.part).filter((h) => v.last.v[h]).map((h, i) => {
    const d = v.was?.v[h] ? Math.round((v.last.v[h]! - v.was.v[h]!) * 10) / 10 : null;
    return <span key={h}>{i > 0 && ' · '}{tag(h)}{fmt(v.last.v[h])}{d != null && <i className="delta"> {d > 0 ? '+' : d < 0 ? '−' : '±'}{fmt(Math.abs(d))}</i>}</span>;
  })} {v.part.unit}</>;
}
export function BodyScreen() {
  const s = useStore(), list = s.settings.body ?? [], views = bodyViews(list), [editing, setEditing] = useState<string | null>(null), now = today(), wide = useWide(), used = PARTS.filter((p) => list.some((m) => m.v[p.id]));
  return (
    <main className="broad">
      <Header title="Postęp"><button type="button" className="primary" onClick={() => setEditing(now)}>+ Dodaj pomiar</button></Header>
      <Sub of="postep" at="pomiary" />
      {!views.length && <p className="empty">Wpisz wagę i obwody bicepsa oraz przedramienia. Wystarczy raz na 2–4 tygodnie, zawsze o tej samej porze i przed treningiem.</p>}
      <div className="bodygrid">{views.map((v) => (
        <section key={v.part.id} className="card">
          <span className="blockline"><b>{v.part.name}</b><span>{fmtDate(v.last.date)}</span></span>
          <p className="lead"><Now v={v} />{v.was && <small>zmiana od {fmtDate(v.was.date)}</small>}</p>
          {v.series.points.length > 1 && <ProgressChart compact height={190} series={v.series} plan={[]} goals={{}} now={v.last.date} forecasts={[]} />}
        </section>
      ))}</div>
      {list.length > 0 && wide && <section className="card"><h2>Wszystkie wpisy</h2><table className="data rows"><thead><tr><th>Data</th>{used.map((p) => <th key={p.id} className="r">{p.name}{p.pair ? ' P / L' : ''} ({p.unit})</th>)}<th /></tr></thead>
        <tbody>{[...list].reverse().map((m) => <tr key={m.date} className="link" onClick={() => setEditing(m.date)}><td><b>{fmtDate(m.date)}</b></td>{used.map((p) => <td key={p.id} className="r">{m.v[p.id] ? handsOfPart(p).map((h) => fmt(m.v[p.id][h]) || '–').join(' / ') : '–'}</td>)}<td className="r"><button type="button" className="cell" aria-label={`Zmień pomiar z ${fmtDate(m.date)}`}>Zmień</button></td></tr>)}</tbody></table></section>}
      {list.length > 0 && !wide && <section className="card"><h2>Wszystkie wpisy</h2>{[...list].reverse().map((m) => (
        <button type="button" key={m.date} className="item-head" aria-label={`Zmień pomiar z ${fmtDate(m.date)}`} onClick={() => setEditing(m.date)}><span><b>{fmtDate(m.date)}</b><small>{PARTS.filter((p) => m.v[p.id]).map((p) => `${p.name} ${handsOfPart(p).filter((h) => m.v[p.id][h]).map((h) => `${tag(h)}${fmt(m.v[p.id][h])}`).join(' / ')}`).join(' · ')}</small></span><span className="state">›</span></button>
      ))}</section>}
      {editing && <BodyForm key={editing} start={editing} onClose={() => setEditing(null)} />}
    </main>
  );
}
function BodyForm({ start, onClose }: { start: string; onClose: () => void }) {
  const list = useStore().settings.body ?? [], of = (d: string) => list.find((m) => m.date === d)?.v ?? {};
  const [date, setDate] = useState(start), [v, setV] = useState<Record<string, PerHand>>(() => of(start)), [all, setAll] = useState(() => PARTS.some((p) => p.more && list.some((m) => m.v[p.id])));
  const last = Object.fromEntries(bodyViews(list.filter((m) => m.date < date)).map((x) => [x.part.id, x.last.v])), old = list.some((m) => m.date === start);
  const store = (body: typeof list) => { save('settings', { ...getState().settings, body }); onClose(); };
  return (
    <Sheet title="Pomiar" onClose={onClose}>
      <Field label="Data"><input type="date" value={date} max={today()} onChange={(e) => { const d = e.target.value; if (!d) return; setDate(d); if (!old) setV({ ...v, ...of(d) }); }} /></Field>
      {PARTS.filter((p) => all || !p.more).map((p) => (
        <div key={p.id} className={p.pair ? 'grid2' : ''}>{handsOfPart(p).map((h) => <Field key={h} label={`${p.name}${h === 'P' ? ' prawy' : h === 'L' ? ' lewy' : ''} (${p.unit})`.replace('Przedramię prawy', 'Przedramię prawe').replace('Przedramię lewy', 'Przedramię lewe')}><NumInput label={`${p.name} ${h}`} value={v[p.id]?.[h]} placeholder={last[p.id]?.[h] ? fmt(last[p.id][h]) : '–'} onChange={(n) => setV({ ...v, [p.id]: { ...v[p.id], [h]: n } })} /></Field>)}</div>
      ))}
      {!all && <button type="button" className="ghost wide" onClick={() => setAll(true)}>Nadgarstek, klatka, pas</button>}
      <button type="button" className="primary wide" onClick={() => store(withMeasurement(old ? list.filter((m) => m.date !== start) : list, date, v))}>Zapisz</button>
      {old && <button type="button" className="danger wide" onClick={() => { if (confirm('Usunąć ten pomiar?')) store(list.filter((m) => m.date !== start)); }}>Usuń pomiar</button>}
    </Sheet>
  );
}
/** The latest numbers on the dashboard, once there are any. */
export function BodyTile() {
  const [first, ...rest] = bodyViews(useStore().settings.body ?? []);
  if (!first) return null;
  return (
    <button type="button" className="card bento bodybox" onClick={() => go('pomiary')}><small>{first.part.name}</small>
      <b className="bignum">{handsOfPart(first.part).filter((h) => first.last.v[h]).map((h) => fmt(first.last.v[h])).join(' / ')} <em>{first.part.unit}</em></b>
      <span className="parts">{rest.slice(0, 3).map((v) => <span key={v.part.id}>{v.part.name}<b>{handsOfPart(v.part).filter((h) => v.last.v[h]).map((h) => fmt(v.last.v[h])).join(' / ')}</b></span>)}{!rest.length && 'Pomiary ›'}</span></button>
  );
}
