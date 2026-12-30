import { STAGES, stageNow, type Stage } from './cycle.ts';
import { useInsight } from './Insight.tsx';
import { planSpan } from './length.ts';
import { fmt, plural } from './logic.ts';
import { useHints } from './PlateauCard.tsx';
import { useRatios } from './Ratios.tsx';
import { isClose } from './ratios.ts';
import { weakLinks } from './weak.ts';
import { go } from './ui.tsx';

const SIZE = 312, MID = SIZE / 2, RING = 110, STEP = 360 / STAGES.length, /** Degrees that a stage covers on each side. */ COVER = 27;
const at = (deg: number, r = RING) => [MID + r * Math.sin((deg * Math.PI) / 180), MID - r * Math.cos((deg * Math.PI) / 180)];
const xy = (p: number[]) => p.map((v) => v.toFixed(1)).join(' ');
/** The part of the ring to the next stage, ending with an arrow. */
function Arrow({ from }: { from: number }) {
  const a = from + COVER, z = from + STEP - COVER - 1;
  return <><path className="arc" d={`M${xy(at(a))}A${RING} ${RING} 0 0 1 ${xy(at(z - 3))}`} /><path className="head" d={`M${xy(at(z))}L${xy(at(z - 6, RING + 6))}L${xy(at(z - 6, RING - 6))}Z`} /></>;
}

/** All of the app in one picture: five steps that go round, the present one and what to do in it. */
export function CycleCard() {
  const { s, now, results } = useInsight(), { ratios } = useRatios(), { block, states, stuck, tired, resting, shift, length } = useHints();
  const span = block ? planSpan(s.workouts, block, now) : null, r = results.find((x) => x.block.id === block?.id), aims = ratios?.list.filter((v) => v.target != null) ?? [], weak = weakLinks(ratios).weak[0];
  const advice = stuck.length + [tired, shift, length].filter(Boolean).length, stage = stageNow({ base: !!ratios?.hasMax && aims.length > 0, plan: !!block, advice, left: span?.left ?? null });
  const week = span ? `Tydzień ${Math.min(span.week, span.weeks)} z ${span.weeks}. ` : '', first = tired?.title ?? stuck[0]?.hint.title ?? shift?.title ?? (length?.kind === 'longer' ? 'Warto wydłużyć plan' : length?.kind === 'shorter' ? 'Warto skrócić plan' : 'Plan dobiegł końca');
  const gain = r?.gain == null ? null : Math.round(r.gain * 10) / 10;
  const all: Record<Stage, { name: string; fact: string; to: string; title: string; text: string; button: string; next?: string }> = {
    base: { name: 'Proporcje i maksy', fact: aims.length ? `${aims.filter(isClose).length} z ${aims.length} w celu` : '', to: 'proporcje', title: 'Zacznij od maksów i proporcji', text: 'Zrób test i ustal, ile mają wynosić poszczególne ćwiczenia. Wyjdzie z tego, co odstaje.', button: ratios && !ratios.hasMax ? 'Test maksów' : 'Ustaw proporcje', next: ratios && !ratios.hasMax ? 'maksy' : undefined },
    plan: { name: 'Plan', fact: block ? 'aktywny' : 'brak', to: 'plan', title: 'Pora na plan', text: weak ? `Teraz najbardziej odstaje ${weak.exercise.name}. Ułóż albo wybierz plan, który to rozwija.` : 'Ułóż albo wybierz plan pod to, co chcesz rozwinąć.', button: 'Przejdź do planów' },
    train: { name: 'Treningi', fact: r ? `${r.real.trainings.done} z ${r.real.trainings.planned}` : '', to: 'historia', title: resting ? 'Lżejszy tydzień' : 'Realizacja planu', text: `${week}${resting ? 'W ćwiczeniach, które stoją, ten sam ciężar i połowa serii. To, co rośnie, rób normalnie.' : states.some((p) => p.state !== 'few') ? 'Nic nie trzeba zmieniać, trenuj dalej.' : 'Pierwsze oceny będą po 3 treningach każdego ćwiczenia.'}`, button: 'Dzisiejszy trening', next: '' },
    results: { name: 'Efekty', fact: gain == null ? 'za wcześnie' : `${gain > 0 ? '+' : gain < 0 ? '−' : ''}${fmt(Math.abs(gain))}%`, to: 'postep/wyniki', title: 'Sprawdź efekty', text: 'Plan się kończy. Zrób test maksów, a zobaczysz, co dał i co teraz odstaje.', button: 'Test maksów', next: 'maksy' },
    advice: { name: 'Zmiany', fact: advice ? plural(advice, 'podpowiedź', 'podpowiedzi', 'podpowiedzi') : 'nie trzeba', to: 'postep/podpowiedzi', title: first, text: `${advice > 1 ? `I jeszcze ${advice - 1}. ` : ''}Zdecyduj: zostawić, poprawić plan czy zrobić nowy.`, button: 'Zobacz podpowiedzi' },
  };
  const on = all[stage], round = Math.max(1, s.blocks.filter((b) => b.status !== 'planned' && results.some((x) => x.block.id === b.id)).length);
  return (
    <section className="card circle">
      <nav className="ring" aria-label="Etapy progresu">
        <svg viewBox={`0 0 ${SIZE} ${SIZE}`} aria-hidden="true">{STAGES.map((k, n) => <Arrow key={k} from={n * STEP} />)}</svg>
        {STAGES.map((k, n) => { const [x, y] = at(n * STEP); return (
          <button type="button" key={k} aria-current={k === stage ? 'step' : undefined} style={{ left: `${(x / SIZE) * 100}%`, top: `${(y / SIZE) * 100}%` }} onClick={() => go(all[k].to)}><b>{all[k].name}</b>{all[k].fact && <small>{all[k].fact}</small>}</button>); })}
        <div className="mid"><b>{round}.</b><small>okrążenie</small></div>
      </nav>
      <div className="stage"><h2>{on.title}</h2><p>{on.text}</p><button type="button" className="primary" onClick={() => go(on.next ?? on.to)}>{on.button}</button><button type="button" className="inlink" onClick={() => go('pomoc')}>Jak to działa ›</button></div>
    </section>
  );
}
