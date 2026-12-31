import test from 'node:test';
import assert from 'node:assert/strict';
import { switchMethod } from '../src/analysis.ts';
import { effortText, handSummary, isRated, makeItem, nextTime, maxAnywhere, maxFor, maxWorkout, pickPreset, progressionName, prefill, progressionOf, rateHand, setKind, suggest, usualPct, usualPlan, warmText, warmupW } from '../src/logic.ts';
import { DEFAULT_METHODS, DEFAULT_PRESETS, presets, setMethods, setPresets } from '../src/methods.ts';
import { ifAllGoesWell, judge, likely, paceOf, placeOf, rules, ruleText } from '../src/outlook.ts';
import { hours, timeSpent } from '../src/review.ts';
import type { Block, Exercise, PlanItem, Progression, Workout } from '../src/types.ts';

const ex: Exercise = { id: 'curl', name: 'Curl', direction: 'Cup', description: '', perLocation: false, twoHanded: true, step: 0.5 };
const item = (id: string, reps = 5, more: Partial<PlanItem> = {}): PlanItem => ({ id, exerciseId: 'curl', protocol: { type: 'reps', sets: 3, reps, repsMax: null, secs: null }, restSec: 180, optional: false, note: '', role: 'progress', ...more });
const day = (id: string, items: PlanItem[]) => ({ id, name: id, rest: !items.length, items });
const block: Block = { id: 'b', name: 'B', goal: '', priorities: '', order: 1, status: 'planned', pos: 0, days: [day('1', [item('a')]), day('2', []), day('3', [item('b')]), day('4', []), day('5', [item('c', 10, { role: 'rehab' })]), day('6', []), day('7', [])] } as unknown as Block;
const g: Progression = { on: true, kind: 'weight', step: 1, pct: null, sessions: 1, goal: null };

test('the same sets in two sessions share one rule, other sets do not', () => {
  const { list, still } = rules(block, [ex]);
  assert.deepEqual(list.map((r) => [r.ids, r.days, r.perWeek]), [[['a', 'b'], [0, 2], 2]]);
  assert.deepEqual(still, []);
});

test('where a rule leads when every session succeeds', () => {
  assert.equal(ifAllGoesWell(40, item('a'), g, ex, 2, 4), 48);
  assert.equal(ifAllGoesWell(40, item('a'), { ...g, sessions: 2 }, ex, 2, 4), 44);
  const range = item('a', 8, { protocol: { type: 'reps', sets: 3, reps: 8, repsMax: 11, secs: null } });
  assert.equal(ifAllGoesWell(40, range, { ...g, kind: 'double' }, ex, 2, 4), 42, 'three sessions of climbing, the fourth earns the kilogram');
});

test('a rule faster than people grow is told so, with one that holds', () => {
  const [auto] = rules(block, [ex]).list, r = { ...auto, item: pickPreset(auto.item, 'classic', ex) }, pace = paceOf([], [block], block, r, 'B', [ex], 'Dom', '2026-12-28');
  assert.equal(pace.own, false);
  assert.equal(Math.round(pace.at(8).mid * 1000), 1050);
  const j = judge(40, r, pace);
  assert.equal(j.verdict, 'fast');
  const calm = { ...r, item: { ...r.item, progression: j.better!.rule } };
  assert.equal(judge(40, calm, pace).verdict, 'fits');
  assert.equal(judge(40, { ...r, item: { ...r.item, progression: { ...g, kind: 'feel' } } }, pace).verdict, 'self');
});

test('words of a rule', () => {
  assert.equal(ruleText({ ...g, pct: 2.5 }), '+2,5% co udaną sesję');
  assert.equal(ruleText({ ...g, sessions: 3 }), '+1 kg co 3 udane sesje');
  assert.equal(ruleText({ ...g, sessions: 5 }), '+1 kg co 5 udanych sesji');
  assert.equal(ruleText({ ...g, kind: 'double' }, { type: 'reps', repsMax: 12 }), 'do 12 powt., potem +1 kg');
});

