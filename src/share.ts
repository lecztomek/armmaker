import type { Block, Exercise, PlanItem, ProgressionKind, Protocol, ProtocolType, Role } from './types.ts';
import { isWeighted, typesOf, uid, weeksOf } from './logic.ts';
import { modern } from './seed.ts';
import { MUSCLES, musclesOf } from './analysis.ts';

/** A block travels inside the link itself (compressed), so no database access is shared. */
export interface SharedPlan { block: Block; exercises: Exercise[] }
const MAX_BYTES = 500_000;

async function pipe(data: Uint8Array<ArrayBuffer>, stream: CompressionStream | DecompressionStream): Promise<Uint8Array<ArrayBuffer>> {
  const reader = new Blob([data]).stream().pipeThrough(stream as ReadableWritablePair<Uint8Array<ArrayBuffer>, Uint8Array<ArrayBuffer>>).getReader();
  const parts: Uint8Array<ArrayBuffer>[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.length;
    if (size > MAX_BYTES) { void reader.cancel(); throw new Error('too big'); }
    parts.push(value);
  }
  return new Uint8Array(await new Blob(parts).arrayBuffer());
}

export async function encodePlan(block: Block, exercises: Exercise[]): Promise<string> {
  const used = [...new Set([...block.days.flatMap((d) => (d.rest ? [] : d.items.map((i) => i.exerciseId))), ...(block.tests ?? [])])].filter((id) => exercises.some((e) => e.id === id));
  const data = {
    v: 1, name: block.name, priorities: block.priorities, aim: block.aim ?? 'both', weeks: weeksOf(block), tests: (block.tests ?? []).map((id) => used.indexOf(id)).filter((n) => n >= 0),
    ex: used.map((id) => { const { id: _id, archived: _a, goals: _g, goalInfo: _i, work: _w, paths: _p, split: _s, ...e } = exercises.find((x) => x.id === id)!; return { ...e, ...musclesOf({ id, ...e }), weighted: isWeighted({ id, ...e }), types: typesOf({ id, ...e }) }; }),
    days: block.days.map((d) => ({
      name: d.name, rest: d.rest,
      items: d.rest ? [] : d.items.filter((i) => used.includes(i.exerciseId)).map(({ id: _id, exerciseId, start, at: _at, ...i }) => ({ ...i, /* own kilograms stay private */ ...(start?.pct ? { start: { pct: start.pct } } : {}), e: used.indexOf(exerciseId) })),
    })),
  };
  const bytes = await pipe(new TextEncoder().encode(JSON.stringify(data)), new CompressionStream('deflate-raw'));
  let bin = '';
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '');
}

type Raw = Record<string, unknown>;
const obj = (v: unknown): Raw => (v && typeof v === 'object' ? (v as Raw) : {});
const list = (v: unknown, max: number): Raw[] => (Array.isArray(v) ? v.slice(0, max).map(obj) : []);
const str = (v: unknown, max = 200) => (typeof v === 'string' ? v.slice(0, max) : '');
const num = (v: unknown, min: number, max: number, fallback: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : fallback);
const optNum = (v: unknown, max: number) => (typeof v === 'number' && v > 0 ? Math.min(max, v) : null);
const muscles = (v: unknown): string[] => MUSCLES.filter((k) => Array.isArray(v) && v.includes(k));
const ROLE: Role[] = ['progress', 'size', 'maintain', 'rehab'];
const KINDS: ProgressionKind[] = ['sets', 'hold', 'feel', 'weight', 'double', 'reps', 'time'];
const TYPES: ProtocolType[] = ['reps', 'max', 'iso', 'over', 'free'];

