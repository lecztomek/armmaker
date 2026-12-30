import { useState } from 'react';
import { useRatios } from './Ratios.tsx';
import { useInsight } from './Insight.tsx';
import { pastHints } from './hints.ts';
import { useHints } from './PlateauCard.tsx';
import { plural } from './logic.ts';
import { report, REPORT_DAYS, REPORT_TOP } from './report.ts';
import { useWide } from './ui.tsx';

export function saveFile(text: string, name: string) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 10000);
}
/** A short JSON to hand over, unlike the backup, which holds everything. */
export function ReportCard() {
  const { s, now, series, results } = useInsight(), { views, ratios } = useRatios(), wide = useWide(), [msg, setMsg] = useState('');
  const { states, tired, stuck, shift, length } = useHints(), advice = [tired, ...stuck.map((x) => x.hint), shift, length && { title: length.kind === 'over' ? 'Plan dobiegł końca' : `${length.kind === 'longer' ? 'Wydłużyć' : 'Skrócić'} plan do ${length.weeks} tygodni`, why: [length.why] }].filter((x) => !!x);
  const data = report({ ...s, states, place: s.settings.lastLocation, hints: { now: advice, past: pastHints(s.workouts, s.blocks, s.exercises) }, goals: views, ratios, body: s.settings.body, series, results, now }), text = JSON.stringify(data, null, 1), name = `armmaker-raport-${now}.json`;
  const copy = () => navigator.clipboard.writeText(text).then(() => setMsg('Skopiowane. Możesz wkleić.'), () => setMsg('Nie udało się skopiować. Użyj pliku.'));
  const send = () => {
    const file = new File([text], name, { type: 'application/json' });
    if (wide || !navigator.canShare?.({ files: [file] })) { saveFile(text, name); setMsg('Plik zapisany.'); return; }
    navigator.share({ files: [file] }).catch((e: Error) => { if (e.name !== 'AbortError') saveFile(text, name); });
  };
  return (
    <section className="card">
      <h2>Raport</h2>
      <p className="muted">Krótki zrzut JSON: aktywny plan i co w nim rośnie albo stoi, podpowiedzi, następne sesje z ciężarami, treningi z {REPORT_DAYS} dni, do {REPORT_TOP} ostatnich celów i maksów, proporcje i pomiary ciała. Bez Twojego imienia i maila.</p>
      <p>{[data.plan ? 'plan' : 'brak aktywnego planu', plural(data.treningi.lista.length, 'trening', 'treningi', 'treningów'), plural(data.cele.length, 'cel', 'cele', 'celów'), plural(data.maksy.length, 'maks', 'maksy', 'maksów'), `${Math.max(1, Math.round(new Blob([text]).size / 1024))} KB`].join(' · ')}</p>
      <div className="actions two">
        <button type="button" className="ghost" onClick={() => void copy()}>Skopiuj</button>
        <button type="button" className="ghost" onClick={send}>{wide ? 'Pobierz raport' : 'Wyślij plik'}</button>
      </div>
      {msg && <p role="status">{msg}</p>}
    </section>
  );
}