test('general rules from the settings reach every plan, but not exercises with a rule of their own', () => {
  try {
    setMethods(DEFAULT_METHODS.map((m) => (m.id === 'r5' ? { ...m, restSec: 240, pct: 85, progression: { ...g, step: 2 } } : m)));
    assert.equal(progressionOf(item('a'), ex).path!.name, 'Siła', 'a rule kept there from before the paths is not used');
    assert.equal(progressionOf(item('a', 5, { progression: g }), ex).step, 1);
    assert.equal(progressionOf(item('a', 5, { role: 'rehab' }), ex).on, false);
    assert.equal(usualPct(item('a').protocol), 85);
    assert.equal(switchMethod(item('a', 10, { restSec: 120 }), '5').restSec, 240, 'an untouched rest follows');
    assert.equal(switchMethod(item('a', 10, { restSec: 90 }), '5').restSec, 90, 'a rest set by hand stays');
  } finally { setMethods(); }
});

test('sets grow up to the goal, then the weight grows and the sets start again', () => {
  const plan = setKind(item('a'), 'sets', ex), log: Workout[] = [];
  assert.equal(plan.progression!.goal, 5);
  const train = (reps: number, accept = true) => {
    const n = log.length, w = prefill({ id: `w${n}`, kind: 'training', blockId: 'b', blockName: '', dayIndex: 0, title: '', date: `2026-01-${String(n + 1).padStart(2, '0')}`, location: 'Dom', startedAt: n, finishedAt: n, status: 'done', items: [makeItem(plan, ex)] }, log, [ex]), i = w.items[0];
    const kg = n ? suggestKg(w) : 40;
    i.sets = i.sets.map(() => ({ done: true, w: { B: accept ? kg : 40 }, r: { B: reps } }));
    log.push(w);
    return `${i.sets.length}x${kg}`;
  };
  const suggestKg = (w: Workout) => suggest(log, w, w.items[0], ex)[0].to;
  assert.deepEqual([train(5), train(5), train(4), train(5), train(5), train(5)], ['3x40', '4x40', '5x40', '5x40', '3x41', '4x41']);
  assert.equal(usualPlan(log, undefined, 'curl')!.protocol.sets, 3, 'an extra exercise starts from the number in the plan');
  assert.equal(ifAllGoesWell(40, plan, { ...plan.progression!, pct: null, step: 1 }, ex, 3, 2), 42, 'every third session');
});

test('a full session that went through only just can hold the weight back', () => {
  const run = (spare: boolean, effort: 'ok' | 'hard', kind: 'weight' | 'sets' = 'weight') => {
    const plan = item('a', 5, { progression: { ...g, kind, spare } }), done = makeItem(plan, ex), now = makeItem(plan, ex);
    done.sets = done.sets.map(() => ({ done: true, w: { B: 40 }, r: { B: 5 } })); done.effort = effort;
    const w = (id: string, date: string, i: typeof done, status: 'done' | 'active'): Workout => ({ id, kind: 'training', blockId: 'b', blockName: '', dayIndex: 0, title: '', date, location: 'Dom', startedAt: 1, finishedAt: null, status, items: [i] });
    const s = suggest([w('1', '2026-01-01', done, 'done')], w('2', '2026-01-03', now, 'active'), now, ex)[0];
    return [s.to, s.sets];
  };
  assert.deepEqual([run(false, 'hard'), run(true, 'hard'), run(true, 'ok')], [[41, undefined], [40, undefined], [41, undefined]]);
  assert.deepEqual([run(true, 'hard', 'sets'), run(true, 'ok', 'sets')], [[40, 3], [40, 4]]);
  assert.match(ruleText({ ...g, spare: true }), /jeśli nie ledwo/);
});

test('sets far below the max have room to grow fast, sets at its limit do not', () => {
  const [r] = rules(block, [ex]).list, pace = (kg: number) => kg * paceOf([], [block], block, r, 'B', [ex], 'Dom', '2026-12-28', kg, 50).at(8).mid;
  assert.ok(Math.abs(pace(35) - 50 * 1.05 / 1.2) < 0.01, String(pace(35)));
  assert.ok(Math.abs(pace(45) - 45 * 1.05) < 0.01, 'above what the max tells only the usual pace is left');
});

test('one rule written in two ways is one row', () => {
  const p = (progression: Progression) => ({ ...block, days: [day('1', [pickPreset(item('a'), 'classic', ex)]), day('2', [item('b', 5, { progression })])] });
  const { preset: _, ...same } = progressionOf(pickPreset(item('a'), 'classic', ex), ex);
  assert.equal(rules(p({ ...same, round: 0.5, spare: false }), [ex]).list.length, 1);
  assert.equal(rules(p({ ...same, sessions: 3 }), [ex]).list.length, 2);
});

