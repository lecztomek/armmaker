import type { Hint } from './hints.ts';
import { pastHints } from './hints.ts';
import { fmtDate } from './logic.ts';
import { LightCard, TiredCard, useHints } from './PlateauCard.tsx';
import { PlanEnd } from './PlanEnd.tsx';
import { STATE } from './plateau.ts';
import { useStore } from './store.ts';
import { Fold, go } from './ui.tsx';

const Reasons = ({ h }: { h: Hint }) => <ul className="reasons">{h.why.map((x, n) => <li key={n}>{x}</li>)}</ul>;

/** What the app advises now and why, and what came of the earlier advice. */
export function HintLog() {
  const s = useStore(), { block, states, stuck, tired, resting, light, ease, shift, length } = useHints(), past = pastHints(s.workouts, s.blocks, s.exercises);
  const count = (['up', 'check', 'few'] as const).flatMap((k) => { const n = states.filter((p) => p.state === k).length; return n ? [`${STATE[k].join(' ').trim()}: ${n}`] : []; });
  return (
    <div className="halfs">
      <div className="column">
        <TiredCard full />
        <LightCard full />
        {resting && <section className="card standing"><h2>Lżejszy tydzień</h2><p>W ćwiczeniach, które stoją, ten sam ciężar i połowa serii. To, co rośnie, rób normalnie. O te, które stoją, zapytam po 2 tygodniach.</p></section>}
        {stuck.map(({ p, hint }) => <section key={p.key} className="card standing"><h2>{hint.title}</h2><Reasons h={hint} /><button type="button" className="primary" onClick={() => go(`postep/wyniki/${p.exerciseId}`)}>Wybierz, co dalej</button></section>)}
        {shift && <section className="card standing"><h2>{shift.title}</h2><Reasons h={shift} /><button type="button" className="primary" onClick={() => go('proporcje')}>Zobacz proporcje</button></section>}
        {block && length && <PlanEnd block={block} only />}
        {!stuck.length && !tired && !resting && !light && !ease && !shift && !length && <section className="card standing"><h2>Teraz nic nie trzeba zmieniać</h2><p>{count.length ? `Ćwiczenia, które plan rozwija: ${count.join(', ')}.` : 'Podpowiedzi pojawią się po kilku treningach z planu.'}</p></section>}
      </div>
      <div className="column">
        <section className="card standing"><h2>Wcześniej</h2>
          {past.length ? <div className="hintlog">{past.map((h, n) => <details key={n}><summary><small>{fmtDate(h.date)}</small><b>{h.title}</b><span>{h.answer}</span></summary><Reasons h={h} /></details>)}</div> : <p className="muted">Tu zostanie każda podpowiedź: co, dlaczego i co z nią było.</p>}
        </section>
        <Fold always title="Kiedy coś podpowiadam"><section className="card"><ul className="reasons">
          <li><b>Ćwiczenie stoi:</b> 3 treningi bez więcej kg i powtórzeń albo 2 z rzędu słabsze. Bez treningów z bólem i z innego miejsca.</li>
          <li><b>Za duże zmęczenie:</b> co najmniej 3 ćwiczenia i więcej niż połowa stoi albo słabnie (2 treningi ledwo, bez poprawy i ze słabszym wynikiem). Samo „ledwo” nie wystarczy: dopóki wyniki rosną albo wracają po gorszym dniu, nic nie mówię.</li>
          <li><b>Długo na granicy:</b> ponad 6 tygodni bez lżejszego tygodnia i bez przerwy, a co najmniej 60% ćwiczeń szło ledwo. To tylko propozycja, także gdy rośniesz. Po „Jadę dalej” zapytam po 3 tygodniach.</li>
          <li><b>Pora zmienić plan:</b> plan nie rozwija najsłabszego miejsca wobec proporcji. Dopiero po 4 tygodniach i tylko, gdy plan przestał działać albo się kończy.</li>
          <li><b>Długość planu:</b> skrócić, gdy mimo treningów wyniki stoją. Wydłużyć, gdy pod koniec dalej rosną.</li>
        </ul></section></Fold>
      </div>
    </div>
  );
}
