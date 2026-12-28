import { useEffect, useRef, useState } from 'react';

let ctx: AudioContext | null = null;
/** Signals play on top of the music from other apps; without this an iPhone stops Spotify. Known only to Safari. */
const session = (navigator as Navigator & { audioSession?: { type: string } }).audioSession;
if (session) try { session.type = 'ambient'; } catch { /* an older version */ }
/** Must be called from a tap: phones block sound until the user interacts. */
export function unlockSound() {
  ctx ??= new AudioContext();
  if (ctx.state !== 'running') void ctx.resume();
}
function beep(freq: number, ms: number, delay = 0) {
  if (!ctx) return;
  const t = ctx.currentTime + delay, o = ctx.createOscillator(), g = ctx.createGain();
  o.frequency.value = freq;
  o.type = 'square';
  g.gain.setValueAtTime(0.25, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + ms / 1000);
  o.connect(g).connect(ctx.destination);
  o.start(t);
  o.stop(t + ms / 1000);
}
function finishSignal() {
  [0, 0.25, 0.5].forEach((d) => beep(1050, 200, d));
  navigator.vibrate?.([200, 80, 200, 80, 300]);
}

/** Keeps the screen on while mounted, so the timers can be heard. */
export function useWakeLock() {
  useEffect(() => {
    let lock: WakeLockSentinel | null = null, alive = true;
    const get = async () => {
      if (document.visibilityState !== 'visible') return;
      try {
        lock = await navigator.wakeLock?.request('screen');
        if (!alive) void lock?.release();
      } catch { /* not supported or low battery */ }
    };
    void get();
    document.addEventListener('visibilitychange', get);
    return () => { alive = false; document.removeEventListener('visibilitychange', get); void lock?.release(); };
  }, []);
}
function useNow(ms: number) {
  const [now, set] = useState(Date.now);
  useEffect(() => { const t = setInterval(() => set(Date.now()), ms); return () => clearInterval(t); }, [ms]);
  return now;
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
/** Full-screen isometric hold: a few seconds to get ready, then the hold itself. */
export function HoldTimer({ secs, title, onDone, onClose }: { secs: number; title: string; onDone: () => void; onClose: () => void }) {
  const [start, setStart] = useState(Date.now);
  const now = useNow(100);
  const t = (now - start) / 1000 - PREP;
  const phase = t < 0 ? 'prep' : t < secs ? 'hold' : 'end';
  const tick = phase === 'prep' ? Math.ceil(-t) : phase === 'hold' ? Math.ceil(secs - t) : 0;
  const last = useRef('');
  useEffect(() => {
    const id = phase + tick;
    if (last.current === id) return;
    const before = last.current;
    last.current = id;
    if (phase === 'end') finishSignal();
    else if (phase === 'hold' && !before.startsWith('hold')) { beep(1300, 500); navigator.vibrate?.(300); }
    else if (tick <= 3) beep(700, 120);
  }, [phase, tick]);
  return (
    <div className={`hold ${phase}`} role="dialog" aria-modal="true" aria-label="Timer izometrii">
      <p>{title}</p>
      <h2>{phase === 'prep' ? 'Przygotuj się' : phase === 'hold' ? 'TRZYMAJ' : 'Koniec'}</h2>
      <div className="count">{phase === 'end' ? '✓' : tick}</div>
      <div className="actions">
        <button type="button" className="ghost" onClick={() => { unlockSound(); setStart(Date.now()); }}>{phase === 'end' ? 'Druga ręka / jeszcze raz' : 'Od nowa'}</button>
        <button type="button" className="primary" onClick={onDone}>Zalicz serię</button>
        <button type="button" className="ghost" onClick={onClose}>Zamknij</button>
      </div>
    </div>
  );
}
