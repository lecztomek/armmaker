import { daysBetween, lastWeights, plural } from '../base.ts';
import { ANSWERS, factsOf, type Facts } from './answers.ts';
import { BREAK, PAUSE, placeNow } from './path.ts';
import { moved, onGrid, progressionLabel, progressionOf } from './rule.ts';
import type { Decision, Input, Suggestion } from './types.ts';

/*
 * The engine: Input (one exercise and its past) → Decision (what to do next time). Pure: the same input always gives the same answer.
 * 1. placeNow: which step of the path. 2. progressionOf: the rule of that step. 3. ANSWERS: what the last training means. 4. afterBreak.
 * Described in docs/silnik.md; keep both in step.
 */
export function decide(input: Input): Decision {
  const on = placeNow(input), rule = progressionOf(on.item, on.ex), out = { rule, ...on };
  if (!input.past.length || !progressionLabel(on.item, on.ex)) return { ...out, hands: [] };
  const facts = factsOf(input, on, rule);
  let hands: Suggestion[] = [];
  for (const answer of ANSWERS) { const said = answer(facts); if (said) { hands = said; break; } }
  return { ...out, hands: afterBreak(hands, input, facts) };
}

/** After a break nothing is added: two weeks take no strength away, longer ones a little, and it comes back fast. */
function afterBreak(list: Suggestion[], { today, past }: Input, f: Facts): Suggestion[] {
  const away = daysBetween(past[0].date, today);
  // An exercise done every two weeks anyway has no break in that.
  if (away < PAUSE || f.pain || (away < BREAK && past[1] && daysBetween(past[1].date, past[0].date) >= PAUSE)) return list;
  const off = away < BREAK ? 0 : away < 2 * BREAK ? 0.05 : 0.1, days = plural(away, 'dzień', 'dni', 'dni'), turned = !!f.last.baseReps !== f.heavy;
  return list.map((x): Suggestion => {
    const kg = lastWeights(f.last)[x.hand];
    if (!off || !kg) {
      const same = { ...x, state: 'pause' as const, ok: 0, why: `${days} przerwy, najpierw powtórz to samo` };
      return x.unit === 'kg' ? { ...same, to: turned ? x.to : Math.min(x.from, x.to), ...(x.secs && kg ? { secs: { from: x.secs.from, to: x.secs.from } } : {}) } : { ...same, to: x.from };
    }
    const from = x.unit === 'kg' ? Math.min(turned ? x.to : kg, x.to) : kg, to = Math.max(f.step, Math.min(moved(from, -f.step, f.step), onGrid(from * (1 - off), f.step)));
    return { hand: x.hand, state: 'back', unit: 'kg', from: kg, to, ok: 0, need: x.need, ...(x.sets ? { sets: x.sets } : {}), why: `${days} przerwy, zaczynasz lżej` };
  });
}
