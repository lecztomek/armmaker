import { useEffect, useRef, useState } from 'react';
import { fmt } from './logic.ts';
import type { Hand, PerHand } from './types.ts';

let ctx: AudioContext | null = null;
/** Signals play on top of the music from other apps; without this an iPhone stops Spotify. Known only to Safari. */
const session = (navigator as Navigator & { audioSession?: { type: string } }).audioSession;
if (session) try { session.type = 'ambient'; } catch { /* an older version */ }
const SOUND = 'armmaker-sound';
export const soundOn = () => localStorage.getItem(SOUND) !== 'off';
/** Kept on the device: a phone may be silent while a computer is not. */
export function setSound(on: boolean) {
  localStorage.setItem(SOUND, on ? 'on' : 'off');
  if (!on) { void ctx?.close(); ctx = null; }
}
/** Must be called from a tap: phones block sound until the user interacts. */
export function unlockSound() {
  if (!soundOn()) return;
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
export interface HoldSide { hand: Hand; name: string; secs: number; kg?: number | null }
/** Full-screen isometric hold, one hand after the other: each gets its own time and its own result. */
export function HoldTimer({ sides, title, onDone, onClose }: { sides: HoldSide[]; title: string; onDone: (r: PerHand) => void; onClose: () => void }) {
  const [order, setOrder] = useState(sides), [at, setAt] = useState(0), [held, setHeld] = useState<PerHand>({});
  const [start, setStart] = useState(Date.now);
  const now = useNow(100), side = order[at], got = held[side.hand], t = (now - start) / 1000 - PREP;
  const phase = got != null ? 'end' : t < 0 ? 'prep' : 'hold', full = phase === 'hold' && t >= side.secs;
  const tick = phase === 'prep' ? Math.ceil(-t) : phase === 'hold' ? Math.max(0, Math.ceil(side.secs - t)) : 0;
  const last = useRef('');
  useEffect(() => { if (full) { finishSignal(); setHeld((x) => ({ ...x, [side.hand]: side.secs })); } }, [full, side]);
  useEffect(() => {
    const id = `${phase}${tick}`, before = last.current;
    if (before === id) return;
    last.current = id;
    if (phase === 'hold' && !before.startsWith('hold')) { beep(1300, 500); navigator.vibrate?.(300); }
    else if (phase !== 'end' && tick > 0 && tick <= 3) beep(700, 120);
  }, [phase, tick]);
  const begin = (k: number) => { unlockSound(); setHeld((x) => ({ ...x, [order[k].hand]: undefined })); setAt(k); setStart(Date.now()); };
  const next = at + 1 < order.length ? order[at + 1] : null, passed = got != null && got >= side.secs, two = order.length > 1;
  return (
    <div className={`hold ${phase} ${phase === 'end' && !passed ? 'short' : ''}`} role="dialog" aria-modal="true" aria-label="Timer izometrii">
      <p>{title}{side.kg ? ` · ${fmt(side.kg)} kg` : ''}</p>
      <h2>{two && <>{side.name}: </>}{phase === 'prep' ? 'przygotuj się' : phase === 'hold' ? 'TRZYMAJ' : passed ? 'zaliczone' : 'nie zaliczone'}</h2>
      {phase !== 'end' ? <div className="count">{tick}</div> : (
        <div className="heldlist">{order.filter((x) => held[x.hand] != null).map((x) => { const v = held[x.hand]!, ok = v >= x.secs, set = (n: number) => setHeld((y) => ({ ...y, [x.hand]: Math.max(0, n) })); return (
          <div key={x.hand}><span>{x.name}<small className={ok ? 'up' : 'down'}>{ok ? '✓ zaliczone' : `✗ cel ${fmt(x.secs)} s`}</small></span>
            <button type="button" aria-label={`${x.name}: sekunda mniej`} onClick={() => set(v - 1)}>−</button><b>{fmt(v)} s</b><button type="button" aria-label={`${x.name}: sekunda więcej`} onClick={() => set(v + 1)}>+</button></div>
        ); })}</div>
      )}
      <div className="actions">
        {phase === 'hold' && <button type="button" className="primary" onClick={() => setHeld((x) => ({ ...x, [side.hand]: Math.min(side.secs, Math.max(0, Math.floor((Date.now() - start) / 1000 - PREP))) }))}>Puszczone wcześniej</button>}
        {phase === 'end' && (next ? <button type="button" className="primary" onClick={() => begin(at + 1)}>Teraz {next.name.toLowerCase()} ▶</button> : <button type="button" className="primary" onClick={() => onDone(held)}>Zapisz serię</button>)}
        {phase === 'prep' && at === 0 && two && <button type="button" className="ghost" onClick={() => { setOrder([...order].reverse()); setStart(Date.now()); }}>Najpierw {order[1].name.toLowerCase()}</button>}
        <button type="button" className="ghost" onClick={() => begin(at)}>{phase === 'end' ? `Jeszcze raz${two ? ` ${side.name.toLowerCase()}` : ''}` : 'Od nowa'}</button>
        <button type="button" className="ghost" onClick={onClose}>Zamknij</button>
      </div>
    </div>
  );
}
