import { withGoals } from './goals.ts';
import type { Block, Exercise } from './types.ts';
import { chosen, focusReport, toggleDirection, weakLinks, type Link } from './focus.ts';
import { fmt, today } from './logic.ts';
import { DIRECTIONS } from './seed.ts';
import { status } from './status.ts';
import { save, useStore } from './store.ts';
import { NumInput } from './ui.tsx';

const TREND = { up: '▲ wyniki rosną', flat: '■ wyniki stoją', down: '▼ wyniki spadają' };

/** Weak links from the maxes, what the block should be about, and whether the plan delivers it. */
export function FocusCard({ block, onPriorities }: { block: Block; onPriorities: (p: string) => void }) {
  const s = useStore(), now = today(), links = weakLinks(s.workouts, s.exercises, now);
  const r = focusReport(block, s.exercises, links, block.status === 'active' ? status(s.workouts, block, s.exercises, now).lifts : []);
  const weak = [...new Set(links.filter((l) => l.weak).map((l) => l.exercise.direction))], picked = chosen(block), met = r.goals.filter((g) => g.ok).length;
  return (
    <section className="card focus">
      <h2>Na czym się skupiam</h2>
      {links.length > 0 && (
        <details>
          <summary>{weak.length ? <>Słabe ogniwa: <b>{weak.join(', ')}</b></> : 'Twoje maksy i cele'}</summary>
          {/* A fixed order, so that rows stay put while goals are typed in. */}
          {[...links].sort((a, z) => DIRECTIONS.indexOf(a.exercise.direction) - DIRECTIONS.indexOf(z.exercise.direction) || a.exercise.name.localeCompare(z.exercise.name, 'pl')).map((l) => <LinkRow key={l.exercise.id} l={l} />)}
          <small className="muted">Kilogramów z różnych ćwiczeń nie da się porównać wprost. Wpisz cele, a policzę, gdzie brakuje Ci najwięcej. Po kolejnych testach dojdzie tempo wzrostu.</small>
        </details>
      )}
      {!links.length && <p className="muted">Po teście maksów pokażę tu Twoje słabe ogniwa.</p>}
      <div className="chips" role="group" aria-label="Kierunki, na których się skupiam">
        {DIRECTIONS.filter((d) => d !== 'Inne').map((d) => (
          <button type="button" key={d} aria-pressed={picked.includes(d)} onClick={() => onPriorities(toggleDirection(block, d))}>{d}{weak.includes(d) && <small>słabe ogniwo</small>}</button>
        ))}
      </div>
      {r.goals.length > 0 && <h3>Czy plan to realizuje: {met} z {r.goals.length}</h3>}
      {r.goals.map((g) => (
        <div key={g.direction} className={`goal ${g.ok ? 'ok' : 'bad'}`}>
          <i aria-hidden="true">{g.ok ? '✓' : '!'}</i>
          <span><b>{g.direction}</b><small>{[g.sets > 0 && `${fmt(g.sets)} serii i ${fmt(g.perWeek)}× na tydzień`, g.trend && TREND[g.trend]].filter(Boolean).join(' · ')}</small>
            {g.issues.map((x) => <small key={x} className="issue">{x}</small>)}</span>
        </div>
      ))}
      {r.hints.length > 0 && <ul>{r.hints.map((h) => <li key={h}>{h}</li>)}</ul>}
    </section>
  );
}

function LinkRow({ l }: { l: Link }) {
  const e: Exercise = l.exercise, both = 'B' in l.last;
  const goal = both ? e.goals?.B : e.goals?.P ?? e.goals?.L;
  return (
    <div className={`link ${l.weak ? 'weak' : ''}`}>
      <span><b>{e.name}</b>
        <small>{(['P', 'L', 'B'] as const).filter((h) => l.last[h]).map((h) => `${h === 'B' ? '' : `${h} `}${fmt(l.last[h])}`).join(' · ')} kg{l.goalPct != null && `, ${Math.round(l.goalPct * 100)}% celu`}</small>
        {l.reasons.length > 0 && <small><em>{l.weak && 'słabe ogniwo: '}{l.reasons.join(' · ')}</em></small>}</span>
      <label><small>cel (kg)</small><NumInput label={`Cel: ${e.name}`} value={goal} placeholder="–" onChange={(n) => save('exercises', withGoals(e, both ? { B: n || null } : { P: n || null, L: n || null }, today(), l.last))} /></label>
    </div>
  );
}