test('a progression is picked from the list and follows it', () => {
  const picked = pickPreset(item('a'), 'sets', ex);
  assert.equal(picked.progression!.preset, 'sets');
  assert.equal(pickPreset(picked, 'classic', ex).progression!.preset, 'classic', 'one picked for good is not the path');
  assert.equal(progressionOf(pickPreset(item('a'), null, ex), ex).on, false);
  assert.deepEqual(pickPreset(item('a'), 'double', ex).protocol.repsMax, 8);
  try {
    setPresets(DEFAULT_PRESETS.map((p) => (p.id === 'sets' ? { ...p, name: 'Moja', rule: { ...p.rule, goal: 6 } } : p)));
    assert.deepEqual([progressionOf(picked, ex).goal, progressionName(picked, ex)], [6, 'Moja']);
    setPresets(DEFAULT_PRESETS.filter((p) => p.id !== 'sets'));
    assert.deepEqual([progressionOf(picked, ex).kind, progressionName(picked, ex)], ['sets', 'Ustawiona ręcznie'], 'taken off the list, the exercise keeps its rule');
  } finally { setPresets(); }
});

test('a rule set by hand that says the same as one on the list gets its name', () => {
  const old: Progression = { on: true, kind: 'weight', step: 0.5, pct: 2.5, sessions: 1, goal: null, spare: true };
  assert.equal(progressionName(item('a', 5, { progression: old }), ex), 'Klasyczna z oceną');
  assert.equal(progressionName(item('a', 5, { progression: { ...old, sessions: 4 } }), ex), 'Ustawiona ręcznie');
});

test('without a max the first weight tells how much room there is', () => {
  const after = (reps: number, kg: number) => {
    const [r] = rules({ ...block, days: [{ id: 'd', rest: false, name: '', items: [item('a', reps, { start: { kg: { B: kg } } })] }] }, [ex]).list;
    return kg * paceOf([], [block], block, r, 'B', [ex], 'Dom', '2026-12-28', kg).at(8).mid;
  };
  // Both are the usual share of 50 kg, so both lead to what 52.5 kg allows.
  assert.ok(Math.abs(after(5, 50 * usualPct(item('a', 5).protocol) / 100) - 52.5 / 1.2) < 0.01);
  assert.ok(Math.abs(after(8, 50 * usualPct(item('a', 8).protocol) / 100) - 52.5 / 1.3) < 0.01);
});

test('all sets of one exercise share its max', () => {
  const b: Block = { ...block, days: [{ id: 'd', rest: false, name: '', items: [item('a', 5, { start: { kg: { B: 40 } } }), item('b', 8, { start: { kg: { B: 30 } } })] }] };
  const r = rules(b, [ex]).list.find((x) => x.item.id === 'b')!, max = 4000 / usualPct(item('a', 5).protocol);
  assert.ok(Math.abs(30 * paceOf([], [b], b, r, 'B', [ex], 'Dom', '2026-12-28', 30).at(8).mid - (max * 1.05) / 1.3) < 0.01);
});

test('a max from another place and a slowly growing one still show the room', () => {
  const bench = { ...ex, perLocation: true }, start = { kg: { B: 40 } }, b: Block = { ...block, days: [{ id: 'd', rest: false, name: '', items: [item('a', 5, { start })] }] };
  const [r] = rules(b, [bench]).list, now = '2026-12-28', ws = [maxWorkout(bench, '2026-06-01', 'Krk', { B: 49 }), maxWorkout(bench, '2026-12-20', 'Krk', { B: 50 })];
  assert.equal(placeOf(ws, bench, 'Dom'), 'Krk');
  assert.equal(placeOf([...ws, maxWorkout(bench, '2026-01-01', 'Dom', { B: 45 })], bench, 'Dom'), 'Dom');
  assert.ok(Math.abs(40 * paceOf(ws, [b], b, r, 'B', [bench], 'Krk', now, 40, 50).at(8).mid - 52.5 / 1.2) < 0.01);
});

test('the numbers behind a forecast add up', () => {
  const [r] = rules(block, [ex]).list, look = (kg: number, max: number | null) => { const p = paceOf([], [block], block, r, 'B', [ex], 'Dom', '2026-12-28', kg, max); return { ...p.why!, then: kg * p.at(8).mid }; };
  const low = look(30, 48), high = look(42, 48);
  assert.deepEqual([low.allows, low.byRoom, low.guess], [40, true, null]);
  assert.ok(Math.abs(low.then - 40 * 1.05) < 1e-9);
  assert.equal(high.byRoom, false);
  assert.ok(Math.abs(high.then - 42 * (1 + high.grows)) < 1e-9);
  assert.equal(look(30, null).guess, 'start');
});

