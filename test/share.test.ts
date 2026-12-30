import test from 'node:test';
import assert from 'node:assert/strict';
import { deflateRawSync } from 'node:zlib';
import { decodePlan, encodePlan, mergePlan } from '../src/share.ts';
import { starterPlan } from '../src/seed.ts';

const { block, exercises } = starterPlan(3);
const code = (v: unknown) => deflateRawSync(Buffer.from(JSON.stringify(v))).toString('base64url');

test('a plan survives the link and links stay short', async () => {
  block.days[0].items[0].progression = { on: true, step: 1, sessions: 2, goal: null };
  block.days[0].items[0].warmup = [];
  const link = await encodePlan({ ...block, status: 'active', pos: 4 }, exercises);
  assert.match(link, /^[\w-]+$/);
  assert.ok(link.length < 2000, `${link.length}`);
  const got = (await decodePlan(link))!;
  assert.equal(got.block.status, 'planned');
  assert.equal(got.block.pos, 0);
  const view = (b: typeof block, ex: typeof exercises) => b.days.map((d) => [d.name, d.rest, d.items.map((i) =>
    [ex.find((e) => e.id === i.exerciseId)!.name, i.protocol.type, i.protocol.sets, i.protocol.reps ?? null, i.protocol.repsMax ?? null, i.protocol.secs ?? null, i.restSec, i.progression, i.warmup])]);
  assert.deepEqual(view(got.block, got.exercises), view(block, exercises));
});

test('the receiver keeps own exercises with the same name', async () => {
  const got = (await decodePlan(await encodePlan(block, exercises)))!;
  const mine = [{ ...exercises.find((e) => e.id === 'wrist')!, id: 'my-wrist', name: 'wrist CURL ' }];
  const m = mergePlan(got, mine, 7);
  assert.equal(m.exercises.length, exercises.length - 1);
  assert.equal(m.block.days[1].items[0].exerciseId, 'my-wrist');
  assert.equal(m.block.order, 7);
  const ids = new Set([...m.exercises, ...mine].map((e) => e.id));
  assert.ok(m.block.days.every((d) => d.items.every((i) => ids.has(i.exerciseId))));
});

test('broken or hostile links are harmless', async () => {
  for (const bad of ['', 'abc', '%%%', code({ v: 2 }), code(null), code({ v: 1, name: 'x'.repeat(600_000) })]) assert.equal(await decodePlan(bad), null);
  const odd = (await decodePlan(code({ v: 1, name: {}, length: 'x', ex: [{ name: 5 }], days: [null, { items: [{ e: 0, protocol: { type: 'test', sets: 1e9 } }, { e: 9 }, 3] }] })))!;
  assert.equal(odd.block.name, 'Plan');
  assert.deepEqual(odd.block.days.map((d) => d.items.map((i) => [i.protocol.type, i.protocol.sets])), [[], [['reps', 30]]]);
});
test('the rough working weight stays private', async () => {
  const { block, exercises } = starterPlan(0), used = block.days.flatMap((d) => d.items)[0].exerciseId;
  const got = await decodePlan(await encodePlan(block, exercises.map((e) => (e.id === used ? { ...e, work: { P: 77.25, L: 66.25 }, paths: { strength: 'x' }, step: 1 } : e))));
  assert.ok(!JSON.stringify(got).includes('77.25') && !JSON.stringify(got).includes('"work"') && !JSON.stringify(got).includes('"paths"'));
});
