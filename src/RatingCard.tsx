import type { Block } from './types.ts';
import { weakLinks } from './focus.ts';
import { fmt, today } from './logic.ts';
import { ratePlan } from './rating.ts';
import { status } from './status.ts';
import { useStore } from './store.ts';
import { useWide } from './ui.tsx';

const WHY: [string, string, string][] = [
  ['Seria, w której mięsień tylko pomaga, liczy się za pół. Masa rośnie z liczbą serii, siła szybciej przestaje od nich rosnąć, za to zyskuje na częstszym treningu.', 'Pelland i in., Sports Medicine 2026', 'https://link.springer.com/10.1007/s40279-025-02344-w'],
  ['Na siłę najlepiej działa ciężar powyżej 80% maksa, na masę różne ciężary działają podobnie.', 'Currier i in., BJSM 2023', 'https://pmc.ncbi.nlm.nih.gov/articles/PMC10579494/'],
  ['Masa rośnie lepiej, gdy kończysz serię blisko upadku. Dla siły nie ma to dużego znaczenia, możesz zostawić zapas.', 'Robinson i in., Sports Medicine 2024', 'https://link.springer.com/article/10.1007/s40279-024-02069-2'],
  ['Siła rośnie najbardziej w ćwiczeniach z początku sesji. Dla masy kolejność nie ma znaczenia.', 'Nunes i in., 2021', 'https://pubmed.ncbi.nlm.nih.gov/32077380/'],
  ['Praca statyczna wzmacnia głównie w kącie, w którym trzymasz.', 'Lanza i in., 2019', 'https://link.springer.com/article/10.1007/s00421-019-04229-z'],
];
const mark = (n: number) => (n >= 0.85 ? ['good', '✓'] : n >= 0.5 ? ['mid', '!'] : ['poor', '✕']);

const ten = (n: number) => fmt(Math.round(n * 100) / 10);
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
      {r.effect && <>
        <div className="paces effect">{([['Siła', r.effect.strength], ['Masa', r.effect.mass]] as [string, number][]).map(([t, n]) => <div key={t}><span>{t}</span><b>{ten(n)}<small> / 10</small></b><span className="track"><i style={{ width: `${n * 100}%` }} /></span></div>)}</div>
        <small className="muted">Ile z możliwego efektu daje plan w kierunkach, które rozwijasz.{r.aim === 'both' ? '' : r.aim === 'strength' ? ' Cel to siła, więc ona waży najwięcej.' : ' Cel to masa, więc ona waży najwięcej.'}</small>
      </>}
      {r.changes.length > 0 && r.effect && <><h3>Co da najwięcej</h3><div className="lines">{r.changes.map((c) => <div key={c.text}><span>{c.text}</span><b className="gains">{[['siła', c.strength, r.effect!.strength], ['masa', c.mass, r.effect!.mass]].map(([t, to, was]) => ten(Number(to)) === ten(Number(was)) ? null : <small key={t}>{t} {ten(Number(was))} → {ten(Number(to))}</small>)}</b></div>)}</div></>}
      {r.first.length > 0 && <><h3>Najpierw popraw</h3><ol>{r.first.map((t) => <li key={t}>{t}</li>)}</ol></>}
      <details className="areas" open={wide}><summary>Ocena po kolei</summary>
      {r.areas.map((a) => {
        const [c, icon] = mark(a.score), head = <><i aria-hidden="true">{icon}</i><span><b>{a.title}</b><small>{a.summary}</small></span><span className="track" role="img" aria-label={`${Math.round(a.score * 10)} na 10`}><i style={{ width: `${Math.max(4, a.score * 100)}%` }} /></span></>;
        return a.tips.length
          ? <details key={a.id} className={`area ${c}`}><summary>{head}</summary><ul>{a.tips.map((t) => <li key={t}>{t}</li>)}</ul></details>
          : <div key={a.id} className={`area ${c}`}><div className="arealine">{head}</div></div>;
      })}
      </details>
      <details className="why"><summary>Skąd te zasady</summary><ul>
        {WHY.map(([text, name, url]) => <li key={url}>{text} <a href={url} target="_blank" rel="noreferrer">{name}</a></li>)}
        <li>Nie znalazłem badań, które mierzyłyby to u armwrestlerów. Kształt zasad jest z badań, dokładne progi, przeliczniki serii i kary za brak równowagi albo gęste treningi to nasze przybliżenie. Ocena nie zna Twoich kontuzji.</li>
      </ul></details>
    </section>
  );
}
