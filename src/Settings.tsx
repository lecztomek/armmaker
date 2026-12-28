import { useRef, useState } from 'react';
import { backend, COLLECTIONS } from './backend.ts';
import { today } from './logic.ts';
import { getState, save, useStore } from './store.ts';
import { setSound, soundOn } from './timer.tsx';
import { MethodsMenu, PresetsMenu } from './Methods.tsx';
import { Chips, go, Header, initial } from './ui.tsx';

export type Theme = 'auto' | 'dark' | 'light';
export const getTheme = () => (localStorage.getItem('armmaker-look') as Theme | null) ?? 'light';
export function applyTheme(t: Theme) {
  localStorage.setItem('armmaker-look', t);
  document.documentElement.dataset.theme = t;
  document.querySelector('meta[name=theme-color]')?.setAttribute('content', getComputedStyle(document.documentElement).getPropertyValue('--bg').trim());
}

function download() {
  const s = getState();
  const data = { app: 'armmaker', version: 1, exercises: s.exercises, blocks: s.blocks, workouts: s.workouts, photos: s.photos, settings: [s.settings] };
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([JSON.stringify(data, null, 1)], { type: 'application/json' }));
  a.download = `armmaker-backup-${today()}.json`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 10000);
}
async function restore(file: File): Promise<string> {
  let data: Record<string, unknown>;
  try { data = JSON.parse(await file.text()); } catch { return 'To nie jest poprawny plik JSON.'; }
  if (data?.app === 'armmaker') data.photos ??= [];
  const ok = data?.app === 'armmaker' && COLLECTIONS.every((c) => Array.isArray(data[c]) && (data[c] as unknown[]).every((d) => typeof (d as { id?: unknown })?.id === 'string'));
  if (!ok) return 'To nie jest kopia z ArmMakera.';
  const n = (data.workouts as unknown[]).length;
  if (!confirm(`Kopia zawiera treningi: ${n}. Wczytać? Pozycje o tych samych identyfikatorach zostaną nadpisane, reszta zostanie.`)) return '';
  for (const c of COLLECTIONS) for (const d of data[c] as never[]) save(c, d);
  return `Wczytano. Treningi: ${n}.`;
}

export function SettingsScreen({ tab }: { tab?: string }) {
  const s = useStore();
  const [name, setName] = useState('');
  const [theme, setTheme] = useState(getTheme);
  const [sound, setSnd] = useState(soundOn);
  const [msg, setMsg] = useState('');
  const file = useRef<HTMLInputElement>(null);
  const { locations } = s.settings;
  const add = () => {
    const n = name.trim();
    if (n && !locations.includes(n)) save('settings', { ...s.settings, locations: [...locations, n] });
    setName('');
  };
  return (
    <main className="broad">
      <Header title="Ustawienia" />
      <Chips label="Ustawienia" options={[['rodzaje', 'Rodzaje treningu'], ['progresje', 'Progresje'], ['', 'Konto']]} value={tab === 'rodzaje' || tab === 'progresje' ? tab : ''} onChange={(t) => go(t ? `ustawienia/${t}` : 'ustawienia')} />
      {tab === 'rodzaje' ? <MethodsMenu /> : tab === 'progresje' ? <PresetsMenu /> : <div className="halfs">
      <section className="card">
        <h2>Konto</h2>
        <div className="account"><i className="avatar" aria-hidden="true">{initial(s.user?.name)}</i><span><b>{s.user?.name}</b>{s.user?.email && s.user.email !== s.user.name && <small>{s.user.email}</small>}</span>
          <button type="button" className="ghost" onClick={() => void backend.signOut()}>Wyloguj</button></div>
      </section>
      <section className="card">
        <h2>Miejsca treningu</h2>
        <p className="muted">Ćwiczenia na wyciągu mają osobną historię ciężarów w każdym miejscu.</p>
        {locations.map((l) => (
          <div key={l} className="line"><span>{l}</span>
            <button type="button" className="ghost small" disabled={locations.length === 1} aria-label={`Usuń ${l}`} onClick={() => save('settings', { ...s.settings, locations: locations.filter((x) => x !== l) })}>✕</button>
          </div>
        ))}
        <form className="line" onSubmit={(e) => { e.preventDefault(); add(); }}>
          <input value={name} placeholder="Nowe miejsce" aria-label="Nowe miejsce" onChange={(e) => setName(e.target.value)} /><button className="ghost">Dodaj</button>
        </form>
      </section>
      <section className="card">
        <h2>Wygląd</h2>
        <Chips label="Motyw" options={[['light', 'Jasny'], ['dark', 'Ciemny'], ['auto', 'Jak telefon']]} value={theme} onChange={(t) => { setTheme(t); applyTheme(t); }} />
      </section>
      <section className="card">
        <h2>Dźwięk timera</h2>
        <Chips label="Dźwięk timera" options={[['on', 'Włączony'], ['off', 'Wyłączony']]} value={sound ? 'on' : 'off'} onChange={(v) => { setSound(v === 'on'); setSnd(v === 'on'); }} />
        <p className="muted">Sygnały grają na tle muzyki. Na iPhonie milkną, gdy telefon jest wyciszony przełącznikiem. Jeśli mimo to zatrzymują muzykę, wyłącz je: timer dalej odlicza na ekranie.</p>
      </section>
      <section className="card">
        <h2>Kopia zapasowa</h2>
        <p className="muted">Wszystkie dane w jednym pliku JSON.</p>
        <div className="actions two">
          <button type="button" className="ghost" onClick={download}>Pobierz</button>
          <button type="button" className="ghost" onClick={() => file.current?.click()}>Wczytaj</button>
        </div>
        <input ref={file} type="file" accept=".json,application/json" hidden onChange={async (e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) setMsg(await restore(f)); }} />
        {msg && <p role="status">{msg}</p>}
      </section>
      </div>}
    </main>
  );
}
