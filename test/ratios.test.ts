import test from 'node:test';
import assert from 'node:assert/strict';
import { isClose, ratioViews, type Today } from '../src/ratios.ts';
import type { Series } from '../src/forecast.ts';
import type { Exercise, Settings } from '../src/types.ts';

const ex = (id: string, twoHanded = false) => ({ id, name: id, direction: '', description: '', perLocation: false, twoHanded, step: 1 }) as Exercise;
const line = (id: string, points: [string, object][]) => ({ key: id, exerciseId: id, name: id, detail: '', direction: '', kind: 'max', hands: Object.keys(points[0][1]), points: points.map(([date, kg]) => ({ date, kg })) }) as unknown as Series;
const list = [ex('cup'), ex('pron'), ex('row', true)], now = '2026-06-01', none: Today = () => [];
const get = (series: Series[], items: { id: string; pct: number | null }[], today = none) => ratioViews({ id: 'main', locations: [], lastLocation: '', ratios: { base: 'cup', items } } as Settings, list, series, today, now)!;
const cup = line('cup', [['2026-01-01', { P: 50, L: 40 }], ['2026-05-20', { P: 50, L: 50 }]]), pron = line('pron', [['2026-01-01', { P: 25, L: 24 }], ['2026-05-20', { P: 30, L: 25 }]]);

test('each hand against the same hand, and whether it gets closer', () => {
  const [p, l] = get([cup, pron], [{ id: 'pron', pct: 70 }]).list[0].hands;
  assert.deepEqual([p.pct, p.gap, p.missing, p.was!.pct, p.move], [60, -10, 5, 50, 'closer']);
  assert.deepEqual([l.pct, l.was!.pct, l.move], [50, 60, 'farther']);
});
test('coming down to the target is closer too, near it is right', () => {
  const v = get([cup, pron], [{ id: 'pron', pct: 48 }]).list[0];
  assert.deepEqual(v.hands.map((h) => h.move), ['farther', 'closer']);
  assert.equal(v.hands[0].missing, null);
  assert.equal(isClose(v), false);
  assert.equal(isClose(get([cup, line('pron', [['2026-05-20', { P: 31, L: 29 }]])], [{ id: 'pron', pct: 60 }]).list[0]), true);
});
test('estimates count only when both lifts have one', () => {
  const one: Today = (e) => (e.id === 'cup' ? [{ hand: 'P', y: 55 }] : []), both: Today = (e) => [{ hand: 'P', y: e.id === 'cup' ? 55 : 33 }];
  assert.deepEqual([get([cup, pron], [{ id: 'pron', pct: 70 }], one).list[0].hands[0].pct, get([cup, pron], [{ id: 'pron', pct: 70 }], one).list[0].hands[0].estimated], [60, false]);
  assert.deepEqual([get([cup, pron], [{ id: 'pron', pct: 70 }], both).list[0].hands[0].kg, get([cup, pron], [{ id: 'pron', pct: 70 }], both).list[0].hands[0].estimated], [33, true]);
});
test('two hands stand against the mean, no max gives no number, no target only shows', () => {
  assert.equal(get([cup, line('row', [['2026-05-20', { B: 100 }]])], [{ id: 'row', pct: null }]).list[0].hands[0].pct, 200);
  assert.equal(get([cup, pron], [{ id: 'pron', pct: null }]).list[0].hands[0].move, null);
  assert.equal(get([cup], [{ id: 'pron', pct: 70 }]).list[0].hands.length, 0);
  assert.equal(ratioViews({ id: 'main', locations: [], lastLocation: '' }, list, [cup], none, now), null);
});
