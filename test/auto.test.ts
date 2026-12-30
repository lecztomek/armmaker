import test from 'node:test';
import assert from 'node:assert/strict';
import { autoFit, isAuto, refit } from '../src/auto.ts';
import { pickPreset, progressionOf } from '../src/logic.ts';
import type { Exercise, PlanItem, Protocol } from '../src/types.ts';

const ex = (step: number, P: number, L = P): Exercise => ({ id: 'e', name: 'E', direction: 'Cup', description: '', perLocation: false, twoHanded: false, step, work: { P, L } });
const item = (p: Partial<Protocol> = {}): PlanItem => ({ id: 'i', exerciseId: 'e', protocol: { type: 'reps', sets: 3, reps: 5, repsMax: null, secs: null, ...p }, restSec: 180, optional: false, note: '', role: 'progress' });
const fit = (e: Exercise, p?: Partial<Protocol>) => { const f = autoFit(item(p), e)!, g = progressionOf(f.item, e); return [g.kind, f.item.protocol.repsMax, g.goal ?? null]; };

test('a small step goes on at once, a big one after repetitions worth as much', () => {
  assert.deepEqual(fit(ex(0.5, 20)).slice(0, 2), ['weight', null]);
  assert.deepEqual(fit(ex(1, 24)).slice(0, 2), ['weight', null]);
  assert.deepEqual(fit(ex(1, 16)).slice(0, 2), ['double', 8]);
  assert.deepEqual(fit(ex(2.5, 20)).slice(0, 2), ['double', 10]);
  assert.deepEqual(fit(ex(5, 10)).slice(0, 2), ['double', 11], 'never without end');
  assert.match(autoFit(item(), ex(1, 16))!.why, /^\+1 kg to 6,3% z 16 kg, czyli tyle, co 2–3 powt/);
  assert.match(autoFit(item(), ex(5, 10))!.why, /mniejszy odważnik/);
});
test('the weaker hand decides, and heavy lifts go by percent', () => {
  assert.equal(fit(ex(1, 24, 16))[0], 'double');
  assert.match(autoFit(item(), ex(0.5, 100))!.how, /\+2,5 kg/);
});
test('holds grow in seconds, MAX sets need more repetitions, an own range is kept', () => {
  const iso = { type: 'iso' as const, reps: null, secs: 10 }, max = { type: 'max' as const, reps: null };
  assert.deepEqual(fit(ex(0.5, 30), iso), ['hold', null, 12], 'time first also with a small step');
  assert.deepEqual(fit(ex(1, 16), iso), ['hold', null, 16]);
  assert.deepEqual([fit(ex(0.5, 30), max)[2], fit(ex(1, 16), max)[2]], [10, 13]);
  assert.deepEqual(fit(ex(0.5, 30), { reps: 8, repsMax: 12 }).slice(0, 2), ['double', 12]);
});
test('nothing without a weight or for sets only ticked off', () => {
  assert.equal(autoFit(item(), { ...ex(1, 16), work: undefined }), null);
  assert.equal(autoFit(item({ type: 'free', reps: null }), ex(1, 16)), null);
});
test('fitted again when the sets change, but not over a choice from the list', () => {
  const e = ex(1, 16), a = autoFit(item(), e)!.item;
  assert.deepEqual(autoFit(a, e)!.item, a, 'the same every time');
  assert.equal(isAuto(a, e), true);
  assert.equal(isAuto(a, ex(0.5, 16)), false, 'another step, another rule');
  assert.equal(autoFit(a, ex(0.5, 16))!.item.protocol.repsMax, null, 'the range added before goes away');
  const eight = refit(a, { ...a, protocol: { ...a.protocol, reps: 8 } }, e);
  assert.deepEqual([eight.protocol.reps, eight.protocol.repsMax], [8, 11]);
  assert.equal(refit(a, { ...a, protocol: { ...a.protocol, sets: 4 } }, e).protocol.repsMax, 8);
  const own = pickPreset(a, 'classic', e);
  assert.equal(refit(a, own, e), own);
  assert.equal(isAuto(own, e), false);
});
