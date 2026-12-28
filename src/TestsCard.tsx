import { useState } from 'react';
import type { Block, Exercise } from './types.ts';
import { guessTests, planTests, uncovered } from './advice.ts';
import { Thumb } from './Dir.tsx';
import { fmt, fmtDate, handsOf, isTestable, maxHistory } from './logic.ts';
import { save, useStore } from './store.ts';
import { ExercisePicker } from './Training.tsx';

/** The exercises whose max tells what this plan gives. They may come from outside the plan. */
export function TestsCard({ block }: { block: Block }) {
  const s = useStore(), [picking, setPicking] = useState<string | null>(null);
  const list = planTests(block, s.exercises), guess = list.length ? [] : guessTests(s.workouts, block, s.exercises), bare = uncovered(block, s.exercises), maxes = maxHistory(s.workouts, s.exercises);
  const inPlan = (e: Exercise) => block.days.some((d) => !d.rest && d.items.some((i) => i.exerciseId === e.id));
  const add = (add: Exercise[]) => {
    for (const e of add) if (!isTestable(e, s.workouts)) save('exercises', { ...e, testable: true });
    save('blocks', { ...block, tests: [...new Set([...list, ...add].map((e) => e.id))] });
    setPicking(null);
  };
  const last = (e: Exercise) => {
    const m = maxes.filter((g) => g.exerciseId === e.id).map((g) => g.entries[0]).sort((a, b) => b.date.localeCompare(a.date))[0];
    return m ? `${handsOf(e.twoHanded).filter((h) => m.kg[h]).map((h) => `${h === 'B' ? '' : `${h} `}${fmt(m.kg[h])}`).join(' · ')} kg, ${fmtDate(m.date)}` : 'jeszcze bez maksa';
  };
  return (
    <section className="card">
      <h2>Ćwiczenia testujące</h2>
      <p className="muted">Na nich liczysz na poprawę i nimi mierzę postęp tego planu. Mogą być spoza planu.</p>
      {list.length > 0 && <div className="testlist">{list.map((e) => (
        <div key={e.id}><Thumb ex={e} /><span><b>{e.name}</b><small>{[e.direction, last(e), !inPlan(e) && 'spoza planu'].filter(Boolean).join(' · ')}</small></span>
          <button type="button" className="ghost small" aria-label={`Usuń z testów: ${e.name}`} onClick={() => save('blocks', { ...block, tests: list.filter((x) => x.id !== e.id).map((x) => x.id) })}>✕</button></div>
      ))}</div>}
      {guess.length > 0 && <><p>Propozycja: <b>{guess.map((e) => e.name).join(', ')}</b></p><button type="button" className="primary wide" onClick={() => add(guess)}>Ustaw te</button></>}
      {(list.length > 0 || !guess.length) && bare.length > 0 && <><p className="muted">Kierunki tego planu, które nie mają testu:</p><div className="chips">{bare.map((d) => <button type="button" key={d} onClick={() => setPicking(d)}>+ {d}</button>)}</div></>}
      <button type="button" className="ghost wide" onClick={() => setPicking('')}>+ Wybierz ćwiczenie</button>
      {picking != null && <ExercisePicker tests find={picking} onClose={() => setPicking(null)} onPick={(e) => add([e])} />}
    </section>
  );
}
