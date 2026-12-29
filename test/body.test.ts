import test from 'node:test';
import assert from 'node:assert/strict';
import { bodyViews, withMeasurement } from '../src/body.ts';

test('one entry a day, empty numbers and days are gone, dates in order', () => {
  let l = withMeasurement([], '2026-03-01', { biceps: { P: 40, L: 39 }, waga: { B: null } });
  l = withMeasurement(l, '2026-01-01', { biceps: { P: 39, L: null } });
  assert.deepEqual(l.map((m) => [m.date, Object.keys(m.v)]), [['2026-01-01', ['biceps']], ['2026-03-01', ['biceps']]]);
  l = withMeasurement(l, '2026-03-01', { biceps: { P: 41 } });
  assert.deepEqual([l.length, l[1].v.biceps.P], [2, 41]);
  assert.equal(withMeasurement(l, '2026-03-01', { biceps: { P: null } }).length, 1);
});
test('change against about three months before, or the earliest', () => {
  const at = (date: string, B: number) => ({ date, v: { waga: { B } } });
  const [v] = bodyViews([at('2026-06-01', 90), at('2026-01-01', 95), at('2026-02-20', 93), at('2026-05-01', 91)]);
  assert.deepEqual([v.last.v.B, v.was!.date], [90, '2026-02-20']);
  assert.equal(bodyViews([at('2026-05-01', 91), at('2026-06-01', 90)])[0].was!.date, '2026-05-01');
  assert.equal(bodyViews([at('2026-05-01', 91)])[0].was, null);
  assert.deepEqual(bodyViews([]), []);
});