test('the likely weight grows session by session', () => {
  const [r] = rules(block, [ex]).list, rule: Progression = { ...g, pct: 2.5, step: 0.5 };
  const run = (kg: number, max: number | null, weeks: number, perWeek = 1) => { const p = paceOf([], [block], block, r, 'B', [ex], 'Dom', '2026-12-28', kg, max); return { ...likely(kg, r.item, rule, ex, perWeek, weeks, p), all: ifAllGoesWell(kg, r.item, rule, ex, perWeek, weeks), hi: kg * p.at(weeks).hi }; };
  const tight = run(40, 48, 8), roomy = run(30, 48, 8);
  assert.ok(tight.kg > 42 && tight.kg < tight.hi && tight.kg < tight.all, String(tight.kg));
  assert.ok(tight.first! <= 2, 'the first kilogram comes in days, not in two months');
  assert.equal(roomy.done, 8, 'far below the max every session adds');
  assert.equal(Math.round(roomy.kg * 100), Math.round(roomy.all * 100));
  assert.ok(run(40, 48, 8, 3).kg <= run(40, 48, 8, 3).hi);
});

test('a forecast takes the max from another place, although sets were done here', () => {
  const bench = { ...ex, perLocation: true }, it = makeItem(item('a'), bench), now = '2026-12-28';
  it.sets.forEach((x) => { x.done = true; x.w = { B: 40 }; });
  const here: Workout = { ...maxWorkout(bench, '2026-12-22', 'Dom', { B: 1 }), kind: 'training', items: [it] }, ws = [here, maxWorkout(bench, '2026-12-01', 'Krk', { B: 50 })];
  assert.equal(placeOf(ws, bench, 'Dom'), 'Dom');
  assert.equal(maxFor(ws, bench, [bench], 'Dom', now), null, 'weights for a training stay with the place');
  const m = maxAnywhere(ws, bench, [bench], 'Dom', now)!;
  assert.deepEqual([m.place, m.tested.B], ['Krk', 50]);
  assert.equal(maxAnywhere([...ws, maxWorkout(bench, '2026-11-01', 'Dom', { B: 45 })], bench, [bench], 'Dom', now)!.place, 'Dom');
});

test('holds get longer up to the goal, then the weight grows and the seconds start again', () => {
  const iso = item('a', 5, { protocol: { type: 'iso', sets: 4, reps: null, repsMax: null, secs: 10 } }), plan = pickPreset(iso, 'hold', ex), log: Workout[] = [];
  const train = (short = false) => {
    const n = log.length, w = prefill({ id: `w${n}`, kind: 'training', blockId: 'b', blockName: '', dayIndex: 0, title: '', date: `2026-01-${String(n + 1).padStart(2, '0')}`, location: 'Dom', startedAt: n, finishedAt: n, status: 'done', items: [makeItem(plan, ex)] }, log, [ex]), i = w.items[0], t = suggest(log, w, i, ex)[0];
    const kg = t?.unit === 'kg' ? t.to : i.w.B ?? 15, secs = t ? t.secs?.to ?? t.to : 10;
    i.sets = i.sets.map((_, k) => ({ done: true, w: { B: kg }, r: { B: short && k === 3 ? secs - 1 : secs } }));
    log.push(w);
    return `${secs}s ${kg}`;
  };
  assert.deepEqual([train(), train(), train(true), train(), train(), train(), train()], ['10s 15', '12s 15', '6s 15.5', '6s 15.5', '8s 15.5', '10s 15.5', '12s 15.5']);
  assert.equal(ruleText(plan.progression!, iso.protocol), 'od 6 do 12 s, potem +2,5%');
  assert.equal(ifAllGoesWell(15, plan, plan.progression!, ex, 2, 4), 16, 'every fourth session');
  assert.equal(pickPreset(item('a'), 'hold', ex).protocol.type, 'reps');
});
test('a saved list gets new ready progressions, but not those taken off it', () => {
  const own = DEFAULT_PRESETS.filter((p) => p.id !== 'hold' && p.id !== 'feel'), hold = DEFAULT_PRESETS.find((p) => p.id === 'hold')!, saved = (goal: number) => { setPresets([{ ...hold, rule: { ...hold.rule, goal } }]); return presets().find((p) => p.id === 'hold')!.rule.goal; };
  assert.deepEqual([saved(15), saved(20)], [null, 20], 'the old usual 15 s goes, a goal of the user stays');
  try {
    setPresets(own);
    assert.deepEqual([presets().some((p) => p.id === 'hold'), presets().some((p) => p.id === 'feel')], [true, false]);
    setPresets(own, DEFAULT_PRESETS.map((p) => p.id));
    assert.equal(presets().some((p) => p.id === 'hold'), false);
  } finally { setPresets(); }
});

