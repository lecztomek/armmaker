import { Dashboard } from './Dashboard.tsx';
import { GoalsScreen } from './Goals.tsx';
import { RatiosScreen } from './Ratios.tsx';
import { BodyScreen } from './Body.tsx';
import { Maxes } from './Maxes.tsx';
import { useLayoutEffect, useState } from 'react';
import { Safe } from './Safe.tsx';
import { createRoot } from 'react-dom/client';
import { backend, isDemo } from './backend.ts';
import { dismissError, useStore } from './store.ts';
import { go, initial, useRoute, useWide } from './ui.tsx';
import { StartScreen, WorkoutScreen } from './Training.tsx';
import { BlockEditor, Plan } from './Plan.tsx';
import { ImportPlan } from './ImportPlan.tsx';
import { Exercises } from './Exercises.tsx';
import { History } from './History.tsx';
import { MethodsScreen } from './Methods.tsx';
import { Records } from './Progress.tsx';
import { applyTheme, getTheme, paintBar, SettingsScreen } from './Settings.tsx';
import '@fontsource-variable/archivo/wdth.css';
import './style.css';
import './tiles.css';
import './desk.css';
import { Help } from './Help.tsx';
import './columns.css';

const TABS = [['', 'Dziś', 'M4 11l8-7 8 7v9h-5v-6H9v6H4z'], ['plan', 'Plan', 'M5 5h14v15H5zM5 10h14M9 3v4M15 3v4'], ['historia', 'Historia', 'M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01'], ['postep', 'Postęp', 'M4 19h16M6 15l4-5 4 3 5-7']] as const;
const TAB_OF: Record<string, string> = { trening: '', start: '', import: 'plan', raport: 'plan', metody: 'plan', pomiary: 'postep', maksy: 'postep', cele: 'postep', proporcje: 'postep', cwiczenia: 'plan' };

function Login() {
  const [err, setErr] = useState('');
  const login = () => backend.signIn().catch((e: { code?: string; message: string }) => {
    if (e.code === 'auth/popup-closed-by-user' || e.code === 'auth/cancelled-popup-request') return;
    setErr(e.code === 'auth/popup-blocked' ? 'Przeglądarka zablokowała okno logowania. Zezwól na wyskakujące okna i spróbuj ponownie.' : `Nie udało się zalogować: ${e.message}`);
  });
  return (
    <main className="login">
      <img src="./icon.svg" alt="" width="96" height="96" />
      <h1>ArmMaker</h1>
      <p>{location.hash.startsWith('#/import/') ? 'Ktoś wysłał Ci plan treningowy. Zaloguj się, żeby go zobaczyć i dodać.' : 'Plan, zapis i analiza treningu armwrestlingowego.'}</p>
      <button type="button" className="primary wide" onClick={login}>Zaloguj się przez Google</button>
      {err && <p className="error" role="alert">{err}</p>}
    </main>
  );
}

function Screen({ route: [a, b, c] }: { route: string[] }) {
  switch (a) {
    case 'trening': return <WorkoutScreen key={b} id={b} edit={c === 'popraw'} />;
    case 'plan': return b ? <BlockEditor key={b} id={b} at={c} /> : <Plan />;
    case 'import': return <ImportPlan key={b} code={b ?? ''} />;
    case 'cwiczenia': return <Exercises />;
    case 'historia': return <History at={b} />;
    case 'maksy': return <Maxes />;
    case 'pomiary': return <BodyScreen />;
    case 'proporcje': return <RatiosScreen />;
    case 'cele': return <GoalsScreen />;
    case 'postep': return b === 'cele' ? <GoalsScreen /> : <Records tab={b} pick={c} />;
    case 'raport': return <BlockEditor key={b} id={b} at="raport" />;
    case 'metody': return <MethodsScreen tab={b} />;
    // The lists used to live in the settings.
    case 'ustawienia': return b === 'rodzaje' || b === 'progresje' ? <MethodsScreen tab={b} /> : <SettingsScreen />;
    case 'pomoc': return <Help />;
    case 'start': return <StartScreen key={b ?? ''} preset={b} />;
    default: return <Dashboard />;
  }
}

function App() {
  const s = useStore();
  const route = useRoute(), wide = useWide(), [slim, setSlim] = useState(() => localStorage.getItem('armmaker-menu') === 'slim');
  useLayoutEffect(() => { document.documentElement.dataset.menu = slim ? 'slim' : ''; localStorage.setItem('armmaker-menu', slim ? 'slim' : 'full'); }, [slim]);
  const a = route[0] ?? '', old = a === 'trening' && s.workouts.find((w) => w.id === route[1])?.status === 'done';
  // A finished training is a record, so it belongs to the history.
  const tab = old ? 'historia' : a === 'ustawienia' && route[1] ? 'plan' : TAB_OF[a] ?? a;
  // The place sets the palette of everything on the screen, see tiles.css.
  useLayoutEffect(() => { document.body.className = `at-${tab === '' || !s.user ? 'today' : tab === 'pomoc' ? 'ustawienia' : tab}`; paintBar(); }, [tab, s.user]);
  if (s.user === null) return <Login />;
  return (
    <>
      {s.error && <div className="error toast" role="alert"><span>{s.error}</span><button type="button" aria-label="Zamknij" onClick={dismissError}>✕</button></div>}
      {s.user && s.ready ? <Safe key={route.join('/')}><Screen route={route} /></Safe> : <main className="loading">Wczytuję…</main>}
      {/* A session takes the whole screen. */}
      {(a !== 'trening' || wide) && <nav className="tabs" aria-label="Główne menu">
        {wide && <span className="brand"><img src="./icon.svg" alt="" width="36" height="36" /><b>ArmMaker</b></span>}
        {TABS.map(([id, label, d]) => (
          <button type="button" key={id} aria-current={tab === id ? 'page' : undefined} onClick={() => go(id)}>
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d={d} /></svg>{label}
          </button>
        ))}
        {wide && <button type="button" className="helpbtn" title="Pomoc" aria-current={tab === 'pomoc' ? 'page' : undefined} onClick={() => go('pomoc')}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3a9 9 0 100 18 9 9 0 000-18M9.5 9.5a2.5 2.5 0 114 2c-1 .7-1.5 1.200-1.500 2.300M12 17h.01" /></svg>Pomoc</button>}
        {wide && <button type="button" className="me" aria-label="Ustawienia" title={`Zalogowano: ${s.user?.name ?? ''}`} aria-current={tab === 'ustawienia' ? 'page' : undefined} onClick={() => go('ustawienia')}>
          <i className="avatar" aria-hidden="true">{initial(s.user?.name)}</i>Ustawienia
        </button>}
        {wide && <button type="button" className="slim" aria-label={slim ? 'Rozwiń menu' : 'Zwiń menu'} title={slim ? 'Rozwiń menu' : 'Zwiń menu'} onClick={() => setSlim(!slim)}><span aria-hidden="true">{slim ? '»' : '«'}</span>{!slim && 'Zwiń menu'}</button>}
      </nav>}
    </>
  );
}

applyTheme(getTheme());
createRoot(document.getElementById('root')!).render(<Safe><App /></Safe>);
if (import.meta.env.PROD && 'serviceWorker' in navigator) void navigator.serviceWorker.register('./sw.js');
if (!isDemo) void navigator.storage?.persist?.();
