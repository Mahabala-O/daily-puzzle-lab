/**
 * Pub Argument pairings: every fair pair per stat, the seeded generator, and
 * the v1 daily ten (all higher-or-lower; v2's mixed day is in daily.ts, and
 * "Keep arguing" is in endless.ts). Pure and seeded.
 *
 * Difficulty: every fair pair of a stat is ranked by its relative gap, and
 * `ease` is that rank as a fraction (1 = the widest gap of that stat, 0 =
 * the closest fair call). Ranking within a stat keeps difficulty comparable
 * across stats whose gaps differ wildly (production runs vs top speeds).
 */
import { STAT_KEYS, type Pairing, type PubCar, type StatKey } from './types.ts';
import { gap, isFair } from './questions.ts';

export type Rng = () => number;

/** Small, fast seeded generator (mulberry32), as in Close Enough. */
export function mulberry32(seed: number): Rng {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A stable 32-bit seed from a string (FNV-1a with a final mix). */
export function hashSeed(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  h = Math.imul(h ^ (h >>> 13), 0x5bd1e995);
  return (h ^ (h >>> 15)) >>> 0;
}

export const pick = <T>(rng: Rng, xs: readonly T[]): T => xs[Math.floor(rng() * xs.length)];
export function shuffle<T>(rng: Rng, xs: T[]): T[] {
  for (let i = xs.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [xs[i], xs[j]] = [xs[j], xs[i]];
  }
  return xs;
}

export interface FairPair {
  a: PubCar;
  b: PubCar;
  stat: StatKey;
  /** Relative gap in the common unit, (big − small) / big. */
  rel: number;
  /** 0 = closest fair call of this stat, 1 = widest gap. */
  ease: number;
}

export interface Pool {
  cars: readonly PubCar[];
  byId: ReadonlyMap<string, PubCar>;
  pairs: Readonly<Record<StatKey, readonly FairPair[]>>;
  /** Every fair pair of a stat that includes this car. */
  partners: ReadonlyMap<string, Readonly<Partial<Record<StatKey, readonly FairPair[]>>>>;
}

/** Every unordered fair pair of one stat, closest first, with its ease. */
export function fairPairs(cars: readonly PubCar[], stat: StatKey): FairPair[] {
  const out: FairPair[] = [];
  for (let i = 0; i < cars.length; i++) {
    for (let j = i + 1; j < cars.length; j++) {
      if (isFair(stat, cars[i], cars[j])) out.push({ a: cars[i], b: cars[j], stat, rel: gap(stat, cars[i], cars[j]).rel, ease: 0 });
    }
  }
  out.sort((x, y) => x.rel - y.rel || (x.a.id + x.b.id < y.a.id + y.b.id ? -1 : 1));
  out.forEach((p, k) => { p.ease = out.length > 1 ? k / (out.length - 1) : 1; });
  return out;
}

const pools = new WeakMap<readonly PubCar[], Pool>();
/** All fair pairs, worked out once per car list. */
export function buildPool(cars: readonly PubCar[]): Pool {
  const cached = pools.get(cars);
  if (cached) return cached;
  const pairs = {} as Record<StatKey, FairPair[]>;
  const partners = new Map<string, Partial<Record<StatKey, FairPair[]>>>();
  for (const stat of STAT_KEYS) {
    pairs[stat] = fairPairs(cars, stat);
    for (const p of pairs[stat]) {
      for (const c of [p.a, p.b]) {
        const m = partners.get(c.id) ?? {};
        (m[stat] ??= []).push(p);
        partners.set(c.id, m);
      }
    }
  }
  const pool: Pool = { cars, byId: new Map(cars.map((c) => [c.id, c])), pairs, partners };
  pools.set(cars, pool);
  return pool;
}

/**
 * From candidates, those whose ease is within `width` of `target`, widening
 * until some are found. Returns [] only when there are no candidates at all.
 */
export function nearEase(cands: readonly FairPair[], target: number, width = 0.1): FairPair[] {
  for (let w = width; w <= 1 + width; w += 0.1) {
    const near = cands.filter((p) => Math.abs(p.ease - target) <= w);
    if (near.length) return near;
  }
  return [];
}

export function orient(rng: Rng, p: Pick<FairPair, 'a' | 'b' | 'stat'>): Pairing {
  return rng() < 0.5 ? { a: p.a.id, b: p.b.id, stat: p.stat } : { a: p.b.id, b: p.a.id, stat: p.stat };
}

export const DAILY_ROUNDS = 10;
/** No stat is asked more than this many times in one day. */
export const MAX_PER_STAT = 2;
/** Stats that can fill the two extra slots in a day (8 stats, 10 rounds). */
const EXTRA_STATS: readonly StatKey[] = ['power', 'torque', 'accel', 'topSpeed', 'curbWeight', 'displacement'];

/** Target ease for round i of n: 1 (widest) for the first, 0 (closest fair call) for the last. */
export function dailyTarget(i: number, n = DAILY_ROUNDS): number {
  return n > 1 ? 1 - i / (n - 1) : 1;
}

/** Ten stats for the day: each once, two extras, never the same stat twice running. */
function statSchedule(rng: Rng): StatKey[] {
  const extras = shuffle(rng, [...EXTRA_STATS]).slice(0, DAILY_ROUNDS - STAT_KEYS.length);
  for (;;) {
    const s = shuffle(rng, [...STAT_KEYS, ...extras]);
    if (s.every((k, i) => i === 0 || s[i - 1] !== k)) return s;
  }
}

/**
 * The day's ten rounds. The same for everyone: seeded from the day number
 * only. Gaps ramp from obvious to close (but always fair); no car appears
 * twice; no stat more than twice.
 */
export function dailySet(cars: readonly PubCar[], day: number): Pairing[] {
  const pool = buildPool(cars);
  const rng = mulberry32(hashSeed(`pub-argument:day:${day}`));
  for (let attempt = 0; attempt < 100; attempt++) {
    const stats = statSchedule(rng);
    const used = new Set<string>();
    const rounds: Pairing[] = [];
    for (let i = 0; i < stats.length; i++) {
      const cands = pool.pairs[stats[i]].filter((p) => !used.has(p.a.id) && !used.has(p.b.id));
      const near = nearEase(cands, dailyTarget(i));
      if (!near.length) break;
      const p = pick(rng, near);
      used.add(p.a.id); used.add(p.b.id);
      rounds.push(orient(rng, p));
    }
    if (rounds.length === DAILY_ROUNDS) return rounds;
  }
  throw new Error(`Pub Argument: no daily set for day ${day}`);
}