test('a maintained lift may grow, more slowly, and standing so far does not hold it back', () => {
  const at8 = (role: 'progress' | 'maintain', ws: Workout[] = []) => { const b: Block = { ...block, priorities: role === 'maintain' ? 'riser' : '', days: [day('1', [item('a', 5)]), ...['2', '3', '4', '5'].map((n) => ({ ...day(n, []), rest: true }))] }, [r] = rules(b, [ex]).list; return paceOf(ws, [b], b, r, 'B', [ex], 'Dom', '2026-12-28', 40, 48).at(8).mid; };
  assert.ok(at8('maintain') > 1 && at8('maintain') < at8('progress'));
  const flat = Array.from({ length: 8 }, (_, n): Workout => { const it = makeItem(item('a'), ex); it.sets.forEach((x) => { x.done = true; x.w = { B: 40 }; x.r = { B: 5 }; }); return { ...maxWorkout(ex, `2026-${n < 4 ? 11 : 12}-${String((n % 4) * 7 + 1).padStart(2, '0')}`, 'Dom', { B: 1 }), id: `f${n}`, kind: 'training', items: [it] }; });
  assert.equal(at8('maintain', flat), at8('maintain'));
});

test('one warm-up weight for both hands, from the weaker one', () => {
  assert.deepEqual(warmupW({ P: 40, L: 36 }, false, 50, 0.5), { P: 18, L: 18 });
  assert.deepEqual(warmupW({ P: 40 }, false, 50, 0.5), { P: 20, L: 20 });
  assert.deepEqual([warmupW({ B: 40 }, true, 70, 0.5), warmupW({}, false, 50, 0.5)], [{ B: 28 }, {}]);
  const it = (warm: { n: number; reps: number; w: { P: number; L: number } }[]) => ({ ...makeItem(item('a'), { ...ex, twoHanded: false }), warm });
  assert.equal(warmText(it([{ n: 0, reps: 5, w: { P: 18, L: 18 } }, { n: 1, reps: 3, w: { P: 25, L: 25 } }])), '18/25 kg');
  assert.equal(warmText(it([{ n: 0, reps: 5, w: { P: 20, L: 18 } }])), 'P 20 · L 18 kg');
});

test('each hand goes by its own rating', () => {
  const two = { ...ex, twoHanded: false }, run = (kind: 'careful' | 'feel' | 'sets', P: 'ok' | 'easy', L: 'hard' | 'pain') => {
    let it = makeItem(pickPreset(item('a'), kind, two), two);
    it = { ...it, sets: it.sets.map(() => ({ done: true, w: { P: 40, L: 40 }, r: { P: 5, L: 5 } })) };
    it = rateHand(it, 'P', P);
    assert.equal(isRated(it), false);
    it = rateHand(it, 'L', L);
    const done: Workout = { ...maxWorkout(two, '2026-12-01', 'Dom', { P: 1 }), kind: 'training', items: [it] }, cur: Workout = { ...done, id: 'now', date: '2026-12-08', status: 'active', items: [makeItem(pickPreset(item('a'), kind, two), two)] };
    return { it, next: suggest([done], cur, cur.items[0], two).map((x) => [x.to, x.sets ?? 0]) };
  };
  assert.deepEqual(run('careful', 'ok', 'hard').next, [[41, 0], [40, 0]]);
  assert.deepEqual(run('feel', 'easy', 'pain').next, [[42, 0], [40, 0]]);
  assert.deepEqual(run('sets', 'ok', 'pain').next, [[40, 0], [40, 0]], 'sets are shared, so pain in one hand stops both');
  const { it } = run('careful', 'ok', 'hard');
  assert.deepEqual([it.effort, effortText(it), isRated(it)], ['hard', 'P zapas 1–2 · L ledwo', true]);
});

