import test from 'node:test';
import assert from 'node:assert/strict';
import { stageNow } from '../src/cycle.ts';

test('the circle shows where the next step is', () => {
  const f = { base: true, plan: true, advice: 0, left: 30 };
  assert.equal(stageNow({ ...f, base: false, plan: false, left: null }), 'base');
  assert.equal(stageNow({ ...f, plan: false, left: null }), 'plan');
  assert.equal(stageNow({ ...f, base: false }), 'train', 'a running plan goes on without ratios');
  assert.equal(stageNow({ ...f, left: 5 }), 'results');
  assert.equal(stageNow({ ...f, left: 5, advice: 1 }), 'advice');
});