/** Links come from other people: rebuild every field instead of trusting the content. Null when unreadable. */
export async function decodePlan(code: string): Promise<SharedPlan | null> {
  try {
    const bin = atob(code.replaceAll('-', '+').replaceAll('_', '/'));
    const raw = obj(JSON.parse(new TextDecoder().decode(await pipe(Uint8Array.from(bin, (c) => c.charCodeAt(0)), new DecompressionStream('deflate-raw')))));
    if (raw.v !== 1) return null;
    const exercises = list(raw.ex, 200).map((e): Exercise => modern({
      id: uid(), name: str(e.name) || 'Ćwiczenie', direction: str(e.direction) || 'Inne', description: str(e.description, 3000),
      perLocation: e.perLocation === true, twoHanded: e.twoHanded === true, step: num(e.step, 0.05, 50, 0.5),
      ...(typeof e.weighted === 'boolean' ? { weighted: e.weighted, types: TYPES.filter((t) => Array.isArray(e.types) && e.types.includes(t)) } : {}),
      ...(e.main || e.secondary ? { main: muscles(e.main), secondary: muscles(e.secondary) } : {}),
    }));
    const item = (i: Raw): PlanItem[] => {
      const ex = exercises[i.e as number], p = obj(i.protocol), g = obj(i.progression);
      if (!ex) return [];
      const type = TYPES.find((t) => t === p.type) ?? 'reps';
      const protocol: Protocol = { type, sets: Math.round(num(p.sets, 1, 30, 3)), reps: optNum(p.reps, 1000), repsMax: optNum(p.repsMax, 1000), secs: optNum(p.secs, 3600) };
      return [{
        id: uid(), exerciseId: ex.id, protocol, restSec: num(i.restSec, 0, 3600, 180), optional: i.optional === true, ...(i.key === true ? { key: true } : {}), ...(str(i.group, 40) ? { group: str(i.group, 40) } : {}), ...(ROLE.includes(i.role as Role) ? { role: i.role as Role } : {}), note: str(i.note, 3000),
        ...(optNum(obj(i.start).pct, 200) ? { start: { pct: optNum(obj(i.start).pct, 200) } } : {}),
        ...(i.progression ? { progression: { on: g.on === true, ...(KINDS.includes(g.kind as ProgressionKind) ? { kind: g.kind as ProgressionKind } : {}), step: num(g.step, 0.05, 50, 0.5), ...(optNum(g.pct, 50) ? { pct: optNum(g.pct, 50) } : {}), ...(optNum(g.round, 50) ? { round: optNum(g.round, 50) } : {}), ...(optNum(g.by, 600) ? { by: optNum(g.by, 600) } : {}), ...(g.spare === true ? { spare: true } : {}), sessions: Math.round(num(g.sessions, 1, 50, 1)), goal: optNum(g.goal, 1000) } } : {}),
        ...(Array.isArray(i.warmup) ? { warmup: list(i.warmup, 10).map((w) => ({ pct: num(w.pct, 1, 200, 50), reps: num(w.reps, 1, 1000, 5) })) } : {}),
      }];
    };
    const days = list(raw.days, 60).map((d) => ({ id: uid(), name: str(d.name), rest: d.rest === true, items: list(d.items, 60).flatMap(item) }));
    const tests = (Array.isArray(raw.tests) ? raw.tests.slice(0, 40) : []).flatMap((n: unknown) => (typeof n === 'number' ? exercises[n]?.id ?? [] : []));
    return { exercises, block: { id: uid(), name: str(raw.name) || 'Plan', priorities: str(raw.priorities), aim: raw.aim === 'strength' || raw.aim === 'mass' ? raw.aim : 'both', weeks: Math.round(num(raw.weeks, 1, 52, 8)), ...(tests.length ? { tests } : {}), days, pos: 0, status: 'planned', order: 0 } };
  } catch { return null; }
}

/** Uses the receiver's own exercise when it has the same name, so their history keeps working. */
export function mergePlan(plan: SharedPlan, mine: Exercise[], order: number): SharedPlan {
  const norm = (s: string) => s.trim().toLowerCase();
  const ids = new Map<string, string>();
  const exercises = plan.exercises.filter((e) => {
    const own = mine.find((m) => norm(m.name) === norm(e.name) && m.twoHanded === e.twoHanded);
    if (own) ids.set(e.id, own.id);
    return !own;
  });
  const days = plan.block.days.map((d) => ({ ...d, items: d.items.map((i) => ({ ...i, exerciseId: ids.get(i.exerciseId) ?? i.exerciseId })) }));
  return { exercises, block: { ...plan.block, order, days, ...(plan.block.tests ? { tests: plan.block.tests.map((id) => ids.get(id) ?? id) } : {}) } };
}
