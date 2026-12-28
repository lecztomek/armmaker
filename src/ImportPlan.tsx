import { useEffect, useState } from 'react';
import { plural } from './logic.ts';
import { decodePlan, mergePlan, type SharedPlan } from './share.ts';
import { save, useStore } from './store.ts';
import { go, Header } from './ui.tsx';
import { ItemList } from './Training.tsx';

export function ImportPlan({ code }: { code: string }) {
  const s = useStore();
  const [plan, setPlan] = useState<SharedPlan | null | undefined>();
  useEffect(() => { void decodePlan(code).then(setPlan); }, [code]);
  if (plan === undefined) return <main className="loading">Wczytuję…</main>;
  if (!plan) return <main><Header title="Plan z linku" back="plan" /><p className="empty">Link jest niepełny lub uszkodzony. Poproś o wysłanie go jeszcze raz.</p></main>;
  const { block, exercises } = plan;
  const add = () => {
    const m = mergePlan(plan, s.exercises, Math.max(0, ...s.blocks.map((b) => b.order)) + 1);
    m.exercises.forEach((e) => save('exercises', e));
    save('blocks', m.block);
    location.replace(`#/plan/${m.block.id}`);
  };
  return (
    <main>
      <Header title="Plan z linku" back="plan" />
      <section className="card">
        <h2>{block.name}</h2>
        <p className="muted">{[block.priorities, plural(block.days.filter((d) => !d.rest).length, 'trening', 'treningi', 'treningów'), `cykl ${block.days.length}-dniowy`].filter(Boolean).join(' · ')}</p>
        <button type="button" className="primary wide" onClick={add}>Dodaj do moich planów</button>
        <button type="button" className="ghost wide" onClick={() => go('plan')}>Nie dodawaj</button>
        <p className="muted">Dostajesz własną kopię. Twój obecny plan i treningi się nie zmienią.</p>
      </section>
      {block.days.map((d, i) => (
        <section key={d.id} className={`card ${d.rest ? 'restday' : ''}`}>
          <b>{i + 1}. {d.rest ? 'Wolne' : d.name || 'Trening'}</b>
          {!d.rest && <ItemList items={d.items} exercises={exercises} />}
        </section>
      ))}
    </main>
  );
}
