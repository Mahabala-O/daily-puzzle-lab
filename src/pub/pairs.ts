/**
 * Pub Argument pairings: the daily ten (the same for everyone, from the day
 * number) and the "Keep arguing" winner-stays-on run. Pure and seeded.
 *
 * Difficulty: every fair pair of a stat is ranked by its relative gap, and
 * `ease` is that rank as a fraction (1 = the widest gap of that stat, 0 =
 * the closest fair call). Ranking within a stat keeps difficulty comparable
 * across stats whose gaps differ wildly (production runs vs top speeds).
 */
import { STAT_KEYS, type EndlessRun, type Pairing, type PubCar, type StatKey } from './types.ts';
import { gap, isFair, winner } from './questions.ts';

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

const pick = <T>(rng: Rng, xs: readonly T[]): T => xs[Math.floor(rng() * xs.length)];
function shuffle<T>(rng: Rng, xs: T[]): T[] {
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
function nearEase(cands: readonly FairPair[], target: number, width = 0.1): FairPair[] {
  for (let w = width; w <= 1 + width; w += 0.1) {
    const near = cands.filter((p) => Math.abs(p.ease - target) <= w);
    if (near.length) return near;
  }
  return [];
}

function orient(rng: Rng, p: FairPair): Pairing {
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

/* ------------------------------------------------------------- endless */

/** How many recent ids a new challenger avoids. */
export const RECENT = 12;
/** Endless gets harder with the streak: target ease falls from 1 to this floor. */
export const ENDLESS_FLOOR = 0.15;
export const ENDLESS_RAMP = 12;

export function endlessTarget(streak: number): number {
  return Math.max(ENDLESS_FLOOR, 1 - streak / ENDLESS_RAMP);
}

const stepRng = (seed: number, step: number) => mulberry32(hashSeed(`pub-argument:endless:${seed}:${step}`));

/** A fresh seed for a new run (not for the daily: that comes from the day number). */
export function newSeed(): number {
  return (Math.random() * 4294967296) >>> 0;
}

/** The first round of a run: any fair pair at an easy gap. */
export function startEndless(cars: readonly PubCar[], seed: number): EndlessRun {
  const pool = buildPool(cars);
  const rng = stepRng(seed, 0);
  const stat = pick(rng, STAT_KEYS.filter((k) => pool.pairs[k].length));
  const p = pick(rng, nearEase(pool.pairs[stat], endlessTarget(0)));
  const round = orient(rng, p);
  return { seed, step: 0, streak: 0, round, recent: [round.a, round.b], over: false };
}

/**
 * The next challenger for `champion`: a random stat the champion can be asked
 * about fairly, a challenger that is neither the champion nor `previous` (the
 * car just beaten) nor recently seen. Falls back to looser exclusions, then
 * to a fresh pair, so a run can always continue.
 */
export function challenger(cars: readonly PubCar[], seed: number, step: number, champion: string, previous: string, recent: readonly string[], streak: number, lastStat?: StatKey): Pairing {
  const pool = buildPool(cars);
  const rng = stepRng(seed, step);
  const mine = pool.partners.get(champion) ?? {};
  const other = (p: FairPair) => (p.a.id === champion ? p.b.id : p.a.id);
  const tiers = [new Set([champion, previous, ...recent]), new Set([champion, previous])];
  for (const banned of tiers) {
    const options = STAT_KEYS.map((k) => [k, (mine[k] ?? []).filter((p) => !banned.has(other(p)))] as const).filter(([, ps]) => ps.length);
    if (!options.length) continue;
    // Change the subject when possible.
    const fresh = options.filter(([k]) => k !== lastStat);
    const [stat, ps] = pick(rng, fresh.length ? fresh : options);
    const p = pick(rng, nearEase(ps, endlessTarget(streak)));
    return { a: champion, b: other(p), stat };
  }
  // The champion has no fair partner left: retire it and deal a fresh pair.
  const banned = new Set([champion, previous]);
  const stat = pick(rng, STAT_KEYS.filter((k) => pool.pairs[k].some((p) => !banned.has(p.a.id) && !banned.has(p.b.id))));
  const ps = pool.pairs[stat].filter((p) => !banned.has(p.a.id) && !banned.has(p.b.id));
  return orient(rng, pick(rng, nearEase(ps, endlessTarget(streak))));
}

/** The right card of a round: 0 for `a`, 1 for `b`. */
export function rightAnswer(cars: readonly PubCar[], round: Pairing): 0 | 1 {
  const pool = buildPool(cars);
  return winner(round.stat, pool.byId.get(round.a)!, pool.byId.get(round.b)!);
}

/** The run with the last reveal dismissed (the player pressed Next). */
export function withoutPrev(run: EndlessRun): EndlessRun {
  if (run.prev === undefined) return run;
  const { prev: _, ...rest } = run;
  return rest;
}

/**
 * Plays one pick in a run. Right: the winner stays on (same side), a new
 * challenger comes in, the streak grows. Wrong: the run is over.
 */
export function answerEndless(cars: readonly PubCar[], run: EndlessRun, pick: 0 | 1): EndlessRun {
  if (run.over) return run;
  run = withoutPrev(run);
  const right = rightAnswer(cars, run.round);
  const correct = pick === right;
  if (!correct) return { ...run, over: true, last: { pick, correct } };
  const champion = right === 0 ? run.round.a : run.round.b;
  const loser = right === 0 ? run.round.b : run.round.a;
  const step = run.step + 1, streak = run.streak + 1;
  const next = challenger(cars, run.seed, step, champion, loser, run.recent, streak, run.round.stat);
  // Keep the champion where it was sitting.
  const round = next.a === champion && right === 1 ? { a: next.b, b: champion, stat: next.stat }
    : next.b === champion && right === 0 ? { a: champion, b: next.a, stat: next.stat } : next;
  const recent = [...run.recent, round.a, round.b].filter((id, i, xs) => xs.lastIndexOf(id) === i).slice(-RECENT);
  const stays = round.a === champion || round.b === champion;
  return { seed: run.seed, step, streak, round, recent, over: false, last: { pick, correct }, prev: run.round, ...(stays ? { champion } : {}) };
}
