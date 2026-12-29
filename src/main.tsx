import { Dashboard } from './Dashboard.tsx';
import { GoalsScreen } from './Goals.tsx';
import { Maxes } from './Maxes.tsx';
import { Component, useState, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import { backend, isDemo } from './backend.ts';
import { dismissError, useStore } from './store.ts';
import { go, initial, useRoute, useWide } from './ui.tsx';
import { StartScreen, WorkoutScreen } from './Training.tsx';
import { BlockEditor, Plan } from './Plan.tsx';
import { ImportPlan } from './ImportPlan.tsx';
import { Exercises } from './Exercises.tsx';
import { History } from './History.tsx';
import { BlockReport, Records } from './Progress.tsx';
import { applyTheme, getTheme, SettingsScreen } from './Settings.tsx';
import './style.css';

const TABS = [['', 'Pulpit', 'M4 11l8-7 8 7v9h-5v-6H9v6H4z'], ['plan', 'Plan', 'M5 5h14v15H5zM5 10h14M9 3v4M15 3v4'], ['cwiczenia', 'Baza', 'M5 4h14v16H7a2 2 0 0 1-2-2zM5 18a2 2 0 0 1 2-2h12M9 8h6'], ['historia', 'Historia', 'M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01'], ['maksy', 'Maksy', 'M7 4h10v5a5 5 0 0 1-10 0zM7 6H4c0 3 1 4 3 5M17 6h3c0 3-1 4-3 5M12 14v5M8 20h8'], ['cele', 'Cele', 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 7.5a4.500 4.500 0 1 0 0 9 4.500 4.500 0 0 0 0-9zM12 11.900v.2'], ['postep', 'Postęp', 'M4 19h16M6 15l4-5 4 3 5-7']] as const;
const TAB_OF: Record<string, string> = { trening: '', start: '', import: 'plan', raport: 'postep' };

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

/** An error on one screen shows what happened and leaves the menu working. */
class Safe extends Component<{ children: ReactNode }, { error: Error | null }> {
  state = { error: null as Error | null };
  static getDerivedStateFromError(error: Error) { return { error }; }
  render() {
    const { error } = this.state;
    if (!error) return this.props.children;
    const text = `${error.message}\n${(error.stack ?? '').split('\n').slice(0, 6).join('\n')}`;
    return (
      <main><section className="card"><h2>Ten ekran się wywalił</h2><p>Dane są bezpieczne. Odśwież stronę, a jeśli to wróci, skopiuj błąd i wyślij go autorowi.</p>
        <pre className="crash">{text}</pre>
        <div className="actions"><button type="button" className="primary" onClick={() => location.reload()}>Odśwież</button><button type="button" className="ghost" onClick={() => void navigator.clipboard.writeText(text)}>Skopiuj błąd</button></div>
      </section></main>
    );
  }
}

function Screen({ route: [a, b] }: { route: string[] }) {
  switch (a) {
    case 'trening': return <WorkoutScreen key={b} id={b} />;
    case 'plan': return b ? <BlockEditor key={b} id={b} /> : <Plan />;
    case 'import': return <ImportPlan key={b} code={b ?? ''} />;
    case 'cwiczenia': return <Exercises />;
    case 'historia': return <History />;
    case 'maksy': return <Maxes />;
    case 'cele': return <GoalsScreen />;
    case 'postep': return b === 'cele' ? <GoalsScreen /> : <Records tab={b} />;
    case 'raport': return <BlockReport id={b} />;
    case 'ustawienia': return <SettingsScreen tab={b} />;
    case 'start': return <StartScreen key={b ?? ''} preset={b} />;
    default: return <Dashboard />;
  }
}

function App() {
  const s = useStore();
  const route = useRoute(), wide = useWide();
  if (s.user === null) return <Login />;
  const a = route[0] ?? '';
  const tab = TAB_OF[a] ?? a;
  return (
    <>
      {s.error && <div className="error toast" role="alert"><span>{s.error}</span><button type="button" aria-label="Zamknij" onClick={dismissError}>✕</button></div>}
      {s.user && s.ready ? <Safe key={route.join('/')}><Screen route={route} /></Safe> : <main className="loading">Wczytuję…</main>}
      {/* A session takes the whole screen. */}
      {a !== 'trening' && <nav className="tabs" aria-label="Główne menu">
        {TABS.map(([id, label, d]) => (
          <button type="button" key={id} aria-current={tab === id ? 'page' : undefined} onClick={() => go(id)}>
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d={d} /></svg>{label}
          </button>
        ))}
        <button type="button" className="me" aria-label="Ustawienia" title={`Zalogowano: ${s.user?.name ?? ''}`} aria-current={tab === 'ustawienia' ? 'page' : undefined} onClick={() => go('ustawienia')}>
          <i className="avatar" aria-hidden="true">{initial(s.user?.name)}</i>{wide ? 'Ustawienia' : 'Opcje'}
        </button>
      </nav>}
    </>
  );
}

applyTheme(getTheme());
createRoot(document.getElementById('root')!).render(<Safe><App /></Safe>);
if (import.meta.env.PROD && 'serviceWorker' in navigator) void navigator.serviceWorker.register('./sw.js');
if (!isDemo) void navigator.storage?.persist?.();
