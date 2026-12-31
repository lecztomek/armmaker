import { useEffect, useRef, useState } from 'react';
import { fmt } from './logic.ts';
import { useWide } from './ui.tsx';
import type { Hand } from './types.ts';

/** The app makes no sounds, so it never stops music from other apps; phones that can, vibrate. */
function finishSignal() {
  navigator.vibrate?.([200, 80, 200, 80, 300]);
}

/**
 * Keeps the screen on while mounted, so the timers can be seen. The phone takes that back whenever the app leaves the screen, and Safari
 * gives it again only after a tap, so every tap asks for it when it is missing. True: the phone refuses.
 */
export function useWakeLock(): boolean {
  const [refused, setRefused] = useState(false);
  useEffect(() => {
    let lock: WakeLockSentinel | null = null, alive = true, asking = false;
    const get = async (tapped: boolean) => {
      if (asking || (lock && !lock.released) || document.visibilityState !== 'visible') return;
      asking = true;
      try {
        lock = await navigator.wakeLock.request('screen');
        if (alive) setRefused(false); else void lock.release();
      } catch { if (tapped && alive) setRefused(true); /* not supported, low power mode, or no tap yet */ }
      asking = false;
    };
    const back = () => void get(false), tap = () => void get(true);
    back();
    document.addEventListener('visibilitychange', back);
    document.addEventListener('click', tap, true);
    return () => { alive = false; document.removeEventListener('visibilitychange', back); document.removeEventListener('click', tap, true); void lock?.release(); };
  }, []);
  return refused;
}
function useNow(ms: number) {
  const [now, set] = useState(Date.now);
  useEffect(() => { const t = setInterval(() => set(Date.now()), ms); return () => clearInterval(t); }, [ms]);
  return now;
}

/** How long the training has been going, in whole minutes; nothing when it was left open since long ago, as in `minutesOf`. */
export function Elapsed({ since }: { since: number }) {
  const min = Math.max(0, Math.floor((useNow(5000) - since) / 60000));
  return min > 240 ? null : <small className="elapsed" aria-label="Czas treningu">{min < 60 ? `${min} min` : `${Math.floor(min / 60)} h ${String(min % 60).padStart(2, '0')} min`}</small>;
}

export interface Rest { start: number; secs: number }
const KEY = 'armmaker-rest';
/** Rest survives a page reload. */
export function useRest() {
  const [rest, set] = useState<Rest | null>(() => {
    try {
      const r = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Rest | null;
      return r && Date.now() - r.start < 3600e3 ? r : null;
    } catch { return null; }
  });
  const store = (r: Rest | null) => {
    set(r);
    if (r) localStorage.setItem(KEY, JSON.stringify(r)); else localStorage.removeItem(KEY);
  };
  return [rest, store] as const;
}

const clock = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
export function RestBar({ rest, onChange }: { rest: Rest; onChange: (r: Rest | null) => void }) {
  const now = useNow(250);
  const left = Math.ceil((rest.start + rest.secs * 1000 - now) / 1000);
  const wasRunning = useRef(false);
  useEffect(() => {
    if (left > 0) wasRunning.current = true;
    else if (wasRunning.current) { wasRunning.current = false; finishSignal(); }
  }, [left]);
  return (
    <div className={`restbar ${left <= 0 ? 'over' : ''}`} role="timer">
      <div className="fill" style={{ width: `${Math.min(100, Math.max(0, 100 - (left / rest.secs) * 100))}%` }} />
      <span>{left > 0 ? 'Przerwa' : 'Czas na serię'}</span>
      <b>{left > 0 ? clock(left) : `+${clock(-left)}`}</b>
      <button type="button" onClick={() => onChange({ ...rest, secs: rest.secs + 30 })}>+30 s</button>
      <button type="button" aria-label="Zakończ przerwę" onClick={() => onChange(null)}>✕</button>
    </div>
  );
}

const PREP = 5;
export interface HoldSide { hand: Hand; name: string; secs: number; kg?: number | null; missed?: boolean }
/** Full-screen isometric hold of one hand. Hands are busy, so it runs by itself and asks for the result afterwards. */
export function HoldTimer({ side, title, onDone, onClose }: { side: HoldSide; title: string; onDone: (held: boolean) => void; onClose: () => void }) {
  const [start, setStart] = useState(Date.now);
  const now = useNow(100), t = (now - start) / 1000 - PREP;
  const phase = t < 0 ? 'prep' : t < side.secs ? 'hold' : 'end';
  useEffect(() => { if (phase === 'hold') navigator.vibrate?.(300); else if (phase === 'end') finishSignal(); }, [phase]);
  // On a computer it can also run in a window, with the session still in sight.
  const wide = useWide(), [small, setSmall] = useState(() => localStorage.getItem('armmaker-hold') === 'window'), size = (on: boolean) => { localStorage.setItem('armmaker-hold', on ? 'window' : 'full'); setSmall(on); };
  const who = side.hand === 'B' ? '' : `${side.name}: `;
  return (
    <div className={`hold ${phase} hand-${side.hand} ${wide && small ? 'windowed' : ''}`} role="dialog" aria-modal="true" aria-label="Timer izometrii">
      <p>{title}{side.kg ? ` · ${fmt(side.kg)} kg` : ''}</p>
      <h2>{who}{phase === 'prep' ? 'przygotuj się' : phase === 'hold' ? 'TRZYMAJ' : 'koniec'}</h2>
      {phase !== 'end' ? <><div className="count">{phase === 'prep' ? Math.ceil(-t) : Math.ceil(side.secs - t)}</div>{phase === 'hold' && <p>minęło {Math.floor(t)} s</p>}</> : (
        <div className="heldlist"><button type="button" className="primary" onClick={() => onDone(true)}>✓ Wytrzymane</button><button type="button" className="ghost" onClick={() => onDone(false)}>✗ Nie</button></div>
      )}
      <div className="actions">
        <button type="button" className="ghost" onClick={() => setStart(Date.now())}>Od nowa</button>
        <button type="button" className="ghost" onClick={onClose}>Zamknij</button>
        {wide && <button type="button" className="ghost" onClick={() => size(!small)}>{small ? 'Na cały ekran' : 'W oknie'}</button>}
      </div>
    </div>
  );
}