test('a hold failed by the timer repeats the same step', () => {
  const plan = item('a', 5, { protocol: { type: 'iso', sets: 2, reps: null, repsMax: null, secs: 10 } }), two = { ...ex, twoHanded: false };
  const run = (kind: 'hold' | 'time' | 'feel') => {
    const p = { ...plan, progression: { on: true, sessions: 1, unit: 'kg' as const, step: 1, kind, by: 2, ...(kind === 'hold' ? { top: 20 } : {}) } } as PlanItem;
    const it = { ...makeItem(p, two), sets: [14, 14].map((n, k) => ({ done: true, w: { P: 40, L: 40 }, r: { P: n, L: k ? 0 : n }, aim: { P: n, L: n } })) };
    const done: Workout = { ...maxWorkout(two, '2026-12-01', 'Dom', { P: 1 }), kind: 'training', items: [it] }, cur: Workout = { ...done, id: 'now', date: '2026-12-08', status: 'active', items: [makeItem(p, two)] };
    return { it, s: suggest([done], cur, cur.items[0], two), next: prefill(cur, [done], [two]).items[0].sets[0].r };
  };
  const hold = run('hold');
  assert.deepEqual(hold.next, { P: 6, L: 12 });
  assert.ok(hold.s[0].to > 14 && hold.s[1].to === 12);
  assert.match(hold.s[1].why!, /14\/✗/);
  assert.match(handSummary(hold.it, 'L'), /14\/✗/);
  assert.equal(run('time').s[1].to, 14);
  assert.deepEqual(run('feel').s[1].to, 40, 'one failed set of two does not lower the weight');
});

test('history tells what comes next, only for the newest result', () => {
  const two = { ...ex, twoHanded: false }, plan = pickPreset(item('a'), 'careful', two);
  const at = (id: string, date: string, L: number): Workout => ({ ...maxWorkout(two, date, 'Dom', { P: 1 }), id, kind: 'training', items: [{ ...makeItem(plan, two), sets: [5, 5, 5].map((n) => ({ done: true, w: { P: 40, L: 40 }, r: { P: n, L } })), effort: 'ok' }] });
  const ws = [at('1', '2026-12-01', 5), at('2', '2026-12-08', 4)], say = (w: Workout, b: Block[] = []) => nextTime(ws, w, w.items[0], [two], b);
  assert.deepEqual(say(ws[0]), []);
  assert.deepEqual(say(ws[1]).map((x) => x.up), [true, false]);
  assert.match(say(ws[1])[0].text, /^P 40 → 41 kg$/);
  assert.match(say(ws[1])[1].text, /^L zostaje 40 kg \(ostatnio 4\/4\/4/);
  const off = { ...block, id: ws[1].blockId ?? 'b', days: [day('1', [{ ...plan, progression: { ...plan.progression!, on: false } }])] } as Block;
  assert.deepEqual(say({ ...ws[1], blockId: off.id }, [off]), [{ up: false, text: 'to samo, bez progresji w planie' }]);
});

test('time of trainings adds up by week, month and training', () => {
  const at = (date: string, min: number, title: string, more: Partial<Workout> = {}): Workout => ({ ...maxWorkout(ex, date, 'Dom', { B: 1 }), id: date + title, kind: 'training', title, startedAt: 0, finishedAt: min * 60000, ...more, past: more.past });
  const t = timeSpent([at('2026-11-30', 60, 'A'), at('2026-12-09', 80, 'A'), at('2026-12-10', 50, 'B'), at('2026-12-10', 2, 'Z'), at('2026-12-10', 70, 'P', { past: true }), at('2026-12-10', 90, 'S', { kind: 'sparring' })], '2026-12-11')!;
  assert.deepEqual([t.total, t.count, t.unknown, t.week, t.month, t.average], [190, 3, 2, 130, 130, 63]);
  assert.deepEqual(t.weeks.map((w) => [w.from, w.min, w.count]), [['2026-11-30', 60, 1], ['2026-12-07', 130, 2]]);
  assert.deepEqual(t.days, [{ title: 'A', min: 70, count: 2 }, { title: 'B', min: 50, count: 1 }]);
  assert.deepEqual([hours(45), hours(60), hours(130)], ['45 min', '1 h', '2 h 10 min']);
  assert.equal(timeSpent([], '2026-12-11'), null);
});
