import assert from 'node:assert/strict';
import { test } from 'node:test';
import { joinedNext, linkNext, nextInSuperset, supersetOf } from '../src/superset.ts';

const make = (ids: string) => [...ids].map((id): { id: string; group?: string } => ({ id }));
const ids = (l: { id: string }[]) => l.map((i) => i.id).join('');

test('joins neighbours and cuts them', () => {
  let l = linkNext(make('abcd'), 'a', true, 'g1');
  assert.equal(ids(supersetOf(l, 'b')), 'ab');
  assert.equal(ids(supersetOf(l, 'c')), '');
  l = linkNext(linkNext(l, 'c', true, 'g2'), 'b', true, 'g3');
  assert.equal(ids(supersetOf(l, 'd')), 'abcd', 'two supersets become one');
  l = linkNext(l, 'b', false, 'g4');
  assert.deepEqual([ids(supersetOf(l, 'a')), ids(supersetOf(l, 'd'))], ['ab', 'cd']);
  assert.deepEqual([joinedNext(l, 'a'), joinedNext(l, 'b')], [true, false]);
  assert.equal(ids(supersetOf([l[0], l[2], l[1], l[3]], 'a')), '', 'moved apart');
  assert.equal(linkNext(l, 'd', true, 'x'), l, 'nothing after the last one');
});

test('sets go in turns with the rest after a round', () => {
  const at = (a: number, b: number, nb = 3, skipped = false) => [['a', a, 3], ['b', b, nb]].map(([id, n, all]) => ({ id: id as string, group: 'g', skipped: id === 'b' && skipped, sets: Array.from({ length: all as number }, (_, k) => ({ done: k < (n as number) })) }));
  assert.deepEqual(nextInSuperset(at(1, 0), 'a'), { id: 'b', rest: false });
  assert.deepEqual(nextInSuperset(at(1, 1), 'b'), { id: 'a', rest: true });
  assert.deepEqual(nextInSuperset(at(3, 3), 'b'), { id: null, rest: true });
  assert.deepEqual(nextInSuperset(at(3, 3, 4), 'b'), { id: 'b', rest: true }, 'one set more than the other');
  assert.deepEqual(nextInSuperset(at(1, 0, 3, true), 'a'), { id: 'a', rest: true }, 'the other one skipped');
  assert.equal(nextInSuperset([{ id: 'a', sets: [{ done: true }] }], 'a'), null);
});
